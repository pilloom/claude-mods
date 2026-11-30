import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement, RenderSurface } from 'claude-code'

import type { Mesa, Notas, Prompt, Regen, Ticket } from '../types'
import {
  anadirNota,
  carreraDe,
  comandoDe,
  envolver,
  fraseDeArranque,
  GUIONES,
  ordenesParaAbrir,
  parseHistory,
  parseMesa,
  parseNotas,
  quitarNota,
  quitarNotaN,
  recortar,
  trozosDePulso,
  trozosDeTicket,
  urlDeTicket,
} from './parse'
import { activos, generar } from './generador'
import type { ConfigJira } from './generador'
import { clienteJira } from './jira'
import { combinarJira, CONFIG_REPO, leerConfigDeRepo, leerCredenciales, opcionesDe, rutaDeCredenciales } from './config'
import type { ConfigDeRepo, Credenciales, OpcionesJira } from './config'

const PANE = 'mi-mesa'
const MESA_FILE = 'docs/MI-MESA.md'
/**
 * El post-it, en la raíz y no en `docs/`: es lo que tienes encima de la mesa
 * en ese repositorio, y se quiere verlo al entrar sin bajar a ninguna carpeta.
 *
 * No lo versiona el repositorio: son las notas de una persona, como la mesa, y
 * lo que alguien apunta para sí mismo no viaja en una rama ni sale en un PR.
 * El mod lo apunta solo en `.git/info/exclude`, que es el sitio de los ignores
 * de quien tiene el clon: así protege también los repositorios de los demás
 * sin pedirle a nadie que commitee una línea en el `.gitignore` de todos.
 */
const NOTAS_FILE = 'NOTAS.md'
/** Los ignores de este clon, que no se commitean: ahí va el post-it. */
const EXCLUDE_FILE = '.git/info/exclude'
/** Con la barra delante, el de la raíz y no un NOTAS.md de cualquier carpeta. */
const EXCLUDE_LINEA = '/NOTAS.md'
/** Cuántas notas se pintan como mucho antes de que se diga cuántas quedan. */
const NOTAS_MAX = 5
/** Lo que la equis de quitar le come a cada nota: el glifo y su espacio. */
const MARGEN = 2
/** El clip que suena al acabar el turno; es un fichero del propio mod. */
const SONIDO = 'sounds/listo.wav'
/** La herramienta del mod, como la nombra el motor y la llama el modelo. */
const HERRAMIENTA = 'mcp__mi-mesa__nota'
/** Cuántos de tus mensajes guarda y pinta el cuarto de abajo. */
const ULTIMOS = 10
/** Cola del historial que se lee: de sobra para sacar 10 de este repo entre los cuatro. */
const COLA = 1200
/**
 * Lo que se le da al guion de la mesa antes de matarlo, en milisegundos.
 *
 * Un minuto es largo para lo que tarda y corto para colgar el panel: el guion
 * consulta el gestor de tickets, así que una red lenta no es un fallo, pero
 * tampoco se espera indefinidamente a un proceso que no vuelve.
 */
const REGEN_TIMEOUT = 60_000
/** Lo que hay que contestar a la confirmación para que el guion corra. */
const CONFIRMA = 'Regenerar'
const EMPTY: Mesa = { repo: '', generated: '?', hilos: [], mtimeMs: 0 }
const SIN_NOTAS: Notas = { lines: [], mtimeMs: 0 }
const QUIETO: Regen = { fase: 'quieto' }
const mesa = atom({ plugin: 'mi-mesa', key: 'mesa' } as const, EMPTY)
const prompts = atom({ plugin: 'mi-mesa', key: 'prompts' } as const, [] as Prompt[])
const notas = atom({ plugin: 'mi-mesa', key: 'notas' } as const, SIN_NOTAS)
const regen = atom({ plugin: 'mi-mesa', key: 'regen' } as const, QUIETO)
/**
 * Por qué fila de la mesa empieza la ventana de tickets, 0 por arriba.
 *
 * La mesa de un repositorio con hilos no cabe en el panel, y lo que no cabía
 * no había manera de verlo: la sección se dibuja con `overflow: hidden`, así
 * que el motor no ve un árbol más alto que su cuerpo y no tiene nada que
 * desplazar. La ventana es del mod, y `ui.scroll` la mueve.
 */
const vista = atom({ plugin: 'mi-mesa', key: 'vista' } as const, 0)
/**
 * La versión del mod, leída de su `plugin.json`, para la barra del título.
 *
 * Del manifiesto y no de una constante en este fichero: la versión se sube en
 * un sitio, y una copia aquí sería la que se olvida. Vacía hasta que se lee, y
 * vacía si no se puede leer —un test con el disco en memoria—: entonces la
 * barra sale sin ella, como antes.
 */
const version = atom({ plugin: 'mi-mesa', key: 'version' } as const, '')

/** Lee la versión del manifiesto una sola vez por carga del mod. */
async function leerVersion($: EngineInterface): Promise<void> {
  if (await read($, version)) return
  try {
    const file = `${$.plugin.root}/.claude-plugin/plugin.json`
    if (!(await $.fs.exists(file))) return
    const v = (JSON.parse(await $.fs.read(file)) as { version?: unknown }).version
    if (typeof v === 'string' && v) await update($, version, () => v)
  } catch {
    // Un manifiesto que no se lee no tira el panel: la barra sale sin versión.
  }
}

/**
 * Cuántas filas ocupa la mesa aplanada: el rótulo de cada hilo, sus tickets y
 * una fila en blanco entre hilos.
 *
 * La cuenta la necesitan los dos lados de la ventana —el que dibuja y el
 * `ui.scroll` que la mueve— y tiene que ser la misma en los dos, que es por lo
 * que vive aquí y no dentro del dibujado.
 */
function filasDeMesa(m: Mesa): number {
  const tickets = m.hilos.reduce((n, h) => n + h.tickets.length, 0)
  return m.hilos.length + tickets + Math.max(0, m.hilos.length - 1)
}

/**
 * El guion de la mesa que se haya puesto en `/config`, si se puso.
 *
 * Es de módulo, como `suena` lo es del `register`: las funciones que resuelven
 * el guion son de módulo también y `options` solo llega al `register`, que lo
 * deja aquí una vez. Es el escape para el repositorio raro —el que genera su
 * mesa de otra manera, o con el guion en otro sitio— y lo normal es que esté
 * vacío y manden la cabecera del fichero y la convención.
 */
let configurado: string | undefined

/**
 * El Jira del generador del mod, si se puso en `/config` (desde la 1.10.0).
 *
 * Con él puesto la `↻` no corre ningún guion del repositorio: pide a Jira y
 * escribe la mesa el propio mod. Es lo que hace que una actualización desde el
 * marketplace traiga el pulso nuevo a quien tiene en su repo una copia vieja
 * del guion, que no se actualiza con el mod. `undefined` si no se configuró;
 * mal configurado sí vale —que la `↻` diga qué falta es mejor que no salir—.
 */

/**
 * Lo que `/config` dice del Jira, crudo (desde la 1.15.0). El Jira con el que
 * se genera sale de juntarlo con el `.mi-mesa.json` del repo y su fichero de
 * credenciales, en `resolverJira`: depende del repositorio de la sesión, así
 * que no se puede decidir una vez en el `register`.
 */
let personal: OpcionesJira = opcionesDe({})

/** El `$HOME` de la máquina, para la `~` de la ruta de credenciales. */
let home: string | undefined

async function casa($: EngineInterface): Promise<string | undefined> {
  if (home !== undefined) return home || undefined
  try {
    const { exitCode, stdout } = await $.process.run(['sh', '-c', 'printf %s "$HOME"'])
    home = exitCode === 0 ? stdout.trim() : ''
  } catch {
    home = ''
  }
  return home || undefined
}

/** Lee un fichero de fuera del repo; si el motor no deja, con `cat`. */
async function leerFuera($: EngineInterface, ruta: string): Promise<string | undefined> {
  try {
    if (await $.fs.exists(ruta)) return await $.fs.read(ruta)
  } catch {
    // Fuera de la raíz de la sesión el motor puede no dejar: se prueba con cat.
  }
  try {
    const { exitCode, stdout } = await $.process.run(['cat', ruta])
    return exitCode === 0 ? stdout : undefined
  } catch {
    return undefined
  }
}

/**
 * Un `.mi-mesa.json` que no está en la raíz —hasta tres carpetas por debajo,
 * sin `node_modules` ni `.git`—, como ruta relativa; `undefined` si no hay.
 */
async function configPerdida($: EngineInterface, root: string): Promise<string | undefined> {
  try {
    const { exitCode, stdout } = await $.process.run([
      'find', root, '-mindepth', '2', '-maxdepth', '4',
      '(', '-name', 'node_modules', '-o', '-name', '.git', ')', '-prune', '-o',
      '-name', CONFIG_REPO, '-print',
    ])
    const primera = exitCode === 0 ? stdout.split('\n').find(l => l.trim()) : undefined
    return primera ? primera.trim().slice(root.replace(/\/+$/u, '').length + 1) : undefined
  } catch {
    return undefined
  }
}

/**
 * El Jira del generador para el repositorio de la sesión: `/config`, el
 * `.mi-mesa.json` del repo y el fichero de credenciales que nombre, juntos
 * por `combinarJira`. `error` si el `.mi-mesa.json` no se entiende.
 */
async function resolverJira($: EngineInterface): Promise<{ cfg?: ConfigJira; error?: string }> {
  const { root } = await repoOf($)
  let repo: ConfigDeRepo | undefined
  try {
    const f = `${root}/${CONFIG_REPO}`
    if (await $.fs.exists(f)) repo = leerConfigDeRepo(await $.fs.read(f))
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
  if (!repo) {
    // Uno fuera de la raíz no se lee, y sin avisar la mesa sale con el proyecto
    // y el Team de /config, que es global: los tickets de otro repo.
    const perdido = await configPerdida($, root)
    if (perdido) return { error: `Hay un ${CONFIG_REPO} en ${perdido}: muévelo a la raíz del repo, que es donde se lee` }
  }
  let cred: Credenciales | undefined
  let ruta: string | undefined
  if (repo?.credenciales) {
    ruta = rutaDeCredenciales(repo.credenciales, root, await casa($))
    const texto = ruta ? await leerFuera($, ruta) : undefined
    if (texto !== undefined) cred = leerCredenciales(texto)
  }
  const cfg = combinarJira(personal, repo, cred)
  // Si el token tenía que salir del fichero y no salió, el aviso dice dónde se buscó.
  return { cfg: cfg && !cfg.token && repo?.credenciales ? { ...cfg, credenciales: repo.credenciales } : cfg }
}

/**
 * «Carrera con nombres» de `/config` (desde la 1.11.0), apagado si no se tocó.
 * Hacen falta las dos cosas: que la mesa traiga la línea `nombres` y que esto
 * esté encendido. Apagado, la pista es la de siempre aunque la mesa los traiga.
 */
let conNombres = false

/**
 * La URL de Jira de `/config`, aunque no haya proyecto: basta para que la
 * clave de cada ticket abra su página. Sin ella la clave es texto (1.13.0).
 */
let jiraBase: string | undefined

/** «Frase para arrancar» de `/config`; vacía, `arranca {clave}`. */
let plantillaArranque: string | undefined

// La mesa es la del repo en el que corre la sesión: backend, front o el que
// tenga su docs/MI-MESA.md. El título del panel lleva el nombre de esa carpeta.
async function repoOf($: EngineInterface): Promise<{ root: string; repo: string; file: string }> {
  const root = await $.session.root()
  return { root, repo: root.split('/').filter(Boolean).pop() ?? root, file: `${root}/${MESA_FILE}` }
}

// Relee solo si el fichero cambió: listar-mi-mesa.js lo reescribe entero.
async function refresh($: EngineInterface): Promise<void> {
  await leerVersion($)
  const { repo, file } = await repoOf($)
  try {
    if (!(await $.fs.exists(file))) {
      await update($, mesa, () => ({ ...EMPTY, repo, error: `No hay ${MESA_FILE} en ${repo}` }))
      // Sin fichero no hay cabecera que nombre el guion, y es justo cuando más
      // falta hace el botón: la primera generación. Queda la convención.
      await refreshGuion($)
      return
    }
    const { mtimeMs } = await $.fs.stat(file)
    const prev = await read($, mesa)
    if (mtimeMs === prev.mtimeMs && prev.repo === repo && !prev.error) return
    const text = await $.fs.read(file)
    const leida = parseMesa(text, mtimeMs)
    await update($, mesa, () => ({ ...leida, repo }))
    // Mesa nueva, ventana arriba: lo que se quiere ver de una mesa que acaba de
    // regenerarse es su principio, y la fila 20 de la anterior no es ninguna
    // fila de esta. Solo aquí, que es donde el fichero cambió de verdad: el
    // ciclo de 15 s pasa por el `return` de arriba y no toca la ventana.
    await update($, vista, () => 0)
    await refreshGuion($, leida.generador)
  } catch (err) {
    await update($, mesa, m => ({ ...m, repo, error: String(err) }))
  }
}

/**
 * Deja en el atom la ruta del guion que regenera la mesa de este repositorio.
 *
 * Tres fuentes, en este orden: lo que se haya puesto en `/config`, lo que la
 * cabecera del fichero generado dice que lo escribió, y la convención de los
 * repositorios de la casa. La primera que exista en disco y pase `comandoDe`
 * es la que queda; si no pasa ninguna, no hay guion y el panel no pinta el
 * botón, que es mejor que un control que no puede hacer nada.
 *
 * Se resuelve aquí y no al dibujar porque mirar el disco en cada redibujado se
 * paga, y lo que se busca no cambia de un dibujado al siguiente.
 */
async function refreshGuion($: EngineInterface, enCabecera?: string): Promise<void> {
  const prev = await read($, regen)
  // Con una confirmación abierta o un guion corriendo no se le cambia el guion
  // debajo: el `refresh` de después de regenerar pasa por aquí, y lo que se
  // está ejecutando —o lo que se acaba de preguntar— manda.
  if (prev.fase !== 'quieto') return
  // El guion de `/config` manda, que es explícito; después el generador del
  // mod, **antes** que la cabecera: la copia vieja del guion se sigue nombrando
  // en la cabecera de la mesa que escribe, y es justo la que hay que saltarse.
  const puesto = await buscarGuion($, [configurado])
  const resuelto = puesto === undefined ? await resolverJira($) : {}
  const interno = resuelto.cfg !== undefined
  const guion = puesto ?? (interno ? undefined : await buscarGuion($, [enCabecera, ...GUIONES]))
  // Un `.mi-mesa.json` que no se entiende se dice donde se dicen los fallos de
  // la ↻: callarlo dejaría corriendo el guion viejo sin saber por qué.
  const error = resuelto.error ?? prev.error
  if (guion === prev.guion && interno === (prev.interno === true) && error === prev.error) return
  await update($, regen, r => ({ fase: r.fase, ...(error ? { error } : {}), guion, ...(interno ? { interno } : {}) }))
}

/** La primera de las rutas candidatas que se acepta y además está en disco. */
async function buscarGuion(
  $: EngineInterface,
  candidatas: (string | undefined)[],
): Promise<string | undefined> {
  const { root } = await repoOf($)
  for (const ruta of candidatas) {
    if (!ruta || comandoDe(ruta) === undefined) continue
    try {
      if (await $.fs.exists(`${root}/${ruta}`)) return ruta
    } catch {
      // Una ruta que no se deja mirar es una ruta que no se usa.
    }
  }
  return undefined
}

/**
 * Pregunta y, si se dice que sí, corre el guion y relee lo que haya escrito.
 *
 * Se pregunta **con el guion delante**: lo que se va a ejecutar sale de la
 * cabecera de un fichero versionado, así que lo que el panel enseña antes de
 * correrlo es el comando entero, y quien lo lee ve si es el suyo. `comandoDe`
 * ya acota lo que puede llegar aquí —`argv` y nunca `sh -c`, el intérprete
 * puesto por la extensión, ruta relativa de dentro del repositorio—; la
 * confirmación es la segunda vuelta de lo mismo, con una persona mirando.
 *
 * Cualquier respuesta que no sea exactamente `CONFIRMA` deja todo como estaba,
 * y eso incluye el texto libre del «Other» del diálogo: ahí se escribe una
 * duda, no un sí. Un diálogo cerrado con escape, o una sesión sin nadie a quien
 * preguntar (`-p`), hacen que `ask` reviente, y es el mismo caso.
 *
 * Dos pulsaciones no abren dos diálogos ni lanzan dos guiones: la fase lo corta
 * en la segunda. Y lo que falle se queda en el atom en vez de tirar el panel,
 * con la salida del guion recortada a su primera línea, que es donde dice qué
 * pasó.
 */
async function regenerar($: EngineInterface): Promise<void> {
  const { root } = await repoOf($)
  // Lo que decide qué corre se mira otra vez al pulsar: un `.mi-mesa.json`
  // recién escrito, o recién traído con un pull, cuenta sin esperar a que la
  // mesa cambie.
  await refreshGuion($, (await read($, mesa)).generador)
  const prev = await read($, regen)
  const { cfg } = prev.interno ? await resolverJira($) : {}
  if (prev.fase === 'quieto' && prev.interno && cfg) return regenerarDentro($, root, cfg)
  if (prev.fase !== 'quieto' || prev.guion === undefined) return
  const argv = comandoDe(prev.guion)
  if (argv === undefined) return
  await update($, regen, r => ({ fase: 'preguntando' as const, guion: r.guion }))
  if (!(await confirmar($, `«${argv.join(' ')}»`))) {
    await update($, regen, r => ({ fase: 'quieto' as const, guion: r.guion }))
    return
  }
  await update($, regen, r => ({ fase: 'corriendo' as const, guion: r.guion }))
  try {
    const { exitCode, stdout, stderr } = await $.process.run(argv, {
      cwd: root,
      timeoutMs: REGEN_TIMEOUT,
    })
    const dicho = (stderr.trim() ? stderr : stdout).split('\n').find(l => l.trim())?.trim() ?? ''
    await update($, regen, r => ({
      fase: 'quieto' as const,
      guion: r.guion,
      error: exitCode === 0 ? undefined : `${prev.guion} salió con ${exitCode}. ${dicho}`,
    }))
  } catch (err) {
    // Un guion que no existe ya, un intérprete que no está, el minuto agotado.
    await update($, regen, r => ({ fase: 'quieto' as const, guion: r.guion, error: String(err) }))
  }
  // La mesa la acaba de reescribir el guion: se relee sin esperar al ciclo.
  await refresh($)
}

/**
 * Lo mismo que `regenerar`, con el generador del mod en vez de un guion.
 *
 * Se pregunta igual —con lo que se va a hacer delante: qué Jira y qué
 * proyecto— y por la misma razón: escribe un fichero del repositorio. La mesa
 * se escribe solo si `generar` acabó: un error de Jira deja la de antes puesta
 * y lo dice en rojo, como un guion que falla.
 *
 * El fichero se apunta en `.git/info/exclude`: es por persona, y la primera
 * mesa de un repositorio que no tenía guion no la ignora nadie más.
 */
async function regenerarDentro($: EngineInterface, root: string, cfg: ConfigJira): Promise<void> {
  const fijo = { interno: true as const }
  await update($, regen, () => ({ fase: 'preguntando' as const, ...fijo }))
  const host = cfg.url.replace(/^https:\/\//u, '').replace(/\/.*$/u, '')
  const ps = activos(cfg).join(', ') || cfg.proyectos.join(', ')
  const ambito = cfg.team ? `${ps}, Team ${cfg.team.slice(0, 8)}…` : ps
  if (!(await confirmar($, `el generador de mi-mesa (${host} · ${ambito})`))) {
    await update($, regen, () => ({ fase: 'quieto' as const, ...fijo }))
    return
  }
  await update($, regen, () => ({ fase: 'corriendo' as const, ...fijo }))
  let error: string | undefined
  try {
    const texto = await generar(clienteJira((url, init) => $.http.fetch(url, init), cfg), cfg, new Date())
    await $.fs.write(`${root}/${MESA_FILE}`, texto)
    await ignorar($, root, MESA_FILE, 'La mesa de «Mi mesa»: es de quien usa este clon.')
  } catch (err) {
    error = err instanceof Error ? err.message : String(err)
  }
  await update($, regen, () => ({ fase: 'quieto' as const, ...fijo, ...(error ? { error } : {}) }))
  await refresh($)
}

/**
 * Pregunta si se corre el comando, y solo cuenta como sí la opción de correrlo.
 *
 * El diálogo es el del motor (`$.ui.ask`), el mismo con el que se pregunta todo
 * lo demás en la sesión: no hay que aprenderse otro, y en un `-p` —donde no hay
 * nadie a quien preguntar— revienta, que es exactamente lo que se quiere que
 * pase antes de ejecutar nada sin que nadie lo vea.
 */
async function confirmar($: EngineInterface, con: string): Promise<boolean> {
  try {
    const dicho = await $.ui.ask(`¿Regenerar la mesa con ${con}?`, {
      options: [CONFIRMA, 'Dejarlo'],
      header: 'Mi mesa',
    })
    return dicho === CONFIRMA
  } catch {
    // Cerrado con escape, o una sesión en la que no hay a quién preguntar.
    return false
  }
}

/** La opción del diálogo del `▷` que envía la frase tal cual. */
const ARRANCA = 'Arrancar'

/**
 * Abre el ticket en el navegador, con un botón y no con un enlace del terminal.
 *
 * Un hipervínculo OSC 8 solo se pulsa en los terminales que lo entienden, y
 * Terminal.app no es uno de ellos con seguridad; un botón del panel sí se pulsa
 * en todos donde se pulsa la `×` de las notas.
 *
 * Qué orden lo abre depende del sistema (`ordenesParaAbrir`): `open` en macOS
 * y otra cosa en Windows, WSL o Linux. Vale la primera que sale con 0. Si
 * ninguna, la dirección se copia al portapapeles y el aviso lo dice: pegarla en
 * el navegador es un paso, y volver a escribirla a mano desde el aviso, varios.
 */
async function abrirTicket($: EngineInterface, url: string, surface?: RenderSurface): Promise<void> {
  const sistema = await $.session.machine().catch(() => undefined)
  for (const orden of ordenesParaAbrir(url, sistema)) {
    const { exitCode } = await $.process.run(orden, { timeoutMs: 10_000 }).catch(() => ({ exitCode: 1 }))
    if (exitCode === 0) return
  }
  const copia = await $.ui.copy({ text: url, ...(surface ? { surface } : {}) }).catch(() => ({ isCopied: false }))
  $.ui.toast(
    copia.isCopied
      ? `No se pudo abrir el navegador; la dirección quedó copiada: ${url}`
      : `No se pudo abrir el navegador: ${url}`,
  )
}

/**
 * Pregunta y envía la frase de arranque del ticket como si la tecleases tú.
 *
 * El diálogo es el de la `↻`: hace de confirmación —un clic de paso no
 * arranca trabajo— y su casilla de texto libre es el «algo más», que se pega
 * al final de la frase en lugar de sustituirla. Escape, `Dejarlo` o una
 * sesión sin nadie a quien preguntar no envían nada.
 *
 * Va con `asUser`: es la orden que darías tú, y el modelo la lee como tuya y
 * no como el mensaje de un mod.
 */
async function arrancar($: EngineInterface, t: Pick<Ticket, 'key' | 'summary'>): Promise<void> {
  const frase = fraseDeArranque(plantillaArranque, t)
  let dicho: string
  try {
    dicho = await $.ui.ask(`¿Arrancar ${t.key}? Se enviará «${frase}». Para añadirle algo, escríbelo.`, {
      options: [ARRANCA, 'Dejarlo'],
      header: 'Mi mesa',
    })
  } catch {
    return
  }
  const texto = dicho.trim()
  if (!texto || texto === 'Dejarlo') return
  await $.prompt.submit({ text: texto === ARRANCA ? frase : fraseDeArranque(plantillaArranque, t, texto), asUser: true })
}

/**
 * Relee NOTAS.md con el mismo trato que la mesa: solo si cambió el `mtime`.
 *
 * Que no haya fichero no es un error y no se pinta como tal, al contrario que
 * con la mesa: el post-it es opcional y su ausencia es el caso normal, así que
 * se vuelve al estado vacío y la sección desaparece. `mtimeMs: 0` es ese
 * estado, el de no tener fichero y el de tenerlo sin ninguna línea útil.
 */
async function refreshNotas($: EngineInterface): Promise<void> {
  const { root } = await repoOf($)
  const file = `${root}/${NOTAS_FILE}`
  try {
    if (!(await $.fs.exists(file))) {
      const prev = await read($, notas)
      if (prev.mtimeMs !== 0 || prev.lines.length > 0) await update($, notas, () => SIN_NOTAS)
      return
    }
    const { mtimeMs } = await $.fs.stat(file)
    const prev = await read($, notas)
    if (mtimeMs === prev.mtimeMs) return
    const text = await $.fs.read(file)
    // Las dos comprobaciones de git cuelgan de aquí y no del ciclo: con el
    // `mtime` igual se ha vuelto ya, así que solo corren cuando el post-it
    // cambia, y no cada 15 s por un fichero que nadie ha tocado.
    await ignorar($, root)
    const versionado = await enGit($, root)
    await update($, notas, () => ({ ...parseNotas(text, mtimeMs), enGit: versionado }))
  } catch {
    // Un post-it ilegible no tira el panel: se queda con lo que ya tenía.
  }
}

/**
 * Apunta el post-it en los ignores de este clon, si no lo está ya.
 *
 * En `.git/info/exclude` y no en el `.gitignore` del repositorio: el fichero
 * es personal, y un mod no tiene por qué meter una línea en algo que los demás
 * se van a encontrar en el diff. Un `.gitignore` que ya lo ignore —el de este
 * mismo repositorio, el que alguien puso a mano— se respeta y no se duplica.
 *
 * Lo que falle aquí se traga: un `.git` que es un fichero (un worktree, un
 * submódulo), una carpeta sin permiso o un sitio que no es un repositorio
 * dejan el post-it funcionando igual, solo que sin proteger.
 */
async function ignorar(
  $: EngineInterface,
  root: string,
  fichero: string = NOTAS_FILE,
  comentario = 'El post-it de «Mi mesa»: notas de quien usa este clon.',
): Promise<void> {
  // Con la barra delante: el de la raíz y no uno igual de cualquier carpeta.
  const linea = fichero === NOTAS_FILE ? EXCLUDE_LINEA : `/${fichero}`
  const dicho = (texto: string) => texto.split('\n').some(l => l.trim() === linea || l.trim() === fichero)
  try {
    if (!(await $.fs.exists(`${root}/.git/info`))) return
    const gitignore = `${root}/.gitignore`
    if ((await $.fs.exists(gitignore)) && dicho(await $.fs.read(gitignore))) return
    const file = `${root}/${EXCLUDE_FILE}`
    const antes = (await $.fs.exists(file)) ? await $.fs.read(file) : ''
    if (dicho(antes)) return
    const salto = antes === '' || antes.endsWith('\n') ? '' : '\n'
    await $.fs.write(file, `${antes}${salto}# ${comentario}\n${linea}\n`)
  } catch {
    // Sin poder apuntarlo, el post-it sigue; lo que no hay es la protección.
  }
}

/**
 * Si el repositorio ya versiona el post-it, que es de lo que hay que avisar.
 *
 * `exclude` no desversiona nada: en un repositorio donde alguien lo commiteó
 * antes, el fichero sigue dentro y los recordatorios de esa persona salen en
 * el siguiente PR. De ahí solo se sale a mano, con `git rm --cached`, así que
 * el panel lo dice en el rótulo hasta que se haga.
 */
async function enGit($: EngineInterface, root: string): Promise<boolean> {
  try {
    const { exitCode } = await $.process.run([
      'git',
      '-C',
      root,
      'ls-files',
      '--error-unmatch',
      NOTAS_FILE,
    ])
    return exitCode === 0
  } catch {
    // Sin git, o fuera de un repositorio, no hay nada de lo que avisar.
    return false
  }
}

/** La ruta del post-it del repositorio de la sesión. */
async function notasFile($: EngineInterface): Promise<string> {
  const { root } = await repoOf($)
  return `${root}/${NOTAS_FILE}`
}

/** Lo que hay escrito ahora, o cadena vacía si todavía no hay fichero. */
async function leerNotas($: EngineInterface, file: string): Promise<string> {
  return (await $.fs.exists(file)) ? await $.fs.read(file) : ''
}

/**
 * Las tres operaciones sobre el post-it, en un solo sitio.
 *
 * La herramienta y `/nota` llaman aquí las dos: pasan por el mismo código y
 * escriben el mismo formato, que es lo que evita que acaben siendo dos post-its
 * distintos según por dónde entres. Devuelven la frase que se lee, porque las
 * dos tienen que decir qué pasó —una al modelo y otra a ti— y conviene que
 * digan lo mismo.
 *
 * Tras escribir se relee: el panel no espera al ciclo de 15 s para enseñar la
 * nota que acabas de dictar.
 */
async function nota(
  $: EngineInterface,
  accion: 'anadir' | 'quitar' | 'listar',
  texto: string,
): Promise<string> {
  const file = await notasFile($)
  const antes = await leerNotas($, file)
  const hay = parseNotas(antes, 1).lines

  if (accion === 'listar') {
    return hay.length === 0
      ? `No hay notas en ${NOTAS_FILE}.`
      : `${hay.length} ${hay.length === 1 ? 'nota' : 'notas'} en ${NOTAS_FILE}:\n${hay.join('\n')}`
  }

  if (accion === 'anadir') {
    if (!texto.trim()) return 'Hace falta el texto de la nota.'
    await $.fs.write(file, anadirNota(antes, texto))
    await refreshNotas($)
    return `Añadida a ${NOTAS_FILE} (${hay.length + 1} en total).`
  }

  if (!texto.trim()) return 'Hace falta decir qué nota se quita.'
  const { texto: despues, quitada, candidatas } = quitarNota(antes, texto)
  if (quitada === undefined) {
    // Con cero o con varias no se toca nada: borrar la equivocada es peor.
    return candidatas.length === 0
      ? `Ninguna nota de ${NOTAS_FILE} dice «${texto}». Las que hay:\n${hay.join('\n') || '(ninguna)'}`
      : `«${texto}» casa con ${candidatas.length} notas y no se quitó ninguna. Hay que concretar:\n${candidatas.join('\n')}`
  }
  await $.fs.write(file, despues)
  await refreshNotas($)
  return `Quitada de ${NOTAS_FILE}: ${quitada}`
}

/**
 * Quita la nota número `n` del post-it: lo que hace la equis del panel.
 *
 * No pasa por `nota($, 'quitar', …)` porque esa busca por el texto y se niega
 * cuando hay duda, que es lo correcto cuando te lo dictan y lo que no tiene
 * sentido aquí: la equis señala una nota con el dedo, y dos notas iguales se
 * distinguen por su sitio. `esperada` es lo que estaba pintado en ese sitio,
 * para no borrar la de al lado si el fichero cambió desde el último redibujado.
 *
 * No devuelve nada: quien lo llama es un botón, no alguien esperando una
 * frase. Lo que pasó se ve en el panel, que se relee al momento, y si no se
 * quitó nada se relee igual y lo que sale es lo que hay de verdad.
 */
async function quitarPorNumero($: EngineInterface, n: number, esperada: string): Promise<void> {
  const file = await notasFile($)
  const { texto, quitada } = quitarNotaN(await leerNotas($, file), n, esperada)
  if (quitada !== undefined) await $.fs.write(file, texto)
  await refreshNotas($)
}

/**
 * Relee la cola del historial y deja la lista entera, no un añadido.
 *
 * Se lee con `tail` y no con `$.fs.read` porque el fichero es global y crece
 * sin tope —7,5 MB en esta máquina— y el panel solo necesita el final; traerlo
 * completo cada 15 s por cinco líneas no se paga. Que reemplace en vez de
 * acumular es lo que deshace el duplicado del apunte optimista de
 * `prompt.submit`: el historial guarda lo que se teclea y el evento lo que
 * llega al modelo (los pegados ya expandidos), así que los dos textos pueden
 * no coincidir y solo uno de ellos es el que manda.
 */
async function refreshPrompts($: EngineInterface): Promise<void> {
  const { root } = await repoOf($)
  try {
    const { exitCode, stdout } = await $.process.run([
      'sh',
      '-c',
      `tail -n ${COLA} "$HOME/.claude/history.jsonl"`,
    ])
    if (exitCode !== 0) return
    const leidos = parseHistory(stdout, root, ULTIMOS)
    // Un historial que aún no tiene nada de este repo no borra el apunte vivo.
    if (leidos.length === 0) return
    await update($, prompts, () => leidos)
  } catch {
    // Sin historial legible el tercio de abajo se queda con lo de esta sesión.
  }
}

async function openPane($: EngineInterface): Promise<void> {
  const { repo } = await repoOf($)
  await $.ui.open({ id: PANE, title: `Mi mesa · ${repo}` })
}

/** `hh:mm` de un apunte; vacío si no trae hora. */
function hora(at: number): string {
  if (!at) return '--:--'
  const d = new Date(at)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const register: Register = (on, options) => {
  // El sonido se puede apagar desde /config: es la clase de añadido que una
  // máquina compartida o una videollamada quieren callar sin desinstalar nada.
  const suena = options.sonido !== false
  // El guion de la mesa, si se puso: lo normal es que no y manden la cabecera
  // del fichero y la convención. Se guarda crudo; `comandoDe` decide si vale.
  configurado = typeof options.generador === 'string' ? options.generador.trim() : undefined
  personal = opcionesDe(options)
  conNombres = options.carreraConNombres === true
  jiraBase = typeof options.jiraUrl === 'string' ? options.jiraUrl : undefined
  plantillaArranque = typeof options.fraseArrancar === 'string' ? options.fraseArrancar : undefined

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'mi-mesa',
      description: 'Abre el panel con los tickets de docs/MI-MESA.md del repo',
    })
    await $.command.register({
      name: 'nota',
      description: 'Añade una nota al post-it del panel; --quitar <texto> la quita, sin nada las lista',
    })
    // `isDeferred: false`: con la herramienta diferida el modelo solo ve el
    // nombre y tiene que pedir el esquema, y lo que se quiere es justo que la
    // alcance sin pensarlo cuando le dices «crea una nota en mi mesa». El
    // esquema en el prompt cuesta unos cien tokens por sesión; que no acierte
    // cuesta que alguien edite a mano el fichero generado de la mesa.
    await $.tool.register({
      name: 'nota',
      isDeferred: false,
      description: [
        'Gestiona el post-it de este repositorio, el fichero NOTAS.md de su raíz,',
        'que el panel «Mi mesa» pinta arriba. Úsala cuando te pidan apuntar, añadir',
        'o quitar una nota, un recordatorio o un post-it «en mi mesa» o «en el panel».',
        'No edites NOTAS.md a mano con Write ni con Edit, y no toques nunca',
        'docs/MI-MESA.md: ese lo genera un guion y se reescribe entero.',
      ].join(' '),
      inputSchema: {
        type: 'object',
        properties: {
          accion: {
            type: 'string',
            enum: ['anadir', 'quitar', 'listar'],
            description: 'anadir una nota, quitar la que case con el texto, o listar las que hay',
          },
          texto: {
            type: 'string',
            description:
              'La nota, al añadir; parte de la nota que se quiere quitar, al quitar; se ignora al listar',
          },
        },
        required: ['accion'],
      },
    })
    await refresh($)
    await refreshNotas($)
    await refreshPrompts($)
    $.clock.every(15_000, async () => {
      await refresh($)
      await refreshNotas($)
      await refreshPrompts($)
    })
    void openPane($)
    return next(e)
  })

  on('command.run', { command: 'mi-mesa' }, async $ => {
    await refresh($)
    await refreshNotas($)
    await refreshPrompts($)
    await openPane($)
    return { text: 'Panel de la mesa abierto.' }
  })

  // Apunte optimista: el host escribe el historial a su ritmo y el panel no
  // debe esperar al siguiente ciclo para enseñar lo que acabas de mandar.
  on('prompt.submit', ($, e, next) => {
    const text = e.text.trim().replace(/\s+/gu, ' ')
    // Sin `await` y con el fallo tragado: este hook está en el camino del
    // prompt y lo que apunta es decorativo, así que no puede ni frenar ni
    // comerse lo que acabas de mandar. El ciclo de 15 s lo recupera del
    // historial de todas formas.
    if (text && !text.startsWith('/')) {
      void update($, prompts, prev => [{ text, at: Date.now() }, ...prev].slice(0, ULTIMOS)).catch(
        () => {},
      )
    }
    return next(e)
  })

  /**
   * Sirve la herramienta: una llamada que ningún hook contesta falla.
   *
   * `accion` viene validada por el esquema, pero el valor llega como lo mande
   * el modelo, así que se comprueba aquí: lo que no sea de los tres se trata
   * como `listar`, que es la operación que no escribe nada.
   *
   * El `result` es la frase pelada, no un `{ content: [...] }`: una herramienta
   * registrada por un mod no declara esquema de salida, y el que el núcleo le
   * pone por defecto admite `string`, lista de bloques o nada. Con el objeto,
   * la nota se escribía y la llamada contestaba error —`invalid_union`—, que es
   * el peor de los fallos posibles aquí: quien lo lee da por hecho que no se
   * guardó, repite la llamada y acaba con la nota duplicada.
   */
  on('tool.call', { tool: HERRAMIENTA }, async ($, e) => {
    const accion = e.accion === 'anadir' || e.accion === 'quitar' ? e.accion : 'listar'
    return { result: await nota($, accion, e.texto ?? '') }
  })

  on('command.run', { command: 'nota' }, async ($, e) => {
    const args = (e.args ?? '').trim()
    const quitar = /^--?quitar\s+/u.exec(args)
    if (quitar) return { text: await nota($, 'quitar', args.slice(quitar[0].length)) }
    // Sin argumentos no se escribe nada: se enseña lo que hay, que es lo que
    // un comando a medio teclear debe hacer en vez de añadir una nota vacía.
    return { text: await nota($, args ? 'anadir' : 'listar', args) }
  })

  /**
   * Un sonido cuando Claude acaba de contestar.
   *
   * Solo con `reason: 'answer'` y solo en el bucle principal: un turno que
   * levanta cinco subagentes termina seis veces, y sin el filtro de `agentId`
   * sonaría seis. Una interrupción, un error de la API o un rechazo callan,
   * que es lo que se pidió: el aviso es de «ya está», no de «pasó algo».
   *
   * `play` solo suena en macOS, donde el motor tiene `afplay`; en Linux o
   * Windows no suena nada y no falla. Se lanza sin `await` y con el fallo
   * tragado para no retrasar ni romper la respuesta por un clip.
   */
  on('turn.complete', async ($, e, next) => {
    const res = await next(e)
    if (suena && e.reason === 'answer' && e.agentId === undefined && !e.isAborted) {
      void $.audio.play({ asset: SONIDO }).catch(() => {})
    }
    return res
  })

  /**
   * La rueda y las flechas mueven la ventana de la mesa, no el cuerpo del panel.
   *
   * Se contesta `{}` sin llamar a `next`: el cuerpo del panel se queda donde
   * está —su árbol cabe entero, no hay nada que el motor pueda desplazar— y lo
   * que se mueve es la ventana del mod, que el dibujado lee del atom. La rueda
   * funciona apuntando al panel; las flechas, cuando lo tiene el teclado
   * (ctrl+x tab).
   *
   * El tope de aquí es de brocha gorda —una fila menos que la mesa entera—
   * porque este hook no sabe el alto de la ventana: el reparto del cuerpo
   * depende del ancho y de lo que ocupe el post-it, y `ui.scroll` no trae
   * ninguno de los dos. El recorte exacto lo hace el dibujado, que sí los
   * tiene, así que pasarse por abajo no enseña una mesa vacía; como mucho
   * cuesta unos golpes de rueda de vuelta.
   */
  on('ui.scroll', { requestId: PANE }, async ($, e) => {
    const m = await read($, mesa)
    const tope = Math.max(0, filasDeMesa(m) - 1)
    const prev = await read($, vista)
    const desde = Math.min(tope, Math.max(0, Math.min(prev, tope) + e.by))
    if (desde !== prev) await update($, vista, () => desde)
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const m = await read($, mesa)
    const ultimos = await read($, prompts)
    const post = await read($, notas)
    const reg = await read($, regen)
    const mirilla = await read($, vista)
    // Los padres de contexto no son tickets tuyos: ocupan fila, pero no cuentan.
    const total = m.hilos.reduce((n, hilo) => n + hilo.tickets.filter(t => !t.contexto).length, 0)
    // El ancho es el del cuerpo del Pane, que es lo que una barra o una regla
    // de ancho completo tiene que medir: el del viewport es el de la pantalla,
    // y con el panel acoplado al lado del transcript se pasa y la línea envuelve.
    const width = e.props?.bodyColumns || Math.max(30, (e.viewport?.columns ?? 60) - 4)
    const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

    // El alto del cuerpo lo da el propio Pane; el viewport trae el de la pantalla
    // entera y no el hueco de este sitio, así que no sirve para partir. Sin él
    // —un test que monta sin props, una superficie que no lo manda— no se parte
    // nada: las dos secciones van seguidas y el tercio de abajo no desaparece.
    const rows = e.props?.scroll?.bodyRows ?? 0
    const ver = await read($, version)
    // La versión va pegada a «MI MESA» y no al final: la barra se recorta por
    // la derecha, y lo que se pierde primero tiene que ser la cola del nombre
    // del repositorio, que se reconoce por el principio, y no la versión, que
    // es lo que se mira para saber si el reinicio cogió el mod nuevo.
    const titulo = ` MI MESA${ver ? ` v${ver}` : ''} · ${(m.repo || 'sin repo').toUpperCase()} `
    /**
     * Lo que la `↻` le quita a la barra del título: el glifo y sus dos
     * espacios. Cero cuando no hay botón —sin guion, o con el guion
     * corriendo—, y entonces la barra vuelve a ser de ancho completo.
     */
    const hueco = reg.fase === 'quieto' && (reg.guion !== undefined || reg.interno) ? 3 : 0
    // El post-it se queda las filas que necesite —una por nota, más la del
    // rótulo— y el resto se reparte como antes. Lo que no cabe no se recorta a
    // la mitad: se dice cuántas notas quedan sin pintar, y el fichero se abre
    // para verlas. Sin notas no ocupa nada y el panel sale como siempre.
    // Cada nota ocupa las filas que necesite: se envuelve al ancho del panel en
    // lugar de recortarse. Una nota a medias —«pedir las claves de stagi…»—
    // obliga a abrir el fichero para leer lo que uno mismo dictó, que es justo
    // lo que el post-it viene a ahorrar.
    const envueltas = post.lines.slice(0, NOTAS_MAX).map(l => envolver(l, width - MARGEN))
    // Pero el post-it no se queda con el panel: con notas largas se para a la
    // mitad del cuerpo, y la nota que no entra entera no se pinta a medias,
    // se cuenta en el rótulo. Sin filas conocidas —un test, una superficie que
    // no manda las props— no hay tope y manda el número de notas.
    const techo = rows > 0 ? Math.max(1, Math.floor(rows / 2) - 1) : Infinity
    const pintadas: string[][] = []
    let alto = 0
    for (const nota of envueltas) {
      // La primera entra aunque pase del tope: una nota sola que no cupiera
      // dejaría el post-it en blanco teniendo algo escrito.
      if (pintadas.length > 0 && alto + nota.length > techo) break
      pintadas.push(nota)
      alto += nota.length
    }
    const restan = post.lines.length - pintadas.length
    const altoNotas = alto > 0 ? Math.min(alto, techo) + 1 : 0
    // Lo que queda para la mesa y los mensajes, ya sin el post-it.
    const libres = Math.max(0, rows - altoNotas)
    const parte = rows >= 12 && libres >= 10
    const abajo = parte ? Math.max(4, libres - Math.ceil((libres * 3) / 4)) : 0
    const arriba = parte ? libres - abajo : undefined
    // La línea y el rótulo se quedan dos de las filas del cuarto de abajo.
    const caben = parte ? Math.max(1, abajo - 2) : ULTIMOS

    /**
     * La mesa, aplanada a una fila por línea: el rótulo de cada hilo, sus
     * tickets y una fila en blanco entre hilos.
     *
     * Aplanada porque la ventana se corta por filas, y con cada hilo dentro de
     * su caja —con su `marginTop`— no hay manera de cortar por la mitad de un
     * hilo largo: o entra entero o no entra. La fila en blanco hace el hueco
     * que hacía el margen, y así además se puede desplazar por ella.
     */
    const filas: RenderElement[] = []
    // El índice no se llama `h`: `h` es la función con la que compila el JSX
    // —un global del módulo de hooks— y una variable con ese nombre la tapa
    // dentro del callback, así que no se dibuja nada.
    m.hilos.forEach((hilo, i) => {
      if (i > 0) filas.push(<Text key={`blanco-${i}`}>{' '}</Text>)
      filas.push(
        <Text key={`hilo-${i}`} color="cyan">
          {cut(hilo.title, width)}
        </Text>,
      )
      for (const t of hilo.tickets) {
        /* El tipo va entre la marca de estado y la clave, y solo si la mesa lo
           escribe: así las dos cosas que se leen de un vistazo —en qué estado
           está y de qué es— quedan juntas al principio de la línea, y el
           resumen sigue empezando donde siempre en las mesas que todavía no
           traen la columna.
           Quien la arma es `lineaDeTicket`, que cuenta columnas y no
           caracteres y descuenta el ` → dueño`: pasarse de ancho envuelve la
           línea, descuadra la ventana —que cuenta una fila por ticket— y la
           caja de arriba pierde una fila por algún sitio. */
        /* La clave abre el ticket en Jira —si hay URL en `/config`— y el `▷`
           del borde derecho lo arranca. Dos columnas menos para la línea, que
           se rellena hasta el `▷`: así el botón queda siempre en el mismo
           sitio. La fila es el ámbito del hover, como la de cada nota. */
        // El padre que no es tuyo va apagado, como lo que no has empezado: es
        // contexto, no trabajo.
        const tenue = t.mark === '·' || t.contexto === true
        // La instancia de la mesa manda: `/config` es una para todos los repos.
        const url = urlDeTicket(m.jira ?? jiraBase, t.key)
        const { antes, clave, despues } = trozosDeTicket(t, Math.max(1, width - 3))
        filas.push(
          <Box key={`${t.contexto ? 'contexto-' : ''}${t.key}`} flexDirection="row" flexShrink={0}>
            {/* Un arreglo y no un Fragment: el motor dibuja el Fragment como una
                Box en columna, y la línea se partía en tres filas. */}
            {url && clave
              ? [
                  <Text key="antes" dimColor={tenue}>
                    {antes}
                  </Text>,
                  <Button
                    key={`abrir-${t.key}`}
                    plain
                    label={clave}
                    dimColor={tenue}
                    hover={{ scope: `clave-${t.key}`, color: 'cyan', underline: true }}
                    onPress={press => {
                      void abrirTicket($, url, press.surface).catch(() => {})
                    }}
                  />,
                  <Text key="despues" dimColor={tenue}>
                    {despues}
                  </Text>,
                ]
              : [
                  <Text key="linea" dimColor={tenue}>
                    {`${antes}${clave}${despues}`}
                  </Text>,
                ]}
            <Text> </Text>
            {/* El padre que no es tuyo no se arranca: en su sitio, un hueco del
                mismo ancho para que la fila mida lo mismo que las demás. */}
            {t.contexto ? (
              <Text> </Text>
            ) : (
              <Button
                key={`arrancar-${t.key}`}
                plain
                dimColor
                label="▷"
                hover={{ color: 'green', bold: true }}
                onPress={() => {
                  void arrancar($, t).catch(() => {})
                }}
              />
            )}
          </Box>,
        )
      }
    })
    /**
     * El marcador de la semana, ya repartido en los trozos que caben.
     *
     * Vacío cuando la mesa no trae la sección —el guion de ese repositorio
     * todavía no la escribe— y cuando el panel es tan estrecho que no entra
     * ni la primera cifra. En los dos casos no se pinta la fila, y la mesa se
     * queda con ella: el reparto de abajo lo cuenta.
     */
    const marcador = m.pulso ? trozosDePulso(m.pulso, width) : []
    // Lo que la cabecera de la sección se queda antes de las filas: la barra
    // del título, la línea de la cuenta, la del marcador si lo hay y la de
    // cada error que haya. Contarla de menos corre la ventana una fila y la
    // última línea de la mesa se pierde por debajo del corte.
    /**
     * La pista de cómo tener el pulso, cuando la mesa no lo trae y el
     * generador del mod no está puesto (1.10.0).
     *
     * Quien actualizaba el mod desde el marketplace y tenía en su repo una
     * copia vieja del guion se quedaba sin marcador ni carrera, y nada en el
     * panel le decía por qué ni qué hacer. Una línea, apagada, y solo en ese
     * caso: con el generador puesto la `↻` ya es la respuesta.
     *
     * Desde la 1.12.1, con el generador puesto también: si la mesa dice por
     * qué no trae pulso —el generador lo escribe al pie—, el motivo, en color
     * de aviso, porque es un fallo y no una pista. Y si no dice nada, la mesa
     * es de antes del generador y lo que falta es pulsar la `↻`.
     */
    const motivo = !m.pulso && m.sinPulso ? `Sin pulso: ${m.sinPulso}` : ''
    const pista = m.pulso || motivo
      ? ''
      : reg.interno
        ? 'Sin pulso: pulsa la ↻ para generarlo con tu Jira'
        : 'Sin pulso: pon el Jira en .mi-mesa.json o en /config y pulsa la ↻'
    const cabecera =
      2 + (marcador.length > 0 ? 1 : 0) + (m.error ? 1 : 0) + (reg.error ? 1 : 0) + (pista || motivo ? 1 : 0)
    /**
     * La carrera de la semana, al pie de la mesa: tres filas —cifras, flechas
     * y pista— más la raya que la separa, que salen de la ventana de la mesa,
     * no de los mensajes.
     *
     * Solo si la mesa trae los cierres de cada persona y los tuyos, y solo si
     * a la mesa le siguen quedando 3 filas de tickets: la mesa manda sobre la
     * carrera, y en un panel bajo la carrera se cae entera, no a medias.
     */
    const posible =
      m.pulso?.carrera !== undefined && m.pulso.tuyos !== undefined
        ? carreraDe(
            m.pulso.carrera,
            m.pulso.pendientes === undefined
              ? { cerrados: m.pulso.tuyos }
              : { cerrados: m.pulso.tuyos, abiertos: m.pulso.pendientes },
            width,
            m.pulso.meta,
            conNombres,
          )
        : undefined
    // Cuatro filas: las tres de la carrera y la raya que la separa de la mesa,
    // como la de los mensajes; sin ella, al desplazar, la mesa parecía
    // montarse en la carrera.
    const carrera = posible && (arriba === undefined || arriba - cabecera - 4 >= 3) ? posible : undefined
    const altoCarrera = carrera ? 4 : 0
    // Sin filas conocidas —un test, una superficie que no manda las props— no
    // hay reparto y no hay ventana: la mesa se pinta entera, como siempre.
    const visibles = arriba === undefined ? filas.length : Math.max(1, arriba - cabecera - altoCarrera)
    const desde = Math.min(Math.max(0, mirilla), Math.max(0, filas.length - visibles))
    const ventana = filas.slice(desde, desde + visibles)
    // Dónde está la ventana, y solo cuando sobra mesa: un `12-20/40` en la
    // línea de la cuenta. Sin él, una mesa cortada no se distingue de una mesa
    // que se acaba ahí, que es justo lo que pasaba antes.
    //
    // Va antes de la fecha y no al final: en un panel acoplado la línea no cabe
    // entera y se recorta por la derecha, así que lo último que se escribe es
    // lo primero que se pierde, y de las dos cosas la que se mira es esta.
    const sobra = ventana.length < filas.length
    const asoma = sobra ? ` · ${desde + 1}-${desde + ventana.length}/${filas.length}` : ''
    /** Hasta dónde puede bajar la ventana sin dejar filas en blanco al final. */
    const tope = Math.max(0, filas.length - visibles)
    /**
     * Lo que mueven las flechas: una ventana menos una fila.
     *
     * Menos una para que la última que se leyó siga ahí arriba después del
     * salto, que es cómo se lee una lista larga sin perder el hilo.
     */
    const pagina = Math.max(1, visibles - 1)
    const mover = (n: number) => () => {
      // Sin `await` y con el fallo tragado, como la equis del post-it: lo que se
      // dibuja no espera a un botón.
      void update($, vista, v => Math.min(tope, Math.max(0, Math.min(v, tope) + n))).catch(() => {})
    }

    return (
      <Box flexDirection="column">
        {/* El post-it, y solo cuando hay algo escrito.
            El rótulo dice en su sitio si el repositorio está versionando el
            fichero, que es el único aviso que llega a tiempo: el mod lo apunta
            en `.git/info/exclude` al leerlo, pero eso no saca de git lo que
            alguien commiteó antes, y lo que hay dentro son notas de una
            persona. Lleva la orden escrita para no tener que ir a buscarla.
            El rótulo es negro sobre amarillo, los dos colores dichos, y no
            `inverse` sobre amarillo: `inverse` pinta el texto del color del
            FONDO del tema, que en un tema claro es blanco, y blanco sobre
            amarillo no se lee. Negro sobre amarillo es el contraste del
            post-it de verdad, y el mismo en tema claro y en oscuro.
            Las notas van en `warning`, que es el ámbar del tema de quien lo
            usa y no un hex clavado aquí: resuelve a un amarillo que contrasta
            con el fondo del panel en tema claro y en oscuro, y un hex fijo se
            apagaría en uno de los dos. `yellow` a secas salía deslavado sobre
            el gris; en negritas, además, pesa lo que pesa una nota a mano. */}
        {altoNotas > 0 ? (
          <Box flexDirection="column" height={altoNotas} overflow="hidden" flexShrink={0}>
            <Text bold color="black" backgroundColor="yellow">
              {recortar(
                ` NOTAS${restan > 0 ? ` · +${restan}` : ''}${post.enGit ? ' · SE SUBE A GIT: git rm --cached NOTAS.md' : ''} `,
                width,
              ).padEnd(width)}
            </Text>
            {pintadas.map((nota, i) => (
              // La fila entera es el ámbito del hover: la equis se enciende
              // apuntando a cualquier parte de la nota y no solo al glifo, que
              // en un terminal es un blanco de un carácter.
              <Box key={`nota-${i}`} flexDirection="row">
                <Button
                  key={`quitar-${i}`}
                  plain
                  dimColor
                  label="×"
                  hover={{ color: 'red', bold: true }}
                  onPress={() => {
                    // Sin `await` y con el fallo tragado: lo que se dibuja no
                    // espera a un botón, y un post-it que no se deja escribir
                    // no puede tirar el panel. El ciclo de 15 s lo recupera.
                    void quitarPorNumero($, i, post.lines[i] ?? '').catch(() => {})
                  }}
                />
                <Text> </Text>
                <Box flexDirection="column">
                  {nota.map((l, j) => (
                    <Text key={`fila-${j}`} bold color="warning">
                      {l}
                    </Text>
                  ))}
                </Box>
              </Box>
            ))}
          </Box>
        ) : null}
        <Box flexDirection="column" height={arriba} overflow="hidden" flexShrink={0}>
          {/* La barra del título, de ancho completo, y la `↻` pegada a su
              borde derecho: `inverse` pinta el fondo del color y el texto del
              fondo, así que el rótulo se lee como un título y el botón, dentro
              de él, sale en negritas y se encuentra sin buscarlo. En la línea
              de la fecha —donde estuvo primero— quedaba en gris apagado entre
              dos cifras, que es justo donde no se ve.
              El glifo va como `Text` hijo del `Button` y no como su `label`:
              un `Button` no tiene `inverse` ni `color` propios, y sus hijos de
              texto se dibujan en su lugar, así que es la única manera de que
              el botón lleve el mismo fondo que la barra en vez de abrir un
              hueco del color del panel. El `label` se queda nombrándolo, que
              es lo que lee quien no ve el glifo.
              `plain` es lo que lo deja sin adornos: sin él, el terminal le
              dibuja sus corchetes —`[ ↻ ]`— y dentro de la barra eso es un
              botón pegado encima del título en vez de parte de él.
              La fila lleva clave porque es el ámbito del hover, como la de
              cada nota: la `↻` se enciende apuntando a cualquier parte del
              título y no solo al glifo, que en un terminal es un blanco de un
              carácter.
              Mientras corre no hay botón: el aviso entra en la propia barra y
              se queda con su sitio. Un control que se deja pulsar y no hace
              nada se pulsa tres veces, y el guion tarda. */}
          {/* Las filas de la cabecera no encogen: cuando lo de debajo no cabe en
              la caja, el motor encoge a los hijos para meterlo, y la que se
              quedaba en cero era la del marcador. Que lo pierda la mesa, que
              es la que tiene ventana. */}
          <Box key="titulo" flexDirection="row" flexShrink={0}>
            <Text bold inverse color="cyan">
              {recortar(
                `${titulo}${reg.fase === 'corriendo' ? '· REGENERANDO… ' : ''}`,
                Math.max(0, width - hueco),
              ).padEnd(Math.max(0, width - hueco))}
            </Text>
            {hueco > 0 ? (
              <Button
                key="regenerar"
                plain
                label="Regenerar la mesa"
                hover={{ color: 'yellow' }}
                onPress={() => {
                  // Sin `await` y con el fallo tragado, como la equis del
                  // post-it: lo que se dibuja no espera a un botón, y un guion
                  // que revienta no puede tirar el panel. Lo que pasó se lee en
                  // la línea de abajo.
                  void regenerar($).catch(() => {})
                }}
              >
                <Text bold inverse color="cyan">
                  {' ↻ '}
                </Text>
              </Button>
            ) : null}
          </Box>
          {/* La línea de la cuenta, y en su borde las dos flechas cuando sobra
              mesa: la rueda y las flechas del teclado mueven la ventana, pero
              un panel no enseña ninguna de las dos cosas, y un control que se
              ve se encuentra sin saber el atajo. Van en el mismo `plain` que
              la `↻` del título, y desaparecen con la mesa que cabe entera. */}
          <Box key="cuenta" flexDirection="row" flexShrink={0}>
            {/* En negritas y no apagada: con el marcador debajo, las dos líneas
                de cifras son lo que se lee de un vistazo bajo el título, y una
                en gris y la otra en color no se leían como un par. */}
            <Text bold>
              {/* Rellenada hasta el borde, como el título con su `↻`: así las
                  flechas se van al lado derecho de la fila en lugar de quedarse
                  pegadas al final de la cuenta, donde la línea cambia de largo
                  —la fecha, el número de tickets— y las flechas bailaban de
                  sitio en cada regeneración.
                  Lo que se les reserva son cuatro columnas: el glifo de cada una
                  y el espacio que la separa de lo de al lado. */}
              {cut(
                `${total} tickets · ${m.hilos.length} hilos${asoma} · generada ${m.generated}`,
                Math.max(10, width - (sobra ? 4 : 0)),
              ).padEnd(sobra ? Math.max(0, width - 4) : 0)}
            </Text>
            {sobra ? (
              <Button
                key="subir"
                plain
                label="Subir la mesa"
                hover={{ color: 'yellow' }}
                onPress={mover(-pagina)}
              >
                {/* La que no puede moverse **pierde las negritas** en vez de
                    ganar un `dimColor`: el par se pelea, y lo que se quiere
                    decir —esta flecha está gastada— se dice igual quitando
                    peso. */}
                <Text bold={desde !== 0} dimColor={desde === 0}>{' ▲'}</Text>
              </Button>
            ) : null}
            {sobra ? (
              <Button
                key="bajar"
                plain
                label="Bajar la mesa"
                hover={{ color: 'yellow' }}
                onPress={mover(pagina)}
              >
                <Text bold={desde < tope} dimColor={desde >= tope}>{' ▼'}</Text>
              </Button>
            ) : null}
          </Box>
          {/* El marcador de la semana: lo que entró contra lo que salió, del
              Team entero y sin nombres. Una sola fila, y debajo de la cuenta
              porque es de la misma familia —cifras de la mesa, no tickets— y
              porque así la mesa no pierde más de una.
              Va en trozos y no en un `Text` con todo dentro porque cada cifra
              tiene su color y en este motor el color es del `Text`: ámbar lo
              que entra, verde lo que sale, el neto del color de su signo, y lo
              tuyo en negritas sin color, que es lo único que habla de ti.
              Quien decide qué cabe es `trozosDePulso`, no el terminal: una fila
              que envuelve descuadra la ventana de la mesa, que reparte filas
              contando una por ticket. */}
          {marcador.length > 0 ? (
            <Box key="pulso" flexDirection="row" flexShrink={0}>
              {/* La fila entera en negritas, como la de la cuenta: lo que
                  separa una cifra de otra es el color, no el peso. El rótulo y
                  los separadores van en negritas y **sin color**, que es lo que
                  los deja detrás de las cifras sin apagarlos: `dimColor` y
                  `bold` juntos se pelean —uno baja la intensidad y el otro la
                  sube— y cada terminal resuelve ese par a su manera. */}
              {marcador.map((t, i) => (
                <Text
                  key={`pulso-${i}`}
                  bold
                  {...(t.tono === 'abren'
                    ? { color: 'warning' as const }
                    : t.tono === 'cierran' || t.tono === 'gana'
                      ? { color: 'success' as const }
                      : t.tono === 'pierde'
                        ? { color: 'error' as const }
                        : {})}
                >
                  {t.text}
                </Text>
              ))}
            </Box>
          ) : null}
          {m.error ? (
            <Box key="error-mesa" flexShrink={0}>
              <Text color="red">{recortar(m.error, width)}</Text>
            </Box>
          ) : null}
          {pista ? (
            <Box key="pista" flexShrink={0}>
              <Text dimColor>{recortar(pista, width)}</Text>
            </Box>
          ) : null}
          {motivo ? (
            <Box key="motivo" flexShrink={0}>
              <Text color="warning">{recortar(motivo, width)}</Text>
            </Box>
          ) : null}
          {reg.error ? (
            <Box key="error-regen" flexShrink={0}>
              <Text color="red">{recortar(reg.error, width)}</Text>
            </Box>
          ) : null}
          {ventana}
          {/* La carrera, pegada al fondo de la caja de la mesa —el hueco de
              encima crece— para que se quede justo encima de la raya de los
              mensajes aunque la mesa tenga pocos tickets, y fija mientras la
              ventana se desplaza: es el pie de la mesa, no una fila más.
              Las cifras de los demás van apagadas y las tuyas en negritas y
              sin color, como lo tuyo en el marcador; nunca las dos cosas a la
              vez en el mismo texto, que `bold` y `dimColor` se pelean. */}
          {carrera ? <Box key="hueco-carrera" flexGrow={1} /> : null}
          {carrera ? (
            <Box key="carrera" flexDirection="column" flexShrink={0}>
              {/* La misma raya fina que separa los mensajes: la carrera es
                  otra sección, y una fila en blanco no lo decía al desplazar. */}
              <Text key="raya-carrera" color="black">
                {'─'.repeat(width)}
              </Text>
              {[carrera.cifras, carrera.flechas].map((fila, i) => (
                <Box key={`carrera-${i}`} flexDirection="row">
                  {fila.map((t, j) => (
                    <Text key={`c-${i}-${j}`} {...(t.tu ? { bold: true } : { dimColor: true })}>
                      {t.text}
                    </Text>
                  ))}
                </Box>
              ))}
              <Text key="pista">{carrera.pista}</Text>
            </Box>
          ) : null}
        </Box>
        <Box flexDirection="column" height={abajo || undefined} overflow="hidden" flexShrink={0}>
          {/* Una raya fina, no una fila con el fondo pintado: esa salía gruesa.
              Negra como el rótulo, que es lo que contrasta en este tema; en uno
              oscuro las dos se verían apagadas y habría que subirlas de color. */}
          <Text color="black">{'─'.repeat(width)}</Text>
          <Text bold color="black">{`Últimos mensajes (${ultimos.length})`}</Text>
          {ultimos.length === 0 ? <Text dimColor>Nada todavía en este repo.</Text> : null}
          {ultimos.slice(0, caben).map((p, i) => (
            <Text key={`${p.at}-${i}`} dimColor={i > 0}>
              {`${hora(p.at)} ${cut(p.text, Math.max(10, width - 6))}`}
            </Text>
          ))}
        </Box>
      </Box>
    )
  })
}

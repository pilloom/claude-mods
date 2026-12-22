import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement, RenderSurface } from 'claude-code'

import type { Hilo, Mesa, Notas, Pr, Prompt, PrsAbiertos, Regen, Ticket } from '../types'
import {
  anadirNota,
  anchoEnTerminal,
  barraDeTitulo,
  buscarHilo,
  carreraDe,
  claveDeRama,
  clavesPosibles,
  claveVigente,
  colocarHilos,
  comandoDe,
  conPegados,
  conVigente,
  devolverNota,
  DIAS_ESPERANDO,
  diasEsperando,
  diasParado,
  dichoBloqueo,
  envolver,
  filtrarHilos,
  fraseDeAnalizar,
  fraseDeArranque,
  fraseDeExplicar,
  CAMPOS_PRS,
  GUIONES,
  JQ_PRS,
  leerChecks,
  leerPr,
  leerPrs,
  llevaHueco,
  MARCA_PR,
  nombreDeHilo,
  nombreDeSesion,
  nombresDeHilos,
  ordenesParaAbrir,
  parseHistory,
  parseMesa,
  parseNotas,
  prPorTicket,
  queToca,
  quitarNota,
  quitarNotaN,
  recortar,
  tonoDeTicket,
  trozosDePr,
  trozosDePulso,
  trozosDeTicket,
  urlDeTicket,
  viejos,
  textoDeNota,
} from './parse'
import type { Borrada, Viejo } from './parse'
import { activos, fechaLocal, generar, problemaDeConfig } from './generador'
import type { ConfigJira } from './generador'
import { clienteJira } from './jira'
import {
  combinarJira,
  CONFIG_LOCAL,
  CONFIG_REPO,
  conHilo,
  conSiguiente,
  conSupervision,
  leerConfigDeRepo,
  leerConfigLocal,
  leerCredenciales,
  opcionesDe,
  rutaDeCredenciales,
  sitioAtlassian,
} from './config'
import { pendientes, propuesta, proyectosDe, rutasDeCredencialesEn, teamDe, textoDe } from './migrar'
import type { Datos } from './migrar'
import type { ConfigDeRepo, ConfigLocal, Credenciales, OpcionesJira } from './config'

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
/**
 * Lo que los botones le comen a cada nota: la equis y su espacio delante, y
 * detrás un espacio y el ▶️, que es un emoji de dos columnas (1.30.0).
 */
const MARGEN = 5
/** Cuánto tiempo se puede deshacer una nota quitada con la equis. */
const DESHACER_MS = 10_000
/** El clip que suena al acabar el turno; es un fichero del propio mod. */
const SONIDO = 'sounds/listo.wav'
/** La herramienta del mod, como la nombra el motor y la llama el modelo. */
const HERRAMIENTA = 'mcp__mi-mesa__nota'
/** La herramienta con la que Claude regenera la mesa (1.15.0). */
const HERRAMIENTA_MESA = 'mcp__mi-mesa__mesa'
/** La herramienta con la que Claude pasa un repo del guion al generador (1.17.0). */
const HERRAMIENTA_MIGRAR = 'mcp__mi-mesa__migrar'
/** La herramienta con la que Claude marca el ticket que propone seguir (1.22.0). */
const HERRAMIENTA_SIGUIENTE = 'mcp__mi-mesa__siguiente'
/** Lo que hay que contestar para que `migrar` escriba el `.mi-mesa.json`. */
const CREA = 'Crear y regenerar'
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
/** Cada cuánto se le pregunta a GitHub por el PR; la rama se mira en cada ciclo. */
const PR_CADA_MS = 60_000
/** Lo que se espera a `gh` antes de dejarlo para la próxima. */
const PR_TIMEOUT = 20_000
/** El color de cada trozo de la línea del PR; lo que falta va sin él. */
const COLOR_PR = { bien: 'success', mal: 'error', espera: 'warning', fusionado: 'magenta' } as const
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
 * La clave del ticket cuyo título se lee entero debajo de su fila, o vacío
 * (desde la 1.21.0). Lo abre y lo cierra el ojo de cada ticket.
 *
 * Uno solo y no un conjunto: es para leer un título que el ancho del panel
 * corta, no para desplegar la mesa entera, y abrir otro cierra el anterior.
 */
const abierto = atom({ plugin: 'mi-mesa', key: 'abierto' } as const, '')
/**
 * La clave del ticket que Claude propuso seguir, o vacío (desde la 1.22.0).
 * La pone la herramienta `siguiente` y la quita el ▶️ de ese ticket o la
 * siguiente propuesta.
 *
 * Desde la 1.24.0 se guarda también en `.mi-mesa.local.json`: el atom se
 * vacía al limpiar el contexto —que es justo lo que se hace antes de arrancar
 * el ticket propuesto—, al recargar el mod y al reiniciar, y la marca se perdía.
 */
const sugerido = atom({ plugin: 'mi-mesa', key: 'sugerido' } as const, '')
/**
 * Si ya se recuperó la marca guardada en esta vida del atom. Es un atom y no
 * una variable del módulo para que se vacíe a la vez que `sugerido`: así,
 * tras limpiar el contexto, se vuelve a leer del disco.
 */
const sugeridoLeido = atom({ plugin: 'mi-mesa', key: 'sugeridoLeido' } as const, false)
/**
 * El hilo fijado arriba, por su nombre, o vacío (1.45.0). Se guarda también en
 * `.mi-mesa.local.json`, como el 👉: es tuyo y de este repo.
 */
const fijado = atom({ plugin: 'mi-mesa', key: 'fijado' } as const, '')
/**
 * De qué repo se leyó ya el fijado, o vacío. La carpeta y no un sí o no: si la
 * sesión cambia de repo, el fijado de uno no vale en el otro.
 */
const fijadoLeido = atom({ plugin: 'mi-mesa', key: 'fijadoLeido' } as const, '')
/** Los hilos que abriste para mirarlos teniendo otro fijado. No se guarda: es un vistazo. */
const desplegados = atom({ plugin: 'mi-mesa', key: 'desplegados' } as const, [] as string[])
/**
 * Los que el botón «¿Qué toca ahora?» ya propuso (1.39.0), para que pulsarlo
 * otra vez dé otro. Se guardan todos y no solo el último: si entretanto un PR se
 * pone en rojo, ese no está aquí y sale el primero.
 */
const propuestos = atom({ plugin: 'mi-mesa', key: 'propuestos' } as const, [] as string[])
/**
 * Los tickets viejos que dijiste que siguen valiendo, y qué día (1.41.0);
 * `null` mientras no se toque en esta vida del atom, y manda `$.store`.
 */
const vigentes = atom({ plugin: 'mi-mesa', key: 'vigentes' } as const, null as Record<string, string> | null)
const VIGENTES = 'vigentes'
/**
 * Los viejos que ya se mandaron analizar (1.41.0): solo esos se ofrecen a
 * cerrar. Se vacía al limpiar el contexto, que es donde estaba el análisis.
 */
const analizados = atom({ plugin: 'mi-mesa', key: 'analizados' } as const, [] as string[])
/** Cuántos se analizan de una vez: cada uno es leer código y Jira, y más no se leen con calma. */
const TANDA = 5
/**
 * Si los últimos mensajes están plegados (1.25.0); vacío mientras no se haya
 * pulsado en esta vida del atom, y entonces manda lo guardado en `$.store`,
 * que es lo que sobrevive a limpiar el contexto y a reiniciar.
 */
const mensajes = atom({ plugin: 'mi-mesa', key: 'mensajes' } as const, '')
/** Lo mismo para el post-it (1.28.0), que se pliega por su cuenta. */
const postit = atom({ plugin: 'mi-mesa', key: 'postit' } as const, '')
/** Las claves de `$.store` con esas dos preferencias: una para todos tus repos. */
const PLEGADOS = 'mensajesPlegados'
const NOTAS_PLEGADAS = 'notasPlegadas'
/**
 * La casilla de buscar que se dibuja (1.25.0): con qué texto nace y cuántas ha
 * habido, que va en su `key`. Lo tecleado es del motor hasta que se dibuja otra
 * casilla, y Enter se la vacía: conservar su texto, o quitarlo con la ×, es
 * dibujar una nueva. El teclado sigue en ella hasta Esc, que es del motor.
 */
const casilla = atom({ plugin: 'mi-mesa', key: 'casilla' } as const, { vez: 0, texto: '' })
/** Lo escrito en la casilla de buscar; vacío, la mesa entera. */
const filtro = atom({ plugin: 'mi-mesa', key: 'filtro' } as const, '')
/**
 * Qué hace la sesión (1.26.0), que es lo que enciende y apaga los botones del
 * pie: con Claude trabajando, un «Sí» se quedaría en cola y acabaría
 * contestando a una pregunta que nadie había leído todavía.
 */
const estado = atom({ plugin: 'mi-mesa', key: 'estado' } as const, 'idle')
/** El nombre de esta sesión (1.29.0), para la barra del título; vacío, sin él. */
const sesion = atom({ plugin: 'mi-mesa', key: 'sesion' } as const, '')
/** El PR de la rama actual (1.32.0), para la línea de debajo del título. */
const pr = atom({ plugin: 'mi-mesa', key: 'pr' } as const, { donde: '', at: 0 } as Pr)
/** Los PR abiertos del repositorio (1.35.0), para la fila de cada ticket. */
const prs = atom({ plugin: 'mi-mesa', key: 'prs' } as const, { root: '', at: 0, prs: [] } as PrsAbiertos)
/** Si el tema de `/config` es claro u oscuro; vacío si no se sabe (`auto`). */
const tema = atom({ plugin: 'mi-mesa', key: 'tema' } as const, '' as '' | 'claro' | 'oscuro')
/**
 * Las notas quitadas con la equis que aún se pueden devolver (1.30.0), la
 * última al final. Una lista y no una sola: quitar dos seguidas no puede dejar
 * la primera sin vuelta atrás.
 */
const borradas = atom({ plugin: 'mi-mesa', key: 'borradas' } as const, [] as Borrada[])

/**
 * Los colores del pie, fondo y letra dichos los dos: con `inverse` la letra era
 * del color del fondo del tema, y en uno claro el `Clear` salía blanco sobre
 * amarillo, que no se lee.
 */
const PIE = { franja: '#3A3A3A', apagado: '#A0A0A0', si: '#2F7D3B', no: '#C62F35', clear: '#F5D90A', exit: '#E0E0E0' } as const

/**
 * El fondo de la cabecera, del PR a la semana (1.32.0), y el de la carrera al pie
 * (1.36.0), que es del mismo pulso: en medio, los tickets van sin él. Es el azul
 * del título, más bajo. Dos, porque el texto que va encima es el del tema: negro
 * en uno claro y blanco en uno oscuro. Sin saber cuál es, no se pinta, que siempre se lee.
 */
const FONDO_CABECERA = { claro: '#D6EAF5', oscuro: '#17394A' } as const

/**
 * La fila del ticket de la rama actual (1.34.0). Fondo y letra dichos los dos,
 * como en el pie: así se lee igual en un tema claro, en uno oscuro y en `auto`.
 */
const FILA_ACTUAL = { fondo: '#BFE3C0', letra: '#000000' } as const

/** Mira si el tema es claro u oscuro, para el fondo de la cabecera. */
async function refreshTema($: EngineInterface): Promise<void> {
  try {
    const valor = String((await $.config.list()).find(f => f.key === 'theme')?.value ?? '')
    const es = /light/iu.test(valor) ? 'claro' : /dark/iu.test(valor) ? 'oscuro' : ''
    if ((await read($, tema)) !== es) await update($, tema, () => es)
  } catch {
    // Sin saberlo, la cabecera se queda como estaba.
  }
}

/**
 * Hace lo de un botón del pie, solo si la sesión está parada de verdad.
 *
 * Se le pregunta al motor en la pulsación y no se fía de lo dibujado, que
 * puede ir un paso por detrás. Los botones se apagan ya, sin esperar al
 * evento: un doble clic no manda dos respuestas.
 */
async function alPie($: EngineInterface, hacer: () => Promise<unknown>): Promise<void> {
  if ((await read($, estado)) !== 'idle') return
  await update($, estado, () => 'busy')
  try {
    if (((await $.session.info()).state?.status ?? 'idle') === 'idle') await hacer()
    else $.ui.toast('Claude está ocupado: no se envió nada')
  } catch {
    $.ui.toast('No se pudo enviar')
  } finally {
    const ahora = await $.session.info().catch(() => undefined)
    await update($, estado, () => ahora?.state?.status ?? 'idle')
  }
}

/**
 * Pone el estado que dice el motor, en cada ciclo (1.41.1).
 *
 * 🔴 Sin el evento `session.state`, que lo diría al momento: no existe en la
 * 2.1.332, la `stable`, y un evento que el motor no conoce no deja cargar el
 * módulo entero. Ni con `try`: lo rechaza al leer el código, sin ejecutarlo.
 */
async function refreshEstado($: EngineInterface): Promise<void> {
  try {
    const status = (await $.session.info()).state?.status
    if (status && status !== (await read($, estado))) await update($, estado, () => status)
  } catch {
    // Sin saberlo se queda el que pusieron los turnos.
  }
}

/*
 * Dos parejas casi iguales y no una con el atom de parámetro: el motor exige
 * que cada `read` y cada `update` nombre su atom, para saber qué toca el mod.
 */

/** Si los mensajes van plegados: lo pulsado aquí o, si nada, lo guardado. */
async function estanPlegados($: EngineInterface): Promise<boolean> {
  const aqui = await read($, mensajes)
  if (aqui) return aqui === 'plegados'
  return (await $.store.get(PLEGADOS).catch(() => undefined)) === true
}

/** Pliega o despliega los mensajes, y lo guarda para la próxima sesión. */
async function plegarMensajes($: EngineInterface, plegar: boolean): Promise<void> {
  await update($, mensajes, () => (plegar ? 'plegados' : 'abiertos'))
  await $.store.set(PLEGADOS, plegar)
}

/** Si las notas van plegadas (1.28.0), igual que los mensajes. */
async function estanNotasPlegadas($: EngineInterface): Promise<boolean> {
  const aqui = await read($, postit)
  if (aqui) return aqui === 'plegados'
  return (await $.store.get(NOTAS_PLEGADAS).catch(() => undefined)) === true
}

/** Pliega o despliega las notas, y lo guarda para la próxima sesión. */
async function plegarNotas($: EngineInterface, plegar: boolean): Promise<void> {
  await update($, postit, () => (plegar ? 'plegados' : 'abiertos'))
  await $.store.set(NOTAS_PLEGADAS, plegar)
}

/** Los que siguen valiendo, del disco: otra sesión puede haber apuntado alguno. */
async function vigentesGuardados($: EngineInterface): Promise<Record<string, string>> {
  const v: unknown = await $.store.get(VIGENTES).catch(() => undefined)
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v).filter((x): x is [string, string] => typeof x[1] === 'string'))
}

/** Filtra la mesa por lo escrito y vuelve arriba: la ventana era de otra lista. */
async function buscarEnMesa($: EngineInterface, texto: string): Promise<void> {
  await update($, filtro, () => texto.trim())
  await update($, vista, () => 0)
}

/** Deja la casilla con ese texto y la mesa filtrada por él; vacío, entera. */
async function fijarBusqueda($: EngineInterface, texto: string): Promise<void> {
  await buscarEnMesa($, texto)
  await update($, casilla, c => ({ vez: c.vez + 1, texto: texto.trim() }))
}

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
 * Los hilos como se dibujan: con una búsqueda, lo que casa de toda la mesa; sin
 * ella, el fijado arriba y los demás plegados (1.45.0). Lo usan el dibujado y el
 * `ui.scroll`, que tienen que contar las mismas filas.
 */
function hilosALaVista(hilos: readonly Hilo[], busca: string, fijo: string, abiertos: readonly string[]): Hilo[] {
  return busca ? filtrarHilos(hilos, busca) : colocarHilos(hilos, fijo, abiertos)
}

/**
 * Cuántas filas ocupa la mesa aplanada: el rótulo de cada hilo, sus tickets —si
 * no está plegado— y las filas en blanco entre hilos.
 *
 * La cuenta la necesitan los dos lados de la ventana —el que dibuja y el
 * `ui.scroll` que la mueve— y tiene que ser la misma en los dos, que es por lo
 * que vive aquí y no dentro del dibujado.
 */
function filasDeMesa(m: Mesa): number {
  return m.hilos.reduce((n, h, i) => n + 1 + (h.plegado ? 0 : h.tickets.length) + (llevaHueco(m.hilos, i) ? 1 : 0), 0)
}

/** `s` con espacios hasta `cols` columnas, contando los emojis como el terminal. */
function rellenar(s: string, cols: number): string {
  return s + ' '.repeat(Math.max(0, cols - anchoEnTerminal(s)))
}

/**
 * En qué fila de la mesa aplanada está un ticket tuyo, con la misma cuenta
 * que `filasDeMesa`; `undefined` si no está o es un padre de contexto.
 */
function filaDeTicket(m: Mesa, clave: string): number | undefined {
  let fila = 0
  for (const [i, hilo] of m.hilos.entries()) {
    if (llevaHueco(m.hilos, i)) fila++
    fila++
    if (hilo.plegado) continue
    for (const t of hilo.tickets) {
      if (t.key === clave && !t.contexto) return fila
      fila++
    }
  }
  return undefined
}

/**
 * Marca el ticket que Claude propone seguir y lleva la ventana hasta él.
 *
 * Solo una clave que esté en la mesa y sea tuya: un ticket que no está no
 * tiene fila que marcar, y decirlo es lo que hace que Claude no dé por hecho
 * que se marcó.
 */
async function marcarSiguiente($: EngineInterface, pedida: string): Promise<string> {
  const clave = pedida.trim().toUpperCase()
  if (!clave) return 'Falta la clave del ticket; no se marcó nada.'
  await refresh($)
  const m = await read($, mesa)
  if (filaDeTicket(m, clave) === undefined) return `${clave} no está en la mesa de este repo; no se marcó nada.`
  await update($, sugerido, () => clave)
  await guardarSiguiente($, clave)
  // Si su hilo está plegado se abre: una marca que no se ve no sirve (1.45.0).
  const fijo = await read($, fijado)
  const suyo = colocarHilos(m.hilos, fijo).find(h => h.plegado && h.tickets.some(t => t.key === clave))
  if (suyo) await update($, desplegados, prev => [...new Set([...prev, nombreDeHilo(suyo.title)])])
  const fila = filaDeTicket({ ...m, hilos: colocarHilos(m.hilos, fijo, await read($, desplegados)) }, clave) ?? 0
  // Una fila por encima, para que se vea el contexto; el dibujado recorta.
  await update($, vista, () => Math.max(0, fila - 1))
  return `${clave} quedó marcado en el panel como el siguiente.`
}

/**
 * Lo que hace «¿Qué toca ahora?» (1.39.0): marca con el 👉 el primero de
 * `queToca` que no haya propuesto ya, y al acabar la lista vuelve a empezar. Con
 * un hilo fijado, primero los suyos (1.45.0).
 *
 * El porqué no se guarda: el dibujado lo saca de la misma lista, y así no dice
 * «su PR falla» cuando ya pasa.
 */
async function proponer($: EngineInterface): Promise<void> {
  await refresh($)
  const m = await read($, mesa)
  const claves = m.hilos.flatMap(h => h.tickets.map(t => t.key))
  const suyos = new Set(colocarHilos(m.hilos, await read($, fijado)).filter(h => h.fijado).flatMap(h => h.tickets.map(t => t.key)))
  const todos = queToca(m, prPorTicket((await read($, prs)).prs, claves))
  const lista = [...todos.filter(c => suyos.has(c.clave)), ...todos.filter(c => !suyos.has(c.clave))]
  const marcado = await read($, sugerido)
  const vistos = await read($, propuestos)
  const otros = lista.filter(c => c.clave !== marcado)
  const nuevo = otros.find(c => !vistos.includes(c.clave))
  const elegido = nuevo ?? otros[0] ?? lista[0]
  if (!elegido) return
  await update($, propuestos, prev => (nuevo ? [...prev, elegido.clave] : [elegido.clave]))
  await marcarSiguiente($, elegido.clave)
}

/**
 * Guarda el ticket que sigue en `.mi-mesa.local.json` (`undefined`: lo
 * quita), apuntando el fichero en `.git/info/exclude`. Lo que falle aquí no
 * deshace la marca: el panel la sigue pintando esta sesión.
 */
async function guardarSiguiente($: EngineInterface, clave: string | undefined): Promise<void> {
  try {
    const { root } = await repoOf($)
    const fichero = `${root}/${CONFIG_LOCAL}`
    const existe = await $.fs.exists(fichero)
    if (existe && !(await dentro($, root, fichero))) return
    const antes = existe ? await $.fs.read(fichero) : undefined
    let actual: string | undefined
    try {
      actual = antes ? leerConfigLocal(antes).siguiente : undefined
    } catch {
      actual = undefined
    }
    // Sin cambios no se escribe: quitar una marca que no había no crea el fichero.
    if (actual === clave) return
    await $.fs.write(fichero, conSiguiente(antes, clave))
    await ignorar($, root, CONFIG_LOCAL, 'Lo tuyo de «Mi mesa» en este repo: no es del equipo.')
  } catch {
    // Sin disco no hay recuerdo, y nada más.
  }
}

/**
 * Trae del disco la marca guardada, una vez por vida del atom y con la mesa
 * ya leída: si el ticket sigue en la mesa vuelve el 👉; si ya no está —se
 * cerró, o la mesa nueva no lo trae—, la marca se borra para que no reaparezca
 * cuando vuelva. Una marca puesta en esta sesión manda sobre la guardada.
 */
async function recuperarSiguiente($: EngineInterface): Promise<void> {
  if (await read($, sugeridoLeido)) return
  const m = await read($, mesa)
  if (m.error || m.hilos.length === 0) return
  await update($, sugeridoLeido, () => true)
  if (await read($, sugerido)) return
  const { root } = await repoOf($)
  const fichero = `${root}/${CONFIG_LOCAL}`
  if (!(await $.fs.exists(fichero)) || !(await dentro($, root, fichero))) return
  let guardada: string | undefined
  try {
    guardada = leerConfigLocal(await $.fs.read(fichero)).siguiente
  } catch {
    return
  }
  if (!guardada) return
  if (filaDeTicket(m, guardada) === undefined) await guardarSiguiente($, undefined)
  else await update($, sugerido, prev => prev || guardada)
}

/**
 * Fija un hilo arriba, o lo suelta con el nombre vacío (1.45.0). Se empieza de
 * nuevo por arriba, con los demás plegados y «¿Qué toca ahora?» sin memoria: si
 * no, no volvería a proponer los del hilo que acabas de elegir.
 */
async function fijarHilo($: EngineInterface, nombre: string): Promise<void> {
  await update($, fijado, () => nombre)
  await update($, desplegados, () => [])
  await update($, propuestos, () => [])
  await update($, vista, () => 0)
  try {
    const { root } = await repoOf($)
    const fichero = `${root}/${CONFIG_LOCAL}`
    const existe = await $.fs.exists(fichero)
    if (existe && !(await dentro($, root, fichero))) return
    // Soltar lo que no se guardó no crea el fichero.
    if (!existe && !nombre) return
    await $.fs.write(fichero, conHilo(existe ? await $.fs.read(fichero) : undefined, nombre || undefined))
    await ignorar($, root, CONFIG_LOCAL, 'Lo tuyo de «Mi mesa» en este repo: no es del equipo.')
  } catch {
    // Sin disco sigue fijado en esta sesión, y nada más.
  }
}

/**
 * Trae del disco el hilo fijado, una vez por repo y vida del atom, y suelta el
 * que ya no está en la mesa. Eso se avisa: si no, la mesa cambiaría de forma sola
 * y parecería un fallo.
 */
async function recuperarHilo($: EngineInterface): Promise<void> {
  const m = await read($, mesa)
  // Una mesa que no se pudo leer no dice que el hilo se acabara.
  if (m.error || m.hilos.length === 0) return
  const { root } = await repoOf($)
  if ((await read($, fijadoLeido)) !== root) {
    let guardado = ''
    try {
      const fichero = `${root}/${CONFIG_LOCAL}`
      if ((await $.fs.exists(fichero)) && (await dentro($, root, fichero))) guardado = leerConfigLocal(await $.fs.read(fichero)).hilo ?? ''
    } catch {
      // Uno que no se lee es como no tener ninguno fijado.
    }
    await update($, fijadoLeido, () => root)
    await update($, fijado, () => guardado)
  }
  const fijo = await read($, fijado)
  if (!fijo || nombresDeHilos(m.hilos).includes(fijo)) return
  await fijarHilo($, '')
  $.ui.toast(`«${fijo}» ya no tiene tickets en tu mesa: se soltó`)
}

/** `/mi-mesa hilo [nombre]`: fija ese hilo o, sin nombre, suelta el que haya (1.45.0). */
async function hiloPorOrden($: EngineInterface, texto: string): Promise<string> {
  const { hilos } = await read($, mesa)
  const fijo = await read($, fijado)
  if (!texto) {
    if (fijo) {
      await fijarHilo($, '')
      return `«${fijo}» suelto: la mesa vuelve a su orden.`
    }
    return hilos.length === 0
      ? 'No hay hilos en la mesa de este repo.'
      : `Di cuál: /mi-mesa hilo <nombre>. Hay ${hilos.map(h => nombreDeHilo(h.title)).join(', ')}.`
  }
  const casan = buscarHilo(hilos, texto)
  const [uno] = casan
  if (uno === undefined) return `Ningún hilo de la mesa se llama «${texto}»; no se fijó nada.`
  if (casan.length > 1) return `«${texto}» casa con varios: ${casan.join(', ')}. No se fijó ninguno.`
  await fijarHilo($, uno)
  return `«${uno}» fijado arriba, solo para ti en este repo. /mi-mesa hilo lo suelta.`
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

/**
 * Un `.mi-mesa.json` que no está en la raíz —hasta tres carpetas por debajo,
 * sin `node_modules` ni `.git`—, como ruta relativa; `undefined` si no hay.
 *
 * El `find` se guarda cinco minutos por repo: el ciclo de 15 s pasa por aquí
 * y en un monorepo no es gratis. Al pulsar la ↻ (`fresco`) se mira de nuevo.
 */
const perdidas = new Map<string, { at: number; ruta?: string }>()
async function configPerdida($: EngineInterface, root: string, fresco = false): Promise<string | undefined> {
  const visto = perdidas.get(root)
  if (!fresco && visto && Date.now() - visto.at < 300_000) return visto.ruta
  let ruta: string | undefined
  try {
    const { exitCode, stdout } = await $.process.run(
      ['find', root, '-mindepth', '2', '-maxdepth', '4', '(', '-name', 'node_modules', '-o', '-name', '.git', ')', '-prune', '-o', '-name', CONFIG_REPO, '-print'],
      { timeoutMs: 5_000 },
    )
    const primera = exitCode === 0 ? stdout.split('\n').find(l => l.trim()) : undefined
    ruta = primera ? primera.trim().slice(root.replace(/\/+$/u, '').length + 1) : undefined
  } catch {
    ruta = undefined
  }
  perdidas.set(root, { at: Date.now(), ...(ruta ? { ruta } : {}) })
  return ruta
}

/**
 * Dónde cae de verdad una ruta, siguiendo enlaces; `undefined` si el motor no
 * lo sabe (un test con el disco en memoria, una ruta que no se deja mirar).
 */
async function realDe($: EngineInterface, ruta: string): Promise<{ real?: string; enlace: boolean } | undefined> {
  try {
    const st = await $.fs.stat(ruta, { resolve: true })
    return { enlace: st.isLink === true, ...(st.realPath ? { real: st.realPath } : {}) }
  } catch {
    return undefined
  }
}

/**
 * Si `ruta` —un fichero del repo que el mod lee o escribe— se queda dentro del
 * repo (desde la 1.15.0).
 *
 * 🔴 Un repo puede commitear `NOTAS.md` o `docs/MI-MESA.md` como **enlace
 * simbólico**, y `$.fs` sigue los enlaces: un `NOTAS.md → ~/.config/…/jira.env`
 * pintaba el token en el post-it —y la herramienta `nota` se lo pasaba al
 * modelo—, y un `docs/MI-MESA.md → ~/.zshrc` hacía que la ↻ lo reescribiera.
 * Así que no se toca nada que sea un enlace ni que, siguiendo los de las
 * carpetas, caiga fuera de la raíz real del repo. Para un fichero que aún no
 * existe se mira su carpeta, que es lo que decide dónde se escribiría.
 */
async function dentro($: EngineInterface, root: string, ruta: string): Promise<boolean> {
  const raiz = (await realDe($, root))?.real ?? root
  let mira = ruta
  while (mira.length > root.length && !(await $.fs.exists(mira).catch(() => false))) {
    mira = mira.slice(0, mira.lastIndexOf('/'))
  }
  if (mira.length <= root.length) return true
  const r = await realDe($, mira)
  if (!r) return true
  if (mira === ruta && r.enlace) return false
  return r.real === undefined || r.real === raiz || r.real.startsWith(`${raiz}/`)
}

/** Lo que dice el fichero de credenciales que nombra el repo, o por qué no. */
async function credencialesDe(
  $: EngineInterface,
  root: string,
  ruta: string,
): Promise<{ cred?: Credenciales; aviso?: string }> {
  const abs = rutaDeCredenciales(ruta, await casa($))
  if (!abs)
    return ruta.startsWith('~/')
      ? { aviso: `No sé cuál es tu carpeta personal para leer ${ruta}` }
      : { aviso: `«credenciales» de ${CONFIG_REPO} tiene que ir en tu carpeta personal (~/…), y es «${ruta}»` }
  try {
    if (!(await $.fs.exists(abs))) return { aviso: `No encuentro ${ruta}, que nombra ${CONFIG_REPO}` }
    const st = await $.fs.stat(abs, { resolve: true })
    // Un fichero de verdad y pequeño: nada de dispositivos ni de lo que no
    // acabe nunca de leerse.
    if (st.kind !== 'file' || st.size > 16_384) return { aviso: `${ruta} no es un fichero de credenciales` }
    const raiz = (await realDe($, root))?.real ?? root
    const real = st.realPath ?? abs
    if (real === raiz || real.startsWith(`${raiz}/`))
      return { aviso: `${ruta} está dentro del repo: las credenciales van fuera, en tu carpeta personal` }
    return { cred: leerCredenciales(await $.fs.read(abs)) }
  } catch {
    return { aviso: `No se pudo leer ${ruta}` }
  }
}

/** Lo que `resolverJira` sabe del Jira de este repositorio. */
type Resuelto = {
  /** Con qué se generaría, si hay con qué. */
  cfg?: ConfigJira
  /** El repo tiene `.mi-mesa.json`: es del generador del mod, nunca del guion. */
  delRepo: boolean
  /** Lo que impide generar, dicho para arreglarlo; se pinta en rojo. */
  aviso?: string
}

/**
 * El Jira del generador para el repositorio de la sesión: `/config`, el
 * `.mi-mesa.json` del repo y el fichero de credenciales que nombre, juntos
 * por `combinarJira`.
 *
 * Con `.mi-mesa.json` el repo es del generador, esté completo o no: lo que
 * falte se dice en `aviso` en vez de volver callado al guion viejo, que es
 * justo lo que el fichero vino a dejar atrás.
 */
async function resolverJira($: EngineInterface, fresco = false): Promise<Resuelto> {
  const { root } = await repoOf($)
  let repo: ConfigDeRepo | undefined
  const f = `${root}/${CONFIG_REPO}`
  try {
    if (await $.fs.exists(f)) {
      if (!(await dentro($, root, f))) return { delRepo: true, aviso: `${CONFIG_REPO} es un enlace que sale del repo: no se lee` }
      repo = leerConfigDeRepo(await $.fs.read(f))
    }
  } catch (err) {
    return { delRepo: true, aviso: err instanceof Error ? err.message : String(err) }
  }
  if (!repo) {
    // Uno fuera de la raíz no se lee, y sin avisar la mesa saldría con el
    // proyecto y el Team de /config, que es global: los tickets de otro equipo.
    const perdido = await configPerdida($, root, fresco)
    if (perdido)
      return { delRepo: false, aviso: `Hay un ${CONFIG_REPO} en ${perdido}: muévelo a la raíz del repo, que es donde se lee` }
  }
  // Lo tuyo en este repo, sin versionar (1.18.0): uno roto se dice, como el del repo.
  let local: ConfigLocal | undefined
  const fl = `${root}/${CONFIG_LOCAL}`
  try {
    if ((await $.fs.exists(fl)) && (await dentro($, root, fl))) local = leerConfigLocal(await $.fs.read(fl))
  } catch (err) {
    return { delRepo: repo !== undefined, aviso: err instanceof Error ? err.message : String(err) }
  }
  const leido = repo?.credenciales ? await credencialesDe($, root, repo.credenciales) : {}
  const cfg = combinarJira(personal, repo, leido.cred, local)
  const problema = cfg ? problemaDeConfig(cfg) : undefined
  const delRepo = repo !== undefined
  if (cfg && !problema) return { cfg, delRepo }
  // Algo falta. Lo del fichero de credenciales va primero: es la causa más
  // probable de lo demás, y dice dónde mirar.
  // Sin token en ningún sitio, en un repo que todavía guarda su guion viejo:
  // ese guion sabía de dónde sacarlo, y se dice qué fichero apuntar (1.17.2).
  const pista = !leido.aviso && cfg && !cfg.token && !repo?.credenciales ? await credencialesDelGuion($, root) : undefined
  const aviso =
    leido.aviso ??
    (problema && pista ? `${problema}; o añade "credenciales": "${pista}" a ${CONFIG_REPO}, que es de donde lo leía el guion` : undefined) ??
    problema ??
    (delRepo
      ? repo?.proyectos?.length
        ? `Falta la URL de Jira: "jira" en ${CONFIG_REPO}, JIRA_URL en ${repo.credenciales ?? 'tu fichero de credenciales'}, o «Jira: URL» en /config`
        : `${CONFIG_REPO} no dice ningún proyecto: añade "proyectos": ["ABC"]`
      : undefined)
  return { ...(cfg ? { cfg } : {}), delRepo, ...(aviso ? { aviso } : {}) }
}

/**
 * «Carrera con nombres» de `/config` (desde la 1.11.0), apagado si no se tocó.
 * Hacen falta las dos cosas: que la mesa traiga la línea `nombres` y que esto
 * esté encendido. Apagado, la pista es la de siempre aunque la mesa los traiga.
 */
let conNombres = false
/** «Mesa al día sola» de `/config` (1.40.0): encendida salvo que se apague. */
let alDiaSola = true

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

// Relee la mesa y, ya leída, trae la marca del siguiente y el hilo fijado que hubiera guardados.
async function refresh($: EngineInterface): Promise<void> {
  await refreshMesa($)
  await recuperarSiguiente($).catch(() => {})
  await recuperarHilo($).catch(() => {})
}

// Relee solo si el fichero cambió: listar-mi-mesa.js lo reescribe entero.
async function refreshMesa($: EngineInterface): Promise<void> {
  await leerVersion($)
  const { repo, root, file } = await repoOf($)
  try {
    if (!(await $.fs.exists(file))) {
      await update($, mesa, () => ({ ...EMPTY, repo, error: `No hay ${MESA_FILE} en ${repo}` }))
      // Sin fichero no hay cabecera que nombre el guion, y es justo cuando más
      // falta hace el botón: la primera generación. Queda la convención.
      await refreshGuion($)
      return
    }
    if (!(await dentro($, root, file))) {
      await update($, mesa, () => ({ ...EMPTY, repo, error: `${MESA_FILE} es un enlace que sale del repo: no se lee` }))
      return
    }
    const { mtimeMs } = await $.fs.stat(file)
    const prev = await read($, mesa)
    if (mtimeMs === prev.mtimeMs && prev.repo === repo && !prev.error) {
      // La mesa no cambió, pero lo que decide la ↻ sí puede: un
      // `.mi-mesa.json` movido, arreglado o traído con un pull, o el fichero de
      // credenciales recién creado. Se mira en cada ciclo para que el aviso se
      // vaya solo cuando ya no toca.
      await refreshGuion($, prev.generador)
      return
    }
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
 * Deja en el atom qué corre la ↻ en este repositorio, y lo que lo impide.
 *
 * Por orden: el guion de `/config`, que es explícito; después el generador del
 * mod —con `.mi-mesa.json` en el repo siempre, y si no con lo de `/config`—,
 * **antes** que la cabecera, porque una copia vieja del guion se sigue
 * nombrando en la cabecera de la mesa que escribe y es justo la que hay que
 * saltarse; y por último la cabecera y la convención. Si no queda nada, no hay
 * botón, que es mejor que un control que no puede hacer nada.
 *
 * `aviso` es lo que impide generar —falta el token, el `.mi-mesa.json` no se
 * entiende o está fuera de la raíz— y se calcula entero cada vez: se va solo
 * cuando se arregla. `error` es otra cosa, lo que falló la última vez que se
 * corrió, y ese solo lo cambia la siguiente vez que se corra.
 */
async function refreshGuion($: EngineInterface, enCabecera?: string, fresco = false): Promise<void> {
  // Con una confirmación abierta o un guion corriendo no se le cambia el guion
  // debajo: el `refresh` de después de regenerar pasa por aquí, y lo que se
  // está ejecutando —o lo que se acaba de preguntar— manda.
  if ((await read($, regen)).fase !== 'quieto') return
  const puesto = await buscarGuion($, [configurado])
  const r: Resuelto = puesto === undefined ? await resolverJira($, fresco) : { delRepo: false }
  const interno = puesto === undefined && (r.cfg !== undefined || r.delRepo)
  const guion = puesto ?? (interno ? undefined : await buscarGuion($, [enCabecera, ...GUIONES]))
  // Sobre el estado de ahora y no sobre uno leído antes de los `await`: una
  // regeneración que acabó mientras tanto no pierde su error.
  await update($, regen, x =>
    x.fase !== 'quieto' || (x.guion === guion && (x.interno === true) === interno && x.aviso === r.aviso)
      ? x
      : {
          fase: x.fase,
          ...(x.error ? { error: x.error } : {}),
          ...(guion !== undefined ? { guion } : {}),
          ...(interno ? { interno: true as const } : {}),
          ...(r.aviso ? { aviso: r.aviso } : {}),
        },
  )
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
 * Una ↻ en marcha, de la pulsación hasta que vuelve a `quieto`.
 *
 * La fase del atom no basta: entre la pulsación y el `preguntando` hay varias
 * esperas —mirar el disco, resolver el Jira—, y una segunda pulsación en ese
 * hueco veía `quieto` y abría otro diálogo. Esto se pone antes del primer
 * `await`.
 */
let pulsada = false

/**
 * Pregunta y, si se dice que sí, corre el guion o el generador y relee lo que
 * haya escrito.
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
 * Con un `aviso` puesto no se pregunta nada: se vuelve a decir qué falta. Que
 * te pida confirmar algo que va a fallar por un token que no está es hacerte
 * pulsar dos veces para enterarte.
 */
async function regenerar($: EngineInterface): Promise<void> {
  if (pulsada) return
  pulsada = true
  try {
    await regenerarYa($)
  } finally {
    pulsada = false
  }
}

async function regenerarYa($: EngineInterface): Promise<void> {
  const { root } = await repoOf($)
  // Lo que decide qué corre se mira otra vez al pulsar, y del todo: un
  // `.mi-mesa.json` recién escrito o recién traído con un pull cuenta ya.
  await refreshGuion($, (await read($, mesa)).generador, true)
  const prev = await read($, regen)
  if (prev.fase !== 'quieto') return
  if (prev.aviso) {
    try {
      $.ui.toast(prev.aviso, { timeoutMs: 8000 })
    } catch {
      // Sin aviso flotante queda la línea roja del panel, que dice lo mismo.
    }
    return
  }
  if (prev.interno) {
    const { cfg } = await resolverJira($)
    if (cfg) await regenerarDentro($, root, cfg)
    return
  }
  if (prev.guion === undefined) return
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

/** Si el repositorio versiona la mesa: entonces escribirla la mete en el diff. */
async function mesaEnGit($: EngineInterface, root: string): Promise<boolean> {
  try {
    const { exitCode } = await $.process.run(['git', '-C', root, 'ls-files', '--error-unmatch', MESA_FILE])
    return exitCode === 0
  } catch {
    return false
  }
}

/** `trabajo`, o un error si no acaba en `ms`. */
async function conTope<T>($: EngineInterface, ms: number, trabajo: Promise<T>, que: string): Promise<T> {
  const parar = new AbortController()
  const tope = $.clock.sleep(ms, { signal: parar.signal }).then(
    () => {
      throw new Error(`${que} no contestó en ${Math.round(ms / 1000)} s`)
    },
    () => new Promise<never>(() => {}),
  )
  try {
    return await Promise.race([trabajo, tope])
  } finally {
    parar.abort()
  }
}

/**
 * Lo mismo que `regenerar`, con el generador del mod en vez de un guion.
 *
 * Se pregunta igual —con lo que se va a hacer delante: qué Jira, qué proyecto
 * y **de dónde sale**— y por la misma razón: escribe un fichero del
 * repositorio. El origen va en el diálogo porque `/config` es global, y un
 * proyecto y un Team puestos ahí se cuelan en el repo que no tiene su
 * `.mi-mesa.json` sin que nada lo delate.
 *
 * La mesa se escribe solo si `generar` acabó, y a tiempo: un error de Jira, o
 * un Jira que no contesta en `REGEN_TIMEOUT`, deja la de antes puesta y lo
 * dice en rojo, como un guion que falla. Y no se escribe en un repo que la
 * versiona, ni a través de un enlace que salga del repo.
 *
 * El fichero se apunta en `.git/info/exclude`: es por persona, y la primera
 * mesa de un repositorio que no tenía guion no la ignora nadie más.
 */
async function regenerarDentro($: EngineInterface, root: string, cfg: ConfigJira): Promise<void> {
  const fijo = { interno: true as const }
  await update($, regen, () => ({ fase: 'preguntando' as const, ...fijo }))
  const host = cfg.url.replace(/^https:\/\//u, '').replace(/\/.*$/u, '')
  const ps = activos(cfg).join(', ') || cfg.proyectos.join(', ')
  const ambito = [ps, ...(cfg.team ? [`Team ${cfg.team.slice(0, 8)}…`] : []), ...(cfg.etiqueta ? [`etiqueta ${cfg.etiqueta}`] : [])].join(', ')
  const origen = cfg.origen === 'config' ? ` · de /config: este repo no tiene ${CONFIG_REPO}` : ''
  if (!(await confirmar($, `el generador de mi-mesa (${host} · ${ambito}${origen})`))) {
    await update($, regen, () => ({ fase: 'quieto' as const, ...fijo }))
    return
  }
  await escribirMesa($, root, cfg)
}

/**
 * Genera y escribe la mesa con el generador del mod, ya decidido: lo que hacen
 * la ↻ tras confirmar y la herramienta `mesa`. Devuelve el error, si lo hubo,
 * que además queda en rojo en el panel.
 */
async function escribirMesa($: EngineInterface, root: string, cfg: ConfigJira): Promise<string | undefined> {
  const fijo = { interno: true as const }
  await update($, regen, () => ({ fase: 'corriendo' as const, ...fijo }))
  let error: string | undefined
  try {
    const destino = `${root}/${MESA_FILE}`
    if (!(await dentro($, root, destino))) throw new Error(`${MESA_FILE} es un enlace que sale del repo: no se escribe`)
    if (await mesaEnGit($, root))
      throw new Error(`${MESA_FILE} está versionado aquí y es de cada persona: git rm --cached ${MESA_FILE}`)
    const cliente = clienteJira((url, init) => $.http.fetch(url, init), cfg)
    const texto = await conTope($, REGEN_TIMEOUT, generar(cliente, cfg, new Date()), 'Jira')
    await $.fs.write(destino, texto)
    await ignorar($, root, MESA_FILE, 'La mesa de «Mi mesa»: es de quien usa este clon.')
  } catch (err) {
    error = err instanceof Error ? err.message : String(err)
  }
  await update($, regen, () => ({ fase: 'quieto' as const, ...fijo, ...(error ? { error } : {}) }))
  await refresh($)
  return error
}

/**
 * Lo que hace la herramienta `mesa`: regenerar sin diálogo, para Claude.
 *
 * Existe porque el flujo de trabajo de cada repo le pide a Claude que regenere
 * la mesa al crear un ticket, etiquetarlo, empezarlo o cerrarlo, y Claude no
 * puede pulsar la ↻: corría el guion copiado del repo, que pisaba la mesa del
 * generador con el formato viejo (1.15.0).
 *
 * Sin diálogo a propósito: se pide en cada cambio de estado, y una pregunta
 * cada vez sería ruido. Lo que hace es lo de la ↻ tras decir que sí —leer
 * Jira y escribir tu mesa—, y la llamada pasa por los permisos de herramientas
 * del host. Lo que **no** hace es correr el guion de un repo: eso es ejecutar
 * código, y se le devuelve a Claude el comando para que lo corra él, con su
 * permiso de siempre. Todo se contesta en una frase que Claude te puede leer.
 */
async function regenerarPorClaude($: EngineInterface): Promise<string> {
  if (pulsada) return 'Ya se está regenerando la mesa: espera a que acabe y vuelve a mirar.'
  pulsada = true
  try {
    const { root } = await repoOf($)
    await refreshGuion($, (await read($, mesa)).generador, true)
    const prev = await read($, regen)
    if (prev.fase !== 'quieto') return 'Ya se está regenerando la mesa: espera a que acabe y vuelve a mirar.'
    if (prev.aviso) return `No se regeneró la mesa: ${prev.aviso}.`
    if (!prev.interno) {
      const argv = prev.guion ? comandoDe(prev.guion) : undefined
      return argv
        ? `Este repo todavía escribe la mesa con su guion, sin el árbol de subtareas ni la configuración por repo. Propónle al usuario pasarlo al generador con la herramienta migrar de mi-mesa; mientras no lo decida, córrelo tú: ${argv.join(' ')}`
        : `Este repo no tiene con qué generar la mesa: ni ${CONFIG_REPO}, ni Jira en /config, ni guion.`
    }
    const { cfg } = await resolverJira($)
    if (!cfg) return 'No se regeneró la mesa: falta la configuración de Jira.'
    const error = await escribirMesa($, root, cfg)
    if (error) return `No se regeneró la mesa: ${error}`
    const m = await read($, mesa)
    const tickets = m.hilos.reduce((n, h) => n + h.tickets.filter(t => !t.contexto).length, 0)
    return `Mesa regenerada con el generador de mi-mesa: ${tickets} tickets en ${m.hilos.length} hilos, en ${MESA_FILE}.`
  } finally {
    pulsada = false
  }
}

/** El repo y el día en que ya se intentó poner la mesa al día: uno al día, salga o no. */
let puestaAlDia = ''

/**
 * Regenera la mesa si es de otro día (1.40.0): al abrir la sesión y con el
 * primer mensaje del día, para la sesión que se queda abierta de un día a otro.
 * No va en el ciclo de 15 s: ahí saltaría a medianoche, y por la mañana la mesa
 * ya sería vieja con la fecha de hoy.
 *
 * Sin diálogo, porque solo repite lo que ya aceptaste: la mesa que hay la
 * escribió el generador del mod. La primera de un repo, y la que escribe un
 * guion —que es ejecutar código—, siguen pidiendo la ↻.
 *
 * Un intento al día: sin red, reintentar en cada mensaje sería un minuto de
 * espera y el mismo error cada vez. La ↻ sigue ahí.
 */
async function ponerAlDia($: EngineInterface): Promise<void> {
  if (!alDiaSola) return
  const { root } = await repoOf($)
  const hoy = fechaLocal(new Date(await $.clock.now()))
  const vuelta = `${root} ${hoy}`
  if (puestaAlDia === vuelta) return
  // Del disco: puede haberla regenerado otra sesión de este repo.
  await refresh($)
  const m = await read($, mesa)
  const dia = /^\d{4}-\d{2}-\d{2}/u.exec(m.generated)?.[0]
  if (m.error || m.generador !== 'mi-mesa' || dia === undefined || dia >= hoy) return
  // Versionada no se escribe, y decirlo en rojo cada mañana sin haberlo pedido sobra.
  if (await mesaEnGit($, root)) return
  // Entre esta línea y la siguiente no puede haber esperas: ver `pulsada`.
  if (pulsada || puestaAlDia === vuelta) return
  pulsada = true
  puestaAlDia = vuelta
  try {
    await refreshGuion($, m.generador, true)
    const prev = await read($, regen)
    if (prev.fase !== 'quieto' || prev.aviso || !prev.interno) return
    const { cfg } = await resolverJira($)
    if (cfg) await escribirMesa($, root, cfg)
  } finally {
    pulsada = false
  }
}

/** Lo que se le puede pedir al modo supervisión de un repo. */
type PedidoSupervision = 'on' | 'off' | 'auto' | 'alternar'

/** `/mi-mesa supervision [on|off|auto]`, en lo que entiende `cambiarSupervision`. */
function pedidoSupervision(args: string): PedidoSupervision | undefined {
  const m = /^supervisi[oó]n(?:\s+(\S+))?\s*$/iu.exec(args.trim())
  if (!m) return undefined
  const v = (m[1] ?? '').toLowerCase()
  if (!v) return 'alternar'
  if (['on', 'si', 'sí', 'true', 'encender'].includes(v)) return 'on'
  if (['off', 'no', 'false', 'apagar'].includes(v)) return 'off'
  if (['auto', 'config', 'quitar'].includes(v)) return 'auto'
  return undefined
}

/**
 * Enciende o apaga el modo supervisión **en este repo y para ti** (1.18.0):
 * lo escribe en `.mi-mesa.local.json`, que se apunta en `.git/info/exclude`,
 * y dice si la mesa la escribe el mod —con un guion no hace nada—. Regenera
 * quien llama. `auto` quita el ajuste del repo y manda `/config`.
 *
 * No va en el `.mi-mesa.json`: ese es del equipo, y con un pull encendería el
 * modo a todos los que usan el repo.
 */
async function cambiarSupervision(
  $: EngineInterface,
  pedido: PedidoSupervision,
): Promise<{ texto: string; conGenerador: boolean }> {
  const { root } = await repoOf($)
  const fichero = `${root}/${CONFIG_LOCAL}`
  if ((await $.fs.exists(fichero)) && !(await dentro($, root, fichero)))
    return { texto: `${CONFIG_LOCAL} es un enlace que sale del repo: no se toca.`, conGenerador: false }
  const antes = (await $.fs.exists(fichero)) ? await $.fs.read(fichero) : undefined
  let actual: boolean | undefined
  try {
    actual = antes ? leerConfigLocal(antes).supervision : undefined
  } catch {
    actual = undefined
  }
  const efectivo = actual ?? personal.supervision === true
  const valor = pedido === 'auto' ? undefined : pedido === 'alternar' ? !efectivo : pedido === 'on'
  await $.fs.write(fichero, conSupervision(antes, valor))
  await ignorar($, root, CONFIG_LOCAL, 'Lo tuyo de «Mi mesa» en este repo (modo supervisión): no es del equipo.')
  const queda = valor ?? personal.supervision === true
  const texto =
    valor === undefined
      ? `Modo supervisión según /config en este repo: ${queda ? 'encendido' : 'apagado'}.`
      : `Modo supervisión ${valor ? 'encendido' : 'apagado'} en este repo, solo para ti (${CONFIG_LOCAL}, fuera de git).`
  // Lo que decide si la mesa la escribe el mod, mirado del todo: con un guion
  // el modo no hace nada, y se dice en vez de dejarlo puesto sin efecto.
  await refreshGuion($, (await read($, mesa)).generador, true)
  const conGenerador = (await read($, regen)).interno === true
  return {
    texto: conGenerador
      ? texto
      : `${texto} Solo vale con el generador del mod, y este repo escribe la mesa con su guion: pídele a Claude «migra la mesa».`,
    conGenerador,
  }
}

/**
 * El primer fichero con token que nombra el guion viejo del repo, como `~/…`.
 * Solo para decirlo en el aviso: no se usa sin que el repo lo apunte.
 */
async function credencialesDelGuion($: EngineInterface, root: string): Promise<string | undefined> {
  const casaDe = await casa($)
  const guion = await buscarGuion($, [...GUIONES])
  if (!casaDe || !guion) return undefined
  try {
    const f = `${root}/${guion}`
    if (!(await dentro($, root, f))) return undefined
    const st = await $.fs.stat(f, { resolve: true })
    if (st.kind !== 'file' || st.size > 1_048_576) return undefined
    for (const ruta of rutasDeCredencialesEn(await $.fs.read(f), casaDe)) {
      if ((await credencialesDe($, root, ruta)).cred?.token) return ruta
    }
  } catch {
    // Sin guion legible no hay pista.
  }
  return undefined
}

/**
 * Los ficheros de credenciales con token para el sitio, como `~/…`, en orden
 * de preferencia (1.19.1: todos, no el primero; cuál vale lo decide `migrar`
 * preguntándole a Jira por el proyecto). Primero los que nombra el código del guion —es de donde la mesa
 * sacaba el token hasta ahora (1.17.2)—, después `~/.config/*\/jira.env`.
 *
 * Con sitio, vale el fichero cuya `JIRA_URL` es de ese sitio, o que no trae
 * URL; sin sitio, el primero con token y URL de Atlassian, que lo da. Se lee
 * con las mismas guardas que al generar.
 */
async function credencialesParaMigrar(
  $: EngineInterface,
  root: string,
  sitio: string | undefined,
  guion: string | undefined,
): Promise<{ ruta: string; cred: Credenciales; sitio?: string }[]> {
  const casaDe = await casa($)
  if (!casaDe) return []
  const base = casaDe.replace(/\/+$/u, '')
  const candidatas: string[] = []
  if (guion && comandoDe(guion) !== undefined) {
    try {
      const f = `${root}/${guion}`
      if ((await dentro($, root, f)) && (await $.fs.exists(f))) {
        const st = await $.fs.stat(f, { resolve: true })
        if (st.kind === 'file' && st.size <= 1_048_576) candidatas.push(...rutasDeCredencialesEn(await $.fs.read(f), base))
      }
    } catch {
      // Un guion que no se deja leer no aporta rutas.
    }
  }
  try {
    const { exitCode, stdout } = await $.process.run(
      ['find', `${base}/.config`, '-mindepth', '2', '-maxdepth', '2', '-name', 'jira.env', '-type', 'f'],
      { timeoutMs: 5_000 },
    )
    if (exitCode === 0)
      candidatas.push(...stdout.split('\n').map(l => l.trim()).filter(Boolean).sort().map(abs => `~${abs.slice(base.length)}`))
  } catch {
    // Sin `find` o sin carpeta: quedan las del guion.
  }
  const validas: { ruta: string; cred: Credenciales; sitio?: string }[] = []
  for (const ruta of [...new Set(candidatas)]) {
    const { cred } = await credencialesDe($, root, ruta)
    if (!cred?.token) continue
    const suyo = cred.url ? sitioAtlassian(cred.url) : undefined
    if (sitio ? !cred.url || suyo === sitio : suyo !== undefined) validas.push({ ruta, cred, ...(suyo ? { sitio: suyo } : {}) })
  }
  return validas
}

/**
 * Lo que hace la herramienta `migrar` (1.17.0): proponer el `.mi-mesa.json` de
 * un repo que todavía genera su mesa con un guion, escribirlo si se confirma y
 * regenerar con el generador del mod.
 *
 * Averigua lo que puede sin preguntar —los proyectos por las claves de la mesa
 * de ahora, el sitio por su cabecera, por el fichero de credenciales o por
 * `/config` —el primero en el que Jira deja leer el proyecto (1.19.1)—, y el Team pidiéndole a
 * Jira el de tus tickets abiertos, que es el UUID de verdad— y lo enseña en el
 * diálogo antes de escribir nada: es un fichero versionado del repo. Lo que
 * Claude haya preguntado al usuario (`proyectos`, `team`) manda.
 *
 * No toca el guion ni el flujo del repo: le devuelve a Claude la lista de lo
 * que queda, que hace él en una rama.
 */
async function migrarPorClaude($: EngineInterface, pedido: { proyectos?: string; team?: string }): Promise<string> {
  if (pulsada) return 'Se está regenerando la mesa: espera a que acabe y vuelve a llamar.'
  pulsada = true
  try {
    const { root } = await repoOf($)
    const fichero = `${root}/${CONFIG_REPO}`
    if (await $.fs.exists(fichero))
      return `Este repo ya tiene ${CONFIG_REPO}: la mesa la genera mi-mesa. Regenérala con la herramienta mesa.`
    // La mesa de este repo, leída ahora: la herramienta puede llegar antes que
    // el primer ciclo del panel.
    await refresh($)
    const m = await read($, mesa)
    const claves = m.hilos.flatMap(h => h.tickets.filter(t => !t.contexto).map(t => t.key))
    const pedidos = (pedido.proyectos ?? '').toUpperCase().split(/[\s,;]+/u).filter(p => /^[A-Z][A-Z0-9_]*$/u.test(p))
    const proyectos = pedidos.length ? pedidos : proyectosDe(claves).length ? proyectosDe(claves) : personal.proyectos
    if (proyectos.length === 0)
      return 'No sé de qué proyecto de Jira es la mesa: no tiene tickets y /config no dice ninguno. Pregúntale al usuario la clave (p. ej. ABC) y vuelve a llamar con proyectos.'
    // El sitio solo se da por sabido si lo dice la mesa. El de /config es el de
    // la cuenta de /config, que puede ser de otra empresa: con él, la 1.17.2
    // proponía el Jira de otro repo y la mesa salía con 0 tickets (1.19.1).
    const conocido = sitioAtlassian(m.jira ?? '')
    const creds = await credencialesParaMigrar($, root, conocido, m.generador ?? (await read($, regen)).guion)
    // Cada fichero con su sitio y, al final, /config a secas. Vale el primero
    // con el que Jira deja leer todos los proyectos: antes de proponer nada,
    // ¿se podría generar con esto? Si no, no se escribe. Con el .mi-mesa.json
    // puesto la ↻ y la herramienta mesa dejan el guion por el generador, y un
    // generador sin token —o con el Jira equivocado— dejaba sin mesa a quien la
    // tenía —vieja, pero suya— con su guion (1.17.1).
    const intentos = [...creds, undefined]
    const fallos: string[] = []
    let elegido: { cred?: (typeof creds)[number]; sitio?: string; cfg: ConfigJira } | undefined
    for (const cred of intentos) {
      const sitio = conocido ?? cred?.sitio ?? sitioAtlassian(personal.url)
      const repoPropuesto = { proyectos, ...(sitio ? { jira: sitio } : {}), ...(cred ? { credenciales: cred.ruta } : {}) }
      const cfg = combinarJira(personal, repoPropuesto, cred?.cred)
      const donde = cred?.ruta ?? '/config'
      const problema = cfg ? problemaDeConfig(cfg) : 'Falta la URL de Jira: «Jira: URL» en /config, o "jira" en el .mi-mesa.json'
      if (problema || !cfg) {
        fallos.push(`${donde}: ${problema}`)
        continue
      }
      try {
        const cliente = clienteJira((url, init) => $.http.fetch(url, init), cfg)
        for (const p of proyectos) await conTope($, REGEN_TIMEOUT, cliente.proyecto(p), 'Jira')
        elegido = { ...(cred ? { cred } : {}), ...(sitio ? { sitio } : {}), cfg }
        break
      } catch (err) {
        fallos.push(`${donde} en ${cfg.url}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
    const datos: Datos = { proyectos, ...(elegido?.sitio ? { sitio: elegido.sitio } : {}), ...(pedidos.length ? {} : { deducidos: true }) }
    if (elegido?.cred) datos.credenciales = elegido.cred.ruta
    const cfg = elegido?.cfg
    const falta = cfg ? undefined : `Con ninguna credencial se lee ${proyectos.join(', ')} — ${fallos.join(' · ')}`
    if (falta) {
      const guion = m.generador ?? 'el guion de la mesa'
      return [
        `No migré: el generador de mi-mesa no podría escribir la mesa. ${falta}.`,
        `No se tocó nada: ${guion} sigue escribiéndola.`,
        `Las credenciales de Jira las lee ${guion} de algún sitio: míralo y, si es un fichero, que tenga JIRA_URL, JIRA_EMAIL y JIRA_TOKEN y esté en la carpeta personal (~/…); después vuelve a llamar —si no está en ~/.config/*/jira.env, dile al usuario que añada "credenciales": "<esa ruta>" al .mi-mesa.json tras migrar—.`,
        'O que el usuario ponga el token en /plugin → mi-mesa → Configure y el correo en /config, y vuelve a llamar.',
      ].join(' ')
    }
    if (pedido.team !== undefined) datos.team = pedido.team.trim()
    else {
      if (!cfg) datos.sinTeam = 'no tengo con qué preguntarle a Jira'
      else {
        try {
          const cliente = clienteJira((url, init) => $.http.fetch(url, init), cfg)
          const campo = await conTope($, REGEN_TIMEOUT, cliente.campoTeam(), 'Jira')
          if (campo === undefined) datos.sinTeam = 'este Jira no tiene campo Team'
          else {
            const ps = proyectos.map(p => `"${p}"`).join(', ')
            const jql = `project in (${ps}) AND (assignee = currentUser() OR reporter = currentUser()) AND statusCategory != Done`
            const issues = await conTope($, REGEN_TIMEOUT, cliente.buscar(jql, [`customfield_${campo}`]), 'Jira')
            const visto = teamDe(issues.map(i => (i.fields as Record<string, unknown>)[`customfield_${campo}`]))
            if (visto) datos.visto = visto
          }
        } catch (err) {
          datos.sinTeam = `Jira no contestó (${err instanceof Error ? err.message : String(err)})`
        }
      }
    }
    const { config, notas } = propuesta(datos)
    const texto = textoDe(config)
    const resumen = JSON.stringify(config)
    let dicho: string | undefined
    try {
      dicho = await $.ui.ask(
        `¿Crear ${CONFIG_REPO} con ${resumen} y regenerar la mesa con el generador de mi-mesa?${notas.length ? ` ${notas.join(' ')}` : ''}`,
        { options: [CREA, 'Dejarlo'], header: 'Mi mesa' },
      )
    } catch {
      dicho = undefined
    }
    if (dicho !== CREA)
      return [`No se escribió nada. La propuesta era ${CONFIG_REPO} = ${resumen}.`, ...notas, 'Si el usuario la quiere con otros valores, vuelve a llamar con proyectos o team.'].join(' ')
    if (!(await dentro($, root, fichero))) return `${CONFIG_REPO} sería un enlace que sale del repo: no se escribe.`
    await $.fs.write(fichero, texto)
    await refreshGuion($, m.generador, true)
    const guion = m.generador
    const r = await resolverJira($, true)
    const hecho = `Escrito ${CONFIG_REPO}: ${resumen}.`
    if (!r.cfg || r.aviso) return `${hecho} La mesa no se regeneró: ${r.aviso ?? 'falta la configuración de Jira'}. ${pendientes(guion)}`
    const error = await escribirMesa($, root, r.cfg)
    if (error) return `${hecho} La mesa no se regeneró: ${error} ${pendientes(guion)}`
    const nueva = await read($, mesa)
    const tickets = nueva.hilos.reduce((n, h) => n + h.tickets.filter(t => !t.contexto).length, 0)
    return `${hecho} Mesa regenerada con el generador de mi-mesa: ${tickets} tickets en ${nueva.hilos.length} hilos. ${pendientes(guion)}`
  } finally {
    pulsada = false
  }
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

/** La opción del diálogo del ▶️ que envía la frase tal cual. */
const ARRANCA = 'Arrancar'
/** La que pide que te cuenten el ticket, sin arrancarlo (1.33.0). */
const EXPLICA = 'Explicar de qué va'
/** Lo mismo para el ▶️ de una nota. */
const ENVIA = 'Enviar'

/**
 * Abre un ticket, o el PR de la rama, en el navegador, con un botón y no con un enlace del terminal.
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
 * `Explicar de qué va` envía otra frase y no arranca: la marca del siguiente
 * se queda, porque el ticket sigue siendo una propuesta.
 *
 * Va con `asUser`: es la orden que darías tú, y el modelo la lee como tuya y
 * no como el mensaje de un mod.
 */
async function arrancar($: EngineInterface, t: Pick<Ticket, 'key' | 'summary'>): Promise<void> {
  const frase = fraseDeArranque(plantillaArranque, t)
  let dicho: string
  try {
    dicho = await $.ui.ask(`¿Arrancar ${t.key}? Se enviará «${frase}». Para añadirle algo, escríbelo.`, {
      options: [ARRANCA, EXPLICA, 'Dejarlo'],
      header: 'Mi mesa',
    })
  } catch {
    return
  }
  const texto = dicho.trim()
  if (!texto || texto === 'Dejarlo') return
  if (texto === EXPLICA) {
    await $.prompt.submit({ text: fraseDeExplicar(t), asUser: true })
    return
  }
  await $.prompt.submit({ text: texto === ARRANCA ? frase : fraseDeArranque(plantillaArranque, t, texto), asUser: true })
  // Arrancado, ya no es una propuesta: la marca se va, también del disco.
  if ((await read($, sugerido)) === t.key) {
    await update($, sugerido, () => '')
    await guardarSiguiente($, undefined)
  }
}

const ANALIZA = 'Analizarlo'
const VALE = 'Sigue valiendo'
const CIERRA = 'Cerrarlo en Jira'
const ABRE = 'Abrirlo en Jira'
const NO_CIERRA = 'No cerrarlo'

/** Un diálogo del repaso; `undefined` con escape o sin nadie a quien preguntar. */
async function preguntar($: EngineInterface, pregunta: string, options: string[]): Promise<string | undefined> {
  try {
    return (await $.ui.ask(pregunta, { options, header: 'Mi mesa' })).trim()
  } catch {
    return undefined
  }
}

/**
 * Cierra un ticket en Jira, si dices con qué estado (1.41.0).
 *
 * 🔴 Es lo único que el mod escribe en Jira, y lo ve el equipo. Por eso no
 * basta con haber pulsado «Cerrarlo»: se mira cómo está el ticket **ahora**, que
 * la mesa es una foto, y la confirmación enseña el título que dice Jira y los
 * estados de su flujo, con sus nombres. Ninguno viene elegido: «Hecho» y
 * «Descartado» no son lo mismo, y cuál toca no lo sabe el mod.
 */
async function cerrarEnJira($: EngineInterface, cfg: ConfigJira, clave: string): Promise<boolean> {
  const cliente = clienteJira((url, init) => $.http.fetch(url, init), cfg)
  const t = await conTope($, REGEN_TIMEOUT, cliente.paraCerrar(clave), 'Jira')
  if (!t.sinEmpezar) throw new Error(`${clave} ya no está sin empezar: regenera la mesa con la ↻`)
  if (t.estados.length === 0) throw new Error(`Jira no deja cerrar ${clave} desde aquí: ábrelo y ciérralo allí`)
  // El diálogo admite cuatro opciones; los demás se pueden escribir.
  const otros = t.estados.slice(3).map(e => e.nombre)
  const dicho = await preguntar(
    $,
    `¿Cerrar ${clave} «${recortar(t.resumen, 120).trim()}» en Jira? Elige con qué estado.` +
      (t.abiertas > 0 ? ` Tiene ${t.abiertas} subtareas abiertas, que se quedan como están.` : '') +
      (otros.length > 0 ? ` También puedes escribir: ${otros.join(', ')}.` : ''),
    [...t.estados.slice(0, 3).map(e => e.nombre), NO_CIERRA],
  )
  const elegido = dicho === NO_CIERRA ? undefined : t.estados.find(e => e.nombre.toLowerCase() === dicho?.toLowerCase())
  if (!elegido) return false
  await conTope($, REGEN_TIMEOUT, cliente.cerrar(clave, elegido.id), 'Jira')
  return true
}

/** Un repaso en marcha: otro clic no abre un segundo diálogo encima. */
let repasando = false

/**
 * Le pide a Claude que mire si siguen teniendo sentido. Solo lo pide: el
 * veredicto sale en la conversación, y decidir con él delante es cosa tuya.
 */
async function analizar($: EngineInterface, claves: readonly string[]): Promise<void> {
  await $.prompt.submit({ text: fraseDeAnalizar(claves), asUser: true })
  await update($, analizados, prev => [...new Set([...prev, ...claves])])
}

/**
 * Lo que hace `/mi-mesa viejos`: con alguno ya analizado, el repaso de esos; si
 * no, ofrece analizar la tanda de los más viejos.
 */
async function limpiarViejos($: EngineInterface, lista: readonly Viejo[]): Promise<void> {
  const ya = await read($, analizados)
  const listos = lista.filter(t => ya.includes(t.clave))
  if (listos.length > 0) return repasar($, listos)
  const claves = lista.slice(0, TANDA).map(t => t.clave)
  const si = claves.length === 1 ? 'Analizarlo' : 'Analizarlos'
  const dicho = await preguntar(
    $,
    `¿Que Claude analice si todavía tienen sentido ${claves.join(', ')}? Son los más viejos de ${lista.length}. Después, «/mi-mesa viejos» otra vez para decidir.`,
    [si, 'Dejarlo'],
  )
  if (dicho === si) await analizar($, claves)
}

/**
 * Pregunta uno a uno qué hacer con los tickets viejos (1.41.0).
 *
 * «Cerrarlo» solo sale en los ya analizados: un ticket viejo puede seguir
 * haciendo falta, y por los días no se sabe. Antes de eso, en su sitio, sale
 * «Analizarlo», que acaba el repaso porque lo que sigue es leer a Claude.
 *
 * Escape, «Parar aquí» o cualquier texto libre acaban el repaso. La mesa se
 * regenera una vez al final y no tras cada cierre: son varias consultas a Jira.
 */
async function repasar($: EngineInterface, lista: readonly Viejo[]): Promise<void> {
  if (repasando || lista.length === 0) return
  repasando = true
  let cerrados = 0
  let valen = 0
  let fallo = ''
  try {
    const m = await read($, mesa)
    const { cfg } = await resolverJira($)
    // Solo contra el Jira del que salió la mesa: la misma clave en otro es otro ticket.
    const mismo = cfg !== undefined && m.jira !== undefined && urlDeTicket(m.jira, 'A-1') === urlDeTicket(cfg.url, 'A-1')
    const parar = lista.length > 1 ? 'Parar aquí' : 'Dejarlo'
    for (const [i, t] of lista.entries()) {
      const url = urlDeTicket(m.jira ?? jiraBase, t.clave)
      const analizado = (await read($, analizados)).includes(t.clave)
      const opciones = [...(!analizado ? [ANALIZA] : mismo ? [CIERRA] : []), VALE, ...(url ? [ABRE] : []), parar]
      const cuenta = lista.length > 1 ? ` (${i + 1} de ${lista.length})` : ''
      const pregunta = `${t.clave} «${recortar(t.resumen, 120).trim()}» lleva ${t.dias} días sin empezar. ¿Qué hacemos?${cuenta}`
      let dicho = await preguntar($, pregunta, opciones)
      // Abrirlo es para decidir con él delante: se vuelve a preguntar por el mismo.
      while (dicho === ABRE && url) {
        await abrirTicket($, url)
        dicho = await preguntar($, pregunta, opciones)
      }
      if (dicho === VALE) {
        const hoy = fechaLocal(new Date(await $.clock.now()))
        const ahora = conVigente(await vigentesGuardados($), claveVigente(m.jira, t.clave), hoy)
        await $.store.set(VIGENTES, ahora)
        await update($, vigentes, () => ahora)
        valen++
      } else if (dicho === ANALIZA && !analizado) {
        await analizar($, [t.clave])
        break
      } else if (dicho === CIERRA && analizado && mismo && cfg) {
        if (await cerrarEnJira($, cfg, t.clave)) cerrados++
      } else break
    }
  } catch (err) {
    fallo = err instanceof Error ? err.message : String(err)
  } finally {
    repasando = false
  }
  const hecho = [
    ...(cerrados > 0 ? [`${cerrados} ${cerrados === 1 ? 'cerrado' : 'cerrados'} en Jira`] : []),
    ...(valen > 0 ? [`${valen} ${valen === 1 ? 'sigue' : 'siguen'} valiendo`] : []),
    ...(fallo ? [fallo] : []),
  ].join(' · ')
  if (hecho) $.ui.toast(hecho, { timeoutMs: 8000 })
  if (cerrados > 0) await regenerarPorClaude($)
}

/**
 * Pregunta y envía una nota del post-it como si la tecleases tú (1.30.0).
 *
 * El diálogo es el del ▶️ de un ticket, y la enseña **entera**: lo que llega a
 * Claude como tuyo es lo que acabas de leer, aunque el fichero lo haya escrito
 * otro. La nota se queda en el post-it; quitarla cuando esté hecha es cosa tuya.
 */
async function enviarNota($: EngineInterface, linea: string): Promise<void> {
  const frase = textoDeNota(linea)
  if (!frase) return
  let dicho: string
  try {
    dicho = await $.ui.ask(`¿Enviar a Claude la nota «${frase}»? Para añadirle algo, escríbelo.`, {
      options: [ENVIA, 'Dejarlo'],
      header: 'Mi mesa',
    })
  } catch {
    return
  }
  const texto = dicho.trim()
  if (!texto || texto === 'Dejarlo') return
  await $.prompt.submit({ text: texto === ENVIA ? frase : textoDeNota(linea, texto), asUser: true })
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
    // Un post-it que es un enlace a fuera del repo se trata como ninguno: podría
    // ser cualquier fichero de la máquina, el de las credenciales incluido.
    if (!(await $.fs.exists(file)) || !(await dentro($, root, file))) {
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
  if (!(await dentro($, (await repoOf($)).root, file))) return `${NOTAS_FILE} es un enlace que sale del repo: no se toca.`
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
  if (!(await dentro($, (await repoOf($)).root, file))) return
  const antes = await leerNotas($, file)
  const { texto, quitada } = quitarNotaN(antes, n, esperada)
  if (quitada !== undefined) {
    await $.fs.write(file, texto)
    // Antes de apuntar el «Deshacer»: si eso fallara, la nota se va igual.
    await refreshNotas($)
    const at = await $.clock.now()
    await update($, borradas, prev => [...prev, { nota: quitada, n, antes, despues: texto, at }])
    $.clock.after(DESHACER_MS, () => caducarBorradas($))
    return
  }
  await refreshNotas($)
}

/**
 * Olvida las notas quitadas hace más de `DESHACER_MS`.
 *
 * La llama su temporizador y también el ciclo de 15 s: recargar el mod tira los
 * temporizadores pero no lo guardado, y el «Deshacer» se quedaría para siempre.
 */
async function caducarBorradas($: EngineInterface): Promise<void> {
  if ((await read($, borradas)).length === 0) return
  const ahora = await $.clock.now()
  await update($, borradas, prev => prev.filter(b => ahora - b.at < DESHACER_MS))
}

/** Devuelve al post-it la última nota quitada: lo que hace el «Deshacer». */
async function deshacerBorrado($: EngineInterface): Promise<void> {
  const ultima = (await read($, borradas)).at(-1)
  if (!ultima) return
  const file = await notasFile($)
  if (!(await dentro($, (await repoOf($)).root, file))) return
  await $.fs.write(file, devolverNota(await leerNotas($, file), ultima))
  // Después de escribir: si la escritura falla, se puede volver a intentar.
  await update($, borradas, prev => prev.filter(b => b.at !== ultima.at || b.antes !== ultima.antes))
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

/**
 * Copia un mensaje entero al portapapeles (1.31.0): con sus saltos de línea y
 * con lo que se pegó en el sitio de su marca.
 *
 * Los pegados largos se leen al pulsar y no en el ciclo de 15 s: pueden ser
 * grandes, y casi nunca se copian. Si alguno ya no está, el aviso lo dice: lo
 * copiado lleva su marca, y pegarlo creyéndolo entero sería peor.
 */
async function copiarMensaje($: EngineInterface, p: Prompt, surface: RenderSurface): Promise<void> {
  const textos: Record<string, string> = {}
  let faltan = false
  for (const [n, pegado] of Object.entries(p.pegados ?? {})) {
    if ('texto' in pegado) {
      textos[n] = pegado.texto
      continue
    }
    const leido = await $.process
      .run(['sh', '-c', 'cat "$HOME/.claude/paste-cache/$1.txt"', 'sh', pegado.hash])
      .catch(() => undefined)
    if (leido?.exitCode === 0 && !leido.isStdoutTruncated) textos[n] = leido.stdout
    else faltan = true
  }
  const { isCopied } = await $.ui
    .copy({ text: conPegados(p.entero ?? p.text, textos), surface })
    .catch(() => ({ isCopied: false }))
  if (!isCopied) $.ui.toast('No se pudo copiar el mensaje')
  else $.ui.toast(faltan ? 'Mensaje copiado, pero falta un texto pegado que ya no se puede leer' : 'Mensaje copiado')
}

/**
 * Relee el nombre de esta sesión (1.29.0): el de `/rename` o el automático.
 *
 * El motor no se lo da a un mod, así que sale de `~/.claude/sessions`, donde
 * Claude Code apunta cada sesión abierta. Es un fichero suyo y sin documentar:
 * si un día cambia, la barra se queda sin nombre y lo demás sigue igual.
 * `grep` y no `cat`: las demás sesiones no son cosa de este panel.
 */
async function refreshSesion($: EngineInterface): Promise<void> {
  try {
    const { transcriptPath } = await $.session.info()
    const id = /([\w-]+)\.jsonl$/u.exec(transcriptPath ?? '')?.[1]
    if (!id) return
    const { stdout } = await $.process.run([
      'sh',
      '-c',
      'grep -hF -- "$1" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/sessions/*.json',
      'sh',
      `"sessionId":"${id}"`,
    ])
    const nombre = nombreDeSesion(stdout, id)
    await update($, sesion, () => nombre)
  } catch {
    // Sin poder leerlo se queda el que hubiera.
  }
}

/** Carpeta y rama actuales, o vacío sin repo o con el HEAD suelto. */
async function ramaActual($: EngineInterface, root: string): Promise<string> {
  const r = await $.process
    .run(['git', '-C', root, 'symbolic-ref', '--quiet', '--short', 'HEAD'], { timeoutMs: 5_000 })
    .catch(() => undefined)
  const rama = r?.exitCode === 0 ? r.stdout.trim() : ''
  return rama ? `${root} ${rama}` : ''
}

/** Si ya hay una consulta del PR en marcha: con la red lenta no se apilan. */
let mirandoPr = false

/**
 * Relee el PR de la rama actual con `gh` (1.32.0).
 *
 * 🔑 Se llama siempre **sin `await`**: sale a la red, y ni el arranque de la
 * sesión ni el ciclo de 15 s pueden esperarla. El panel pinta el atom.
 *
 * La rama se mira cada vez, que es local: al cambiarla, el PR de la anterior se
 * quita ya, sin esperar a GitHub. A `gh` se le pregunta una vez por minuto, o
 * en el momento con `ya`.
 */
async function refreshPr($: EngineInterface, ya = false): Promise<void> {
  if (mirandoPr) return
  mirandoPr = true
  try {
    const { root } = await repoOf($)
    const donde = await ramaActual($, root)
    const prev = await read($, pr)
    if (prev.donde !== donde) await update($, pr, () => ({ donde, at: 0 }))
    if (!donde) return
    const ahora = await $.clock.now()
    if (!ya && prev.donde === donde && ahora - prev.at < PR_CADA_MS) return
    const gh = (...args: string[]) =>
      $.process
        .run(['gh', 'pr', ...args], { cwd: root, timeoutMs: PR_TIMEOUT, env: { GH_PROMPT_DISABLED: '1' } })
        .catch(() => undefined)
    const [vista, cuenta] = await Promise.all([gh('view', '--json', 'number,state,isDraft,url'), gh('checks', '--json', 'bucket')])
    // Si cambió la rama mientras tanto, no se sabe de cuál contestó: se tira.
    if ((await ramaActual($, root)) !== donde) return
    const leido = vista?.exitCode === 0 ? leerPr(vista.stdout) : undefined
    const sinPr = vista !== undefined && vista.exitCode !== 0 && /no (?:open )?pull requests? found/iu.test(vista.stderr)
    const sinChecks = cuenta !== undefined && cuenta.exitCode !== 0 && /no checks reported/iu.test(cuenta.stderr)
    const checks = sinChecks ? { pasan: 0, fallan: 0, corren: 0 } : cuenta ? leerChecks(cuenta.stdout) : undefined
    await update($, pr, p => {
      if (leido) return { donde, at: ahora, pr: { ...leido, ...(checks ? { checks } : {}) } }
      // Sin red o sin `gh` no se sabe nada nuevo, y se queda lo último leído.
      return sinPr || !p.pr ? { donde, at: ahora } : { ...p, at: ahora }
    })
  } catch {
    // Es un adorno: si falla, el panel sigue como estaba.
  } finally {
    mirandoPr = false
  }
}

/** Como `mirandoPr`, para la lista: van por separado y una no frena a la otra. */
let mirandoPrs = false

/**
 * Relee los PR abiertos del repositorio (1.35.0), de quien sean: en supervisión
 * la mesa es de todo el Team. Es una sola consulta, no una por ticket.
 *
 * Se llama sin `await` y como mucho una vez por minuto, o en el momento con
 * `ya`, igual que `refreshPr`. Sin tickets en la mesa no hay dónde pintarlos y
 * no se pregunta.
 */
async function refreshPrs($: EngineInterface, ya = false): Promise<void> {
  if (mirandoPrs) return
  mirandoPrs = true
  try {
    const { root } = await repoOf($)
    if ((await read($, mesa)).hilos.length === 0) return
    const prev = await read($, prs)
    const ahora = await $.clock.now()
    if (!ya && prev.root === root && ahora - prev.at < PR_CADA_MS) return
    const r = await $.process
      .run(['gh', 'pr', 'list', '--state', 'open', '--limit', '50', '--json', CAMPOS_PRS, '--jq', JQ_PRS], {
        cwd: root,
        timeoutMs: PR_TIMEOUT,
        env: { GH_PROMPT_DISABLED: '1' },
      })
      .catch(() => undefined)
    const leidos = r?.exitCode === 0 ? leerPrs(r.stdout) : undefined
    // Sin red o sin `gh` se queda lo último leído, si era de esta carpeta.
    await update($, prs, p => ({ root, at: ahora, prs: leidos ?? (p.root === root ? p.prs : []) }))
  } catch {
    // Es un adorno: si falla, el panel sigue como estaba.
  } finally {
    mirandoPrs = false
  }
}

/** Abre el panel al empezar, solo si el repo tiene algo que enseñar en él. */
async function abrirSiToca($: EngineInterface): Promise<void> {
  const { root } = await repoOf($)
  const hay = (ruta: string) => $.fs.exists(`${root}/${ruta}`).catch(() => false)
  const toca =
    (await hay(MESA_FILE)) ||
    (await hay(CONFIG_REPO)) ||
    (await hay(NOTAS_FILE)) ||
    (await buscarGuion($, [configurado, ...GUIONES])) !== undefined
  if (toca) await openPane($)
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
  alDiaSola = options.mesaAlDia !== false
  // Ya reducida a su sitio: la URL pegada del navegador también abre tickets.
  jiraBase = personal.url || undefined
  plantillaArranque = typeof options.fraseArrancar === 'string' ? options.fraseArrancar : undefined

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'mi-mesa',
      description:
        'Abre el panel con los tickets de docs/MI-MESA.md del repo; «supervision [on|off|auto]» cambia el modo supervisión de este repo; «viejos» repasa los que llevan mucho sin empezar; «hilo <nombre>» fija un hilo arriba y «hilo» lo suelta',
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
        'docs/MI-MESA.md: esa la regenera la herramienta mesa y se reescribe entera.',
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
    // La que usa Claude para regenerar la mesa, en lugar del guion copiado del
    // repo que el flujo de trabajo le manda correr (1.15.0).
    await $.tool.register({
      name: 'mesa',
      isDeferred: false,
      description: [
        'Regenera docs/MI-MESA.md, la mesa de trabajo del panel «Mi mesa», con el generador del mod contra Jira.',
        'Úsala cada vez que el flujo de trabajo pida regenerar la mesa —al crear un ticket, al ponerle la',
        'etiqueta de un hilo, al pasarlo a En curso o al cerrarlo—, **en lugar de** correr',
        'scripts/qa/listar-mi-mesa.js o tool/listar_mi_mesa.dart: ese guion reescribe la mesa con el',
        'formato viejo. Si contesta que el repo usa su guion, propón al usuario migrarlo con la herramienta',
        'migrar; si no lo quiere, corre el comando que dice.',
        'Con accion supervision_on / supervision_off enciende o apaga el modo supervisión en este repo, solo',
        'para el usuario —la mesa pasa a ser todo lo abierto del Team o del proyecto, de quien sea—, y',
        'supervision_auto deja que mande /config; úsala cuando lo pida, y no edites .mi-mesa.local.json a mano.',
        'Contesta en una frase qué pasó; si falta algo de configuración, díselo al usuario tal cual.',
      ].join(' '),
      inputSchema: {
        type: 'object',
        properties: {
          accion: {
            type: 'string',
            enum: ['regenerar', 'supervision_on', 'supervision_off', 'supervision_auto'],
            description: 'regenerar la mesa, o cambiar el modo supervisión de este repo y regenerarla',
          },
        },
      },
    })
    // La que usa Claude para marcar en el panel el ticket que propone seguir
    // (1.22.0).
    await $.tool.register({
      name: 'siguiente',
      isDeferred: false,
      description: [
        'Marca en el panel «Mi mesa» el ticket que le propones al usuario como el siguiente a trabajar.',
        'Úsala cada vez que, al terminar una tarea o al cerrar un ticket, sugieras qué ticket seguir: pasa',
        'su clave (p. ej. LAN-2754). Solo marca la fila en el panel; no lo arranca ni toca Jira.',
        'Contesta si quedó marcado; si la clave no está en la mesa, no marca nada y lo dice.',
      ].join(' '),
      inputSchema: {
        type: 'object',
        properties: {
          clave: { type: 'string', description: 'La clave del ticket que propones seguir, tal como sale en la mesa' },
        },
        required: ['clave'],
      },
    })
    await $.tool.register({
      name: 'migrar',
      isDeferred: false,
      description: [
        'Pasa este repositorio del guion de la mesa (scripts/qa/listar-mi-mesa.js, tool/listar_mi_mesa.dart)',
        'al generador de mi-mesa: propone el .mi-mesa.json —proyectos, sitio y Team, averiguados de la mesa',
        'y de Jira—, se lo enseña al usuario en un diálogo y, si dice que sí, lo escribe y regenera la mesa.',
        'Úsala cuando el usuario pida migrar la mesa o cuando la herramienta mesa diga que el repo usa su guion',
        'y el usuario quiera pasarlo. Haz después, en una rama y con su visto bueno, lo que diga que queda.',
      ].join(' '),
      inputSchema: {
        type: 'object',
        properties: {
          proyectos: { type: 'string', description: 'Claves de proyecto de Jira, separadas por comas, si el usuario las dijo; si no, se deducen' },
          team: { type: 'string', description: 'UUID del Team, o vacío para el proyecto entero, si el usuario lo dijo; si no, se pregunta a Jira' },
        },
      },
    })
    await refresh($)
    await refreshNotas($)
    await refreshPrompts($)
    await refreshSesion($)
    void refreshPr($)
    void refreshPrs($)
    void refreshTema($)
    $.clock.every(15_000, async () => {
      void refreshPr($)
      void refreshPrs($)
      void refreshTema($)
      void refreshEstado($)
      await refresh($)
      await refreshNotas($)
      await caducarBorradas($)
      await refreshPrompts($)
      await refreshSesion($)
    })
    // Solo donde hay algo de mi-mesa: en un repo sin mesa, sin `.mi-mesa.json`,
    // sin post-it y sin guion, el panel abría con «No hay docs/MI-MESA.md» en
    // rojo en cada sesión. `/mi-mesa` lo sigue abriendo a mano en cualquiera.
    void abrirSiToca($).catch(() => {})
    // Sin `await`: Jira puede tardar, y la sesión no espera a la mesa.
    void ponerAlDia($).catch(() => {})
    return next(e)
  })

  on('command.run', { command: 'mi-mesa' }, async ($, e) => {
    const args = (e.args ?? '').trim()
    if (args) {
      if (/^viejos$/iu.test(args)) {
        await refresh($)
        await openPane($)
        const lista = viejos(await read($, mesa), (await read($, vigentes)) ?? (await vigentesGuardados($)))
        if (lista.length === 0) return { text: `No tienes tickets con ${DIAS_ESPERANDO} días o más sin empezar.` }
        void limpiarViejos($, lista).catch(() => {})
        return { text: `${lista.length} con ${DIAS_ESPERANDO} días o más sin empezar.` }
      }
      const orden = /^hilo(?:\s+(.+))?$/iu.exec(args)
      if (orden) {
        await refresh($)
        await openPane($)
        return { text: await hiloPorOrden($, (orden[1] ?? '').trim()) }
      }
      const pedido = pedidoSupervision(args)
      if (!pedido) return { text: 'Uso: /mi-mesa abre el panel; /mi-mesa supervision [on|off|auto] cambia el modo de este repo; /mi-mesa viejos repasa los que llevan mucho sin empezar; /mi-mesa hilo <nombre> fija un hilo arriba, y sin nombre lo suelta.' }
      await openPane($)
      const { texto, conGenerador } = await cambiarSupervision($, pedido)
      // Con la ↻ de siempre: su diálogo dice contra qué Jira va.
      if (conGenerador) void regenerar($).catch(() => {})
      return { text: conGenerador ? `${texto} Confirma para regenerar la mesa.` : texto }
    }
    await refresh($)
    await refreshNotas($)
    await refreshPrompts($)
    await refreshSesion($)
    void refreshPr($, true)
    void refreshPrs($, true)
    await refreshTema($)
    await openPane($)
    return { text: 'Panel de la mesa abierto.' }
  })

  // Apunte optimista: el host escribe el historial a su ritmo y el panel no
  // debe esperar al siguiente ciclo para enseñar lo que acabas de mandar.
  on('prompt.submit', ($, e, next) => {
    const entero = e.text.trim()
    const text = entero.replace(/\s+/gu, ' ')
    // Sin `await` y con el fallo tragado: este hook está en el camino del
    // prompt y lo que apunta es decorativo, así que no puede ni frenar ni
    // comerse lo que acabas de mandar. El ciclo de 15 s lo recupera del
    // historial de todas formas.
    if (text && !text.startsWith('/')) {
      void update($, prompts, prev => [{ text, at: Date.now(), ...(entero === text ? {} : { entero }) }, ...prev].slice(0, ULTIMOS)).catch(
        () => {},
      )
      // Una orden con `/` puede no abrir turno: si lo abre, lo dice el ciclo.
      void update($, estado, () => 'busy').catch(() => {})
    }
    void ponerAlDia($).catch(() => {})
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

  on('tool.call', { tool: HERRAMIENTA_MESA }, async ($, e) => {
    const s = /^supervision_(on|off|auto)$/u.exec(String(e.accion ?? ''))?.[1] as PedidoSupervision | undefined
    if (!s) return { result: await regenerarPorClaude($) }
    // Sin diálogo, como `regenerar`: se escribe el modo y se regenera aquí mismo.
    const { texto, conGenerador } = await cambiarSupervision($, s)
    return { result: conGenerador ? `${texto} ${await regenerarPorClaude($)}` : texto }
  })

  on('tool.call', { tool: HERRAMIENTA_SIGUIENTE }, async ($, e) => ({
    result: await marcarSiguiente($, typeof e.clave === 'string' ? e.clave : ''),
  }))

  on('tool.call', { tool: HERRAMIENTA_MIGRAR }, async ($, e) => ({
    result: await migrarPorClaude($, {
      ...(typeof e.proyectos === 'string' ? { proyectos: e.proyectos } : {}),
      ...(typeof e.team === 'string' ? { team: e.team } : {}),
    }),
  }))

  on('command.run', { command: 'nota' }, async ($, e) => {
    const args = (e.args ?? '').trim()
    // Con o sin texto detrás: `/nota --quitar` a secas no es una nota que diga
    // «--quitar», es una orden a medias, y `nota` contesta qué falta.
    const quitar = /^--?quitar(?:\s+|$)/u.exec(args)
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
    // Solo el bucle principal, acabe como acabe. Sin `await`: es un adorno y no
    // puede retrasar la respuesta. Si queda un agente detrás, lo dice el ciclo.
    if (e.agentId === undefined) {
      void update($, estado, () => 'idle').catch(() => {})
      // El nombre automático llega con el primer turno, y es ahora cuando Claude
      // acaba de abrir un PR o de subir algo.
      void refreshSesion($)
      void refreshPr($, true)
      void refreshPrs($, true)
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
    const entera = await read($, mesa)
    const m = { ...entera, hilos: hilosALaVista(entera.hilos, await read($, filtro), await read($, fijado), await read($, desplegados)) }
    // El título abierto suma filas que aquí no se saben contar sin el ancho:
    // se cuenta de más, una por cada 20 caracteres, y el dibujado recorta.
    const leyendo = await read($, abierto)
    const leido = leyendo ? m.hilos.flatMap(h => h.tickets).find(t => t.key === leyendo) : undefined
    const titulo = `${leido?.summary ?? ''}${dichoBloqueo(leido?.bloqueos)}`
    const tope = Math.max(0, filasDeMesa(m) + (titulo ? Math.ceil(titulo.length / 20) : 0) - 1)
    const prev = await read($, vista)
    const desde = Math.min(tope, Math.max(0, Math.min(prev, tope) + e.by))
    if (desde !== prev) await update($, vista, () => desde)
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Text } = $.ui.resolve(e)
    const entera = await read($, mesa)
    const busca = await read($, filtro)
    const campo = await read($, casilla)
    const parado = (await read($, estado)) === 'idle'
    const plegados = await estanPlegados($)
    const sinNotas = await estanNotasPlegadas($)
    // Con una búsqueda, la mesa que se dibuja es solo lo que casa; las cifras
    // del pulso y los avisos son de la mesa entera y no cambian.
    const m = { ...entera, hilos: hilosALaVista(entera.hilos, busca, await read($, fijado), await read($, desplegados)) }
    const conFijado = m.hilos.some(hilo => hilo.fijado)
    const ultimos = await read($, prompts)
    const post = await read($, notas)
    const quitadas = await read($, borradas)
    const reg = await read($, regen)
    const mirilla = await read($, vista)
    const leyendo = await read($, abierto)
    const propuesto = await read($, sugerido)
    const { pr: deRama, donde } = await read($, pr)
    // `donde` es «carpeta rama»: la carpeta puede llevar espacios y la rama no.
    // Se busca en la mesa entera, no en lo filtrado.
    const claves = entera.hilos.flatMap(hilo => hilo.tickets.map(t => t.key))
    const actual = claveDeRama(donde.slice(donde.lastIndexOf(' ') + 1), claves)
    const conPr = prPorTicket((await read($, prs)).prs, claves)
    const claridad = await read($, tema)
    const tocan = queToca(entera, conPr)
    const siguenValiendo = (await read($, vigentes)) ?? (await vigentesGuardados($))
    // Los padres de contexto no son tickets tuyos: ocupan fila, pero no cuentan.
    const total = entera.hilos.reduce((n, hilo) => n + hilo.tickets.filter(t => !t.contexto).length, 0)
    const cuantos = busca
      ? `${m.hilos.reduce((n, hilo) => n + hilo.tickets.length, 0)} de ${total} tickets · «${busca}»`
      : `${total} tickets`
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
    const nombre = await read($, sesion)
    // La versión va pegada a «MI MESA» y no al final: la barra se recorta por
    // la derecha, y lo que se pierde primero tiene que ser la cola del nombre
    // del repositorio, que se reconoce por el principio, y no la versión, que
    // es lo que se mira para saber si el reinicio cogió el mod nuevo.
    const titulo = ` MI MESA${ver ? ` v${ver}` : ''} · ${(m.repo || 'sin repo').toUpperCase()}`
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
    // Plegado (1.28.0) no envuelve ninguna: se queda en su rótulo.
    const envueltas = (sinNotas ? [] : post.lines.slice(0, NOTAS_MAX)).map(l => envolver(l, width - MARGEN))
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
    // La fila del «Deshacer» (1.30.0), en el sitio de la última que se quitó.
    // Sale aunque fuera la única nota: es cuando más falta hace.
    const hueca = sinNotas ? undefined : quitadas.at(-1)
    const altoNotas = post.lines.length > 0 || hueca ? Math.min(alto, techo) + 1 + (hueca ? 1 : 0) : 0
    // Los botones llevan una fila de su franja encima y otra debajo, salvo en
    // un panel bajo, donde esas dos las necesita más la mesa.
    const aire = rows === 0 || rows >= 20 ? 1 : 0
    // Lo que queda para la mesa y los mensajes, ya sin el post-it ni el pie.
    const libres = Math.max(0, rows - altoNotas - 1 - 2 * aire)
    const parte = rows >= 12 && libres >= 10
    // Plegados se quedan en la raya y el rótulo, y lo demás es para la mesa.
    let abajo = parte ? (plegados ? 2 : Math.max(4, libres - Math.ceil((libres * 3) / 4))) : 0
    let arriba = parte ? libres - abajo : undefined
    // La línea y el rótulo se quedan dos de las filas del cuarto de abajo.
    const caben = plegados ? 0 : parte ? Math.max(1, abajo - 2) : ULTIMOS

    /**
     * La mesa, aplanada a una fila por línea: el rótulo de cada hilo, sus
     * tickets y una fila en blanco entre hilos. De un plegado, solo el rótulo.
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
      if (llevaHueco(m.hilos, i)) filas.push(<Text key={`blanco-${i}`}>{' '}</Text>)
      const deHilo = nombreDeHilo(hilo.title)
      if (busca) {
        // Buscando, el rótulo no se pulsa: lo que se ve es un trozo del hilo.
        filas.push(
          <Text key={`hilo-${i}`} color="cyan">
            {recortar(hilo.title, width - 1)}
          </Text>,
        )
      } else if (hilo.fijado) {
        filas.push(
          <Box key={`hilo-${i}`} flexDirection="row" flexShrink={0}>
            <Text bold color="cyan">
              {rellenar(recortar(`📌 ${hilo.title}`, width - 10), width - 9)}
            </Text>
            <Button
              key="soltar-hilo"
              plain
              dimColor
              label="× soltar"
              hover={{ color: 'red', bold: true }}
              onPress={() => {
                void fijarHilo($, '').catch(() => {})
              }}
            />
          </Box>,
        )
      } else if (conFijado) {
        // El PR en rojo se dice aunque esté plegado: es lo que no puede esperar a
        // que sueltes el hilo.
        const fallan = hilo.plegado ? hilo.tickets.filter(t => conPr.get(t.key)?.estado === 'falla').length : 0
        const enRojo = fallan === 0 ? '' : ` · ${fallan} PR ${fallan === 1 ? 'falla' : 'fallan'}`
        filas.push(
          <Box key={`hilo-${i}`} flexDirection="row" flexShrink={0}>
            <Button
              key={`plegar-${deHilo}`}
              plain
              label={`${hilo.plegado ? 'Mostrar' : 'Ocultar'} el hilo ${deHilo}`}
              hover={{ scope: `plegar-${deHilo}`, underline: true }}
              onPress={() => {
                void update($, desplegados, prev => (prev.includes(deHilo) ? prev.filter(x => x !== deHilo) : [...prev, deHilo])).catch(() => {})
              }}
            >
              <Text {...(hilo.plegado ? { dimColor: true } : { color: 'cyan' as const })}>
                {recortar(`${hilo.plegado ? '▸' : '▾'} ${hilo.title}`, Math.max(1, width - 4 - enRojo.length))}
              </Text>
            </Button>
            {enRojo ? <Text color="error">{enRojo}</Text> : null}
            <Text> </Text>
            <Button
              key={`fijar-${deHilo}`}
              plain
              label={`Fijar arriba el hilo ${deHilo}`}
              hover={{ bold: true }}
              onPress={() => {
                void fijarHilo($, deHilo).catch(() => {})
              }}
            >
              <Text>📌</Text>
            </Button>
          </Box>,
        )
      } else {
        filas.push(
          <Box key={`hilo-${i}`} flexDirection="row" flexShrink={0}>
            <Button
              key={`fijar-${deHilo}`}
              plain
              label={`Fijar arriba el hilo ${deHilo}`}
              hover={{ scope: `fijar-${deHilo}`, underline: true }}
              onPress={() => {
                void fijarHilo($, deHilo).catch(() => {})
              }}
            >
              <Text color="cyan">{recortar(hilo.title, width - 1)}</Text>
            </Button>
          </Box>,
        )
      }
      if (hilo.plegado) return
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
        /* La clave abre el ticket en Jira —si hay URL en `/config`— y el ▶️
           del borde derecho lo arranca. Dos columnas menos para la línea, que
           se rellena hasta el ▶️: así el botón queda siempre en el mismo
           sitio. La fila es el ámbito del hover, como la de cada nota. */
        // El color dice de quién es y la intensidad, en qué estado está
        // (1.23.0): lo tuyo sin color, lo sin asignar en gris y lo de cada
        // persona en el suyo, pleno si está en curso y lavado si no. El padre
        // que no es tuyo va como lo no empezado: es contexto, no trabajo.
        const tono = tonoDeTicket(t)
        // El de la rama actual va en negro sobre su fondo, sin el color del
        // dueño ni el apagado, que encima de él no se leerían (1.34.0).
        const esActual = t.key === actual
        const color = esActual ? FILA_ACTUAL.letra : tono.color
        const estilo = {
          ...(color ? { color } : {}),
          ...(esActual ? { bold: true } : tono.dim ? { dimColor: true } : {}),
          ...(tono.italic ? { italic: true } : {}),
        }
        // La instancia de la mesa manda: `/config` es una para todos los repos.
        const url = urlDeTicket(m.jira ?? jiraBase, t.key)
        // Siete columnas para los botones del borde: el ojo y el ▶️, emojis de
        // dos cada uno, y los dos espacios que los separan.
        // El propuesto lleva 👉 delante: tres columnas que salen de su propia
        // línea, no de las demás, para que los botones sigan en su sitio.
        // Una subtarea no las cede: su sangría son dos espacios, lo que mide
        // el 👉, y el dedo va en su lugar. Empujarla descuadraba el árbol: su
        // `├` caía tres columnas a la derecha del de sus hermanas (1.22.1).
        const siguiente = propuesto === t.key && !t.contexto
        const enSangria = siguiente && t.rama !== undefined
        // El PR del ticket (1.35.0) son cuatro columnas más, también de su línea.
        const suPr = conPr.get(t.key)
        const marcaPr = suPr && MARCA_PR[suPr.estado]
        // Los días parado (1.37.0), lo mismo: lo que midan, de su línea.
        // Los que esperan en la cola (1.38.0) van en el mismo sitio, apagados: son
        // muchos más, y en ámbar taparían a los que alguien dejó a medias.
        const parado = diasParado(t, entera.generated)
        const espera = parado === undefined ? diasEsperando(t, entera.generated, siguenValiendo[claveVigente(entera.jira, t.key)]) : undefined
        const dias = parado ?? espera
        // Los tuyos se pulsan para decidir qué hacer con ellos (1.41.0).
        const viejo = espera !== undefined && t.owner === undefined && !t.contexto ? { clave: t.key, resumen: t.summary, dias: espera } : undefined
        const estiloDias = esActual ? { color: FILA_ACTUAL.letra, bold: true } : parado === undefined ? { dimColor: true } : { color: 'warning' as const }
        const enDias = dias === undefined ? '' : ` ${dias}d`
        // De qué hilo lo trajo el fijado (1.45.0), una vez por familia: las
        // subtareas van debajo. En un panel estrecho cede el sitio al título.
        const deOtro = t.de !== undefined && t.rama === undefined && width >= 60 ? ` ${recortar(`de ${t.de}`, 18)}` : ''
        const trozos = trozosDeTicket(t, Math.max(1, width - 7 - (siguiente && !enSangria ? 3 : 0) - (suPr ? 4 : 0) - enDias.length - anchoEnTerminal(deOtro)))
        if (enSangria) {
          if (trozos.antes.startsWith('  ')) trozos.antes = trozos.antes.slice(2)
          else if (!trozos.antes && trozos.despues.startsWith('  ')) trozos.despues = trozos.despues.slice(2)
        }
        const { antes, clave, despues } = trozos
        const abiertoEste = leyendo === t.key
        filas.push(
          <Box
            key={`${t.contexto ? 'contexto-' : ''}${t.key}`}
            flexDirection="row"
            flexShrink={0}
            {...(esActual ? { backgroundColor: FILA_ACTUAL.fondo } : {})}
          >
            {siguiente ? <Text key="siguiente">{enSangria ? '👉' : '👉 '}</Text> : null}
            {/* Un arreglo y no un Fragment: el motor dibuja el Fragment como una
                Box en columna, y la línea se partía en tres filas. */}
            {url && clave
              ? [
                  <Text key="antes" {...estilo}>
                    {antes}
                  </Text>,
                  /* Un `Button` no tiene `color`: con color, la clave va de
                     hijo en un Text, como el glifo del ojo. */
                  color ? (
                    <Button
                      key={`abrir-${t.key}`}
                      plain
                      label={clave}
                      hover={{ scope: `clave-${t.key}`, color: 'cyan', underline: true }}
                      onPress={press => {
                        void abrirTicket($, url, press.surface).catch(() => {})
                      }}
                    >
                      <Text {...estilo}>{clave}</Text>
                    </Button>
                  ) : (
                    <Button
                      key={`abrir-${t.key}`}
                      plain
                      label={clave}
                      dimColor={tono.dim === true}
                      hover={{ scope: `clave-${t.key}`, color: 'cyan', underline: true }}
                      onPress={press => {
                        void abrirTicket($, url, press.surface).catch(() => {})
                      }}
                    />
                  ),
                  <Text key="despues" {...estilo}>
                    {despues}
                  </Text>,
                ]
              : [
                  <Text key="linea" {...estilo}>
                    {`${antes}${clave}${despues}`}
                  </Text>,
                ]}
            {deOtro ? (
              <Text key="de-otro" {...(esActual ? { color: FILA_ACTUAL.letra } : { dimColor: true })}>
                {deOtro}
              </Text>
            ) : null}
            {viejo ? (
              <Button
                key={`viejo-${t.key}`}
                plain
                label={`Decidir qué hacer con ${t.key}, ${viejo.dias} días sin empezar`}
                hover={{ scope: `viejo-${t.key}`, underline: true }}
                onPress={() => {
                  void repasar($, [viejo]).catch(() => {})
                }}
              >
                <Text {...estiloDias}>{enDias}</Text>
              </Button>
            ) : enDias ? (
              <Text key="parado" {...estiloDias}>
                {enDias}
              </Text>
            ) : null}
            {suPr && marcaPr
              ? [
                  <Text key="hueco-pr"> </Text>,
                  <Button
                    key={`pr-${t.key}`}
                    plain
                    label={`Abrir el PR #${suPr.numero} de ${t.key}, ${marcaPr.dice}`}
                    hover={{ scope: `pr-${t.key}`, underline: true }}
                    onPress={press => {
                      void abrirTicket($, suPr.url, press.surface).catch(() => {})
                    }}
                  >
                    {/* En la fila de la rama, en negro: los colores del tema no
                        se leen sobre su verde, y el signo ya lo dice. */}
                    <Text
                      {...(esActual
                        ? { color: FILA_ACTUAL.letra, bold: true }
                        : marcaPr.tono === 'apagado'
                          ? { dimColor: true }
                          : marcaPr.tono === 'nada'
                            ? {}
                            : { color: COLOR_PR[marcaPr.tono] })}
                    >
                      {marcaPr.text}
                    </Text>
                  </Button>,
                ]
              : null}
            <Text> </Text>
            {/* El ojo abre el título entero debajo de la fila (1.21.0). Va en
                todos, padres ajenos incluidos: leer no arranca nada. Encendido
                mientras está abierto, para que se vea qué fila lo tiene. */}
            <Button
              key={`leer-${t.key}`}
              plain
              label={abiertoEste ? `Cerrar el título de ${t.key}` : `Leer el título de ${t.key}`}
              hover={{ color: 'cyan', bold: true }}
              onPress={() => {
                void update($, abierto, prev => (prev === t.key ? '' : t.key)).catch(() => {})
              }}
            >
              {/* Un `Button` no tiene `color` propio: el glifo va de hijo,
                  como la `↻` del título. Es el emoji 👁️ con su selector
                  FE0F, que lo pide en presentación emoji —dos columnas, como
                  el ✅ de la línea— en lugar del glifo de texto, cuyo ancho
                  cambia de un terminal a otro. Un `◉` se leía como un punto.
                  Abierto va en negritas; el color no tiñe un emoji. */}
              <Text {...(abiertoEste ? { bold: true } : { dimColor: true })}>👁️</Text>
            </Button>
            <Text> </Text>
            {/* El padre que no es tuyo no se arranca: en su sitio, un hueco del
                mismo ancho para que la fila mida lo mismo que las demás. */}
            {/* Desde la 1.21.0 es el emoji ▶️ y no el `▷`: con el ojo al
                lado, un glifo de texto se perdía entre dos emojis. Lleva el
                selector FE0F, que lo pide en presentación emoji —dos columnas—
                y lo distingue del `▶` de texto que marca lo empezado al
                principio de la línea. El hueco del padre ajeno mide dos. */}
            {t.contexto ? (
              <Text>{'  '}</Text>
            ) : (
              <Button
                key={`arrancar-${t.key}`}
                plain
                label={`Arrancar ${t.key}`}
                hover={{ bold: true }}
                onPress={() => {
                  void arrancar($, t).catch(() => {})
                }}
              >
                <Text>▶️</Text>
              </Button>
            )}
          </Box>,
        )
        // El título entero, envuelto al ancho y sangrado bajo la fila, como
        // filas de la mesa: así la ventana las cuenta y se desplaza por ellas.
        if (abiertoEste) {
          const lineas = [t.summary, dichoBloqueo(t.bloqueos)].filter(Boolean).flatMap(s => envolver(s, width - 7))
          lineas.forEach((l, j) =>
            filas.push(
              <Text key={`titulo-${t.key}-${j}`} color="cyan">
                {`    ${l}`}
              </Text>,
            ),
          )
        }
      }
    })
    // Lo buscado no está: se dice, y se ofrece abrirlo en Jira. No se trae al
    // panel: la mesa es lo que su fichero dice, y esto no lo regenera.
    if (busca && filas.length === 0) {
      filas.push(
        <Text key="sin-resultados" color="warning">
          {recortar(`«${busca}» no está en tu mesa`, width - 1)}
        </Text>,
      )
      for (const posible of clavesPosibles(entera.hilos, busca)) {
        const url = urlDeTicket(entera.jira ?? jiraBase, posible)
        if (!url) continue
        filas.push(
          <Box key={`en-jira-${posible}`} flexDirection="row" flexShrink={0}>
            <Button
              key={`buscar-en-jira-${posible}`}
              plain
              label={`Abrir ${posible} en Jira`}
              hover={{ color: 'cyan', underline: true }}
              onPress={press => {
                void abrirTicket($, url, press.surface).catch(() => {})
              }}
            />
          </Box>,
        )
      }
    }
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
    /**
     * Desde la 1.17.0, la pista primero dice que la mesa la escribe un guion,
     * si es así: sin `.mi-mesa.json`, actualizar el mod no cambiaba nada en
     * esos repos y nadie se enteraba de que había otra cosa.
     */
    const migrable = !reg.interno && reg.guion !== undefined && !reg.aviso
    const motivo = !migrable && !m.pulso && m.sinPulso ? `Sin pulso: ${m.sinPulso}` : ''
    const pista = migrable
      ? `La escribe ${reg.guion}, sin árbol: pídele a Claude «migra la mesa»`
      : m.pulso || motivo
      ? ''
      : reg.interno
        ? 'Sin pulso: pulsa la ↻ para generarlo con tu Jira'
        : 'Sin pulso: pon el Jira en .mi-mesa.json o en /config y pulsa la ↻'
    // La casilla de buscar, siempre a la vista si hay algo en lo que buscar.
    const buscable = total > 0
    // «¿Qué toca ahora?» (1.39.0). Se quita con una búsqueda puesta, que podría
    // esconder la fila que marca; en un panel bajo, donde esa línea la necesita
    // más la mesa; y sin nada tuyo que proponer.
    const conToca = tocan.length > 0 && !busca && (rows === 0 || rows >= 24)
    const motivoToca = tocan.find(c => c.clave === propuesto)?.motivo
    const cabecera =
      2 + (conToca ? 1 : 0) + (deRama ? 1 : 0) + (buscable ? 1 : 0) + (marcador.length > 0 ? 1 : 0) + (m.error ? 1 : 0) + (reg.error ? 1 : 0) + (reg.aviso ? 1 : 0) + (pista || motivo ? 1 : 0)
    /**
     * La carrera de la semana, al pie de la mesa: tres filas —cifras, flechas
     * y pista—, más la raya que la separa si no hay fondo, que salen de la ventana de la mesa,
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
    // Sin nada que la separe, al desplazar, la mesa parecía montarse en la
    // carrera. Con el tema sabido la separa su fondo (1.36.0), y sobran la raya
    // de encima y la de debajo, que es la de los mensajes: dos filas más para
    // los tickets. Sin él van las dos, como antes.
    const conFondo = claridad !== ''
    const carrera =
      posible && (arriba === undefined || arriba - cabecera - (conFondo ? 2 : 4) >= 3) ? posible : undefined
    const sinRayas = carrera !== undefined && conFondo
    const altoCarrera = carrera ? (sinRayas ? 3 : 4) : 0
    // La fila de la raya de los mensajes se la queda la mesa, no ellos.
    if (sinRayas && arriba !== undefined) {
      arriba += 1
      abajo -= 1
    }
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

    /**
     * Un botón del pie. Apagado es un texto del mismo ancho y no un botón: un
     * control que se deja pulsar y no hace nada se pulsa tres veces.
     */
    const boton = (clave: string, rotulo: string, color: string, fondo: string, hacer: () => Promise<unknown>) =>
      parado ? (
        <Button
          key={clave}
          plain
          label={rotulo}
          hover={{ scope: `pie-${clave}`, bold: true }}
          onPress={() => {
            void alPie($, hacer).catch(() => {})
          }}
        >
          <Text bold color={color} backgroundColor={fondo}>{` ${rotulo} `}</Text>
        </Button>
      ) : (
        <Text key={`${clave}-apagado`} color={PIE.apagado} backgroundColor={PIE.franja}>{` ${rotulo} `}</Text>
      )
    /** Las notas, con la fila del «Deshacer» donde estaba la que se quitó. */
    const conHueco = (filasDeNotas: RenderElement[]): RenderElement[] => {
      if (!hueca) return filasDeNotas
      const fila = (
        <Box key="deshacer-nota" flexDirection="row" flexShrink={0}>
          <Text dimColor>{'  Nota quitada · '}</Text>
          <Button
            key="deshacer"
            plain
            label="Deshacer"
            hover={{ underline: true }}
            onPress={() => {
              void deshacerBorrado($).catch(() => {})
            }}
          />
        </Box>
      )
      return [...filasDeNotas.slice(0, hueca.n), fila, ...filasDeNotas.slice(hueca.n)]
    }
    // `consent`: la respuesta es de quien pulsa, y el turno cuenta como suyo.
    const responder = (text: string) => () =>
      $.prompt.submit({ text, asUser: true, consent: `Pulsó «${text}» en el panel Mi mesa` })

    return (
      <Box flexDirection="column">
        {/* El post-it, y solo cuando hay algo escrito.
            El rótulo dice en su sitio si el repositorio está versionando el
            fichero, que es el único aviso que llega a tiempo: el mod lo apunta
            en `.git/info/exclude` al leerlo, pero eso no saca de git lo que
            alguien commiteó antes, y lo que hay dentro son notas de una
            persona. Lleva la orden escrita para no tener que ir a buscarla.
            El rótulo es negro sobre amarillo, los dos colores dichos, y no
            `inverse` sobre amarillo a secas: sin fondo dicho, pinta el texto del color del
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
            {/* El rótulo entero es el botón que lo pliega (1.28.0), como el de
                los mensajes. Plegado sigue diciendo cuántas notas hay y, si
                toca, que se suben a git: ese aviso no se puede esconder. Bajo el
                ratón el terminal invierte el texto de un botón, y negro sobre
                amarillo se volvía una fila negra. Por eso va ya invertido, con
                los colores al revés: se ve igual y el ratón no lo cambia, como
                el rótulo de los mensajes. */}
            <Box key="rotulo-notas" flexDirection="row" flexShrink={0}>
              <Button
                key="plegar-notas"
                plain
                label={sinNotas ? 'Mostrar las notas' : 'Ocultar las notas'}
                hover={{ color: 'yellow' }}
                onPress={() => {
                  void plegarNotas($, !sinNotas).catch(() => {})
                }}
              >
                <Text bold inverse color="yellow" backgroundColor="black">
                  {recortar(
                    ` ${sinNotas ? '▸' : '▾'} NOTAS (${post.lines.length})${restan > 0 && !sinNotas ? ` · +${restan}` : ''}${post.enGit ? ' · SE SUBE A GIT: git rm --cached NOTAS.md' : ''} `,
                    width,
                  ).padEnd(width)}
                </Text>
              </Button>
            </Box>
            {conHueco(pintadas.map((nota, i) => (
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
                <Box flexDirection="column" width={Math.max(10, width - MARGEN)}>
                  {nota.map((l, j) => (
                    <Text key={`fila-${j}`} bold color="warning">
                      {l}
                    </Text>
                  ))}
                </Box>
                <Text> </Text>
                <Button
                  key={`enviar-${i}`}
                  plain
                  label="Enviar la nota a Claude"
                  hover={{ bold: true }}
                  onPress={() => {
                    void enviarNota($, post.lines[i] ?? '').catch(() => {})
                  }}
                >
                  <Text>▶️</Text>
                </Button>
              </Box>
            )))}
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
              {barraDeTitulo(
                titulo,
                nombre,
                reg.fase === 'corriendo' ? ' · REGENERANDO… ' : ' ',
                Math.max(0, width - hueco),
              )}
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
          <Box
            key="cabecera"
            flexDirection="column"
            width={width}
            flexShrink={0}
            {...(claridad ? { backgroundColor: FONDO_CABECERA[claridad] } : {})}
          >
          {/* El PR de la rama (1.32.0): un solo botón con un Text por color, que
              se abre pulsando en cualquier parte de la línea.
              Con el ratón encima van todos en cian: el terminal invierte el
              botón trozo a trozo, y con sus colores salía a parches. */}
          {deRama ? (
            <Box key="pr" flexDirection="row" flexShrink={0}>
              <Button
                key="abrir-pr"
                plain
                label={`Abrir el PR #${deRama.numero}`}
                onPress={press => {
                  void abrirTicket($, deRama.url, press.surface).catch(() => {})
                }}
              >
                {trozosDePr(deRama, width).map((t, i) => (
                  <Text
                    key={`pr-${i}`}
                    hover={{ scope: 'pr', color: 'cyan', dimColor: false }}
                    {...(t.tono === 'apagado' ? { dimColor: true } : t.tono === 'nada' ? {} : { color: COLOR_PR[t.tono] })}
                  >
                    {t.text}
                  </Text>
                ))}
              </Button>
            </Box>
          ) : null}
          {/* La casilla de buscar, en su línea y siempre a la vista. El `value`
              es el de la última Enter y no lo que está filtrando: el dibujado
              llega después de la tecla, y uno atrasado le pisaría al que
              escribe deprisa lo último que tecleó. La × solo sale con algo que
              quitar.
              Va **encima** de la cuenta por las flechas: al filtrar dejan de
              hacer falta y se van, y con ellas delante la casilla perdía el
              teclado a media palabra y lo demás se escribía en el prompt. */}
          {buscable ? (
            <Box key="busqueda" flexDirection="row" width={width} height={1} overflow="hidden" flexShrink={0}>
              <Text>{'🔍 '}</Text>
              <Box key="campo" width={Math.max(1, width - 5)} height={1} overflow="hidden">
                <Input
                  key={`buscar-${campo.vez}`}
                  {...(campo.texto ? { value: campo.texto } : {})}
                  label="Buscar"
                  placeholder="número de ticket"
                  submitLabel="filtrar · esc vuelve al prompt"
                  onInput={texto => {
                    void buscarEnMesa($, texto).catch(() => {})
                  }}
                  onSubmit={texto => {
                    void fijarBusqueda($, texto).catch(() => {})
                  }}
                />
              </Box>
              {busca ? (
                <Button
                  key="limpiar-busqueda"
                  plain
                  dimColor
                  label="×"
                  hover={{ color: 'red', bold: true }}
                  onPress={() => {
                    void fijarBusqueda($, '').catch(() => {})
                  }}
                />
              ) : null}
            </Box>
          ) : null}
          {/* Un solo botón para las dos cosas: proponer y, ya propuesto, dar
              otro. Si el marcado lo puso Claude y no está en la lista, no hay
              porqué que dar y sigue la pregunta. */}
          {conToca ? (
            <Box key="toca" flexDirection="row" flexShrink={0}>
              <Button
                key="que-toca"
                plain
                label={motivoToca === undefined ? '¿Qué toca ahora?' : 'Proponer otro ticket'}
                hover={{ scope: 'toca', color: 'cyan' }}
                onPress={() => {
                  void proponer($).catch(() => {})
                }}
              >
                <Text>
                  {recortar(
                    motivoToca === undefined
                      ? '🎯 ¿Qué toca ahora?'
                      : `👉 ${propuesto} · ${motivoToca}${tocan.length > 1 ? ' · ¿otro?' : ''}`,
                    width,
                  )}
                </Text>
              </Button>
            </Box>
          ) : null}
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
                `${m.supervision ? 'SUPERVISIÓN · ' : ''}${cuantos} · ${m.hilos.length} hilos${asoma} · generada ${m.generated}`,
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
          </Box>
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
          {reg.aviso ? (
            <Box key="aviso-regen" flexShrink={0}>
              <Text color="red">{recortar(reg.aviso, width)}</Text>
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
            <Box
              key="carrera"
              flexDirection="column"
              width={width}
              flexShrink={0}
              {...(claridad ? { backgroundColor: FONDO_CABECERA[claridad] } : {})}
            >
              {/* La misma raya fina que separa los mensajes, si no hay fondo:
                  la carrera es otra sección, y una fila en blanco no lo decía
                  al desplazar. */}
              {sinRayas ? null : (
                <Text key="raya-carrera" color="black">
                  {'─'.repeat(width)}
                </Text>
              )}
              {[carrera.cifras, carrera.flechas].map((fila, i) => (
                <Box key={`carrera-${i}`} flexDirection="row">
                  {fila.map((t, j) => (
                    <Text key={`c-${i}-${j}`} {...(t.tu ? { bold: true } : t.color ? { color: t.color } : { dimColor: true })}>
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
              Negra, que es lo que contrasta en este tema; en uno oscuro se vería
              apagada y habría que subirla de color.
              Bajo una carrera con fondo sobra: ya se ve dónde acaba. */}
          {sinRayas ? null : <Text key="raya-mensajes" color="black">{'─'.repeat(width)}</Text>}
          {/* El rótulo entero es el botón que los pliega (1.25.0): un glifo
              suelto sería un blanco de un carácter. Con el fondo de la barra de MI
              MESA y de ancho completo, que es lo que lo hace leerse como título. */}
          <Box key="rotulo-mensajes" flexDirection="row" flexShrink={0}>
            <Button
              key="plegar-mensajes"
              plain
              label={plegados ? 'Mostrar los últimos mensajes' : 'Ocultar los últimos mensajes'}
              hover={{ color: 'yellow' }}
              onPress={() => {
                void plegarMensajes($, !plegados).catch(() => {})
              }}
            >
              <Text bold inverse color="cyan">
                {recortar(` ${plegados ? '▸' : '▾'} Últimos mensajes (${ultimos.length}) `, width).padEnd(width)}
              </Text>
            </Button>
          </Box>
          {ultimos.length === 0 && !plegados ? <Text dimColor>Nada todavía en este repo.</Text> : null}
          {ultimos.slice(0, caben).map((p, i) => (
            <Box key={`mensaje-${p.at}-${i}`} flexDirection="row" flexShrink={0}>
              {/* La fila entera es el botón (1.31.0): lo que se ve recortado se
                  copia completo. */}
              <Button
                key={`copiar-${i}`}
                plain
                label="Copiar el mensaje entero"
                onPress={e => copiarMensaje($, p, e.surface)}
              >
                <Text dimColor={i > 0}>{`${hora(p.at)} ${cut(p.text, Math.max(10, width - 6))}`}</Text>
              </Button>
            </Box>
          ))}
        </Box>
        {/* El pie (1.26.0): contestar y limpiar sin escribir. El Clear, en el
            otro extremo: va sin confirmación, y un clic desviado desde el «Sí»
            no puede vaciar la conversación. La franja es gris y no cian: con
            los mensajes plegados se fundiría con la barra de encima. */}
        <Box key="pie" flexDirection="row" width={width} height={1 + 2 * aire} paddingTop={aire} paddingBottom={aire} overflow="hidden" flexShrink={0} backgroundColor={PIE.franja}>
          <Text> </Text>
          {boton('responder-si', 'Sí', '#FFFFFF', PIE.si, responder('sí'))}
          <Text> </Text>
          {boton('responder-no', 'No', '#FFFFFF', PIE.no, responder('no'))}
          <Box key="hueco-pie" flexGrow={1} />
          {boton('limpiar-contexto', 'Clear', '#000000', PIE.clear, () => $.command.run({ command: 'clear' }))}
          <Text> </Text>
          {boton('salir', 'Exit', '#000000', PIE.exit, () => $.command.run({ command: 'exit' }))}
          <Text> </Text>
        </Box>
      </Box>
    )
  })
}

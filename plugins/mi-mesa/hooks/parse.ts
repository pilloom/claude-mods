import type { Dorsal, Hilo, Mesa, Notas, PrAbierto, PrDeRama, Prompt, Pulso, Ticket } from '../types'

/**
 * Una línea de ticket: la marca de estado y todo lo que viene detrás.
 *
 * Lo de detrás **ya no se parte aquí**. La línea tiene una columna que puede
 * estar o no estar —el tipo del ticket (`🐞`, `✅`, `📖`), que unas mesas
 * escriben y otras todavía no—, y meterla como grupo opcional de este patrón
 * obliga a decir *qué* emojis se aceptan: un tipo nuevo en Jira, con un emoji
 * que esa lista no conociera, dejaría de casar la línea **entera** y el ticket
 * desaparecería del panel. Partiendo por tokens no hay lista cerrada: lo que
 * esté delante de la clave es el tipo, sea lo que sea.
 *
 * La clave va **con el prefijo del proyecto abierto**, no con uno concreto. La
 * primera versión pedía `LAN-\d+`, que es el de `backend_lanzadera`, de donde
 * se portó este mod; en `renovatio` las claves son `REN-` y **no casaba
 * ninguna línea**, así que `parseMesa` devolvía cero hilos —los vacíos se
 * filtran al final— y el panel salía en blanco teniendo la mesa delante, bien
 * generada. El fichero nunca fue el problema: `register.tsx` ya lo busca en la
 * raíz de la sesión.
 *
 * La cola se parte aparte y no con más grupos opcionales aquí: así se lee qué
 * se separa y en qué orden, y un resumen con un `+` dentro no desplaza nada.
 */
const TICKET = /^(▶|·|🚧|↑)\s+(.*)$/u

/** La marca del padre que no está en tu mesa y sale solo como contexto. */
const CONTEXTO = '↑'

/**
 * La clave de un ticket, y nada más.
 *
 * Es lo que decide si el primer token de la línea es el tipo o ya es la clave,
 * así que va **anclada por los dos lados**: `LAN-2669algo` no es una clave, y
 * aceptarlo correría una columna entera.
 */
const CLAVE = /^[A-Z][A-Z0-9_]*-\d+$/u

/** Arranca el primer token de `s` y devuelve también lo que queda detrás. */
function partirToken(s: string): { token: string; resto: string } | undefined {
  const m = /^(\S+)\s+(.*)$/u.exec(s.trimStart())
  if (!m) return undefined
  return { token: m[1] ?? '', resto: m[2] ?? '' }
}

/**
 * Lee una línea de ticket: `marca [tipo] clave prioridad resumen [+hilos] [→quién]`.
 *
 * El tipo es **opcional** porque cada repositorio tiene su propio guion
 * generador y se portan de uno en uno: la mesa que todavía no escribe esa
 * columna se lee igual que antes, y el panel se limita a no pintar lo que no
 * hay. Es la misma regla que la columna de `→ quién lo tiene`.
 *
 * Una línea que no deja una clave donde toca no es un ticket y se descarta, que
 * es lo que mantiene fuera del panel lo que empieza por `·` sin serlo.
 */
function leerTicket(mark: string, cola: string): Ticket | undefined {
  const primero = partirToken(cola)
  if (!primero) return undefined
  // Lo que esté delante de la clave es el tipo. No se compara contra ninguna
  // lista: el emoji lo elige el guion de cada repositorio, no este fichero.
  const tipo = CLAVE.test(primero.token) ? undefined : primero.token
  const conClave = tipo === undefined ? primero : partirToken(primero.resto)
  if (!conClave || !CLAVE.test(conClave.token)) return undefined
  const conPrioridad = partirToken(conClave.resto)
  if (!conPrioridad) return undefined
  return {
    mark,
    key: conClave.token,
    priority: conPrioridad.token,
    ...partirCola(conPrioridad.resto),
    ...(mark === CONTEXTO ? { contexto: true as const } : {}),
    // `tipo` solo si la mesa lo escribe: la de un repo sin esa columna no gana
    // un campo vacío, y el panel decide por su ausencia que ahí no pinta nada
    // en vez de dejar un hueco.
    ...(tipo === undefined ? {} : { tipo }),
  }
}

/**
 * Quién lo tiene, si no eres tú: `→ sin asignar`, `→ Nombre`.
 *
 * Es una columna que no existía en la mesa de la que salió este mod y que la de
 * `renovatio` sí escribe. Sin separarla acababa pegada al resumen, que es lo
 * que el panel recorta: el nombre se comía el final del título.
 */
const OWNER = /\s{2,}→\s*(.+)$/u

/** Los otros hilos a los que pertenece, que el fichero marca con `+`. */
const THREADS = /\s{2,}(\+\S.*)$/u

/**
 * Lo mismo con un solo espacio delante: lo que escribía algún guion copiado.
 * Solo se prueba si no hay columna con dos, porque con uno un `→` o un `+`
 * del propio resumen —«Migrar pagos → Stripe», «Soporte +18»— se tomaba por
 * columna y el resto de la línea se iba con él (1.15.0).
 */
const OWNER_SUELTO = /\s+→\s*(.+)$/u
const THREADS_SUELTO = /\s+(\+\S.*)$/u

/**
 * De quién es subtarea: `↑LAN-2750` (desde la 1.15.0). Como el progreso, va
 * siempre tras **dos** espacios, que el generador pone y un resumen —que el
 * generador deja con espacios sencillos— no trae.
 */
const PADRE = /\s{2,}↑([A-Z][A-Z0-9_]*-\d+)$/u

/** Cuándo se movió por última vez, si está en curso: `~2026-11-30` (desde la 1.37.0). */
const MOVIDO = /\s{2,}~(\d{4}-\d{2}-\d{2})$/u

/** Cuándo se creó, si está sin empezar: `*2026-09-30` (desde la 1.38.0). */
const CREADO = /\s{2,}\*(\d{4}-\d{2}-\d{2})$/u

/** Qué lo bloquea, por los enlaces de Jira: `⛔LAN-2763,LAN-2780` (desde la 1.43.0). */
const BLOQUEOS = /\s{2,}⛔([A-Z][A-Z0-9_]*-\d+(?:,[A-Z][A-Z0-9_]*-\d+)*)$/u

/** Cuántas de sus subtareas están hechas: `[2/4]` (desde la 1.15.0). */
const PROGRESO = /\s{2,}\[(\d+)\/(\d+)\]$/u

/**
 * Separa de la cola de la línea lo que no es el resumen, de derecha a
 * izquierda: `resumen ⛔BLOQUEOS [hechas/total] ↑PADRE ~movido|*creado +hilos → quién`.
 */
function partirCola(cola: string): Pick<Ticket, 'summary' | 'otherThreads' | 'owner' | 'padre' | 'progreso' | 'movido' | 'creado' | 'bloqueos'> {
  let resto = cola
  // El formato de un solo espacio solo en la línea que no trae ninguna columna
  // con dos: si los hay, la línea es de las nuevas, y un `+` o un `→` tras un
  // espacio es del resumen.
  const vieja = !/\s{2,}/u.test(resto)
  const conDueno = OWNER.test(resto) || !vieja ? OWNER : OWNER_SUELTO
  const owner = conDueno.exec(resto)?.[1]?.trim()
  if (owner !== undefined) resto = resto.replace(conDueno, '')
  const conHilos = THREADS.test(resto) || !vieja ? THREADS : THREADS_SUELTO
  const otherThreads = conHilos.exec(resto)?.[1]?.trim() ?? ''
  if (otherThreads) resto = resto.replace(conHilos, '')
  const movido = MOVIDO.exec(resto)?.[1]
  if (movido !== undefined) resto = resto.replace(MOVIDO, '')
  const creado = CREADO.exec(resto)?.[1]
  if (creado !== undefined) resto = resto.replace(CREADO, '')
  const padre = PADRE.exec(resto)?.[1]
  if (padre !== undefined) resto = resto.replace(PADRE, '')
  const p = PROGRESO.exec(resto)
  const progreso = p ? { hechas: Number(p[1]), total: Number(p[2]) } : undefined
  if (progreso) resto = resto.replace(PROGRESO, '')
  const bloqueos = BLOQUEOS.exec(resto)?.[1]?.split(',')
  if (bloqueos) resto = resto.replace(BLOQUEOS, '')
  // Cada campo solo si lo hay: la mesa de un repo sin esa columna no gana uno.
  return {
    summary: resto.trim(),
    otherThreads,
    ...(owner === undefined ? {} : { owner }),
    ...(padre === undefined ? {} : { padre }),
    ...(progreso && progreso.total > 0 ? { progreso } : {}),
    ...(movido === undefined ? {} : { movido }),
    ...(creado === undefined ? {} : { creado }),
    ...(bloqueos === undefined ? {} : { bloqueos }),
  }
}

/**
 * Pone la rama del árbol a las subtareas que cuelgan del ticket de encima.
 *
 * Solo si están **seguidas** de su padre, que es como las escribe el
 * generador del mod: una subtarea suelta —el padre en otro hilo, o una mesa de
 * un guion que no las ordena— se queda sin rama, y el panel le pinta el
 * `↑PADRE` para que no pierda a quién pertenece.
 */
export function ponerRamas(tickets: Ticket[]): void {
  let raiz: string | undefined
  tickets.forEach((t, i) => {
    if (t.padre === undefined) {
      raiz = t.key
      return
    }
    if (t.padre !== raiz) return
    t.rama = tickets[i + 1]?.padre === raiz ? '├' : '└'
  })
}

/** La clave sin guion ni espacios y en mayúsculas: `lan 2669` vale por `LAN-2669`. */
function pelada(s: string): string {
  return s.toUpperCase().replace(/[\s-]+/gu, '')
}

/**
 * Los hilos con solo los tickets cuya clave contiene `texto` (1.25.0): el
 * número a secas, o la clave con guion o sin él. Sin texto, los de siempre.
 *
 * Un hilo sin coincidencias se cae entero y los demás conservan su rótulo. Las
 * ramas se vuelven a poner, porque dependen de lo que quede alrededor: una
 * subtarea que se queda sin su historia encima no puede colgar de otra.
 */
export function filtrarHilos(hilos: readonly Hilo[], texto: string): Hilo[] {
  const busca = pelada(texto)
  if (!busca) return [...hilos]
  const out: Hilo[] = []
  for (const hilo of hilos) {
    const tickets = hilo.tickets
      .filter(t => pelada(t.key).includes(busca))
      .map(({ rama: _, ...t }): Ticket => t)
    if (tickets.length === 0) continue
    ponerRamas(tickets)
    out.push({ ...hilo, tickets })
  }
  return out
}

/**
 * El nombre de un hilo sin su cuenta: `pagos (3)` es `pagos`, y
 * `pagos (1 de 4) — hoy`, de un guion copiado, también. La cuenta cambia en cada
 * regeneración, y el hilo fijado se recuerda por esto.
 */
export function nombreDeHilo(title: string): string {
  return title.replace(/\s+\(\d+(?: de \d+)?\).*$/u, '').trim()
}

/** Los otros hilos de un ticket, de su `+pagos,sesiones`. */
function otrosHilosDe(t: Pick<Ticket, 'otherThreads'>): string[] {
  return t.otherThreads.split(/[\s,]+/u).map(x => x.replace(/^\+/u, '')).filter(Boolean)
}

/** Los nombres de hilo que hay en la mesa: los que tienen sección y, detrás, los que solo salen como `+hilo`. */
export function nombresDeHilos(hilos: readonly Hilo[]): string[] {
  return [...new Set([...hilos.map(h => nombreDeHilo(h.title)), ...hilos.flatMap(h => h.tickets.flatMap(otrosHilosDe))])]
}

/**
 * Qué hilos puede querer decir `texto` (1.45.0): el que se llama así, sin mirar
 * tildes ni mayúsculas, o todos los que lo contienen. Con más de uno decide quien
 * lo escribió, no el mod.
 */
export function buscarHilo(hilos: readonly Hilo[], texto: string): string[] {
  const llana = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
  const busca = llana(texto)
  if (!busca) return []
  const nombres = nombresDeHilos(hilos)
  const igual = nombres.filter(n => llana(n) === busca)
  return igual.length > 0 ? igual : nombres.filter(n => llana(n).includes(busca))
}

/**
 * Los hilos con el fijado arriba y los demás plegados, salvo los de
 * `desplegados` (1.45.0). Sin fijado, o si ya no está en la mesa, los de siempre.
 *
 * Al fijado suben también los tickets que en el fichero están en otro hilo y
 * llevan este como `+hilo`: el generador pone cada uno solo en su hilo más grande.
 * Sube la familia entera, porque una subtarea sin su historia no dice de qué es.
 */
export function colocarHilos(hilos: readonly Hilo[], fijado: string, desplegados: readonly string[] = []): Hilo[] {
  if (!fijado || !nombresDeHilos(hilos).includes(fijado)) return [...hilos]
  const cuenta = (ts: readonly Ticket[]) => ts.filter(t => !t.contexto).length
  let propio: Hilo | undefined
  const traidos: Ticket[] = []
  const demas: Hilo[] = []
  for (const hilo of hilos) {
    const nombre = nombreDeHilo(hilo.title)
    if (nombre === fijado) {
      propio = hilo
      continue
    }
    const familias: Ticket[][] = []
    for (const t of hilo.tickets) {
      const ultima = familias.at(-1)
      if (t.rama !== undefined && ultima) ultima.push(t)
      else familias.push([t])
    }
    const quedan: Ticket[] = []
    for (const f of familias) {
      if (f.some(t => otrosHilosDe(t).includes(fijado))) traidos.push(...f.map(t => ({ ...t, de: nombre })))
      else quedan.push(...f)
    }
    if (cuenta(quedan) === 0) continue
    const title = quedan.length === hilo.tickets.length ? hilo.title : hilo.title.replace(/\(\d+\)/u, `(${cuenta(quedan)})`)
    demas.push({ title, tickets: quedan, ...(desplegados.includes(nombre) ? {} : { plegado: true as const }) })
  }
  const tickets = [...(propio?.tickets ?? []), ...traidos]
  const title = propio
    ? traidos.length === 0
      ? propio.title
      : propio.title.replace(/\(\d+\)/u, `(${cuenta(tickets)})`)
    : `${fijado} (${cuenta(tickets)})`
  return [{ title, tickets, fijado: true }, ...demas]
}

/**
 * Si entre un hilo y el de encima va una fila en blanco. Entre dos plegados no:
 * son una lista de rótulos, y el hueco se comería las filas que ahorra plegarlos.
 */
export function llevaHueco(hilos: readonly Hilo[], i: number): boolean {
  return i > 0 && !(hilos[i]?.plegado && hilos[i - 1]?.plegado)
}

/**
 * Qué claves puede querer decir una búsqueda que no encontró nada, para
 * ofrecer abrirlas en Jira: la clave entera si se escribió entera y, con el
 * número a secas, una por cada proyecto que haya en la mesa.
 */
export function clavesPosibles(hilos: readonly Hilo[], texto: string): string[] {
  const t = texto.trim().toUpperCase()
  const entera = /^([A-Z][A-Z0-9_]*)[\s-]+(\d+)$/u.exec(t) ?? /^([A-Z][A-Z_]*)(\d+)$/u.exec(t)
  if (entera) return [`${entera[1]}-${entera[2]}`]
  if (!/^\d+$/u.test(t)) return []
  const proyectos = new Set(hilos.flatMap(h => h.tickets.map(x => x.key.replace(/-\d+$/u, ''))))
  return [...proyectos].map(p => `${p}-${t}`)
}

/**
 * El guion que escribió la mesa, tal como la cabecera del fichero lo nombra.
 *
 * El fichero generado se autodeclara —«**Generado** por `scripts/qa/listar-mi-mesa.js`
 * el …»—, y de ahí sale el comando del botón de regenerar sin pedirle a nadie
 * que configure nada: cada repositorio nombra el suyo, que es el `.js` en los
 * de Node y el `.dart` en los de Flutter.
 *
 * Es texto de un fichero versionado, así que lo que se lee aquí **no** se
 * ejecuta sin más: `comandoDe` decide qué se acepta.
 */
const GUION = /generado\*\* por `([^`\n]+)`/i

/**
 * Los intérpretes que el botón de regenerar acepta, por extensión.
 *
 * La lista es cerrada a propósito: es lo que convierte una ruta leída de un
 * fichero del repositorio en un comando acotado. Lo que no esté aquí no se
 * ejecuta, aunque la cabecera lo nombre.
 */
const INTERPRETES: Record<string, string[]> = {
  '.js': ['node'],
  '.mjs': ['node'],
  '.cjs': ['node'],
  '.dart': ['dart', 'run'],
}

/** Los sitios donde se busca el guion cuando no hay cabecera que lo diga. */
export const GUIONES = ['scripts/qa/listar-mi-mesa.js', 'tool/listar_mi_mesa.dart']

/**
 * El comando que regenera la mesa, a partir de la ruta de su guion.
 *
 * Devuelve el `argv` de `$.process.run` —sin shell— o nada si la ruta no es de
 * las que se aceptan. Lo que se exige, y por qué: **relativa** y sin `..`,
 * porque una ruta absoluta apunta a cualquier sitio de la máquina y esto sale
 * de un fichero que cualquiera puede commitear; solo letras, dígitos, puntos,
 * barras y guiones, que es lo que puede ser el nombre de un guion; y una
 * extensión de `INTERPRETES`, que es quien decide con qué se ejecuta. Así lo
 * peor que puede pasar al pulsar el botón es que corra un guion del propio
 * repositorio, que es el que ya se corre a mano.
 *
 * No comprueba que exista: eso es del disco y lo hace quien llama.
 */
export function comandoDe(ruta: string): string[] | undefined {
  const limpia = ruta.trim()
  // El tope es contra una cabecera absurda, no contra una ruta larga de verdad.
  if (!limpia || limpia.length > 200) return undefined
  if (!/^[\w./-]+$/u.test(limpia)) return undefined
  // Un tramo vacío es la barra de delante, la del final o una doble.
  if (limpia.split('/').some(tramo => tramo === '' || tramo === '..')) return undefined
  const ext = /\.[a-z]+$/u.exec(limpia)?.[0]
  const interprete = ext === undefined ? undefined : INTERPRETES[ext]
  return interprete === undefined ? undefined : [...interprete, limpia]
}

/**
 * Lee del Markdown generado por listar-mi-mesa.js solo los tickets, en el
 * orden y el hilo en que salen. Se para en «Lo que NO está aquí», que no es
 * la mesa sino lo que se queda fuera.
 */
export function parseMesa(text: string, mtimeMs: number): Omit<Mesa, 'repo'> {
  const generated = /generado\*\* por .*? el (\d{4}-\d{2}-\d{2})/i.exec(text)?.[1] ?? '?'
  const generador = GUION.exec(text)?.[1]
  const jira = jiraDeCabecera(text)
  const supervision = supervisionDeCabecera(text)
  const hilos: Hilo[] = []
  let current: Hilo | undefined
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    if (line.startsWith('## ')) {
      if (/^## Lo que NO est/.test(line)) break
      current = { title: line.slice(3), tickets: [] }
      hilos.push(current)
      continue
    }
    const m = TICKET.exec(line)
    if (m && current) {
      const ticket = leerTicket(m[1] ?? '', m[2] ?? '')
      if (ticket) current.tickets.push(ticket)
    }
  }
  // `generador` y `pulso`, solo si el fichero los trae: una mesa sin ellos no
  // gana un campo vacío, y quien resuelve el guion o pinta el marcador sabe
  // que ahí no hay nada que mirar. La sección del pulso no estorba a los
  // hilos: no lleva líneas de ticket, así que entra y sale como un hilo vacío
  // y el filtro de abajo la quita de la cuenta.
  for (const h of hilos) ponerRamas(h.tickets)
  const pulso = parsePulso(text)
  // El motivo de que no haya pulso, que el generador del mod deja al pie: en
  // el fichero no lo leía nadie, y el panel solo enseñaba que faltaba.
  const sinPulso = pulso === undefined ? SIN_PULSO.exec(text)?.[1]?.trim() : undefined
  return {
    generated,
    hilos: hilos.filter(h => h.tickets.some(t => !t.contexto)),
    mtimeMs,
    ...(generador === undefined ? {} : { generador }),
    ...(jira === undefined ? {} : { jira }),
    ...(pulso === undefined ? {} : { pulso }),
    ...(sinPulso ? { sinPulso } : {}),
    ...(supervision ? { supervision: true as const } : {}),
  }
}

/**
 * Si la cabecera dice que la mesa es de supervisión (desde la 1.18.0). Solo en
 * la cabecera, como la instancia: un «modo supervisión» en el resumen de un
 * ticket no cambia de quién es la mesa.
 */
export function supervisionDeCabecera(text: string): boolean {
  const cabecera = text.split(/^## /mu)[0] ?? ''
  return /^>.*\*\*Modo supervisión\*\*/mu.test(cabecera)
}

/**
 * La instancia de Jira que la cabecera de la mesa declara (desde la 1.14.0):
 * una línea `> Jira: https://<instancia>.atlassian.net`, que el guion de cada
 * repositorio escribe junto a la de «Generado por».
 *
 * Va en la mesa y no solo en `/config` porque `/config` es uno para todos los
 * repositorios, y no todos van contra la misma instancia: con una URL global la
 * clave de un repo abría el Jira de otro. Quien sabe a qué instancia pregunta
 * es el guion, igual que sabe el tramo de la semana.
 *
 * Solo se lee en la **cabecera** —lo de antes del primer `##`—: un `Jira:`
 * citado en la prosa de un hilo no es la instancia de nada. Y solo `https://`,
 * recortada a su origen: `/browse/` lo pone el panel.
 */
export function jiraDeCabecera(text: string): string | undefined {
  const cabecera = text.split(/^## /mu)[0] ?? ''
  // El host, y solo un host: letras, dígitos, puntos y guiones, con puerto si
  // acaso. Sin esto valía `https://acme.atlassian.net@evil.example`, y la clave
  // abría la página de otro (1.15.0). Lo que siga al host tiene que ser un
  // final: una barra, un espacio o el cierre del Markdown.
  const m = /^>\s*(?:\*\*)?Jira(?:\*\*)?\s*:\s*(?:\*\*)?\s*<?(https:\/\/[A-Za-z0-9.-]+(?::\d+)?)(?=$|[\s/>`*)])/imu.exec(cabecera)
  return m?.[1]
}

/** La línea con la que el generador del mod dice por qué no hay pulso. */
const SIN_PULSO = /^- ⚠️ Sin pulso de la semana: (.+?)\.?$/mu

/**
 * Los mensajes que escribiste en este repo, del más nuevo al más viejo.
 *
 * La fuente es `~/.claude/history.jsonl`, que es donde el host apunta lo que se
 * teclea en el prompt: una línea JSON por mensaje, con `display`, `timestamp` y
 * el `project` desde el que se mandó. Se lee de ahí y no de los mensajes de la
 * sesión porque un `/clear` vacía la conversación y no el historial: el panel
 * sigue enseñando lo último que pasaste aunque acabes de limpiar el contexto.
 *
 * `project` se compara contra la raíz de la sesión —y no se acepta cualquier
 * ruta que empiece igual— porque los cuatro repos son hermanos: `lanzadera` es
 * prefijo de `lanzadera_driver`, y filtrar por prefijo mezclaría sus mensajes.
 *
 * Las barras (`/clear`, `/continuar`) se quedan fuera: son órdenes al host, no
 * mensajes al modelo, y llenaban el tercio de abajo de ruido repetido.
 */
export function parseHistory(text: string, project: string, limit: number): Prompt[] {
  const out: Prompt[] = []
  // De atrás hacia delante: el fichero va en orden y lo que se quiere es la cola.
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
    const line = (lines[i] ?? '').trim()
    if (!line.startsWith('{')) continue
    let row: { display?: unknown; timestamp?: unknown; project?: unknown; pastedContents?: unknown }
    try {
      row = JSON.parse(line) as typeof row
    } catch {
      // Una línea a medias (el host escribiendo mientras se lee) no tira el resto.
      continue
    }
    if (row.project !== project) continue
    const display = typeof row.display === 'string' ? row.display.trim() : ''
    if (!display || display.startsWith('/')) continue
    const enLinea = display.replace(/\s+/gu, ' ')
    const pegados = pegadosDe(row.pastedContents)
    out.push({
      text: enLinea,
      at: typeof row.timestamp === 'number' ? row.timestamp : 0,
      ...(display === enLinea ? {} : { entero: display }),
      ...(Object.keys(pegados).length > 0 ? { pegados } : {}),
    })
  }
  return out
}

/** Los textos pegados de una línea del historial; las imágenes no son texto y no entran. */
function pegadosDe(crudo: unknown): NonNullable<Prompt['pegados']> {
  const out: NonNullable<Prompt['pegados']> = {}
  if (!crudo || typeof crudo !== 'object') return out
  for (const [n, valor] of Object.entries(crudo)) {
    const v = valor as { type?: unknown; content?: unknown; contentHash?: unknown } | null
    if (v?.type !== 'text') continue
    if (typeof v.content === 'string') out[n] = { texto: v.content }
    // Acaba siendo el nombre de un fichero: lo que no sea un hash no pasa.
    else if (typeof v.contentHash === 'string' && /^[0-9a-f]+$/iu.test(v.contentHash)) out[n] = { hash: v.contentHash }
  }
  return out
}

/** La marca que el prompt deja en el sitio de un texto pegado largo. */
const PEGADO = /\[(?:Pasted text|\.\.\.Truncated text) #(\d+)(?: \+\d+ lines)?(?:\.\.\.)?\]/gu

/**
 * El mensaje con cada texto pegado en el sitio de su marca (1.31.0).
 *
 * De una sola pasada, para que una marca escrita dentro de lo pegado se quede
 * como está. La que no tiene texto también se queda: dice qué falta y dónde.
 */
export function conPegados(entero: string, textos: Record<string, string>): string {
  return entero.replace(PEGADO, (marca, n: string) => textos[n] ?? marca)
}

/** Cabeceras y adornos que el post-it no pinta: el rótulo ya lo pone el panel. */
const ADORNO = /^(#{1,6}\s|[-=*_]{3,}\s*$|>\s?)/u

/**
 * La viñeta de una lista de Markdown, que se cambia por una sola.
 *
 * Incluye la `•` que el panel ya pinta, porque también entra por el otro lado:
 * quien dicta una nota puede repetir la viñeta que está viendo, y entonces la
 * línea se guardaría con dos.
 */
const VINETA = /^\s*(?:[-*+•]|\d+[.)])\s+/u

/**
 * Lee NOTAS.md como un post-it: las líneas que hay, en su orden y sin adornos.
 *
 * Es un fichero que escribes a mano y que no sale del clon, así que no tiene
 * formato pactado como la mesa: aquí no se busca ninguna estructura, solo
 * se quitan las cabeceras, las rayas y las citas —el rótulo del panel ya dice
 * que son notas—, se unifican las viñetas en una sola y se tiran las líneas en
 * blanco, que en tres filas de panel no se pagan.
 *
 * Un fichero que existe pero no deja ninguna línea cuenta como no tener notas:
 * la sección desaparece en vez de dejar un hueco con el rótulo solo.
 */
export function parseNotas(text: string, mtimeMs: number): Notas {
  const lines: string[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || ADORNO.test(line)) continue
    lines.push(line.replace(VINETA, '• '))
  }
  return { lines, mtimeMs }
}

/**
 * Parte una nota en las filas que ocupa a ese ancho, sin cortar palabras.
 *
 * El post-it enseña la nota **entera**: antes se recortaba a una fila con un
 * `…` al final, y una nota de dos renglones —que es la nota normal— había que
 * ir a leerla al fichero, que es justo lo que el panel viene a ahorrar. Una
 * nota corta sigue siendo una fila y no cambia nada.
 *
 * Las filas siguientes van sangradas bajo el texto y no bajo la viñeta: así se
 * ve de un vistazo dónde empieza cada nota y dónde continúa la de arriba. Una
 * palabra más larga que la fila —un enlace, una ruta— se parte por donde toque,
 * porque la alternativa es dejar la fila en blanco y salirse igual.
 *
 * El ancho se cuenta en caracteres, como el recorte de la mesa: un emoji ocupa
 * dos columnas en el terminal y aquí cuenta uno, así que una nota con emojis se
 * queda algo corta. Eso es preferible a pasarse de ancho y envolver dos veces.
 */
export function envolver(linea: string, width: number): string[] {
  const ancho = Math.max(10, width)
  // La viñeta sale del texto y pasa a ser el margen de la primera fila. Si se
  // deja dentro, el espacio que lleva detrás es el último hueco de la fila
  // para una nota que empieza por una palabra larga —un enlace— y la primera
  // fila sale con la viñeta sola.
  const vineta = linea.startsWith('• ') ? '• ' : ''
  const sangria = vineta ? '  ' : ''
  const filas: string[] = []
  const prefijo = () => (filas.length === 0 ? vineta : sangria)
  // Se mide en columnas del terminal, no en caracteres: un `✅` es un
  // carácter y dos columnas, y la fila que se pasa envuelve y la caja del
  // post-it, que cuenta una fila por fila, pierde la última.
  const cabe = (s: string) => anchoEnTerminal(prefijo() + s) <= ancho
  let fila = ''
  for (const palabra of linea.slice(vineta.length).split(/ +/u).filter(Boolean)) {
    const prueba = fila ? `${fila} ${palabra}` : palabra
    if (cabe(prueba)) {
      fila = prueba
      continue
    }
    if (fila) filas.push(prefijo() + fila)
    // Una palabra más larga que la fila —un enlace, una ruta— se parte por
    // donde toque: la alternativa es una fila en blanco que se sale igual.
    let resto = palabra
    while (!cabe(resto)) {
      let trozo = ''
      for (const c of resto) {
        if (!cabe(trozo + c)) break
        trozo += c
      }
      if (!trozo) trozo = [...resto][0] ?? ''
      filas.push(prefijo() + trozo)
      resto = resto.slice(trozo.length)
    }
    fila = resto
  }
  if (fila || filas.length === 0) filas.push(prefijo() + fila)
  return filas
}

/**
 * Dónde está en el fichero cada nota que el post-it pinta, en el mismo orden.
 *
 * Es el filtro de `parseNotas` visto por el otro lado: las líneas que el panel
 * enseña son estas, así que la nota número `n` del panel es la de `pos[n]`. De
 * ahí sale el poder quitarla por su número y no buscándola por el texto.
 */
function posiciones(lines: string[]): number[] {
  const pos: number[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? '').trim()
    if (!line || ADORNO.test(line)) continue
    pos.push(i)
  }
  return pos
}

/** El mismo texto sin tildes ni mayúsculas, para buscar como se busca a mano. */
function plano(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * Devuelve el fichero con una nota más al final.
 *
 * Añade, no reescribe: NOTAS.md lo escribe una persona y puede tener lo que
 * quiera dentro —párrafos, secciones, lo que sea—, así que lo único que se
 * toca es el final. Un fichero que no existe todavía nace con su cabecera.
 *
 * La viñeta se pone aquí y se quita de lo que llegue: quien dicta la nota
 * mirando el panel repite la `•` que está viendo, y la línea acabaría con dos.
 */
export function anadirNota(text: string, nota: string): string {
  const limpia = nota.trim().replace(/\s+/gu, ' ').replace(VINETA, '')
  if (!limpia) return text
  const base = text.trimEnd()
  return base ? `${base}\n- ${limpia}\n` : `# Notas\n\n- ${limpia}\n`
}

/** Lo que deja un intento de quitar una nota: el fichero y a qué casó. */
export type Quitada = {
  /** El fichero resultante; el mismo de entrada si no se quitó nada. */
  texto: string
  /** La nota que se quitó, solo si casó exactamente una. */
  quitada?: string
  /** Todas las que casaron, para poder decir por qué no se quitó ninguna. */
  candidatas: string[]
}

/**
 * Quita **una** nota, la que case con `patron`, y solo si no hay duda.
 *
 * Con cero o con más de una casando no se toca el fichero: se devuelven las
 * candidatas para que quien llame lo diga. Borrar la nota equivocada es peor
 * que no borrar ninguna, y acertando a medias no hay manera de saber cuál
 * querías. Se busca sin tildes y sin mayúsculas, como se busca a mano.
 */
export function quitarNota(text: string, patron: string): Quitada {
  const aguja = plano(patron.trim())
  const lines = text.split('\n')
  const indices = posiciones(lines).filter(i => aguja && plano(lines[i] ?? '').includes(aguja))
  const candidatas = indices.map(i => (lines[i] ?? '').trim().replace(VINETA, ''))
  const unica = indices.length === 1 ? indices[0] : undefined
  if (unica === undefined) return { texto: text, candidatas }
  return {
    texto: lines.filter((_, j) => j !== unica).join('\n'),
    quitada: candidatas[0],
    candidatas,
  }
}

/**
 * Quita la nota que hace el número `n` del post-it, contando desde arriba.
 *
 * Es lo que pulsa la equis del panel, y por eso no busca ni pregunta: ahí no
 * hay duda que resolver, se está señalando una nota concreta con el dedo. Dos
 * notas iguales —que `quitarNota` se niega a tocar, y con razón— aquí se
 * quitan sin problema, porque se sabe cuál de las dos.
 *
 * `esperada` es lo que el panel tenía pintado en ese sitio. Si el fichero
 * cambió por debajo —a mano, desde otra sesión, desde otra rama— la nota
 * número `n` ya no es la misma y no se quita nada: el panel se relee y enseña
 * lo que hay. Borrar la de al lado por un redibujado tarde es justo lo que no
 * puede pasar.
 */
export function quitarNotaN(text: string, n: number, esperada: string): Quitada {
  const lines = text.split('\n')
  const pos = posiciones(lines)[n]
  if (pos === undefined) return { texto: text, candidatas: [] }
  const actual = (lines[pos] ?? '').trim().replace(VINETA, '')
  if (actual !== esperada.trim().replace(VINETA, '')) return { texto: text, candidatas: [] }
  return {
    texto: lines.filter((_, j) => j !== pos).join('\n'),
    quitada: actual,
    candidatas: [actual],
  }
}

/** Una nota recién quitada con la equis, con lo que hace falta para devolverla. */
export type Borrada = {
  /** La nota, sin viñeta. */
  nota: string
  /** Qué número hacía en el post-it: ahí sale el «Deshacer». */
  n: number
  /** El fichero antes y después de quitarla. */
  antes: string
  despues: string
  /** Cuándo se quitó, en milisegundos. */
  at: number
}

/**
 * El fichero con la nota quitada otra vez en su sitio (1.30.0).
 *
 * Si nadie lo tocó desde entonces vuelve a ser el de antes, letra por letra. Si
 * cambió no se pisa lo nuevo: la nota se añade al final.
 */
export function devolverNota(ahora: string, b: Pick<Borrada, 'nota' | 'antes' | 'despues'>): string {
  return ahora === b.despues ? b.antes : anadirNota(ahora, b.nota)
}

/** Lo que el ▶️ de una nota le envía a Claude: la nota sin viñeta, y lo añadido. */
export function textoDeNota(linea: string, extra = ''): string {
  return `${linea.trim().replace(VINETA, '')} ${extra.trim()}`.trim()
}

/**
 * El rótulo de la sección del pulso, que es lo que acota su bloque.
 *
 * Las cifras se leen **solo ahí dentro** y no en todo el fichero: un `tuyos: 3`
 * suelto en la prosa de cualquier otra sección no es el marcador, y leer por
 * clave sin acotar convertiría cualquier frase en un dato.
 */
const PULSO_H = /^##\s+pulso/iu

/** Cualquier otra sección: donde acaba la del pulso. */
const SECCION = /^##\s/u

/** Una cifra del pulso: `clave: entero`. */
const CIFRA = /^\s*([a-z]+)\s*:\s*(-?\d+)\s*$/iu

/** El tramo, que es la única que no es un número: `tramo: MAR-LUN`. */
const TRAMO = /^\s*tramo\s*:\s*([\w-]{1,12})\s*$/iu

/**
 * Un dorsal por persona, sin nombres: `carrera: 16/75 9/1 4/36` —cerrados y
 * abiertos— o, en los guiones de la 1.7, solo los cerrados: `carrera: 21 18 3`.
 */
const CARRERA = /^\s*carrera\s*:\s*(\d+(?:\/\d+)?(?:[\s,]+\d+(?:\/\d+)?)*)\s*$/iu

/**
 * Los nombres de la carrera (desde la 1.11.0), en el orden de `carrera` y
 * separados por `|`: `nombres: Tú | Miguel Ángel Canto | Allison González`.
 * `Tú` marca tu dorsal. Si la cuenta no cuadra con `carrera`, no se lee.
 */
const NOMBRES = /^\s*nombres\s*:\s*(.+?)\s*$/iu

/**
 * Lee el marcador de la semana de la sección `## Pulso` de la mesa.
 *
 * Devuelve nada si no está la sección o si falta una de las dos cifras que
 * sostienen el marcador: sin `abren` y `cierran` no hay nada que comparar, y
 * media línea —«cierran 88» sola— no contesta la pregunta que motiva, que es
 * si se cierra más de lo que entra. Una mesa cuyo guion todavía no escriba la
 * sección se pinta como siempre, sin hueco; es la regla de todas las columnas
 * que se han ido portando de un repositorio a otro.
 *
 * Las cifras negativas se descartan en lugar de pintarse: un `abren: -3` es un
 * guion roto, y un marcador que enseña un dato imposible se cree.
 */
export function parsePulso(text: string): Pulso | undefined {
  let dentro = false
  const n = new Map<string, number>()
  let tramo: string | undefined
  let carrera: Dorsal[] | undefined
  let nombres: string[] | undefined
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    if (PULSO_H.test(line)) {
      dentro = true
      continue
    }
    if (dentro && SECCION.test(line)) break
    if (!dentro) continue
    // 🔴 La carrera antes que las cifras: `carrera: 16` —un Team de una sola
    // persona— también casa con `CIFRA`, y leída ahí se guardaba como una cifra
    // más y la carrera se perdía. Con dos o más cifras no pasaba, que es por lo
    // que no lo vio ningún test.
    const c = CARRERA.exec(line)
    if (c) {
      carrera = (c[1] ?? '').split(/[\s,]+/u).map(t => {
        const [cerrados = 0, abiertos] = t.split('/').map(Number)
        return abiertos === undefined ? { cerrados } : { cerrados, abiertos }
      })
      continue
    }
    const ns = NOMBRES.exec(line)
    if (ns) {
      nombres = (ns[1] ?? '').split('|').map(s => s.trim())
      continue
    }
    const cifra = CIFRA.exec(line)
    if (cifra) {
      n.set((cifra[1] ?? '').toLowerCase(), Number(cifra[2]))
      continue
    }
    const t = TRAMO.exec(line)
    if (t) tramo = t[1]
  }
  const abren = n.get('abren')
  const cierran = n.get('cierran')
  if (abren === undefined || cierran === undefined || abren < 0 || cierran < 0) return undefined
  /** Las de detrás son opcionales, y una imposible se deja fuera, no se pinta. */
  const si = (k: string, min: number): number | undefined => {
    const v = n.get(k)
    return v === undefined || v < min ? undefined : v
  }
  const subtareas = si('subtareas', 0)
  const tuyos = si('tuyos', 0)
  const puesto = si('puesto', 1)
  const personas = si('personas', 1)
  const pendientes = si('pendientes', 0)
  const meta = si('meta', 1)
  // Los nombres van con su dorsal o no van: si no cuadran, cualquiera de ellos
  // podría ser de otra persona, y un nombre en el sitio de otro es peor que ninguno.
  if (carrera && nombres?.length === carrera.length && nombres.every(Boolean))
    carrera = carrera.map((d, i) => ({ ...d, nombre: nombres[i] ?? '' }))
  return {
    abren,
    cierran,
    ...(subtareas === undefined ? {} : { subtareas }),
    ...(tuyos === undefined ? {} : { tuyos }),
    ...(puesto === undefined ? {} : { puesto }),
    ...(personas === undefined ? {} : { personas }),
    ...(pendientes === undefined ? {} : { pendientes }),
    ...(meta === undefined ? {} : { meta }),
    ...(tramo === undefined ? {} : { tramo }),
    ...(carrera === undefined ? {} : { carrera }),
  }
}

/** Un trozo de una fila de la carrera; `tu` lo que va en negritas. */
export type Tramo = { text: string; tu?: boolean; color?: string }

/** Las tres filas de la carrera, de arriba abajo. */
export type Carrera = { cifras: Tramo[]; flechas: Tramo[]; pista: string }

/** La meta y la salida, en los extremos de la pista. */
const META = '🏁'
const SALIDA = '🚦'

/** Las palabras de un nombre que no dan inicial: «María de la Cruz» es MC. */
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'da', 'das', 'do', 'dos', 'van', 'von'])

/**
 * Los colores de las personas del equipo (desde la 1.23.0): cada una con su tono
 * pleno —lo que tiene en curso, y sus iniciales en la carrera— y el mismo tono
 * lavado —lo que no ha empezado—.
 *
 * Dos tonos y no un `dimColor`: en el terminal `dimColor` no apaga el color
 * del texto, lo cambia por el gris del tema, y un verde apagado salía gris. El
 * lavado es el pleno mezclado a medias con un gris medio, que pierde fuerza
 * tanto sobre fondo claro como sobre oscuro.
 *
 * Fuera de la paleta, a propósito, los colores que el panel ya usa para otra
 * cosa: el cian de los hilos y del hover, el rojo de los errores y el ámbar de
 * los avisos y del post-it.
 */
export const PALETA: readonly { pleno: string; tenue: string }[] = [
  '#2E9E5B', // verde
  '#3B7DD8', // azul
  '#B84DB8', // magenta
  '#7B61FF', // violeta
  '#D9822B', // naranja
  '#D6457A', // rosa
].map(pleno => ({ pleno, tenue: lavar(pleno) }))

/** Lo sin asignar: gris, y en cursiva para no confundirse con lo tuyo sin empezar. */
export const GRIS = { pleno: '#8A8A8A', tenue: '#A8A8A8' }

/** El tono mezclado a medias con un gris medio. */
function lavar(hex: string): string {
  const c = (i: number) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 0x80) / 2)
  return `#${[1, 3, 5].map(i => c(i).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

/** El nombre como se compara: sin acentos, en minúsculas y con un espacio entre palabras. */
function normalNombre(nombre: string): string {
  return nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/gu, ' ')
}

/**
 * El color de una persona, sacado de su nombre y no de su orden: así es el
 * mismo en la mesa —que escribe `→ Nombre`— y en la carrera —que escribe el
 * mismo nombre de Jira—, y no cambia cuando cambia el orden de la carrera. Con
 * más personas que colores, o con mala suerte, dos comparten color: el nombre
 * sigue escrito al final de la línea.
 */
export function colorDe(nombre: string): { pleno: string; tenue: string } {
  let h = 0
  for (const ch of normalNombre(nombre)) h = (Math.imul(h, 31) + (ch.codePointAt(0) ?? 0)) >>> 0
  return PALETA[h % PALETA.length] ?? PALETA[0]!
}

/** ¿Es el dueño de nadie? El generador escribe `→ sin asignar`. */
export function esSinAsignar(owner: string | undefined): boolean {
  return owner !== undefined && normalNombre(owner) === 'sin asignar'
}

/**
 * Cómo se pinta la línea de un ticket (desde la 1.23.0): el color dice de
 * quién es y la intensidad, en qué estado está.
 *
 * - **Tuyo** —sin `→`—, sin color: a plena intensidad lo empezado, apagado lo
 *   que no (`dim`), como siempre.
 * - **Sin asignar**, en gris y cursiva.
 * - **De otra persona**, en su color: pleno lo empezado, lavado lo que no.
 *
 * El bloqueado por un enlace y sin empezar —el que lleva `*creado`— va como lo
 * no empezado (1.43.0): con media cola esperando a otra cosa, a plena intensidad
 * taparía a lo que sí se puede coger.
 *
 * Un padre ajeno de contexto no es trabajo de nadie aquí: va siempre como lo
 * no empezado, en el color de su dueño.
 */
export function tonoDeTicket(t: Pick<Ticket, 'mark' | 'contexto' | 'owner' | 'bloqueos' | 'creado'>): { color?: string; dim?: true; italic?: true } {
  const enEspera = t.bloqueos !== undefined && t.creado !== undefined
  const enCurso = t.mark !== '·' && t.contexto !== true && !enEspera
  if (t.owner === undefined || t.owner.trim() === '') return enCurso ? {} : { dim: true }
  if (esSinAsignar(t.owner)) return { color: enCurso ? GRIS.pleno : GRIS.tenue, italic: true }
  const c = colorDe(t.owner)
  return { color: enCurso ? c.pleno : c.tenue }
}

/**
 * El ticket de la mesa en el que se está trabajando, por el nombre de la rama
 * (1.34.0): `LAN-2754-login` o `feat/lan-2754_login` son LAN-2754.
 *
 * Se buscan las claves **de la mesa** y no cualquier cosa con forma de clave:
 * `utf-8` o `release-2` también la tienen. Enteras por los dos lados, para que
 * LAN-27 no case con LAN-2754. Si la rama nombra varias, vale la primera.
 */
export function claveDeRama(rama: string, claves: readonly string[]): string | undefined {
  const texto = rama.toUpperCase()
  let mejor: { clave: string; en: number } | undefined
  for (const clave of claves) {
    if (!CLAVE.test(clave)) continue
    const en = texto.search(new RegExp(`(?<![A-Z0-9])${clave}(?![0-9])`, 'u'))
    if (en >= 0 && (!mejor || en < mejor.en)) mejor = { clave, en }
  }
  return mejor?.clave
}

/** Lo que el 👁️ añade bajo el título de uno bloqueado por enlaces: todos, que en la fila no caben (1.43.0). */
export function dichoBloqueo(bloqueos: readonly string[] | undefined): string {
  return bloqueos?.length ? `⛔ Lo bloquea${bloqueos.length === 1 ? '' : 'n'} ${bloqueos.join(', ')}` : ''
}

/** Desde cuántos días sin moverse se avisa: una semana, para que no salte un puente. */
export const DIAS_ESTANCADO = 7

/**
 * Los días que lleva parado un ticket en curso (1.37.0), si ya son para avisar.
 *
 * 🔑 Se cuentan hasta el día en que **se generó la mesa** y no hasta hoy: de lo
 * que pasó después el fichero no sabe nada, y con una mesa de hace dos semanas
 * saldría parado todo, también lo que se movió ayer.
 */
export function diasParado(t: Pick<Ticket, 'movido'>, generada: string): number | undefined {
  const dias = diasEntre(t.movido, generada)
  return dias >= DIAS_ESTANCADO ? dias : undefined
}

/**
 * Desde cuántos días en la cola se dice: tres meses. Con uno lo llevaba el 85 %
 * de una mesa de verdad, y una marca que está en todas partes no dice nada.
 */
export const DIAS_ESPERANDO = 90

/**
 * Los días que lleva esperando uno sin empezar (1.38.0), si ya son para decirlo.
 *
 * `vigente` es el día en que dijiste que sigue valiendo (1.41.0): calla otros
 * tantos días, y después vuelve con su cuenta entera, que es lo que espera.
 */
export function diasEsperando(t: Pick<Ticket, 'creado'>, generada: string, vigente?: string): number | undefined {
  if (diasEntre(vigente, generada) < DIAS_ESPERANDO) return undefined
  const dias = diasEntre(t.creado, generada)
  return dias >= DIAS_ESPERANDO ? dias : undefined
}

/** Dónde se apunta que un ticket sigue valiendo: con su Jira, que dos empresas pueden repetir clave. */
export function claveVigente(jira: string | undefined, clave: string): string {
  return `${jira ?? ''}/${clave}`
}

/** Apunta que sigue valiendo desde `hoy`, y quita los apuntes que ya no callan nada. */
export function conVigente(prev: Readonly<Record<string, string>>, apunte: string, hoy: string): Record<string, string> {
  return {
    ...Object.fromEntries(Object.entries(prev).filter(([, dia]) => diasEntre(dia, hoy) < DIAS_ESPERANDO)),
    [apunte]: hoy,
  }
}

export type Viejo = { clave: string; resumen: string; dias: number }

/**
 * Los tuyos que llevan demasiado sin empezar, del más viejo al más nuevo: los
 * del repaso (1.41.0). Los de otros y los de nadie no, que cerrarlos no te toca.
 */
export function viejos(m: Pick<Mesa, 'hilos' | 'generated' | 'jira'>, vigentes: Readonly<Record<string, string>>): Viejo[] {
  return m.hilos
    .flatMap(h => h.tickets)
    .flatMap(t => {
      if (t.contexto || t.owner !== undefined) return []
      const dias = diasEsperando(t, m.generated, vigentes[claveVigente(m.jira, t.key)])
      return dias === undefined ? [] : [{ clave: t.key, resumen: t.summary, dias }]
    })
    .sort((a, b) => b.dias - a.dias)
}

/** Días naturales entre dos fechas; `NaN` si falta una, que no pasa ningún umbral. */
function diasEntre(desde: string | undefined, hasta: string): number {
  const dia = (s: string | undefined) => Date.parse(`${/^\d{4}-\d{2}-\d{2}/u.exec(s ?? '')?.[0] ?? ''}T00:00:00Z`)
  return Math.round((dia(hasta) - dia(desde)) / 86_400_000)
}

/** ¿Es tu dorsal? El guion lo marca con `Tú` en `nombres`. */
export function esTuNombre(nombre: string | undefined): boolean {
  return nombre !== undefined && /^t[uú]$/iu.test(nombre.trim())
}

/**
 * Las iniciales con las que cada nombre corre en la pista (desde la 1.11.0):
 * la de sus **dos primeras palabras**, sin acentos —«Miguel Ángel Canto Poot»
 * es `MA`—, y con un nombre de una palabra, sus dos primeras letras.
 *
 * Solo si dos coinciden se alargan, y solo esas: con la inicial de la palabra
 * siguiente —`AML`, `AMG`— y, si ni así, con un número —`AM`, `AM2`—. Un
 * nombre sin letras se queda en `''` y corre solo con su cifra.
 */
export function inicialesDe(nombres: readonly string[]): string[] {
  const palabras = nombres.map(n =>
    n
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .split(/\s+/u)
      .map(w => w.replace(/[^\p{L}\p{N}]/gu, ''))
      .filter(w => w.length > 0 && !PARTICULAS.has(w.toLowerCase())),
  )
  const con = (p: readonly string[], k: number): string =>
    (p.length === 1 ? (p[0] ?? '').slice(0, k) : p.slice(0, k).map(w => w[0] ?? '').join('')).toUpperCase()
  const out = palabras.map(p => con(p, 2))
  const repetidas = () => {
    const n = new Map<string, number>()
    for (const s of out) if (s) n.set(s, (n.get(s) ?? 0) + 1)
    return out.map(s => s !== '' && (n.get(s) ?? 0) > 1)
  }
  const largo = Math.max(2, ...palabras.map(p => p.length))
  for (let k = 3; k <= largo; k++) {
    const rep = repetidas()
    if (!rep.some(Boolean)) break
    palabras.forEach((p, i) => {
      if (rep[i]) out[i] = con(p, k)
    })
  }
  const vistas = new Map<string, number>()
  return out.map(s => {
    if (!s) return s
    const n = (vistas.get(s) ?? 0) + 1
    vistas.set(s, n)
    return n === 1 ? s : `${s}${n}`
  })
}

/** Lo menos que tiene que medir la pista para que la carrera diga algo. */
const PISTA_MIN = 20

/**
 * La carrera de la semana: una sola pista, con la meta a la izquierda y la
 * salida a la derecha, y en ella un animal por cifra con su flecha y su número
 * encima. Devuelve nada cuando no hay con qué pintarla.
 *
 * 🔑 **La pista va al revés —meta a la izquierda— por los emojis**: 🐆, 🐇
 * y 🐢 miran a la izquierda en la fuente de emojis de macOS, y un terminal no
 * puede voltear un glifo. Así corren hacia donde miran.
 *
 * Cómo se reparte:
 * - Cada animal a la distancia de la meta que le toca **según lo que cerró
 *   contra el trabajo del Team** (`meta`): la misma meta para todos, así que
 *   va delante quien más cerró. Sin `meta`, contra su propia mesa —cerrados más
 *   abiertos—, y si tampoco hay abiertos, en proporción al líder.
 * - Encima va la cifra de **cerrados**; el avance lo dice la posición. El
 *   guepardo es de quien va más avanzado y la liebre del segundo, y de todos
 *   los que empaten ahí; del tercero para atrás, tortugas.
 * - **Tú vas donde te toca, siempre.** Quien te pisa se aparta: los que van
 *   detrás de ti —y los que empatan contigo, como el empate con la banca—
 *   **retroceden** hacia la salida, y los que van delante se apartan **hacia la
 *   meta**, porque retrocederlos los pondría detrás de ti con más cierres.
 * - Los demás que empatan entre sí son **un solo animal**, con `7×2`.
 * - Pegada a la salida, tu etiqueta crece hacia la meta y se lee `(Tú) 0`,
 *   para que la flecha siga cayendo debajo de la cifra.
 * - Si al apartarse alguien no cabe, pierde su cifra y su flecha antes que
 *   pisar la tuya; su animal se queda en su sitio si está libre.
 *
 * - **Con nombres** (desde la 1.11.0, `conNombres`, que es «Carrera con
 *   nombres» en `/config`): si los dorsales los traen, cada cifra va con las
 *   iniciales de quien corre —`MA 6`— y un empate con las de todos —`AA·WS 0`—.
 *   Apagado, o sin nombres en la mesa, la pista es la de siempre.
 *
 * No pasa de `width - 1` columnas, contando los emojis a dos.
 */
export function carreraDe(
  dorsales: readonly Dorsal[],
  yo: Dorsal,
  width: number,
  meta?: number,
  conNombres = false,
): Carrera | undefined {
  const W = width - 1
  const T = W - anchoEnTerminal(META) - anchoEnTerminal(SALIDA)
  if (T < PISTA_MIN || dorsales.length === 0 || yo.cerrados < 0) return undefined
  // Sin un solo cierre no hay carrera: todos en la salida no dicen nada.
  const mx = Math.max(...dorsales.map(d => d.cerrados), yo.cerrados)
  if (mx <= 0) return undefined
  /**
   * 🔑 **La meta es vaciar tu mesa** cuando el guion escribe los abiertos de
   * cada uno: el avance es lo cerrado contra todo lo que tenías —cerrado más
   * abierto—, así que solo llega quien deja su mesa vacía. Con la meta en el
   * líder, quien corría solo llegaba siempre, aunque le quedaran 75 abiertos.
   * Sin los abiertos —guiones de la 1.7— la meta sigue siendo el líder.
   *
   * 🔑 **Desde la 1.9.0 la meta es del Team** cuando el guion escribe `meta`:
   * todo lo que el Team tenía que hacer en el tramo —lo pendiente, sin asignar
   * incluido, más lo cerrado—. Contra la mesa de cada uno no era parejo: quien
   * tenía 1 abierto y cerró 1 iba al 50 % y iba en cabeza, por delante
   * de quien cerró 15 con 33 abiertos. Con una sola meta, delante va quien más
   * cerró, y nadie la pasa: un guion que se queda corto se recorta al 100 %.
   */
  const deTeam = meta !== undefined && meta > 0
  const conAbiertos = yo.abiertos !== undefined && dorsales.every(d => d.abiertos !== undefined)
  const deMesa = !deTeam && conAbiertos
  const avance = (d: Dorsal): number => {
    if (deTeam) return Math.min(1, d.cerrados / meta)
    if (!deMesa) return d.cerrados / mx
    const total = d.cerrados + (d.abiertos ?? 0)
    return total === 0 ? 0 : d.cerrados / total
  }
  const ultimo = T - 2
  const ideal = (p: number) => Math.round((1 - p) * ultimo)
  // Tu dorsal se busca con sus abiertos siempre que los haya, también con la
  // meta del Team: es lo que te distingue de otra persona con tus cierres.
  const mismo = (a: Dorsal, b: Dorsal) => a.cerrados === b.cerrados && (!conAbiertos || a.abiertos === b.abiertos)

  /** `corto`: la etiqueta sin iniciales, para cuando con ellas no cabe. */
  type Corredor = { c: number; p: number; tu: boolean; x: number; lab: string; corto: string; cifra: boolean; colores: string[] }
  const resto = new Map<string, { d: Dorsal; n: number; quienes: string[]; colores: string[] }>()
  // Con `Tú` en los nombres tu dorsal se sabe seguro; sin él, se busca por cifras.
  const marcado = dorsales.findIndex(d => esTuNombre(d.nombre))
  const nombrados = conNombres && dorsales.every(d => d.nombre !== undefined)
  const ajenos = dorsales.filter((_, i) => i !== marcado).map(d => d.nombre ?? '')
  const iniciales = new Map<Dorsal, string>()
  if (nombrados) {
    const inis = inicialesDe(ajenos)
    dorsales.filter((_, i) => i !== marcado).forEach((d, i) => iniciales.set(d, inis[i] ?? ''))
  }
  let quitado = false
  for (const [i, d] of dorsales.entries()) {
    // Uno de los dorsales iguales al tuyo eres tú; si el guion no te puso, se
    // te añade igual: tu dorsal ya lo dicen `tuyos` y `pendientes`.
    if (marcado >= 0 ? i === marcado : !quitado && mismo(d, yo)) {
      quitado = true
      continue
    }
    // Se agrupa por lo que se PINTA —la cifra y el sitio—, no por el dorsal
    // entero: `0/1` y `0/50` están los dos al 0 %, con la misma cifra encima, y
    // como dos corredores el segundo no cabía en la salida y desaparecía de la
    // pista. Juntos son un solo animal con `0×2`, como cualquier otro empate.
    const k = deMesa ? `${d.cerrados}@${avance(d)}` : String(d.cerrados)
    const prev = resto.get(k)
    const quien = iniciales.get(d)
    // El color va con las iniciales, del mismo nombre que la mesa escribe en
    // `→ Nombre`: así se sabe de un vistazo quién es quién en los dos sitios.
    resto.set(k, {
      d,
      n: (prev?.n ?? 0) + 1,
      quienes: [...(prev?.quienes ?? []), ...(quien ? [quien] : [])],
      colores: [...(prev?.colores ?? []), ...(quien ? [colorDe(d.nombre ?? '').pleno] : [])],
    })
  }
  const pYo = avance(yo)
  const tuLab = `${yo.cerrados} (Tú)`
  const tu: Corredor = { c: yo.cerrados, p: pYo, tu: true, x: ideal(pYo), lab: tuLab, corto: tuLab, cifra: true, colores: [] }
  const otros: Corredor[] = [...resto.values()].map(({ d, n, quienes, colores }) => ({
    corto: n > 1 ? `${d.cerrados}×${n}` : String(d.cerrados),
    c: d.cerrados,
    p: avance(d),
    tu: false,
    x: ideal(avance(d)),
    // Con nombres, quién corre en vez de cuántos: `MA 6`, `AA·WS 0`. Si a
    // alguno del empate le faltan las iniciales, vuelve el `×n`.
    lab:
      nombrados && quienes.length === n
        ? `${quienes.join('·')} ${d.cerrados}`
        : n > 1
          ? `${d.cerrados}×${n}`
          : String(d.cerrados),
    cifra: true,
    colores: nombrados && quienes.length === n ? colores : [],
  }))
  const pMax = Math.max(pYo, ...otros.map(o => o.p))
  // El segundo es el siguiente avance, no la siguiente persona: con dos
  // empatados en cabeza, los dos son guepardo y la liebre es de quien los sigue.
  // Con 0 no hay segundo: una liebre parada en la salida diría que corre.
  const pSegundo = Math.max(0, ...[pYo, ...otros.map(o => o.p)].filter(p => p < pMax))

  /** Dónde empieza la etiqueta, en columnas desde el borde izquierdo. */
  const inicio = (r: Corredor): number => {
    const x = 2 + r.x
    if (x + r.lab.length <= W) return x
    // Pegada a la salida: crece hacia la meta y la cifra queda sobre la flecha.
    if (r.tu) r.lab = `(Tú) ${r.c}`
    return Math.min(x, W - r.lab.length)
  }
  /** Lo que ocupa en la fila de cifras y en la pista: `[desde, hasta)`. */
  const tramo = (r: Corredor): [number, number] => {
    const i = inicio(r)
    const desde = Math.min(i, 2 + r.x)
    return [desde, Math.max(i + r.lab.length, 2 + r.x + 2)]
  }

  // 🔴 Al apartarse nadie puede quitarle el sitio en la pista a los que vienen
  // después: cada uno deja hueco —dos columnas por animal— para los que le
  // quedan detrás, y quien pierde la cifra se queda pegado al anterior, no en
  // su sitio ideal, que ya puede estar ocupado. Con la meta del Team casi todos
  // van cerca de la salida, y sin esto el que retrocedía para enseñar su cifra
  // se sentaba encima de los que iban detrás, que desaparecían de la pista.

  // Detrás de ti, y los que empatan contigo: hacia la salida.
  const detras = otros.filter(o => o.p <= pYo).sort((a, b) => b.p - a.p)
  let fin = tramo(tu)[1]
  let suelo = tu.x + 2
  detras.forEach((r, i) => {
    const tope = ultimo - 2 * (detras.length - 1 - i)
    const base = Math.max(r.x, suelo)
    const cabe = () => {
      r.x = Math.max(base, fin + 1 - 2)
      return r.x <= tope && tramo(r)[0] > fin
    }
    // Con iniciales que no caben, la cifra sola antes que nada: `0×2`.
    if (cabe() || (r.lab !== r.corto && ((r.lab = r.corto), cabe()))) fin = tramo(r)[1]
    else {
      r.cifra = false
      r.x = Math.min(base, tope)
    }
    suelo = r.x + 2
  })
  // Delante de ti: hacia la meta.
  const delante = otros.filter(o => o.p > pYo).sort((a, b) => a.p - b.p)
  let ini = tramo(tu)[0]
  let techo = tu.x - 2
  delante.forEach((r, i) => {
    const piso = 2 * (delante.length - 1 - i)
    const base = Math.min(r.x, techo)
    const cabe = () => {
      r.x = Math.min(base, ini - 1 - Math.max(r.lab.length, 2) - 2)
      return r.x >= piso && tramo(r)[1] < ini
    }
    if (cabe() || (r.lab !== r.corto && ((r.lab = r.corto), cabe()))) ini = tramo(r)[0]
    else {
      r.cifra = false
      r.x = Math.max(base, piso)
    }
    techo = r.x - 2
  })

  // A trazos (1.36.0), como la línea de una carretera: una raya entera se
  // confundía con los divisores del panel. Media columna de raya y media de
  // hueco: el `╌` se ve casi continuo, y una columna entera de hueco, muy suelta.
  const pista: string[] = Array.from({ length: T }, () => '╴')
  const tomadas = new Set<number>()
  const fila: (Tramo | undefined)[] = Array.from({ length: W }, () => undefined)
  const flechas: (Tramo | undefined)[] = Array.from({ length: W }, () => undefined)
  // Tú primero, para que nada pise lo tuyo.
  for (const r of [tu, ...otros]) {
    const x = Math.max(0, Math.min(r.x, ultimo))
    if (tomadas.has(x) || tomadas.has(x + 1)) continue
    tomadas.add(x)
    tomadas.add(x + 1)
    // Quien corre solo no va «en cabeza» de nadie: el guepardo solo es suyo
    // si vació la mesa. Si no, uno a un 18 % del camino diría que va bien.
    const guepardo = r.p === pMax && (otros.length > 0 || r.p >= 1)
    const liebre = r.p > 0 && r.p === pSegundo
    pista[x] = guepardo ? '🐆' : liebre ? '🐇' : '🐢'
    pista[x + 1] = ''
    if (!r.cifra) continue
    const i = inicio(r)
    // Con iniciales, cada una en el color de su persona; el `·` del empate y
    // la cifra, apagados como siempre. Con la etiqueta corta no hay de quién.
    const tinta: (string | undefined)[] = []
    if (r.colores.length > 0 && r.lab !== r.corto) {
      r.lab.split(' ')[0]?.split('·').forEach((ini, j) => {
        if (j > 0) tinta.push(undefined)
        for (const _ of ini) tinta.push(r.colores[j])
      })
    }
    for (let k = 0; k < r.lab.length; k++) {
      const ch = r.lab[k]
      const color = tinta[k]
      if (ch !== undefined && i + k < W) fila[i + k] = color ? { text: ch, color } : { text: ch, tu: r.tu }
    }
    // La flecha de uno solo va en su color; la de un empate, apagada.
    const una = r.colores.length === 1 ? r.colores[0] : undefined
    flechas[2 + x] = una ? { text: '▼', color: una } : { text: '▼', tu: r.tu }
  }
  return { cifras: juntar(fila), flechas: juntar(flechas), pista: `${META}${pista.join('')}${SALIDA}` }
}

/** Junta las celdas en trozos del mismo peso, sin espacios colgando al final. */
function juntar(celdas: readonly (Tramo | undefined)[]): Tramo[] {
  const out: Tramo[] = []
  for (const c of celdas) {
    const t = c ?? { text: ' ' }
    const prev = out[out.length - 1]
    if (prev && !!prev.tu === !!t.tu && prev.color === t.color) prev.text += t.text
    else out.push(t.tu ? { text: t.text, tu: true } : t.color ? { text: t.text, color: t.color } : { text: t.text })
  }
  const last = out[out.length - 1]
  if (last) last.text = last.text.trimEnd()
  return out.filter(t => t.text.length > 0)
}

/** Un trozo de la línea del marcador, con el papel que hace en ella. */
export type Trozo = {
  text: string
  /**
   * Qué es, para que el panel le ponga su color sin saber de qué habla: el
   * rótulo y los separadores van sin color, el `+` de lo que entra en ámbar, el
   * `-` de lo que se termina en verde, y la flecha del neto en el color de su
   * sentido. `tu` va sin color porque es lo único de la línea que habla de ti.
   *
   * El color no es decoración aquí: es lo que distingue una cifra de otra, que
   * es por lo que la fila entera va en negritas y el peso no significa nada.
   */
  tono: 'rotulo' | 'sep' | 'abren' | 'cierran' | 'gana' | 'pierde' | 'tu'
}

/**
 * Las columnas que ocupa el texto en el terminal, no sus caracteres.
 *
 * Los glifos del marcador —`+`, `✓`, `▲`, `▼`, `▏`— son todos de **una**
 * columna en la tabla de anchos, así que hoy esta cuenta no corrige nada. Sigue
 * aquí porque el día que alguien meta un emoji en la línea la corregirá: un
 * `✅` es un carácter para JavaScript y **dos celdas** en el terminal, y una
 * fila que se pasa de ancho envuelve y descuadra la ventana de la mesa entera
 * —el reparto cuenta una fila por ticket—, que es el fallo que ya costó la
 * columna del tipo.
 *
 * 🔴 **Y por eso el marcador no lleva `✔️`**, que es la palomita que se pediría
 * primero: son dos caracteres —`✔` más un selector de variación invisible— y el
 * selector **no** cambia la tabla, solo le pide al que pinta que lo dibuje como
 * emoji de color. Resultado: esta cuenta dice 1, el motor que monta la fila
 * dice 1 y el terminal pinta 2. Una columna de desacuerdo que no se puede
 * arreglar desde aquí, porque quien rellena y recorta la fila es el motor. El
 * `✅` (U+2705) no tiene ese problema —la tabla lo marca ancho y los tres
 * cuentan 2—, y el `✓` tampoco —los tres cuentan 1—.
 */
function columnas(s: string): number {
  return s.length + (s.match(/[✅⚠]/gu)?.length ?? 0)
}

/**
 * Parte el marcador en los trozos que caben en `width`, en orden de izquierda
 * a derecha y **por grupos enteros**.
 *
 * Por grupos y no trozo a trozo porque cada uno va detrás de su separador: con
 * el corte a mitad de grupo la línea acabaría en un `▏` colgando, apuntando a
 * un dato que no está. Lo que no cabe se cae por la derecha, que es el orden en
 * que importa: las dos cifras que se comparan, el neto que resume y lo tuyo.
 *
 * Si no cabe ni la primera cifra no se devuelve nada y el panel no pinta la
 * fila: en un panel de ese ancho un marcador cortado ocupa una fila de la mesa
 * para no decir nada.
 */
export function trozosDePulso(p: Pulso, width: number): Trozo[] {
  const neto = p.cierran - p.abren
  const sitio = p.puesto !== undefined && p.personas !== undefined ? ` · ${p.puesto}.º/${p.personas}` : ''
  const grupos: Trozo[][] = [
    [{ text: `SEMANA ${p.tramo ? `${p.tramo} ` : ''} `, tono: 'rotulo' }],
    // `+` lo que entra y `-` lo que se termina, en lugar de las palabras: dos
    // glifos de una columna que se leen sin leerlos, y son **el mismo par**, así
    // que el ojo los empareja sin que nada se lo explique.
    //
    // El guion es el de teclado y no el menos tipográfico `−`: es el par exacto
    // del `+` que lleva al lado y está en todas las monoespaciadas, mientras que
    // el `−` se pinta como un cuadrito en las que no lo traen.
    //
    // 🔴 **Las subtareas no se pintan**, aunque la mesa las cuente: siguen fuera
    // de `abren` y de `cierran` —contarlas premia a quien desglosa— y quedan en
    // el fichero, en `subtareas`, para quien lo abra. En la fila eran un tercer
    // número que había que explicar cada vez, y la fila existe para no tener que
    // explicar nada.
    [{ text: `+ ${p.abren}`, tono: 'abren' }],
    [
      { text: ' ▏', tono: 'sep' },
      { text: `- ${p.cierran}`, tono: 'cierran' },
    ],
    [
      { text: ' ▏', tono: 'sep' },
      // La flecha dice el sentido y el color lo confirma: ▲ verde cuando se
      // cierra más de lo que entra, ▼ rojo cuando no. Y es flecha, y no el signo
      // del neto, porque los dos signos ya están ocupados a su izquierda
      // diciendo otra cosa: un `−4` detrás de un `+ 16 ▏- 12` es el tercer
      // signo de la fila.
      { text: `${neto >= 0 ? '▲' : '▼'}${Math.abs(neto)}`, tono: neto >= 0 ? 'gana' : 'pierde' },
    ],
  ]
  if (p.tuyos !== undefined) {
    grupos.push([
      { text: ' ▏', tono: 'sep' },
      { text: `tú ${p.tuyos}${sitio}`, tono: 'tu' },
    ])
  }
  const trozos: Trozo[] = []
  let ancho = 0
  for (const grupo of grupos) {
    const suma = grupo.reduce((n, t) => n + columnas(t.text), 0)
    if (ancho + suma > width) break
    trozos.push(...grupo)
    ancho += suma
  }
  // Con el rótulo solo no hay marcador: o entra una cifra o no se pinta la fila.
  return trozos.some(t => t.tono === 'abren') ? trozos : []
}

/**
 * Las columnas que ocupa `s` en el terminal, contando por punto de código.
 *
 * Un emoji de presentación —`🐞`, `✅`, `📖`, `❔`, `🚧`— ocupa dos; los
 * selectores de variación y las marcas que se combinan no ocupan nada; el
 * resto, una. No es la tabla entera del terminal, pero es la que pisan los
 * glifos que escribe la mesa, y se queda corta antes que larga: `▶` sin
 * selector se cuenta como uno, que es como lo pinta el terminal.
 *
 * Por punto de código y no con `length`: un `🐞` son dos unidades de UTF-16 y
 * un `✅` una, y los dos ocupan dos columnas.
 */
export function anchoEnTerminal(s: string): number {
  let n = 0
  for (const c of s) {
    if (/[\u{FE00}-\u{FE0F}\u{200D}\p{M}]/u.test(c)) continue
    n += /\p{Emoji_Presentation}/u.test(c) ? 2 : 1
  }
  return n
}

/**
 * Recorta `s` para que no pase de `n` columnas, con `…` al final si recorta.
 *
 * El `cut` del panel cuenta caracteres, y con un emoji delante una línea
 * «recortada al ancho» se pasa una columna, envuelve y se come la fila de
 * debajo. Este cuenta columnas.
 */
export function recortar(s: string, n: number): string {
  if (anchoEnTerminal(s) <= n) return s
  if (n <= 0) return ''
  let out = ''
  let ancho = 0
  for (const c of s) {
    const w = anchoEnTerminal(c)
    if (ancho + w > n - 1) break
    out += c
    ancho += w
  }
  return out + '…'
}

/**
 * El nombre de la sesión `id` (1.29.0), de las líneas que deja `grep` de
 * `~/.claude/sessions/*.json`: el que le pusiste o, si no, el que le puso
 * Claude. Vacío si no lo hay.
 *
 * Si la sesión sale en dos ficheros —uno es de un proceso que murió sin
 * borrarlo— manda el que se tocó el último.
 */
export function nombreDeSesion(texto: string, id: string): string {
  let nombre = ''
  let cuando = -1
  for (const linea of texto.split('\n')) {
    try {
      const s = JSON.parse(linea) as { sessionId?: unknown; name?: unknown; updatedAt?: unknown } | null
      const at = typeof s?.updatedAt === 'number' ? s.updatedAt : 0
      if (s?.sessionId !== id || at <= cuando) continue
      cuando = at
      nombre = typeof s.name === 'string' ? s.name.replace(/[\s\p{Cc}]+/gu, ' ').trim() : ''
    } catch {
      // Una línea a medio escribir no dice nada: se salta.
    }
  }
  return nombre
}

const ESTADOS_PR = { OPEN: 'abierto', MERGED: 'fusionado', CLOSED: 'cerrado' } as const

/**
 * El PR de la rama (1.32.0), de lo que escribe
 * `gh pr view --json number,state,isDraft,url`; `undefined` si no se entiende.
 */
export function leerPr(texto: string): PrDeRama | undefined {
  try {
    const o = JSON.parse(texto) as { number?: unknown; state?: unknown; isDraft?: unknown; url?: unknown } | null
    const estado = ESTADOS_PR[o?.state as keyof typeof ESTADOS_PR]
    if (!estado || !Number.isInteger(o?.number)) return undefined
    // La dirección acaba en la orden que abre el navegador: solo una web.
    if (typeof o?.url !== 'string' || !/^https?:\/\/\S+$/u.test(o.url)) return undefined
    return { numero: o.number as number, url: o.url, estado: estado === 'abierto' && o.isDraft === true ? 'borrador' : estado }
  } catch {
    return undefined
  }
}

/**
 * La cuenta de checks, de `gh pr checks --json bucket`. Se le pide a `gh` ya
 * clasificada: es quien sabe cuál es la última vuelta de un check repetido. Uno
 * saltado cuenta como que pasa, y uno cancelado como que falla, igual que allí.
 */
export function leerChecks(texto: string): PrDeRama['checks'] {
  try {
    const lista = JSON.parse(texto) as { bucket?: unknown }[]
    if (!Array.isArray(lista)) return undefined
    const son = (...cubos: string[]) => lista.filter(c => cubos.includes(String(c?.bucket))).length
    const pasan = son('pass', 'skipping')
    const fallan = son('fail', 'cancel')
    return { pasan, fallan, corren: lista.length - pasan - fallan }
  } catch {
    return undefined
  }
}

/**
 * Lo que se le pide a `gh pr list --json …` para las filas (1.35.0), ya reducido
 * por el propio `gh`: entero, cada check trae sus direcciones y sus fechas, y con
 * muchos PR la salida no cabría en lo que el motor deja leer.
 */
export const CAMPOS_PRS = 'number,url,headRefName,title,isDraft,reviewDecision,statusCheckRollup'
export const JQ_PRS =
  '[.[]|{number,url,headRefName,title,isDraft,reviewDecision,checks:[.statusCheckRollup[]?|' +
  '{nombre:((.workflowName//"")+"/"+(.name//.context//"")),desde:(.startedAt//""),fin:(.conclusion//.state//"")}]}]'

/**
 * Los PR abiertos, de esa salida; `undefined` si no se entiende, que no es lo
 * mismo que no tener ninguno.
 *
 * De un check repetido cuenta la última vuelta: `gh pr list` las trae todas, y
 * una que falló y se relanzó bien dejaría el PR en rojo para siempre.
 */
export function leerPrs(texto: string): PrAbierto[] | undefined {
  let lista: unknown
  try {
    lista = JSON.parse(texto)
  } catch {
    return undefined
  }
  if (!Array.isArray(lista)) return undefined
  const prs: PrAbierto[] = []
  for (const o of lista as (Record<string, unknown> | null)[]) {
    if (!o || !Number.isInteger(o.number) || typeof o.headRefName !== 'string') continue
    // La dirección acaba en la orden que abre el navegador: solo una web.
    if (typeof o.url !== 'string' || !/^https?:\/\/\S+$/u.test(o.url)) continue
    const ultimos = new Map<string, { desde: string; fin: string }>()
    for (const c of (Array.isArray(o.checks) ? o.checks : []) as (Record<string, unknown> | null)[]) {
      if (!c) continue
      const fin = String(c.fin ?? '')
      // En cola no tiene fecha, o trae la del año 1, y es la vuelta más nueva.
      const fecha = String(c.desde ?? '')
      const desde = fin === '' && (fecha === '' || fecha.startsWith('0001')) ? '9999' : fecha
      const nombre = String(c.nombre ?? '')
      const prev = ultimos.get(nombre)
      if (!prev || desde >= prev.desde) ultimos.set(nombre, { desde, fin })
    }
    const fines = [...ultimos.values()].map(c => c.fin)
    const falla = fines.some(f => /^(?:FAILURE|ERROR|CANCELLED|TIMED_OUT|ACTION_REQUIRED|STARTUP_FAILURE)$/u.test(f))
    const pasan = fines.every(f => /^(?:SUCCESS|SKIPPED|NEUTRAL)$/u.test(f))
    prs.push({
      numero: o.number as number,
      url: o.url,
      rama: o.headRefName,
      titulo: typeof o.title === 'string' ? o.title : '',
      estado: falla
        ? 'falla'
        : o.reviewDecision === 'CHANGES_REQUESTED'
          ? 'cambios'
          : o.isDraft === true
            ? 'borrador'
            : fines.length === 0
              ? 'nada'
              : pasan
                ? 'pasa'
                : 'corre',
    })
  }
  return prs
}

/** De lo que más urge a lo que menos: con varios PR, manda el primero. */
const URGENCIA: readonly PrAbierto['estado'][] = ['falla', 'cambios', 'corre', 'pasa', 'nada', 'borrador']

/**
 * El PR de cada ticket de la mesa (1.35.0): la clave sale de su rama o, si ahí
 * no está, de su título. Con varios se queda el que más urge.
 */
export function prPorTicket(prs: readonly PrAbierto[], claves: readonly string[]): Map<string, PrAbierto> {
  const de = new Map<string, PrAbierto>()
  for (const pr of prs) {
    const clave = claveDeRama(pr.rama, claves) ?? claveDeRama(pr.titulo, claves)
    if (!clave) continue
    const prev = de.get(clave)
    if (!prev || URGENCIA.indexOf(pr.estado) < URGENCIA.indexOf(prev.estado)) de.set(clave, pr)
  }
  return de
}

/** Cómo se lee cada estado en la fila: tres columnas siempre, y su color. */
export const MARCA_PR: Readonly<Record<PrAbierto['estado'], { text: string; tono: TonoDePr; dice: string }>> = {
  falla: { text: 'PR✗', tono: 'mal', dice: 'con checks que fallan' },
  cambios: { text: 'PR!', tono: 'espera', dice: 'con cambios pedidos' },
  corre: { text: 'PR●', tono: 'espera', dice: 'con checks en curso' },
  pasa: { text: 'PR✓', tono: 'bien', dice: 'con los checks en verde' },
  nada: { text: 'PR ', tono: 'nada', dice: 'sin checks' },
  borrador: { text: 'PR·', tono: 'apagado', dice: 'en borrador' },
}

export type TonoDePr = 'nada' | 'bien' | 'mal' | 'espera' | 'fusionado' | 'apagado'

/** La línea del PR en trozos de un color cada uno, que juntos caben en `width`. */
export function trozosDePr(pr: PrDeRama, width: number): { text: string; tono: TonoDePr }[] {
  const tonos = { abierto: 'bien', borrador: 'apagado', fusionado: 'fusionado', cerrado: 'mal' } as const
  const trozos: { text: string; tono: TonoDePr }[] = [
    { text: ` PR #${pr.numero} · `, tono: 'nada' },
    { text: pr.estado, tono: tonos[pr.estado] },
  ]
  if (pr.checks) {
    const { pasan, fallan, corren } = pr.checks
    const total = pasan + fallan + corren
    const checks = total === 1 ? 'check' : 'checks'
    trozos.push({ text: ' · ', tono: 'nada' })
    if (total === 0) trozos.push({ text: 'sin checks', tono: 'apagado' })
    else if (fallan === 0 && corren === 0) trozos.push({ text: `✓ ${total} ${checks}`, tono: 'bien' })
    if (fallan > 0) trozos.push({ text: `✗ ${fallan} de ${total} ${checks}`, tono: 'mal' })
    if (fallan > 0 && corren > 0) trozos.push({ text: ' · ', tono: 'nada' })
    if (corren > 0) trozos.push({ text: fallan > 0 ? `${corren} en curso` : `● ${corren} de ${total} ${checks} en curso`, tono: 'espera' })
  }
  const caben: typeof trozos = []
  let libre = width
  for (const t of trozos) {
    if (libre <= 0) break
    const text = recortar(t.text, libre)
    if (text) caben.push({ ...t, text })
    // Recortado uno, lo de detrás ya no va: saldría pegado a los puntos.
    if (text !== t.text) break
    libre -= anchoEnTerminal(text)
  }
  return caben
}

/** Con menos columnas que estas, un nombre recortado ya no se reconoce. */
const NOMBRE_MIN = 6

/**
 * La barra del título, de `width` columnas justas: `izq`, el nombre de la
 * sesión entre paréntesis y `cola`, rellena hasta el final.
 *
 * Cuando no cabe todo cede el nombre: se recorta por dentro de su paréntesis, y
 * si no le quedan ni `NOMBRE_MIN` columnas se quita. El repositorio es lo que
 * dice qué mesa es, y la cola, que se está regenerando.
 */
export function barraDeTitulo(izq: string, nombre: string, cola: string, width: number): string {
  // Tres columnas son del espacio y los dos paréntesis.
  const libre = width - anchoEnTerminal(izq + cola) - 3
  const cabe = nombre !== '' && libre >= Math.min(NOMBRE_MIN, anchoEnTerminal(nombre))
  const texto = recortar(`${izq}${cabe ? ` (${recortar(nombre, libre)})` : ''}${cola}`, width)
  return texto + ' '.repeat(Math.max(0, width - anchoEnTerminal(texto)))
}

/** Lo menos que tiene que quedarle al resumen para decir al lado qué lo bloquea. */
const RESUMEN_CON_BLOQUEO = 24

/**
 * La línea de un ticket, que **nunca pasa de `width` columnas**.
 *
 * El panel reparte la ventana de la mesa contando una fila por ticket: una
 * línea que se pasa del ancho envuelve, ocupa dos, y lo que sobra lo pierde la
 * caja de arriba por algún sitio —en la 1.6.0, la fila del marcador cuando
 * había post-it—. Hasta la 1.6.0 el resumen se recortaba al ancho menos un
 * prefijo fijo y **después** se le pegaba ` → dueño` sin descontarlo, así que
 * todo ticket con dueño se pasaba.
 *
 * El dueño tiene tope —un cuarto del ancho, y nunca menos de 8— para que un
 * nombre largo no deje el resumen en nada: el resumen es lo que dice de qué
 * va el ticket, y el dueño se reconoce por el principio. Y por si el panel es
 * tan estrecho que ni así cabe, la línea entera se recorta al final.
 *
 * Deja una columna libre: es el margen para el glifo que un terminal pinte
 * más ancho de lo que dice la tabla, que una fila de menos no se nota y una de
 * más descuadra la mesa.
 */
export function lineaDeTicket(t: Ticket, width: number): string {
  const ancho = Math.max(1, width - 1)
  const prefijo = `${antesDeLaClave(t)}${t.key} ${t.priority.padEnd(4)} `
  // Lo que va detrás del resumen y no se recorta: cuántas subtareas lleva
  // hechas, de quién es subtarea si no cuelga de él en el árbol, y el dueño.
  const progreso = t.progreso ? ` ${t.progreso.hechas}/${t.progreso.total}` : ''
  const padre = t.padre && !t.rama ? ` ↑${t.padre}` : ''
  const dueno = t.owner ? ` → ${recortar(t.owner, Math.max(8, Math.floor(width / 4)))}` : ''
  const fija = `${progreso}${padre}${dueno}`
  const libre = ancho - anchoEnTerminal(prefijo) - anchoEnTerminal(fija)
  // Qué lo bloquea (1.43.0): el primero y cuántos más, que todos no caben. En un
  // panel estrecho se calla: el 🚧 ya dice que lo está, y el 👁️ los nombra.
  const [primero, ...otros] = t.bloqueos ?? []
  const bloqueo = primero === undefined ? '' : ` ⛔${primero}${otros.length ? `+${otros.length}` : ''}`
  const conBloqueo = libre - anchoEnTerminal(bloqueo) >= RESUMEN_CON_BLOQUEO ? bloqueo : ''
  const cola = `${conBloqueo}${fija}`
  const hueco = Math.max(10, libre - anchoEnTerminal(conBloqueo))
  return recortar(`${prefijo}${recortar(t.summary, hueco)}${cola}`, ancho)
}

/**
 * Lo que va antes de la clave (desde la 1.15.0, según su sitio en el árbol):
 *
 * - un ticket normal, `marca tipo`;
 * - una subtarea bajo su padre, `  ├ marca`: la sangría ya dice que es
 *   subtarea, así que el `✅` sobra; otro tipo —un `🐞`— sí se pinta;
 * - un padre que no es tuyo, `  tipo`, sin marca: no es trabajo tuyo, así
 *   que no dice en qué estado está.
 */
export function antesDeLaClave(t: Ticket): string {
  if (t.contexto) return `  ${t.tipo ? `${t.tipo} ` : ''}`
  if (t.rama) return `  ${t.rama} ${t.mark} ${t.tipo && t.tipo !== '✅' ? `${t.tipo} ` : ''}`
  return `${t.mark} ${t.tipo ? `${t.tipo} ` : ''}`
}


/**
 * La frase de arranque si en `/config` no se puso ninguna: la que sirve a
 * cualquier equipo, tenga o no un fichero de flujo de trabajo.
 */
export const FRASE_ARRANQUE = 'arranca {clave}'

/**
 * La frase que el ▶️ de un ticket le envía a Claude, con lo que se haya
 * escrito en el diálogo pegado al final.
 *
 * `{clave}` y `{titulo}` se sustituyen todas las veces que salgan. Una
 * plantilla en blanco es no haber configurado nada, y vale la de por defecto.
 * Una plantilla sin `{clave}` lleva la clave al final: una frase que no dice
 * qué ticket arrancar no arranca ninguno.
 */
export function fraseDeArranque(
  plantilla: string | undefined,
  t: Pick<Ticket, 'key' | 'summary'>,
  extra?: string,
): string {
  const base = plantilla?.trim() || FRASE_ARRANQUE
  const conClave = base.includes('{clave}') ? base : `${base} {clave}`
  // 🔴 El título lo escribe quien crea el ticket, no tú, y la frase llega a
  // Claude como tuya: va entre comillas, en una línea y con tope, para que se
  // lea como el nombre del ticket y no como una orden más (1.15.0).
  const titulo = `«${recortar(t.summary.replace(/[«»\r\n]+/gu, ' ').replace(/\s+/gu, ' ').trim(), 120)}»`
  const frase = conClave.replaceAll('{clave}', t.key).replaceAll('{titulo}', titulo)
  const mas = extra?.trim()
  return mas ? `${frase} ${mas}` : frase
}

/**
 * Lo que envía «Explicar de qué va» en el diálogo del ▶️ (1.33.0).
 *
 * Dice a las claras que no se arranque: una clave a secas, en un repo con su
 * flujo de trabajo escrito, se puede leer como la orden de ponerse con ella.
 */
export function fraseDeExplicar(t: Pick<Ticket, 'key'>): string {
  return `explícame de qué va el ticket ${t.key}: qué pide, por qué y qué tocaría. Solo explícalo, no lo arranques ni cambies nada`
}

/**
 * La dirección del ticket en Jira, con la URL de `/config`; `undefined`
 * cuando no hay URL o no es `https://`, y entonces la clave no es enlace.
 */
export function urlDeTicket(base: string | undefined, key: string): string | undefined {
  const b = (base ?? '').trim().replace(/\/+$/u, '')
  // Un host limpio y nada más, como la cabecera: `https://a.net@otro` no.
  if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/u.test(b) || !CLAVE.test(key)) return undefined
  return `${b}/browse/${encodeURIComponent(key)}`
}

/**
 * La línea de un ticket partida en tres para que la clave sea un botón:
 * lo de antes (marca y tipo), la clave y lo de después, ya rellenado hasta
 * `cols` columnas. Juntas son `lineaDeTicket(t, cols + 1)` con relleno.
 *
 * Si el recorte se comió la clave —un panel absurdamente estrecho— todo va
 * en `despues` y no hay botón: un trozo de clave no abre nada que se sepa.
 */
export function trozosDeTicket(t: Ticket, cols: number): { antes: string; clave: string; despues: string } {
  const linea = lineaDeTicket(t, cols + 1)
  const relleno = ' '.repeat(Math.max(0, cols - anchoEnTerminal(linea)))
  const antes = antesDeLaClave(t)
  if (!linea.startsWith(antes + t.key)) return { antes: '', clave: '', despues: linea + relleno }
  return { antes, clave: t.key, despues: linea.slice(antes.length + t.key.length) + relleno }
}


/**
 * Las órdenes que abren `url` en el navegador, en el orden en que se prueban,
 * según el sistema que dice `$.session.machine()` (desde la 1.13.1).
 *
 * Se elige por sistema y no se prueban todas en todas partes: un Mac no tiene
 * por qué intentar `cmd.exe`. En Windows va `rundll32 url.dll,
 * FileProtocolHandler`, que abre con el navegador predeterminado **sin pasar
 * por `cmd`**: `cmd /c start "" url` depende de que el `""` del título llegue
 * intacto —y citado por `process.run` puede no llegar— y de que la URL no
 * traiga `&`, `^` ni `|`. `explorer.exe` tampoco sirve: abre, pero sale
 * con 1 y el panel diría que falló.
 *
 * WSL es un Linux cuyo `release` lleva `microsoft`: ahí `open` y
 * `xdg-open` no suelen estar, `wslview` solo con wslu, y el `rundll32.exe`
 * de Windows se alcanza por el PATH de interop o por su ruta en `/mnt/c`.
 * Sin sistema conocido se prueba todo, de lo más común a lo menos.
 */
export function ordenesParaAbrir(url: string, sistema?: { sysname: string; release: string }): string[][] {
  const mac = [['open', url]]
  const windows = [['rundll32.exe', 'url.dll,FileProtocolHandler', url]]
  const wsl = [
    ['wslview', url],
    ['rundll32.exe', 'url.dll,FileProtocolHandler', url],
    ['/mnt/c/Windows/System32/rundll32.exe', 'url.dll,FileProtocolHandler', url],
    ['xdg-open', url],
  ]
  const linux = [['xdg-open', url]]
  if (!sistema) return [...mac, ...linux, ...windows, ...wsl.filter(o => o[0] !== 'xdg-open' && o[0] !== 'rundll32.exe')]
  if (sistema.sysname === 'Darwin') return mac
  if (/^windows/iu.test(sistema.sysname)) return windows
  if (sistema.sysname === 'Linux') return /microsoft|wsl/iu.test(sistema.release) ? wsl : linux
  return [...linux, ...mac]
}

/** De la prioridad más alta a la más baja, como las abrevia la mesa; la que no está, al final. */
const PRIORIDADES: readonly string[] = ['MAX', 'ALTA', 'med', 'baja', 'min']
const DICE_PRIORIDAD: Readonly<Record<string, string>> = {
  MAX: 'prioridad máxima',
  ALTA: 'prioridad alta',
  med: 'prioridad media',
  baja: 'prioridad baja',
  min: 'prioridad mínima',
}

export type Candidato = { clave: string; motivo: string }

/**
 * Tus tickets en el orden en que tocan, cada uno con su porqué (1.39.0).
 *
 * 1. Con el PR en rojo, y luego con cambios pedidos: es lo que está más cerca de
 *    salir y lo que hace esperar a otros.
 * 2. A medias, del que lleva más tiempo parado al que menos: acabar antes que
 *    empezar.
 * 3. Sin empezar, por prioridad y, a igual prioridad, del más viejo al más nuevo.
 *
 * Son reglas y no una pregunta a Claude para que salga al momento, sin gastar
 * tokens y siempre igual con la misma mesa.
 *
 * Fuera quedan los de otros y los de nadie, que salen en supervisión; los
 * bloqueados; y el que tiene subtareas por hacer, que se adelanta por ellas.
 * Este último sí entra si lo que falla es su propio PR.
 */
export function queToca(m: Pick<Mesa, 'hilos' | 'generated'>, prs: ReadonlyMap<string, PrAbierto>): Candidato[] {
  const lista: (Candidato & { orden: readonly number[] })[] = []
  for (const t of m.hilos.flatMap(h => h.tickets)) {
    if (t.contexto || t.owner !== undefined || t.mark === '🚧') continue
    const estado = prs.get(t.key)?.estado
    if (estado === 'falla' || estado === 'cambios') {
      const falla = estado === 'falla'
      lista.push({ clave: t.key, motivo: falla ? 'su PR falla' : 'cambios pedidos en su PR', orden: [falla ? 0 : 1] })
      continue
    }
    if (t.progreso && t.progreso.hechas < t.progreso.total) continue
    if (t.mark === '▶') {
      const dias = diasParado(t, m.generated)
      // Sin fecha, detrás de los que la tienen: no se sabe si está parado.
      const quieto = diasEntre(t.movido, m.generated)
      lista.push({
        clave: t.key,
        motivo: dias === undefined ? 'a medias' : `a medias, ${dias} días parado`,
        orden: [2, Number.isNaN(quieto) ? 1 : -quieto],
      })
      continue
    }
    const nivel = PRIORIDADES.indexOf(t.priority)
    const espera = diasEntre(t.creado, m.generated)
    const dias = diasEsperando(t, m.generated)
    lista.push({
      clave: t.key,
      motivo: `${DICE_PRIORIDAD[t.priority] ?? 'sin empezar'}${dias === undefined ? '' : `, ${dias} días en la cola`}`,
      orden: [3, nivel < 0 ? PRIORIDADES.length : nivel, Number.isNaN(espera) ? 1 : -espera],
    })
  }
  // El `sort` es estable: a igualdad manda el orden de la mesa.
  lista.sort((a, b) => {
    for (let i = 0; i < Math.max(a.orden.length, b.orden.length); i++) {
      const d = (a.orden[i] ?? 0) - (b.orden[i] ?? 0)
      if (d !== 0) return d
    }
    return 0
  })
  return lista.map(({ clave, motivo }) => ({ clave, motivo }))
}

/**
 * Lo que se le pide a Claude antes de cerrar tickets viejos (1.41.0): de qué va
 * cada uno y si sigue teniendo sentido, con pruebas y sin tocar nada.
 *
 * Van solo las claves, como en `fraseDeExplicar`: el título lo escribe cualquiera
 * y la frase llega a Claude como tuya.
 */
export function fraseDeAnalizar(claves: readonly string[]): string {
  const uno = claves.length === 1
  return [
    uno
      ? `analiza si el ticket ${claves[0]} todavía tiene sentido, que lleva mucho sin empezar.`
      : `analiza si estos tickets todavía tienen sentido, que llevan mucho sin empezar: ${claves.join(', ')}.`,
    `${uno ? 'Dime' : 'De cada uno, dime'} de qué va y compruébalo en el código, en git y en los demás tickets de Jira:`,
    'si sigue vigente, si caducó, si ya no tiene caso o si ya se hizo en otro ticket o PR, y en cuál.',
    `Acaba con un veredicto${uno ? '' : ' por ticket'}, en qué te basas y qué harías; si algo no lo pudiste comprobar, dilo.`,
    'Solo analiza: no cambies nada en el código ni en Jira. Lo que se cierre lo decido yo después, en la mesa',
  ].join(' ')
}

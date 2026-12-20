/**
 * El generador de la mesa que trae el propio mod (desde la 1.10.0).
 *
 * Los guiones `listar-mi-mesa` viven **copiados** en cada repositorio, así que
 * una actualización del mod desde el marketplace no les llega: quien tenía una
 * copia de antes del pulso seguía sin pulso. Este corre dentro del mod, con lo
 * que se le pone en `/config`, y cada versión nueva del mod lo trae puesto.
 *
 * 🔑 **Todo se decide por estructura y no por nombre.** Lo usan equipos con su
 * propia instancia de Jira, en su idioma: lo hecho es `statusCategory`, la
 * subtarea es `issuetype.subtask`, la épica es `hierarchyLevel >= 1` y el
 * campo Team se busca por su tipo (`…:atlassian-team`), no por un
 * `customfield_10001` que es de una instancia. Los nombres solo eligen el emoji
 * y la prioridad corta, que es lo único que puede fallar sin mentir: sale `❔`.
 *
 * Aquí está lo puro —de issues a Markdown— y la orquestación sobre un cliente
 * que se le pasa; el cliente de verdad, con `$.http.fetch`, está en `jira.ts`.
 * El formato es el que lee `parseMesa` y el contrato del pulso, el de la
 * sección «Lo que el guion tiene que escribir» del README.
 */

/** Lo que el generador necesita saber, ya leído de `/config`. */
export type ConfigJira = {
  url: string
  email: string
  token: string
  /**
   * Las claves de proyecto, en mayúsculas (desde la 1.12.0 pueden ser varias:
   * el repo de microservicios con un espacio de Jira por servicio).
   */
  proyectos: readonly string[]
  /**
   * Los proyectos en pausa (desde la 1.12.0): siguen en la lista, pero no se
   * consultan, ni para la mesa ni para el pulso. Se pausan y se reanudan sin
   * tener que acordarse de la clave para volver a escribirla.
   */
  enPausa?: readonly string[]
  /** UUID del Team, o vacío para el proyecto entero. */
  team: string
  /** Etiquetas que no forman hilo, en minúsculas. */
  noHilos: readonly string[]
  /**
   * La etiqueta que hace de equipo (desde la 1.20.0): el censo entero —mesa,
   * abiertos y pulso— se queda con lo que la lleva, como con el Team. Es para
   * el espacio de Jira con **un solo Team** y un repositorio por etiqueta
   * (`ibaker-movil`, `ibaker-graphql`): filtrar por Team dejaría las dos
   * mesas iguales. No forma hilo: la llevan todos los tickets del repo.
   */
  etiqueta?: string
  /**
   * El día que abre la semana del pulso (desde la 1.20.0), `0` domingo …
   * `6` sábado; sin él, el martes. Es costumbre del equipo —el día de las
   * revisiones—, así que va en el `.mi-mesa.json` y no en `/config`.
   */
  semanaAbre?: number
  /**
   * «Carrera con nombres» (desde la 1.11.0): escribe la línea `nombres` del
   * pulso. Apagado, la mesa sale sin nombres, como siempre.
   */
  nombres?: boolean
  /**
   * La ruta de credenciales que nombra el `.mi-mesa.json` (desde la 1.15.0):
   * es lo que dicen los avisos cuando falta algo, para mirar ahí.
   */
  credenciales?: string
  /** De dónde salen el proyecto y el Team: del `.mi-mesa.json` o de `/config`. */
  origen?: 'repo' | 'config'
  /** De dónde salen el token y la URL: `/config` o la ruta de credenciales. */
  origenCredenciales?: string
  /**
   * Modo supervisión (desde la 1.18.0): la mesa es **todo lo abierto** del
   * censo —proyectos y Team—, de quien sea y sin asignar, y no solo lo tuyo.
   * Los hilos, las subtareas y el pulso, igual.
   */
  supervision?: boolean
}

/** Lo que llega de Jira de un issue, solo lo que se lee. */
export type Issue = {
  key: string
  fields: {
    summary?: string
    labels?: string[]
    updated?: string
    created?: string
    priority?: { name?: string } | null
    status?: { statusCategory?: { key?: string } } | null
    issuetype?: { name?: string; subtask?: boolean; hierarchyLevel?: number } | null
    assignee?: { accountId?: string; displayName?: string } | null
    /** Quien lo creó: separa lo tuyo de las subtareas pedidas sin Team (1.20.1). */
    reporter?: { accountId?: string } | null
    /**
     * El padre, en una subtarea (desde la 1.15.0). Jira lo trae con lo justo
     * —resumen, estado, prioridad y tipo—, sin etiquetas ni responsable.
     *
     * 🔴 En una historia o una tarea `parent` es su **épica**, no un padre
     * del árbol de la mesa: solo cuenta en lo que es subtarea (`padreDe`).
     */
    parent?: {
      key?: string
      fields?: Pick<Issue['fields'], 'summary' | 'priority' | 'status' | 'issuetype'>
    } | null
    /** Las subtareas, con su estado: de aquí sale el `hechas/total`. */
    subtasks?: { key?: string; fields?: { status?: { statusCategory?: { key?: string } } | null } }[]
    /**
     * Los enlaces con otros tickets (desde la 1.43.0). Cada uno trae el otro
     * extremo con su estado: en `inwardIssue` si la relación se lee con
     * `type.inward`, y en `outwardIssue` si con `type.outward`.
     */
    issuelinks?: {
      type?: { name?: string; inward?: string; outward?: string }
      inwardIssue?: Enlazado
      outwardIssue?: Enlazado
    }[]
  }
}

/** El otro extremo de un enlace, con lo justo. */
type Enlazado = { key?: string; fields?: { status?: { statusCategory?: { key?: string } } | null } }

/** Lo mínimo que el generador le pide a Jira. */
export type Cliente = {
  yo(): Promise<{ accountId: string; displayName: string }>
  /** El id numérico del campo Team, o `undefined` si la instancia no lo tiene. */
  campoTeam(): Promise<number | undefined>
  buscar(jql: string, campos: readonly string[]): Promise<Issue[]>
}

/**
 * Por defecto la semana abre el martes: el lunes es la cosecha de la que acaba.
 * Un repo con otra costumbre lo dice en `"semanaAbre"` (desde la 1.20.0).
 */
export const DIA_QUE_ABRE = 2
const ABREV = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB']
const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const EN_INGLES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/**
 * El día que abre la semana, `0` domingo … `6` sábado, a partir de su nombre
 * en español o en inglés, con o sin tilde; `undefined` si no es un día.
 */
export function diaDeLaSemana(valor: string): number | undefined {
  const v = valor.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const sinTilde = NOMBRES_DIA.map(n => n.normalize('NFD').replace(/\p{Diacritic}/gu, ''))
  const i = sinTilde.indexOf(v)
  if (i >= 0) return i
  const j = EN_INGLES.indexOf(v)
  return j >= 0 ? j : undefined
}

/** `de **martes a lunes**`, para el día que abre. */
export function rangoDeLaSemana(abre: number = DIA_QUE_ABRE): string {
  return `de **${NOMBRES_DIA[abre]} a ${NOMBRES_DIA[(abre + 6) % 7]}**`
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu
const CLAVE_PROYECTO = /^[A-Z][A-Z0-9_]*$/u
/**
 * Una etiqueta de Jira: sin espacios —Jira no los admite— y sin comillas ni
 * barras, que es lo que la sacaría de su `"…"` en el JQL.
 */
export const ETIQUETA = /^[^\s"'\\]+$/u
/** La URL de una instancia: `https://` y un host limpio, con puerto si acaso. */
export const URL_JIRA = /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/u
const SIN_HILO = 'sin hilo'
const BLOQUEO = /^(bloqueado|blocked)/iu

/** `AAAA-MM-DD` en hora local. */
export function fechaLocal(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

/** El día en que empezó la semana de `hoy` (el martes, si no se dice otro), como fecha local. */
export function inicioDeLaSemana(hoy: Date, abre: number = DIA_QUE_ABRE): string {
  const desde = (hoy.getDay() - abre + 7) % 7
  return fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - desde))
}

/** `MAR-JUE` un jueves, `MAR` el propio martes (con la semana en martes). */
export function tramoDe(hoy: Date, abre: number = DIA_QUE_ABRE): string {
  const desde = ABREV[abre] ?? 'MAR'
  const hasta = ABREV[hoy.getDay()] ?? ''
  return hasta === desde ? desde : `${desde}-${hasta}`
}

/** Si es subtarea; `null` si no se puede saber, que no es «no». */
export function esSubtarea(issue: Issue): boolean | null {
  const t = issue.fields.issuetype
  if (!t) return null
  if (typeof t.subtask === 'boolean') return t.subtask
  return null
}

/** Las épicas son contenedores: nadie «coge» una, y no cuentan. */
export function esEpica(issue: Issue): boolean {
  const t = issue.fields.issuetype
  if (typeof t?.hierarchyLevel === 'number') return t.hierarchyLevel >= 1
  return /^(epic|épica|epica)$/iu.test(t?.name?.trim() ?? '')
}

const BUG = /^(bug|error|fallo|defecto|incidencia)$/iu
const HISTORIA = /^(story|historia|user story|historia de usuario)$/iu
const TAREA = /^(task|tarea|sub-?task|sub-?tarea)$/iu

/** El emoji del tipo: lo único que se decide por nombre, y por eso cae en `❔`. */
export function emojiDeTipo(issue: Issue): string {
  const nombre = issue.fields.issuetype?.name?.trim() ?? ''
  if (BUG.test(nombre)) return '🐞'
  if (HISTORIA.test(nombre)) return '📖'
  if (issue.fields.issuetype?.subtask === true || TAREA.test(nombre)) return '✅'
  return '❔'
}

const PRIORIDAD: Record<string, string> = {
  highest: 'MAX',
  'más alta': 'MAX',
  critical: 'MAX',
  high: 'ALTA',
  alta: 'ALTA',
  medium: 'med',
  media: 'med',
  low: 'baja',
  baja: 'baja',
  lowest: 'min',
  'más baja': 'min',
}

/**
 * La prioridad en cuatro caracteres, para que las columnas casen.
 *
 * Sin espacios: el panel parte la línea por espacios, y una prioridad que no
 * está en la tabla y trae uno correría el resumen una columna.
 */
export function prioridadCorta(nombre: string | undefined): string {
  const n = (nombre ?? '').trim()
  if (!n) return '?'
  return PRIORIDAD[n.toLowerCase()] ?? n.replace(/\s+/gu, '').slice(0, 4)
}

/**
 * Hasta dónde se escribe el resumen de un ticket en la mesa (desde la 1.21.0).
 *
 * Era 58, y lo que pasaba de ahí no llegaba nunca al panel: el ojo no tenía
 * nada más que enseñar. 255 es el tope de Jira para un resumen, así que en la
 * práctica va entero; el panel ya recorta la línea a su ancho.
 */
export const TITULO_MAX = 255

/** Un texto en una línea y como mucho `maximo` caracteres, cortado en palabra. */
export function recortarTexto(texto: string | undefined, maximo: number): string {
  const limpio = String(texto ?? '')
    .replace(/`{3,}/gu, "'''")
    .replace(/\s+/gu, ' ')
    .trim()
  if (limpio.length <= maximo) return limpio
  const corte = limpio.slice(0, maximo - 1)
  const espacio = corte.lastIndexOf(' ')
  return `${espacio > maximo * 0.6 ? corte.slice(0, espacio) : corte}…`
}

/**
 * La frase que declara, en la mesa, qué etiquetas NO hacen hilo (LAN-2786).
 *
 * 🔑 **Por qué se dice y no basta con aplicarlo.** Una regla que decide qué
 * entra en la mesa —o qué significa lo que sale— y no se dice **en la mesa**
 * deja al lector con un recuento que no cuadra y sin forma de saber por qué. Es
 * el mismo modo de fallo que el de las épicas, que ya se declara justo encima.
 *
 * ⚠️ **La lista se IMPRIME, no se escribe a mano.** Las apagadas son
 * configuración de cada repositorio (`etiquetasNoHilo` del `.mi-mesa.json`), así
 * que una frase fija diría lo que ese repositorio no aplica — que es peor que
 * no decir nada. Las de bloqueo sí son del motor y valen siempre.
 *
 * 🔴 **Y el caso sin configurar se dice en voz alta**, que es el que más
 * engaña: ahí una etiqueta de área como `backend` **sí** hace hilo, y el lector
 * no tiene cómo saberlo. Medido en el repo de backend de Lanzadera, donde el
 * ajuste llevaba meses vacío sin que nadie lo notara.
 *
 * @param noHilos - Las etiquetas apagadas, ya con la del censo si la hay.
 * @returns La línea de la lista, lista para el bloque «Lo que NO está aquí».
 */
export function declaracionDeNoHilos(noHilos: readonly string[]): string {
  const apagadas = [...new Set(noHilos.map(e => e.toLowerCase()))].sort((a, b) => a.localeCompare(b, 'es'))
  const bloqueo = 'las de bloqueo (`bloqueado…`, `blocked…`)'
  // 🔴 **La procedencia se dice entera, y no es solo el `.mi-mesa.json`.** Lo
  // que llega aquí ya viene unido por `combinarJira` (las del repositorio más
  // las de `/config`) y por `generar`, que añade la etiqueta del censo. Mandar
  // al lector a un solo fichero le manda a buscar donde puede no estar — y el
  // lector que viene a esta frase es justo el que quiere volver a encenderla.
  const donde = 'la configuración de esta mesa —el `etiquetasNoHilo` del `.mi-mesa.json` del repositorio, el de `/config`, o la etiqueta que hace de censo—'
  if (apagadas.length === 0) {
    return `- **Etiquetas que no hacen hilo**: solo ${bloqueo}. Esta mesa no tiene ninguna otra apagada —ni en el \`.mi-mesa.json\` del repositorio ni en \`/config\`—, así que **cualquier otra etiqueta hace hilo**, también las que nombran un área (\`backend\`) o un estado (\`en-espera\`).`
  }
  // El contraejemplo no es adorno: sin él, «la lista inversa no existe» se lee
  // como una pega teórica. `deuda-tecnica` parece un marcador y hace hilo.
  return `- **Etiquetas que no hacen hilo**: ${bloqueo}, siempre; y ${apagadas.length} apagada${apagadas.length === 1 ? '' : 's'} en ${donde}: ${apagadas.map(e => `\`${e}\``).join(', ')}. Agrupar por ellas haría una sección que no corresponde a ningún trabajo. 🔑 **La lista inversa no existe**: lo que no esté ahí se trata como hilo, también un marcador como \`deuda-tecnica\`.`
}

/** Las etiquetas que hacen hilo: ni las de bloqueo ni las que se dijo que no. */
export function hilosDe(issue: Issue, noHilos: readonly string[]): string[] {
  return (issue.fields.labels ?? []).filter(l => {
    const e = String(l).toLowerCase()
    return !BLOQUEO.test(e) && !noHilos.includes(e)
  })
}

/** Una clave de ticket bien formada, que es lo único que se mete en un JQL. */
const CLAVE_TICKET = /^[A-Z][A-Z0-9_]*-\d+$/u

/**
 * La clave del padre, **solo si es subtarea** (desde la 1.15.0).
 *
 * En una historia `parent` es su épica, y la épica no entra en la mesa:
 * colgar las historias de ella las sacaría de su sitio para meterlas bajo un
 * contenedor que nadie coge.
 */
export function padreDe(issue: Issue): string | undefined {
  if (esSubtarea(issue) !== true) return undefined
  const k = issue.fields.parent?.key
  return typeof k === 'string' && CLAVE_TICKET.test(k) ? k : undefined
}

/**
 * Una historia (o tarea, o error) con sus subtareas de la mesa debajo.
 *
 * `fantasma` es el padre que **no** está en tu mesa —la historia es de otra
 * persona y tú solo tienes la subtarea—: se escribe igual, como contexto, para
 * que la subtarea no salga suelta sin decir a qué pertenece. No cuenta como
 * ticket tuyo.
 */
export type Familia = { raiz: Issue; fantasma: boolean; hijas: Issue[] }

/** El padre armado con lo que trae el campo `parent`, si no se pudo pedir. */
function padreDelCampo(hija: Issue, key: string): Issue {
  const p = hija.fields.parent?.fields
  return {
    key,
    fields: {
      summary: p?.summary,
      priority: p?.priority ?? null,
      status: p?.status ?? null,
      issuetype: p?.issuetype ?? null,
      labels: [],
    },
  }
}

/**
 * Junta cada subtarea con su padre, en el orden en que llegan los tickets: la
 * familia sale donde aparece el primero de sus miembros.
 *
 * `padres` son los padres que no están en la mesa, ya pedidos a Jira; el que
 * falte se arma con lo que trae el campo `parent` de la subtarea.
 */
export function familias(issues: readonly Issue[], padres: ReadonlyMap<string, Issue> = new Map()): Familia[] {
  const enMesa = new Map(issues.map(i => [i.key, i]))
  const porRaiz = new Map<string, Familia>()
  const orden: Familia[] = []
  const de = (key: string, raiz: () => Issue, fantasma: boolean): Familia => {
    let f = porRaiz.get(key)
    if (!f) {
      f = { raiz: raiz(), fantasma, hijas: [] }
      porRaiz.set(key, f)
      orden.push(f)
    }
    return f
  }
  for (const i of issues) {
    const pk = padreDe(i)
    if (pk === undefined) {
      de(i.key, () => i, false)
      continue
    }
    const real = enMesa.get(pk)
    const f = real ? de(pk, () => real, false) : de(pk, () => padres.get(pk) ?? padreDelCampo(i, pk), true)
    f.hijas.push(i)
  }
  return orden
}

/**
 * Las etiquetas que deciden el hilo de una familia: las del padre y, si el
 * padre no tiene, las de sus subtareas juntas.
 *
 * 🔑 **La subtarea va al hilo de su padre**, no al de sus etiquetas: Jira no
 * le hereda las del padre, así que la subtarea sin etiquetar acababa en «sin
 * hilo», lejos de su historia.
 */
function hilosDeFamilia(f: Familia, noHilos: readonly string[]): string[] {
  const propios = hilosDe(f.raiz, noHilos)
  if (propios.length > 0) return propios
  return [...new Set(f.hijas.flatMap(h => hilosDe(h, noHilos)))]
}

/** Los tickets de verdad de una familia, en el orden en que se escriben. */
export function miembros(f: Familia): Issue[] {
  return f.fantasma ? [...f.hijas] : [f.raiz, ...f.hijas]
}

/** Una sección de la mesa: un hilo y sus familias, cada ticket una sola vez. */
export type Grupo = {
  hilo: string
  familias: Familia[]
  /** Los tickets tuyos del hilo, sin los padres fantasma, en orden. */
  issues: Issue[]
  ultima: number
}

/**
 * Reparte los tickets en hilos sin repetir ninguno: cada **familia** —una
 * historia y sus subtareas— va entera al hilo suyo que **más familias** tiene,
 * y los demás salen detrás del resumen con `+`. Lo que no tiene etiqueta va a
 * «sin hilo». Los hilos, del más reciente al más viejo, por la última
 * actualización de sus tickets.
 */
export function agrupar(
  issues: readonly Issue[],
  noHilos: readonly string[],
  padres: ReadonlyMap<string, Issue> = new Map(),
): Grupo[] {
  const fams = familias(issues, padres)
  const tam = new Map<string, number>()
  for (const f of fams) for (const h of hilosDeFamilia(f, noHilos)) tam.set(h, (tam.get(h) ?? 0) + 1)
  const grupos = new Map<string, Grupo>()
  for (const f of fams) {
    const suyos = hilosDeFamilia(f, noHilos).sort(
      (a, b) => (tam.get(b) ?? 0) - (tam.get(a) ?? 0) || a.localeCompare(b),
    )
    const hilo = suyos[0] ?? SIN_HILO
    const g = grupos.get(hilo) ?? { hilo, familias: [], issues: [], ultima: 0 }
    g.familias.push(f)
    for (const i of miembros(f)) {
      g.issues.push(i)
      g.ultima = Math.max(g.ultima, Date.parse(i.fields.updated ?? '') || 0)
    }
    grupos.set(hilo, g)
  }
  return [...grupos.values()].sort((a, b) => b.ultima - a.ultima || a.hilo.localeCompare(b.hilo))
}

/** `hechas/total` de las subtareas de un ticket, o nada si no tiene. */
export function progresoDe(issue: Issue): string | undefined {
  const subs = issue.fields.subtasks ?? []
  if (subs.length === 0) return undefined
  const hechas = subs.filter(s => s.fields?.status?.statusCategory?.key === 'done').length
  return `${hechas}/${subs.length}`
}

/**
 * El día en que se movió por última vez un ticket en curso (1.37.0), que es de lo
 * que el panel saca cuántos lleva parado; nada si no se puede decir.
 *
 * Va la fecha y no los días, que dependen de cuándo se mire y de qué se tenga por
 * mucho: eso lo decide el panel.
 *
 * 🔴 De uno con subtareas no se dice: se mueve por ellas, y Jira no le toca el
 * `updated` cuando cambian. Una historia con gente trabajando debajo saldría
 * parada. Sus subtareas llevan cada una la suya.
 */
export function movidoDe(issue: Issue): string | undefined {
  const f = issue.fields
  if (f.status?.statusCategory?.key !== 'indeterminate' || (f.subtasks ?? []).length > 0) return undefined
  const at = Date.parse(f.updated ?? '')
  return Number.isNaN(at) ? undefined : fechaLocal(new Date(at))
}

/**
 * El día en que se creó un ticket sin empezar (1.38.0), para que el panel diga
 * cuánto lleva esperando; nada si no se puede decir.
 *
 * Es la creación y no el `updated`: a un ticket de la cola le cambian la
 * etiqueta o la prioridad sin que nadie lo empiece, y eso no acorta la espera.
 *
 * Si alguna de sus subtareas ya arrancó, no espera: está empezado por debajo,
 * aunque nadie le haya cambiado el estado al padre.
 */
export function creadoDe(issue: Issue): string | undefined {
  const f = issue.fields
  const sinEmpezar = (s: { statusCategory?: { key?: string } } | null | undefined) => s?.statusCategory?.key === 'new'
  if (!sinEmpezar(f.status) || (f.subtasks ?? []).some(s => !sinEmpezar(s.fields?.status))) return undefined
  const at = Date.parse(f.created ?? '')
  return Number.isNaN(at) ? undefined : fechaLocal(new Date(at))
}

/** «is blocked by», «está bloqueado por»: cómo se lee el enlace desde el bloqueado. */
const BLOQUEADO_POR = /\b(blocked|bloquead[oa])\b/iu

/**
 * Las claves de los tickets **sin terminar** que bloquean a este, por sus
 * enlaces de Jira (1.43.0).
 *
 * El estado es el que trae el propio enlace: quien bloquea puede ser de otro
 * repo o de otra persona, y no estar en la mesa.
 *
 * Cuenta la relación leída desde este ticket, así que «blocks» y «relates to»
 * quedan fuera. Es de lo poco que se decide por nombre, porque Jira no marca
 * de otra forma qué enlace bloquea; el tipo de fábrica, `Blocks`, vale aunque
 * su texto esté en otro idioma. Si el enlace no trae estado, cuenta: no consta
 * que esté terminado.
 */
export function bloqueosDe(issue: Issue): string[] {
  const ks = new Set<string>()
  for (const { type, inwardIssue, outwardIssue } of issue.fields.issuelinks ?? []) {
    const otro = inwardIssue ?? outwardIssue
    const relacion = (inwardIssue ? type?.inward : type?.outward) ?? ''
    const deFabrica = inwardIssue !== undefined && /^blocks$/iu.test(type?.name?.trim() ?? '')
    if (!deFabrica && !BLOQUEADO_POR.test(relacion)) continue
    if (otro?.key === undefined || !CLAVE_TICKET.test(otro.key)) continue
    if (otro.fields?.status?.statusCategory?.key !== 'done') ks.add(otro.key)
  }
  return [...ks]
}

/**
 * Una línea de ticket, en el formato que lee `leerTicket` de `parse.ts`:
 * `marca tipo clave prioridad resumen ⛔BLOQUEOS [hechas/total] ↑PADRE +hilos → quién`.
 *
 * `fantasma` es el padre que no está en tu mesa: va con `↑` en el sitio de la
 * marca, y el panel lo pinta apagado y sin `▷`. Un panel de antes de la
 * 1.15.0 no casa esa marca y se salta la línea, sin perder ninguna tuya.
 *
 * `~AAAA-MM-DD` es el último movimiento de lo que está en curso (1.37.0), detrás
 * del `↑PADRE`: ver `movidoDe`. En su sitio, `*AAAA-MM-DD` es cuándo se creó lo
 * que está sin empezar (1.38.0): ver `creadoDe`. Nunca van los dos.
 *
 * El `[2/4]` y el `↑PADRE` van en la cola y no en una columna nueva por lo
 * mismo: un panel viejo los deja pegados al resumen, pero lee la línea.
 *
 * `⛔A-1,A-2` es lo que lo bloquea por enlaces (1.43.0): ver `bloqueosDe`. Va
 * pegado al resumen, el primero de la cola, para que un panel anterior siga
 * leyendo las demás columnas.
 *
 * 🔑 **El `🚧` gana al `▶`**, venga de la etiqueta o de un enlace: que esté
 * atascado es lo que hay que ver, y que está en curso lo sigue diciendo su `~`.
 */
export function lineaDe(
  issue: Issue,
  hilo: string,
  yo: string,
  noHilos: readonly string[],
  como: { fantasma?: boolean } = {},
): string {
  const f = issue.fields
  const bloqueos = como.fantasma ? [] : bloqueosDe(issue)
  const bloqueado = bloqueos.length > 0 || (f.labels ?? []).some(l => BLOQUEO.test(String(l)))
  const marca = como.fantasma
    ? '↑ '
    : bloqueado
      ? '🚧'
      : f.status?.statusCategory?.key === 'indeterminate'
        ? '▶ '
        : '· '
  const otros = como.fantasma ? [] : hilosDe(issue, noHilos).filter(h => h !== hilo)
  const dueno = f.assignee?.accountId
  // Del padre armado con el campo `parent` no se sabe quién lo tiene, y
  // «sin asignar» sería mentir: se calla.
  const quien =
    dueno === yo || (como.fantasma && f.assignee === undefined)
      ? ''
      : `  → ${dueno === undefined ? 'sin asignar' : f.assignee?.displayName?.trim() || 'sin nombre'}`
  const progreso = progresoDe(issue)
  const padre = padreDe(issue)
  const movido = como.fantasma ? undefined : movidoDe(issue)
  const creado = como.fantasma ? undefined : creadoDe(issue)
  return (
    `${marca} ${emojiDeTipo(issue)} ${issue.key.padEnd(9)} ${prioridadCorta(f.priority?.name).padEnd(4)} ` +
    `${recortarTexto(f.summary, TITULO_MAX)}${bloqueos.length ? `  ⛔${bloqueos.join(',')}` : ''}${progreso ? `  [${progreso}]` : ''}${padre ? `  ↑${padre}` : ''}${movido ? `  ~${movido}` : ''}${creado ? `  *${creado}` : ''}` +
    `${otros.length ? `  +${otros.join(',')}` : ''}${quien}`
  )
}

/** Lo que cuenta el marcador; es el contrato `## Pulso` del README. */
export type PulsoArmado = {
  tramo: string
  abren: number
  cierran: number
  /** Los cerrados que no cuentan por ser padres de subtareas (desde la 1.19.0). */
  padres: number
  tuyos: number
  puesto: number
  personas: number
  pendientes: number
  /** `nombre` es el `displayName` de Jira, y `Tú` el tuyo. */
  carrera: { cerrados: number; abiertos: number; nombre: string }[]
  meta: number
}

/** El `displayName` de cada `accountId`; `|` y saltos fuera, que son el separador. */
function nombresDe(...listas: readonly (readonly Issue[])[]): Map<string, string> {
  const n = new Map<string, string>()
  for (const xs of listas)
    for (const i of xs) {
      const a = i.fields.assignee
      if (a?.accountId && a.displayName && !n.has(a.accountId))
        n.set(a.accountId, a.displayName.replace(/[|\s]+/gu, ' ').trim())
    }
  return n
}

/**
 * Si un ticket cuenta en el pulso (desde la 1.19.0): **el trabajo hoja**, no
 * su contenedor. Cuentan las subtareas y lo que no tiene subtareas —una
 * tarea, un error o una historia sueltos—; no cuenta el padre que las tiene,
 * porque su trabajo ya se cuenta en ellas. Las épicas se quitan antes.
 *
 * Hasta la 1.17 era al revés —las subtareas fuera— para no premiar a quien
 * parte el trabajo; pero en estos equipos cómo se parte lo dicta la guía de
 * Jira, no quien lo hace, y fuera de la cuenta quedaba casi todo lo cerrado.
 *
 * `null` si no llegó el tipo: sin él no se sabe qué es.
 */
export function cuentaEnPulso(issue: Issue): boolean | null {
  const s = esSubtarea(issue)
  if (s === null) return null
  return s || (issue.fields.subtasks ?? []).length === 0
}

/** Cuántos tickets lleva cada persona, por `accountId`, sin los padres. */
function porPersona(issues: readonly Issue[]): Map<string, number> {
  const t = new Map<string, number>()
  for (const i of issues) {
    if (cuentaEnPulso(i) !== true) continue
    const id = i.fields.assignee?.accountId
    if (!id) continue
    t.set(id, (t.get(id) ?? 0) + 1)
  }
  return t
}

/**
 * Cuenta el marcador de lo que trajeron las consultas, ya sin épicas.
 *
 * `null` si a algún issue no le llegó el tipo: sin él no se separan las
 * subtareas, y un marcador que no sabe lo que cuenta se pinta igual de
 * convincente que uno bueno. Es la regla del guion de backend, del que sale.
 *
 * Lo tuyo se cuenta por `accountId` y no por nombre: dos personas pueden
 * llamarse igual, y un espacio de más en el nombre te dejaría con 0 cierres.
 */
export function armarPulso(d: {
  creados: readonly Issue[]
  cerrados: readonly Issue[]
  abiertos: readonly Issue[]
  yo: string
  tramo: string
}): PulsoArmado | null {
  const hojas = (xs: readonly Issue[]) => {
    let n = 0
    for (const x of xs) {
      const c = cuentaEnPulso(x)
      if (c === null) return null
      if (c) n++
    }
    return n
  }
  const abren = hojas(d.creados)
  const cierran = hojas(d.cerrados)
  const abiertosDelTeam = hojas(d.abiertos)
  if (abren === null || cierran === null || abiertosDelTeam === null) return null
  const cerradosPor = porPersona(d.cerrados)
  const abiertosPor = porPersona(d.abiertos)
  const tuyos = cerradosPor.get(d.yo) ?? 0
  const pendientes = abiertosPor.get(d.yo) ?? 0
  const mejores = [...cerradosPor.values()].filter(n => n > tuyos).length
  const personas = tuyos > 0 ? cerradosPor.size : cerradosPor.size + 1
  const ids = new Set([...cerradosPor.keys(), ...abiertosPor.keys()])
  const nombres = nombresDe(d.cerrados, d.abiertos)
  const carrera = [...ids].map(id => ({
    cerrados: cerradosPor.get(id) ?? 0,
    abiertos: abiertosPor.get(id) ?? 0,
    nombre: id === d.yo ? 'Tú' : (nombres.get(id) ?? '?'),
  }))
  // Sin nada tuyo no estás en ninguna tabla, y sin dorsal no hay animal tuyo.
  if (tuyos === 0 && pendientes === 0) carrera.push({ cerrados: 0, abiertos: 0, nombre: 'Tú' })
  carrera.sort((a, b) => b.cerrados - a.cerrados || a.abiertos - b.abiertos || a.nombre.localeCompare(b.nombre))
  return {
    tramo: d.tramo,
    abren,
    cierran,
    padres: d.cerrados.length - cierran,
    tuyos,
    puesto: mejores + 1,
    personas,
    pendientes,
    carrera,
    // Todo el trabajo del Team en el tramo: lo abierto —sin asignar incluido—
    // más lo cerrado. La misma meta para todos (mi-mesa 1.9.0).
    meta: abiertosDelTeam + cierran,
  }
}

/** La sección `## Pulso` tal como la lee `parsePulso`. */
export function seccionDelPulso(p: PulsoArmado, conNombres = false, abre: number = DIA_QUE_ABRE): string[] {
  return [
    '## Pulso de la semana',
    '',
    `Lo que **entra** contra lo que **sale**, ${rangoDeLaSemana(abre)}, del Team entero y ` +
      (conNombres
        ? 'con los **nombres** de la carrera en `nombres`, en su mismo orden (`Tú` eres tú). '
        : '**sin nombres**. ') +
      'Cuenta el trabajo hoja: las subtareas y lo que no tiene subtareas; los padres de subtareas no entran en ' +
      '`abren` ni en `cierran` (`padres` dice cuántos se cerraron). `meta` es lo ' +
      'abierto del Team, asignado o no, más lo cerrado en el tramo: la meta común de la carrera.',
    '',
    '```',
    `tramo: ${p.tramo}`,
    `abren: ${p.abren}`,
    `cierran: ${p.cierran}`,
    `padres: ${p.padres}`,
    `tuyos: ${p.tuyos}`,
    `puesto: ${p.puesto}`,
    `personas: ${p.personas}`,
    `pendientes: ${p.pendientes}`,
    `carrera: ${p.carrera.map(x => `${x.cerrados}/${x.abiertos}`).join(' ')}`,
    ...(conNombres ? [`nombres: ${p.carrera.map(x => x.nombre || '?').join(' | ')}`] : []),
    `meta: ${p.meta}`,
    '```',
    '',
  ]
}

/** Los proyectos que se consultan: los de la lista menos los que están en pausa. */
export function activos(cfg: ConfigJira): string[] {
  const pausa = new Set(cfg.enPausa ?? [])
  return cfg.proyectos.filter(p => !pausa.has(p))
}

/** Los de la lista que están en pausa, que son los que se cuentan al pie. */
export function pausados(cfg: ConfigJira): string[] {
  const pausa = new Set(cfg.enPausa ?? [])
  return cfg.proyectos.filter(p => pausa.has(p))
}

/**
 * Las consultas, todas del mismo censo: los proyectos activos y, si se dijo, el
 * Team. Con uno solo sale `project = "X"`, como antes de la 1.12.0.
 */
export function consultas(cfg: ConfigJira, campoTeam: number | undefined, desde: string) {
  const team = cfg.team ? ` AND cf[${campoTeam}] = "${cfg.team}"` : ''
  const etiqueta = cfg.etiqueta ? ` AND labels = "${cfg.etiqueta}"` : ''
  const ps = activos(cfg)
  const proyecto = ps.length === 1 ? `project = "${ps[0]}"` : `project in (${ps.map(p => `"${p}"`).join(', ')})`
  const censo = `${proyecto}${team}${etiqueta}`
  const abierto = `${censo} AND statusCategory != Done`
  return {
    mios: cfg.supervision
      ? `${abierto} ORDER BY updated DESC`
      : `${abierto} AND (assignee = currentUser() OR reporter = currentUser()) ORDER BY updated DESC`,
    abiertos: abierto,
    creados: `${censo} AND created >= "${desde}"`,
    cerrados: `${censo} AND statusCategory = Done AND resolutiondate >= "${desde}"`,
    desde,
  }
}

const CAMPOS_MESA = ['summary', 'labels', 'updated', 'created', 'priority', 'status', 'issuetype', 'assignee', 'parent', 'subtasks', 'issuelinks']
/** Los de las subtareas pedidas por su padre: los de la mesa y quién las creó. */
const CAMPOS_HIJAS = [...CAMPOS_MESA, 'reporter']
/** Claves por consulta en un `parent in (…)`: un JQL largo Jira lo rechaza. */
const POR_TANDA = 100

/**
 * Los padres de subtareas de unas listas: lo que tiene `subtasks` y no es
 * épica, sin repetir y con la clave bien formada, que es lo que va al JQL.
 */
export function padresConHijas(...listas: readonly (readonly Issue[])[]): string[] {
  const ks = new Set<string>()
  for (const xs of listas)
    for (const x of xs)
      if (!esEpica(x) && (x.fields.subtasks ?? []).length > 0 && CLAVE_TICKET.test(x.key)) ks.add(x.key)
  return [...ks]
}

/**
 * Las subtareas de esos padres que cumplen `resto`, **sin el Team** (desde la
 * 1.20.1), en tandas de `POR_TANDA` claves.
 *
 * 🔴 Hay sitios de Jira Cloud (zariamed, REN) en que el buscador no ve el Team
 * que la subtarea hereda de su padre: `cf[…] = "uuid"` no devuelve ninguna,
 * aunque leída por su clave lo traiga. En otros (aroba2803, LAN) sí lo ve, con
 * el mismo campo y la misma configuración. Así que las subtareas del censo se
 * piden por su padre, que sí está en él, y se unen a lo que trajo el Team.
 *
 * Con la etiqueta que hace de equipo, igual: Jira no hereda las etiquetas, y
 * la subtarea sin la etiqueta del repo no entraba en el censo de su padre.
 */
async function buscarHijas(
  cliente: Cliente,
  padres: readonly string[],
  resto: string,
  campos: readonly string[],
): Promise<Issue[]> {
  const out: Issue[] = []
  for (let n = 0; n < padres.length; n += POR_TANDA) {
    const tanda = padres.slice(n, n + POR_TANDA).map(k => `"${k}"`).join(', ')
    out.push(...(await cliente.buscar(`issuetype in subTaskIssueTypes() AND parent in (${tanda})${resto}`, campos)))
  }
  return out
}

/** `a` y lo de `b` que no está en `a`, por clave: la unión no duplica. */
export function unir(a: readonly Issue[], b: readonly Issue[]): Issue[] {
  const ks = new Set(a.map(x => x.key))
  return [...a, ...b.filter(x => !ks.has(x.key) && (ks.add(x.key), true))]
}

/** Lo más reciente primero, como el `ORDER BY updated DESC` de la mesa. */
function porActualizacion(xs: readonly Issue[]): Issue[] {
  const t = (x: Issue) => Date.parse(x.fields.updated ?? '') || 0
  return [...xs].sort((a, b) => t(b) - t(a))
}
/** Los de un padre que no está en la mesa: sin `parent`, que sería su épica. */
const CAMPOS_PADRE = ['summary', 'labels', 'updated', 'priority', 'status', 'issuetype', 'assignee', 'subtasks']

/**
 * Pide a Jira los padres de tus subtareas que no están en tu mesa, para saber
 * su hilo, quién los tiene y cuántas subtareas llevan hechas.
 *
 * Si falla no tira la mesa: el padre se arma con lo que trae el campo
 * `parent` de la subtarea, que da para el resumen pero no para el hilo.
 */
async function pedirPadres(cliente: Cliente, issues: readonly Issue[]): Promise<Map<string, Issue>> {
  const enMesa = new Set(issues.map(i => i.key))
  const faltan = [...new Set(issues.map(padreDe).filter((k): k is string => k !== undefined && !enMesa.has(k)))]
  if (faltan.length === 0) return new Map()
  try {
    const padres = await cliente.buscar(`key in (${faltan.map(k => `"${k}"`).join(', ')})`, CAMPOS_PADRE)
    return new Map(padres.map(p => [p.key, p]))
  } catch {
    return new Map()
  }
}
/** Con `subtasks`: es lo que dice si un ticket es padre y no cuenta (1.19.0). */
const CAMPOS_PULSO = ['issuetype', 'assignee', 'subtasks']

/**
 * La línea de la cabecera que dice que la mesa es de supervisión: el panel la
 * lee (`supervisionDeCabecera`) para decirlo en la cuenta, porque una mesa de
 * 80 tickets que no dice por qué se confunde con la tuya.
 */
export const MARCA_SUPERVISION = '> 👁 **Modo supervisión**: todo lo abierto del Team o del proyecto, no solo lo tuyo.'

/** Lo que falta o está mal en `/config`, en una frase; `undefined` si vale. */
export function problemaDeConfig(cfg: ConfigJira): string | undefined {
  // Un host limpio: `https://a.atlassian.net@otro` llevaría el token a otro.
  if (!URL_JIRA.test(cfg.url.replace(/\/+$/u, '')))
    return `La URL de Jira tiene que ser https://<instancia>.atlassian.net, y es «${cfg.url}»`
  // El token no sale en /config —es un campo sensible—: se dice dónde se pone.
  const enPlugin = '/plugin → mi-mesa → Configure'
  if (!cfg.token)
    return cfg.credenciales
      ? `Falta el token de Jira: JIRA_TOKEN en ${cfg.credenciales}, o en ${enPlugin}`
      : `Falta el token de Jira: ponlo en ${enPlugin} (no sale en /config)`
  if (!cfg.email)
    return cfg.credenciales
      ? `Falta el correo de Jira: JIRA_EMAIL en ${cfg.credenciales}, o en /config`
      : 'Falta el correo de Jira: «Jira: correo» en /config'
  if (cfg.proyectos.length === 0) return 'Falta el proyecto de Jira'
  const mala = [...cfg.proyectos, ...(cfg.enPausa ?? [])].find(p => !CLAVE_PROYECTO.test(p))
  if (mala !== undefined) return `«${mala}» no es una clave de proyecto (p. ej. ABC)`
  if (activos(cfg).length === 0)
    return 'Todos tus proyectos están en pausa: reanuda alguno en «Jira: proyectos en pausa»'
  if (cfg.team && !UUID.test(cfg.team))
    return 'El Team va por su UUID, no por su nombre: por nombre Jira contesta 0 resultados sin error'
  if (cfg.etiqueta !== undefined && !ETIQUETA.test(cfg.etiqueta))
    return `«${cfg.etiqueta}» no es una etiqueta de Jira: sin espacios ni comillas`
  if (cfg.semanaAbre !== undefined && !(Number.isInteger(cfg.semanaAbre) && cfg.semanaAbre >= 0 && cfg.semanaAbre <= 6))
    return `«${cfg.semanaAbre}» no es un día de la semana (0 domingo … 6 sábado)`
  return undefined
}

/**
 * Pide a Jira lo que hace falta y devuelve el `docs/MI-MESA.md` entero.
 *
 * Falla —en vez de escribir una mesa vacía— cuando el censo del Team sale a
 * cero: un UUID mal copiado contesta 0 sin error, y una mesa vacía se lee como
 * «has terminado». Si lo que falla es solo el pulso, la mesa sale sin él y lo
 * dice al pie.
 */
export async function generar(cliente: Cliente, cfg: ConfigJira, hoy: Date): Promise<string> {
  const problema = problemaDeConfig(cfg)
  if (problema) throw new Error(problema)
  const yo = await cliente.yo()
  const campo = cfg.team ? await cliente.campoTeam() : undefined
  if (cfg.team && campo === undefined)
    throw new Error('Esta instancia de Jira no tiene campo Team: deja el Team vacío')
  const abre = cfg.semanaAbre ?? DIA_QUE_ABRE
  const q = consultas(cfg, campo, inicioDeLaSemana(hoy, abre))
  const [miosDelTeam, abiertosDelTeam] = await Promise.all([
    cliente.buscar(q.mios, CAMPOS_MESA),
    cliente.buscar(q.abiertos, CAMPOS_PULSO),
  ])
  let mios = miosDelTeam
  let abiertos = abiertosDelTeam
  // Con Team o etiqueta, las subtareas abiertas del censo se piden además por
  // su padre (ver `buscarHijas`). Una sola consulta sirve a los abiertos y a la mesa:
  // lo tuyo se separa aquí, como el `currentUser()` de `mios`.
  if (cfg.team || cfg.etiqueta) {
    const hijas = await buscarHijas(cliente, padresConHijas(abiertosDelTeam, miosDelTeam), ' AND statusCategory != Done', CAMPOS_HIJAS)
    abiertos = unir(abiertosDelTeam, hijas)
    const tuyas = cfg.supervision
      ? hijas
      : hijas.filter(h => h.fields.assignee?.accountId === yo.accountId || h.fields.reporter?.accountId === yo.accountId)
    if (tuyas.length > 0) mios = porActualizacion(unir(miosDelTeam, tuyas))
  }
  if (cfg.team && abiertos.length === 0)
    throw new Error(`El Team ${cfg.team} no tiene ningún abierto en ${activos(cfg).join(', ')}: revisa el UUID`)
  // Lo mismo que el Team: una etiqueta mal escrita contesta 0 sin error, y una
  // mesa vacía se lee como «has terminado».
  if (cfg.etiqueta && abiertos.length === 0)
    throw new Error(`La etiqueta ${cfg.etiqueta} no tiene ningún abierto en ${activos(cfg).join(', ')}: revisa cómo se escribe`)
  // La etiqueta del censo la llevan todos: como hilo, los juntaría en uno.
  const noHilos = cfg.etiqueta ? [...new Set([...cfg.noHilos, cfg.etiqueta.toLowerCase()])] : cfg.noHilos

  const enMesa = mios.filter(i => !esEpica(i))
  const epicas = mios.length - enMesa.length
  const sinAsignar = abiertos.filter(i => !esEpica(i) && !i.fields.assignee?.accountId).length
  const grupos = agrupar(enMesa, noHilos, await pedirPadres(cliente, enMesa))

  let pulso: PulsoArmado | null = null
  let sinPulso = ''
  try {
    let [creados, cerrados] = await Promise.all([
      cliente.buscar(q.creados, CAMPOS_PULSO),
      cliente.buscar(q.cerrados, CAMPOS_PULSO),
    ])
    // Las subtareas del tramo, por su padre: el abierto o el que se creó o se
    // cerró en el tramo. Sin ellas, el pulso de un sitio que no ve el Team
    // heredado (REN) se queda sin el trabajo hoja, que es lo que cuenta.
    if (cfg.team || cfg.etiqueta) {
      const padres = padresConHijas(abiertos, creados, cerrados)
      const [hCreadas, hCerradas] = await Promise.all([
        buscarHijas(cliente, padres, ` AND created >= "${q.desde}"`, CAMPOS_PULSO),
        buscarHijas(cliente, padres, ` AND statusCategory = Done AND resolutiondate >= "${q.desde}"`, CAMPOS_PULSO),
      ])
      creados = unir(creados, hCreadas)
      cerrados = unir(cerrados, hCerradas)
    }
    pulso = armarPulso({
      creados: creados.filter(i => !esEpica(i)),
      cerrados: cerrados.filter(i => !esEpica(i)),
      abiertos: abiertos.filter(i => !esEpica(i)),
      yo: yo.accountId,
      tramo: tramoDe(hoy, abre),
    })
    if (pulso === null) sinPulso = 'a algún ticket no le llegó el tipo, y sin él no se sabe qué cuenta'
  } catch (err) {
    sinPulso = err instanceof Error ? err.message : String(err)
  }

  const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`
  const ps = activos(cfg)
  const enPausa = pausados(cfg)
  const deProyecto = `${ps.length === 1 ? 'proyecto' : 'proyectos'} ${ps.map(p => `**${p}**`).join(', ')}`
  const ambito = [deProyecto, ...(cfg.team ? [`Team \`${cfg.team}\``] : []), ...(cfg.etiqueta ? [`etiqueta \`${cfg.etiqueta}\``] : [])].join(', ')
  const sup = cfg.supervision === true
  const out: string[] = [
    '# Mi mesa de trabajo',
    '',
    `> 🤖 **Generado** por \`mi-mesa\` el ${fechaLocal(hoy)}, para **${yo.displayName || 'ti'}**, ${ambito}.`,
    '> **No se versiona** —es por persona— y **no se edita a mano**: lo reescribe la ↻ del panel.',
    `> Jira: ${cfg.url.replace(/\/+$/u, '')}`,
    ...(sup ? [MARCA_SUPERVISION] : []),
    '',
    `**${plural(enMesa.length, 'ticket')}** en **${plural(grupos.length, 'hilo')}**: ${sup ? 'todo lo abierto, de quien sea y sin asignar' : 'lo abierto que tienes asignado o creaste'}.`,
    '',
    'Columnas: `▶` ya empezado · `·` sin empezar · `🚧` bloqueado · tipo (`🐞` error · `✅` tarea · ' +
      '`📖` historia · `❔` otro) · clave · prioridad · resumen · `⛔` qué lo bloquea · `[hechas/total]` sus subtareas · ' +
      '`↑` de quién es subtarea · `+` otros hilos · `→` quién lo tiene, si no eres tú.',
    '',
    'Cada subtarea va debajo de su padre, en el hilo del padre. El padre que no es tuyo sale con `↑` en el ' +
      'sitio de la marca, solo como contexto: no cuenta como ticket.',
    '',
  ]
  for (const g of grupos) {
    out.push(`## ${g.hilo} (${g.issues.length})`, '', '```')
    for (const f of g.familias) {
      out.push(lineaDe(f.raiz, g.hilo, yo.accountId, noHilos, { fantasma: f.fantasma }))
      for (const h of f.hijas) out.push(lineaDe(h, g.hilo, yo.accountId, noHilos))
    }
    out.push('```', '')
  }
  if (pulso) out.push(...seccionDelPulso(pulso, cfg.nombres === true, abre))
  out.push(
    '## Lo que NO está aquí',
    '',
    `- **${plural(epicas, 'épica')}** ${sup ? 'abierta' : 'tuya'}${epicas === 1 ? '' : 's'}: son contenedores, nadie coge una.`,
    declaracionDeNoHilos(noHilos),
    // En supervisión los sin asignar están en la mesa: contarlos aquí diría que no.
    ...(sup
      ? []
      : [`- **${sinAsignar}** abierto${sinAsignar === 1 ? '' : 's'} sin asignar en ${cfg.etiqueta ? `la etiqueta \`${cfg.etiqueta}\`` : cfg.team ? 'el Team' : ps.length === 1 ? 'el proyecto' : 'los proyectos'}.`]),
    ...(enPausa.length
      ? [`- **${plural(enPausa.length, 'proyecto')}** en pausa, que no se consulta${enPausa.length === 1 ? '' : 'n'} ni para la mesa ni para el pulso: ${enPausa.join(', ')}.`]
      : []),
    ...(sinPulso ? [`- ⚠️ Sin pulso de la semana: ${sinPulso}.`] : []),
    '',
  )
  return out.join('\n')
}

/**
 * De dónde sale el Jira del generador (desde la 1.15.0): `/config`, el
 * fichero del repositorio y el fichero de credenciales de cada persona.
 *
 * Antes todo salía de `/config`, que es **uno para todos los repositorios** y
 * de cada persona: cada miembro del equipo tenía que escribir el proyecto y el
 * Team del repo, y además el correo y el token que ya tenía en el `jira.env`
 * del paso 0 del flujo. Ahora:
 *
 * - **Lo del repositorio** —proyectos, Team, etiquetas que no son hilo— va en
 *   un `.mi-mesa.json` versionado en su raíz. Se escribe una vez y vale para
 *   todo el equipo, y cada repo lleva el suyo: `/config` es global, y con él
 *   el proyecto de un repo se colaba en otro.
 * - **Lo de la persona** —correo y token— sale del fichero de credenciales que
 *   el repo nombra (`"credenciales": "~/.config/lanzadera/jira.env"`) y, si no
 *   lo nombra o no trae token, de `/config`. Desde la 1.19.1 el fichero manda
 *   sobre `/config`: quien tiene dos cuentas de Atlassian —una por empresa— no
 *   tenía forma de usar en un repo la que no estaba en `/config`.
 *
 * - **El sitio** (desde la 1.16.0): `"jira": "https://<sitio>.atlassian.net"`.
 *   El token es de la **cuenta** de Atlassian, no del sitio: la misma cuenta
 *   entra en su espacio y en los que la invitan, y lo que cambia de un repo a
 *   otro es el sitio, que es del repo como el proyecto.
 *
 * 🔴 **El repo no elige adónde va el token, salvo a Atlassian.** La ruta de las
 * credenciales y el sitio los elige un fichero versionado, así que quien pueda
 * commitear los elige. Un token de `/config` va a la URL de `/config`; uno del
 * fichero, a la `JIRA_URL` de ese mismo fichero; y el `jira` del repo solo
 * puede ser `https://<sitio>.atlassian.net`: mandar el token a otro sitio de
 * Atlassian es mandárselo a quien ya lo emitió, y no a un servidor del que
 * commitea. Del fichero solo se leen tres variables, como texto: no se ejecuta
 * ni se expande nada.
 */
import { diaDeLaSemana, ETIQUETA } from './generador'
import type { ConfigJira } from './generador'

/** El fichero del repositorio, en su raíz. */
export const CONFIG_REPO = '.mi-mesa.json'

/**
 * Lo tuyo en este repositorio (desde la 1.18.0), junto al `.mi-mesa.json` y
 * **sin versionar**: el mod lo apunta en `.git/info/exclude`, como el post-it.
 *
 * Existe porque el `.mi-mesa.json` es del equipo: un `"supervision": true`
 * ahí encendería el modo a todo el que haga pull, y supervisar es de una
 * persona en un repo, no del repo.
 */
export const CONFIG_LOCAL = '.mi-mesa.local.json'

/** Lo que dice el `.mi-mesa.local.json`. */
export type ConfigLocal = {
  /** Manda sobre «Modo supervisión» de `/config` en este repo. */
  supervision?: boolean
  /**
   * El ticket que Claude propuso seguir (desde la 1.24.0), para que el 👉
   * sobreviva a limpiar el contexto, a recargar el mod y a reiniciar.
   */
  siguiente?: string
  /** El hilo que fijaste arriba en este repo (desde la 1.45.0), por su nombre. */
  hilo?: string
}

/** Lo que `/config` trae del Jira, crudo y ya sin espacios. */
export type OpcionesJira = {
  url: string
  email: string
  token: string
  proyectos: string[]
  enPausa: string[]
  team: string
  noHilos: string[]
  nombres: boolean
  /** «Modo supervisión» de `/config`: el valor por defecto de todos tus repos. */
  supervision?: boolean
}

/** Lo que dice el `.mi-mesa.json` del repositorio. Todo es opcional. */
export type ConfigDeRepo = {
  proyectos?: string[]
  /** `""` es «el proyecto entero», y manda igual sobre el Team de `/config`. */
  team?: string
  noHilos?: string[]
  /** La etiqueta que hace de equipo (desde la 1.20.0): ver `ConfigJira.etiqueta`. */
  etiqueta?: string
  /** El día que abre la semana (desde la 1.20.0): ver `ConfigJira.semanaAbre`. */
  semanaAbre?: number
  /** La ruta del fichero de credenciales: `~/…`, absoluta o relativa al repo. */
  credenciales?: string
  /** El sitio de Jira del repo: solo `https://<sitio>.atlassian.net`. */
  jira?: string
}

/**
 * Un sitio de Jira Cloud, con lo que se copie detrás del navegador: ruta,
 * consulta o `:443` (`https://x.atlassian.net/jira/software/…`). Lo que sigue
 * al host tiene que empezar por `/`, `?`, `#` o el puerto: así
 * `https://x.atlassian.net.otro.io` y `https://x.atlassian.net@otro.io` no casan.
 */
const SITIO_ATLASSIAN = /^(https:\/\/[a-z0-9][a-z0-9-]*\.atlassian\.net)(?::443)?(?:[/?#].*)?$/u

/**
 * El sitio, solo `https://<sitio>.atlassian.net` en minúsculas, o `undefined`
 * si no es de Atlassian. Desde la 1.17.1 acepta la URL tal como se copia del
 * navegador y se queda con el sitio.
 */
export function sitioAtlassian(valor: string): string | undefined {
  return SITIO_ATLASSIAN.exec(valor.trim().toLowerCase())?.[1]
}

/**
 * Una URL de Jira como se usa: la de Atlassian, reducida a su sitio; otra
 * (un Jira propio), tal cual sin `/` final, y que la compruebe quien la usa.
 */
export function urlDeJira(valor: string): string {
  return sitioAtlassian(valor) ?? valor.trim().replace(/\/+$/u, '')
}

/** Lo que se lee del fichero de credenciales. */
export type Credenciales = { url?: string; email?: string; token?: string }

/** Claves de proyecto: separadas por comas o espacios, en mayúsculas y sin repetir. */
export function clavesDe(valor: unknown): string[] {
  const crudo = Array.isArray(valor) ? valor.map(String).join(',') : typeof valor === 'string' ? valor : ''
  return [...new Set(crudo.toUpperCase().split(/[\s,;]+/u).filter(Boolean))]
}

/** Etiquetas que no forman hilo, en minúsculas. */
function etiquetasDe(valor: unknown): string[] {
  const lista = Array.isArray(valor) ? valor.map(String) : typeof valor === 'string' ? valor.split(',') : []
  return lista.map(e => e.trim().toLowerCase()).filter(Boolean)
}

/** Las opciones de `/config`, leídas como las deja el motor. */
export function opcionesDe(options: Readonly<Record<string, unknown>>): OpcionesJira {
  const s = (k: string) => (typeof options[k] === 'string' ? (options[k] as string).trim() : '')
  return {
    url: urlDeJira(s('jiraUrl')),
    email: s('jiraEmail'),
    token: s('jiraToken'),
    proyectos: clavesDe(s('jiraProyecto')),
    enPausa: clavesDe(s('jiraProyectosEnPausa')),
    team: s('jiraTeam'),
    noHilos: etiquetasDe(s('etiquetasNoHilo')),
    nombres: options.carreraConNombres === true,
    supervision: options.supervision === true,
  }
}

/**
 * Lee el `.mi-mesa.local.json`. Como el del repo, uno roto se dice: callarlo
 * te dejaría en el modo que no elegiste sin saber por qué.
 */
export function leerConfigLocal(texto: string): ConfigLocal {
  let j: unknown
  try {
    j = JSON.parse(texto)
  } catch {
    throw new Error(`${CONFIG_LOCAL} no es JSON válido`)
  }
  if (typeof j !== 'object' || j === null || Array.isArray(j)) throw new Error(`${CONFIG_LOCAL} tiene que ser un objeto`)
  const o = j as Record<string, unknown>
  // La marca del siguiente la escribe el mod y no la elige nadie: una rara se
  // ignora en vez de romper la configuración de Jira por ella.
  const siguiente = typeof o.siguiente === 'string' && CLAVE_SIGUIENTE.test(o.siguiente) ? { siguiente: o.siguiente } : {}
  // Con el hilo, lo mismo: uno raro se ignora.
  const hilo = typeof o.hilo === 'string' && NOMBRE_HILO.test(o.hilo) ? { hilo: o.hilo } : {}
  if (o.supervision === undefined) return { ...siguiente, ...hilo }
  if (typeof o.supervision !== 'boolean')
    throw new Error(`«supervision» de ${CONFIG_LOCAL} tiene que ser true o false, y es «${String(o.supervision)}»`)
  return { supervision: o.supervision, ...siguiente, ...hilo }
}

/** Una clave de Jira, como las escribe el generador: `LAN-3243`, `MY_P-2`. */
const CLAVE_SIGUIENTE = /^[A-Z][A-Z0-9_]*-\d+$/u

/** El nombre de un hilo: una línea sin caracteres de control, que se pinta en el panel. */
const NOMBRE_HILO = /^[^\p{Cc}]{1,255}$/u

/**
 * El `.mi-mesa.local.json` con el modo puesto (`undefined`: quitarlo y que
 * mande `/config`), sin perder lo demás que lleve.
 */
export function conSupervision(texto: string | undefined, valor: boolean | undefined): string {
  return conCampo(texto, 'supervision', valor)
}

/**
 * El `.mi-mesa.local.json` con el ticket que sigue puesto (`undefined`:
 * quitarlo), sin perder lo demás que lleve.
 */
export function conSiguiente(texto: string | undefined, clave: string | undefined): string {
  return conCampo(texto, 'siguiente', clave)
}

/** El `.mi-mesa.local.json` con el hilo fijado (`undefined`: soltarlo), sin perder lo demás. */
export function conHilo(texto: string | undefined, hilo: string | undefined): string {
  return conCampo(texto, 'hilo', hilo)
}

/** El `.mi-mesa.local.json` con un campo puesto o quitado, y lo demás intacto. */
function conCampo(texto: string | undefined, campo: string, valor: unknown): string {
  let o: Record<string, unknown> = {}
  try {
    const j = texto ? (JSON.parse(texto) as unknown) : {}
    if (typeof j === 'object' && j !== null && !Array.isArray(j)) o = j as Record<string, unknown>
  } catch {
    // Uno roto se rehace: lo que hay ahí lo guarda el mod, no alguien a mano.
  }
  const resto = { ...o }
  delete resto[campo]
  return `${JSON.stringify(valor === undefined ? resto : { ...resto, [campo]: valor }, null, 2)}\n`
}

/**
 * Lee el `.mi-mesa.json`. Un fichero que no es JSON, o que no es un objeto,
 * es un error que se dice —con el nombre del fichero— y no un repo sin
 * configuración: callarlo dejaría a todo el equipo preguntándose por qué la
 * `↻` vuelve a pedir el proyecto.
 */
export function leerConfigDeRepo(texto: string): ConfigDeRepo {
  let j: unknown
  try {
    j = JSON.parse(texto)
  } catch {
    throw new Error(`${CONFIG_REPO} no es JSON válido`)
  }
  if (typeof j !== 'object' || j === null || Array.isArray(j)) throw new Error(`${CONFIG_REPO} tiene que ser un objeto`)
  const o = j as Record<string, unknown>
  const out: ConfigDeRepo = {}
  const proyectos = clavesDe(o.proyectos)
  if (proyectos.length) out.proyectos = proyectos
  if (typeof o.team === 'string') out.team = o.team.trim()
  const noHilos = etiquetasDe(o.etiquetasNoHilo)
  if (noHilos.length) out.noHilos = noHilos
  if (o.etiqueta !== undefined) {
    // Una que no vale se dice: callarla sacaría la mesa de todos los repos.
    const e = typeof o.etiqueta === 'string' ? o.etiqueta.trim() : ''
    if (!ETIQUETA.test(e)) throw new Error(`«etiqueta» de ${CONFIG_REPO} tiene que ser una etiqueta de Jira, sin espacios ni comillas, y es «${String(o.etiqueta)}»`)
    out.etiqueta = e
  }
  if (o.semanaAbre !== undefined) {
    // Uno que no es un día se dice: callarlo contaría otro tramo sin que nadie lo note.
    const dia = typeof o.semanaAbre === 'string' ? diaDeLaSemana(o.semanaAbre) : undefined
    if (dia === undefined) throw new Error(`«semanaAbre» de ${CONFIG_REPO} tiene que ser un día de la semana («lunes», «martes»…), y es «${String(o.semanaAbre)}»`)
    out.semanaAbre = dia
  }
  if (typeof o.credenciales === 'string' && o.credenciales.trim()) out.credenciales = o.credenciales.trim()
  if (o.jira !== undefined) {
    // Un sitio que no vale se dice, y no se genera: callarlo y usar el de
    // /config pintaría la mesa de otro Jira sin que nadie lo note.
    const sitio = typeof o.jira === 'string' ? sitioAtlassian(o.jira) : undefined
    if (!sitio) throw new Error(`«jira» de ${CONFIG_REPO} tiene que ser https://<sitio>.atlassian.net, y es «${String(o.jira)}»`)
    out.jira = sitio
  }
  return out
}

/**
 * Lee `JIRA_URL`, `JIRA_EMAIL` y `JIRA_TOKEN` (o `JIRA_API_TOKEN`) de un
 * fichero de variables, con o sin `export` y con o sin comillas.
 *
 * Como texto y nada más: no se ejecuta con `source` ni se expande `$X`. Un
 * `jira.env` es un fichero de shell, y ejecutarlo para leerlo correría lo que
 * hubiera dentro.
 */
export function leerCredenciales(texto: string): Credenciales {
  const v: Record<string, string> = {}
  for (const raw of texto.split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)=(.*)$/u.exec(raw)
    if (!m) continue
    let valor = (m[2] ?? '').trim()
    const q = valor[0]
    if ((q === '"' || q === "'") && valor.endsWith(q) && valor.length >= 2) valor = valor.slice(1, -1)
    else valor = valor.replace(/\s+#.*$/u, '')
    v[m[1] ?? ''] = valor
  }
  const token = v.JIRA_TOKEN || v.JIRA_API_TOKEN
  return {
    ...(v.JIRA_URL ? { url: urlDeJira(v.JIRA_URL) } : {}),
    ...(v.JIRA_EMAIL ? { email: v.JIRA_EMAIL } : {}),
    ...(token ? { token } : {}),
  }
}

/**
 * La ruta absoluta del fichero de credenciales; `undefined` si no vale o no
 * se puede saber.
 *
 * 🔴 **Solo `~/…`**, y sin `..`: las credenciales son de cada persona y viven
 * en su carpeta personal. Una ruta absoluta dejaba al repo leer cualquier cosa
 * de la máquina —`/dev/zero`, un fichero de otro programa— y una relativa
 * leer un fichero del propio repo, con la URL y el token que el repo quisiera.
 * Que además no caiga dentro del repo lo comprueba quien lo lee, con la ruta
 * real.
 */
export function rutaDeCredenciales(ruta: string, home: string | undefined): string | undefined {
  if (!ruta.startsWith('~/') || ruta.split('/').includes('..') || !home) return undefined
  return `${home.replace(/\/+$/u, '')}${ruta.slice(1)}`
}

/**
 * Junta las tres fuentes en lo que usa el generador; `undefined` si no hay
 * con qué activarlo (sin URL o sin proyecto), que es «la `↻` corre el guion».
 *
 * - Proyectos y Team: **los del repo mandan** sobre `/config`, que es global.
 * - Etiquetas que no son hilo: las de los dos.
 * - Pausa y carrera con nombres: de `/config`, que son de cada persona.
 * - Supervisión (1.18.0): la del `.mi-mesa.local.json` y, si no dice, la de
 *   `/config`. Nunca del `.mi-mesa.json`, que es del equipo.
 * - Credenciales: si el repo nombra un fichero y trae token, el del fichero
 *   con **su** URL —o la de `/config` si el fichero no trae— y su correo
 *   (1.19.1: antes mandaba `/config`, y el token de una cuenta iba al sitio de
 *   la otra, que contesta 401). Si no, el token de `/config` con su URL —y su
 *   correo, o si no el del fichero—.
 * - Sitio: el `jira` del repo, si lo dice, manda sobre las dos URL. Solo
 *   puede ser de Atlassian, y el token es de la cuenta: vale en todos sus
 *   sitios. Nunca un token a una URL que no sea de Atlassian elegida por el
 *   repo.
 */
export function combinarJira(
  p: OpcionesJira,
  repo?: ConfigDeRepo,
  cred?: Credenciales,
  local?: ConfigLocal,
): ConfigJira | undefined {
  const proyectos = repo?.proyectos?.length ? repo.proyectos : p.proyectos
  let url = p.url
  let email = p.email
  let token = p.token
  // De dónde salen, para que los mensajes manden a mirar al sitio bueno.
  let origenCredenciales = '/config'
  // El fichero que el repo nombra manda: es la cuenta que este repo usa. El
  // token sigue yendo solo a la URL de su propio fichero (o al sitio de
  // Atlassian del repo), y el de /config no viaja a ninguna parte.
  const delFichero = Boolean(cred?.token) && (Boolean(repo?.credenciales) || !token)
  if (delFichero && cred?.token) {
    token = cred.token
    origenCredenciales = repo?.credenciales ?? 'el fichero de credenciales'
    url = cred.url || p.url
    // Con la URL del fichero, el correo también: el de `/config` no viaja a una
    // instancia que no eligió quien lo puso.
    email = cred.url ? (cred.email ?? '') : cred.email || p.email
  } else if (token) {
    // El token de /config va a la URL de /config. El correo sí puede salir del
    // fichero: no es secreto, y uno ajeno solo haría que Jira diga 401.
    email = p.email || cred?.email || ''
  } else {
    url = p.url || cred?.url || ''
    email = p.email || cred?.email || ''
  }
  // Se vuelve a mirar aquí y no solo al leer el fichero: quien llame con un
  // ConfigDeRepo armado a mano tampoco puede mandar el token fuera de Atlassian.
  const sitio = repo?.jira ? sitioAtlassian(repo.jira) : undefined
  if (sitio) url = sitio
  if (!url || proyectos.length === 0) return undefined
  const supervision = local?.supervision ?? p.supervision === true
  return {
    url,
    email,
    token,
    proyectos,
    enPausa: p.enPausa,
    team: repo?.team !== undefined ? repo.team : p.team,
    noHilos: [...new Set([...(repo?.noHilos ?? []), ...p.noHilos])],
    ...(repo?.etiqueta ? { etiqueta: repo.etiqueta } : {}),
    ...(repo?.semanaAbre !== undefined ? { semanaAbre: repo.semanaAbre } : {}),
    nombres: p.nombres,
    origen: repo?.proyectos?.length ? 'repo' : 'config',
    origenCredenciales,
    ...(repo?.credenciales ? { credenciales: repo.credenciales } : {}),
    ...(supervision ? { supervision: true } : {}),
  }
}

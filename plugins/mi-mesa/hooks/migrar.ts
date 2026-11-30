/**
 * Pasar un repo del guion de la mesa al generador del mod (desde la 1.17.0).
 *
 * Un repo que se bajó el mod cuando la mesa la escribía un guion copiado
 * —`scripts/qa/listar-mi-mesa.js`, `tool/listar_mi_mesa.dart`— lo sigue
 * corriendo después de actualizar: la ↻ y la herramienta `mesa` usan el guion
 * mientras el repo no tenga `.mi-mesa.json`, y el guion no se actualiza con el
 * mod. Nada le decía a nadie que había otra cosa, ni qué escribir.
 *
 * Aquí está lo que se puede decidir sin disco ni red: qué proyectos, qué Team
 * y qué `.mi-mesa.json` sale de lo que se averiguó, y qué le queda por hacer a
 * Claude en el repo, que es distinto en cada uno.
 */
import { CONFIG_REPO } from './config'

/** Las claves de proyecto de unas claves de ticket, de la más usada a la menos. */
export function proyectosDe(claves: readonly string[]): string[] {
  const n = new Map<string, number>()
  for (const k of claves) {
    const m = /^([A-Z][A-Z0-9_]*)-\d+$/u.exec(k)
    if (m?.[1]) n.set(m[1], (n.get(m[1]) ?? 0) + 1)
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p)
}

/**
 * Las rutas de ficheros de credenciales que nombra el código de un guion, como
 * `~/…` (desde la 1.17.2).
 *
 * El guion de la mesa ya sabía de dónde sacar el token —un `.env` de jira-lite,
 * un `jira.env`—, y `migrar` lo buscaba solo en `~/.config/*\/jira.env`: quien
 * lo tenía en otro sitio se quedaba sin migrar. Se lee el código como texto,
 * sin ejecutarlo: los literales que acaban en `.env`. Uno relativo cuenta como
 * de la carpeta personal solo si el guion la nombra (`homedir()`, `HOME`).
 * Lo que salga se comprueba después como cualquier fichero de credenciales.
 */
export function rutasDeCredencialesEn(codigo: string, casa: string): string[] {
  const base = casa.replace(/\/+$/u, '')
  const usaCasa = /homedir\s*\(|\bHOME\b|['"`]~\//u.test(codigo)
  const rutas: string[] = []
  for (const m of codigo.matchAll(/['"`]([^'"`\n$]*\.env)['"`]/gu)) {
    const lit = (m[1] ?? '').trim()
    let ruta: string | undefined
    if (lit.startsWith('~/')) ruta = lit
    else if (lit.startsWith(`${base}/`)) ruta = `~${lit.slice(base.length)}`
    else if (!lit.startsWith('/') && !lit.startsWith('.') && usaCasa) ruta = `~/${lit.replace(/^\/+/u, '')}`
    if (ruta && !ruta.split('/').includes('..') && !rutas.includes(ruta)) rutas.push(ruta)
  }
  return rutas
}

/** Un Team de Jira tal como viene en el campo: `{ id, name }` (o `title`). */
function teamDeValor(v: unknown): { id: string; nombre?: string } | undefined {
  if (typeof v === 'string' && v) return { id: v }
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as { id?: unknown; name?: unknown; title?: unknown }
  if (typeof o.id !== 'string' || !o.id) return undefined
  const nombre = typeof o.name === 'string' ? o.name : typeof o.title === 'string' ? o.title : undefined
  return { id: o.id, ...(nombre ? { nombre } : {}) }
}

/** El Team que más se repite en tus tickets, y cuántos hay de otros. */
export type TeamVisto = { id: string; nombre?: string; suyos: number; total: number; distintos: number }

/**
 * El Team de tus tickets abiertos: el que más se repite. `undefined` si
 * ninguno lleva Team. `total` cuenta los que llevan alguno, y `distintos`
 * cuántos Teams salen: con más de uno, la elección se dice, porque quien
 * trabaja para dos equipos puede querer el otro.
 */
export function teamDe(valores: readonly unknown[]): TeamVisto | undefined {
  const n = new Map<string, { nombre?: string; suyos: number }>()
  let total = 0
  for (const v of valores) {
    const t = teamDeValor(v)
    if (!t) continue
    total++
    const prev = n.get(t.id)
    n.set(t.id, { ...(t.nombre ? { nombre: t.nombre } : prev?.nombre ? { nombre: prev.nombre } : {}), suyos: (prev?.suyos ?? 0) + 1 })
  }
  const [id, mas] = [...n.entries()].sort((a, b) => b[1].suyos - a[1].suyos)[0] ?? []
  if (!id || !mas) return undefined
  return { id, ...(mas.nombre ? { nombre: mas.nombre } : {}), suyos: mas.suyos, total, distintos: n.size }
}

/** Lo que se sabe para proponer el fichero. */
export type Datos = {
  proyectos: string[]
  /** El sitio, ya comprobado que es de Atlassian. */
  sitio?: string
  /** El Team elegido a mano, o `""` para el proyecto entero. */
  team?: string
  /** El Team visto en Jira, si se pudo mirar. */
  visto?: TeamVisto
  /** Por qué no se miró el Team en Jira, si no se miró. */
  sinTeam?: string
  /** Un fichero de credenciales de tu carpeta con la URL de ese sitio. */
  credenciales?: string
  /** Los proyectos salieron de las claves de la mesa, no los dijo nadie. */
  deducidos?: boolean
}

/** Con más proyectos que estos deducidos de la mesa, se avisa: el guion viejo listaba todos. */
const MUCHOS = 3

/** El `.mi-mesa.json` propuesto, en el orden en que se lee, y lo que conviene saber. */
export function propuesta(d: Datos): { config: Record<string, unknown>; notas: string[] } {
  const notas: string[] = []
  let team = d.team
  if (team === undefined) {
    if (d.visto) {
      team = d.visto.id
      const quien = d.visto.nombre ? `«${d.visto.nombre}»` : d.visto.id
      if (d.visto.distintos > 1)
        notas.push(`Tus tickets son de ${d.visto.distintos} Teams: elegí ${quien} (${d.visto.suyos} de ${d.visto.total}). Si es otro, cambia "team".`)
    } else {
      team = ''
      notas.push(
        d.sinTeam
          ? `Sin Team: ${d.sinTeam}. Con "team": "" la mesa es del proyecto entero; pon el UUID si el proyecto lo comparten varios equipos.`
          : 'Ninguno de tus tickets lleva Team: la mesa es del proyecto entero ("team": "").',
      )
    }
  }
  if (d.deducidos && d.proyectos.length > MUCHOS)
    notas.push(`Son ${d.proyectos.length} proyectos, sacados de las claves de tu mesa: deja solo los de este repo.`)
  if (!d.sitio) notas.push('No sé el sitio de Jira: añade "jira": "https://<sitio>.atlassian.net".')
  const config: Record<string, unknown> = { proyectos: d.proyectos, team }
  if (d.sitio) config.jira = d.sitio
  if (d.credenciales) config.credenciales = d.credenciales
  return { config, notas }
}

/** El fichero tal como se escribe: JSON con sangría y salto final. */
export function textoDe(config: Record<string, unknown>): string {
  return `${JSON.stringify(config, null, 2)}\n`
}

/**
 * Lo que le queda a Claude en el repo después de escribir el `.mi-mesa.json`.
 *
 * El mod no lo hace: son ficheros versionados del repo de otra persona —su
 * guion, su flujo, sus hooks—, y cada repo los tiene distintos. Se le dice a
 * Claude qué buscar y que lo haga en una rama con el visto bueno de quien lo
 * usa, como cualquier otro cambio.
 */
export function pendientes(guion: string | undefined): string {
  const g = guion ?? 'el guion de la mesa (scripts/qa/listar-mi-mesa.js o tool/listar_mi_mesa.dart)'
  return [
    'Queda, en una rama y con el visto bueno del usuario:',
    `1) versionar ${CONFIG_REPO};`,
    `2) buscar quién manda correr ${g} —CLAUDE.md, docs del flujo, hooks de .claude/settings*.json— y cambiarlo por la herramienta mesa de mi-mesa;`,
    `3) que ${g} no pise la mesa: borrarlo, o que no escriba si existe ${CONFIG_REPO}.`,
  ].join(' ')
}

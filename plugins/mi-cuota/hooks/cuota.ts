import type { Cuota, Modo, Ritmo } from '../types'

const DIA_MS = 24 * 60 * 60 * 1000
const SEMANA_MS = 7 * DIA_MS
/** Dos reinicios a menos de esto son el mismo: la hora puede bailar un poco entre respuestas. */
const MISMA_SEMANA_MS = 12 * 60 * 60 * 1000
/** Puntos de diferencia que todavía cuentan como ir parejo: la cifra se mueve de punto en punto. */
const MARGEN = 1

/** Una cifra de Claude Code: el % usado de la semana y cuándo se reinicia. */
export type Lectura = { pct: number; reset: number }

/** Lo que se guarda entre sesiones. */
export type Registro = Lectura & {
  /** El día al que pertenece `base`, `2026-12-19`. */
  dia: string
  /** El % con el que empezó ese día; `null` si no se sabe. */
  base: number | null
}

const medianoche = (ms: number, dias = 0): number => {
  const d = new Date(ms)
  // Con el constructor y no sumando 24 h: hay días de 23 y de 25.
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias).getTime()
}

const diaDe = (ms: number): string => {
  const d = new Date(ms)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')
}

/** Lo guardado, o `undefined` si no tiene la forma que se espera. */
export function leerRegistro(v: unknown): Registro | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const { pct, reset, dia, base } = v as Record<string, unknown>
  if (!Number.isFinite(pct) || !Number.isFinite(reset) || typeof dia !== 'string') return undefined
  if (base !== null && !Number.isFinite(base)) return undefined
  return { pct, reset, dia, base } as Registro
}

/**
 * Pone el registro al día con el reloj y, si la hay, con una cifra nueva.
 *
 * `primera` es la primera cifra que ve esta carga del mod. Puede ser vieja —una
 * recarga con la sesión parada—, así que no baja lo que ya apuntó otra sesión.
 * Las siguientes solo llegan cuando cambian, y ahí una bajada es de verdad.
 */
export function anotar(
  antes: Registro | undefined,
  lectura: Lectura | undefined,
  ahora: number,
  primera = false,
): Registro | undefined {
  const dia = diaDe(ahora)
  // Al cambiar de día, lo último que se vio es con lo que empieza el nuevo.
  const hoy = antes && antes.dia !== dia ? { ...antes, dia, base: antes.pct } : antes
  if (!lectura || lectura.reset <= ahora) return hoy

  if (!hoy) {
    const empezoHoy = lectura.reset - SEMANA_MS >= medianoche(ahora)
    return { ...lectura, dia, base: empezoHoy ? 0 : null }
  }
  const salto = lectura.reset - hoy.reset
  if (salto >= MISMA_SEMANA_MS) return { ...lectura, dia, base: 0 }
  if (salto <= -MISMA_SEMANA_MS) return hoy
  if (primera && lectura.pct < hoy.pct) return hoy
  return { ...lectura, dia, base: hoy.base === null ? null : Math.min(hoy.base, lectura.pct) }
}

const ritmoDe = (llevas: number, toca: number): Ritmo =>
  llevas - toca > MARGEN ? 'arriba' : toca - llevas > MARGEN ? 'abajo' : 'parejo'

/**
 * En las últimas 24 horas, lo que queda y cuándo se pierde. El tope de hoy
 * aparta algo para mañana desde las 00:00, y quien no trabaja de madrugada no
 * llega a gastarlo: aquí se dice el total.
 */
export function avisoDe(r: Lectura, ahora: number): string | null {
  if (r.reset - ahora > DIA_MS) return null
  // Al minuto: la hora baila unos segundos, y 10:59:59 se leería como las 10:59.
  const reset = Math.round(r.reset / 60_000) * 60_000
  const d = new Date(reset)
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  const cuando = `se reinicia ${diaDe(reset) === diaDe(ahora) ? 'hoy' : 'mañana'} ${hora}`
  const quedan = Math.max(0, 100 - r.pct)
  return quedan > 0 ? `te quedan ${cifra(quedan)} · ${cuando}` : cuando
}

/**
 * Cuánto llevas hoy contra cuánto tocaría a esta hora.
 *
 * El tope de hoy es lo que falta para que, al acabar el día, la semana vaya
 * pareja: 100/7 si ayer cerraste justo, más si te sobró y menos si te pasaste.
 * Ese tope se reparte igual entre las horas del día. El día en que se reinicia
 * la cuota queda partido, y a cada trozo le toca solo su parte.
 *
 * Con `modo` en `semana`, o si no se sabe con cuánto empezó el día, compara la
 * semana entera.
 */
export function calcular(r: Registro | undefined, ahora: number, modo: Modo = 'hoy'): Cuota | null {
  if (!r) return null
  if (r.reset <= ahora) return { tipo: 'reiniciada' }

  const inicio = r.reset - SEMANA_MS
  const parejo = (t: number): number => (100 * (t - inicio)) / SEMANA_MS
  const aviso = avisoDe(r, ahora)
  if (r.base === null || modo === 'semana') {
    const toca = parejo(ahora)
    const ritmo = r.pct >= 100 ? 'agotado' : ritmoDe(r.pct, toca)
    return { tipo: 'semana', toca, semana: r.pct, ritmo, aviso, hayHoy: r.base !== null }
  }

  const desde = Math.max(medianoche(ahora), inicio)
  const hasta = Math.min(medianoche(ahora, 1), r.reset)
  const tope = Math.max(0, parejo(hasta) - r.base)
  const toca = (tope * (ahora - desde)) / (hasta - desde)
  const llevas = r.pct - r.base
  const ritmo = llevas >= tope || r.pct >= 100 ? 'agotado' : ritmoDe(llevas, toca)
  return { tipo: 'hoy', llevas, toca, tope, semana: r.pct, ritmo, aviso }
}

const DICHO: Record<Ritmo, string> = {
  abajo: '🔥 métele galleta',
  parejo: '👌 vas parejo',
  arriba: '😌 relájate',
  agotado: '🛑 ya usaste lo de hoy',
}

const cifra = (n: number): string => n.toFixed(1)

/** Los tres trozos de la barra: lo usado, lo libre y la raya `│` de lo que tocaría. */
export type Trozo = { texto: string; es: 'usado' | 'libre' | 'raya' }

export function barra(llevas: number, toca: number, tope: number, ancho: number): Trozo[] {
  const celda = (n: number): number => (tope <= 0 ? ancho : Math.min(ancho, Math.max(0, Math.round((n / tope) * ancho))))
  const usado = celda(llevas)
  const raya = Math.min(ancho - 1, celda(toca))
  const trozos: Trozo[] = []
  for (let i = 0; i < ancho; i++) {
    const es = i === raya ? 'raya' : i < usado ? 'usado' : 'libre'
    const texto = es === 'raya' ? '│' : es === 'usado' ? '█' : '░'
    const ultimo = trozos.at(-1)
    if (ultimo?.es === es) ultimo.texto += texto
    else trozos.push({ texto, es })
  }
  return trozos
}

/** La fila: rótulo, barra y los textos que caben en `columnas`, de más a menos importante. */
export function fila(
  c: Cuota,
  columnas: number,
): { rotulo: string; alterna: boolean; barra: Trozo[]; texto: string } {
  if (c.tipo === 'reiniciada')
    return { rotulo: 'CUOTA', alterna: false, barra: [], texto: 'semana nueva: la cifra sale con la próxima respuesta de Claude' }

  const esHoy = c.tipo === 'hoy'
  const llevas = esHoy ? c.llevas : c.semana
  const tope = esHoy ? c.tope : 100
  // La flecha dice que se puede pulsar; sin lo de hoy no hay a qué cambiar.
  const alterna = esHoy || c.hayHoy
  const rotulo = (esHoy ? 'HOY' : 'SEMANA') + (alterna ? ' ⇄' : '')
  const dicho = !esHoy && c.ritmo === 'agotado' ? '🛑 se acabó la semana' : DICHO[c.ritmo]
  const ancho = columnas >= 60 ? 20 : 10
  const partes = [
    `${cifra(llevas)} de ${cifra(tope)}`,
    dicho,
    ...(c.aviso ? [c.aviso] : []),
    `a esta hora tocan ${cifra(c.toca)}`,
    ...(esHoy ? [`semana ${cifra(c.semana)}%`] : []),
  ]
  // Una columna de más por el emoji, que ocupa dos y en algunos cuenta una.
  let libre = columnas - rotulo.length - ancho - 3
  const caben: string[] = []
  for (const p of partes) {
    libre -= p.length + (caben.length ? 3 : 0)
    // Al primero que no cabe se acaba: uno menos importante no se cuela detrás.
    if (libre < 0) break
    caben.push(p)
  }
  return { rotulo, alterna, barra: barra(llevas, c.toca, tope, ancho), texto: caben.join(' · ') }
}

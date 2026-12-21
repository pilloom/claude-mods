import { expect, mock, test } from 'claude-code/testing'

import { anotar, avisoDe, barra, calcular, fila, leerRegistro } from './cuota'
import type { Registro } from './cuota'

const DIA = 24 * 60 * 60 * 1000
/** La semana va del lunes 14 a las 00:00 al lunes 21 a las 00:00. */
const RESET = new Date(2026, 11, 21).getTime()
const a = (dia: number, hora = 0, min = 0): number => new Date(2026, 11, dia, hora, min).getTime()
const reg = (r: Partial<Registro> = {}): Registro => ({ pct: 0, reset: RESET, dia: '2026-12-14', base: 0, ...r })

const redondo = (n: number): number => Math.round(n * 1e5) / 1e5

function hoy(r: Registro, ahora: number) {
  const c = calcular(r, ahora)
  if (c?.tipo !== 'hoy') throw new Error(`se esperaba hoy y salió ${c?.tipo}`)
  return c
}

test('el primer día el tope es 100/7 y a mediodía toca la mitad', () => {
  const c = hoy(reg({ pct: 5 }), a(14, 12))
  expect(redondo(c.tope)).toBe(redondo(100 / 7))
  expect(redondo(c.toca)).toBe(redondo(50 / 7))
  expect(c.ritmo).toBe('abajo')
})

test('lo que sobró ayer se suma al tope de hoy, y lo que se pasó se resta', () => {
  expect(redondo(hoy(reg({ dia: '2026-12-15', base: 10, pct: 10 }), a(15, 1)).tope)).toBe(redondo(200 / 7 - 10))
  expect(redondo(hoy(reg({ dia: '2026-12-15', base: 20, pct: 20 }), a(15, 1)).tope)).toBe(redondo(200 / 7 - 20))
})

test('el ritmo: parejo con un punto de margen, arriba, y agotado al llegar al tope', () => {
  expect(hoy(reg({ pct: 7.5 }), a(14, 12)).ritmo).toBe('parejo')
  expect(hoy(reg({ pct: 10 }), a(14, 12)).ritmo).toBe('arriba')
  expect(hoy(reg({ pct: 15 }), a(14, 12)).ritmo).toBe('agotado')
  // Tan pasado de días anteriores que hoy no queda nada.
  const c = hoy(reg({ dia: '2026-12-15', base: 60, pct: 60 }), a(15, 12))
  expect(c.tope).toBe(0)
  expect(c.ritmo).toBe('agotado')
})

test('si la semana se reinicia a las 15:00, ese día queda partido', () => {
  const reset = a(21, 15)
  // Antes del reinicio se puede llegar a 100; después empieza otra, con 9 horas.
  expect(redondo(hoy(reg({ reset, dia: '2026-12-21', base: 90, pct: 92 }), a(21, 10)).tope)).toBe(redondo(10))
  const despues = hoy(reg({ reset: reset + 7 * DIA, dia: '2026-12-21', pct: 1 }), a(21, 16))
  expect(redondo(despues.tope)).toBe(redondo((100 / 7) * (9 / 24)))
})

test('al cambiar de día, la base es lo último que se vio', () => {
  const r = anotar(reg({ pct: 12 }), undefined, a(15, 0, 1))
  expect(r).toEqual(reg({ pct: 12, dia: '2026-12-15', base: 12 }))
  expect(anotar(r, { pct: 14, reset: RESET }, a(15, 9))).toEqual(reg({ pct: 14, dia: '2026-12-15', base: 12 }))
})

test('el primer día con el mod no inventa lo de hoy: compara la semana', () => {
  const r = anotar(undefined, { pct: 40, reset: RESET }, a(16, 12))
  expect(r?.base).toBeNull()
  const c = calcular(r, a(16, 12))
  expect(c?.tipo).toBe('semana')
  // Al día siguiente ya se sabe con cuánto empezó.
  expect(anotar(r, undefined, a(17, 1))?.base).toBe(40)
})

test('una semana nueva empieza de cero, y la cifra de la vieja ya no entra', () => {
  const nueva = anotar(reg({ pct: 90 }), { pct: 2, reset: RESET + 7 * DIA }, a(21, 9))
  expect(nueva).toEqual({ pct: 2, reset: RESET + 7 * DIA, dia: '2026-12-21', base: 0 })
  expect(anotar(nueva, { pct: 90, reset: RESET }, a(21, 10))).toEqual(nueva)
  expect(calcular(reg({ pct: 90 }), a(21, 9))).toEqual({ tipo: 'reiniciada' })
})

test('la primera cifra de una carga no baja lo guardado; una bajada posterior sí', () => {
  const antes = reg({ pct: 12, base: 5 })
  expect(anotar(antes, { pct: 8, reset: RESET }, a(14, 12), true)).toEqual(antes)
  expect(anotar(antes, { pct: 0, reset: RESET }, a(14, 12))).toEqual(reg({ pct: 0, base: 0 }))
})

test('lo guardado con otra forma se descarta', () => {
  expect(leerRegistro({ pct: '3' })).toBeUndefined()
  expect(leerRegistro(null)).toBeUndefined()
  expect(leerRegistro(reg())).toEqual(reg())
})

test('la barra marca lo usado y, con la raya, lo que tocaría', () => {
  const pinta = (...n: [number, number, number, number]) => barra(...n).map(t => t.texto).join('')
  expect(pinta(3, 7, 10, 10)).toBe('███░░░░│░░')
  expect(pinta(7, 3, 10, 10)).toBe('███│███░░░')
  expect(pinta(30, 10, 10, 10)).toBe('█████████│')
  expect(pinta(1, 0, 0, 10)).toBe('█████████│')
})

test('en estrecho se queda con lo importante', () => {
  const c = hoy(reg({ pct: 5 }), a(14, 12))
  expect(fila(c, 120).texto).toBe('5.0 de 14.3 · 🔥 métele galleta · a esta hora tocan 7.1 · semana 5.0%')
  expect(fila(c, 45).texto).toBe('5.0 de 14.3')
  expect(fila(c, 50).texto).toBe('5.0 de 14.3 · 🔥 métele galleta')
})

test('en las últimas 24 horas avisa de lo que queda y de cuándo se reinicia', () => {
  const reset = a(22, 11)
  expect(avisoDe({ pct: 67, reset }, a(21, 10, 59))).toBeNull()
  expect(avisoDe({ pct: 67, reset }, a(21, 15))).toBe('te quedan 33.0 · se reinicia mañana 11:00')
  expect(avisoDe({ pct: 67, reset }, a(22, 9))).toBe('te quedan 33.0 · se reinicia hoy 11:00')
  // La hora puede llegar unos milisegundos antes, y sin cuota no hay «te quedan 0».
  expect(avisoDe({ pct: 100, reset: reset - 400 }, a(22, 9))).toBe('se reinicia hoy 11:00')
  const c = hoy(reg({ reset, dia: '2026-12-21', base: 63, pct: 67 }), a(21, 15))
  expect(fila(c, 160).texto).toBe(
    '4.0 de 30.5 · 🔥 métele galleta · te quedan 33.0 · se reinicia mañana 11:00 · a esta hora tocan 19.0 · semana 67.0%',
  )
})

test('en modo semana compara la semana entera, y solo se alterna si se sabe lo de hoy', () => {
  const r = reg({ dia: '2026-12-15', base: 10, pct: 12 })
  const c = calcular(r, a(15, 12), 'semana')!
  expect(fila(c, 120)).toMatchObject({ rotulo: 'SEMANA ⇄', alterna: true })
  expect(fila(c, 120).texto).toBe('12.0 de 100.0 · 🔥 métele galleta · a esta hora tocan 21.4')
  expect(fila(calcular({ ...r, base: null }, a(15, 12))!, 120)).toMatchObject({ rotulo: 'SEMANA', alterna: false })
})

const BANDA = {
  plugin: 'mi-cuota',
  component: 'AbovePrompt',
  requestId: 'mi-cuota',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 120, view: {} },
} as const

test('la fila sale con la cifra de Claude Code y avanza con el reloj', async ($, on) => {
  const clock = mock.clock(on, { now: a(14, 12) })
  mock.store(on, { registro: reg({ pct: 4 }) })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: {},
      rateLimits: [{ kind: 'seven_day', percentUsed: 5, resetsAt: new Date(RESET).toISOString() }],
    } as never,
  }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BANDA, surface } as never)
    expect(await ui.find({ type: 'Text', text: /5\.0 de 14\.3 · 🔥 métele galleta · a esta hora tocan 7\.1/ })).toBeDefined()
    await ui.unmount()
  }
  await clock.advance(6 * 60 * 60 * 1000)
  const ui = await $.ui.mount({ ...BANDA, surface: 'terminal' } as never)
  expect(await ui.find({ type: 'Text', text: /a esta hora tocan 10\.7/ })).toBeDefined()
  await ui.unmount()
})

test('pulsar el rótulo alterna entre hoy y la semana, y se guarda', async ($, on) => {
  mock.clock(on, { now: a(14, 12) })
  mock.store(on, { registro: reg({ pct: 4 }) })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } as never }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BANDA, surface: 'terminal' } as never)
  expect(await ui.find({ type: 'Text', text: /^HOY ⇄$/ })).toBeDefined()
  await ui.press({ key: 'alternar' })
  expect(await ui.find({ type: 'Text', text: /^SEMANA ⇄$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /4\.0 de 100\.0/ })).toBeDefined()
  // Al arrancar se recalcula desde lo guardado: si no se guardó, volvería a HOY.
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(await ui.find({ type: 'Text', text: /^SEMANA ⇄$/ })).toBeDefined()
  await ui.press({ key: 'alternar' })
  expect(await ui.find({ type: 'Text', text: /^HOY ⇄$/ })).toBeDefined()
  await ui.unmount()
})

test('deja una línea en blanco encima, para no pegarse a otros mods', async ($, on) => {
  mock.clock(on, { now: a(14, 12) })
  mock.store(on, { registro: reg({ pct: 4 }) })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } as never }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BANDA, surface: 'terminal' } as never)
  expect((await ui.find({ type: 'Box' }))?.props).toMatchObject({ marginTop: 1 })
  await ui.unmount()
})

test('sin cuota semanal no pinta nada', async ($, on) => {
  mock.clock(on, { now: a(14, 12) })
  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [] } as never }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return Text({ children: 'motor' }) as never
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BANDA, surface: 'terminal' } as never)
  expect(await ui.find({ type: 'Text', text: /HOY|SEMANA|CUOTA/ })).toBeUndefined()
  await ui.unmount()
})

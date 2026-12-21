import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Cuota, Modo, Ritmo } from '../types'
import { anotar, calcular, fila, leerRegistro } from './cuota'
import type { Lectura } from './cuota'

const REGISTRO = 'registro'
/** Lo elegido al pulsar el rótulo. Se guarda, así que vale para todas las sesiones. */
const MODO = 'modo'
const CADA_MS = 60_000

const cuota = atom({ plugin: 'mi-cuota', key: 'cuota' } as const, null as Cuota | null)

/** Colores del tema, para que se lean en claro y en oscuro. */
const COLOR: Record<Ritmo, 'suggestion' | 'success' | 'warning' | 'error'> = {
  abajo: 'suggestion',
  parejo: 'success',
  arriba: 'warning',
  agotado: 'error',
}

/** La última cifra que vio esta sesión: solo se apunta cuando cambia. */
let vista: string | undefined

async function mirar($: EngineInterface): Promise<void> {
  const ahora = await $.clock.now()
  const { rateLimits } = await $.session.usage()
  const semanal = rateLimits.find(l => l.kind === 'seven_day')
  const reset = Date.parse(semanal?.resetsAt ?? '')
  const lectura: Lectura | undefined =
    semanal && Number.isFinite(reset) ? { pct: semanal.percentUsed, reset } : undefined

  // Una sesión parada repite su última cifra, que otra sesión ya pudo dejar
  // vieja: si no cambió, manda lo guardado.
  const firma = lectura && JSON.stringify(lectura)
  const nueva = firma !== undefined && firma !== vista
  const primera = vista === undefined

  const antes = leerRegistro(await $.store.get(REGISTRO))
  const despues = anotar(antes, nueva ? lectura : undefined, ahora, primera)
  if (despues && JSON.stringify(despues) !== JSON.stringify(antes)) await $.store.set(REGISTRO, despues)
  if (nueva) vista = firma

  const modo: Modo = (await $.store.get(MODO)) === 'semana' ? 'semana' : 'hoy'
  const c = calcular(despues, ahora, modo)
  await update($, cuota, () => c)
}

// Un fallo al leer no merece un aviso: se vuelve a mirar en un minuto.
function mirarSinRomper($: EngineInterface): Promise<void> {
  return mirar($).catch(() => undefined)
}

async function cambiar($: EngineInterface, modo: Modo): Promise<void> {
  await $.store.set(MODO, modo)
  await mirarSinRomper($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    if (e.isInteractive) {
      await mirarSinRomper($)
      // También sin actividad: lo que tocaría a esta hora avanza con el reloj.
      $.clock.every(CADA_MS, () => mirarSinRomper($))
    }
    return next(e)
  })

  // Aquí y no en `session.measure`: un evento que la versión mínima no conozca
  // tumba el módulo entero.
  on('turn.complete', async ($, e, next) => {
    await mirarSinRomper($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const c = await read($, cuota)
    if (e.props.hasSurvey || c === null) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)
    const f = fila(c, e.props.bodyColumns)
    const color = c.tipo === 'reiniciada' ? undefined : COLOR[c.ritmo]
    return (
      // La línea de arriba la separa de las filas de otros mods.
      <Box flexDirection="row" gap={1} marginTop={1}>
        {f.alterna ? (
          <Button
            key="alternar"
            plain
            label={c.tipo === 'hoy' ? 'Comparar la semana entera' : 'Comparar solo hoy'}
            onPress={() => cambiar($, c.tipo === 'hoy' ? 'semana' : 'hoy')}
          >
            <Text bold>{f.rotulo}</Text>
          </Button>
        ) : (
          <Text bold>{f.rotulo}</Text>
        )}
        {f.barra.length > 0 && (
          <Text>
            {f.barra.map(t =>
              t.es === 'usado' ? <Text color={color}>{t.texto}</Text>
              : t.es === 'raya' ? <Text bold>{t.texto}</Text>
              : <Text dimColor>{t.texto}</Text>,
            )}
          </Text>
        )}
        <Text wrap="truncate">{f.texto}</Text>
      </Box>
    )
  })
}

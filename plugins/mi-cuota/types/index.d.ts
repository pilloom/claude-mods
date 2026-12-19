/** Cómo vas contra el reparto parejo del día. */
export type Ritmo = 'abajo' | 'parejo' | 'arriba' | 'agotado'

/** Lo que pinta la fila, ya calculado. Todo en puntos de la cuota semanal. */
export type Cuota =
  | { tipo: 'hoy'; llevas: number; toca: number; tope: number; semana: number; ritmo: Ritmo }
  /** El primer día con el mod: no se sabe cuánto se usó antes de instalarlo. */
  | { tipo: 'semana'; toca: number; semana: number; ritmo: Ritmo }
  /** La semana se reinició y Claude todavía no contesta con la cifra nueva. */
  | { tipo: 'reiniciada' }

declare module 'claude-code' {
  interface PluginState {
    'mi-cuota': { cuota: Cuota | null }
  }
}

/** Cómo vas contra el reparto parejo del día. */
export type Ritmo = 'abajo' | 'parejo' | 'arriba' | 'agotado'

/** Con qué se compara: el tope de hoy o la semana entera. */
export type Modo = 'hoy' | 'semana'

/** Lo que pinta la fila, ya calculado. Todo en puntos de la cuota semanal. */
export type Cuota =
  | { tipo: 'hoy'; llevas: number; toca: number; tope: number; semana: number; ritmo: Ritmo; aviso: string | null }
  /** `hayHoy` es falso el primer día con el mod: no se sabe cuánto se usó antes de instalarlo. */
  | { tipo: 'semana'; toca: number; semana: number; ritmo: Ritmo; aviso: string | null; hayHoy: boolean }
  /** La semana se reinició y Claude todavía no contesta con la cifra nueva. */
  | { tipo: 'reiniciada' }

declare module 'claude-code' {
  interface PluginState {
    'mi-cuota': { cuota: Cuota | null }
  }
}

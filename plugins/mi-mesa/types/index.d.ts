export type Ticket = {
  mark: string
  key: string
  priority: string
  /**
   * De qué tipo es, ya como emoji: `🐞` error, `✅` tarea o subtarea, `📖`
   * historia, `❔` un tipo que el guion no conoce.
   *
   * Lo trae **tal cual** lo escribió la mesa, sin traducir nada aquí: el panel
   * pinta el emoji que haya, así que un repositorio que mañana use otro no
   * obliga a tocar el mod. Y solo lo trae la mesa cuya columna existe: los
   * guiones generadores se portan de uno en uno.
   */
  tipo?: string
  summary: string
  otherThreads: string
  /** Quién lo tiene, si no eres tú. Solo lo trae la mesa que escribe esa columna. */
  owner?: string
  /**
   * La clave del padre, en una subtarea (`↑LAN-2750` en la mesa, desde la
   * 1.15.0).
   */
  padre?: string
  /** Sus subtareas, hechas de cuántas (`[2/4]` en la mesa). */
  progreso?: { hechas: number; total: number }
  /** El día de su último movimiento, si está en curso (`~2026-11-30` en la mesa, desde la 1.37.0). */
  movido?: string
  /** El día en que se creó, si está sin empezar (`*2026-09-30` en la mesa, desde la 1.38.0). */
  creado?: string
  /** Los tickets sin terminar que lo bloquean por un enlace de Jira (`⛔LAN-2763,LAN-2780` en la mesa, desde la 1.43.0). */
  bloqueos?: string[]
  /**
   * Un padre que **no** está en tu mesa, escrito solo para que sus subtareas
   * tengan contexto (marca `↑`). No cuenta como ticket y no se arranca.
   */
  contexto?: true
  /**
   * Su rama en el árbol: `├` o `└` si cuelga del padre que tiene justo
   * encima. Lo pone `parseMesa`, no la línea: depende de las de alrededor.
   */
  rama?: '├' | '└'
  /**
   * El hilo del que lo trae `colocarHilos` al que fijaste (desde la 1.45.0): en
   * el fichero sale en ese, y en este solo como `+hilo`.
   */
  de?: string
}
export type Hilo = {
  title: string
  tickets: Ticket[]
  /** Es el que fijaste (desde la 1.45.0). Lo pone `colocarHilos`, no la mesa. */
  fijado?: true
  /** Con otro fijado, este se queda en su rótulo (desde la 1.45.0). Lo pone `colocarHilos`. */
  plegado?: true
}
export type Mesa = {
  repo: string
  generated: string
  hilos: Hilo[]
  mtimeMs: number
  error?: string
  /**
   * El guion que escribió el fichero, como su cabecera lo nombra: la ruta
   * relativa del `listar-mi-mesa` de ese repositorio. Solo lo trae la mesa
   * cuya cabecera lo diga, y de ahí sale el comando del botón de regenerar.
   */
  generador?: string
  /**
   * La instancia de Jira que declara la cabecera (`> Jira: https://…`), desde
   * la 1.14.0. Manda sobre la URL de `/config` para abrir los tickets, porque
   * cada repositorio puede ir contra una instancia distinta.
   */
  jira?: string
  /**
   * El marcador de la semana, si el guion de ese repositorio lo escribe.
   *
   * Va en la mesa y no en un fichero aparte porque es la misma consulta y el
   * mismo guion: el fichero ya cuenta cosas del Team entero —los abiertos sin
   * asignar, las épicas— en «Lo que NO está aquí», así que un marcador del
   * Team no le cambia la naturaleza al fichero ni obliga a generar dos.
   */
  pulso?: Pulso
  /**
   * Por qué la mesa no trae pulso, cuando lo dice (desde la 1.12.1): el
   * generador del mod lo escribe al pie, en «Lo que NO está aquí», como
   * `⚠ Sin pulso de la semana: …`. Solo si no hay `pulso`.
   */
  sinPulso?: string
  /**
   * La mesa es de supervisión (desde la 1.18.0): todo lo abierto del Team o
   * del proyecto, no solo lo tuyo. Lo dice su cabecera.
   */
  supervision?: true
}

/**
 * Lo que el botón de regenerar la mesa necesita saber entre dibujados.
 *
 * Va en su propio atom y no dentro de `Mesa` porque `refresh` reemplaza esa
 * entera cada vez que el fichero cambia, y lo que hay aquí tiene que
 * sobrevivir justo a eso: al redibujado de después de regenerar.
 */
export type Regen = {
  /**
   * En qué está: `quieto` es el botón puesto, `preguntando` es la confirmación
   * abierta y `corriendo`, el guion en marcha.
   *
   * Un solo campo y no dos banderas: las tres fases se excluyen, y con
   * `preguntando` y `corriendo` por separado existiría el estado imposible de
   * estar en las dos. Mientras no esté `quieto` no se lanza nada más: dos
   * pulsaciones no abren dos diálogos ni corren dos guiones.
   */
  fase: 'quieto' | 'preguntando' | 'corriendo'
  /**
   * La ruta relativa del guion que se ejecutaría, ya resuelta y comprobada en
   * disco. Sin ella no hay botón: un repositorio sin guion no gana un control
   * que no puede hacer nada.
   */
  guion?: string
  /**
   * La `↻` usa el generador del propio mod y no un guion (desde la 1.10.0): es
   * lo que hay cuando `/config` trae el Jira y no un guion propio. Sin `guion`
   * y sin esto, no hay botón.
   */
  interno?: true
  /** Lo que falló la última vez, para decirlo donde se dice el de la mesa. */
  error?: string
  /**
   * Lo que impide generar ahora mismo (desde la 1.15.0): falta el token, el
   * `.mi-mesa.json` no se entiende o no está en la raíz. Se recalcula en
   * cada ciclo y se va solo al arreglarlo; con él puesto la ↻ no pregunta,
   * lo repite.
   */
  aviso?: string
}

/** Un mensaje que escribiste tú, tal como lo guarda ~/.claude/history.jsonl. */
export type Prompt = {
  /** El texto en una línea: lo que se teclea con saltos se junta con espacios. */
  text: string
  /** Milisegundos desde la época, para ordenar y para la hora que pinta el panel. */
  at: number
  /** Tal como se escribió, con sus saltos (1.31.0); falta cuando es igual que `text`. */
  entero?: string
  /**
   * Lo que se pegó y el historial guarda aparte, por el número de su marca
   * `[Pasted text #1 +20 lines]`: el texto si es corto o, si no, el nombre de su
   * fichero en `~/.claude/paste-cache`.
   */
  pegados?: Record<string, { texto: string } | { hash: string }>
}

/**
 * El post-it: lo que hay escrito en NOTAS.md, ya limpio de adornos.
 *
 * Sin notas la lista va vacía y `mtimeMs` a 0, que es también lo que vale
 * cuando el fichero no existe: el panel omite la sección entera en los dos
 * casos y no deja un hueco con el rótulo solo.
 */
export type Notas = {
  lines: string[]
  mtimeMs: number
  /**
   * El post-it está siendo versionado por el repositorio, que es justo lo que
   * no debe pasar: son notas de una persona. Solo lo sabe el repositorio donde
   * alguien lo commiteó antes de que el mod lo apuntara en `.git/info/exclude`,
   * y el panel lo avisa en el rótulo porque de ahí no se sale solo.
   */
  enGit?: boolean
}

/** Lo que recibe la herramienta `mesa` (desde la 1.15.0): solo regenerar. */
export type MesaInput = {
  accion?: 'regenerar' | 'supervision_on' | 'supervision_off' | 'supervision_auto'
}

/** Lo que recibe la herramienta `migrar` (1.17.0): lo que el usuario haya dicho. */
export type MigrarInput = {
  proyectos?: string
  team?: string
}

/** Lo que la herramienta del mod recibe; `accion` la valida su esquema. */
export type NotaInput = {
  accion?: 'anadir' | 'quitar' | 'listar'
  texto?: string
}

/**
 * El marcador de la semana: lo que entra contra lo que sale.
 *
 * Es **flujo, no existencias**: `abren` son los tickets *creados* en el tramo
 * y `cierran` los *cerrados* en ese mismo tramo, no los que hay abiertos ahora
 * mismo —que es lo que cuenta la mesa de arriba—. De los dos juntos sale lo
 * único que contesta «¿vamos ganando?»: si se cierra más de lo que entra.
 *
 * Son cifras del **Team entero y sin nombres**: la comparación motiva, la lista
 * de quién va último señala. Lo tuyo sale aparte (`tuyos`) y tu sitio en la
 * tabla como un número (`puesto` de `personas`), que es lo que te dice si subes
 * sin decirle a nadie quién está debajo.
 *
 * Lo escribe el guion generador de cada repositorio, como todo lo que el panel
 * pinta, y **todo es opcional menos `abren` y `cierran`**: una mesa cuyo guion
 * todavía no escriba la sección no gana un marcador en blanco, se pinta como
 * siempre. La misma regla que la columna del tipo y la de quién lo tiene.
 */
/**
 * El dorsal de una persona en la carrera: lo que cerró en el tramo y, si el
 * guion lo escribe, lo que le sigue abierto. Con `abiertos` la meta es **vaciar
 * tu mesa**; sin él —guiones de la 1.7— la meta la marca el líder.
 */
export type Dorsal = {
  cerrados: number
  abiertos?: number
  /**
   * Quién corre (desde la 1.11.0), solo si la mesa trae la línea `nombres:` y
   * su cuenta cuadra con `carrera`. `Tú` marca tu dorsal. La pista lo enseña
   * en iniciales, y solo con «Carrera con nombres» encendido en `/config`.
   */
  nombre?: string
}

/** El PR de la rama actual (1.32.0), ya leído de lo que contesta `gh`. */
export type PrDeRama = {
  numero: number
  url: string
  estado: 'abierto' | 'borrador' | 'fusionado' | 'cerrado'
  /** Cuántos checks van de cada manera; falta si no se pudieron leer. */
  checks?: { pasan: number; fallan: number; corren: number }
}

/** Lo último que se supo del PR, y de dónde y cuándo se supo. */
export type Pr = {
  /** Carpeta y rama de la consulta: con otra, lo que haya no vale. Vacío, sin rama. */
  donde: string
  /** Cuándo se le preguntó a `gh` por última vez, haya contestado o no. */
  at: number
  pr?: PrDeRama
}

/** Un PR abierto del repositorio (1.35.0), para la fila de su ticket. */
export type PrAbierto = {
  numero: number
  url: string
  rama: string
  titulo: string
  /** Lo que más urge de él; `nada`, sin checks o sin poder leerlos. */
  estado: 'falla' | 'cambios' | 'corre' | 'pasa' | 'nada' | 'borrador'
}

/** Los PR abiertos que se leyeron la última vez, y de qué carpeta y cuándo. */
export type PrsAbiertos = { root: string; at: number; prs: PrAbierto[] }

export type Pulso = {
  /** Tickets creados en el tramo. */
  abren: number
  /**
   * Tickets cerrados en el tramo, **sin contar subtareas**.
   *
   * Sin esa resta el marcador premia a quien desglosa: en LAN, 9 de cada 10
   * cierres recientes son subtareas de una misma persona, y un tablero que se
   * ve enseña rápido a partir el trabajo en nueve trozos. Las subtareas no se
   * esconden —van en `subtareas`, a su lado—, pero no entran en la cuenta que
   * compara.
   */
  cierran: number
  /**
   * Subtareas cerradas en el tramo.
   *
   * 🔴 **Se lee y no se pinta.** Siguen fuera de `abren` y de `cierran`
   * —contarlas premia a quien desglosa— y la mesa las cuenta para quien abra el
   * fichero, pero en la fila del panel eran un tercer número que había que
   * explicar cada vez, y la fila existe justamente para no tener que explicar
   * nada. Si vuelven, el sitio es `trozosDePulso`.
   */
  subtareas?: number
  /** Los que cerraste tú, con el mismo criterio que `cierran`. */
  tuyos?: number
  /** Tu sitio en la tabla de cierres del Team, 1 el primero. */
  puesto?: number
  /** Entre cuántas personas, para que el puesto signifique algo. */
  personas?: number
  /**
   * Lo que sigue abierto a tu nombre, con el mismo criterio que `tuyos`: es la
   * otra mitad de tu dorsal en la carrera (`tuyos/pendientes`) y lo que te
   * distingue de otra persona que cerró lo mismo que tú.
   */
  pendientes?: number
  /**
   * La meta de la carrera (desde la 1.9.0): **todo el trabajo del Team en el
   * tramo**, lo que sigue sin hacer —sin asignar incluido— más lo cerrado. La
   * misma para todos, así que cada uno avanza con sus cerrados contra ella y va
   * delante quien más cerró. Sin `meta`, la carrera mide la mesa de cada uno.
   */
  meta?: number
  /**
   * Un dorsal por persona del Team, **sin nombres**, la tuya incluida: lo que
   * cerró en el tramo y, desde la 1.8.0, lo que le sigue abierto
   * (`carrera: 16/75 9/1 4/36`).
   *
   * Es lo que pinta la carrera del pie de la mesa. Va sin nombres por la misma
   * razón que el marcador: la comparación motiva y la lista de quién va último
   * señala. Lo único con nombre en la pista es tu animal, y se encuentra por
   * `tuyos` (y `pendientes`), así que sin `tuyos` no hay carrera.
   */
  carrera?: Dorsal[]
  /**
   * Qué tramo cuentan las cifras, **como la mesa lo nombre**: `MAR-LUN` la
   * semana entera, `MAR-JUE` un jueves por la tarde.
   *
   * La semana va de **martes a lunes**, porque el lunes es el día de las
   * revisiones: lo que se cierra ese día es la cosecha de la semana que acaba,
   * no el arranque de la siguiente. Quién sabe por dónde va es el guion que
   * consultó Jira, no quien dibuja: el panel lo pinta tal cual, sin calendario
   * propio —y por eso cambiar el día en que abre la semana no toca el mod—. Lo
   * que no hace el guion es fiarse del `startOfWeek()` de Jira: el primer día
   * de la semana es un ajuste de la instancia, ninguna instancia abre en
   * martes, y el día que alguien lo moviera el tramo entero se correría sin que
   * nada lo delate.
   */
  tramo?: string
}

declare module 'claude-code' {
  interface PluginState {
    'mi-mesa': { mesa: Mesa; prompts: Prompt[]; notas: Notas; regen: Regen; vista: number; version: string; abierto: string; sugerido: string; sugeridoLeido: boolean; fijado: string; fijadoLeido: string; desplegados: string[]; propuestos: string[]; vigentes: Record<string, string> | null; analizados: string[]; mensajes: '' | 'abiertos' | 'plegados'; postit: '' | 'abiertos' | 'plegados'; casilla: { vez: number; texto: string }; filtro: string; estado: 'busy' | 'waiting' | 'idle'; sesion: string; pr: Pr; prs: PrsAbiertos; tema: '' | 'claro' | 'oscuro'; borradas: { nota: string; n: number; antes: string; despues: string; at: number }[] }
  }
  /**
   * La herramienta que el mod registra en marcha, declarada aquí porque los
   * tipos que escribe el motor solo conocen las herramientas de la build y las
   * de los servidores MCP conectados: la de un mod no está en ninguna de las
   * dos listas, y sin esto el matcher de `tool.call` no la admite.
   */
  interface McpToolInputs {
    'mcp__mi-mesa__nota': NotaInput
    'mcp__mi-mesa__mesa': MesaInput
    'mcp__mi-mesa__migrar': MigrarInput
    'mcp__mi-mesa__siguiente': { clave?: string }
  }
}

import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { anchoEnTerminal, colorDe, GRIS, parseNotas } from './parse'

const MD = [
  '> 🤖 **Generado** por `scripts/qa/listar-mi-mesa.js` el 2026-10-07, para **X**.',
  '',
  '## origen-qa-conductor-20261004 (1 de 4) — hoy',
  '',
  '```',
  '▶  LAN-2669  ALTA La limpieza de tokens FCM muertos borra en auth y el…  +token-fcm-dos-almacenes',
  '```',
  '',
  '## bucle-sondeo-sin-latido (6) — hace 2 días',
  '',
  '```',
  '🚧 LAN-2678  baja Mandar positionAgeMs en el probe-ack (bloqueado hasta…  +medicion-04oct2026',
  '```',
].join('\n')

const ROOT = '/x/RBSistemas/lanzadera/backend_lanzadera'

/**
 * El `mtime` de cada fichero del disco en memoria, que sube en cada escritura.
 *
 * Es del módulo y no del `ficheros` de cada test —que lo vacía al empezar—
 * porque hay un fichero que no escribe el mod: la mesa que reescribe el guion
 * de regenerar. `pon` es la única manera de cambiarla de forma que el panel la
 * relea, porque `$.fs.write` desde un hook del test lo rechaza el motor: solo
 * lo llama quien lo tiene en su módulo de hooks.
 */
const versiones = new Map<string, number>()

/** Rutas del disco en memoria que son enlaces que salen del repo. */
const enlaces = new Set<string>()

/** Escribe un fichero del disco en memoria como lo haría algo de fuera del mod. */
function pon(disco: Map<string, string>, path: string, text: string): void {
  disco.set(path, text)
  versiones.set(path, (versiones.get(path) ?? 1) + 1)
}

/**
 * Un disco en memoria con los ficheros que el panel lee y escribe.
 *
 * Cada ruta se contesta por separado: con un `fs.exists` que dice `true` a
 * todo, NOTAS.md recibe el Markdown de la mesa y el post-it sale con los
 * tickets dentro. Una ruta que no está es el fichero que ese repositorio no
 * tiene, que para las notas es el caso normal.
 *
 * El `mtime` sube en cada escritura, y es de cada fichero: es la condición con
 * la que el panel decide releer, y con un contador compartido escribir en los
 * ignores del clon haría releer el post-it, que es lo que en el disco de verdad
 * no pasa.
 *
 * `.git/info` entra como una ruta más para que el mod encuentre dónde apuntar
 * el post-it; un repositorio que no la tenga es el worktree o la carpeta que no
 * es un clon, y ahí no se apunta nada.
 */
/**
 * La clave del disco en memoria para una ruta: el manifiesto del mod se guarda
 * como `MANIFIESTO`, sea cual sea su carpeta. El mod lo busca bajo
 * `$.plugin.root`, y el `$` de un test no trae `plugin`, así que el test no
 * puede saber esa ruta para escribirlo.
 */
const MANIFIESTO = 'MANIFIESTO'
function clave(path: string): string {
  return path.endsWith('/.claude-plugin/plugin.json') ? MANIFIESTO : path
}

function ficheros(on: On, root: string, mesa?: string, notas?: string, git = true): Map<string, string> {
  const disco = new Map<string, string>()
  if (mesa !== undefined) disco.set(`${root}/docs/MI-MESA.md`, mesa)
  if (notas !== undefined) disco.set(`${root}/NOTAS.md`, notas)
  if (git) disco.set(`${root}/.git/info`, '')
  versiones.clear()
  enlaces.clear()
  on('session.root', async () => ({ value: root }))
  on('fs.exists', async (_, e) => ({ value: disco.has(clave(e.path)) }))
  on('fs.stat', async (_, e) => ({
    value: {
      kind: 'file' as const,
      size: (disco.get(clave(e.path)) ?? '').length,
      mtimeMs: versiones.get(e.path) ?? 1,
      isLink: enlaces.has(e.path),
      ...(enlaces.has(e.path) ? { realPath: '/fuera/del/repo' } : {}),
    },
  }))
  on('fs.read', async (_, e) => ({ value: disco.get(clave(e.path)) ?? '' }))
  on('fs.write', async (_, e) => {
    disco.set(e.path, e.text)
    versiones.set(e.path, (versiones.get(e.path) ?? 1) + 1)
    return { value: undefined }
  })
  return disco
}

/** El post-it no está en git, que es el caso normal una vez el mod lo apunta. */
function sinGit(on: On): void {
  on('process.run', async () => ({
    value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
}

/** El panel se deja abrir, y el test se queda con los títulos que pidió. */
function abre(on: On, titles: string[] = []): string[] {
  on('ui.open', async (_, e) => {
    titles.push(e.title ?? '')
    return { value: { isPlaced: true } }
  })
  return titles
}

test('el panel pinta los tickets de la mesa en terminal y desktop', async ($, on) => {
  ficheros(on, '/x/RBSistemas/lanzadera/backend_lanzadera', MD)
  const titles = abre(on)
  // origin/presentation y las props del Pane los pone el engine en una sesión;
  // el panel no los lee, así que el test no los inventa.
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  expect(titles).toEqual(['Mi mesa · backend_lanzadera'])
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ plugin: 'mi-mesa', surface, component: 'Pane', requestId: 'mi-mesa', props: {} as never })
    expect(await ui.find({ type: 'Text', text: /MI MESA · BACKEND_LANZADERA/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /2 tickets · 2 hilos · generada 2026-10-07/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /🚧 LAN-2678/ })).toBeDefined()
    // Sin NOTAS.md no hay post-it ni el hueco de su rótulo.
    expect(await ui.find({ type: 'Text', text: /NOTAS/ })).toBeUndefined()
    await ui.unmount()
  }
})

/**
 * El panel pinta el tipo del ticket entre la marca de estado y la clave, y solo
 * si la mesa escribe esa columna: los guiones generadores de los repositorios
 * se portan de uno en uno, así que el panel tiene que dibujar bien las dos.
 */
test('el panel pinta el tipo del ticket cuando la mesa lo trae', async ($, on) => {
  ficheros(on, ROOT, MD.replace('▶  LAN-2669', '▶  🐞 LAN-2669').replace('🚧 LAN-2678', '🚧 📖 LAN-2678'))
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /▶ 🐞 LAN-2669 ALTA/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /🚧 📖 LAN-2678 baja/ })).toBeDefined()
  await ui.unmount()
})

test('en un repo sin docs/MI-MESA.md lo dice, con el nombre del repo', async ($, on) => {
  ficheros(on, '/x/RBSistemas/lanzadera/frontend_lanzadera')
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /No hay docs\/MI-MESA.md en frontend_lanzadera/ })).toBeDefined()
  await ui.unmount()
})

const HIST = [
  JSON.stringify({ display: 'ya hice el merge del 23', timestamp: Date.UTC(2026, 9, 8, 12, 0), project: ROOT }),
  JSON.stringify({ display: '/clear', timestamp: Date.UTC(2026, 9, 8, 12, 5), project: ROOT }),
  JSON.stringify({ display: 'abre el ticket y diles a ellos', timestamp: Date.UTC(2026, 9, 8, 12, 30), project: ROOT }),
].join('\n')

test('el cuarto de abajo pinta los últimos mensajes, sin las barras', async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  on('process.run', async () => ({
    value: { exitCode: 0, stdout: HIST, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    // 40 filas de cuerpo: el panel reserva 10 para el cuarto de abajo.
    props: { scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  expect(await ui.find({ type: 'Text', text: /^ ▾ Últimos mensajes \(2\) +$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /abre el ticket y diles a ellos/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /ya hice el merge del 23/ })).toBeDefined()
  // `/clear` es una orden al host, no un mensaje: no entra.
  expect(await ui.find({ type: 'Text', text: /\/clear/ })).toBeUndefined()
  // La línea que divide: una raya fina de ancho completo, en su propia fila.
  expect(await ui.find({ type: 'Text', text: /^─{30,}$/ })).toBeDefined()
  // Los tickets de la mesa siguen arriba: partir no se come la sección de arriba.
  expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
  await ui.unmount()
})

test('sin historial legible el cuarto de abajo lo dice en vez de desaparecer', async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  on('process.run', async () => ({
    value: { exitCode: 1, stdout: '', stderr: 'no such file', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  // Sin props de Pane tampoco: el panel no parte y las dos secciones van seguidas.
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /^ ▾ Últimos mensajes \(0\) +$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Nada todavía en este repo.' })).toBeDefined()
  await ui.unmount()
})

const NOTAS = ['# Notas', '', '- Pedir las claves de staging a Marta', 'El deploy del viernes no va', ''].join('\n')

test('con NOTAS.md el post-it sale arriba, y la mesa sigue debajo', async ($, on) => {
  ficheros(on, ROOT, MD, NOTAS)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'mi-mesa',
      surface,
      component: 'Pane',
      props: { scroll: { offset: 0, bodyRows: 40 } } as never,
      requestId: 'mi-mesa',
    })
    expect(await ui.find({ type: 'Text', text: /^ ▾ NOTAS \(2\) +$/ })).toBeDefined()
    // La viñeta de Markdown se cambia por una sola, y la cabecera no se pinta.
    expect(await ui.find({ type: 'Text', text: '• Pedir las claves de staging a Marta' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'El deploy del viernes no va' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /MI MESA · BACKEND_LANZADERA/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
    await ui.unmount()
  }
})

test('un post-it más largo de lo que cabe dice cuántas notas quedan', async ($, on) => {
  abre(on)
  ficheros(on, ROOT, MD, ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete'].join('\n'))
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  expect(await ui.find({ type: 'Text', text: /^ ▾ NOTAS \(7\) · \+2 +$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'cinco' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'seis' })).toBeUndefined()
  await ui.unmount()
})

test('un NOTAS.md sin ninguna línea útil no deja el rótulo solo', async ($, on) => {
  ficheros(on, ROOT, MD, '# Notas\n\n---\n\n')
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /NOTAS/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /MI MESA/ })).toBeDefined()
  await ui.unmount()
})

/** Un turno acabado, con lo que `turn.complete` cambia de un caso a otro. */
function turno(fields: Record<string, unknown>): never {
  return { answer: 'listo', durationMs: 120, isAborted: false, turnId: 't1', reason: 'answer', ...fields } as never
}

test('suena al contestar, y solo una vez por turno del bucle principal', async ($, on) => {
  const clips: string[] = []
  // El hook lanza el clip sin esperarlo: `settle` es el paso entre soltar el
  // envío y mirar qué hizo.
  const clock = mock.clock(on)
  ficheros(on, ROOT, MD)
  on('audio.play', async (_, e) => {
    clips.push('asset' in e.clip ? (e.clip.asset ?? '?') : '?')
    return { value: undefined }
  })
  on('turn.complete', async (_, e) => ({ text: e.answer }))
  await $.turn.complete(turno({}))
  // El turno de un subagente no suena: con cinco, un turno sonaría seis veces.
  await $.turn.complete(turno({ agentId: 'a1' }))
  await clock.settle()
  expect(clips).toEqual(['sounds/listo.wav'])
})

test('una interrupción, un error o un rechazo no suenan', async ($, on) => {
  const clips: string[] = []
  const clock = mock.clock(on)
  ficheros(on, ROOT, MD)
  on('audio.play', async () => {
    clips.push('sonó')
    return { value: undefined }
  })
  on('turn.complete', async (_, e) => ({ text: e.answer }))
  await $.turn.complete(turno({ reason: 'aborted', isAborted: true }))
  await $.turn.complete(turno({ reason: 'error' }))
  await $.turn.complete(turno({ reason: 'refusal', refusal: { category: null, explanation: null } }))
  await clock.settle()
  expect(clips).toEqual([])
})

test('con el sonido apagado en /config no suena nada', { options: { sonido: false } }, async ($, on) => {
  const clips: string[] = []
  const clock = mock.clock(on)
  ficheros(on, ROOT, MD)
  on('audio.play', async () => {
    clips.push('sonó')
    return { value: undefined }
  })
  on('turn.complete', async (_, e) => ({ text: e.answer }))
  await $.turn.complete(turno({}))
  await clock.settle()
  expect(clips).toEqual([])
})

test('el turno sigue adelante aunque el clip falle', async ($, on) => {
  const clock = mock.clock(on)
  ficheros(on, ROOT, MD)
  on('audio.play', async () => {
    throw new Error('no hay afplay en esta máquina')
  })
  on('turn.complete', async (_, e) => ({ text: e.answer }))
  const res = await $.turn.complete(turno({ answer: 'la respuesta entera' }))
  await clock.settle()
  expect(res.text).toEqual('la respuesta entera')
})

const NOTAS_FILE = `${ROOT}/NOTAS.md`

/**
 * Lo que el modelo lee de una llamada a la herramienta.
 *
 * No es `res.text`: ese lo pone el núcleo para las herramientas que ejecuta él,
 * y está ausente cuando el que contesta es un hook con su propio `result`.
 *
 * Se exige que sea una cadena, y no se acepta lo que venga: el esquema de
 * salida que el núcleo le pone a una herramienta de un mod admite `string`,
 * lista de bloques o nada, y devolviendo un `{ content: [...] }` el panel
 * escribía la nota pero la llamada contestaba error. Aquí no se validaba el
 * esquema, así que los tests pasaban con la forma que el motor rechaza; esta
 * comprobación es la que lo sujeta.
 */
function leido(res: { result?: unknown }): string {
  expect(typeof res.result).toEqual('string')
  return (res.result ?? '') as string
}

test('/nota escribe la nota y el panel la enseña sin esperar el ciclo', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  abre(on)
  const { text } = await $.command.run({ command: 'nota', args: 'el deploy del viernes no va' } as never)
  expect(text).toEqual('Añadida a NOTAS.md (1 en total).')
  // Un repositorio sin post-it lo estrena con su cabecera.
  expect(disco.get(NOTAS_FILE)).toEqual('# Notas\n\n- el deploy del viernes no va\n')
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: '• el deploy del viernes no va' })).toBeDefined()
  await ui.unmount()
})

test('/nota sin argumentos lista, y no añade una nota vacía', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, '# Notas\n\n- una cosa\n')
  abre(on)
  const { text } = await $.command.run({ command: 'nota', args: '' } as never)
  expect(text).toEqual('1 nota en NOTAS.md:\n• una cosa')
  expect(disco.get(NOTAS_FILE)).toEqual('# Notas\n\n- una cosa\n')
})

test('/nota --quitar quita la que casa', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, '# Notas\n\n- llamar al banco\n- firmar el anexo\n')
  abre(on)
  const { text } = await $.command.run({ command: 'nota', args: '--quitar banco' } as never)
  expect(text).toEqual('Quitada de NOTAS.md: llamar al banco')
  expect(disco.get(NOTAS_FILE)).toEqual('# Notas\n\n- firmar el anexo\n')
})

test('la herramienta añade, lista y quita, y el modelo lee qué pasó', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  abre(on)
  const llamar = async (accion: string, texto?: string) =>
    await $.tool.call({ tool: 'mcp__mi-mesa__nota', accion, texto } as never)

  const puesta = await llamar('anadir', 'pedir las claves de staging')
  expect(leido(puesta)).toEqual('Añadida a NOTAS.md (1 en total).')
  expect(disco.get(NOTAS_FILE)).toEqual('# Notas\n\n- pedir las claves de staging\n')

  const lista = await llamar('listar')
  expect(leido(lista)).toEqual('1 nota en NOTAS.md:\n• pedir las claves de staging')

  const fuera = await llamar('quitar', 'claves')
  expect(leido(fuera)).toEqual('Quitada de NOTAS.md: pedir las claves de staging')
  expect(parseNotas(disco.get(NOTAS_FILE) ?? '', 1).lines).toEqual([])
})

test('quitar con varias candidatas no toca el fichero y lo dice', async ($, on) => {
  const antes = '# Notas\n\n- llamar al banco\n- volver a llamar al banco\n'
  const disco = ficheros(on, ROOT, MD, antes)
  abre(on)
  const res = await $.tool.call({ tool: 'mcp__mi-mesa__nota', accion: 'quitar', texto: 'banco' } as never)
  expect(leido(res)).toEqual(
    '«banco» casa con 2 notas y no se quitó ninguna. Hay que concretar:\nllamar al banco\nvolver a llamar al banco',
  )
  expect(disco.get(NOTAS_FILE)).toEqual(antes)
})

test('una acción que no es ninguna de las tres no escribe nada', async ($, on) => {
  const antes = '# Notas\n\n- una cosa\n'
  const disco = ficheros(on, ROOT, MD, antes)
  abre(on)
  // El esquema la valida, pero el valor llega como lo mande el modelo.
  const res = await $.tool.call({ tool: 'mcp__mi-mesa__nota', accion: 'borrar todo', texto: 'x' } as never)
  expect(leido(res)).toEqual('1 nota en NOTAS.md:\n• una cosa')
  expect(disco.get(NOTAS_FILE)).toEqual(antes)
})

const EXCLUDE = `${ROOT}/.git/info/exclude`

test('el post-it se apunta solo en los ignores de este clon, y una sola vez', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'nota', args: 'pedir las claves de staging' } as never)
  // En .git/info/exclude y no en el .gitignore: el post-it es de quien tiene el
  // clon, y el .gitignore lo ve el equipo entero en el diff.
  expect(disco.get(EXCLUDE)).toEqual(
    '# El post-it de «Mi mesa»: notas de quien usa este clon.\n/NOTAS.md\n',
  )
  expect(disco.has(`${ROOT}/.gitignore`)).toEqual(false)
  await $.command.run({ command: 'nota', args: 'firmar el anexo' } as never)
  expect(disco.get(EXCLUDE)).toEqual(
    '# El post-it de «Mi mesa»: notas de quien usa este clon.\n/NOTAS.md\n',
  )
})

test('un .gitignore que ya lo ignora no se duplica en los ignores del clon', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.gitignore`, '.DS_Store\n/NOTAS.md\n')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'nota', args: 'una cosa' } as never)
  expect(disco.has(EXCLUDE)).toEqual(false)
})

test('sin .git no se apunta nada y el post-it funciona igual', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, undefined, false)
  sinGit(on)
  abre(on)
  const { text } = await $.command.run({ command: 'nota', args: 'una cosa' } as never)
  expect(text).toEqual('Añadida a NOTAS.md (1 en total).')
  expect(disco.has(EXCLUDE)).toEqual(false)
})

test('si el repositorio ya versiona el post-it, el rótulo lo dice', async ($, on) => {
  ficheros(on, ROOT, MD, '# Notas\n\n- pedir las claves de staging\n')
  // `git ls-files --error-unmatch` lo encuentra: alguien lo commiteó antes de
  // que el mod lo apuntara, y de ahí no saca a nadie el exclude.
  on('process.run', async () => ({
    value: { exitCode: 0, stdout: 'NOTAS.md\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  const rotulo = await ui.find({ type: 'Text', text: /SE SUBE A GIT: git rm --cached NOTAS\.md/u })
  expect(rotulo).toBeDefined()
  await ui.unmount()
})

test('una nota larga se enseña entera, en varias filas y no recortada', async ($, on) => {
  ficheros(on, ROOT, MD, '# Notas\n\n- pedir las claves de staging a Marta antes del jueves\n')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 30, scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  // Las filas son del ancho del cuerpo menos la equis, el ▶️ y sus dos espacios.
  expect(await ui.find({ type: 'Text', text: '• pedir las claves de' })).toBeDefined()
  // Lo que antes se perdía detrás del «…», sangrado bajo el texto de arriba.
  expect(await ui.find({ type: 'Text', text: '  staging a Marta antes' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '  del jueves' })).toBeDefined()
  // Ninguna nota acaba en «…»; la mesa sí recorta, y eso se queda como está.
  expect(await ui.find({ type: 'Text', text: /^• .*…/u })).toBeUndefined()
  await ui.unmount()
})

test('con notas largas el post-it se para a la mitad y cuenta las que no caben', async ($, on) => {
  const largas = [
    'pedir las claves de staging a Marta antes del jueves',
    'revisar el contrato del latido antes de subir la rama',
    'llamar al banco para firmar el anexo del lunes',
  ]
  ficheros(on, ROOT, MD, `# Notas\n\n${largas.map(n => `- ${n}`).join('\n')}\n`)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 30, scroll: { offset: 0, bodyRows: 12 } } as never,
    requestId: 'mi-mesa',
  })
  // La primera nota son tres filas y la segunda ya no entra entera en las
  // cinco del tope: no se pinta a medias, se cuenta. Y la mesa no se queda
  // sin sitio debajo.
  expect(await ui.find({ type: 'Text', text: /^ ▾ NOTAS \(3\) · \+2 +$/u })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '  del jueves' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /revisar el contrato/u })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /llamar al banco/u })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /MI MESA/u })).toBeDefined()
  await ui.unmount()
})

test('la equis de una nota la quita del fichero y del panel', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, '# Notas\n\n- llamar al banco\n- firmar el anexo\n')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 40, scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  // Una equis por nota, cada una con su clave: la del panel es la de su sitio.
  // Solo las equis: los ▶️ de los tickets también son botones (1.13.0).
  expect(await ui.find({ type: 'Button', key: 'quitar-1' })).toBeDefined()
  await ui.press({ key: 'quitar-0' })
  expect(disco.get(NOTAS_FILE)).toEqual('# Notas\n\n- firmar el anexo\n')
  // El panel no espera al ciclo de 15 s: la nota se va al pulsar.
  expect(await ui.find({ type: 'Text', text: '• llamar al banco' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: '• firmar el anexo' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'quitar-0' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'quitar-1' })).toBeUndefined()
  await ui.unmount()
})

test('la equis quita la que señala aunque haya dos notas iguales', async ($, on) => {
  // Por el texto no se podría: `quitarNota` se niega con dos candidatas, y
  // hace bien. Por el sitio no hay duda que resolver.
  const disco = ficheros(on, ROOT, MD, '# Notas\n\n- llamar al banco\n- llamar al banco\n')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 40, scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  await ui.press({ key: 'quitar-1' })
  expect(disco.get(NOTAS_FILE)).toEqual('# Notas\n\n- llamar al banco\n')
  await ui.unmount()
})

test('la equis no borra la de al lado si el fichero cambió por debajo', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, '# Notas\n\n- llamar al banco\n- firmar el anexo\n')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 40, scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  // Alguien edita NOTAS.md a mano y quita la primera: la nota número 0 ya es
  // otra, y la equis que se pulsa es la que se pintó antes.
  disco.set(NOTAS_FILE, '# Notas\n\n- firmar el anexo\n')
  await ui.press({ key: 'quitar-0' })
  // No se quita nada: el fichero se queda como lo dejó quien lo editó.
  expect(disco.get(NOTAS_FILE)).toEqual('# Notas\n\n- firmar el anexo\n')
  await ui.unmount()
})

/** La mesa después de regenerarla: un ticket más, para ver que se releyó. */
const MD2 = [
  '> 🤖 **Generado** por `scripts/qa/listar-mi-mesa.js` el 2026-10-09, para **X**.',
  '',
  '## origen-qa-conductor-20261004 (1 de 4) — hoy',
  '',
  '```',
  '▶  LAN-2669  ALTA La limpieza de tokens FCM muertos borra en auth y el…',
  '·  LAN-2700  med  Lo que entró al regenerar',
  '```',
].join('\n')

const GUION = `${ROOT}/scripts/qa/listar-mi-mesa.js`
const MESA_FILE = `${ROOT}/docs/MI-MESA.md`

/**
 * Contesta la confirmación del botón, y se queda con lo que se preguntó.
 *
 * `$.ui.ask` es una llamada a `AskUserQuestion` que pasa por todos los hooks
 * menos el de quien pregunta, así que el test la contesta como contestaría
 * cualquier otra herramienta: el resultado va **cuestionado por su pregunta**
 * —`{ answers: { [la pregunta]: la respuesta } }`—, que es la forma de la que
 * el motor saca la etiqueta elegida.
 *
 * `respuesta` puede ser cualquier cosa: contestar «Dejarlo», o el texto libre
 * del «Other», es lo mismo que no confirmar. Sin `respuesta` el hook revienta,
 * que es el diálogo cerrado con escape y la sesión en la que no hay a quién
 * preguntar (`-p`).
 *
 * Los dos casos van en un solo hook, y no en dos ayudantes, porque cada sitio
 * que registra `tool.call` con su matcher le cuesta a `tsc` un buen montón de
 * instanciaciones: con dos, este fichero se pasa del tope del compilador y lo
 * que sale es un `TS2589` que no habla de nada de esto.
 */
function contesta(on: On, respuesta?: string): string[] {
  const preguntas: string[] = []
  on('tool.call', { tool: 'AskUserQuestion' }, async (_, e) => {
    const pregunta = (e.questions[0] as { question?: string } | undefined)?.question ?? ''
    preguntas.push(pregunta)
    if (respuesta === undefined) throw new Error('nadie a quien preguntar')
    return { result: { answers: { [pregunta]: respuesta } } }
  })
  return preguntas
}

/**
 * El guion de la mesa, y un `process.run` que lo finge.
 *
 * La mesa nueva se escribe con `pon`, que sube el `mtime`: es la condición con
 * la que el panel decide releer, y sin subirlo el fichero cambiaría y el panel
 * seguiría enseñando el de antes, que no es lo que pasa con un guion de verdad.
 */
function conGuion(
  on: On,
  disco: Map<string, string>,
  salida?: { exitCode: number; stderr?: string },
): string[][] {
  const corridos: string[][] = []
  on('process.run', async (_, e) => {
    const argv = [...e.argv]
    corridos.push(argv)
    // El `tail` del historial pasa por aquí también: solo el guion escribe.
    if (argv[0] === 'node' && (salida?.exitCode ?? 0) === 0) pon(disco, MESA_FILE, MD2)
    return {
      value: {
        exitCode: argv[0] === 'node' ? (salida?.exitCode ?? 0) : 1,
        stdout: '',
        stderr: argv[0] === 'node' ? (salida?.stderr ?? '') : '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }
  })
  return corridos
}

test('el ↻ corre el guion que nombra la cabecera y relee la mesa al momento', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  const corridos = conGuion(on, disco)
  const preguntas = contesta(on, 'Regenerar')
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /generada 2026-10-07/ })).toBeDefined()
  await ui.press({ key: 'regenerar' })
  // Se pregunta con el comando entero delante, que es lo que se va a ejecutar.
  expect(preguntas).toEqual(['¿Regenerar la mesa con «node scripts/qa/listar-mi-mesa.js»?'])
  // Sin shell y con el intérprete puesto por la extensión, no por la cabecera.
  expect(corridos.filter(c => c[0] === 'node')).toEqual([['node', 'scripts/qa/listar-mi-mesa.js']])
  expect(await ui.find({ type: 'Text', text: /generada 2026-10-09/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /· LAN-2700 med/ })).toBeDefined()
  await ui.unmount()
})

test('sin guion en disco no se pinta el botón, que no podría hacer nada', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Button', key: 'regenerar' })).toBeUndefined()
  await ui.unmount()
})

test('en un repo sin mesa todavía, el botón sale por la convención', async ($, on) => {
  // Es la primera generación: no hay fichero, así que no hay cabecera que leer,
  // y es justo cuando más falta hace el botón.
  const disco = ficheros(on, ROOT)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  const corridos = conGuion(on, disco)
  contesta(on, 'Regenerar')
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /No hay docs\/MI-MESA.md/ })).toBeDefined()
  await ui.press({ key: 'regenerar' })
  expect(corridos.filter(c => c[0] === 'node')).toEqual([['node', 'scripts/qa/listar-mi-mesa.js']])
  expect(await ui.find({ type: 'Text', text: /· LAN-2700 med/ })).toBeDefined()
  await ui.unmount()
})

test('un guion que revienta lo dice en el panel y no lo tira', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  conGuion(on, disco, { exitCode: 2, stderr: 'Error: falta el token de Jira\n    en línea 40' })
  contesta(on, 'Regenerar')
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  expect(await ui.find({ type: 'Text', text: /salió con 2\. Error: falta/ })).toBeDefined()
  // La mesa de antes sigue puesta: lo que falló es la generación, no la lectura.
  expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
  await ui.unmount()
})

test('el guion de /config manda sobre la cabecera y sobre la convención', { options: { generador: 'tool/mio.js' } }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el de la cabecera')
  disco.set(`${ROOT}/tool/mio.js`, '// el mío')
  abre(on)
  const corridos = conGuion(on, disco)
  contesta(on, 'Regenerar')
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  expect(corridos.filter(c => c[0] === 'node')).toEqual([['node', 'tool/mio.js']])
  await ui.unmount()
})

/** El Jira del generador del mod, como lo dejaría `/config`. */
const CON_JIRA = {
  jiraUrl: 'https://equipo.atlassian.net',
  jiraEmail: 'yo@equipo.test',
  jiraToken: 'secreto',
  jiraProyecto: 'abc',
}

/** Un issue de Jira con lo que lee el generador. */
function issue(
  key: string,
  quien: string | undefined,
  extra: { labels?: string[]; enCurso?: boolean; subtarea?: boolean } = {},
): object {
  return {
    key,
    fields: {
      summary: `Lo de ${key}`,
      labels: extra.labels ?? [],
      updated: '2026-11-14T10:00:00.000+0100',
      priority: { name: 'High' },
      status: { statusCategory: { key: extra.enCurso ? 'indeterminate' : 'new' } },
      issuetype: { name: extra.subtarea ? 'Sub-task' : 'Task', subtask: extra.subtarea === true, hierarchyLevel: extra.subtarea ? -1 : 0 },
      assignee: quien === undefined ? null : { accountId: quien, displayName: quien === 'yo' ? 'Yo' : 'Ana' },
    },
  }
}

/**
 * Un Jira Cloud falso detrás de `$.http.fetch`, que contesta por la consulta.
 *
 * Lo que devuelve es pequeño y con las cuentas hechas a mano: 2 cierres míos y
 * 1 de Ana (más una subtarea, que no cuenta), 1 abierto mío, 1 de Ana y 1 sin
 * asignar. Así el pulso tiene que salir `carrera: 2/1 1/1` y `meta: 6`.
 */
function conJiraFalso(on: On, status = 200): string[] {
  const pedidas: string[] = []
  on('http.fetch', async (_, e) => {
    pedidas.push(e.url)
    const responde = (cuerpo: unknown) => ({
      value: { status, ok: status === 200, headers: {}, text: status === 200 ? JSON.stringify(cuerpo) : '{}' },
    })
    if (e.url.endsWith('/rest/api/3/myself')) return responde({ accountId: 'yo', displayName: 'Yo' })
    // El cuerpo puede llegar como texto o como base64; el generador manda texto.
    const body = e.init?.body
    const jql = String((JSON.parse(typeof body === 'string' ? body : '{}') as { jql?: string }).jql ?? '')
    if (jql.includes('currentUser()'))
      return responde({ isLast: true, issues: [issue('ABC-1', 'yo', { labels: ['pagos'], enCurso: true }), issue('ABC-2', 'ana')] })
    if (jql.includes('created >='))
      return responde({ isLast: true, issues: [issue('ABC-9', 'ana')] })
    if (jql.includes('resolutiondate'))
      return responde({
        isLast: true,
        issues: [issue('ABC-3', 'yo'), issue('ABC-4', 'yo'), issue('ABC-5', 'ana'), issue('ABC-6', 'yo', { subtarea: true })],
      })
    return responde({ isLast: true, issues: [issue('ABC-1', 'yo'), issue('ABC-7', 'ana'), issue('ABC-8', undefined)] })
  })
  return pedidas
}

test('con Jira en /config la ↻ usa el generador del mod, aunque la cabecera nombre una copia vieja', { options: CON_JIRA }, async ($, on) => {
  // La copia vieja: está en disco y la cabecera la nombra, pero no escribe pulso.
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// la copia de antes del pulso')
  abre(on)
  const corridos = conGuion(on, disco)
  const preguntas = contesta(on, 'Regenerar')
  const pedidas = conJiraFalso(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  // El diálogo dice de dónde salen el proyecto y el Team: /config es global.
  expect(preguntas).toEqual(['¿Regenerar la mesa con el generador de mi-mesa (equipo.atlassian.net · ABC · de /config: este repo no tiene .mi-mesa.json)?'])
  // Ningún guion: el de la cabecera no corre.
  expect(corridos.filter(c => c[0] === 'node')).toEqual([])
  expect(pedidas.every(u => u.startsWith('https://equipo.atlassian.net/rest/api/3/'))).toBe(true)
  const escrita = disco.get(MESA_FILE) ?? ''
  expect(escrita).toContain('**Generado** por `mi-mesa`')
  // La subtarea cerrada cuenta: el pulso es del trabajo hoja (1.19.0).
  expect(escrita).toContain('carrera: 3/1 1/1')
  expect(escrita).toContain('meta: 7')
  expect(escrita).toContain('tuyos: 3')
  // La mesa es por persona: queda fuera de git en este clon.
  expect(disco.get(`${ROOT}/.git/info/exclude`) ?? '').toContain('/docs/MI-MESA.md')
  // El panel ya enseña la mesa nueva, sin guion, con su ticket y sin la pista.
  // Con la URL de Jira la clave es su propio botón, entre la marca y el resto.
  expect(await ui.find({ type: 'Text', text: /^▶ ✅ $/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'abrir-ABC-1' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ ALTA Lo de ABC-1/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Sin pulso/ })).toBeUndefined()
  await ui.unmount()
})

test('si Jira rechaza el token, el panel lo dice y la mesa de antes se queda', { options: CON_JIRA }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  abre(on)
  conGuion(on, disco)
  contesta(on, 'Regenerar')
  conJiraFalso(on, 401)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  expect(await ui.find({ type: 'Text', text: /no acepta el correo y el token/ })).toBeDefined()
  expect(disco.get(MESA_FILE)).toEqual(MD)
  await ui.unmount()
})

test('sin pulso y sin Jira en /config, el panel dice cómo tenerlo', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /Sin pulso: pon el Jira en \.mi-mesa\.json o en \/config/ })).toBeDefined()
  await ui.unmount()
})

test('si la mesa dice por qué no trae pulso, el panel enseña el motivo', { options: CON_JIRA }, async ($, on) => {
  ficheros(on, ROOT, `${MD}\n## Lo que NO está aquí\n\n- ⚠️ Sin pulso de la semana: Jira contestó 500.\n`)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /^Sin pulso: Jira contestó 500$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /pon tu Jira/ })).toBeUndefined()
  await ui.unmount()
})

test('con Jira en /config y una mesa de antes, sin pulso ni motivo, el panel pide la ↻', { options: CON_JIRA }, async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /Sin pulso: pulsa la ↻/ })).toBeDefined()
  await ui.unmount()
})

test('decir que no deja la mesa como estaba y no corre nada', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  const corridos = conGuion(on, disco)
  contesta(on, 'Dejarlo')
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  expect(corridos.filter(c => c[0] === 'node')).toEqual([])
  expect(await ui.find({ type: 'Text', text: /generada 2026-10-07/ })).toBeDefined()
  // Y el botón vuelve a estar: no se queda colgado en «preguntando».
  expect(await ui.find({ type: 'Button', key: 'regenerar' })).toBeDefined()
  await ui.unmount()
})

test('un diálogo que no se contesta tampoco corre nada', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  const corridos = conGuion(on, disco)
  contesta(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  expect(corridos.filter(c => c[0] === 'node')).toEqual([])
  expect(await ui.find({ type: 'Button', key: 'regenerar' })).toBeDefined()
  await ui.unmount()
})

test('la ↻ va dentro de la barra del título, pegada a su borde derecho', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  const barra = await ui.find({ type: 'Text', text: /^ MI MESA · BACKEND_LANZADERA +$/ })
  const boton = await ui.find({ type: 'Button', key: 'regenerar' })
  // La barra deja justo el hueco del glifo y sus dos espacios: las dos piezas
  // suman el ancho de la fila. Rellenándola a ancho completo, el botón se sale.
  expect(barra?.text.length).toEqual(53)
  expect(boton?.text).toEqual(' ↻ ')
  // `plain`: sin él el terminal le dibuja sus corchetes, y dentro de la barra
  // eso es un botón pegado encima del título en vez de parte de él.
  expect(boton?.props.plain).toEqual(true)
  // Y el glifo lleva el fondo de la barra, no el del panel: por eso va como
  // `Text` hijo y no como `label`, que un `Button` no tiene `inverse` propio.
  expect(JSON.stringify(boton?.children)).toContain('"inverse":true')
  await ui.unmount()
})

test('sin botón la barra del título vuelve a ser de ancho completo', async ($, on) => {
  // Sin guion no hay hueco que dejarle: el título se queda la fila entera.
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  const barra = await ui.find({ type: 'Text', text: /^ MI MESA · BACKEND_LANZADERA +$/ })
  expect(barra?.text.length).toEqual(56)
  await ui.unmount()
})

test('mientras corre, el aviso entra en la barra y se queda con el hueco', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  // Un `process.run` que no vuelve deja el panel en mitad de la regeneración,
  // que es el estado que no se puede ver de otra manera.
  on('process.run', async (_, e) => {
    if (e.argv[0] === 'node') await new Promise(() => {})
    return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  contesta(on, 'Regenerar')
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  expect(await ui.find({ type: 'Text', text: /REGENERANDO…/ })).toBeDefined()
  // Y no se deja pulsar otra vez: el aviso ocupa el sitio del botón.
  expect(await ui.find({ type: 'Button', key: 'regenerar' })).toBeUndefined()
  await ui.unmount()
})

/** Una mesa de un hilo con `n` tickets, que es lo que no cabe en el panel. */
function mesaLarga(n: number): string {
  const filas = Array.from(
    { length: n },
    (_, i) => `▶  LAN-${3000 + i}  ALTA Lo que toca en el ticket ${3000 + i}  +otro-hilo`,
  )
  return [
    '> 🤖 **Generado** por `scripts/qa/listar-mi-mesa.js` el 2026-10-07, para **X**.',
    '',
    '## hilo-largo (30) — hoy',
    '',
    '```',
    ...filas,
    '```',
  ].join('\n')
}

test('la mesa que no cabe se corta en una ventana y dice por dónde va', async ($, on) => {
  ficheros(on, ROOT, mesaLarga(30))
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    // 20 filas de cuerpo: la mesa trae 31 (el rótulo del hilo y 30 tickets).
    props: { scroll: { offset: 0, bodyRows: 20 } } as never,
    requestId: 'mi-mesa',
  })
  // Lo de arriba se pinta; lo de abajo, no: la ventana empieza por el principio.
  expect(await ui.find({ type: 'Text', text: /LAN-3000/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /LAN-3029/ })).toBeUndefined()
  // Y se dice, que una mesa cortada no se distingue de una que se acaba ahí.
  expect(await ui.find({ type: 'Text', text: / 1-\d+\/31 / })).toBeDefined()
  await ui.unmount()
})

test('las flechas mueven la ventana de la mesa, no el cuerpo del panel', async ($, on) => {
  ficheros(on, ROOT, mesaLarga(30))
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const props = { scroll: { offset: 0, bodyRows: 20 } } as never
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props,
    requestId: 'mi-mesa',
  })
  // Arriba del todo no hay nada que subir, y las dos flechas están puestas.
  expect(await ui.find({ type: 'Button', key: 'subir' })).toBeDefined()
  await ui.press({ key: 'bajar' })
  await ui.redraw(props)
  // Lo que estaba fuera entra, y lo de arriba sale: la ventana se movió.
  expect(await ui.find({ type: 'Text', text: /LAN-3012/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /LAN-3000/ })).toBeUndefined()
  // Otra flecha más y se llega al final, sin pasarse: la última fila es la 31
  // de 31, y de ahí no baja por mucho que se pulse.
  await ui.press({ key: 'bajar' })
  await ui.press({ key: 'bajar' })
  await ui.redraw(props)
  expect(await ui.find({ type: 'Text', text: /LAN-3029/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /-31\/31 / })).toBeDefined()
  // Y vuelve: subir deja otra vez el principio de la mesa.
  await ui.press({ key: 'subir' })
  await ui.press({ key: 'subir' })
  await ui.press({ key: 'subir' })
  await ui.redraw(props)
  expect(await ui.find({ type: 'Text', text: /LAN-3000/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: / 1-\d+\/31 / })).toBeDefined()
  await ui.unmount()
})

test('la mesa que cabe entera no gana flechas ni indicador', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  expect(await ui.find({ type: 'Button', key: 'bajar' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /\d+-\d+\/\d+/ })).toBeUndefined()
  await ui.unmount()
})

/**
 * La mesa con el marcador: una fila más en la cabecera de la sección, con las
 * cifras de la semana del Team y sin nombres.
 */
const CON_PULSO = [
  MD,
  '',
  '## Pulso de la semana',
  '',
  '```',
  'tramo: MAR-LUN',
  'abren: 62',
  'cierran: 57',
  'subtareas: 31',
  'tuyos: 18',
  'puesto: 2',
  'personas: 9',
  '```',
].join('\n')

test('el panel pinta el marcador de la semana cuando la mesa lo trae', async ($, on) => {
  ficheros(on, ROOT, CON_PULSO)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 80, scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  expect(await ui.find({ type: 'Text', text: /SEMANA MAR-LUN/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '+ 62' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '- 57' })).toBeDefined()
  // La mesa las cuenta y la fila no las pinta.
  expect(await ui.find({ type: 'Text', text: /subt/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: '▼5' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'tú 18 · 2.º/9' })).toBeDefined()
  // La sección del pulso no es un hilo: no entra en la cuenta de la mesa.
  expect(await ui.find({ type: 'Text', text: /2 tickets · 2 hilos/ })).toBeDefined()
  // Y la mesa sigue puesta debajo.
  expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
  await ui.unmount()
})

/** La mesa cuyo guion todavía no escribe la sección se pinta como siempre. */
test('sin la sección del pulso el panel no deja la fila en blanco', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 80, scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  expect(await ui.find({ type: 'Text', text: /SEMANA/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
  await ui.unmount()
})

/**
 * El marcador se queda una fila de la cabecera, así que la ventana de la mesa
 * tiene una menos: contarla de menos corre la ventana y la última línea se
 * pierde por debajo del corte sin que nada lo diga.
 *
 * Las dos mesas se comparan en un solo test y reescribiendo el fichero con
 * `pon`, que es como lo reescribe el guion de verdad: los hooks del disco en
 * memoria se registran una vez por test, antes de la primera llamada a `$`.
 */
// Desde la 1.12.1 la mesa sin pulso lleva siempre una línea que lo dice —la
// pista, o el motivo—, así que no hay estado sin una de las dos: se mide que
// cada una cuesta su fila y que el marcador ocupa la de la pista.
test('el marcador le cuesta a la mesa una fila, y la cuenta lo dice', { options: CON_JIRA }, async ($, on) => {
  const lineas = ['> 🤖 **Generado** por `scripts/qa/listar-mi-mesa.js` el 2026-10-07, para **X**.', '']
  for (let i = 0; i < 6; i++) {
    lineas.push(`## hilo-${i} (1) — hoy`, '', '```', `·  LAN-${100 + i}  med  Lo que sea del hilo ${i}`, '```', '')
  }
  const base = lineas.join('\n')
  const disco = ficheros(on, ROOT, base)
  sinGit(on)
  abre(on)
  /** Dónde va la ventana de la mesa, tal como la línea de la cuenta lo dice. */
  const ventana = async (): Promise<string> => {
    await $.command.run({ command: 'mi-mesa', args: '' } as never)
    const ui = await $.ui.mount({
      plugin: 'mi-mesa',
      surface: 'terminal',
      component: 'Pane',
      // 16 filas de cuerpo, una para el pie: la mesa se queda 12 y no caben sus 17 líneas.
      props: { bodyColumns: 80, scroll: { offset: 0, bodyRows: 16 } } as never,
      requestId: 'mi-mesa',
    })
    const cuenta = await ui.find({ type: 'Text', text: /\d+-\d+\/\d+/ })
    const texto = typeof cuenta?.text === 'string' ? cuenta.text : ''
    await ui.unmount()
    return /(\d+-\d+\/\d+)/.exec(texto)?.[1] ?? ''
  }
  // Sin pulso, la pista «pulsa la ↻» se queda una fila.
  expect(await ventana()).toBe('1-7/17')
  pon(disco, `${ROOT}/docs/MI-MESA.md`, `${base}\n## Pulso\n\n\`\`\`\nabren: 62\ncierran: 57\n\`\`\`\n`)
  expect(await ventana()).toBe('1-7/17')
})

/**
 * Las dos líneas de cifras van **en negritas**, y es una decisión que se pierde
 * en silencio: con una en gris y la otra en color no se leen como el par que
 * son, y nada falla al volver a apagarlas.
 *
 * El `dimColor` **no** vuelve con ellas: `bold` y `dimColor` se pelean —uno baja
 * la intensidad y el otro la sube— y cada terminal resuelve ese par a su
 * manera, así que en el panel no se usan juntos en ninguna parte.
 */
test('la cuenta y el marcador van en negritas, y sin dimColor', async ($, on) => {
  ficheros(on, ROOT, CON_PULSO)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 80, scroll: { offset: 0, bodyRows: 40 } } as never,
    requestId: 'mi-mesa',
  })
  for (const texto of [/2 tickets · 2 hilos/, /SEMANA MAR-LUN/, '+ 62', '- 57', '▼5', 'tú 18 · 2.º/9'] as const) {
    const nodo = await ui.find({ type: 'Text', text: texto })
    expect(nodo, `falta la línea ${texto}`).toBeDefined()
    const props = (nodo?.props ?? {}) as { bold?: unknown; dimColor?: unknown }
    expect(props.bold, `${texto} tiene que ir en negritas`).toBe(true)
    expect(props.dimColor, `${texto} no puede ir apagada`).not.toBe(true)
  }
  await ui.unmount()
})

/**
 * El caso de la 1.6.1: post-it, marcador y tickets con dueños largos en un
 * panel estrecho. Las líneas con dueño se pasaban del ancho, envolvían, y la
 * caja de arriba encogía la fila del marcador hasta dejarla en cero.
 */
const CON_DUENOS = [
  '> 🤖 **Generado** por `scripts/qa/listar-mi-mesa.js` el 2026-11-13, para **X**.',
  '',
  '## bucle-sondeo-sin-latido (6) — hoy',
  '',
  '```',
  ...Array.from(
    { length: 12 },
    (_, i) =>
      `🚧 📖 LAN-${3100 + i}  ALTA Mandar positionAgeMs en el probe-ack y medir la latencia  → María Fernanda de los Ángeles Pérez-Villalobos`,
  ),
  '```',
  '',
  '## Pulso de la semana',
  '',
  '```',
  'tramo: MAR-LUN',
  'abren: 62',
  'cierran: 57',
  '```',
].join('\n')

test('con nota y dueños largos ninguna fila pasa del ancho y el marcador sigue', async ($, on) => {
  ficheros(on, ROOT, CON_DUENOS, '# Notas\n- llamar al proveedor\n')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  // 46 y no 44 desde la 1.21.0: el 👁️ y el ▶️ son emojis de dos columnas
  // cada uno, y a 44 el dueño se quedaba en «Marí…».
  const ancho = 46
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: ancho, scroll: { offset: 0, bodyRows: 24 } } as never,
    requestId: 'mi-mesa',
  })
  expect(await ui.find({ type: 'Text', text: /SEMANA MAR-LUN/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /LAN-3100/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /→ María/ })).toBeDefined()
  for (const t of await ui.findAll({ type: 'Text' })) {
    const texto = typeof t.text === 'string' ? t.text : ''
    expect(anchoEnTerminal(texto)).toBeLessThanOrEqual(ancho)
  }
  await ui.unmount()
})

test('la barra del título lleva la versión del manifiesto, pegada a MI MESA', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(MANIFIESTO, JSON.stringify({ name: 'mi-mesa', version: '9.9.9' }))
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { bodyColumns: 80, scroll: { offset: 0, bodyRows: 30 } } as never,
    requestId: 'mi-mesa',
  })
  expect(await ui.find({ type: 'Text', text: /^ MI MESA v9\.9\.9 · BACKEND_LANZADERA / })).toBeDefined()
  await ui.unmount()
})


/**
 * Las órdenes con las que el panel intentó abrir una URL, y un `process.run`
 * que las finge: `funciona` dice cuál sale con 0. Las demás llamadas —git, el
 * historial— salen con 1, como en `sinGit`.
 */
function navegador(on: On, funciona: (orden: string) => boolean = o => o === 'open'): string[][] {
  const intentos: string[][] = []
  on('process.run', async (_, e) => {
    const esAbrir = String(e.argv[e.argv.length - 1] ?? '').startsWith('https://')
    if (esAbrir) intentos.push([...e.argv])
    return {
      value: {
        exitCode: esAbrir && funciona(String(e.argv[0])) ? 0 : 1,
        stdout: '',
        stderr: '',
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    }
  })
  return intentos
}

/** El sistema que contesta `$.session.machine()`. */
function sistema(on: On, sysname: string, release: string): void {
  on('session.machine', async () => ({
    value: { sysname, release, machine: 'x86_64', packageManagers: [], runtimes: [] },
  }))
}

/** Lo que el mod envió como prompt. */
function enviados(on: On): { text: string; asUser?: boolean }[] {
  const lista: { text: string; asUser?: boolean }[] = []
  on('prompt.submit', async (_, e) => {
    lista.push({ text: e.text, asUser: (e.origin as { asUser?: boolean } | undefined)?.asUser })
    return { text: e.text }
  })
  return lista
}

test('la clave abre el ticket en Jira con la URL de /config', { options: { jiraUrl: 'https://acme.atlassian.net/' } }, async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  sistema(on, 'Darwin', '24.1.0')
  const abiertos = navegador(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'abrir-LAN-2669' })
  expect(abiertos).toEqual([['open', 'https://acme.atlassian.net/browse/LAN-2669']])
  await ui.unmount()
})

test('sin URL de Jira la clave es texto, pero el ▶️ sigue', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Button', key: 'abrir-LAN-2669' })).toBeUndefined()
  expect(await ui.find({ type: 'Button', key: 'arrancar-LAN-2669' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
  await ui.unmount()
})

test('el ▶️ pregunta y envía la frase por defecto como tuya', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  const preguntas = contesta(on, 'Arrancar')
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'arrancar-LAN-2669' })
  expect(preguntas).toEqual(['¿Arrancar LAN-2669? Se enviará «arranca LAN-2669». Para añadirle algo, escríbelo.'])
  expect(lista).toEqual([{ text: 'arranca LAN-2669', asUser: true }])
  await ui.unmount()
})

test(
  'el ▶️ usa la frase de /config y le pega lo que escribas',
  { options: { fraseArrancar: 'arranca {clave} según docs/FLUJO.md previa revisión del ticket' } },
  async ($, on) => {
    ficheros(on, ROOT, MD)
    sinGit(on)
    abre(on)
    contesta(on, 'y ojo que staging cambió')
    const lista = enviados(on)
    await $.command.run({ command: 'mi-mesa', args: '' } as never)
    const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
    await ui.press({ key: 'arrancar-LAN-2669' })
    expect(lista.map(p => p.text)).toEqual([
      'arranca LAN-2669 según docs/FLUJO.md previa revisión del ticket y ojo que staging cambió',
    ])
    await ui.unmount()
  },
)

test('«Explicar de qué va» pide la explicación sin arrancar, y la marca 👉 se queda (1.33.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  contesta(on, 'Explicar de qué va')
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  leido(await $.tool.call({ tool: 'mcp__mi-mesa__siguiente', clave: 'LAN-2669' } as never))
  await ui.press({ key: 'arrancar-LAN-2669' })
  expect(lista).toEqual([
    {
      text: 'explícame de qué va el ticket LAN-2669: qué pide, por qué y qué tocaría. Solo explícalo, no lo arranques ni cambies nada',
      asUser: true,
    },
  ])
  // Solo la de la fila: la línea de «¿Qué toca ahora?» también empieza por 👉.
  expect(await ui.findAll({ type: 'Text', text: /^👉 $/u })).toHaveLength(1)
  await ui.unmount()
})

test('el ▶️ no envía nada con Dejarlo', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  contesta(on, 'Dejarlo')
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'arrancar-LAN-2669' })
  expect(lista).toEqual([])
  await ui.unmount()
})

test('el ▶️ no envía nada con escape o sin nadie a quien preguntar', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  contesta(on)
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'arrancar-LAN-2669' })
  expect(lista).toEqual([])
  await ui.unmount()
})


/** Los tipos de los hijos directos de la caja con esa clave, en el árbol dibujado. */
function hijosDe(arbol: unknown, clave: string): string[] | undefined {
  const nodo = arbol as { type?: unknown; key?: unknown; children?: unknown; props?: { key?: unknown; children?: unknown } } | null
  if (!nodo || typeof nodo !== 'object') return undefined
  const hijos = ([] as unknown[]).concat(nodo.children ?? nodo.props?.children ?? []).flat(Infinity)
  if (nodo.key === clave || nodo.props?.key === clave) {
    return hijos.map(c => String((c as { type?: unknown } | null)?.type ?? typeof c))
  }
  for (const c of hijos) {
    const r = hijosDe(c, clave)
    if (r) return r
  }
  return undefined
}

test('la línea del ticket es una sola fila: marca, clave, resto, 👁️ y ▶️ como hermanos', { options: { jiraUrl: 'https://acme.atlassian.net' } }, async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  // Un Fragment en medio se dibujaba como columna y partía la línea en tres filas.
  expect(hijosDe(await ui.drawn(), 'LAN-2669')).toEqual(['Text', 'Button', 'Text', 'Text', 'Button', 'Text', 'Button'])
  await ui.unmount()
})

const JIRA = { options: { jiraUrl: 'https://acme.atlassian.net' } }
const URL_2669 = 'https://acme.atlassian.net/browse/LAN-2669'

/** Monta el panel y pulsa la clave de LAN-2669. */
async function pulsaClave($: Parameters<NonNullable<Parameters<typeof test>[2]>>[0]): Promise<void> {
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'abrir-LAN-2669' })
  await ui.unmount()
}

test('en Windows la clave abre con rundll32, sin pasar por cmd', JIRA, async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  sistema(on, 'Windows_NT', '10.0.22631')
  const intentos = navegador(on, o => o === 'rundll32.exe')
  await pulsaClave($)
  expect(intentos).toEqual([['rundll32.exe', 'url.dll,FileProtocolHandler', URL_2669]])
})

test('en WSL sin wslu la clave cae al rundll32 de Windows', JIRA, async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  sistema(on, 'Linux', '5.15.153.1-microsoft-standard-WSL2')
  const intentos = navegador(on, o => o === 'rundll32.exe')
  await pulsaClave($)
  expect(intentos.map(o => o[0])).toEqual(['wslview', 'rundll32.exe'])
})

test('si nada abre el navegador, la dirección se copia y el aviso lo dice', JIRA, async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  sistema(on, 'Linux', '6.8.0-48-generic')
  navegador(on, () => false)
  const copiado: string[] = []
  const avisos: string[] = []
  on('ui.copy', async (_, e) => {
    copiado.push(e.text)
    return { value: { isCopied: true as const } }
  })
  on('ui.toast', async (_, e) => {
    avisos.push((e as { text: string }).text)
    return { value: undefined }
  })
  await pulsaClave($)
  expect(copiado).toEqual([URL_2669])
  expect(avisos).toEqual([`No se pudo abrir el navegador; la dirección quedó copiada: ${URL_2669}`])
})

/** La mesa de siempre, con la instancia de Jira en la cabecera. */
const MD_JIRA = MD.replace('\n\n## ', '\n> Jira: https://otra.atlassian.net\n\n## ')

test('la instancia de la mesa manda sobre la URL de /config', JIRA, async ($, on) => {
  ficheros(on, ROOT, MD_JIRA)
  abre(on)
  sistema(on, 'Darwin', '24.1.0')
  const intentos = navegador(on)
  await pulsaClave($)
  expect(intentos).toEqual([['open', 'https://otra.atlassian.net/browse/LAN-2669']])
})

test('con la instancia en la mesa la clave abre aunque /config no tenga URL', async ($, on) => {
  ficheros(on, ROOT, MD_JIRA)
  abre(on)
  sistema(on, 'Darwin', '24.1.0')
  const intentos = navegador(on)
  await pulsaClave($)
  expect(intentos).toEqual([['open', 'https://otra.atlassian.net/browse/LAN-2669']])
})


test('el panel pinta las subtareas debajo de su historia y el padre ajeno sin ▶️', async ($, on) => {
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-11-30, para **X**.',
    '',
    '## pagos (3)',
    '',
    '```',
    '▶  📖 LAN-10    ALTA Login con firma  [2/4]',
    '▶  ✅ LAN-11    med  Validar firma  ↑LAN-10',
    '↑  📖 LAN-20    med  Pagos recurrentes  → Ana',
    '·  ✅ LAN-21    med  Reintentar cobro  ↑LAN-20',
    '```',
  ].join('\n')
  ficheros(on, ROOT, md)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  // El padre de contexto ocupa fila, pero no es ticket tuyo.
  expect(await ui.find({ type: 'Text', text: /3 tickets · 1 hilos/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Login con firma 2\/4/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^  └ ▶ LAN-11 med  Validar firma/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^  📖 LAN-20 med  Pagos recurrentes → Ana/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^  └ · LAN-21 med  Reintentar cobro/ })).toBeDefined()
  // Un ▶️ por ticket tuyo: el padre de Ana no se arranca desde tu mesa.
  expect(await ui.findAll({ type: 'Button', text: /^▶️$/ })).toHaveLength(3)
  await ui.unmount()
})


test('el 👁️ despliega el título entero debajo de la fila y lo vuelve a cerrar (1.21.0)', async ($, on) => {
  const largo = 'La limpieza de tokens FCM muertos borra en auth y en el almacén de dispositivos sin avisar al cliente'
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-12-05, para **X**.',
    '',
    '## pagos (2)',
    '',
    '```',
    `▶  🐞 LAN-30    ALTA ${largo}`,
    '·  ✅ LAN-31    med  Corto',
    '```',
  ].join('\n')
  ficheros(on, ROOT, md)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  // Un ojo por ticket, y cerrado: el título no se ve hasta pulsarlo.
  expect(await ui.findAll({ type: 'Button', text: /^👁️$/ })).toHaveLength(2)
  expect(await ui.find({ type: 'Text', text: /sin avisar al cliente/ })).toBeUndefined()
  await ui.press({ key: 'leer-LAN-30' })
  // Entero, envuelto en varias filas sangradas: juntas dicen el título.
  const filas = (await ui.findAll({ type: 'Text' })).map(t => String(t.text)).filter(x => x.startsWith('    '))
  expect(filas.length).toBeGreaterThan(1)
  expect(filas.map(x => x.trim()).join(' ')).toBe(largo)
  // Abrir otro cierra el anterior.
  await ui.press({ key: 'leer-LAN-31' })
  expect(await ui.find({ type: 'Text', text: /sin avisar al cliente/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: '    Corto' })).toBeDefined()
  // Y pulsar el mismo lo cierra.
  await ui.press({ key: 'leer-LAN-31' })
  expect(await ui.find({ type: 'Text', text: '    Corto' })).toBeUndefined()
  await ui.unmount()
})

test('el 👁️ de uno bloqueado nombra debajo del título todo lo que lo bloquea (1.43.0)', async ($, on) => {
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-12-19, para **X**.',
    '',
    '## pagos (1)',
    '',
    '```',
    '🚧 📖 LAN-2771  ALTA Reintentar el cobro  ⛔LAN-2763,LAN-2780  *2026-12-19',
    '```',
  ].join('\n')
  ficheros(on, ROOT, md)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /Lo bloquean/ })).toBeUndefined()
  await ui.press({ key: 'leer-LAN-2771' })
  const filas = (await ui.findAll({ type: 'Text' })).map(t => String(t.text)).filter(x => x.startsWith('    '))
  expect(filas.map(x => x.trim()).join(' ')).toBe('Reintentar el cobro ⛔ Lo bloquean LAN-2763, LAN-2780')
  await ui.unmount()
})

test('la herramienta siguiente marca el ticket con 👉 y el ▶️ de ese ticket la quita (1.22.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  contesta(on, 'Arrancar')
  enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: '👉 ' })).toBeUndefined()
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__siguiente', clave: 'lan-2678' } as never))
  expect(dicho).toBe('LAN-2678 quedó marcado en el panel como el siguiente.')
  // Una sola marca, delante de la fila de LAN-2678.
  expect(await ui.findAll({ type: 'Text', text: '👉 ' })).toHaveLength(1)
  // Sin URL de Jira la clave es texto: la fila son 5 hijos, y la marcada uno más.
  expect(hijosDe(await ui.drawn(), 'LAN-2669')).toHaveLength(5)
  expect(hijosDe(await ui.drawn(), 'LAN-2678')).toHaveLength(6)
  // Otra propuesta mueve la marca.
  leido(await $.tool.call({ tool: 'mcp__mi-mesa__siguiente', clave: 'LAN-2669' } as never))
  expect(hijosDe(await ui.drawn(), 'LAN-2678')).toHaveLength(5)
  expect(hijosDe(await ui.drawn(), 'LAN-2669')).toHaveLength(6)
  // Arrancado, deja de ser propuesta.
  await ui.press({ key: 'arrancar-LAN-2669' })
  expect(await ui.find({ type: 'Text', text: '👉 ' })).toBeUndefined()
  await ui.unmount()
})

test('cada ticket en el color de su dueño: tuyo sin color, sin asignar en gris, ajeno en el suyo (1.23.0)', async ($, on) => {
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-11-30, para **X**.',
    '',
    '## pagos (4)',
    '',
    '```',
    '▶  ✅ LAN-10    med  Mío en curso',
    '·  ✅ LAN-11    med  Mío sin empezar',
    '·  ✅ LAN-12    med  De nadie  → sin asignar',
    '▶  ✅ LAN-13    med  De Ana en curso  → Ana Pérez',
    '·  ✅ LAN-14    med  De Ana sin empezar  → Ana Pérez',
    '```',
  ].join('\n')
  ficheros(on, ROOT, md)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  const ana = colorDe('Ana Pérez')
  const props = async (re: RegExp) => ((await ui.find({ type: 'Text', text: re })) as { props?: Record<string, unknown> } | undefined)?.props ?? {}
  expect(await props(/LAN-10 med  Mío en curso/)).not.toHaveProperty('color')
  expect(await props(/LAN-10 med  Mío en curso/)).not.toHaveProperty('dimColor')
  expect(await props(/LAN-11 med  Mío sin empezar/)).toMatchObject({ dimColor: true })
  expect(await props(/LAN-12 med  De nadie/)).toMatchObject({ color: GRIS.tenue, italic: true })
  expect(await props(/LAN-13 med  De Ana en curso/)).toMatchObject({ color: ana.pleno })
  expect(await props(/LAN-14 med  De Ana sin empezar/)).toMatchObject({ color: ana.tenue })
  expect(await props(/LAN-14 med  De Ana sin empezar/)).not.toHaveProperty('dimColor')
  await ui.unmount()
})

test('el 👉 de una subtarea va en su sangría y no descuadra el árbol (1.22.1)', async ($, on) => {
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-11-30, para **X**.',
    '',
    '## pagos (3)',
    '',
    '```',
    '▶  📖 LAN-10    ALTA Login con firma  [0/2]',
    '·  ✅ LAN-11    med  Validar firma  ↑LAN-10',
    '·  ✅ LAN-12    med  Rotar claves  ↑LAN-10',
    '```',
  ].join('\n')
  ficheros(on, ROOT, md)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  leido(await $.tool.call({ tool: 'mcp__mi-mesa__siguiente', clave: 'LAN-11' } as never))
  // El dedo ocupa los dos espacios de la sangría: el `├` sigue en la columna
  // del `└` de su hermana.
  expect(await ui.findAll({ type: 'Text', text: /^👉$/ })).toHaveLength(1)
  expect(await ui.find({ type: 'Text', text: /^├ · LAN-11 med  Validar firma/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^  └ · LAN-12 med  Rotar claves/ })).toBeDefined()
  // Un ticket de primer nivel no tiene sangría: ahí el 👉 va delante, con su espacio.
  leido(await $.tool.call({ tool: 'mcp__mi-mesa__siguiente', clave: 'LAN-10' } as never))
  expect(await ui.find({ type: 'Text', text: /^👉$/ })).toBeUndefined()
  expect(await ui.findAll({ type: 'Text', text: '👉 ' })).toHaveLength(1)
  expect(await ui.find({ type: 'Text', text: /^  ├ · LAN-11 med  Validar firma/ })).toBeDefined()
  await ui.unmount()
})

test('la marca del siguiente se guarda en .mi-mesa.local.json y el ▶️ la borra (1.24.0)', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.local.json`, '{\n  "supervision": true\n}\n')
  sinGit(on)
  abre(on)
  contesta(on, 'Arrancar')
  enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  leido(await $.tool.call({ tool: 'mcp__mi-mesa__siguiente', clave: 'LAN-2669' } as never))
  // Junto a lo que ya hubiera: la supervisión no se pierde.
  expect(JSON.parse(disco.get(`${ROOT}/.mi-mesa.local.json`) ?? '{}')).toEqual({ supervision: true, siguiente: 'LAN-2669' })
  expect(disco.get(`${ROOT}/.git/info/exclude`)).toContain('/.mi-mesa.local.json')
  await ui.press({ key: 'arrancar-LAN-2669' })
  expect(JSON.parse(disco.get(`${ROOT}/.mi-mesa.local.json`) ?? '{}')).toEqual({ supervision: true })
  await ui.unmount()
})

test('tras limpiar el contexto, la marca guardada vuelve si el ticket sigue en la mesa (1.24.0)', async ($, on) => {
  // Una sesión nueva con el atom vacío: lo que queda es el disco.
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.local.json`, '{ "siguiente": "LAN-2678" }')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.findAll({ type: 'Text', text: '👉 ' })).toHaveLength(1)
  expect(hijosDe(await ui.drawn(), 'LAN-2678')).toHaveLength(6)
  await ui.unmount()
})

test('una marca guardada de un ticket que ya no está en la mesa no se pinta y se borra (1.24.0)', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.local.json`, '{ "siguiente": "LAN-9999", "supervision": false }')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: '👉 ' })).toBeUndefined()
  expect(JSON.parse(disco.get(`${ROOT}/.mi-mesa.local.json`) ?? '{}')).toEqual({ supervision: false })
  await ui.unmount()
})

test('la herramienta siguiente no marca una clave que no está en la mesa', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__siguiente', clave: 'LAN-9999' } as never))
  expect(dicho).toBe('LAN-9999 no está en la mesa de este repo; no se marcó nada.')
  expect(await ui.find({ type: 'Text', text: '👉 ' })).toBeUndefined()
  await ui.unmount()
})

/** Responde `$HOME` y nada más: ni git ni guiones. */
function conHome(on: On, casa: string): void {
  on('process.run', async (_, e) => {
    const casaPedida = e.argv[0] === 'sh' && String(e.argv[2] ?? '').includes('$HOME') && !String(e.argv[2]).includes('history')
    return {
      value: { exitCode: casaPedida ? 0 : 1, stdout: casaPedida ? casa : '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
    }
  })
}

test('con .mi-mesa.json en el repo y el jira.env de cada uno, la ↻ genera sin tocar /config', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.json`, JSON.stringify({ proyectos: ['ABC'], credenciales: '~/.config/equipo/jira.env' }))
  disco.set('/home/yo/.config/equipo/jira.env', 'export JIRA_URL=https://equipo.atlassian.net\nexport JIRA_EMAIL=yo@equipo.test\nexport JIRA_TOKEN=del-fichero\n')
  conHome(on, '/home/yo')
  abre(on)
  const preguntas = contesta(on, 'Regenerar')
  const auth: string[] = []
  on('http.fetch', async (_, e) => {
    auth.push(String(e.init?.headers?.Authorization ?? ''))
    return { value: { status: 401, ok: false, headers: {}, text: '{}' } }
  })
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await ui.press({ key: 'regenerar' })
  expect(preguntas).toEqual(['¿Regenerar la mesa con el generador de mi-mesa (equipo.atlassian.net · ABC)?'])
  // El correo y el token del fichero, en base64, hacia la URL del fichero.
  expect(auth[0]).toBe(`Basic ${btoa('yo@equipo.test:del-fichero')}`)
  await ui.unmount()
})

test('un .mi-mesa.json roto se dice en el panel, no se calla', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.json`, '{proyectos')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /\.mi-mesa\.json no es JSON válido/ })).toBeDefined()
  await ui.unmount()
})

test('si el repo nombra un jira.env que no está, se dice antes de pulsar y la ↻ no pregunta', { options: { jiraUrl: 'https://equipo.atlassian.net' } }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.json`, JSON.stringify({ proyectos: ['ABC'], credenciales: '~/.config/equipo/jira.env' }))
  conHome(on, '/home/yo')
  abre(on)
  const preguntas = contesta(on, 'Regenerar')
  const avisos: string[] = []
  on('ui.toast', async (_, e) => {
    avisos.push(e.text)
    return { value: undefined }
  })
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  // Se dice antes de pulsar nada, con la ruta en la que se buscó.
  expect(await ui.find({ type: 'Text', text: /^No encuentro ~\/\.config\/equipo\/jira\.env/ })).toBeDefined()
  // Y la ↻ no pregunta para fallar después: lo repite, y no vuelve al guion.
  await ui.press({ key: 'regenerar' })
  expect(preguntas).toEqual([])
  expect(avisos[0]).toMatch(/^No encuentro ~\/\.config\/equipo\/jira\.env, que nombra \.mi-mesa\.json/)
  await ui.unmount()
})


test('un .mi-mesa.json fuera de la raíz se avisa, en vez de usar el Team de /config callado', { options: { jiraUrl: 'https://e.atlassian.net', jiraProyecto: 'LAN' } }, async ($, on) => {
  ficheros(on, ROOT, MD)
  on('process.run', async (_, e) => ({
    value: {
      exitCode: e.argv[0] === 'find' ? 0 : 1,
      stdout: e.argv[0] === 'find' ? `${ROOT}/scripts/qa/.mi-mesa.json\n` : '',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /^Hay un \.mi-mesa\.json en scripts\/qa/ })).toBeDefined()
  await ui.unmount()
})


test('🔴 un NOTAS.md que es un enlace a fuera del repo ni se pinta ni se toca', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, '- JIRA_TOKEN=secreto\n')
  enlaces.add(`${ROOT}/NOTAS.md`)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /secreto/ })).toBeUndefined()
  const dicho = await $.command.run({ command: 'nota', args: 'otra' } as never)
  expect(JSON.stringify(dicho)).toMatch(/enlace que sale del repo/)
  expect(disco.get(`${ROOT}/NOTAS.md`)).toBe('- JIRA_TOKEN=secreto\n')
  await ui.unmount()
})

test('🔴 una mesa que es un enlace a fuera del repo no se lee', async ($, on) => {
  ficheros(on, ROOT, MD)
  enlaces.add(`${ROOT}/docs/MI-MESA.md`)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /enlace que sale del repo/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /LAN-2669/ })).toBeUndefined()
  await ui.unmount()
})

test('/nota --quitar sin texto no añade una nota que diga «--quitar»', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, '- una\n')
  sinGit(on)
  const dicho = await $.command.run({ command: 'nota', args: '--quitar' } as never)
  expect(JSON.stringify(dicho)).toMatch(/Hace falta decir qué nota se quita/)
  expect(disco.get(`${ROOT}/NOTAS.md`)).toBe('- una\n')
})

test('dos pulsaciones seguidas de la ↻ abren un solo diálogo', { options: CON_JIRA }, async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  conGuion(on, new Map())
  const preguntas = contesta(on, 'Dejarlo')
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  await Promise.all([ui.press({ key: 'regenerar' }), ui.press({ key: 'regenerar' })])
  expect(preguntas).toHaveLength(1)
  await ui.unmount()
})

test('un .mi-mesa.json movido a la raíz quita el aviso sin esperar a que cambie la mesa', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  let perdido = true
  on('process.run', async (_, e) => ({
    value: {
      exitCode: e.argv[0] === 'find' && perdido ? 0 : 1,
      stdout: e.argv[0] === 'find' && perdido ? `${ROOT}/scripts/qa/.mi-mesa.json\n` : '',
      stderr: '',
      isStdoutTruncated: false,
      isStderrTruncated: false,
    },
  }))
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /^Hay un \.mi-mesa\.json en scripts\/qa/ })).toBeDefined()
  perdido = false
  disco.set(`${ROOT}/.mi-mesa.json`, JSON.stringify({ proyectos: ['ABC'] }))
  // El ciclo de 15 s, sin que la mesa haya cambiado.
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  expect(await ui.find({ type: 'Text', text: /^Hay un \.mi-mesa\.json/ })).toBeUndefined()
  // Lo que falta ahora es otra cosa, y se dice: sin URL no hay generador.
  expect(await ui.find({ type: 'Text', text: /^Falta la URL de Jira/ })).toBeDefined()
  await ui.unmount()
})


/** Arranca la sesión como el motor: con lo que el mod registra al empezar contestado. */
async function arranca($: unknown, on: On, root: string): Promise<void> {
  on('command.register', async () => ({ value: undefined }) as never)
  on('tool.register', async () => ({ value: undefined }) as never)
  on('session.start', async (_, e) => e as never)
  on('clock.every', async () => ({ value: undefined }) as never)
  await ($ as { session: { start: (e: unknown) => Promise<unknown> } }).session.start({ source: 'startup', cwd: root })
  // La apertura va sin esperar al arranque; se le da una vuelta.
  const reloj = globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }
  await new Promise<void>(r => reloj.setTimeout(r, 30))
}

test('al empezar, el panel solo se abre en un repo con algo de mi-mesa', async ($, on) => {
  ficheros(on, '/x/RBSistemas/otro/sin_nada')
  sinGit(on)
  const titulos = abre(on)
  await arranca($, on, '/x/RBSistemas/otro/sin_nada')
  expect(titulos).toEqual([])
})

test('al empezar, en un repo con su mesa el panel se abre solo', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  const titulos = abre(on)
  await arranca($, on, ROOT)
  expect(titulos).toEqual(['Mi mesa · backend_lanzadera'])
})


test('la herramienta mesa regenera con el generador sin preguntar, y dice qué hizo', { options: CON_JIRA }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// la copia vieja')
  const corridos = conGuion(on, disco)
  const preguntas = contesta(on, 'Regenerar')
  conJiraFalso(on)
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__mesa', accion: 'regenerar' } as never))
  // Sin diálogo, sin guion: la escribe el generador del mod.
  expect(preguntas).toEqual([])
  expect(corridos.filter(c => c[0] === 'node')).toEqual([])
  expect(disco.get(MESA_FILE) ?? '').toContain('**Generado** por `mi-mesa`')
  expect(dicho).toMatch(/^Mesa regenerada con el generador de mi-mesa: 2 tickets en 2 hilos/)
})

test('la herramienta mesa repite el aviso si falta algo, y no escribe nada', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.json`, JSON.stringify({ proyectos: ['ABC'], credenciales: '~/.config/equipo/jira.env' }))
  conHome(on, '/home/yo')
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__mesa' } as never))
  expect(dicho).toMatch(/^No se regeneró la mesa: No encuentro ~\/\.config\/equipo\/jira\.env/)
  expect(disco.get(MESA_FILE)).toEqual(MD)
})

test('en un repo con su guion, la herramienta mesa no lo corre: le da el comando a Claude', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion del repo')
  const corridos = conGuion(on, disco)
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__mesa' } as never))
  expect(dicho).toMatch(/todavía escribe la mesa con su guion.*herramienta migrar.*córrelo tú: node scripts\/qa\/listar-mi-mesa\.js$/)
  expect(corridos.filter(c => c[0] === 'node')).toEqual([])
})


/**
 * Un Jira que contesta el campo Team y el Team de tus tickets, para `migrar`.
 * El proyecto solo existe en los sitios de `conProyecto` (por defecto, en
 * todos); en los demás, `/project/<clave>` contesta 404 (1.19.1).
 */
function conJiraDeTeams(on: On, conProyecto?: readonly string[], autorizaciones?: string[]): string[] {
  const jqls: string[] = []
  on('http.fetch', async (_, e) => {
    const responde = (cuerpo: unknown) => ({ value: { status: 200, ok: true, headers: {}, text: JSON.stringify(cuerpo) } })
    autorizaciones?.push(`${new URL(e.url).origin} ${String((e.init?.headers as Record<string, string> | undefined)?.Authorization ?? '')}`)
    if (e.url.includes('/rest/api/3/project/')) {
      if (!conProyecto || conProyecto.includes(new URL(e.url).origin)) return responde({ key: e.url.split('/').pop() })
      return { value: { status: 404, ok: false, headers: {}, text: '{"errorMessages":["No project could be found"]}' } }
    }
    if (e.url.endsWith('/rest/api/3/field'))
      return responde([{ id: 'customfield_10001', schema: { custom: 'com.atlassian.jira.plugin.system.customfieldtypes:atlassian-team', customId: 10001 } }])
    if (e.url.endsWith('/rest/api/3/myself')) return responde({ accountId: 'yo', displayName: 'Yo' })
    const body = e.init?.body
    const jql = String((JSON.parse(typeof body === 'string' ? body : '{}') as { jql?: string }).jql ?? '')
    jqls.push(jql)
    if (jql.includes('statusCategory != Done') && !jql.includes('cf['))
      return responde({ isLast: true, issues: [
        { key: 'LAN-1', fields: { customfield_10001: { id: '7d62bf4c-0211-44f8-8533-7c8f50da0fb6', name: 'Backend' } } },
        { key: 'LAN-2', fields: { customfield_10001: { id: '7d62bf4c-0211-44f8-8533-7c8f50da0fb6', name: 'Backend' } } },
      ] })
    return responde({ isLast: true, issues: [issue('LAN-2669', 'yo', { labels: ['pagos'] })] })
  })
  return jqls
}

test('en un repo con guion, el panel dice que la mesa la escribe el guion y cómo migrar', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion del repo')
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount({ plugin: 'mi-mesa', surface: 'terminal', component: 'Pane', requestId: 'mi-mesa', props: {} as never })
  expect(await ui.find({ type: 'Text', text: /^La escribe scripts\/qa\/listar-mi-mesa\.js, sin árbol/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Sin pulso/ })).toBeUndefined()
  await ui.unmount()
})

test('migrar propone el .mi-mesa.json con el Team de Jira, lo escribe al confirmar y regenera', { options: CON_JIRA }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion del repo')
  conGuion(on, disco)
  const preguntas = contesta(on, 'Crear y regenerar')
  const jqls = conJiraDeTeams(on)
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__migrar' } as never))
  // Los proyectos, de las claves de la mesa; el sitio, de /config; el Team, de Jira.
  const esperado = { proyectos: ['LAN'], team: '7d62bf4c-0211-44f8-8533-7c8f50da0fb6', jira: 'https://equipo.atlassian.net' }
  expect(preguntas[0]).toBe(`¿Crear .mi-mesa.json con ${JSON.stringify(esperado)} y regenerar la mesa con el generador de mi-mesa?`)
  expect(jqls[0]).toBe('project in ("LAN") AND (assignee = currentUser() OR reporter = currentUser()) AND statusCategory != Done')
  expect(JSON.parse(disco.get(`${ROOT}/.mi-mesa.json`) ?? '{}')).toEqual(esperado)
  expect(disco.get(MESA_FILE) ?? '').toContain('**Generado** por `mi-mesa`')
  expect(dicho).toMatch(/^Escrito \.mi-mesa\.json: .* Mesa regenerada con el generador de mi-mesa/)
  expect(dicho).toMatch(/quién manda correr scripts\/qa\/listar-mi-mesa\.js/)
})

test('migrar sin confirmar no escribe nada y devuelve la propuesta', { options: CON_JIRA }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion del repo')
  conGuion(on, disco)
  contesta(on, 'Dejarlo')
  conJiraDeTeams(on)
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__migrar', team: '' } as never))
  expect(disco.has(`${ROOT}/.mi-mesa.json`)).toBe(false)
  expect(disco.get(MESA_FILE)).toEqual(MD)
  // El Team que dijo el usuario manda: ni se pregunta a Jira.
  expect(dicho).toBe('No se escribió nada. La propuesta era .mi-mesa.json = {"proyectos":["LAN"],"team":"","jira":"https://equipo.atlassian.net"}. Si el usuario la quiere con otros valores, vuelve a llamar con proyectos o team.')
})

test('migrar en un repo que ya tiene .mi-mesa.json manda a la herramienta mesa', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.json`, JSON.stringify({ proyectos: ['LAN'] }))
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__migrar' } as never))
  expect(dicho).toMatch(/ya tiene \.mi-mesa\.json/)
})

test('migrar sin token no escribe nada: el guion sigue escribiendo la mesa', { options: { jiraUrl: 'https://equipo.atlassian.net/jira/', jiraEmail: 'yo@equipo.test' } }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion del repo')
  conGuion(on, disco)
  const preguntas = contesta(on, 'Crear y regenerar')
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__migrar' } as never))
  expect(preguntas).toEqual([])
  expect(disco.has(`${ROOT}/.mi-mesa.json`)).toBe(false)
  expect(dicho).toMatch(/^No migré: .*Falta el token de Jira.*scripts\/qa\/listar-mi-mesa\.js sigue escribiéndola/)
})

test('la URL de /config pegada del navegador no impide generar', { options: { ...CON_JIRA, jiraUrl: 'https://equipo.atlassian.net/jira/' } }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  conJiraFalso(on)
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__mesa' } as never))
  expect(dicho).toMatch(/^Mesa regenerada con el generador de mi-mesa/)
  expect(disco.get(MESA_FILE) ?? '').toContain('Jira: https://equipo.atlassian.net\n')
})

/** `$HOME` y el guion a la vez: `sh` contesta la casa, `find` nada y `node` escribe la mesa. */
function conHomeYGuion(on: On, disco: Map<string, string>, casa: string): void {
  on('process.run', async (_, e) => {
    const argv = [...e.argv]
    const casaPedida = argv[0] === 'sh' && String(argv[2] ?? '').includes('$HOME') && !String(argv[2]).includes('history')
    if (argv[0] === 'node') pon(disco, MESA_FILE, MD2)
    return {
      value: { exitCode: casaPedida || argv[0] === 'node' ? 0 : 1, stdout: casaPedida ? casa : '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
    }
  })
}

test('migrar toma las credenciales del fichero que leía el guion', { options: { jiraUrl: 'https://equipo.atlassian.net/jira/' } }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, "const ENV = join(homedir(), 'Developer/equipo/jira-lite-mcp/.env')")
  disco.set('/home/yo/Developer/equipo/jira-lite-mcp/.env', 'JIRA_URL=https://equipo.atlassian.net\nJIRA_EMAIL=yo@equipo.test\nJIRA_TOKEN=del-lite\n')
  conHomeYGuion(on, disco, '/home/yo')
  const preguntas = contesta(on, 'Crear y regenerar')
  conJiraDeTeams(on)
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__migrar' } as never))
  expect(preguntas).toHaveLength(1)
  expect(JSON.parse(disco.get(`${ROOT}/.mi-mesa.json`) ?? '{}')).toEqual({
    proyectos: ['LAN'],
    team: '7d62bf4c-0211-44f8-8533-7c8f50da0fb6',
    jira: 'https://equipo.atlassian.net',
    credenciales: '~/Developer/equipo/jira-lite-mcp/.env',
  })
  expect(dicho).toMatch(/Mesa regenerada con el generador de mi-mesa/)
})

test('sin token, el aviso dice qué fichero leía el guion', { options: { jiraUrl: 'https://equipo.atlassian.net', jiraEmail: 'yo@equipo.test' } }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(`${ROOT}/.mi-mesa.json`, JSON.stringify({ proyectos: ['LAN'], team: '' }))
  disco.set(GUION, "const ENV = join(homedir(), 'Developer/equipo/jira-lite-mcp/.env')")
  disco.set('/home/yo/Developer/equipo/jira-lite-mcp/.env', 'JIRA_URL=https://equipo.atlassian.net\nJIRA_TOKEN=del-lite\n')
  conHomeYGuion(on, disco, '/home/yo')
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__mesa' } as never))
  expect(dicho).toMatch(/Falta el token de Jira.*; o añade "credenciales": "~\/Developer\/equipo\/jira-lite-mcp\/\.env" a \.mi-mesa\.json/)
})

test('dos cuentas: migrar elige el fichero cuyo sitio tiene el proyecto, no el de /config (1.19.1)', { options: CON_JIRA }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, "const ENV = join(homedir(), 'Developer/zariamed/jira.env')")
  disco.set('/home/yo/Developer/zariamed/jira.env', 'JIRA_URL=https://zariamed.atlassian.net\nJIRA_EMAIL=yo@zariamed.test\nJIRA_TOKEN=de-zariamed\n')
  conHomeYGuion(on, disco, '/home/yo')
  const preguntas = contesta(on, 'Crear y regenerar')
  const auth: string[] = []
  conJiraDeTeams(on, ['https://zariamed.atlassian.net'], auth)
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__migrar' } as never))
  expect(preguntas).toHaveLength(1)
  expect(JSON.parse(disco.get(`${ROOT}/.mi-mesa.json`) ?? '{}')).toEqual({
    proyectos: ['LAN'],
    team: '7d62bf4c-0211-44f8-8533-7c8f50da0fb6',
    jira: 'https://zariamed.atlassian.net',
    credenciales: '~/Developer/zariamed/jira.env',
  })
  expect(dicho).toMatch(/Mesa regenerada con el generador de mi-mesa/)
  // 🔴 El token de /config no viaja nunca al sitio del fichero.
  const secreto = `Basic ${btoa('yo@equipo.test:secreto')}`
  expect(auth.filter(a => a.startsWith('https://zariamed.atlassian.net ')).every(a => !a.endsWith(secreto))).toBe(true)
  expect(auth.some(a => a === `https://zariamed.atlassian.net Basic ${btoa('yo@zariamed.test:de-zariamed')}`)).toBe(true)
})

test('migrar no escribe nada si el proyecto no se deja leer en ningún sitio (1.19.1)', { options: CON_JIRA }, async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion del repo')
  conGuion(on, disco)
  const preguntas = contesta(on, 'Crear y regenerar')
  conJiraDeTeams(on, [])
  const dicho = leido(await $.tool.call({ tool: 'mcp__mi-mesa__migrar' } as never))
  expect(preguntas).toEqual([])
  expect(disco.has(`${ROOT}/.mi-mesa.json`)).toBe(false)
  expect(disco.get(MESA_FILE)).toEqual(MD)
  expect(dicho).toMatch(/^No migré: .*Con ninguna credencial se lee LAN — \/config en https:\/\/equipo\.atlassian\.net: Jira no encuentra proyecto LAN \(404\)/)
})

/** Monta el panel en un terminal de `bodyRows` filas. */
const montado = (bodyRows: number) =>
  ({
    plugin: 'mi-mesa',
    surface: 'terminal',
    component: 'Pane',
    props: { scroll: { offset: 0, bodyRows } } as never,
    requestId: 'mi-mesa',
  }) as const

test('el rótulo de los mensajes los pliega, la mesa gana las filas y se recuerda (1.25.0)', async ($, on) => {
  ficheros(on, ROOT, mesaLarga(40))
  abre(on)
  const guardado = new Map<string, unknown>()
  on('store.get', async (_, e) => ({ value: guardado.get(e.key) }) as never)
  on('store.set', async (_, e) => {
    guardado.set(e.key, e.value)
    return { value: undefined } as never
  })
  on('process.run', async () => ({
    value: { exitCode: 0, stdout: HIST, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(24))
  const antes = (await ui.findAll({ type: 'Text', text: /LAN-30\d\d/ })).length
  await ui.press({ key: 'plegar-mensajes' })
  await ui.redraw(montado(24).props)
  expect(await ui.find({ type: 'Text', text: /^ ▸ Últimos mensajes \(2\) +$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /abre el ticket y diles/ })).toBeUndefined()
  // De 23 filas, sin la del pie, los mensajes tenían 5 y se quedan 2.
  expect((await ui.findAll({ type: 'Text', text: /LAN-30\d\d/ })).length).toBe(antes + 3)
  expect(guardado.get('mensajesPlegados')).toBe(true)
  await ui.press({ key: 'plegar-mensajes' })
  await ui.redraw(montado(24).props)
  expect(await ui.find({ type: 'Text', text: /abre el ticket y diles/ })).toBeDefined()
  expect(guardado.get('mensajesPlegados')).toBe(false)
  await ui.unmount()
})

/** Monta el panel con esos mensajes y apunta lo que se copia y lo que se avisa. */
function conMensajes(on: On, filas: object[], cache: Record<string, string> = {}, deja = true) {
  ficheros(on, ROOT, MD)
  abre(on)
  const copiado: string[] = []
  const avisos: string[] = []
  const hist = filas.map((f, i) => JSON.stringify({ timestamp: i + 1, project: ROOT, ...f })).join('\n')
  on('process.run', async (_, e) => {
    const orden = (e as unknown as { argv: string[] }).argv
    const pegado = orden.some(a => a.includes('paste-cache'))
    const stdout = pegado ? cache[orden.at(-1) ?? ''] : hist
    return {
      value: { exitCode: stdout === undefined ? 1 : 0, stdout: stdout ?? '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
    }
  })
  on('ui.copy', async (_, e) => {
    copiado.push(e.text)
    return { value: deja ? { isCopied: true as const } : { isCopied: false as const, reason: 'no' } } as never
  })
  on('ui.toast', async (_, e) => {
    avisos.push((e as { text: string }).text)
    return { value: undefined }
  })
  return { copiado, avisos }
}

test('pulsar un mensaje lo copia entero, con sus saltos, aunque salga recortado (1.31.0)', async ($, on) => {
  const largo = `primera línea\n\n${'muy largo '.repeat(40)}\nfin`
  const { copiado, avisos } = conMensajes(on, [{ display: 'el viejo' }, { display: largo }])
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  expect(await ui.find({ type: 'Text', text: /primera línea muy largo .*…$/ })).toBeDefined()
  await ui.press({ key: 'copiar-0' })
  await ui.press({ key: 'copiar-1' })
  expect(copiado).toEqual([largo, 'el viejo'])
  expect(avisos).toEqual(['Mensaje copiado', 'Mensaje copiado'])
  await ui.unmount()
})

test('lo pegado se copia en su sitio, y si ya no está el aviso lo dice (1.31.0)', async ($, on) => {
  const pegado = (contentHash: string) => ({
    display: 'mira [Pasted text #1 +2 lines]',
    pastedContents: { 1: { id: 1, type: 'text', contentHash } },
  })
  const { copiado, avisos } = conMensajes(on, [pegado('dead'), pegado('cafe')], { cafe: 'a\nb' })
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  await ui.press({ key: 'copiar-0' })
  await ui.press({ key: 'copiar-1' })
  expect(copiado).toEqual(['mira a\nb', 'mira [Pasted text #1 +2 lines]'])
  expect(avisos).toEqual(['Mensaje copiado', 'Mensaje copiado, pero falta un texto pegado que ya no se puede leer'])
  await ui.unmount()
})

test('si el portapapeles no se deja, no dice que copió (1.31.0)', async ($, on) => {
  const { avisos } = conMensajes(on, [{ display: 'hola' }], {}, false)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  await ui.press({ key: 'copiar-0' })
  expect(avisos).toEqual(['No se pudo copiar el mensaje'])
  await ui.unmount()
})

test('una sesión nueva abre con los mensajes plegados si así se dejaron (1.25.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  on('store.get', async (_, e) => ({ value: e.key === 'mensajesPlegados' ? true : undefined }) as never)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  expect(await ui.find({ type: 'Text', text: /^ ▸ Últimos mensajes \(0\) +$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Nada todavía/ })).toBeUndefined()
  await ui.unmount()
})

test('la casilla filtra por número mientras se escribe y la × devuelve la mesa entera (1.25.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...montado(40), surface })
    const { props } = montado(40)
    const vez = surface === 'terminal' ? 0 : 1
    expect(await ui.find({ type: 'Button', key: 'limpiar-busqueda' })).toBeUndefined()
    await ui.input({ key: `buscar-${vez}`, text: '2678', kind: 'change' })
    await ui.redraw(props)
    expect(await ui.find({ type: 'Text', text: /LAN-2678/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /bucle-sondeo/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /LAN-2669/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /origen-qa/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /1 de 2 tickets · «2678» · 1 hilos/ })).toBeDefined()
    await ui.press({ key: 'limpiar-busqueda' })
    await ui.redraw(props)
    // Una casilla nueva, y por eso vacía.
    expect(await ui.find({ type: 'Input', key: `buscar-${vez + 1}` })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /LAN-2669/ })).toBeDefined()
    await ui.unmount()
  }
})

test('lo que no está en la mesa se dice y se ofrece abrirlo en Jira (1.25.0)', JIRA, async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  const ordenes: string[][] = []
  on('process.run', async (_, e) => {
    ordenes.push([...(e as unknown as { argv: string[] }).argv])
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  await ui.input({ key: 'buscar-0', text: '9999' })
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Text', text: /«9999» no está en tu mesa/ })).toBeDefined()
  await ui.press({ key: 'buscar-en-jira-LAN-9999' })
  expect(ordenes.some(o => o.some(a => a.endsWith('/browse/LAN-9999')))).toBe(true)
  // Enter da otra casilla con lo escrito; vacía, vuelve la mesa entera.
  expect((await ui.find({ type: 'Input', key: 'buscar-1' }))?.props).toMatchObject({ value: '9999' })
  await ui.input({ key: 'buscar-1', text: '' })
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Input', key: 'buscar-2' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'abrir-LAN-2669' })).toBeDefined()
  await ui.unmount()
})

test('la casilla va antes que las flechas: filtrar las quita y no puede llevarse el teclado (1.25.0)', async ($, on) => {
  ficheros(on, ROOT, mesaLarga(40))
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(24))
  const arbol = JSON.stringify(await ui.drawn())
  expect(arbol.indexOf('buscar-0')).toBeGreaterThan(-1)
  expect(arbol.indexOf('"subir"')).toBeGreaterThan(arbol.indexOf('buscar-0'))
  await ui.unmount()
})

/** Lo que la sesión dice que hace, que el test cambia por el camino. */
function sesion(on: On): { status: 'busy' | 'waiting' | 'idle' } {
  const s: { status: 'busy' | 'waiting' | 'idle' } = { status: 'idle' }
  on('session.info', async () => ({ value: { state: { status: s.status } } }) as never)
  on('ui.toast', async () => ({ value: undefined }) as never)
  return s
}

test('Sí y No se envían al momento como tuyos, y Clear y Exit corren su orden (1.26.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  sesion(on)
  const lista = enviados(on)
  const ordenes: string[] = []
  on('command.run', { command: 'clear' }, async (_, e) => {
    ordenes.push(e.command)
    return { text: '' }
  })
  on('command.run', { command: 'exit' }, async (_, e) => {
    ordenes.push(e.command)
    return { text: '' }
  })
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  for (const surface of ['terminal', 'desktop'] as const) {
    lista.length = 0
    ordenes.length = 0
    const ui = await $.ui.mount({ ...montado(40), surface })
    await ui.press({ key: 'responder-si' })
    await ui.press({ key: 'responder-no' })
    expect(lista).toEqual([
      { text: 'sí', asUser: true },
      { text: 'no', asUser: true },
    ])
    await ui.press({ key: 'limpiar-contexto' })
    await ui.press({ key: 'salir' })
    expect(ordenes).toEqual(['clear', 'exit'])
    await ui.unmount()
  }
})

test('con Claude trabajando, los botones del pie no se dejan pulsar hasta que acaba el turno (1.26.0)', async ($, on) => {
  const clock = mock.clock(on)
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  const s = sesion(on)
  const lista = enviados(on)
  on('turn.complete', async (_, e) => ({ text: e.answer }))
  on('audio.play', async () => ({ value: undefined }) as never)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  const seDejan = async () => {
    await clock.settle()
    await ui.redraw(montado(40).props)
    const hay = []
    for (const key of ['responder-si', 'responder-no', 'limpiar-contexto', 'salir']) {
      hay.push((await ui.find({ type: 'Button', key })) !== undefined)
    }
    expect(new Set(hay).size).toBe(1)
    return hay[0]
  }
  // Una orden puede no abrir turno: no apaga nada.
  await $.prompt.submit({ text: '/nota algo' } as never)
  expect(await seDejan()).toBe(true)
  s.status = 'busy'
  await $.prompt.submit({ text: 'hola' } as never)
  expect(await seDejan()).toBe(false)
  expect(await ui.find({ type: 'Text', text: ' Sí ' })).toBeDefined()
  // Acabar un subagente no es acabar el turno.
  await $.turn.complete(turno({ agentId: 'a1' }))
  expect(await seDejan()).toBe(false)
  // Interrumpido también acaba.
  s.status = 'idle'
  await $.turn.complete(turno({ reason: 'aborted', isAborted: true }))
  expect(await seDejan()).toBe(true)
  // Dibujado parado, pero el motor ya trabaja: no se encola nada.
  lista.length = 0
  s.status = 'busy'
  await ui.press({ key: 'responder-si' })
  expect(lista).toEqual([])
  await ui.unmount()
})

test('lo que los turnos no dicen lo pone el ciclo: un agente detrás o un diálogo abierto (1.41.1)', async ($, on) => {
  const clock = mock.clock(on)
  ficheros(on, ROOT, MD)
  sinGit(on)
  abre(on)
  const s = sesion(on)
  on('command.register', async () => ({ value: undefined }) as never)
  on('tool.register', async () => ({ value: undefined }) as never)
  on('session.start', async (_, e) => e as never)
  await ($ as { session: { start: (e: unknown) => Promise<unknown> } }).session.start({ source: 'startup', cwd: ROOT })
  await clock.settle()
  const ui = await $.ui.mount(montado(40))
  for (const status of ['busy', 'idle', 'waiting', 'idle'] as const) {
    s.status = status
    await clock.advance(15_000)
    await clock.settle()
    await ui.redraw(montado(40).props)
    expect((await ui.find({ type: 'Button', key: 'responder-si' })) !== undefined).toBe(status === 'idle')
  }
  await ui.unmount()
})

test('el rótulo de las notas las pliega, la mesa gana las filas y se recuerda (1.28.0)', async ($, on) => {
  ficheros(on, ROOT, mesaLarga(40), '- una\n- dos\n- tres\n- cuatro\n')
  abre(on)
  const guardado = new Map<string, unknown>()
  on('store.get', async (_, e) => ({ value: guardado.get(e.key) }) as never)
  on('store.set', async (_, e) => {
    guardado.set(e.key, e.value)
    return { value: undefined } as never
  })
  // El fichero está en git: el aviso tiene que verse también plegado.
  on('process.run', async () => ({
    value: { exitCode: 0, stdout: 'NOTAS.md\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  const antes = (await ui.findAll({ type: 'Text', text: /LAN-30\d\d/ })).length
  expect(await ui.find({ type: 'Text', text: '• tres' })).toBeDefined()
  await ui.press({ key: 'plegar-notas' })
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Text', text: /^ ▸ NOTAS \(4\) · SE SUBE A GIT/u })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: '• tres' })).toBeUndefined()
  // Las cuatro filas que sueltan se reparten: tres para la mesa, una abajo.
  expect((await ui.findAll({ type: 'Text', text: /LAN-30\d\d/ })).length).toBe(antes + 3)
  // Cada sección se pliega por su cuenta.
  expect(await ui.find({ type: 'Text', text: /▾ Últimos mensajes/u })).toBeDefined()
  expect([...guardado]).toEqual([['notasPlegadas', true]])
  await ui.press({ key: 'plegar-notas' })
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Text', text: '• tres' })).toBeDefined()
  expect(guardado.get('notasPlegadas')).toBe(false)
  await ui.unmount()
})

test('una sesión nueva abre con las notas plegadas si así se dejaron (1.28.0)', async ($, on) => {
  ficheros(on, ROOT, MD, NOTAS)
  sinGit(on)
  abre(on)
  on('store.get', async (_, e) => ({ value: e.key === 'notasPlegadas' ? true : undefined }) as never)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  expect(await ui.find({ type: 'Text', text: /^ ▸ NOTAS \(2\) +$/u })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Pedir las claves/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /▾ Últimos mensajes/u })).toBeDefined()
  await ui.unmount()
})

test('la barra del título lleva el nombre de la sesión entre paréntesis, y lo sigue si cambia (1.29.0)', async ($, on) => {
  const disco = ficheros(on, ROOT, MD)
  disco.set(GUION, '// el guion de este repo')
  abre(on)
  let nombre = 'plegar notas'
  on('session.info', async () => ({ value: { transcriptPath: '/h/.claude/projects/x/abc-123.jsonl' } }) as never)
  on('process.run', async (_, e) => {
    const esta = e.argv.includes('"sessionId":"abc-123"')
    const stdout = esta ? JSON.stringify({ sessionId: 'abc-123', name: nombre, updatedAt: 1 }) : ''
    return { value: { exitCode: esta ? 0 : 1, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  const barra = await ui.find({ type: 'Text', text: /^ MI MESA · BACKEND_LANZADERA \(plegar notas\) +$/ })
  // Con la ↻ detrás, las dos piezas siguen sumando el ancho de la fila.
  expect(barra?.text.length).toBe(53)
  expect(await ui.find({ type: 'Button', key: 'regenerar' })).toBeDefined()
  nombre = 'otro nombre'
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Text', text: /BACKEND_LANZADERA \(otro nombre\) +$/ })).toBeDefined()
  await ui.unmount()
})

test('la nota quitada se puede deshacer, también si era la única, y vuelve a su sitio (1.30.0)', async ($, on) => {
  const antes = '# Notas\n\n- una\n- dos\n'
  const disco = ficheros(on, ROOT, MD, antes)
  sinGit(on)
  abre(on)
  mock.clock(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  const { props } = montado(40)
  expect(await ui.find({ type: 'Button', key: 'deshacer' })).toBeUndefined()
  await ui.press({ key: 'quitar-0' })
  await ui.redraw(props)
  await ui.press({ key: 'quitar-0' })
  await ui.redraw(props)
  expect(disco.get(NOTAS_FILE)).toBe('# Notas\n\n')
  expect(await ui.find({ type: 'Text', text: /^ ▾ NOTAS \(0\) +$/u })).toBeDefined()
  // Dos seguidas: cada pulsación devuelve una, la última primero.
  await ui.press({ key: 'deshacer' })
  await ui.redraw(props)
  expect(disco.get(NOTAS_FILE)).toBe('# Notas\n\n- dos\n')
  await ui.press({ key: 'deshacer' })
  await ui.redraw(props)
  expect(disco.get(NOTAS_FILE)).toBe(antes)
  expect(await ui.find({ type: 'Text', text: '• una' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'deshacer' })).toBeUndefined()
  await ui.unmount()
})

test('el Deshacer se va solo a los diez segundos (1.30.0)', async ($, on) => {
  ficheros(on, ROOT, MD, '- una\n')
  sinGit(on)
  abre(on)
  const clock = mock.clock(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  await ui.press({ key: 'quitar-0' })
  await clock.advance(9_000)
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Button', key: 'deshacer' })).toBeDefined()
  await clock.advance(1_000)
  await clock.settle()
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Button', key: 'deshacer' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /NOTAS/ })).toBeUndefined()
  await ui.unmount()
})

test('el ▶️ de una nota la envía entera tras confirmarlo, y la nota se queda (1.30.0)', async ($, on) => {
  const disco = ficheros(on, ROOT, MD, '- una\n- llamar al banco\n')
  sinGit(on)
  abre(on)
  const preguntas = contesta(on, 'antes del jueves')
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  await ui.press({ key: 'enviar-1' })
  expect(preguntas).toEqual(['¿Enviar a Claude la nota «llamar al banco»? Para añadirle algo, escríbelo.'])
  expect(lista).toEqual([{ text: 'llamar al banco antes del jueves', asUser: true }])
  expect(disco.get(NOTAS_FILE)).toBe('- una\n- llamar al banco\n')
  await ui.unmount()
})

test('el ▶️ de una nota no envía nada con Dejarlo (1.30.0)', async ($, on) => {
  ficheros(on, ROOT, MD, '- una\n')
  sinGit(on)
  abre(on)
  contesta(on, 'Dejarlo')
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  await ui.press({ key: 'enviar-0' })
  expect(lista).toEqual([])
  await ui.unmount()
})

const URL_PR = 'https://github.com/x/y/pull/43'

/** Un git y un gh de mentira, que se cambian a mitad del test. */
function conGh(on: On) {
  const gh = {
    rama: 'una-rama',
    vista: { exitCode: 0, stdout: JSON.stringify({ number: 43, state: 'OPEN', isDraft: false, url: URL_PR }), stderr: '' },
    checks: { exitCode: 0, stdout: '[{"bucket":"pass"},{"bucket":"fail"}]', stderr: '' },
    lista: { exitCode: 0, stdout: '[]', stderr: '' },
    consultas: 0,
    abiertos: [] as string[][],
    /** Lo que tarda la red: gh no contesta hasta que se cumpla. */
    espera: Promise.resolve(),
  }
  on('process.run', async (_, e) => {
    const value = { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
    if (e.argv.includes('symbolic-ref')) return { value: { ...value, exitCode: 0, stdout: `${gh.rama}\n` } }
    if (e.argv[0] === 'gh') {
      if (e.argv[2] === 'view') gh.consultas++
      const contesta = e.argv[2] === 'view' ? gh.vista : e.argv[2] === 'list' ? gh.lista : gh.checks
      await gh.espera
      return { value: { ...value, ...contesta } }
    }
    if (e.argv[0] === 'open') {
      gh.abiertos.push([...e.argv])
      return { value: { ...value, exitCode: 0 } }
    }
    return { value }
  })
  return gh
}

test('bajo el título sale el PR de la rama, y pulsarlo lo abre (1.32.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  sistema(on, 'Darwin', '24.1.0')
  const clock = mock.clock(on)
  const gh = conGh(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  await clock.settle()
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...montado(40), surface })
    expect(await ui.find({ type: 'Text', text: ' PR #43 · ' })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: 'abierto' }))?.props).toMatchObject({ color: 'success' })
    expect((await ui.find({ type: 'Text', text: '✗ 1 de 2 checks' }))?.props).toMatchObject({ color: 'error' })
    gh.abiertos.length = 0
    await ui.press({ key: 'abrir-pr' })
    await clock.settle()
    expect(gh.abiertos).toEqual([['open', URL_PR]])
    await ui.unmount()
  }
})

test('el panel no espera a gh: se abre sin la línea y sale cuando contesta (1.32.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  const titulos = abre(on)
  const clock = mock.clock(on)
  const gh = conGh(on)
  let contesta = () => {}
  gh.espera = new Promise<void>(r => (contesta = r))
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  expect(titulos.length).toBe(1)
  const ui = await $.ui.mount(montado(40))
  expect(await ui.find({ type: 'Button', key: 'abrir-pr' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /▶ LAN-2669 ALTA/ })).toBeDefined()
  // Con una en marcha no se lanza otra.
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  await clock.settle()
  expect(gh.consultas).toBe(1)
  contesta()
  await clock.settle()
  await ui.redraw(montado(40).props)
  expect(await ui.find({ type: 'Button', key: 'abrir-pr' })).toBeDefined()
  await ui.unmount()
})

test('sin red se queda el último PR; sin PR o en otra rama, se quita (1.32.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  const clock = mock.clock(on)
  const gh = conGh(on)
  const ui = await $.ui.mount(montado(40))
  const mirar = async () => {
    await $.command.run({ command: 'mi-mesa', args: '' } as never)
    await clock.settle()
    await ui.redraw(montado(40).props)
    return (await ui.find({ type: 'Button', key: 'abrir-pr' })) !== undefined
  }
  const bien = gh.vista
  expect(await mirar()).toBe(true)
  gh.vista = { exitCode: 1, stdout: '', stderr: 'error connecting to api.github.com' }
  expect(await mirar()).toBe(true)
  gh.vista = { exitCode: 1, stdout: '', stderr: 'no pull requests found for branch "una-rama"' }
  expect(await mirar()).toBe(false)
  gh.vista = bien
  expect(await mirar()).toBe(true)
  // Otra rama y sin red: el PR de la anterior no es el de esta.
  gh.rama = 'otra-rama'
  gh.vista = { exitCode: 1, stdout: '', stderr: 'error connecting to api.github.com' }
  expect(await mirar()).toBe(false)
  await ui.unmount()
})

test('a gh se le pregunta una vez por minuto, pero la rama se mira en cada ciclo (1.32.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  const clock = mock.clock(on)
  const gh = conGh(on)
  // El arranque tampoco espera: con gh sin contestar, la sesión empieza igual.
  let contesta = () => {}
  gh.espera = new Promise<void>(r => (contesta = r))
  // Como `arranca`, pero con el reloj de mentira en marcha en vez de contestado.
  on('command.register', async () => ({ value: undefined }) as never)
  on('tool.register', async () => ({ value: undefined }) as never)
  on('session.start', async (_, e) => e as never)
  await ($ as { session: { start: (e: unknown) => Promise<unknown> } }).session.start({ source: 'startup', cwd: ROOT })
  contesta()
  await clock.settle()
  expect(gh.consultas).toBe(1)
  await clock.advance(45_000)
  await clock.settle()
  expect(gh.consultas).toBe(1)
  await clock.advance(15_000)
  await clock.settle()
  expect(gh.consultas).toBe(2)
  gh.rama = 'otra-rama'
  await clock.advance(15_000)
  await clock.settle()
  expect(gh.consultas).toBe(3)
})

test('la cabecera y la carrera llevan el azul que se lee en cada tema, y ninguno si no se sabe (1.36.0)', async ($, on) => {
  ficheros(on, ROOT, CON_PULSO.replace('personas: 9', 'personas: 3\ncarrera: 21 18 11'))
  sinGit(on)
  abre(on)
  let puesto = 'light-daltonized'
  on('config.list', async () => ({ value: [{ key: 'theme', value: puesto }] }) as never)
  const ui = await $.ui.mount(montado(40))
  const fondo = async () => {
    await $.command.run({ command: 'mi-mesa', args: '' } as never)
    await ui.redraw(montado(40).props)
    const cajas = [await ui.find({ type: 'Box', key: 'cabecera' }), await ui.find({ type: 'Box', key: 'carrera' })]
    // Que estén las dos: de una que no se dibuja tampoco sale fondo.
    expect(cajas.every(Boolean)).toBe(true)
    return cajas.map(c => c?.props?.backgroundColor)
  }
  expect(await fondo()).toEqual(['#D6EAF5', '#D6EAF5'])
  puesto = 'dark'
  expect(await fondo()).toEqual(['#17394A', '#17394A'])
  puesto = 'auto'
  expect(await fondo()).toEqual([undefined, undefined])
  await ui.unmount()
})

test('con fondo la carrera no lleva rayas, y sus dos filas son para los tickets (1.36.0)', async ($, on) => {
  const muchos = Array.from({ length: 60 }, (_, i) => `·  LAN-${100 + i}  med  Ticket`)
  const md = ['> Generado el 2026-10-07', '', '## hilo (60)', '', '```', ...muchos, '```', ''].join('\n')
  ficheros(on, ROOT, md + CON_PULSO.slice(CON_PULSO.indexOf('## Pulso')).replace('personas: 9', 'personas: 3\ncarrera: 21 18 11'))
  sinGit(on)
  abre(on)
  let puesto = 'auto'
  on('config.list', async () => ({ value: [{ key: 'theme', value: puesto }] }) as never)
  const ui = await $.ui.mount(montado(40))
  const mirar = async () => {
    await $.command.run({ command: 'mi-mesa', args: '' } as never)
    await ui.redraw(montado(40).props)
    expect(await ui.find({ type: 'Box', key: 'carrera' })).toBeDefined()
    return {
      rayas: (await ui.findAll({ type: 'Text', text: /^─{30,}$/ })).length,
      tickets: (await ui.findAll({ type: 'Text', text: '▶️' })).length,
    }
  }
  const sinFondo = await mirar()
  expect(sinFondo.rayas).toBe(2)
  puesto = 'light'
  expect(await mirar()).toEqual({ rayas: 0, tickets: sinFondo.tickets + 2 })
  await ui.unmount()
})

test('la fila del ticket de la rama va resaltada, y cambia con la rama (1.34.0)', async ($, on) => {
  ficheros(on, ROOT, `> Jira: https://acme.atlassian.net\n\n${MD}`)
  abre(on)
  const clock = mock.clock(on)
  const gh = conGh(on)
  // Sin PR ni red: el resaltado solo necesita la rama.
  gh.vista = { exitCode: 1, stdout: '', stderr: 'error connecting to api.github.com' }
  const ui = await $.ui.mount(montado(40))
  const fondos = async (rama: string) => {
    gh.rama = rama
    await $.command.run({ command: 'mi-mesa', args: '' } as never)
    await clock.settle()
    await ui.redraw(montado(40).props)
    const de = async (key: string) => (await ui.find({ type: 'Box', key }))?.props?.backgroundColor
    return [await de('LAN-2669'), await de('LAN-2678')]
  }
  expect(await fondos('feat/lan-2669-tokens')).toEqual(['#BFE3C0', undefined])
  expect((await ui.find({ type: 'Text', text: /LAN-2669/ }))?.props).toMatchObject({ color: '#000000', bold: true })
  expect(await fondos('LAN-2678')).toEqual([undefined, '#BFE3C0'])
  expect(await fondos('main')).toEqual([undefined, undefined])
  await ui.unmount()
})

test('la fila del ticket lleva su PR, pulsarlo lo abre y sin red se queda (1.35.0)', async ($, on) => {
  ficheros(on, ROOT, MD)
  abre(on)
  sistema(on, 'Darwin', '24.1.0')
  const clock = mock.clock(on)
  const gh = conGh(on)
  const url = 'https://github.com/x/y/pull/50'
  const checks = [{ nombre: 'CI/tests', desde: '2026-12-12T10:00:00Z', fin: 'FAILURE' }]
  gh.lista.stdout = JSON.stringify([{ number: 50, url, headRefName: 'lan-2669-tokens', title: '', isDraft: false, reviewDecision: '', checks }])
  const ui = await $.ui.mount(montado(40))
  const mirar = async () => {
    await $.command.run({ command: 'mi-mesa', args: '' } as never)
    await clock.settle()
    await ui.redraw(montado(40).props)
    return (await ui.find({ type: 'Button', key: 'pr-LAN-2669' })) !== undefined
  }
  expect(await mirar()).toBe(true)
  expect((await ui.find({ type: 'Text', text: 'PR✗' }))?.props).toMatchObject({ color: 'error' })
  expect(await ui.find({ type: 'Button', key: 'pr-LAN-2678' })).toBeUndefined()
  await ui.press({ key: 'pr-LAN-2669' })
  await clock.settle()
  expect(gh.abiertos).toEqual([['open', url]])
  // Sin red no se sabe nada nuevo; con la lista vacía, es que se cerró.
  gh.lista = { exitCode: 1, stdout: '', stderr: 'error connecting to api.github.com' }
  expect(await mirar()).toBe(true)
  gh.lista = { exitCode: 0, stdout: '[]', stderr: '' }
  expect(await mirar()).toBe(false)
  await ui.unmount()
})

test('un ticket en curso parado lleva sus días en la fila, y los botones no se mueven (1.37.0)', async ($, on) => {
  const largo = 'Un resumen largo que no cabe de ninguna manera en el ancho de este panel y se recorta'
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-12-12, para **X**.',
    '',
    '## pagos (2)',
    '',
    '```',
    `▶  ✅ LAN-10    med  ${largo}  ~2026-11-30`,
    `▶  ✅ LAN-11    med  ${largo}  ~2026-12-11`,
    '```',
  ].join('\n')
  ficheros(on, ROOT, md)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  expect((await ui.find({ type: 'Text', text: ' 12d' }))?.props).toMatchObject({ color: 'warning' })
  expect(await ui.findAll({ type: 'Text', text: /^ \d+d$/ })).toHaveLength(1)
  const ancho = async (clave: string) => {
    const lineas = await ui.findAll({ type: 'Text', text: new RegExp(clave) })
    return String(lineas[0]?.text ?? '').length
  }
  expect((await ancho('LAN-11')) - (await ancho('LAN-10'))).toBe(4)
  await ui.unmount()
})

test('uno que lleva más de tres meses sin empezar lo dice apagado, no en ámbar (1.38.0)', async ($, on) => {
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-12-12, para **X**.',
    '',
    '## pagos (3)',
    '',
    '```',
    '▶  ✅ LAN-10    med  A medias  ~2026-11-30',
    '·  ✅ LAN-11    med  En la cola  *2026-08-30',
    '·  ✅ LAN-12    med  Reciente  *2026-10-01',
    '```',
  ].join('\n')
  ficheros(on, ROOT, md)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  const espera = (await ui.find({ type: 'Text', text: ' 104d' }))?.props
  expect(espera).toMatchObject({ dimColor: true })
  expect(espera?.color).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: ' 12d' }))?.props).toMatchObject({ color: 'warning' })
  expect(await ui.findAll({ type: 'Text', text: /^ \d+d$/ })).toHaveLength(2)
  await ui.unmount()
})

test('«¿Qué toca ahora?» marca uno y dice por qué, y otra pulsación da otro (1.39.0)', async ($, on) => {
  const md = [
    '> 🤖 **Generado** por `mi-mesa` el 2026-12-12, para **X**.',
    '',
    '## pagos (3)',
    '',
    '```',
    '·  ✅ LAN-10    ALTA En la cola  *2026-12-01',
    '▶  ✅ LAN-11    med  Parado  ~2026-11-30',
    '▶  ✅ LAN-12    med  De otra persona  ~2026-01-01  → Marta',
    '```',
  ].join('\n')
  const disco = ficheros(on, ROOT, md)
  sinGit(on)
  abre(on)
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  const dice = async (text: RegExp) => (await ui.find({ type: 'Text', text })) !== undefined
  expect(await dice(/¿Qué toca ahora\?/)).toBe(true)
  await ui.press({ key: 'que-toca' })
  expect(await dice(/^👉 LAN-11 · a medias, 12 días/u)).toBe(true)
  expect(await ui.findAll({ type: 'Text', text: /^👉 $/u })).toHaveLength(1)
  expect(JSON.parse(disco.get(`${ROOT}/.mi-mesa.local.json`) ?? '{}')).toMatchObject({ siguiente: 'LAN-11' })
  await ui.press({ key: 'que-toca' })
  expect(await dice(/^👉 LAN-10 · prioridad alta/u)).toBe(true)
  // Se acabó la lista: vuelve a empezar.
  await ui.press({ key: 'que-toca' })
  expect(await dice(/^👉 LAN-11 · /u)).toBe(true)
  // Solo propone: no manda nada a Claude.
  expect(lista).toEqual([])
  // En un panel bajo la línea es para la mesa.
  await ui.redraw(montado(20).props)
  expect(await ui.find({ type: 'Button', key: 'que-toca' })).toBeUndefined()
  await ui.unmount()
})

test('sin nada tuyo que proponer no sale «¿Qué toca ahora?» (1.39.0)', async ($, on) => {
  ficheros(on, ROOT, MD.replace('▶  LAN-2669  ALTA La limpieza de tokens FCM muertos borra en auth y el…  +token-fcm-dos-almacenes', '▶  LAN-2669  ALTA De otra persona  → Marta'))
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  expect(await ui.find({ type: 'Text', text: /LAN-2669/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'que-toca' })).toBeUndefined()
  await ui.unmount()
})

/** La mesa de ayer como la deja el generador del mod, y las veces que se le pidió algo a Jira. */
function mesaDeAyer(on: On, texto = '> 🤖 **Generado** por `mi-mesa` el 2000-01-01, para **X**.\n\n## a (1)\n\n```\n·  ✅ ABC-77    med  De ayer\n```\n', status = 200) {
  const disco = ficheros(on, ROOT, texto)
  sinGit(on)
  abre(on)
  // El mod pregunta la hora al motor, y en un test no la contesta nadie.
  on('clock.now', async () => ({ value: Date.now() }))
  return { disco, pedidas: conJiraFalso(on, status), preguntas: contesta(on, 'Dejarlo') }
}

const unRato = () =>
  new Promise<void>(r => (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout(r, 60))

test('la mesa de otro día se regenera sola al abrir la sesión, sin preguntar y una vez (1.40.0)', { options: CON_JIRA }, async ($, on) => {
  const { disco, pedidas, preguntas } = mesaDeAyer(on)
  enviados(on)
  await arranca($, on, ROOT)
  await unRato()
  expect(disco.get(MESA_FILE)).toContain('ABC-1')
  expect(disco.get(MESA_FILE)).not.toContain('ABC-77')
  expect(preguntas).toEqual([])
  // Ya es de hoy: el primer mensaje no la vuelve a pedir.
  const veces = pedidas.length
  await $.prompt.submit({ text: 'hola' } as never)
  await unRato()
  expect(pedidas.length).toBe(veces)
})

test('con la sesión abierta de ayer la pone al día el primer mensaje, y si Jira falla no insiste (1.40.0)', { options: CON_JIRA }, async ($, on) => {
  const { disco, pedidas } = mesaDeAyer(on, undefined, 401)
  enviados(on)
  await $.prompt.submit({ text: 'hola' } as never)
  await unRato()
  const veces = pedidas.length
  expect(veces).toBeGreaterThan(0)
  expect(disco.get(MESA_FILE)).toContain('ABC-77')
  await $.prompt.submit({ text: 'otra' } as never)
  await unRato()
  expect(pedidas.length).toBe(veces)
})

test('la mesa que escribió un guion no se regenera sola (1.40.0)', { options: CON_JIRA }, async ($, on) => {
  const { disco, pedidas } = mesaDeAyer(on, MD)
  await arranca($, on, ROOT)
  await unRato()
  expect(pedidas).toEqual([])
  expect(disco.get(MESA_FILE)).toEqual(MD)
})

test('con «Mesa al día sola» apagada no se toca (1.40.0)', { options: { ...CON_JIRA, mesaAlDia: false } }, async ($, on) => {
  const { pedidas } = mesaDeAyer(on)
  await arranca($, on, ROOT)
  await unRato()
  expect(pedidas).toEqual([])
})

/** Una mesa de hoy con dos viejos tuyos y uno ajeno, un Jira que deja cerrarlos y un diálogo con varias respuestas. */
function conViejos(on: On, respuestas: string[], estado = 'new') {
  const hoy = new Date()
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const md = [
    `> 🤖 **Generado** por \`mi-mesa\` el ${iso(hoy)}, para **X**.`,
    '> Jira: https://equipo.atlassian.net',
    '',
    '## pagos (3)',
    '',
    '```',
    '·  ✅ ABC-20    med  Viejo  *2020-02-01',
    '·  ✅ ABC-21    med  Más viejo  *2020-01-01',
    '·  ✅ ABC-22    med  De otra persona  *2020-01-01  → Marta',
    '```',
  ].join('\n')
  const disco = ficheros(on, ROOT, md)
  const abiertos = navegador(on)
  abre(on)
  on('clock.now', async () => ({ value: Date.now() }))
  const guardado = new Map<string, unknown>()
  on('store.get', async (_, e) => ({ value: guardado.get(e.key) }) as never)
  on('store.set', async (_, e) => {
    guardado.set(e.key, e.value)
    return { value: undefined } as never
  })
  const avisos: string[] = []
  on('ui.toast', async (_, e) => {
    avisos.push(String((e as { text?: unknown }).text))
    return { value: undefined } as never
  })
  const preguntas: string[] = []
  const opciones: string[][] = []
  on('tool.call', { tool: 'AskUserQuestion' }, async (_, e) => {
    const q = e.questions[0] as { question?: string; options?: { label: string }[] } | undefined
    const pregunta = q?.question ?? ''
    preguntas.push(pregunta)
    opciones.push((q?.options ?? []).map(o => o.label))
    const r = respuestas.shift()
    if (r === undefined) throw new Error('escape')
    return { result: { answers: { [pregunta]: r } } }
  })
  const cambios: string[] = []
  on('http.fetch', async (_, e) => {
    const dice = (cuerpo: unknown, status = 200) => ({ value: { status, ok: true, headers: {}, text: status === 204 ? '' : JSON.stringify(cuerpo) } })
    if (e.url.includes('/issue/')) {
      if (e.init?.method === 'POST') {
        cambios.push(`${e.url.split('/issue/')[1]} ${String(e.init.body)}`)
        return dice(undefined, 204)
      }
      if (e.url.includes('/transitions'))
        return dice({ transitions: [{ id: '31', to: { name: 'Hecho', statusCategory: { key: 'done' } } }, { id: '41', to: { name: 'Descartado', statusCategory: { key: 'done' } } }] })
      return dice({ fields: { summary: 'El título de Jira', status: { statusCategory: { key: estado } }, subtasks: [] } })
    }
    if (e.url.endsWith('/myself')) return dice({ accountId: 'yo', displayName: 'Yo' })
    return dice({ isLast: true, issues: [] })
  })
  return { disco, md, abiertos, guardado, avisos, preguntas, opciones, cambios }
}

test('un viejo no se cierra sin analizarlo antes; después sí, con el estado que elijas (1.41.0)', { options: CON_JIRA }, async ($, on) => {
  const x = conViejos(on, ['Cerrarlo en Jira', 'Analizarlo', 'Cerrarlo en Jira', 'Descartado'])
  const lista = enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  // El de otra persona enseña sus días, pero no se pulsa.
  expect(await ui.find({ type: 'Button', key: 'viejo-ABC-22' })).toBeUndefined()
  const pulsar = async () => {
    await ui.press({ key: 'viejo-ABC-20' })
    await unRato()
  }
  // Sin analizar no está entre las opciones, y escribirlo tampoco vale.
  await pulsar()
  expect(x.opciones[0]).toEqual(['Analizarlo', 'Sigue valiendo', 'Abrirlo en Jira', 'Dejarlo'])
  expect(x.preguntas).toHaveLength(1)
  await pulsar()
  expect(lista).toHaveLength(1)
  expect(lista[0]).toMatchObject({ asUser: true })
  expect(lista[0]?.text).toContain('el ticket ABC-20 todavía tiene sentido')
  expect(lista[0]?.text).toContain('no cambies nada en el código ni en Jira')
  expect(x.cambios).toEqual([])
  await pulsar()
  expect(x.opciones[2]).toEqual(['Cerrarlo en Jira', 'Sigue valiendo', 'Abrirlo en Jira', 'Dejarlo'])
  expect(x.preguntas[3]).toContain('¿Cerrar ABC-20 «El título de Jira» en Jira?')
  expect(x.cambios).toEqual(['ABC-20/transitions {"transition":{"id":"41"}}'])
  expect(x.avisos).toEqual(['1 cerrado en Jira'])
  expect(x.disco.get(MESA_FILE)).not.toContain('ABC-20')
  await ui.unmount()
})

test('sin confirmar el estado no se escribe nada en Jira (1.41.0)', { options: CON_JIRA }, async ($, on) => {
  const x = conViejos(on, ['Analizarlo', 'Cerrarlo en Jira', 'No cerrarlo', 'Cerrarlo en Jira', 'lo que sea', 'Cerrarlo en Jira'])
  enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  for (let i = 0; i < 4; i++) {
    await ui.press({ key: 'viejo-ABC-20' })
    await unRato()
  }
  // No, un texto que no es un estado, y escape.
  expect(x.preguntas).toHaveLength(7)
  expect(x.cambios).toEqual([])
  expect(x.disco.get(MESA_FILE)).toEqual(x.md)
  await ui.unmount()
})

test('un ticket que en Jira ya está en marcha no se cierra aunque la mesa lo dé por viejo (1.41.0)', { options: CON_JIRA }, async ($, on) => {
  const x = conViejos(on, ['Analizarlo', 'Cerrarlo en Jira', 'Hecho'], 'indeterminate')
  enviados(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(montado(40))
  for (let i = 0; i < 2; i++) {
    await ui.press({ key: 'viejo-ABC-20' })
    await unRato()
  }
  expect(x.cambios).toEqual([])
  expect(x.avisos[0]).toContain('ABC-20 ya no está sin empezar')
  await ui.unmount()
})

test('/mi-mesa viejos analiza primero y la segunda vez repasa los analizados (1.41.0)', { options: CON_JIRA }, async ($, on) => {
  const x = conViejos(on, ['Analizarlos', 'Abrirlo en Jira', 'Sigue valiendo', 'Parar aquí'])
  const lista = enviados(on)
  const viejosYa = async () => {
    await $.command.run({ command: 'mi-mesa', args: 'viejos' } as never)
    await unRato()
  }
  await viejosYa()
  expect(x.preguntas).toHaveLength(1)
  // Del más viejo al más nuevo, en una sola petición.
  expect(lista).toHaveLength(1)
  expect(lista[0]?.text).toContain(': ABC-21, ABC-20.')
  await viejosYa()
  // Abrirlo no decide: vuelve a preguntar por el mismo.
  expect(x.preguntas.slice(1).map(p => p.slice(0, 6))).toEqual(['ABC-21', 'ABC-21', 'ABC-20'])
  expect(x.abiertos).toEqual([['open', 'https://equipo.atlassian.net/browse/ABC-21']])
  expect(Object.keys(x.guardado.get('vigentes') as object)).toEqual(['https://equipo.atlassian.net/ABC-21'])
  expect(x.avisos).toEqual(['1 sigue valiendo'])
  expect(x.cambios).toEqual([])
  const ui = await $.ui.mount(montado(40))
  expect(await ui.find({ type: 'Button', key: 'viejo-ABC-21' })).toBeUndefined()
  expect(await ui.find({ type: 'Button', key: 'viejo-ABC-20' })).toBeDefined()
  await ui.unmount()
})

const CON_HILOS = [
  '> 🤖 **Generado** por `mi-mesa` el 2026-12-12, para **X**.',
  '',
  '## sesiones (2)',
  '',
  '```',
  '▶  ✅ LAN-20    ALTA Refrescar el token  ~2026-11-01',
  '·  ✅ LAN-21    med  Firma caducada  +firma',
  '```',
  '',
  '## pagos (1)',
  '',
  '```',
  '·  ✅ LAN-30    med  Reintentar el cobro',
  '```',
  '',
  '## firma (1)',
  '',
  '```',
  '·  ✅ LAN-10    med  Validar el certificado',
  '```',
].join('\n')
const LOCAL = `${ROOT}/.mi-mesa.local.json`
const ancho = (bodyRows: number, bodyColumns = 80) => ({ ...montado(bodyRows), props: { bodyColumns, scroll: { offset: 0, bodyRows } } as never })

test('el pin de un hilo lo fija arriba con los suyos de otros, pliega los demás y se suelta (1.45.0)', async ($, on) => {
  const disco = ficheros(on, ROOT, CON_HILOS)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(ancho(40))
  const hay = async (text: RegExp) => (await ui.find({ type: 'Text', text })) !== undefined
  expect(await hay(/LAN-30/)).toBe(true)
  // Sin ninguno fijado, todos dicen «[Fijar]» en gris y ninguno lleva el pin.
  expect(await ui.findAll({ type: 'Text', text: '[Fijar]' })).toHaveLength(3)
  expect((await ui.find({ type: 'Text', text: '[Fijar]' }))?.props).toMatchObject({ dimColor: true })
  expect(await hay(/📌/u)).toBe(false)
  await ui.press({ key: 'fijar-firma' })
  expect(await ui.findAll({ type: 'Text', text: '📌' })).toHaveLength(1)
  expect(await ui.findAll({ type: 'Text', text: '[Fijar]' })).toHaveLength(2)
  expect(await hay(/^firma \(2\)$/u)).toBe(true)
  expect(await hay(/LAN-10/)).toBe(true)
  expect(await hay(/LAN-21/)).toBe(true)
  expect(await hay(/^ de sesiones$/)).toBe(true)
  expect(await hay(/^▸ sesiones \(1\)$/)).toBe(true)
  expect(await hay(/^▸ pagos \(1\)$/)).toBe(true)
  expect(await hay(/LAN-20|LAN-30/)).toBe(false)
  expect(JSON.parse(disco.get(LOCAL) ?? '{}')).toEqual({ hilo: 'firma' })
  // Mirar otro no cambia el fijado.
  await ui.press({ key: 'rotulo-pagos' })
  expect(await hay(/^▾ pagos \(1\)$/)).toBe(true)
  expect(await hay(/LAN-30/)).toBe(true)
  await ui.press({ key: 'rotulo-pagos' })
  expect(await hay(/LAN-30/)).toBe(false)
  // Su 📌 sí.
  await ui.press({ key: 'fijar-pagos' })
  expect(await hay(/^pagos \(1\)$/u)).toBe(true)
  // El pin rojo es el mismo botón: pulsarlo suelta.
  await ui.press({ key: 'fijar-pagos' })
  expect(await hay(/📌|▸ sesiones/u)).toBe(false)
  expect(await hay(/LAN-20/)).toBe(true)
  expect(JSON.parse(disco.get(LOCAL) ?? '{}')).toEqual({})
  // Sin ninguno fijado, el rótulo entero también fija.
  await ui.press({ key: 'rotulo-firma' })
  expect(JSON.parse(disco.get(LOCAL) ?? '{}')).toEqual({ hilo: 'firma' })
  await ui.unmount()
})

test('el hilo fijado vuelve del disco, y si se queda sin tickets se suelta y se avisa (1.45.0)', async ($, on) => {
  const disco = ficheros(on, ROOT, CON_HILOS)
  disco.set(LOCAL, '{ "hilo": "pagos", "supervision": false }')
  sinGit(on)
  abre(on)
  const avisos: string[] = []
  on('ui.toast', async (_, e) => {
    avisos.push(e.text)
    return { value: undefined }
  })
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  const ui = await $.ui.mount(ancho(40))
  expect(await ui.find({ type: 'Text', text: '📌' })).toBeDefined()
  expect(avisos).toEqual([])
  pon(disco, MESA_FILE, CON_HILOS.replace('·  ✅ LAN-30    med  Reintentar el cobro', ''))
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  expect(await ui.find({ type: 'Text', text: /📌/u })).toBeUndefined()
  expect(avisos).toEqual(['«pagos» ya no tiene tickets en tu mesa: se soltó'])
  expect(JSON.parse(disco.get(LOCAL) ?? '{}')).toEqual({ supervision: false })
  await ui.unmount()
})

test('/mi-mesa hilo fija por nombre, dice si no casa y sin nombre lo suelta (1.45.0)', async ($, on) => {
  const disco = ficheros(on, ROOT, CON_HILOS)
  sinGit(on)
  abre(on)
  const orden = async (args: string) => ((await $.command.run({ command: 'mi-mesa', args } as never)) as { text?: string }).text
  expect(await orden('hilo')).toContain('Hay sesiones, pagos, firma')
  expect(await orden('hilo cobros')).toBe('Ningún hilo de la mesa se llama «cobros»; no se fijó nada.')
  expect(await orden('hilo s')).toContain('casa con varios')
  expect(disco.has(LOCAL)).toBe(false)
  expect(await orden('hilo FIR')).toContain('«firma» fijado arriba')
  expect(JSON.parse(disco.get(LOCAL) ?? '{}')).toEqual({ hilo: 'firma' })
  expect(await orden('hilo')).toContain('«firma» suelto')
  expect(JSON.parse(disco.get(LOCAL) ?? '{}')).toEqual({})
})

test('«¿Qué toca ahora?» propone antes los del hilo fijado, y abre el plegado del que toque después (1.45.0)', async ($, on) => {
  ficheros(on, ROOT, CON_HILOS)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: 'hilo pagos' } as never)
  const ui = await $.ui.mount(ancho(40))
  const hay = async (text: RegExp) => (await ui.find({ type: 'Text', text })) !== undefined
  // LAN-20 está a medias y es de prioridad alta, pero no es del hilo.
  await ui.press({ key: 'que-toca' })
  expect(await hay(/^👉 LAN-30 · /u)).toBe(true)
  await ui.press({ key: 'que-toca' })
  expect(await hay(/^👉 LAN-20 · /u)).toBe(true)
  expect(await hay(/^▾ sesiones \(2\)$/)).toBe(true)
  await ui.unmount()
})

test('con un hilo fijado el buscador mira en toda la mesa (1.45.0)', async ($, on) => {
  ficheros(on, ROOT, CON_HILOS)
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: 'hilo firma' } as never)
  const ui = await $.ui.mount(ancho(40))
  expect(await ui.find({ type: 'Text', text: /LAN-30/ })).toBeUndefined()
  await ui.input({ key: 'buscar-0', text: '30', kind: 'change' })
  await ui.redraw(ancho(40).props)
  expect(await ui.find({ type: 'Text', text: /LAN-30/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /📌/u })).toBeUndefined()
  await ui.unmount()
})

test('el hilo plegado dice en rojo los PR que fallan (1.45.0)', async ($, on) => {
  ficheros(on, ROOT, CON_HILOS)
  abre(on)
  sistema(on, 'Darwin', '24.1.0')
  const clock = mock.clock(on)
  const gh = conGh(on)
  const checks = [{ nombre: 'CI/tests', desde: '2026-12-12T10:00:00Z', fin: 'FAILURE' }]
  gh.lista.stdout = JSON.stringify([{ number: 50, url: 'https://github.com/x/y/pull/50', headRefName: 'lan-30-cobro', title: '', isDraft: false, reviewDecision: '', checks }])
  const ui = await $.ui.mount(ancho(40))
  await $.command.run({ command: 'mi-mesa', args: 'hilo firma' } as never)
  await $.command.run({ command: 'mi-mesa', args: '' } as never)
  await clock.settle()
  await ui.redraw(ancho(40).props)
  expect((await ui.find({ type: 'Text', text: ' · 1 PR falla' }))?.props).toMatchObject({ color: 'error' })
  await ui.unmount()
})

test('con un hilo fijado ninguna fila pasa del ancho del panel (1.45.0)', async ($, on) => {
  ficheros(on, ROOT, CON_HILOS.replaceAll('sesiones', 'un-hilo-con-un-nombre-muy-largo-que-no-cabe-en-el-panel'))
  sinGit(on)
  abre(on)
  await $.command.run({ command: 'mi-mesa', args: 'hilo firma' } as never)
  for (const cols of [40, 60, 80]) {
    const ui = await $.ui.mount(ancho(40, cols))
    const texto = (n: unknown): string => {
      if (typeof n === 'string') return n
      if (Array.isArray(n)) return n.map(texto).join('')
      const o = n as { type?: string; props?: Record<string, unknown>; children?: unknown } | null
      if (!o || typeof o !== 'object') return ''
      const dentro = texto(o.children ?? o.props?.children ?? [])
      return dentro || (o.type === 'Button' ? String(o.props?.label ?? '') : '')
    }
    const filas: string[] = []
    const recorre = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(recorre)
      const o = n as { key?: string; props?: Record<string, unknown>; children?: unknown } | null
      if (!o || typeof o !== 'object') return
      const k = String(o.key ?? o.props?.key ?? '')
      if (/^(hilo-|LAN-)/u.test(k)) filas.push(texto(o))
      else recorre(o.children ?? o.props?.children ?? [])
    }
    recorre(await ui.drawn())
    expect(filas.length).toBeGreaterThan(3)
    for (const f of filas) expect(anchoEnTerminal(f)).toBeLessThanOrEqual(cols)
    await ui.unmount()
  }
})

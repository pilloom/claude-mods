import { expect, test } from 'claude-code/testing'

import { activos, agrupar, bloqueosDe, consultas, declaracionDeNoHilos, diaDeLaSemana, emojiDeTipo, familias, generar, inicioDeLaSemana, lineaDe, padreDe, problemaDeConfig, tramoDe } from './generador'
import type { Cliente, ConfigJira, Issue } from './generador'
import { combinarJira, opcionesDe } from './config'
import { base64, clienteJira } from './jira'
import { parseMesa } from './parse'

const CFG: ConfigJira = {
  url: 'https://x.atlassian.net',
  email: 'yo@x.test',
  token: 't',
  proyectos: ['ABC'],
  team: '',
  noHilos: ['backend'],
}

function i(key: string, labels: string[] = [], tipo = 'Task', updated = '2026-11-10T00:00:00Z'): Issue {
  return {
    key,
    fields: {
      summary: key,
      labels,
      updated,
      priority: { name: 'Medium' },
      status: { statusCategory: { key: 'new' } },
      issuetype: { name: tipo, subtask: false, hierarchyLevel: tipo === 'Epic' ? 1 : 0 },
      assignee: { accountId: 'yo', displayName: 'Yo' },
    },
  }
}

test('la semana abre el martes y el tramo lo dice como la mesa', () => {
  // 2026-11-15 es domingo: la semana empezó el martes 10.
  const domingo = new Date(2026, 10, 15, 12)
  expect(inicioDeLaSemana(domingo)).toBe('2026-11-10')
  expect(tramoDe(domingo)).toBe('MAR-DOM')
  const martes = new Date(2026, 10, 10, 9)
  expect(inicioDeLaSemana(martes)).toBe('2026-11-10')
  expect(tramoDe(martes)).toBe('MAR')
  // El lunes es el último día de la semana que acaba, no el primero de otra.
  expect(inicioDeLaSemana(new Date(2026, 10, 16, 9))).toBe('2026-11-10')
})

test('el resumen va entero a la mesa, no cortado a 58 (1.21.0)', () => {
  const t = i('A-1')
  t.fields.summary = 'Un resumen bastante más largo que cincuenta y ocho caracteres, que antes se cortaba con puntos'
  expect(lineaDe(t, 'pagos', 'yo', [])).toContain(t.fields.summary)
  expect(lineaDe(t, 'pagos', 'yo', [])).not.toContain('…')
})

test('cada ticket sale una vez, en su hilo más grande, y lo de sin etiqueta va aparte', () => {
  const g = agrupar([i('A-1', ['pagos', 'backend']), i('A-2', ['pagos', 'login']), i('A-3', ['login']), i('A-4', ['pagos']), i('A-5')], CFG.noHilos)
  const por = Object.fromEntries(g.map(x => [x.hilo, x.issues.map(y => y.key)]))
  expect(por).toEqual({ pagos: ['A-1', 'A-2', 'A-4'], login: ['A-3'], 'sin hilo': ['A-5'] })
  // Los otros hilos van con `+`, sin los que se dijo que no son hilo.
  expect(lineaDe(i('A-2', ['pagos', 'login', 'backend']), 'pagos', 'yo', CFG.noHilos)).toContain('+login')
  expect(lineaDe(i('A-1', ['pagos', 'backend']), 'pagos', 'yo', CFG.noHilos)).not.toContain('+')
})

test('el tipo se pinta en cualquier idioma, y el que no se conoce es ❔', () => {
  expect(emojiDeTipo(i('A-1', [], 'Bug'))).toBe('🐞')
  expect(emojiDeTipo(i('A-1', [], 'Error'))).toBe('🐞')
  expect(emojiDeTipo(i('A-1', [], 'Historia'))).toBe('📖')
  expect(emojiDeTipo(i('A-1', [], 'Tarea'))).toBe('✅')
  expect(emojiDeTipo(i('A-1', [], 'Spike'))).toBe('❔')
})

test('el Team va por su UUID y por el id del campo de esa instancia', () => {
  expect(problemaDeConfig({ ...CFG, team: 'Frontend' })).toMatch(/UUID/)
  expect(problemaDeConfig({ ...CFG, url: 'http://x' })).toMatch(/https/)
  expect(problemaDeConfig(CFG)).toBeUndefined()
  const team = '7d62bf4c-0211-44f8-8533-7c8f50da0fb6'
  const q = consultas({ ...CFG, team }, 10042, '2026-11-10')
  expect(q.abiertos).toBe(`project = "ABC" AND cf[10042] = "${team}" AND statusCategory != Done`)
  expect(q.cerrados).toContain('resolutiondate >= "2026-11-10"')
})

test('lo que escribe el generador lo lee el panel: hilos, tickets y pulso', async () => {
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql =>
      jql.includes('currentUser()')
        ? [i('ABC-1', ['pagos']), i('ABC-2', [], 'Epic')]
        : jql.includes('resolutiondate')
          ? [i('ABC-3')]
          : jql.includes('created')
            ? []
            : [i('ABC-1')],
  }
  const md = await generar(cliente, CFG, new Date(2026, 10, 15, 12))
  const m = parseMesa(md, 1)
  expect(m.generated).toBe('2026-11-15')
  expect(m.hilos.map(h => [h.title, h.tickets.map(t => t.key)])).toEqual([['pagos (1)', ['ABC-1']]])
  expect(m.pulso).toMatchObject({ tramo: 'MAR-DOM', abren: 0, cierran: 1, tuyos: 1, pendientes: 1, meta: 2 })
  // La épica no entra en la mesa: se cuenta al pie.
  expect(md).toContain('**1 épica** tuya')
  // La mesa dice contra qué instancia se generó, y el panel abre ahí los tickets.
  expect(m.jira).toBe('https://x.atlassian.net')
})

test('un Team con censo vacío es un error, no una mesa vacía', async () => {
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => 10001,
    buscar: async () => [],
  }
  const team = '7d62bf4c-0211-44f8-8533-7c8f50da0fb6'
  await expect(generar(cliente, { ...CFG, team }, new Date())).rejects.toThrow(/revisa el UUID/)
})

test('la etiqueta hace de equipo: filtra el censo entero y no forma hilo (1.20.0)', async () => {
  // IB: un solo Team, y la etiqueta de repo separa la mesa de la app de la del backend.
  const q = consultas({ ...CFG, etiqueta: 'ibaker-movil' }, undefined, '2026-11-10')
  expect(q.abiertos).toBe('project = "ABC" AND labels = "ibaker-movil" AND statusCategory != Done')
  expect(q.mios).toContain('labels = "ibaker-movil"')
  expect(q.creados).toContain('labels = "ibaker-movil"')
  expect(q.cerrados).toContain('labels = "ibaker-movil"')
  expect(problemaDeConfig({ ...CFG, etiqueta: 'ibaker movil' })).toMatch(/etiqueta/)
  expect(problemaDeConfig({ ...CFG, etiqueta: 'a" OR project = X' })).toMatch(/etiqueta/)

  const vistas: string[] = []
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => {
      vistas.push(jql)
      return jql.includes('currentUser()')
        ? [i('ABC-1', ['ibaker-movil', 'pagos']), i('ABC-2', ['Ibaker-Movil'])]
        : jql.includes('created') || jql.includes('resolutiondate')
          ? []
          : [i('ABC-1')]
    },
  }
  const md = await generar(cliente, { ...CFG, etiqueta: 'ibaker-movil' }, new Date(2026, 10, 15, 12))
  expect(vistas.every(j => j.includes('labels = "ibaker-movil"'))).toBe(true)
  const m = parseMesa(md, 1)
  // Los agrupa su hilo, no la etiqueta que llevan todos.
  expect(m.hilos.map(h => h.title)).toEqual(['pagos (1)', 'sin hilo (1)'])
  expect(md).toContain('etiqueta `ibaker-movil`')
  expect(md).not.toContain('+ibaker-movil')
})

test('una etiqueta con censo vacío es un error, no una mesa vacía', async () => {
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async () => [],
  }
  await expect(generar(cliente, { ...CFG, etiqueta: 'ibaker-movl' }, new Date())).rejects.toThrow(/revisa cómo se escribe/)
})

test('la semana abre el día que dice el repo (1.20.0)', async () => {
  expect(diaDeLaSemana('Lunes')).toBe(1)
  expect(diaDeLaSemana('miercoles')).toBe(3)
  expect(diaDeLaSemana('sábado')).toBe(6)
  expect(diaDeLaSemana('monday')).toBe(1)
  expect(diaDeLaSemana('lun')).toBeUndefined()
  // 2026-11-15 es domingo: con la semana en lunes empezó el 9, y el lunes 16 abre otra.
  const domingo = new Date(2026, 10, 15, 12)
  expect(inicioDeLaSemana(domingo, 1)).toBe('2026-11-09')
  expect(tramoDe(domingo, 1)).toBe('LUN-DOM')
  expect(inicioDeLaSemana(new Date(2026, 10, 16, 9), 1)).toBe('2026-11-16')
  expect(tramoDe(new Date(2026, 10, 16, 9), 1)).toBe('LUN')
  expect(problemaDeConfig({ ...CFG, semanaAbre: 7 })).toMatch(/día de la semana/)

  const vistas: string[] = []
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => {
      vistas.push(jql)
      return jql.includes('currentUser()') || !(jql.includes('created') || jql.includes('resolutiondate')) ? [i('ABC-1')] : []
    },
  }
  const md = await generar(cliente, { ...CFG, semanaAbre: 1 }, domingo)
  expect(vistas.some(j => j.includes('created >= "2026-11-09"'))).toBe(true)
  expect(parseMesa(md, 1).pulso).toMatchObject({ tramo: 'LUN-DOM' })
  expect(md).toContain('de **lunes a domingo**')
  // Sin decirlo, el martes de siempre.
  expect(await generar(cliente, CFG, domingo)).toContain('de **martes a lunes**')
})

test('el cliente pagina con nextPageToken y autentica en base64 UTF-8', async () => {
  expect(base64('yo@x.test:t')).toBe('eW9AeC50ZXN0OnQ=')
  expect(base64('ñ')).toBe('w7E=')
  const vistas: { auth: string | undefined; token: unknown }[] = []
  const c = clienteJira(async (_url, init) => {
    const body = JSON.parse(init?.body ?? '{}') as { nextPageToken?: string }
    vistas.push({ auth: init?.headers?.Authorization, token: body.nextPageToken })
    const primera = body.nextPageToken === undefined
    return {
      status: 200,
      ok: true,
      text: JSON.stringify(primera ? { issues: [i('A-1')], nextPageToken: 'p2', isLast: false } : { issues: [i('A-2')], isLast: true }),
    }
  }, CFG)
  const todos = await c.buscar('project = "ABC"', ['summary'])
  expect(todos.map(x => x.key)).toEqual(['A-1', 'A-2'])
  expect(vistas.map(v => v.token)).toEqual([undefined, 'p2'])
  expect(vistas[0]?.auth).toBe(`Basic ${base64('yo@x.test:t')}`)
})


test('con «Carrera con nombres» el generador escribe los nombres, y apagado no', async () => {
  const de = (key: string, id: string, nombre: string): Issue => {
    const x = i(key)
    x.fields.assignee = { accountId: id, displayName: nombre }
    return x
  }
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql =>
      jql.includes('currentUser()')
        ? [i('ABC-1')]
        : jql.includes('resolutiondate')
          ? [i('ABC-3'), de('ABC-4', 'm', 'Miguel Ángel Canto Poot'), de('ABC-5', 'm', 'Miguel Ángel Canto Poot')]
          : jql.includes('created')
            ? []
            : [i('ABC-1'), de('ABC-6', 'w', 'Wilberth | Sansores')],
  }
  const hoy = new Date(2026, 10, 15, 12)
  const apagado = await generar(cliente, CFG, hoy)
  expect(apagado).not.toContain('nombres:')
  expect(apagado).not.toContain('Miguel')
  const md = await generar(cliente, { ...CFG, nombres: true }, hoy)
  expect(md).toContain('carrera: 2/0 1/1 0/1')
  expect(md).toContain('nombres: Miguel Ángel Canto Poot | Tú | Wilberth Sansores')
  expect(parseMesa(md, 1).pulso?.carrera?.map(d => d.nombre)).toEqual(['Miguel Ángel Canto Poot', 'Tú', 'Wilberth Sansores'])
})

test('varios proyectos van en un solo censo, y los que están en pausa no se consultan', () => {
  const cfg: ConfigJira = { ...CFG, proyectos: ['LAN', 'PAG', 'NOT'], enPausa: ['PAG'] }
  expect(activos(cfg)).toEqual(['LAN', 'NOT'])
  const q = consultas(cfg, undefined, '2026-11-10')
  expect(q.abiertos).toBe('project in ("LAN", "NOT") AND statusCategory != Done')
  expect(q.cerrados).toContain('project in ("LAN", "NOT")')
  expect(q.mios).not.toContain('PAG')
  // Con uno solo, la consulta de siempre.
  expect(consultas({ ...cfg, enPausa: ['PAG', 'NOT'] }, undefined, '2026-11-10').abiertos).toBe(
    'project = "LAN" AND statusCategory != Done',
  )
  expect(problemaDeConfig(cfg)).toBeUndefined()
  expect(problemaDeConfig({ ...cfg, enPausa: ['LAN', 'PAG', 'NOT'] })).toMatch(/en pausa/)
  expect(problemaDeConfig({ ...cfg, proyectos: [] })).toMatch(/Falta el proyecto/)
  expect(problemaDeConfig({ ...cfg, enPausa: ['pa g'] })).toMatch(/no es una clave/)
})

test('la mesa dice al pie qué proyectos están en pausa', async () => {
  const vistas: string[] = []
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => {
      vistas.push(jql)
      return jql.includes('currentUser()') ? [i('LAN-1', ['sesiones']), i('NOT-7', ['sesiones'])] : [i('LAN-1')]
    },
  }
  const md = await generar(cliente, { ...CFG, proyectos: ['LAN', 'PAG', 'NOT'], enPausa: ['PAG'] }, new Date(2026, 10, 15, 12))
  // Un hilo abarca tickets de varios proyectos: el hilo es la etiqueta, no el espacio.
  expect(parseMesa(md, 1).hilos.map(h => [h.title, h.tickets.map(t => t.key)])).toEqual([['sesiones (2)', ['LAN-1', 'NOT-7']]])
  expect(md).toContain('proyectos **LAN**, **NOT**')
  expect(md).toContain('**1 proyecto** en pausa')
  expect(md).toContain(': PAG.')
  expect(vistas.every(q => !q.includes('PAG'))).toBe(true)
})


/** Una subtarea de `padre`, sin etiquetas: Jira no le hereda las del padre. */
function sub(key: string, padre: string, labels: string[] = []): Issue {
  const x = i(key, labels, 'Subtarea')
  x.fields.issuetype = { name: 'Subtarea', subtask: true, hierarchyLevel: -1 }
  x.fields.parent = { key: padre, fields: { summary: `Padre ${padre}`, issuetype: { name: 'Historia' } } }
  return x
}

/** Las subtareas de un padre: `hechas` de ellas en Done. */
function conSubtareas(x: Issue, total: number, hechas: number): Issue {
  x.fields.subtasks = Array.from({ length: total }, (_, n) => ({
    key: `${x.key}-s${n}`,
    fields: { status: { statusCategory: { key: n < hechas ? 'done' : 'new' } } },
  }))
  return x
}

test('cada subtarea va debajo de su padre y en el hilo del padre, aunque no tenga etiquetas', () => {
  const g = agrupar([sub('A-11', 'A-10'), i('A-3', ['login']), conSubtareas(i('A-10', ['pagos'], 'Historia'), 4, 2), sub('A-12', 'A-10')], [])
  expect(g.map(x => [x.hilo, x.issues.map(y => y.key)])).toEqual([
    ['login', ['A-3']],
    ['pagos', ['A-10', 'A-11', 'A-12']],
  ])
  expect(lineaDe(g[1]!.issues[0]!, 'pagos', 'yo', [])).toContain('[2/4]')
  expect(lineaDe(sub('A-11', 'A-10'), 'pagos', 'yo', [])).toContain('↑A-10')
})

test('el parent de una historia es su épica, y no la cuelga de nada', () => {
  const h = i('A-5', ['pagos'], 'Historia')
  h.fields.parent = { key: 'A-1', fields: { summary: 'Épica' } }
  expect(padreDe(h)).toBeUndefined()
  expect(familias([h]).map(f => [f.raiz.key, f.fantasma])).toEqual([['A-5', false]])
  expect(lineaDe(h, 'pagos', 'yo', [])).not.toContain('↑')
})

test('el padre que no es tuyo sale como contexto, con su hilo y quién lo tiene', async () => {
  const padre = conSubtareas(i('ABC-20', ['cobros'], 'Historia'), 3, 1)
  padre.fields.assignee = { accountId: 'm', displayName: 'Marta' }
  const vistas: string[] = []
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => {
      vistas.push(jql)
      if (jql.startsWith('key in')) return [padre]
      return jql.includes('currentUser()')
        ? [sub('ABC-21', 'ABC-20'), conSubtareas(i('ABC-10', ['pagos'], 'Historia'), 2, 0), sub('ABC-11', 'ABC-10'), sub('ABC-22', 'ABC-20')]
        : [i('ABC-1')]
    },
  }
  const md = await generar(cliente, CFG, new Date(2026, 10, 15, 12))
  // Solo se piden los padres que faltan, por clave.
  expect(vistas).toContain('key in ("ABC-20")')
  const m = parseMesa(md, 1)
  const cobros = m.hilos.find(h => h.title.startsWith('cobros'))
  // El padre de contexto no cuenta en el hilo: dos tickets tuyos, no tres.
  expect(cobros?.title).toBe('cobros (2)')
  expect(cobros?.tickets.map(t => [t.key, t.contexto ?? false, t.rama ?? '', t.padre ?? ''])).toEqual([
    ['ABC-20', true, '', ''],
    ['ABC-21', false, '├', 'ABC-20'],
    ['ABC-22', false, '└', 'ABC-20'],
  ])
  expect(cobros?.tickets[0]).toMatchObject({ owner: 'Marta', progreso: { hechas: 1, total: 3 } })
  const pagos = m.hilos.find(h => h.title.startsWith('pagos'))
  expect(pagos?.tickets.map(t => [t.key, t.rama ?? ''])).toEqual([['ABC-10', ''], ['ABC-11', '└']])
  expect(md).toContain('**4 tickets**')
})

test('si Jira no da el padre, se arma con lo que trae la subtarea y la mesa sale igual', async () => {
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => {
      if (jql.startsWith('key in')) throw new Error('403')
      return jql.includes('currentUser()') ? [sub('ABC-21', 'ABC-20', ['cobros'])] : [i('ABC-1')]
    },
  }
  const m = parseMesa(await generar(cliente, CFG, new Date(2026, 10, 15, 12)), 1)
  const t = m.hilos[0]?.tickets ?? []
  expect(m.hilos[0]?.title).toBe('cobros (1)')
  expect(t.map(x => [x.key, x.summary, x.contexto ?? false, x.rama ?? ''])).toEqual([
    ['ABC-20', 'Padre ABC-20', true, ''],
    ['ABC-21', 'ABC-21', false, '└'],
  ])
  // De ese padre no se sabe quién lo tiene, y no se inventa un «sin asignar».
  expect(t[0]?.owner).toBeUndefined()
})


test('ida y vuelta: un → o un _ en el título no rompen la línea que lee el panel', async () => {
  const x = i('MY_P-1', ['pagos'], 'Historia')
  x.fields.summary = 'Migrar pagos → Stripe con +2 reintentos'
  x.fields.assignee = { accountId: 'ana', displayName: 'Ana' }
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => (jql.includes('currentUser()') ? [conSubtareas(x, 2, 1), sub('MY_P-2', 'MY_P-1')] : [i('MY_P-9')]),
  }
  const m = parseMesa(await generar(cliente, { ...CFG, proyectos: ['MY_P'] }, new Date(2026, 10, 15, 12)), 1)
  const t = m.hilos[0]?.tickets ?? []
  expect(t[0]).toMatchObject({ key: 'MY_P-1', summary: 'Migrar pagos → Stripe con +2 reintentos', owner: 'Ana', progreso: { hechas: 1, total: 2 } })
  expect(t[1]).toMatchObject({ key: 'MY_P-2', padre: 'MY_P-1', rama: '└' })
})

test('modo supervisión: la mesa es todo lo abierto del censo, de quien sea, y el panel lo sabe', async () => {
  const team = '7d62bf4c-0211-44f8-8533-7c8f50da0fb6'
  const q = consultas({ ...CFG, team, supervision: true }, 10042, '2026-11-10')
  expect(q.mios).toBe(`project = "ABC" AND cf[10042] = "${team}" AND statusCategory != Done ORDER BY updated DESC`)
  expect(consultas(CFG, undefined, '2026-11-10').mios).toContain('currentUser()')

  const deMarta = i('ABC-5', ['pagos'])
  deMarta.fields.assignee = { accountId: 'marta', displayName: 'Marta' }
  const suelto = i('ABC-6', ['pagos'])
  suelto.fields.assignee = null
  const vistas: string[] = []
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => {
      vistas.push(jql)
      return jql.includes('resolutiondate') || jql.includes('created') ? [] : [i('ABC-1', ['pagos']), deMarta, suelto]
    },
  }
  const md = await generar(cliente, { ...CFG, supervision: true }, new Date(2026, 10, 15, 12))
  expect(vistas.some(j => j.includes('currentUser()'))).toBe(false)
  const m = parseMesa(md, 1)
  expect(m.supervision).toBe(true)
  expect(m.hilos.map(h => [h.title, h.tickets.map(t => [t.key, t.owner])])).toEqual([
    ['pagos (3)', [['ABC-1', undefined], ['ABC-5', 'Marta'], ['ABC-6', 'sin asignar']]],
  ])
  // Los sin asignar están en la mesa: el pie no los cuenta como «lo que no está».
  expect(md).not.toContain('sin asignar en el')
  // Y la mesa de siempre no se dice de supervisión.
  const normal = parseMesa(await generar(cliente, CFG, new Date(2026, 10, 15, 12)), 1)
  expect(normal.supervision).toBeUndefined()
})

test('el pulso cuenta el trabajo hoja: subtareas y sueltos sí, padres de subtareas no', async () => {
  const historia = conSubtareas(i('ABC-30', [], 'Historia'), 2, 2)
  const suelta = i('ABC-31')
  const cerrados = [historia, sub('ABC-32', 'ABC-30'), sub('ABC-33', 'ABC-30'), suelta]
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql =>
      jql.includes('resolutiondate') ? cerrados : jql.includes('created') ? [sub('ABC-34', 'ABC-30')] : [i('ABC-1')],
  }
  const md = await generar(cliente, CFG, new Date(2026, 10, 15, 12))
  const m = parseMesa(md, 1)
  expect(m.pulso).toMatchObject({ abren: 1, cierran: 3, tuyos: 3 })
  expect(md).toContain('padres: 1')
})


test('las subtareas que el buscador no ve por Team llegan por su padre (1.20.1)', async () => {
  // REN (zariamed): `cf[10001] = uuid` no devuelve ninguna subtarea, aunque la
  // subtarea herede el Team; `parent in (…)` sí.
  const team = '7d62bf4c-0211-44f8-8533-7c8f50da0fb6'
  const historia = conSubtareas(i('REN-55', ['cobros'], 'Historia'), 4, 1)
  const deMarta = sub('REN-396', 'REN-55')
  deMarta.fields.assignee = { accountId: 'marta', displayName: 'Marta' }
  deMarta.fields.reporter = { accountId: 'marta' }
  const creadaPorMi = sub('REN-395', 'REN-55')
  creadaPorMi.fields.assignee = null
  creadaPorMi.fields.reporter = { accountId: 'yo' }
  const cerrada = sub('REN-398', 'REN-55')
  cerrada.fields.status = { statusCategory: { key: 'done' } }
  const vistas: string[] = []
  const ren: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => 10001,
    buscar: async jql => {
      vistas.push(jql)
      if (jql.startsWith('key in')) return []
      if (jql.includes('parent in')) {
        if (jql.includes('cf[10001]')) return []
        if (jql.includes('resolutiondate')) return [cerrada]
        if (jql.includes('created')) return [sub('REN-399', 'REN-55')]
        return [sub('REN-397', 'REN-55'), deMarta, creadaPorMi]
      }
      // Con el Team, solo los padres: nunca una subtarea.
      return jql.includes('resolutiondate') || jql.includes('created') ? [] : [historia]
    },
  }
  const hoy = new Date(2026, 10, 15, 12)
  const md = await generar(ren, { ...CFG, proyectos: ['REN'], team }, hoy)
  // La segunda consulta va sin el Team, con los padres del censo.
  expect(vistas).toContain('issuetype in subTaskIssueTypes() AND parent in ("REN-55") AND statusCategory != Done')
  const m = parseMesa(md, 1)
  expect(m.hilos[0]?.tickets.map(t => [t.key, t.rama ?? '', t.padre ?? ''])).toEqual([
    ['REN-55', '', ''],
    ['REN-397', '├', 'REN-55'],
    ['REN-395', '└', 'REN-55'],
  ])
  // El pulso cuenta las hojas: abren REN-399, cierra REN-398, y la meta tiene
  // las tres abiertas —la de Marta también— más la cerrada.
  expect(m.pulso).toMatchObject({ abren: 1, cierran: 1, meta: 4 })
  expect(md).toContain('padres: 0')
  // En supervisión, también la de Marta.
  const sup = parseMesa(await generar(ren, { ...CFG, proyectos: ['REN'], team, supervision: true }, hoy), 1)
  expect(sup.hilos[0]?.tickets.map(t => t.key)).toEqual(['REN-55', 'REN-397', 'REN-396', 'REN-395'])

  // LAN (aroba2803): el Team ya trae la subtarea, y la unión no la duplica.
  const lan: Cliente = {
    ...ren,
    buscar: async jql => {
      if (jql.startsWith('key in')) return []
      if (jql.includes('resolutiondate') || jql.includes('created')) return []
      return [conSubtareas(i('LAN-1', ['pagos'], 'Historia'), 1, 0), sub('LAN-2', 'LAN-1')]
    },
  }
  const ml = parseMesa(await generar(lan, { ...CFG, proyectos: ['LAN'], team }, hoy), 1)
  expect(ml.hilos[0]?.tickets.map(t => t.key)).toEqual(['LAN-1', 'LAN-2'])
  expect(ml.pulso).toMatchObject({ meta: 1 })
})

test('con la etiqueta, las subtareas sin ella llegan por su padre (1.20.1)', async () => {
  // Jira no hereda las etiquetas: la subtarea sin `ibaker-movil` no entraba.
  const historia = conSubtareas(i('IB-10', ['ibaker-movil', 'pagos'], 'Historia'), 2, 0)
  const conEtiqueta = sub('IB-12', 'IB-10', ['ibaker-movil'])
  const vistas: string[] = []
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => {
      vistas.push(jql)
      if (jql.startsWith('key in')) return []
      if (jql.includes('parent in'))
        return jql.includes('resolutiondate') || jql.includes('created') ? [] : [sub('IB-11', 'IB-10'), conEtiqueta]
      return jql.includes('resolutiondate') || jql.includes('created') ? [] : [historia, conEtiqueta]
    },
  }
  const md = await generar(cliente, { ...CFG, proyectos: ['IB'], etiqueta: 'ibaker-movil' }, new Date(2026, 10, 15, 12))
  expect(vistas.filter(j => j.includes('parent in')).every(j => !j.includes('labels ='))).toBe(true)
  const m = parseMesa(md, 1)
  expect(m.hilos.map(h => [h.title, h.tickets.map(t => t.key)])).toEqual([['pagos (3)', ['IB-10', 'IB-12', 'IB-11']]])
  expect(m.pulso).toMatchObject({ meta: 2 })
})

test('lo que está en curso lleva su último movimiento, y el panel lo lee (1.37.0)', () => {
  const t = i('A-1', ['pagos', 'login'], 'Task', '2026-11-10T12:00:00Z')
  const linea = () => lineaDe(t, 'pagos', 'yo', [])
  // Sin empezar no está parado: está en la cola.
  expect(linea()).not.toContain('~')
  t.fields.status = { statusCategory: { key: 'indeterminate' } }
  t.fields.assignee = { accountId: 'm', displayName: 'Marta' }
  expect(linea()).toContain('A-1  ~2026-11-10  +login  → Marta')
  const leido = parseMesa(`## pagos (1)\n\n\`\`\`\n${linea()}\n\`\`\`\n`, 1).hilos[0]?.tickets[0]
  expect(leido).toMatchObject({ summary: 'A-1', movido: '2026-11-10', otherThreads: '+login', owner: 'Marta' })
  // Un padre ajeno es contexto, y una historia se mueve por sus subtareas.
  expect(lineaDe(t, 'pagos', 'yo', [], { fantasma: true })).not.toContain('~')
  t.fields.subtasks = [{ key: 'A-2' }]
  expect(linea()).not.toContain('~')
  t.fields.subtasks = []
  t.fields.updated = 'ayer'
  expect(linea()).not.toContain('~')
})

test('lo que está sin empezar lleva el día en que se creó, y el panel lo lee (1.38.0)', () => {
  // A mediodía, para que la fecha local sea la misma en cualquier huso.
  const t = i('A-1', ['pagos', 'login'], 'Task', '2026-11-10T12:00:00Z')
  const linea = () => lineaDe(t, 'pagos', 'yo', [])
  // Sin el campo, la línea de siempre.
  expect(linea()).not.toContain('*')
  t.fields.created = '2026-09-30T12:00:00Z'
  expect(linea()).toContain('A-1  *2026-09-30  +login')
  const leido = parseMesa(`## pagos (1)\n\n\`\`\`\n${linea()}\n\`\`\`\n`, 1).hilos[0]?.tickets[0]
  expect(leido).toMatchObject({ summary: 'A-1', creado: '2026-09-30', otherThreads: '+login' })
  expect(leido?.movido).toBeUndefined()
  expect(lineaDe(t, 'pagos', 'yo', [], { fantasma: true })).not.toContain('*')
  // Con las subtareas por empezar sigue esperando; con una en marcha, ya no.
  const hija = (key: string) => ({ key: 'A-2', fields: { status: { statusCategory: { key } } } })
  t.fields.subtasks = [hija('new')]
  expect(linea()).toContain('*2026-09-30')
  t.fields.subtasks = [hija('new'), hija('indeterminate')]
  expect(linea()).not.toContain('*')
  // En curso lleva su último movimiento, y no los dos.
  t.fields.subtasks = []
  t.fields.status = { statusCategory: { key: 'indeterminate' } }
  expect(linea()).toContain('  ~2026-11-10')
  expect(linea()).not.toContain('*')
})

test('un enlace «is blocked by» sin terminar pone 🚧 y dice cuál, y el panel lo lee (1.43.0)', () => {
  const BLOCKS = { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' }
  const otro = (key: string, cat: string) => ({ key, fields: { status: { statusCategory: { key: cat } } } })
  const t = i('A-1', ['pagos', 'login'], 'Task', '2026-11-10T12:00:00Z')
  t.fields.created = '2026-11-01T12:00:00Z'
  const linea = () => lineaDe(t, 'pagos', 'yo', [])
  const marca = () => linea().slice(0, 2)
  // Ni el que bloquea a otros, ni el relacionado, ni el bloqueo ya terminado.
  t.fields.issuelinks = [
    { type: BLOCKS, outwardIssue: otro('A-7', 'new') },
    { type: { name: 'Relates', inward: 'relates to', outward: 'relates to' }, inwardIssue: otro('A-8', 'new') },
    { type: BLOCKS, inwardIssue: otro('A-9', 'done') },
  ]
  expect(marca()).toBe('· ')
  expect(linea()).not.toContain('⛔')
  // Los que faltan por terminar, también los que no están en la mesa.
  t.fields.issuelinks.push({ type: BLOCKS, inwardIssue: otro('B-2', 'new') }, { type: BLOCKS, inwardIssue: otro('A-3', 'indeterminate') })
  t.fields.subtasks = [{ key: 'A-2', fields: { status: { statusCategory: { key: 'new' } } } }]
  expect(marca()).toBe('🚧')
  expect(linea()).toContain('A-1  ⛔B-2,A-3  [0/1]  *2026-11-01  +login')
  const leido = parseMesa(`## pagos (1)\n\n\`\`\`\n${linea()}\n\`\`\`\n`, 1).hilos[0]?.tickets[0]
  expect(leido).toMatchObject({ mark: '🚧', summary: 'A-1', bloqueos: ['B-2', 'A-3'], progreso: { hechas: 0, total: 1 }, creado: '2026-11-01' })
  // El padre de contexto no es trabajo tuyo: ni marca ni bloqueos.
  expect(lineaDe(t, 'pagos', 'yo', [], { fantasma: true })).not.toContain('⛔')
  // En curso y bloqueado gana el 🚧, y el `~` sigue diciendo que está en curso.
  t.fields.subtasks = []
  t.fields.status = { statusCategory: { key: 'indeterminate' } }
  expect(marca()).toBe('🚧')
  expect(linea()).toContain('  ~2026-11-10')
})

test('el bloqueo se reconoce por cómo se lee desde el bloqueado, en español y con el tipo al revés (1.43.0)', () => {
  const b = { key: 'A-2', fields: { status: { statusCategory: { key: 'new' } } } }
  const con = (l: NonNullable<Issue['fields']['issuelinks']>[number]) => {
    const t = i('A-1')
    t.fields.issuelinks = [l]
    return bloqueosDe(t)
  }
  expect(con({ type: { name: 'Bloqueo', inward: 'está bloqueado por', outward: 'bloquea a' }, inwardIssue: b })).toEqual(['A-2'])
  expect(con({ type: { name: 'Bloqueo', inward: 'está bloqueado por', outward: 'bloquea a' }, outwardIssue: b })).toEqual([])
  expect(con({ type: { name: 'Dep', inward: 'blocks', outward: 'is blocked by' }, outwardIssue: b })).toEqual(['A-2'])
  expect(con({ type: { name: 'Blocks', inward: 'est bloqué par', outward: 'bloque' }, inwardIssue: b })).toEqual(['A-2'])
  // Sin estado no consta que esté terminado.
  expect(con({ type: { name: 'Blocks', inward: 'is blocked by' }, inwardIssue: { key: 'A-2' } })).toEqual(['A-2'])
  // La etiqueta sigue marcando sola, sin decir qué lo bloquea.
  expect(lineaDe(i('A-1', ['bloqueado-por-legal']), 'x', 'yo', [])).toMatch(/^🚧 ✅ A-1 +med  A-1$/u)
})

test('la mesa pide los enlaces a Jira (1.43.0)', async () => {
  const pedidos: string[][] = []
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async (jql, campos) => {
      if (jql.includes('currentUser()')) pedidos.push([...campos])
      return []
    },
  }
  await generar(cliente, CFG, new Date(2026, 10, 15, 12))
  expect(pedidos).toHaveLength(1)
  expect(pedidos[0]).toContain('issuelinks')
})

test('para cerrar, solo los estados de hecho que no piden rellenar nada, y el cambio va sin cuerpo de vuelta (1.41.0)', async () => {
  const pedidas: { ruta: string; method?: string; body?: string }[] = []
  const a = (id: string, name: string, key: string, fields: object = {}) => ({ id, to: { name, statusCategory: { key } }, fields })
  const cfg = { url: 'https://a.atlassian.net', email: 'e', token: 't', proyectos: ['A'], team: '', noHilos: [] }
  const c = clienteJira(async (url, init) => {
    pedidas.push({ ruta: url.replace('https://a.atlassian.net', ''), ...init })
    if (init?.method === 'POST') return { status: 204, ok: true, text: '' }
    const cuerpo = url.includes('/transitions')
      ? {
          transitions: [
            a('1', 'En curso', 'indeterminate'),
            a('2', 'Hecho', 'done'),
            a('3', 'Descartado', 'done', { resolution: { required: true, hasDefaultValue: true } }),
            a('4', 'Rechazado', 'done', { motivo: { required: true, hasDefaultValue: false } }),
            a('5', 'Hecho', 'done'),
          ],
        }
      : {
          fields: {
            summary: 'Lo  de\nsiempre',
            status: { statusCategory: { key: 'new' } },
            subtasks: [{ fields: { status: { statusCategory: { key: 'done' } } } }, { fields: { status: { statusCategory: { key: 'new' } } } }],
          },
        }
    return { status: 200, ok: true, text: JSON.stringify(cuerpo) }
  }, cfg)
  expect(await c.paraCerrar('A-1')).toEqual({
    resumen: 'Lo de siempre',
    sinEmpezar: true,
    abiertas: 1,
    estados: [{ id: '2', nombre: 'Hecho' }, { id: '3', nombre: 'Descartado' }],
  })
  // Mirar no escribe nada.
  expect(pedidas.every(p => p.method === 'GET')).toBe(true)
  await c.cerrar('A-1', '3')
  expect(pedidas.at(-1)).toMatchObject({ ruta: '/rest/api/3/issue/A-1/transitions', method: 'POST', body: '{"transition":{"id":"3"}}' })
})


test('declara las etiquetas apagadas imprimiéndolas, no a mano', () => {
  const linea = declaracionDeNoHilos(['backend', 'auth', 'en-espera'])
  // Ordenadas y todas presentes: el lector tiene que poder buscar la suya.
  expect(linea).toContain('`auth`, `backend`, `en-espera`')
  // La regla del motor, que no depende de la configuración, también se dice.
  expect(linea).toContain('bloqueado')
  expect(linea).toContain('blocked')
  // Y la decisión de diseño que no se deduce de la lista, con el contraejemplo
  // que la hace concreta: una etiqueta que PARECE marcador y sí hace hilo.
  expect(linea).toContain('La lista inversa no existe')
  expect(linea).toContain('`deuda-tecnica`')
  // La procedencia entera: `noHilos` no sale solo del `.mi-mesa.json`.
  expect(linea).toContain('/config')
  expect(linea).toContain('la etiqueta que hace de censo')
})

test('la lista no se atribuye a un solo fichero: puede venir de /config', () => {
  // Un repositorio SIN `.mi-mesa.json` las recibe de `/config` igual, y
  // `combinarJira` las une. Mandar al lector al fichero del repo le manda a
  // buscar donde no está, que es el agujero que este ticket cierra.
  const p = opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraEmail: 'e', jiraToken: 't', jiraProyecto: 'LAN', jiraTeam: '', etiquetasNoHilo: 'qa, soporte' })
  const cfg = combinarJira(p, undefined)
  expect([...(cfg?.noHilos ?? [])].sort()).toEqual(['qa', 'soporte'])
  expect(declaracionDeNoHilos(cfg?.noHilos ?? [])).toContain('`qa`, `soporte`')
})

test('sin etiquetas apagadas lo dice en voz alta, en vez de callar', () => {
  // Es el caso que más engaña: ahí `backend` SÍ hace hilo y nada lo delata.
  const linea = declaracionDeNoHilos([])
  expect(linea).toContain('cualquier otra etiqueta hace hilo')
  expect(linea).toContain('`backend`')
  // Vacía es vacía en los DOS sitios, no solo en el fichero del repositorio.
  expect(linea).toContain('`/config`')
  // No puede prometer una lista que no hay.
  expect(linea).not.toContain('La lista inversa no existe')
})

test('la declaración no repite una etiqueta ni distingue mayúsculas', () => {
  // `cfg.etiqueta` se mezcla con `noHilos` antes de llegar aquí, así que la
  // repetición es un caso real, no hipotético.
  const linea = declaracionDeNoHilos(['Backend', 'backend', 'AUTH'])
  expect(linea).toContain('`auth`, `backend`')
  expect(linea).toContain('2 apagadas')
})

test('y la mesa generada la lleva de verdad, con las etiquetas de ESTE repo', async () => {
  // 🔴 Los tres casos de arriba prueban la función suelta: si nadie la llamara,
  // seguirían verdes con la mesa callada. Ése es exactamente el defecto que
  // LAN-2786 cierra, así que aquí se mira el fichero que sale.
  const cliente: Cliente = {
    yo: async () => ({ accountId: 'yo', displayName: 'Yo' }),
    campoTeam: async () => undefined,
    buscar: async jql => (jql.includes('currentUser()') ? [i('ABC-1', ['sesiones', 'backend'])] : []),
  }
  const md = await generar(cliente, { ...CFG, noHilos: ['backend', 'en-espera'] }, new Date(2026, 10, 15, 12))

  expect(md).toContain('## Lo que NO está aquí')
  expect(md).toContain('`backend`, `en-espera`')
  expect(md).toContain('La lista inversa no existe')
  expect(md).toContain('`deuda-tecnica`')
  // Y lo apagado no aparece como hilo del ticket, que es lo que la frase explica.
  expect(parseMesa(md, 1).hilos.map(h => h.title)).toEqual(['sesiones (1)'])
})

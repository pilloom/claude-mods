import { expect, test } from 'claude-code/testing'

import { pendientes, propuesta, proyectosDe, rutasDeCredencialesEn, teamDe, textoDe } from './migrar'

test('los proyectos salen de las claves de la mesa, del más usado al menos', () => {
  expect(proyectosDe(['LAN-1', 'PAG-2', 'LAN-3', 'mal', 'X_Y-4'])).toEqual(['LAN', 'PAG', 'X_Y'])
  expect(proyectosDe([])).toEqual([])
})

test('el Team de tus tickets: el que más se repite, con cuántos hay de otros', () => {
  const back = { id: 'uuid-back', name: 'Backend' }
  const front = { id: 'uuid-front', title: 'Frontend' }
  expect(teamDe([back, front, back, null, 'nada-raro', undefined])).toEqual({ id: 'uuid-back', nombre: 'Backend', suyos: 2, total: 4, distintos: 3 })
  expect(teamDe([null, undefined, {}])).toBeUndefined()
})

test('la propuesta: con Team visto, sin Team y elegido a mano', () => {
  const visto = { id: 'u1', nombre: 'Backend', suyos: 5, total: 6, distintos: 2 }
  const con = propuesta({ proyectos: ['LAN'], sitio: 'https://equipo.atlassian.net', visto, credenciales: '~/.config/e/jira.env' })
  expect(con.config).toEqual({ proyectos: ['LAN'], team: 'u1', jira: 'https://equipo.atlassian.net', credenciales: '~/.config/e/jira.env' })
  // Con dos Teams, la elección se dice.
  expect(con.notas.join(' ')).toMatch(/2 Teams: elegí «Backend» \(5 de 6\)/)
  // Sin Team visto: el proyecto entero, explícito, para que no se cuele el de /config.
  const sin = propuesta({ proyectos: ['TL'], sitio: 'https://r.atlassian.net', sinTeam: 'este Jira no tiene campo Team' })
  expect(sin.config).toEqual({ proyectos: ['TL'], team: '', jira: 'https://r.atlassian.net' })
  expect(sin.notas.join(' ')).toMatch(/^Sin Team: este Jira no tiene campo Team/)
  // Lo que dijo el usuario manda, y no se comenta.
  expect(propuesta({ proyectos: ['TL'], sitio: 'https://r.atlassian.net', team: 'u9', visto }).config.team).toBe('u9')
  // Sin sitio, se dice qué añadir.
  expect(propuesta({ proyectos: ['TL'], team: '' }).notas.join(' ')).toMatch(/"jira": "https:\/\/<sitio>\.atlassian\.net"/)
})

test('con muchos proyectos sacados de la mesa, se avisa', () => {
  const muchos = ['A', 'B', 'C', 'D']
  expect(propuesta({ proyectos: muchos, sitio: 'https://r.atlassian.net', team: '', deducidos: true }).notas.join(' ')).toMatch(/^Son 4 proyectos/)
  expect(propuesta({ proyectos: muchos, sitio: 'https://r.atlassian.net', team: '' }).notas).toEqual([])
})

test('las rutas de credenciales que nombra el guion, como ~/', () => {
  const js = "const ENV = join(homedir(), 'Developer/equipo/jira-lite-mcp/.env')\nconst otro = '/Users/yo/.config/a/jira.env'"
  expect(rutasDeCredencialesEn(js, '/Users/yo/')).toEqual(['~/Developer/equipo/jira-lite-mcp/.env', '~/.config/a/jira.env'])
  // Sin nombrar la carpeta personal, un relativo es del repo: no cuenta.
  expect(rutasDeCredencialesEn("leer('config/.env')", '/Users/yo')).toEqual([])
  // Ni rutas de otros, ni .., ni lo que se arma con variables.
  expect(rutasDeCredencialesEn("homedir(); '/etc/.env'; '~/../x/.env'; `${dir}/.env`; '~/.config/l/jira.env'", '/Users/yo')).toEqual(['~/.config/l/jira.env'])
})

test('el fichero se escribe con sangría y salto final, y lo pendiente nombra el guion', () => {
  expect(textoDe({ proyectos: ['TL'], team: '' })).toBe('{\n  "proyectos": [\n    "TL"\n  ],\n  "team": ""\n}\n')
  const p = pendientes('scripts/qa/listar-mi-mesa.js')
  expect(p).toMatch(/versionar \.mi-mesa\.json/)
  expect(p).toMatch(/quién manda correr scripts\/qa\/listar-mi-mesa\.js/)
  expect(p).toMatch(/en una rama y con el visto bueno del usuario/)
})

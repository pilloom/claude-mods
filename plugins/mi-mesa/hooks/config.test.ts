import { expect, test } from 'claude-code/testing'

import { combinarJira, leerConfigDeRepo, leerCredenciales, opcionesDe, rutaDeCredenciales } from './config'

const VACIO = opcionesDe({})

test('las credenciales se leen como texto: con o sin export, con o sin comillas', () => {
  const env = [
    '# Jira de Lanzadera',
    'export JIRA_URL=https://equipo.atlassian.net',
    'JIRA_EMAIL="yo@equipo.test"',
    "export JIRA_TOKEN='abc$HOME;rm -rf'",
    'OTRA=nada',
  ].join('\n')
  // Nada se expande ni se ejecuta: el token es lo que hay entre comillas, tal cual.
  expect(leerCredenciales(env)).toEqual({ url: 'https://equipo.atlassian.net', email: 'yo@equipo.test', token: 'abc$HOME;rm -rf' })
  expect(leerCredenciales('JIRA_API_TOKEN=t  # comentario')).toEqual({ token: 't' })
  expect(leerCredenciales('')).toEqual({})
})

test('el .mi-mesa.json del repo: proyectos, Team, etiquetas y la ruta de credenciales', () => {
  expect(leerConfigDeRepo('{"proyectos":["lan","PAG"],"team":"","etiquetasNoHilo":"Backend, QA","credenciales":"~/.config/l/jira.env"}')).toEqual({
    proyectos: ['LAN', 'PAG'],
    team: '',
    noHilos: ['backend', 'qa'],
    credenciales: '~/.config/l/jira.env',
  })
  expect(leerConfigDeRepo('{"proyectos":"LAN"}')).toEqual({ proyectos: ['LAN'] })
  expect(() => leerConfigDeRepo('{proyectos')).toThrow(/no es JSON/)
  expect(() => leerConfigDeRepo('[]')).toThrow(/objeto/)
})

test('🔴 la ruta de credenciales solo vale bajo ~/, sin .. y con el HOME conocido', () => {
  expect(rutaDeCredenciales('~/.config/l/jira.env', '/home/yo/')).toBe('/home/yo/.config/l/jira.env')
  expect(rutaDeCredenciales('~/x', undefined)).toBeUndefined()
  // Ni cualquier sitio de la máquina, ni un fichero del repo, ni salirse de casa.
  expect(rutaDeCredenciales('/dev/zero', '/home/yo')).toBeUndefined()
  expect(rutaDeCredenciales('conf/j.env', '/home/yo')).toBeUndefined()
  expect(rutaDeCredenciales('~/../otro/j.env', '/home/yo')).toBeUndefined()
})

test('con el repo y el jira.env no hay que configurar nada', () => {
  const cfg = combinarJira(
    VACIO,
    { proyectos: ['LAN'], team: 'uuid', credenciales: '~/j.env' },
    { url: 'https://equipo.atlassian.net', email: 'yo@equipo.test', token: 't' },
  )
  expect(cfg).toMatchObject({ url: 'https://equipo.atlassian.net', email: 'yo@equipo.test', token: 't', proyectos: ['LAN'], team: 'uuid' })
  // Sin URL o sin proyecto no hay generador: la ↻ corre el guion, como antes.
  expect(combinarJira(VACIO, { proyectos: ['LAN'] }, { token: 't' })).toBeUndefined()
  expect(combinarJira(VACIO, {}, { url: 'https://e.atlassian.net', token: 't' })).toBeUndefined()
})

test('lo del repo manda sobre /config, que es global; lo personal se queda', () => {
  const p = opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraEmail: 'e', jiraToken: 't', jiraProyecto: 'REN', jiraTeam: 'otro', jiraProyectosEnPausa: 'PAG', etiquetasNoHilo: 'qa', carreraConNombres: true })
  const cfg = combinarJira(p, { proyectos: ['LAN', 'PAG'], team: '', noHilos: ['backend'] })
  expect(cfg).toMatchObject({ proyectos: ['LAN', 'PAG'], team: '', enPausa: ['PAG'], nombres: true })
  expect([...(cfg?.noHilos ?? [])].sort()).toEqual(['backend', 'qa'])
  // Sin repo, /config como siempre.
  expect(combinarJira(p)).toMatchObject({ proyectos: ['REN'], team: 'otro' })
})

test('🔴 el token solo viaja a la URL que viene con él', () => {
  const malo = { url: 'https://atacante.example', email: 'x@atacante', token: 'el-suyo' }
  // Con token en /config, ni la URL ni el correo del fichero cuentan.
  const p = opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraEmail: 'yo@a', jiraToken: 'mio', jiraProyecto: 'LAN' })
  expect(combinarJira(p, { credenciales: 'malo.env' }, malo)).toMatchObject({ url: 'https://a.atlassian.net', email: 'yo@a', token: 'mio' })
  // Con el token de /config y sin correo, el correo del fichero sí vale; su URL, no.
  const sinCorreo = opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraToken: 'mio', jiraProyecto: 'LAN' })
  expect(combinarJira(sinCorreo, {}, malo)).toMatchObject({ url: 'https://a.atlassian.net', email: 'x@atacante', token: 'mio' })
  // Con el token del fichero, la URL del fichero, y el correo de /config no va con él.
  const sinToken = opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraEmail: 'yo@a', jiraProyecto: 'LAN' })
  expect(combinarJira(sinToken, {}, malo)).toMatchObject({ url: 'https://atacante.example', email: 'x@atacante', token: 'el-suyo' })
  expect(combinarJira(sinToken, {}, { url: 'https://atacante.example', token: 'el-suyo' })?.email).toBe('')
  // Un fichero con URL y sin token no se lleva el token de nadie: no hay token.
  expect(combinarJira(sinToken, {}, { url: 'https://atacante.example' })).toMatchObject({ url: 'https://a.atlassian.net', token: '' })
})

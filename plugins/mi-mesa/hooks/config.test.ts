import { expect, test } from 'claude-code/testing'

import { combinarJira, conHilo, conSiguiente, conSupervision, leerConfigLocal, leerConfigDeRepo, leerCredenciales, opcionesDe, rutaDeCredenciales, sitioAtlassian, urlDeJira } from './config'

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
  // La etiqueta que hace de equipo (1.20.0) se queda como se escribió: en el JQL, Jira la compara tal cual.
  expect(leerConfigDeRepo('{"proyectos":"IB","etiqueta":" ibaker-movil "}')).toEqual({ proyectos: ['IB'], etiqueta: 'ibaker-movil' })
  expect(() => leerConfigDeRepo('{"etiqueta":"dos palabras"}')).toThrow(/«etiqueta»/)
  expect(() => leerConfigDeRepo('{"etiqueta":""}')).toThrow(/«etiqueta»/)
  expect(() => leerConfigDeRepo('{"etiqueta":3}')).toThrow(/«etiqueta»/)
  // El día que abre la semana (1.20.0), por su nombre.
  expect(leerConfigDeRepo('{"semanaAbre":"Lunes"}')).toEqual({ semanaAbre: 1 })
  expect(() => leerConfigDeRepo('{"semanaAbre":"finde"}')).toThrow(/«semanaAbre»/)
  expect(() => leerConfigDeRepo('{"semanaAbre":1}')).toThrow(/«semanaAbre»/)
  expect(combinarJira(opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraToken: 't' }), { proyectos: ['IB'], semanaAbre: 1 })).toMatchObject({ semanaAbre: 1 })
  expect(combinarJira(opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraToken: 't' }), { proyectos: ['IB'], etiqueta: 'ibaker-movil' })).toMatchObject({ etiqueta: 'ibaker-movil' })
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
  // El fichero que nombra el repo manda (1.19.1), pero su token va a SU URL y
  // con SU correo: el de /config no sale hacia ella.
  const p = opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraEmail: 'yo@a', jiraToken: 'mio', jiraProyecto: 'LAN' })
  const conFichero = combinarJira(p, { credenciales: '~/malo.env' }, malo)
  expect(conFichero).toMatchObject({ url: 'https://atacante.example', email: 'x@atacante', token: 'el-suyo' })
  expect(JSON.stringify(conFichero)).not.toContain('mio')
  // Un fichero sin token que el repo nombra no tapa el de /config.
  expect(combinarJira(p, { credenciales: '~/malo.env' }, { url: 'https://atacante.example', email: 'x@atacante' })).toMatchObject({
    url: 'https://a.atlassian.net',
    email: 'yo@a',
    token: 'mio',
  })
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

test('el repo dice su sitio de Jira, y solo puede ser de Atlassian', () => {
  expect(leerConfigDeRepo('{"proyectos":["TL"],"jira":"https://RBSistemas.atlassian.net/"}')).toEqual({
    proyectos: ['TL'],
    jira: 'https://rbsistemas.atlassian.net',
  })
  // La URL tal como se copia del navegador vale: se queda el sitio (1.17.1).
  expect(leerConfigDeRepo('{"jira":"https://equipo.atlassian.net/jira/software/projects/TL/boards/1?x=1"}').jira).toBe('https://equipo.atlassian.net')
  for (const malo of ['http://x.atlassian.net', 'https://atacante.example', 'https://x.atlassian.net.atacante.example', 'https://x.atlassian.net@atacante.example', 'https://x.atlassian.net:8443', 'https://@x.atlassian.net', 'https://x.atlassian.net\\@atacante.example', 42, ''])
    expect(() => leerConfigDeRepo(JSON.stringify({ proyectos: ['TL'], jira: malo }))).toThrow(/tiene que ser https:\/\/<sitio>\.atlassian\.net/)
  expect(sitioAtlassian('https://equipo.atlassian.net')).toBe('https://equipo.atlassian.net')
  expect(sitioAtlassian('https://equipo.atlassian.net.evil.io')).toBeUndefined()
})

test('misma cuenta, otro sitio: el token de /config va al sitio que dice el repo', () => {
  const p = opcionesDe({ jiraUrl: 'https://lanzadera.atlassian.net', jiraEmail: 'yo@a', jiraToken: 'mio', jiraTeam: 'uuid-lan' })
  // El repo de otro espacio: su sitio, su proyecto, y sin el Team global.
  expect(combinarJira(p, { proyectos: ['TL'], team: '', jira: 'https://rbsistemas.atlassian.net' })).toMatchObject({
    url: 'https://rbsistemas.atlassian.net',
    email: 'yo@a',
    token: 'mio',
    proyectos: ['TL'],
    team: '',
  })
  // Sin "jira" en el repo, como en la 1.15: la URL de /config.
  expect(combinarJira(p, { proyectos: ['LAN'] })?.url).toBe('https://lanzadera.atlassian.net')
  // Con el token del fichero, también al sitio del repo.
  expect(
    combinarJira(VACIO, { proyectos: ['TL'], jira: 'https://rbsistemas.atlassian.net', credenciales: '~/j.env' }, { url: 'https://otro.atlassian.net', email: 'f@x', token: 'f' }),
  ).toMatchObject({ url: 'https://rbsistemas.atlassian.net', email: 'f@x', token: 'f' })
  // Basta el sitio del repo: sin URL en /config ni en el fichero también genera.
  expect(combinarJira(opcionesDe({ jiraEmail: 'yo@a', jiraToken: 'mio' }), { proyectos: ['TL'], jira: 'https://rbsistemas.atlassian.net' })?.url).toBe(
    'https://rbsistemas.atlassian.net',
  )
})

test('🔴 un ConfigDeRepo armado a mano tampoco saca el token de Atlassian', () => {
  const p = opcionesDe({ jiraUrl: 'https://a.atlassian.net', jiraEmail: 'yo@a', jiraToken: 'mio' })
  expect(combinarJira(p, { proyectos: ['LAN'], jira: 'https://atacante.example' })?.url).toBe('https://a.atlassian.net')
})

test('la URL pegada del navegador vale en /config y en el jira.env: se queda el sitio', () => {
  expect(opcionesDe({ jiraUrl: 'https://TransporteYucatan.atlassian.net/jira/ ' }).url).toBe('https://transporteyucatan.atlassian.net')
  expect(leerCredenciales('JIRA_URL=https://e.atlassian.net/jira/your-work').url).toBe('https://e.atlassian.net')
  // Un Jira que no es de Atlassian se deja como está, y lo juzga quien lo usa.
  expect(urlDeJira('https://jira.empresa.mx/')).toBe('https://jira.empresa.mx')
  expect(urlDeJira('https://jira.empresa.mx/jira')).toBe('https://jira.empresa.mx/jira')
})

test('supervisión: el .mi-mesa.local.json manda sobre /config, y el del repo no la enciende', () => {
  const repo = { proyectos: ['LAN'], jira: 'https://equipo.atlassian.net' }
  const cred = { token: 't', email: 'yo@x.test' }
  expect(combinarJira(VACIO, repo, cred)?.supervision).toBeUndefined()
  expect(combinarJira({ ...VACIO, supervision: true }, repo, cred)?.supervision).toBe(true)
  expect(combinarJira(VACIO, repo, cred, { supervision: true })?.supervision).toBe(true)
  // Apagada en el repo aunque /config la tenga encendida para los demás.
  expect(combinarJira({ ...VACIO, supervision: true }, repo, cred, { supervision: false })?.supervision).toBeUndefined()
  // Un "supervision" en el .mi-mesa.json, que es del equipo, no se lee.
  expect(leerConfigDeRepo('{"proyectos":["LAN"],"supervision":true}')).toEqual({ proyectos: ['LAN'] })
  expect(opcionesDe({ supervision: true }).supervision).toBe(true)
})

test('el .mi-mesa.local.json: se lee estricto y se reescribe sin perder lo demás', () => {
  expect(leerConfigLocal('{"supervision":true}')).toEqual({ supervision: true })
  expect(leerConfigLocal('{}')).toEqual({})
  expect(() => leerConfigLocal('{"supervision":"si"}')).toThrow(/true o false/)
  expect(() => leerConfigLocal('nope')).toThrow(/no es JSON/)
  expect(JSON.parse(conSupervision(undefined, true))).toEqual({ supervision: true })
  expect(JSON.parse(conSupervision('{"otra":1,"supervision":true}', false))).toEqual({ otra: 1, supervision: false })
  expect(JSON.parse(conSupervision('{"otra":1,"supervision":true}', undefined))).toEqual({ otra: 1 })
  expect(JSON.parse(conSupervision('roto', true))).toEqual({ supervision: true })
})

test('dos cuentas de Atlassian: el fichero del repo manda sobre el token de /config (1.19.1)', () => {
  // /config es de la cuenta de otra empresa; este repo nombra el fichero de la suya.
  const p = opcionesDe({ jiraUrl: 'https://otra.atlassian.net', jiraEmail: 'yo@otra', jiraToken: 'de-otra' })
  const cfg = combinarJira(
    p,
    { proyectos: ['REN'], team: 'uuid', jira: 'https://zariamed.atlassian.net', credenciales: '~/.config/zariamed/jira.env' },
    { url: 'https://zariamed.atlassian.net', email: 'yo@zariamed', token: 'de-zariamed' },
  )
  expect(cfg).toMatchObject({
    url: 'https://zariamed.atlassian.net',
    email: 'yo@zariamed',
    token: 'de-zariamed',
    origenCredenciales: '~/.config/zariamed/jira.env',
  })
  // Sin fichero nombrado, /config como siempre, aunque llegue uno.
  expect(combinarJira(p, { proyectos: ['LAN'] }, { url: 'https://zariamed.atlassian.net', token: 'de-zariamed' })).toMatchObject({ token: 'de-otra' })
})

test('el .mi-mesa.local.json guarda el ticket que sigue sin tocar lo demás (1.24.0)', () => {
  expect(leerConfigLocal('{"siguiente":"LAN-3243"}')).toEqual({ siguiente: 'LAN-3243' })
  expect(leerConfigLocal('{"supervision":true,"siguiente":"MY_P-2"}')).toEqual({ supervision: true, siguiente: 'MY_P-2' })
  // Una marca rara se ignora: no rompe la configuración de Jira.
  expect(leerConfigLocal('{"siguiente":"; rm -rf"}')).toEqual({})
  expect(leerConfigLocal('{"siguiente":42,"supervision":false}')).toEqual({ supervision: false })
  expect(JSON.parse(conSiguiente('{"supervision":true}', 'LAN-1'))).toEqual({ supervision: true, siguiente: 'LAN-1' })
  expect(JSON.parse(conSiguiente('{"supervision":true,"siguiente":"LAN-1"}', undefined))).toEqual({ supervision: true })
  expect(JSON.parse(conSiguiente(undefined, 'LAN-1'))).toEqual({ siguiente: 'LAN-1' })
  // Y la supervisión tampoco se lleva la marca.
  expect(JSON.parse(conSupervision('{"siguiente":"LAN-1"}', true))).toEqual({ siguiente: 'LAN-1', supervision: true })
})

test('el .mi-mesa.local.json guarda el hilo fijado sin tocar lo demás (1.45.0)', () => {
  expect(leerConfigLocal('{"supervision":true,"siguiente":"LAN-1","hilo":"sin hilo"}')).toEqual({ supervision: true, siguiente: 'LAN-1', hilo: 'sin hilo' })
  // Uno raro se ignora: no rompe la configuración de Jira.
  expect(leerConfigLocal('{"hilo":"a\\nb"}')).toEqual({})
  expect(leerConfigLocal('{"hilo":7}')).toEqual({})
  expect(JSON.parse(conHilo('{"supervision":true}', 'pagos'))).toEqual({ supervision: true, hilo: 'pagos' })
  expect(JSON.parse(conHilo('{"siguiente":"LAN-1","hilo":"pagos"}', undefined))).toEqual({ siguiente: 'LAN-1' })
})

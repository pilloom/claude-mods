# Changelog

## [1.46.0] — 2026-12-29

- **La `↻` regenera al pulsarla, sin diálogo.** Preguntaba «¿Regenerar la mesa
  con…?» justo después de pedírselo. Vale para el generador del mod y para el
  guion del repo, y también al cambiar el modo con `/mi-mesa supervision`.
- Siguen preguntando lo que toca Jira o le habla a Claude, y `migrar`.

## [1.45.0] — 2026-12-22

- **Fijar un hilo**: cada uno lleva junto al nombre un `[Fijar]` en gris. Púlsalo, o
  `/mi-mesa hilo <nombre>`: pasa a 📌 rojo y el hilo sube al principio, con los demás
  plegados a una línea. Pulsar el rojo, o `/mi-mesa hilo` a secas, lo suelta.
- **Trae los tickets que están en otro hilo**: el que tiene dos etiquetas sale solo
  en su hilo más grande, y desde el otro no se veía. Suben con su historia y sus
  subtareas, y la fila dice `de sesiones` si el panel tiene 60 columnas o más.
- Pulsar un hilo plegado lo abre sin cambiar el fijado, y su `[Fijar]` fija ese. Plegado
  dice en rojo cuántos PR fallan.
- *¿Qué toca ahora?* propone primero los del hilo fijado. El buscador sigue mirando
  en toda la mesa.
- Se recuerda por repo y solo para ti, en `.mi-mesa.local.json`. Si el hilo se queda
  sin tickets, se suelta solo y avisa.

## [1.44.0] — 2026-12-19

- **La mesa dice qué etiquetas NO hacen hilo**, al pie, en «Lo que NO está
  aquí». Hasta ahora las apagaba sin decirlo: quien veía su etiqueta sin sección
  no tenía forma de saber si era una regla o un fallo.
- **La lista se imprime, no se escribe a mano.** Las apagadas son del
  `.mi-mesa.json` de cada repositorio, así que una frase fija diría lo que ese
  repositorio no aplica. Las de bloqueo (`bloqueado…`, `blocked…`) son del motor
  y se dicen siempre.
- 🔴 **Y el repositorio que no ha apagado ninguna lo lee en voz alta**: ahí una
  etiqueta de área como `backend` **sí** hace hilo. Es el caso que más engaña, y
  el que lo motivó: en el repo de backend de Lanzadera el ajuste llevaba meses
  vacío sin que nadie lo notara.
- **La frase dice de dónde salen**, que no es un solo sitio: el `.mi-mesa.json`
  del repositorio, el `etiquetasNoHilo` de `/config` y la etiqueta que hace de
  censo se unen antes de llegar a la mesa. Mandar al lector a un solo fichero le
  manda a buscar donde puede no estar, y el que lee esa frase es justo el que
  quiere volver a encender su etiqueta.
- **Y lleva el contraejemplo**: «lo que no esté ahí se trata como hilo, también
  un marcador como `deuda-tecnica`». Sin él, «la lista inversa no existe» se lee
  como una pega teórica en vez de como lo que es.

## [1.43.0] — 2026-12-19

- **El `🚧` sale también por los enlaces de Jira**: lo lleva el ticket con algún
  «is blocked by» hacia otro sin terminar, aunque ese otro no esté en tu mesa. Al
  cerrarse el último, se va al regenerar. La etiqueta `bloqueado…` sigue igual.
- **La fila dice qué lo bloquea**: `⛔LAN-2763+1`, el primero y cuántos más, si
  cabe. El `👁️` los nombra todos.
- Uno en curso y bloqueado lleva `🚧`, no `▶`. El bloqueado por un enlace que está
  sin empezar va apagado, como el resto de la cola.
- *¿Qué toca ahora?* deja de proponer los bloqueados por enlaces. Sale al
  regenerar la mesa con la `↻`, y solo con el generador del mod.

## [1.42.0] — 2026-12-14

- **Un guepardo 🐆 en la carrera**: es de quien va primero. La liebre 🐇 pasa al
  segundo y, del tercero para atrás, tortugas 🐢. Los que empatan llevan el mismo
  animal, y quien no cerró nada es tortuga aunque vaya segundo.

## [1.41.2] — 2026-12-14

- **El mod declara la versión mínima de Claude Code**, la 2.1.332, en el
  `engines` de su `plugin.json`. Con una más vieja, Claude Code no lo instala ni
  lo actualiza y dice cuál hace falta: te quedas con la versión del mod que
  tenías, en vez de sin panel y sin ningún mensaje.

## [1.41.1] — 2026-12-14

- **El mod vuelve a cargar en la versión `stable` de Claude Code** (2.1.332).
  Desde la 1.26.0 usaba un evento, `session.state`, que esa versión no tiene, y
  con eso no cargaba nada: ni panel, ni órdenes, ni sonido. Volver a la 1.40.0 no
  lo arreglaba.
- Los botones del pie se apagan al enviar un mensaje y se encienden al acabar el
  turno. Un agente que sigue en segundo plano tarda hasta 15 s en apagarlos;
  pulsarlos entretanto no envía nada.
- El CI prueba los mods también con la 2.1.332.

## [1.41.0] — 2026-12-12

- **Limpiar los tickets viejos**: pulsar los días en gris de uno tuyo —`104d`—
  pregunta qué hacer con él. **Primero se analiza**: Claude mira de qué va y si
  sigue vigente, caducó, ya no tiene caso o ya se hizo en otro ticket. Solo
  después se ofrece cerrarlo. `/mi-mesa viejos` lo hace de cinco en cinco, del
  más viejo al más nuevo.
- **Cerrarlo escribe en Jira**, y es lo único que el mod escribe ahí: antes mira
  cómo está el ticket, enseña su título y te hace elegir el estado. Si tu flujo
  pide rellenar algo para cerrarlo, te manda a hacerlo en Jira.
- *Sigue valiendo* le quita los días noventa días. Se guarda en tu equipo.

## [1.40.0] — 2026-12-12

- **La mesa se pone al día sola**: si es de otro día, se regenera al abrir la
  sesión o con el primer mensaje del día, sin preguntar. Solo la que ya escribió
  el generador del mod; la primera de un repo y la de un guion siguen con la `↻`.
  Un intento al día por sesión. Se apaga con **«Mesa al día sola»** en `/config`.

## [1.39.0] — 2026-12-12

- **«🎯 ¿Qué toca ahora?»**, un botón encima de la cuenta que propone uno de tus
  tickets, lo marca con el 👉 y dice por qué. Primero los que tienen el PR en rojo
  o con cambios pedidos, luego lo que está a medias, del más parado al menos, y al
  final la cola, por prioridad y antigüedad. Otra pulsación propone otro. Son
  reglas fijas: no pregunta a Claude ni gasta tokens.

## [1.38.0] — 2026-12-12

- **Los que llevan mucho sin empezar también lo dicen**: `104d`, apagado, en los
  que se crearon hace noventa días o más y siguen sin empezar. El ámbar se queda
  para los que están a medias. Uno con alguna subtarea ya en marcha no lo lleva.
  Solo con el generador del mod, y sale al regenerar la mesa con la `↻`.

## [1.37.0] — 2026-12-12

- **Los tickets estancados lo dicen en su fila**: `12d`, en ámbar, en los que
  están en curso y llevan una semana o más sin moverse en Jira. Vale también en
  supervisión. Solo con el generador del mod, y hay que regenerar la mesa con la
  `↻` para que salga. En los que tienen subtareas no sale: va en ellas.

## [1.36.0] — 2026-12-12

- **La carrera lleva el mismo fondo azul suave que la cabecera**, y el
  pulso entero queda en azul. Los tickets, en medio, con el fondo del panel.
  Como en la cabecera, con el tema en `auto` no se pinta.
- **Sin las rayas de encima y de debajo de la carrera**, que ya la separa el
  fondo: dos filas más para los tickets. Sin fondo, siguen.
- **La pista de la carrera, a trazos** (`╴╴╴`), como la línea de una carretera.

## [1.35.0] — 2026-12-12

- **El PR de cada ticket, en su fila**: `PR✓`, `PR✗`, `PR!` con cambios pedidos,
  `PR●` con checks en curso, `PR·` en borrador y `PR` a secas sin checks. Pulsarlo
  lo abre. Salen los PR abiertos que llevan la clave en la rama o en el título, de
  quien sean. Necesita `gh`, como la línea del PR de la rama.

## [1.34.0] — 2026-12-12

- **El ticket en el que estás, resaltado en la mesa**: si la rama lleva su clave
  (`LAN-2754-login`, `feat/lan-2754`), su fila sale en negritas sobre fondo
  verde. Cambia sola con la rama, en 15 s como mucho, y no necesita `gh` ni PR.

## [1.33.0] — 2026-12-12

- **`Explicar de qué va`, en el diálogo del `▶️`** de cada ticket: le pide a
  Claude que te cuente qué pide el ticket, por qué y qué tocaría, sin arrancarlo
  ni cambiar nada. Si el ticket llevaba la 👉, la conserva.

## [1.32.0] — 2026-12-12

- **El PR de la rama actual, en una línea bajo el título**: número, estado y
  cuántos checks pasan, fallan o siguen en curso. Pulsarla lo abre en el
  navegador. Se lee con `gh` en segundo plano, así que el panel no lo espera. Sin
  PR, sin `gh` o sin sesión en GitHub, la línea no sale.
- **Fondo azul suave en la cabecera**, de la línea del PR a la de la semana, para
  separarla de los tickets. Es claro u oscuro según tu tema; con el tema en
  `auto` no se pinta.

## [1.31.0] — 2026-12-11

- **Pulsar uno de los últimos mensajes lo copia entero al portapapeles**, con sus
  saltos de línea, aunque en la lista salga recortado. Los textos pegados que el
  prompt resume como `[Pasted text #1 +20 lines]` van completos en su sitio; si
  alguno ya no se puede leer, el aviso lo dice.

## [1.30.0] — 2026-12-11

- **Una nota quitada con la `×` se puede deshacer.** Durante diez segundos sale en
  su sitio `Nota quitada · Deshacer`, también si era la única. Si el fichero no
  cambió, vuelve a quedar como estaba; si cambió, la nota se añade al final.
- **`▶️` en cada nota**, para enviársela a Claude. Pregunta antes con la nota
  entera, como el de los tickets, y lo que escribas se le pega al final. La nota
  se queda en el post-it.

## [1.29.0] — 2026-12-11

- **El nombre de la sesión, en la barra del título**, entre paréntesis detrás del
  repositorio: el que le pusiste con `/rename` o, si no, el que le puso Claude.
  Si no cabe se recorta, y el del repositorio no cede. Un cambio de nombre tarda
  hasta 15 s en verse.

## [1.28.0] — 2026-12-11

- **Las notas se pliegan**, como los últimos mensajes. El rótulo `▾ NOTAS (4)`
  es un botón: al pulsarlo se queda solo él, y sus filas se reparten entre la
  mesa y los mensajes. Plegado sigue diciendo cuántas notas hay y, si el fichero
  está en git, el aviso. Se recuerda entre sesiones, para todos tus repos, y
  aparte de lo que hagas con los mensajes.

## [1.27.0] — 2026-12-11

- **Botón `Exit` al pie del panel**, a la derecha de `Clear`: corre `/exit` y
  cierra la sesión, sin confirmación. Como los otros, solo con Claude parado.

## [1.26.0] — 2026-12-11

- **Botones `Sí`, `No` y `Clear` al pie del panel**, en su propia franja gris. Los dos primeros envían
  `sí` o `no` como si lo escribieras; el tercero corre `/clear`, sin
  confirmación y en el otro extremo. Solo se dejan pulsar con Claude parado: a
  mitad de un turno, la respuesta se quedaría en cola y contestaría a una
  pregunta que aún no habías leído. No contestan a los diálogos de permisos.

## [1.25.0] — 2026-12-11

- **Los últimos mensajes se pliegan.** El rótulo `▾ Últimos mensajes` es un
  botón, con el mismo fondo que la barra de MI MESA: al pulsarlo se queda solo
  él, y la mesa gana esas filas. Se recuerda entre sesiones, para todos tus
  repos.
- **Buscar un ticket por su número.** Una casilla `🔍 Buscar`, en su propia línea
  debajo del título, filtra la mesa mientras escribes: `2669`, `LAN-2669` o
  `lan2669`. Esc devuelve el teclado al prompt sin quitar el filtro; la `×` lo
  quita. Si el ticket no está en tu mesa lo dice y, con la URL de Jira puesta,
  ofrece abrirlo allí.

## [1.24.0] — 2026-12-05

- **El 👉 del ticket que sigue sobrevive a limpiar el contexto.** Se guarda
  como `"siguiente"` en `.mi-mesa.local.json`, que es por persona y está fuera
  de git, así que también sobrevive a recargar el mod y a reiniciar. El ▶️ de
  ese ticket lo borra. Si al volver el ticket ya no está en la mesa, no se
  pinta y se borra del fichero.

## [1.23.0] — 2026-12-05

- **Cada ticket va en el color de su dueño.** Los tuyos, sin color; los
  `→ sin asignar`, en gris y cursiva; los de otra persona, en el color de esa
  persona. La intensidad dice el estado: plena si está en curso, apagada o
  lavada si no ha empezado. Cada persona tiene dos tonos del mismo color porque
  `dimColor` cambia el color por el gris del tema. El color sale del nombre,
  así que es siempre el mismo. No hace falta regenerar la mesa.
- **En la carrera con nombres, las iniciales van en el color de su persona**,
  el mismo que sus tickets en la mesa.

## [1.22.1] — 2026-12-05

- **El 👉 ya no descuadra el árbol.** En una subtarea se ponía delante de la
  línea y empujaba su `├` tres columnas a la derecha del de sus hermanas.
  Ahora ocupa los dos espacios de su sangría, así que la rama sigue en su
  columna. En un ticket de primer nivel, que no tiene sangría, sigue yendo
  delante.

## [1.22.0] — 2026-12-05

- **Claude marca el ticket que propone seguir.** Herramienta nueva,
  `siguiente`: con la clave de un ticket de tu mesa, su fila sale con un 👉
  delante y la ventana se desplaza hasta ella. Solo marca —no arranca ni toca
  Jira—, una sola a la vez, y se quita al pulsar el ▶️ de ese ticket. Una clave
  que no está en la mesa no se marca, y la herramienta lo dice. Dura lo que la
  sesión.

## [1.21.0] — 2026-12-05

- **El `👁️` de cada ticket enseña su título entero.** Va junto al ▶️, en el
  borde derecho. Al pulsarlo, el título sale debajo de la fila, envuelto al
  ancho del panel y en cian; otra pulsación lo cierra, y abrir otro cierra el
  anterior. Va también en los padres ajenos, que no se arrancan pero se leen.
  Es el emoji con su selector `FE0F`, que ocupa dos columnas en cualquier
  terminal.
- **El botón de arrancar es el emoji ▶️**, también con `FE0F`, en lugar del
  `▷`: al lado del ojo, el glifo de texto se perdía. La línea del ticket cede
  siete columnas en lugar de tres.
- **El generador escribe el resumen entero** en la mesa, hasta los 255 de
  Jira: antes lo cortaba a 58 y lo demás no llegaba al panel. Hace falta
  regenerar la mesa (`↻`) para verlo. Las mesas que escribe el guion propio
  de un repo traen lo que ese guion escriba.

## [1.20.1] — 2026-12-03

- **Las subtareas salen aunque el buscador no vea su Team.** En algunos sitios
  de Jira Cloud (zariamed, REN) `cf[…] = "uuid"` no devuelve ninguna
  subtarea, aunque hereden el Team del padre: la mesa pintaba las historias
  con su `[0/5]` pero sin las filas debajo, y el pulso no contaba ninguna
  subtarea. Con Team, el generador pide además
  `issuetype in subTaskIssueTypes() AND parent in (…)` sobre los padres del
  censo, sin el Team, y lo une sin duplicar: la mesa (lo tuyo por responsable
  o creador; todo, en supervisión), los abiertos, `abren` y `cierran`. Donde
  el Team ya las trae (LAN) sale lo mismo, con una o tres consultas más.
- **Lo mismo con la etiqueta que hace de equipo** (IB): Jira no hereda las
  etiquetas, así que la subtarea sin la etiqueta del repo se quedaba fuera de
  la mesa y del pulso aunque su padre la llevara. Ahora entra por su padre.

## [1.20.0] — 2026-12-01

- **La etiqueta hace de equipo**: `"etiqueta"` en el `.mi-mesa.json` filtra el
  censo entero —mesa, abiertos y pulso— por esa etiqueta, como `"team"` lo
  filtra por Team. Es para el espacio con un solo Team y un repo por etiqueta
  (IB: `ibaker-movil` y `ibaker-graphql`), donde el Team dejaba las dos mesas
  iguales. No forma hilo ni sale con `+`, y una etiqueta sin abiertos es un
  error y no una mesa vacía.
- **El día que abre la semana se configura**: `"semanaAbre": "lunes"` en el
  `.mi-mesa.json` (en español o en inglés, con o sin tilde). Mueve el tramo,
  la fecha desde la que cuentan `abren` y `cierran`, y el texto del pulso.
  Sin él, el martes de siempre. Un día que no se entiende es un error, no el
  martes en silencio.

## [1.19.1] — 2026-12-01

- **Con dos cuentas de Atlassian, el fichero del repo manda.** Si el
  `.mi-mesa.json` nombra `"credenciales"` y ese fichero trae token, se usan
  su token, su correo y su URL aunque `/config` tenga otro. Hasta ahora
  mandaba `/config`: quien tenía en `/config` la cuenta de una empresa y en
  el repo la de otra recibía un 401 sin forma de evitarlo. El token de
  `/config` sigue sin viajar a la URL del fichero.
- **`migrar` comprueba que el proyecto está en el sitio que propone.** Sin
  sitio en la cabecera de la mesa tomaba el de `/config`, que podía ser el
  Jira de otro repo: escribía el `.mi-mesa.json` y la mesa salía con
  **0 tickets**. Ahora prueba cada fichero de credenciales —con su sitio— y
  después `/config`, y se queda con el primero en que Jira deja leer todos los
  proyectos. Si no hay ninguno, no escribe nada y dice qué contestó Jira en
  cada intento.

**Si migraste con la 1.17.2 o posterior y la mesa salió vacía**: borra el
`.mi-mesa.json`, crea `~/.config/<empresa>/jira.env` con `JIRA_URL`,
`JIRA_EMAIL` y `JIRA_TOKEN` de la cuenta de ese repo y vuelve a pedir «migra la
mesa».

## [1.19.0] — 2026-12-01

- **El pulso cuenta el trabajo hoja**: entran las subtareas y lo que no tiene
  subtareas —tarea, error o historia sueltos—, y **no entra el padre que tiene
  subtareas** (ni las épicas). Era al revés: con las subtareas fuera, casi todo
  lo cerrado quedaba sin contar y un martes con subtareas cerradas salía en
  `- 0` y sin carrera. Vale para `abren`, `cierran`, la carrera y la meta.
  En la mesa, la línea `subtareas:` pasa a ser `padres:` (los cerrados que no
  cuentan). Solo el generador del mod: los guiones copiados no cambian.

## [1.18.0] — 2026-12-01
- **Modo supervisión**: la mesa pasa a ser **todo lo abierto del Team** (o del
  proyecto si no hay Team), de quien sea y sin asignar, agrupado por hilos y
  con las subtareas bajo su padre, en vez de solo lo asignado a ti o creado por
  ti. El pulso y la carrera no cambian.
- **Se elige por repo y por persona**: «Modo supervisión» en `/config` es el
  valor por defecto, y `/mi-mesa supervision on|off|auto` lo cambia en un
  repo guardándolo en `.mi-mesa.local.json`, que el mod apunta en
  `.git/info/exclude`. No va en el `.mi-mesa.json`, que es del equipo.
  También se pide a Claude («pon la mesa en modo supervisión»): la herramienta
  `mesa` acepta `supervision_on`, `supervision_off` y `supervision_auto`.
- El panel pone **`SUPERVISIÓN`** delante de la cuenta cuando la mesa lo es.
- Nada que hacer al actualizar ni al migrar: apagado de fábrica, y `migrar`
  no lo toca. Solo funciona con el generador del mod, no con los guiones.

## [1.17.2] — 2026-11-30

- **`migrar` encuentra las credenciales donde las leía tu guion.** Solo
  buscaba `~/.config/*/jira.env`, y un guion que sacaba el token del `.env` de
  jira-lite (u otro fichero de tu carpeta) se quedaba sin migrar por «Falta el
  token». Ahora lee el código del guion **como texto** —sin ejecutarlo—, toma
  las rutas a `.env` de tu carpeta personal que nombra y propone la primera
  con token en `"credenciales"`.
- **Si ya migraste y falta el token**, el aviso dice qué fichero leía el guion:
  `Falta el token de Jira…; o añade "credenciales": "~/…/jira-lite-mcp/.env" a
  .mi-mesa.json`. No se usa solo: el fichero lo tiene que apuntar el repo.

## [1.17.1] — 2026-11-30

- **`migrar` ya no deja sin mesa a quien no tiene token.** Escribía el
  `.mi-mesa.json` aunque el generador no pudiera escribir la mesa; con el
  fichero puesto, la ↻ y la herramienta `mesa` dejaban el guion —que sí
  funcionaba— por un generador sin token. Ahora comprueba URL, correo y token
  **antes** de preguntar y, si falta algo, no toca nada y dice qué falta y
  dónde ponerlo.
- **La URL de Jira copiada del navegador vale**: `https://x.atlassian.net/jira/`
  (o cualquier ruta detrás) se reduce a su sitio, en `/config`, en el
  `jira.env` y en el `"jira"` del repo. Fuera de Atlassian se sigue exigiendo
  un host limpio.
- El diálogo de `migrar` avisa cuando propone más de tres proyectos sacados de
  la mesa: el guion viejo listaba todos, y lo normal es dejar los del repo.

**Si migraste con la 1.17.0 y la mesa ya no se regenera** («Falta el token»):
pon el token en `/plugin → mi-mesa → Configure` y el correo en `/config`, o
añade al `.mi-mesa.json` `"credenciales": "~/ruta/al/jira.env"` con el fichero
del que leía tu guion. Y revisa sus `proyectos` y `team`.

## [1.17.0] — 2026-11-30

### Al actualizar: si tu repo genera la mesa con su guion

Si tu mesa la escribe `scripts/qa/listar-mi-mesa.js` o `tool/listar_mi_mesa.dart`
—el repo no tiene `.mi-mesa.json`—, actualizar el mod no cambia tu mesa: ese
guion es una copia que no se actualiza. **Pídele a Claude «migra la mesa».**

- **El panel lo dice**: en un repo así, una línea apagada —`La escribe
  <guion>, sin árbol: pídele a Claude «migra la mesa»`— en lugar de la pista
  del pulso.
- **Herramienta `migrar`** (`mcp__mi-mesa__migrar`): propone el
  `.mi-mesa.json` —proyectos por las claves de la mesa, sitio por su cabecera
  o `/config`, Team pidiéndole a Jira el de tus tickets abiertos y el
  `~/.config/*/jira.env` de ese sitio si lo hay—, lo enseña en un diálogo y,
  si dices que sí, lo escribe y regenera. A Claude le devuelve lo que queda en
  el repo (versionarlo, cambiar el flujo que manda correr el guion, que el
  guion no pise la mesa), que hace en una rama con tu visto bueno.
- **La herramienta `mesa`** ya no solo da el comando del guion: le dice a
  Claude que proponga migrar y, mientras no se decida, que corra el guion.
- No migra nada solo al abrir sesión: el fichero es del repo, y el Team
  deducido puede no ser el bueno.

## [1.16.0] — 2026-11-30

### Un repo en otro sitio de Jira, con la misma cuenta

- El `.mi-mesa.json` acepta `"jira": "https://<sitio>.atlassian.net"`: el
  sitio de Jira del repo, que manda sobre la URL de `/config` y la del fichero
  de credenciales. El token es de la cuenta de Atlassian y vale en todos sus
  sitios; lo que cambia de un repo a otro es el sitio. Hasta ahora, con un
  token en `/config`, un repo de otro espacio buscaba su proyecto en el sitio
  de `/config`, y no había forma de evitarlo.
- 🔴 Solo sitios de Atlassian: `https`, `*.atlassian.net`, sin ruta ni
  puerto. Cualquier otro valor se dice en rojo y no se genera: el repo no
  puede mandar el token a un servidor suyo.
- Sin `jira`, todo igual que en la 1.15.0.
- El README decía que `credenciales` admitía rutas absolutas o relativas al
  repo; solo admite `~/…`, desde la 1.15.0.

## [1.15.0] — 2026-11-30

### Las subtareas, debajo de su historia

- Las subtareas salían al mismo nivel que las historias, las tareas y los
  errores, con el mismo `✅` que una tarea, y no se sabía de qué historia eran.
  Ahora cada subtarea va **debajo de su padre**, sangrada con `├` / `└`, y el
  padre lleva `hechas/total` de sus subtareas.
- **La subtarea va al hilo de su padre.** Jira no le hereda las etiquetas, y la
  subtarea sin etiquetar acababa en «sin hilo», lejos de su historia.
- **El padre que no es tuyo** sale apagado, sin marca y sin `▷`, como
  contexto. El generador lo pide a Jira por clave; si no puede, lo arma con lo
  que trae la subtarea.
- En el fichero: `[2/4]` y `↑PADRE` en la cola de la línea y la marca `↑` en
  el padre de contexto. Un panel anterior lee la mesa sin perder tickets.
- El README recomienda el generador del mod para todo el equipo, y su ejemplo
  del panel está al día.

### Configurar el repo una vez

- Un `.mi-mesa.json` versionado en la raíz del repo dice sus `proyectos`, su
  `team` y sus `etiquetasNoHilo`, y manda sobre `/config`, que es uno para
  todos los repos.
- Con `"credenciales": "~/.config/lanzadera/jira.env"`, el correo y el token
  salen del fichero que cada persona ya tiene, si en `/config` no hay token.
  Se lee como texto (`JIRA_URL`, `JIRA_EMAIL`, `JIRA_TOKEN`), sin ejecutarlo.
- El token solo viaja a la URL que viene con él: el repo elige qué fichero se
  lee, no adónde va el token.
- Si falta el token, el aviso dice dónde se buscó; un `.mi-mesa.json` roto se
  dice en rojo, y uno fuera de la raíz también, en vez de generar callado con
  el proyecto y el Team de `/config`.
- Con el token en `/config` y sin correo, el correo sale del fichero de
  credenciales.

### Revisión de seguridad y de uso

- **Enlaces simbólicos**: `NOTAS.md`, `docs/MI-MESA.md` y `.mi-mesa.json` no se
  leen ni se escriben si son un enlace o caen fuera del repo. Un `NOTAS.md`
  commiteado como enlace al `jira.env` pintaba el token en el post-it.
- **Credenciales solo bajo `~/`**, fichero normal, pequeño y fuera del repo; sin
  el `cat` de reserva, que se saltaba los controles de lectura del motor.
- **URL de Jira con host limpio** en `/config`, en el fichero de credenciales
  y en la cabecera `> Jira:`: `https://acme.atlassian.net@otro` no abre ni
  genera nada.
- **El título del `▷` va entre comillas**, en una línea y con tope: lo escribe
  quien crea el ticket y llega a Claude como tuyo.
- **Una mesa versionada no se reescribe**, y un Jira que no contesta corta a los
  60 s.
- **Columnas tras dos espacios**: un `→` o un `+` dentro del título ya no se
  comen el resto de la línea. Las mesas de guiones viejos se leen igual.
- **Claves con `_`** (`MY_PROJ-12`): el generador las escribía y el panel no
  las leía.
- **La ↻ no pregunta para fallar**: lo que falta sale en rojo antes de pulsar,
  con dónde ponerlo, y se va solo al arreglarlo. Con `.mi-mesa.json` nunca se
  vuelve callado al guion viejo. Dos pulsaciones seguidas abren un solo
  diálogo.
- **El diálogo dice de dónde sale el proyecto** cuando sale de `/config`.
- **El panel se abre solo donde hay algo de mi-mesa**, no en cualquier repo.
- `/nota --quitar` sin texto ya no añade una nota «--quitar»; el post-it y los
  títulos de hilo se miden en columnas del terminal.
- **La herramienta `mesa`** para que Claude regenere la mesa con el generador,
  sin diálogo, en vez de correr el guion copiado del repo, que la pisaba con
  el formato viejo cada vez que el flujo pedía regenerar. En un repo con guion
  no lo corre: le da el comando a Claude.
- README: instalación con el id `mi-mesa@rbsistemas`, dónde se pone el token,
  el orden real de la `↻`, «Lo que el mod no toca», y fuera dos frases que
  describían comportamiento viejo.

## [1.14.0] — 2026-11-27

### La instancia de Jira, por repositorio

- «Jira: URL» de `/config` es una sola para todos los repos, y no todos van
  contra la misma instancia: la clave de un repo podía abrir el Jira de otro.
  Ahora la mesa puede declarar su instancia en la cabecera, con una línea
  `> Jira: https://<instancia>.atlassian.net`, y el panel la usa antes que la
  de `/config`.
- La escribe el guion de cada repositorio, que es quien sabe a qué instancia
  pregunta; el generador del mod la escribe ya. Una mesa sin la línea se
  comporta como antes.

## [1.13.1] — 2026-11-27

### Abrir el ticket también en Windows, WSL y Linux

- En la 1.13.0 la clave solo abría el ticket en macOS: se llamaba a `open`, y
  en Windows y en WSL salía «No se pudo abrir el navegador». Ahora el panel
  pregunta al motor en qué sistema corre (`$.session.machine()`) y usa la orden
  de ese sistema: `open` en macOS, `rundll32 url.dll,FileProtocolHandler` en
  Windows, `wslview` o el `rundll32.exe` de Windows en WSL, y `xdg-open` en
  Linux.
- En Windows no se usa `cmd /c start "" url`: depende de que el `""` del
  título llegue intacto y de que la URL no traiga `&`, `^` ni `|`.
  `rundll32` abre con el navegador predeterminado sin pasar por `cmd`.
- Si ninguna orden funciona, la dirección se copia al portapapeles y el aviso
  lo dice, para pegarla en el navegador.

## [1.13.0] — 2026-11-27

### Abrir y arrancar un ticket desde el panel

- **La clave abre el ticket en Jira.** Con «Jira: URL» puesta en `/config`,
  cada clave del panel es un botón: al pulsarla se abre
  `<URL>/browse/<clave>` en el navegador con `open`. Se usa un botón y no un
  hipervínculo del terminal porque en Terminal.app un hipervínculo no siempre
  se puede pulsar, y los botones del panel funcionan en cualquier terminal. Sin
  URL, la clave queda como texto, como hasta ahora.
- **Un `▷` arranca el ticket.** Está en el borde derecho de cada línea y se
  enciende al pasar por la fila. Al pulsarlo sale el diálogo de la `↻`:
  «Arrancar» envía la frase tal cual, lo que escribas en el diálogo se añade
  al final, y «Dejarlo» o escape no envían nada. La frase llega como si la
  hubieras tecleado tú.
- Nuevo **«Frase para arrancar un ticket»** en `/config`, con `{clave}` y
  `{titulo}`. Vacío es `arranca {clave}`, que vale para cualquier equipo,
  tenga o no un fichero de flujo de trabajo.

## [1.12.1] — 2026-11-26

### El panel dice por qué no hay pulso

- Cuando el generador del mod escribía la mesa pero el pulso fallaba, el
  motivo solo quedaba al pie de `docs/MI-MESA.md` y en el panel no se veía
  nada. Ahora sale bajo la cuenta, en color de aviso: `Sin pulso: …`.
- Con el Jira puesto y una mesa de antes —escrita por un guion, o sin
  regenerar todavía—, el panel dice `Sin pulso: pulsa la ↻ para generarlo con
  tu Jira`, en vez de no decir nada.

## [1.12.0] — 2026-11-26

### Varios proyectos de Jira, y proyectos en pausa

- Para los equipos con un repo de microservicios y un espacio de Jira por
  servicio, **«Jira: proyectos»** admite varias claves separadas por comas
  (`LAN, PAG, NOT`). La mesa, el pulso y la carrera salen de todos a la vez.
  Con una sola clave, todo sigue igual que antes.
- Los hilos siguen siendo las etiquetas: un hilo como `sesiones` junta
  tickets de varios servicios.
- Nuevo **«Jira: proyectos en pausa»**: las claves que se ponen ahí no se
  consultan, ni para la mesa ni para el pulso, y se cuentan al pie de la mesa.
  Si todos están en pausa, la `↻` lo dice en vez de escribir una mesa vacía.
- El README trae «No me sale el pulso», con los cuatro casos y qué hacer en
  cada uno.

## [1.11.1] — 2026-11-23

### Un ejemplo de cómo escribir `nombres`

- El README trae, en «Lo que el guion tiene que escribir», el código con el
  que el guion del backend de Lanzadera escribe `carrera` y `nombres` a la
  vez, con `Tú` en tu dorsal, para que cada repo adapte el suyo. Solo
  documentación: el panel no cambia.

## [1.11.0] — 2026-11-23

### La carrera con nombres, para quien supervisa

- Quien administra o supervisa al Team necesita saber quién va dónde: a quién
  apoyar, quién está saturado de abiertos y cómo se reparten los cierres. Ahora
  hay **«Carrera con nombres»** en `/config` → mi-mesa, **apagado por
  defecto**. Apagado, la carrera es la de siempre: sin nombres, salvo el tuyo.
- Encendido, cada cifra lleva las **iniciales de las dos primeras palabras**
  del nombre —`MA 6`, `AM 5`—, y un empate lleva las de todos —`AA·WS 0`—.
  Solo si coinciden se alargan: `AML` y `AMG` y, si ni así, `AR` y `AR2`. Si
  con iniciales una etiqueta no cabe, vuelve a la cifra sola.
- Los nombres llegan en una línea nueva y opcional del pulso, `nombres:`, uno
  por dorsal y en el orden de `carrera`, separados por `|`; `Tú` marca el
  tuyo. Si la cuenta no cuadra, no se lee ninguno.
- El generador del mod escribe la línea **solo con el ajuste encendido**, con
  el `displayName` de Jira. Propuesta de Wilberth Sansores, del Team
  Plataformas.

## [1.10.0] — 2026-11-15

### El mod trae su propio generador de la mesa

- Actualizar el mod desde el marketplace no traía el pulso a quien tenía en su
  repo una copia vieja del guion `listar-mi-mesa`: el guion vive copiado en
  cada repositorio y la actualización no le llega. Ahora el mod genera la mesa
  él mismo contra Jira Cloud, y cada versión nueva lo trae puesto.
- Se configura en `/config`: URL, correo, API token —**sensible**, al
  almacenamiento seguro—, proyecto y, opcionales, el UUID del Team y las
  etiquetas que no son hilo. Con eso la `↻` usa el generador del mod **antes**
  que la cabecera del fichero, que es la que seguía nombrando la copia vieja.
- Genérico para otras instancias e idiomas: lo hecho, las subtareas, las
  épicas y el campo Team se reconocen por estructura, no por nombre. Contra
  LAN y el Team de backend da el mismo pulso, cifra a cifra, que el guion de
  backend_lanzadera.
- Sin pulso y sin Jira configurado, el panel lo dice en una línea apagada y
  dice cómo tenerlo.
- Si Jira falla, el error sale en rojo y la mesa de antes se queda.

## [1.9.0] — 2026-11-15

### La meta de la carrera es el trabajo del Team

- Contra la mesa de cada uno la carrera no era pareja: quien tenía 1 abierto y
  cerró 1 iba al 50 % y se llevaba la liebre, por delante de quien cerró 15
  con 33 abiertos. Ahora hay **una sola meta para todos**: todo lo que el Team
  tenía que hacer en el tramo, lo pendiente —sin asignar incluido— más lo
  cerrado. Cada uno avanza con sus cerrados contra ella, así que delante va
  quien más cerró, y la distancia a la meta es lo que le queda al Team.
- Contrato nuevo en `## Pulso`: `meta: N`, que el guion escribe ya sumada. Una
  meta más corta que los cierres de alguien se recorta al 100 %: nadie la pasa.
- Sin `meta` se pinta como en la 1.8, contra la mesa de cada uno: nada se rompe
  mientras se portan los guiones.
- 🔴 Apiñados cerca de la salida —lo normal con la meta del Team— un corredor
  que retrocedía para enseñar su cifra se sentaba encima de los de detrás, que
  desaparecían de la pista. Ahora cada uno deja hueco para los animales que le
  quedan detrás, y si no cabe su cifra la pierde él, no el animal de otro.

## [1.8.1] — 2026-11-13

### Nadie desaparece de la pista

- Dos personas sin cierres y con distintos abiertos (`0/1` y `0/50`) están las
  dos al 0 %, pero se trataban como dos corredores: el segundo no cabía en la
  salida, perdía la cifra y su tortuga, al chocar con la del primero, no se
  pintaba. Pasaba en la mesa real de backend. Ahora se agrupa por lo que se
  pinta —la cifra y el sitio— y salen como una tortuga `0×2`, como cualquier
  otro empate.

## [1.8.0] — 2026-11-13

### La meta de la carrera es vaciar tu mesa

- Hasta la 1.7 la meta la marcaba el líder, así que quien corría solo llegaba
  siempre: 16 cerrados con 75 abiertos, y en la meta. Ahora cada persona avanza
  según **cerrados contra cerrados más abiertos**, y solo llega quien deja su
  mesa vacía. Encima sigue la cifra de cerrados; el avance lo dice la posición.
- Contrato nuevo en `## Pulso`: dorsales `cerrados/abiertos`
  (`carrera: 18/2 16/75 4/36`) y `pendientes`, lo abierto a tu nombre, que es lo
  que te distingue de otra persona con tus mismos cierres. Siempre sin nombres.
- La liebre es de quien va más avanzado. Quien corre solo no la lleva salvo que
  haya vaciado su mesa.
- Los guiones de la 1.7 (`carrera: 21 18 3`, solo cerrados) se siguen pintando
  con la meta en el líder: nada se rompe mientras se portan.

## [1.7.1] — 2026-11-13

### La carrera de una sola persona se perdía

- Con un Team de una sola persona el guion escribe `carrera: 16`, y esa línea
  casaba antes con la regla de las cifras (`abren: 4`, `tuyos: 16`…): se
  guardaba como una cifra más y la carrera no se pintaba. Con dos o más cifras
  no pasaba, así que ningún test lo vio. Era el caso real de backend,
  ibaker-graphql e ibaker-movil. Ahora la línea `carrera:` se mira primero.
  Lo encontró la sesión de backend al regenerar su mesa.

## [1.7.0] — 2026-11-13

### La carrera de la semana

- Al pie de la mesa, encima de los mensajes, **los cierres de cada persona del
  Team como una carrera**: una pista con 🏁 a la izquierda y 🚦 a la derecha, un
  animal por persona y encima su flecha `▼` y su cifra. La liebre 🐇 es del
  líder; el resto, tortugas 🐢.
- **Sin nombres, salvo el tuyo** (`18 (Tú)`), por la misma razón que el
  marcador: la comparación motiva y la lista de quién va último señala. El
  guion escribe solo cifras —`carrera: 21 18 11 7 3`—, así que los nombres no
  llegan al fichero.
- **La pista va al revés**, meta a la izquierda: 🐇 y 🐢 miran a la izquierda en
  macOS y el terminal no puede voltearlos.
- Tú vas siempre donde te toca: los de detrás y los que empatan contigo
  retroceden, los de delante se apartan hacia la meta, y los demás empates son
  una tortuga con `7×2`. Pegada a la salida tu etiqueta se lee `(Tú) 0`.
- Cuatro filas —una raya y las tres de la carrera— que paga la mesa y que se
  quedan fijas al desplazarla. Si a la mesa no le quedan tres filas de tickets,
  la carrera no se pinta. Una mesa sin `carrera:` se ve como antes.

## [1.6.1] — 2026-11-13

### Ninguna fila pasa del ancho, y el marcador no se pierde

- Con **post-it y mesa desbordada se perdía la fila `SEMANA`**. Los tickets con
  dueño se pasaban del ancho: el resumen se recortaba al ancho menos un prefijo
  fijo y **después** se le pegaba ` → dueño` sin descontarlo. La línea
  envolvía y ocupaba dos filas, la ventana —que cuenta una por ticket— no
  cabía en su caja, y el motor encogía a los hijos para meterla: el que se
  quedaba en cero era el marcador. El dueño estaba así desde el principio; lo
  que lo destapó fue la ventana de la 1.5.0, que cuenta filas.
- La línea del ticket la arma ahora `lineaDeTicket`, que **cuenta columnas y no
  caracteres** —un emoji ocupa dos— y descuenta el dueño. El dueño tiene tope
  —un cuarto del ancho, nunca menos de 8— para que un nombre largo no deje el
  resumen en nada, y en un panel muy estrecho se recorta la línea entera.
- Las filas de la cabecera —título, cuenta, marcador y errores— llevan
  `flexShrink={0}`: si algo vuelve a no caber, lo pierde la mesa, que tiene
  ventana, y no la cabecera.
- La barra del título y el rótulo del post-it también se recortan al ancho:
  `padEnd` rellena pero no corta, y un repositorio de nombre largo la hacía
  envolver.

### La versión en la barra del título

- `MI MESA v1.6.1 · BACKEND_LANZADERA`. Sale del `plugin.json` del mod, no de
  una copia en el código, y va pegada a «MI MESA» porque la barra se recorta
  por la derecha: lo primero que se pierde es la cola del nombre del repo, no
  la versión. Sirve para saber de un vistazo si el reinicio cogió el mod nuevo.

## [1.6.0] — 2026-11-07

### El marcador de la semana

- Una fila nueva debajo de la cuenta de la mesa con **lo que entra contra lo que
  sale**: `SEMANA MAR-LUN  + 64 ▏- 57 ▏▼7 ▏tú 18 · 2.º/9`.
  Contesta de un vistazo la única pregunta que mueve a cerrar —si se cierra más
  de lo que se abre— y lo hace sin abrir Jira.
- Es **flujo, no existencias**: `abren` son los tickets *creados* en el tramo y
  `cierran` los *cerrados* en ese mismo tramo. No son los 73 que hay encima de
  la mesa, que es otra cifra y está en la línea de arriba.
- La semana va de **martes a lunes**, porque **el lunes es el día de las
  revisiones**: lo que se cierra ese día es la cosecha de la semana que acaba, no
  el arranque de la siguiente. Con el corte en lunes —o en domingo— esos cierres
  se le apuntaban a la semana nueva y las dos salían mal. El tramo lo escribe el
  guion —`MAR-LUN` acabada, `MAR-JUE` un jueves—, no el panel, **así que cambiar
  el día en que abre la semana no toca el mod**. Y el guion no se fía del
  `startOfWeek()` de Jira: el primer día de la semana es un ajuste de la
  instancia, ninguna abre en martes, y el día que alguien lo moviera el marcador
  contaría otro tramo sin que nada lo delate.
- Las **subtareas no entran en la cuenta que compara**, van a su lado
  (`+31 subt.`). Sin esa resta el marcador premia a quien desglosa: en LAN, 9
  de cada 10 cierres recientes son subtareas de una misma persona, y un tablero
  que se ve enseña rápido a partir el trabajo en nueve trozos.
- Las cifras son del **Team entero y sin nombres**. Lo tuyo sale aparte y tu
  sitio como un número —`tú 18 · 2.º/9`—: la comparación motiva, y la lista de
  quién va último señala. Quién está debajo de ti no se pinta porque no hace
  falta para subir.
- Una fila, y la mesa la paga: el reparto la cuenta en la cabecera de la
  sección, así que la ventana pasa de `1-10/17` a `1-9/17`. Contarla de menos
  corría la ventana y la última línea se perdía por debajo del corte sin que
  nada lo dijera.
- **Un `+` lo que entra y un `-` lo que se termina**, en lugar de las palabras:
  dos glifos de una columna, el mismo par, y el ojo los empareja sin que nada se
  lo explique. El guion es el de teclado y no el menos tipográfico `−`, que se
  pinta como un cuadrito en las monoespaciadas que no lo traen. Y el neto, en una
  **flecha con su color**: `▲16` verde cuando se cierra más de lo que entra,
  `▼7` rojo cuando no — flecha y no el signo del neto, porque los dos signos ya
  están ocupados a su izquierda.
- 🔴 **Las subtareas se cuentan y no se pintan.** Siguen fuera de las dos cifras
  que se comparan y quedan en el fichero, en `subtareas`, para quien lo abra. En
  la fila eran un tercer número que había que explicar cada vez, y la fila existe
  para no tener que explicar nada.
- 🔴 **El marcador no lleva `✔️`**, que es la palomita que se pide primero. Son
  dos caracteres —`✔` más un selector de variación invisible— y el selector no
  cambia la tabla de anchos, solo le pide al terminal que pinte un emoji de
  color: el recorte dice 1 columna, el motor que monta la fila dice 1 y el
  terminal pinta 2. Esa columna de desacuerdo no se arregla desde el mod, porque
  quien rellena y recorta la fila es el motor, y una fila que envuelve descuadra
  la ventana de la mesa. El `✓` lo cuentan 1 los tres; el `✅`, 2 los tres —pero
  choca con el emoji de tipo de las líneas de ticket—.
- **Las dos líneas de cifras van en negritas**, la de la cuenta y la del
  marcador: con una en gris apagado y la otra en color no se leían como el par
  que son. Lo que distingue una cifra de otra es el color, no el peso. Y
  `bold` con `dimColor` no se usan juntos en ninguna parte del panel —se pelean,
  y cada terminal resuelve ese par a su manera—, así que la flecha que no puede
  moverse pierde las negritas en lugar de ganar un apagado.
- Lo escribe el **guion generador de cada repositorio**, en una sección
  `## Pulso` de `docs/MI-MESA.md` con un `clave: valor` por cifra, y el panel
  pinta lo que venga. Todo es opcional menos `abren` y `cierran`: la mesa cuyo
  guion todavía no la escriba se pinta como siempre, sin hueco —la misma regla
  que la columna del tipo y la de quién lo tiene—, y media cifra no es un
  marcador: «cierran 57» sola no dice si vamos ganando.
- Las cifras se leen **solo dentro de su sección**. Leyendo por clave en todo el
  fichero, cualquier `tuyos: 3` de la prosa se convertía en un dato.
- Lo que no cabe se cae **por la derecha y por grupos enteros**, que es lo que
  deja la línea sin un `▏` colgando apuntando a un dato que no está; y el `✅`
  se mide como **dos columnas**, que es lo que ocupa en el terminal aunque sea
  un carácter. Una fila que envuelve descuadra la ventana de la mesa entera,
  que reparte filas contando una por ticket.

## [1.5.0] — 2026-11-06

### La mesa que no cabe se desplaza

- La sección de tickets es ahora una **ventana** sobre la lista: lo que no cabía
  en el panel se quedaba fuera de la pantalla sin manera de llegar a él. Se
  mueve con la rueda apuntando al panel, con las flechas del teclado cuando el
  panel lo tiene (`ctrl+x tab`) y con las dos flechas **▲ ▼** nuevas en la línea
  de la cuenta, pegadas a su borde derecho como la `↻` del título, de una
  ventana menos una fila: la última línea que leíste sigue ahí arriba después
  del salto. La línea se rellena hasta el borde para que las flechas no bailen
  de sitio cada vez que cambian el número de tickets o la fecha.
- La línea de la cuenta dice **por dónde va** —un `12-24/31`— y lo dice antes de
  la fecha: en un panel acoplado esa línea se recorta por la derecha, así que lo
  último que se escribe es lo primero que se pierde. La mesa que cabe entera no
  gana ni flechas ni indicador.
- La ventana es **del mod**, no del motor: la sección se dibuja con
  `overflow: hidden` y el motor nunca ve un árbol más alto que el cuerpo del
  panel, así que no tiene nada que desplazar. El mod engancha `ui.scroll` del
  panel y contesta `{}` sin llamar a `next`, de modo que el cuerpo se queda
  quieto y **el post-it y los mensajes no se van de la pantalla** al bajar por la
  mesa.
- Para poder cortar por filas, la mesa se **aplana** a una fila por línea —el
  rótulo de cada hilo, sus tickets y una fila en blanco entre hilos— en lugar de
  una caja por hilo: con cajas, un hilo largo o entraba entero o no entraba.
  El tope del `ui.scroll` es de brocha gorda, una fila menos que la mesa entera,
  porque ahí no se conocen ni el ancho ni lo que ocupa el post-it; el recorte
  exacto lo hace el dibujado, que sí los tiene.
- Una mesa recién regenerada vuelve arriba; el ciclo de 15 s, que relee sin que
  el fichero haya cambiado, no toca la ventana.

## [1.4.0] — 2026-11-02

### El tipo del ticket, en un emoji

- Cada línea del panel dice **de qué es** el ticket entre la marca de estado y
  la clave: `🐞` un error, `✅` una tarea o una subtarea, `📖` una historia,
  `❔` un tipo que el guion de la mesa no conoce. Las dos cosas que se leen de
  un vistazo —en qué estado está y de qué es— quedan juntas al principio de la
  línea, y el resumen pierde tres columnas: el emoji ocupa dos del terminal y
  el recorte cuenta caracteres, así que se peca de corto antes que envolver la
  línea y descolocar la lista.
- **El emoji lo elige la mesa, no el mod.** Aquí no hay tabla de tipos: se
  pinta el carácter que traiga el fichero. De paso, el patrón de la línea dejó
  de enumerar lo que acepta en esa columna —lo que esté delante de la clave es
  el tipo, sea lo que sea—, porque con una lista cerrada un tipo nuevo en Jira
  habría dejado de casar la línea **entera** y el ticket habría desaparecido
  del panel en vez de salir sin emoji.
- **La columna es opcional** y la mesa que no la escribe se lee como antes, sin
  ganar un campo vacío ni dejar un hueco: los guiones generadores viven en cada
  repositorio y se portan de uno en uno. El primero que la escribe es el de
  `backend_lanzadera`.

## [1.3.0] — 2026-10-29

### Una `↻` para regenerar la mesa

- El panel pinta un botón en la barra del título, pegado a su borde derecho,
  que corre el guion de la mesa de ese repositorio y la relee al momento. Va
  ahí y no en la línea de la fecha —donde estuvo primero— porque dentro de la
  barra sale en negritas y sobre su fondo, y se encuentra sin buscarlo; abajo
  quedaba en gris apagado entre dos cifras. El glifo va como hijo `Text` del
  botón y no como su `label`, que es la única manera de que lleve el fondo de
  la barra en vez de abrir un hueco del color del panel, y va `plain`, sin los
  corchetes que el terminal le dibuja por su cuenta. Mientras corre, el aviso
  entra en la propia barra y se queda con el sitio del botón: dos clics no
  lanzan dos guiones.
  Un guion que falla deja su primera línea de error debajo, en rojo, y la mesa
  de antes puesta: lo que falló es la generación, no la lectura.
- **No hay que configurar el comando.** El fichero generado se autodeclara en
  su cabecera y `parseMesa` ya leía esa línea para sacar la fecha; ahora saca
  también el guion. Antes de la primera generación no hay cabecera que leer
  —que es justo cuando más falta hace el botón—, así que se prueba la
  convención de la casa: `scripts/qa/listar-mi-mesa.js` y
  `tool/listar_mi_mesa.dart`. Y `/config` lleva un **Guion que regenera la
  mesa** para el repositorio que lo tenga en otro sitio. Sin ninguno de los
  tres no se pinta el botón: un control que no puede hacer nada sobra.
- **Pregunta antes de correr**, con el comando entero delante
  (`¿Regenerar la mesa con «node scripts/qa/listar-mi-mesa.js»?`). Solo la
  opción de regenerar cuenta como un sí: «Dejarlo», el texto libre del *Other*
  y el escape dejan todo como estaba, y en un `-p` —donde no hay a quién
  preguntar— no corre nada. Las tres fases van en un campo y no en dos
  banderas, así que no existe el estado de estar preguntando y corriendo a la
  vez.
- La ruta sale de un fichero **versionado**, así que no se ejecuta lo que diga
  la cabecera sino lo que pasa un filtro cerrado: `argv` y nunca `sh -c`, el
  intérprete puesto por la extensión y no por el fichero (`.js` → `node`,
  `.dart` → `dart run`; un `.sh` o un `.py` no), ruta relativa sin `..` ni
  caracteres raros, que exista en disco, `cwd` en la raíz y un minuto de tope.
  Lo peor que puede pasar al pulsar es que corra un guion del repositorio, que
  es el que ya se corre a mano, y antes de eso hay que decir que sí.

### Lo demás

- El `tsconfig.json` deja fuera `claude-code-mcp`, el d.ts con los esquemas de
  todas las herramientas MCP conectadas al guardar el mod. En una máquina con
  varios servidores la unión de `tool.call` se comía el tope de instanciaciones
  de `tsc`: salía un `TS2589` en el primer `$.tool.call` del programa —un error
  que no habla de nada de esto y que se movía de fichero según cuántos
  servidores hubiera esa vez—. El chequeo baja de 10,3 M de instanciaciones a
  0,3 M, y la herramienta del propio mod sigue tipada por la ampliación de
  `McpToolInputs` de `types/index.d.ts`.

## [1.2.1] — 2026-10-25

### Una equis para quitar la nota

- Cada nota del post-it lleva su `×` delante, y al pulsarla se quita del
  fichero y del panel. Apagada en reposo y en rojo al pasar por encima de la
  nota entera, que es el ámbito del hover: el glifo solo es un blanco de un
  carácter en un terminal.
- Quita **por el sitio y no por el texto** (`quitarNotaN`): la equis señala
  una nota con el dedo y no hay duda que resolver, así que dos notas iguales
  —que `quitar` por texto se niega a tocar, y con razón— se distinguen sin
  problema. Lleva además el texto que el panel tenía pintado, y si el fichero
  cambió por debajo desde el último redibujado no se quita nada: se relee y se
  enseña lo que hay, en vez de borrar la de al lado.
- Se quita en un clic y sin preguntar, y el fichero no guarda historia. Es una
  nota de una línea; preguntar por cada una cansa más de lo que salva.

### La nota se lee entera

- Una nota más ancha que el panel se recortaba a una fila con un `…`, y había
  que abrir `NOTAS.md` para leer lo que uno mismo había dictado, que es justo
  lo que el post-it viene a ahorrar. Ahora se envuelve en las filas que
  necesite, cortando por los espacios y sangrando las siguientes bajo el texto
  y no bajo la viñeta; una palabra más larga que la fila se parte por donde
  toque. La mesa sigue recortando, que ahí sí es lo que se quiere.
- La viñeta sale del texto y pasa a ser el margen de la primera fila: dentro,
  el espacio que lleva detrás era el último hueco de la fila para una nota que
  empieza por un enlace, y la primera fila salía con la viñeta sola.
- El post-it no se queda con el panel: además de las cinco notas de siempre,
  no pasa de media altura del cuerpo. La nota que no entra entera no se pinta
  a medias, se cuenta en el rótulo. Una nota sola más larga que ese tope se
  pinta igual, porque dejarlo en blanco teniendo algo escrito es peor.

### La herramienta escribía bien y contestaba error

- El hook de `tool.call` devolvía `{ result: { content: [{ type: 'text', … }] } }`,
  y una herramienta registrada por un mod no declara esquema de salida: el que
  el núcleo le pone admite `string`, lista de bloques o nada. La nota se
  escribía entera y la llamada contestaba `invalid_union`, que es el peor
  resultado posible aquí —quien lee el error da por hecho que no se guardó,
  repite la llamada y acaba con la nota duplicada—. Las tres acciones estaban
  igual, así que `listar` tampoco servía para comprobar el estado y había que
  abrir el fichero a mano, que es justo lo que la herramienta viene a evitar.
  Ahora el `result` es la frase pelada.
- El test leía `result.content[0].text`, la forma que el motor rechaza, y
  pasaba: el banco de pruebas no valida el esquema de salida. Ahora exige que
  el resultado sea una cadena, que es lo que sujeta la forma.

### El post-it es de quien lo escribe, y deja de subirse

- Cambia la decisión de 1.1.0: `NOTAS.md` **no** lo versiona el repositorio.
  Son las notas de una persona, como la mesa, y lo que alguien apunta para sí
  mismo no viaja en una rama ni sale en un PR. Antes quedaba como fichero sin
  seguir en la raíz, y un `git add -A` se lo llevaba dentro sin que se notara.
- El mod lo apunta solo: al leer el post-it escribe `/NOTAS.md` en
  `.git/info/exclude`, los ignores del clon. Ahí y no en el `.gitignore`, que
  es del equipo y no tiene por qué llevar una línea de esto; un `.gitignore`
  que ya lo ignore se respeta y no se duplica, y sin `.git/info` —un worktree,
  un submódulo, una carpeta que no es un clon— no se apunta nada y el post-it
  sigue igual.
- `exclude` no desversiona lo ya versionado, así que un repositorio donde
  alguien lo commiteó antes sigue publicando esas notas. Eso se avisa donde se
  ve: el rótulo pasa a ` NOTAS · SE SUBE A GIT: git rm --cached NOTAS.md ` y lo
  dice hasta que se haga. Las dos comprobaciones de git cuelgan de la relectura
  y no del ciclo: solo corren cuando el post-it cambia.
- El `mtime` de los mocks pasa a ser de cada fichero y no un contador
  compartido: con uno solo, escribir en los ignores del clon haría releer el
  post-it, que en el disco de verdad no pasa. De 30 a 34 tests.

## [1.2.0] — 2026-10-24

### Poner y quitar notas sin saberse nada

- Una herramienta registrada (`mcp__mi-mesa__nota`) con las tres operaciones:
  añadir, quitar y listar. Con eso «crea una nota en mi mesa» funciona en
  cualquier repositorio del equipo, sin documentar un formato ni añadir líneas
  a ningún `CLAUDE.md`: la descripción de la herramienta se explica sola, y
  dice además que `docs/MI-MESA.md` no se toca porque es generado.
- Va **no diferida**: diferida, el modelo solo ve el nombre y tiene que pedir
  el esquema, y lo que se quiere es que la alcance sin pensarlo.
- Comando `/nota <texto>`, `/nota --quitar <texto>` y `/nota` a secas, que
  lista. Determinista y sin gastar un turno del modelo en tres palabras.
- Las dos entradas pasan por la misma función, así que escriben el mismo
  formato, y las dos relean al escribir: la nota sale en el panel al momento.
- Quitar exige que no haya duda: se busca sin tildes ni mayúsculas, y con cero
  o con varias candidatas no se toca el fichero y se dice con cuáles casó.
  Borrar la nota equivocada es peor que no borrar ninguna.
- Añadir no reescribe: `NOTAS.md` lo escribe una persona y puede tener lo que
  quiera dentro, así que solo se toca el final. Un fichero que no existe nace
  con su cabecera, y la viñeta no se duplica cuando quien dicta la nota repite
  la `•` que está viendo en el panel.
- La herramienta se declara en el contrato del mod (`McpToolInputs`): los tipos
  que escribe el motor solo conocen las herramientas de la build y las de los
  servidores MCP conectados, y sin eso el matcher de `tool.call` no la admite.
- Los mocks de ficheros de los tests pasan a ser un disco en memoria con el
  `mtime` subiendo en cada escritura, que es la condición con la que el panel
  decide releer. De 19 a 30 tests.

## [1.1.0] — 2026-10-24

### El post-it de las notas

- Una sección nueva arriba del todo con lo que haya escrito en `NOTAS.md` de la
  raíz del repositorio: en la raíz y no en `docs/`, porque es un fichero que
  escribes tú y que el repositorio versiona, para que la nota viaje con la rama.
- **Solo aparece cuando hay notas**: sin fichero, o con un fichero que no deja
  ninguna línea útil, no se pinta ni el rótulo.
- Sin formato que cumplir: fuera cabeceras, rayas, citas y líneas en blanco, y
  las viñetas se unifican en una sola. Caben cinco líneas; de ahí para arriba el
  rótulo dice cuántas quedan (` NOTAS · +2 `).
- Se relee con el mismo trato que la mesa: cada 15 s y solo si cambió el
  `mtime`. Un post-it ilegible no tira el panel.
- Rótulo **negro sobre amarillo**, con los dos colores dichos: con `inverse`
  sobre amarillo el texto sale del color del fondo del tema —blanco en un tema
  claro— y blanco sobre amarillo no se lee. Las notas, en negritas y en
  `warning`, el ámbar del tema de quien lo usa: `yellow` a secas salía deslavado
  sobre el gris del fondo, y un hex clavado se apagaría en uno de los dos temas.
- Se queda las filas que necesite y el resto se reparte 3/4 y 1/4 como antes.

### El sonido al acabar el turno

- Un clip corto (`sounds/listo.wav`, del propio mod) cuando Claude acaba de
  contestar, con un hook de `turn.complete`.
- Solo con `reason: 'answer'`: interrupción, error de la API y rechazo callan.
  Y solo en el bucle principal, filtrando por `agentId`: un turno con cinco
  subagentes termina seis veces y sonaría seis.
- Se apaga desde `/config` (`userConfig.sonido`), sin desinstalar nada.
- Solo suena en macOS, donde el motor tiene `afplay`; en Linux y Windows no
  suena nada y no falla. Se lanza sin `await` y con el fallo tragado: ni retrasa
  ni rompe la respuesta.

### Tests

- Los mocks de ficheros de `pane.test.ts` contestan **por ruta**: con un
  `fs.exists` que decía `true` a todo, NOTAS.md recibía el Markdown de la mesa y
  el post-it salía con los tickets dentro.
- De 10 a 19 tests: post-it presente, ausente, truncado y vacío; el sonido al
  contestar, callado en los otros casos, apagado por config y fallando el clip.

## [1.0.0] — 2026-10-08

Primera versión publicada. Las anteriores (0.1.0 a 0.7.0) solo existieron en la
carpeta de mods de una máquina y no se instalaron en ninguna otra parte, así que
no tienen entrada propia: lo que sigue es lo que hay en esta.

### El panel de la mesa

- Lee `docs/MI-MESA.md` del repositorio de la sesión y pinta los tickets
  agrupados por hilo, con su marca (`▶` empezado, `·` sin empezar, `🚧`
  bloqueado), clave, prioridad, resumen, otros hilos y, donde la mesa escribe esa
  columna, quién lo tiene.
- Comando `/mi-mesa`, y se abre solo al empezar la sesión.
- Relee cada 15 s, y solo si cambió la fecha de modificación.
- Las claves se leen con el prefijo que traigan, no con uno fijo: con `LAN-\d+`
  un repo de claves `REN-` daba un panel en blanco con la mesa bien generada.
- La columna de quién lo tiene se separa del resumen: pegada, el nombre se comía
  el final del título.

### Los últimos mensajes

- Un cuarto de abajo con los últimos 10 mensajes que escribiste en ese
  repositorio, con su hora.
- Salen de `~/.claude/history.jsonl` y no de la conversación, para que un
  `/clear` no los borre; lo que escribes aparece al instante y se confirma
  contra el historial en el ciclo de 15 s.
- Fuera las barras (`/clear`, `/continuar`) y los mensajes de otros repos, con
  filtro exacto por repositorio: por prefijo se mezclarían `backend_lanzadera` y
  `backend_lanzadera_driver`.
- El hook de `prompt.submit` no espera ni deja escapar su fallo: está en el
  camino del prompt y lo que apunta es decorativo.

### Presentación

- Reparto 3/4 para la mesa y 1/4 para los mensajes, por el alto del cuerpo del
  panel (`scroll.bodyRows`) y no por el del viewport, que es el de la pantalla y
  no redibuja al cambiar. Por debajo de 12 filas no parte.
- Título en barra de ancho completo (`inverse` sobre `cyan`); línea divisoria
  fina y rótulo en negro y negritas.
- El ancho de las dos es `bodyColumns`: con el del viewport la línea se pasaba y
  envolvía cuando el panel va acoplado al lado del transcript.

# mi-mesa

Un panel con **tu mesa de trabajo** —los tickets abiertos agrupados por hilo y
**el marcador de la semana**, lo que se abre contra lo que se cierra, y al pie
**la carrera del Team**—, arriba **el post-it de `NOTAS.md`** y debajo **los
últimos mensajes que le pasaste a Claude Code**. Y un **sonido** cuando Claude
acaba de contestar.

```
 ▾ NOTAS (2)
× • Pedir las claves de staging a Marta antes del jueves      ▶️
× • El deploy del viernes no va                               ▶️
 MI MESA v1.41.0 · BACKEND_LANZADERA (Plegar las notas)       ↻
 PR #43 · abierto · ✓ 2 checks
🔍 Buscar: número de ticket
🎯 ¿Qué toca ahora?
12 tickets · 5 hilos · 1-7/24 · generada 2026-11-30          ▲ ▼
SEMANA MAR-LUN  + 64 ▏- 57 ▏▼7 ▏tú 18 · 2.º/9

firma-digital (4)
▶ 📖 LAN-2750 ALTA Login con firma digital 2/4             👁️ ▶️
  ├ ▶ LAN-2763 med  Validar la firma del certificado       👁️ ▶️
  └ · LAN-2764 med  Guardar el certificado cifrado         👁️ ▶️
  📖 LAN-2740 med  Pagos recurrentes 1/3 → Marta           👁️
  └ ▶ LAN-2771 med  Reintentar el cobro fallido            👁️ ▶️
▶ 🐞 LAN-2754 ALTA La mesa no afirma dónde están los sin… 👁️ ▶️
  21      18 (Tú)             11         7          3
  ▼       ▼                   ▼          ▼          ▼
🏁🐆╴╴╴╴╴╴🐇╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴🚦
▾ Últimos mensajes (4)
12:31 una linea normal y el titulo de otro color
12:11 quiero agregar algo al mod, has de cuenta que se divide…
 Sí   No                                           Clear  Exit
```

## Instalar

Desde Claude Code:

```
/plugin marketplace add pilloom/claude-mods
/plugin install mi-mesa@rbsistemas
```

o desde la terminal, `claude plugin install mi-mesa --marketplace pilloom/claude-mods`.
El mod queda como **`mi-mesa@rbsistemas`** —`rbsistemas` es el nombre del
marketplace, no el del repo—, que es el id que piden `/plugin configure` y
`claude plugin configure`. Cargado desde su carpeta para desarrollarlo es
`mi-mesa@inline`.

## Qué necesita

**Claude Code 2.1.332 o posterior**, la que prueba el CI como mínima. `claude
--version` dice la tuya y `claude update` la pone al día. Con una más vieja, el mod
no se instala ni se actualiza, y Claude Code dice qué versión pide (desde la
1.41.2).

Nada obligatorio salvo para la mesa: el post-it y el sonido se añaden solos
donde haya con qué. La línea del PR y el PR de cada ticket necesitan `gh` con
la sesión iniciada (`gh auth login`); sin él, no salen.

Para la mesa, el **generador del propio mod**: la **`↻`** del panel pide a Jira
y escribe `docs/MI-MESA.md` en la raíz del repositorio de la sesión, y cada
versión nueva del mod lo trae al día. Es el camino recomendado para todo el
equipo, y con un `.mi-mesa.json` en el repo **nadie configura nada**: el repo
dice su proyecto y su Team, y el correo y el token salen del `jira.env` que
cada uno ya tiene. Ver [Configurar el repo una vez](#configurar-el-repo-una-vez).

Los guiones que algunos repos llevan copiados (`scripts/qa/listar-mi-mesa.js`,
`tool/listar_mi_mesa.dart`) **siguen funcionando**, pero no se actualizan con
el mod: una copia vieja no escribe el pulso ni el árbol de subtareas. En un repo
sin mesa, el panel lo dice con el nombre del repo en lugar de salir en blanco.

El panel se abre solo al empezar la sesión **en un repo que tenga algo de
mi-mesa** —su mesa, un `.mi-mesa.json`, un `NOTAS.md` o un guion de la mesa—,
y a mano con `/mi-mesa` en cualquiera. En un repo sin nada de eso no se abre:
antes saludaba en cada sesión con «No hay docs/MI-MESA.md» en rojo.

## Cómo lee lo que lee

**La mesa** sale de `docs/MI-MESA.md` del **repositorio de la sesión**, no de uno
fijo: el título lleva el nombre de esa carpeta, así que en cada repo ves la tuya.
Se relee cada 15 segundos y solo si el fichero cambió de fecha de modificación,
porque el generador lo reescribe entero.

Las claves de ticket se leen con el prefijo que traigan (`LAN-`, `REN-`, …) y no
con uno fijo. La primera versión pedía `LAN-\d+`, y en un repo con claves `REN-`
no casaba ninguna línea: el panel salía **en blanco teniendo la mesa delante**,
bien generada. Un panel vacío no distingue «no hay nada» de «no entendí nada».

**De qué es cada ticket** lo dice el emoji entre la marca de estado y la clave
—`🐞` error, `✅` tarea o subtarea (bajo su padre, sin el `✅`: ver [Historias y sus subtareas](#historias-y-sus-subtareas)), `📖` historia, `❔` un tipo que el guion no
conoce—, y lo escribe la **mesa**, no el mod: el panel pinta el emoji que venga,
sin tabla propia. Así un tipo nuevo en Jira no obliga a tocar el mod, y lo que
no puede pasar —que una línea con un emoji desconocido deje de entenderse y el
ticket **desaparezca** del panel— no pasa.

La columna es **opcional** y se lee igual sin ella, porque los guiones
generadores viven en cada repositorio y se portan de uno en uno: la mesa que
todavía no la escribe se pinta como siempre, sin hueco.

**Los mensajes** salen de `~/.claude/history.jsonl`, que es donde Claude Code
apunta lo que escribes en el prompt, filtrado por el repositorio de la sesión.
Se lee de ahí y no de los mensajes de la conversación porque un `/clear` vacía
la conversación y **no** el historial: el panel sigue enseñando lo último que
pasaste aunque acabes de limpiar el contexto. Lo que escribes aparece al
instante y además se confirma contra el historial en el ciclo de 15 s.

**Pulsar un mensaje lo copia entero** al portapapeles (desde la 1.31.0), con sus
saltos de línea, aunque en la lista salga recortado a una fila. Un texto largo
pegado, que el prompt resume como `[Pasted text #1 +20 lines]`, se copia completo
en su sitio: se lee al pulsar de `~/.claude/paste-cache`, donde lo guarda Claude
Code. Si ya no está, se copia la marca y el aviso dice que falta. Las imágenes se
quedan siempre en su marca, `[Image #1]`.

Dos cosas que **no** entran: las barras (`/clear`, `/continuar`), que son órdenes
al host y no mensajes, y los mensajes de otros repos. El filtro por repositorio
es **exacto, no por prefijo**: `backend_lanzadera` es prefijo de
`backend_lanzadera_driver`, y filtrar por prefijo mezclaría dos de los repos.

## Historias y sus subtareas

Desde la 1.15.0 **cada subtarea sale debajo de su padre**, sangrada con `├` y
`└`, y no al mismo nivel que las historias, las tareas y los errores:

```
▶ 📖 LAN-2750 ALTA Login con firma digital 2/4
  ├ ▶ LAN-2763 med  Validar la firma del certificado
  └ · LAN-2764 med  Guardar el certificado cifrado
  📖 LAN-2740 med  Pagos recurrentes 1/3 → Marta
  └ ▶ LAN-2771 med  Reintentar el cobro fallido
```

- **`2/4`** son las subtareas hechas del padre, de todas las que tiene, tuyas
  o no. Sale en cualquier ticket con subtareas.
- **La subtarea va al hilo de su padre**, no al de sus etiquetas. Jira no le
  hereda las etiquetas, así que antes la subtarea sin etiquetar acababa en
  «sin hilo», lejos de su historia.
- **El padre que no es tuyo** —la historia es de otra persona y tú solo tienes
  la subtarea— sale **apagado, sin marca de estado y sin ▶️**, solo como
  contexto: no cuenta como ticket tuyo. Sin él, la subtarea suelta no diría a
  qué pertenece.
- La sangría ya dice que es subtarea, así que el `✅` no se repite; otro tipo
  —una subtarea de error, `🐞`— sí se pinta.

🔑 **Con Team o etiqueta, las subtareas se piden también por su padre** (desde la 1.20.1).
Hay sitios de Jira Cloud cuyo buscador no ve el Team que la subtarea hereda
de su padre: `cf[…] = "uuid"` no devuelve **ninguna** subtarea, aunque leída
por su clave lo traiga (REN, en zariamed; en LAN, aroba2803, sí lo ve). Así
que, tras las consultas del Team, el generador pide
`issuetype in subTaskIssueTypes() AND parent in (…)` sobre los padres del
censo —sin el Team— y une el resultado sin duplicar: para la mesa (lo tuyo
por responsable o creador, o todo en supervisión), los abiertos y el pulso
(`abren` y `cierran`). Donde el Team ya las trae, no cambia nada. Con la
`etiqueta` que hace de equipo pasa lo mismo y se resuelve igual: Jira no
hereda las etiquetas, y la subtarea que no lleva la del repo entra por su padre.

Se decide **por estructura**, como el resto del generador: es subtarea lo que
Jira marca `issuetype.subtask`, y su padre es `parent`. En una historia
`parent` es su **épica**, y eso no la cuelga de nada.

**En el fichero** son tres cosas en la cola de la línea y una marca:

```
▶  📖 LAN-2750    ALTA Login con firma digital  [2/4]
▶  ✅ LAN-2763    med  Validar la firma del certificado  ↑LAN-2750
↑  📖 LAN-2740    med  Pagos recurrentes  [1/3]  → Marta
```

`[hechas/total]` va tras el resumen, `↑PADRE` en la subtarea y la marca `↑` en
el padre de contexto. Las columnas de la cola van **tras dos espacios** y el
resumen lleva espacios sencillos: así un `→` o un `+` del propio título
—«Migrar pagos → Stripe», «Soporte +18»— no se toma por columna. La línea sin
ninguna columna de dos espacios, la de un guion viejo, se lee como siempre. Un panel de antes de la 1.15.0 se salta la línea `↑` y
deja los otros dos pegados al resumen, pero no pierde ningún ticket tuyo. Una
subtarea que no va justo debajo de su padre —la mesa de un guion copiado que no
las ordena— se pinta suelta con su `↑LAN-2750` al final.

## Modo supervisión

Desde la 1.18.0. La mesa normal es **lo tuyo**: lo abierto que tienes asignado o
que creaste, más el padre de tus subtareas como contexto. En modo supervisión
es **todo lo abierto del Team** —o del proyecto, si el repo no dice Team—, de
quien sea y sin asignar, agrupado por hilos igual que siempre:

```
SUPERVISIÓN · 41 tickets · 9 hilos · 1-9/58 · generada 2026-12-01
firma-digital (6)
▶ 📖 LAN-2750 ALTA Login con firma digital 2/4
  ├ ▶ LAN-2763 med  Validar la firma del certificado  → Marta
  └ · LAN-2764 med  Guardar el certificado cifrado    → sin asignar
```

«Abierto» es lo mismo que en la mesa de siempre —todo lo que no está en
`Done`: por hacer, en curso y bloqueado—, y el ámbito, el mismo censo que el
marcador y la carrera: los `proyectos` y el `team` del `.mi-mesa.json`. Lo
tuyo va sin `→`; lo de los demás lleva quién lo tiene. El pulso y la carrera
no cambian.

**Se enciende por repo y por persona**, no en el `.mi-mesa.json`: ese fichero
es del equipo, y un `"supervision": true` ahí encendería el modo a todo el que
haga pull. Por eso son dos capas:

- **`/config` → «Modo supervisión»**: el valor por defecto de todos tus repos.
  Apagado de fábrica.
- **`/mi-mesa supervision on|off`** en un repo: manda sobre `/config` en ese
  repo. Se guarda en **`.mi-mesa.local.json`**, en la raíz, que el mod apunta
  solo en `.git/info/exclude` —como el post-it—, así que no sale en ningún
  diff. `/mi-mesa supervision` a secas alterna, y `/mi-mesa supervision auto`
  quita el ajuste del repo y vuelve a mandar `/config`. Tras cambiarlo pide
  confirmar la regeneración, como la `↻`.

También se pide en lenguaje normal —«pon la mesa en modo supervisión»—: la
herramienta `mesa` lo hace con `supervision_on`, `supervision_off` y
`supervision_auto`, y regenera.

Solo con el **generador del mod**: un repo que todavía escribe la mesa con su
guion no sabe de esto, y el mod lo dice en vez de guardarlo sin efecto. **Migrar
no cambia nada**: el `.mi-mesa.json` que escribe `migrar` no lleva el modo, y
cada uno lo enciende donde quiera.

La cabecera de la mesa lo dice (`> 👁 **Modo supervisión**: …`), y de ahí lo
lee el panel para poner `SUPERVISIÓN` delante de la cuenta: una mesa de 40
tickets que no dice por qué se confunde con la tuya.

⚠️ En un proyecto grande sin Team la mesa puede ser larga; la ventana de la
mesa se desplaza igual, y la consulta tiene el tope de 5000 tickets del cliente.

## El marcador de la semana

Una fila debajo de la cuenta con **lo que entra contra lo que sale**:

```
12 tickets · 5 hilos · 1-9/22 · generada 2026-11-07          ▲ ▼
SEMANA MAR-LUN  + 64 ▏- 57 ▏▼7 ▏tú 18 · 2.º/9
```

Contesta de un vistazo lo único que mueve a cerrar —si se cierra más de lo que
se abre— sin abrir Jira.

**Un `+` lo que entra y un `-` lo que se termina**, no las palabras: dos glifos
de una columna que se leen sin leerlos, y son **el mismo par**, así que el ojo
los empareja sin que nada se lo explique. El guion es el de teclado y no el menos
tipográfico `−`: es el par exacto del `+` y está en todas las monoespaciadas,
mientras que el `−` se pinta como un cuadrito en las que no lo traen.

El neto es una **flecha con su color**: `▲16` verde cuando se cierra más de lo
que entra, `▼7` rojo cuando no. Flecha y no el signo del neto porque los dos
signos ya están ocupados a su izquierda: un `−7` detrás de un `+ 64 ▏- 57` es el
tercer signo de la fila.

🔴 **Los padres que no cuentan no se pintan**: quedan en el fichero, en
`padres`, para quien lo abra. En la fila serían un tercer número que habría que
explicar cada vez, y la fila existe para no tener que explicar nada.

⚠️ **Y la palomita que se pediría primero, `✔️`, no sirve.** Son **dos**
caracteres —`✔` más un selector de variación invisible— y el selector no cambia
la tabla de anchos: solo le pide al terminal que lo pinte como emoji de color.
Así que el recorte dice 1 columna, el motor que monta la fila dice 1 y el
terminal pinta **2**. Esa columna de desacuerdo no se arregla desde el mod,
porque quien rellena y recorta la fila es el motor. El `✓` no tiene el problema
—los tres cuentan 1— y el `✅` tampoco —la tabla lo marca ancho y los tres
cuentan 2—, pero ese choca con el emoji de tipo que la mesa ya pinta en las
líneas de ticket.

Es **flujo, no existencias**: `abren` son los tickets *creados* en el tramo y
`cierran` los *cerrados* en ese mismo tramo. No son los 12 que hay encima de la
mesa —esa es la línea de arriba—, que es la confusión natural y la que haría
inútil el marcador: contra una existencia no se sabe si vas ganando.

**Cuenta el trabajo hoja, no su contenedor** (desde la 1.19.0 del generador del
mod). Entran las subtareas y lo que no tiene subtareas —una tarea, un error o
una historia sueltos—; **no entra el padre que tiene subtareas**, porque su
trabajo ya está contado en ellas, ni las épicas. Hasta la 1.17 era al revés
—las subtareas fuera, para no premiar a quien desglosa—, pero cómo se parte el
trabajo lo dicta la guía de Jira del equipo, no quien lo hace, y con esa regla
casi todo lo cerrado quedaba fuera: un martes con subtareas cerradas salía
`- 0` y sin carrera. Los guiones copiados en cada repo siguen con la regla vieja.

Las cifras son del **Team entero y sin nombres**. Lo tuyo sale aparte y tu sitio
como un número, `tú 18 · 2.º/9`: la comparación motiva y la lista de quién va
último señala, y para subir no hace falta saber quién está debajo.

⚠️ «Quién lo cerró» es el **asignado al cerrarse**, que es lo único que Jira
guarda: no hay campo de quién resolvió. Si alguien cierra un ticket tuyo te lo
cuenta a ti, y si te lo reasignan el último día se lo lleva el último. Es un
proxy bueno, pero es un proxy.

### Lo que el guion tiene que escribir

El panel **pinta** lo que diga el fichero: no calcula cifras. Las escribe quien
genera la mesa —el [generador del mod](#el-generador-del-mod) o el guion de
cada repositorio— en una sección `## Pulso` de `docs/MI-MESA.md`, con un
`clave: valor` por línea:

````markdown
## Pulso de la semana

```
tramo: MAR-LUN
abren: 62
cierran: 57
padres: 4
tuyos: 18
puesto: 2
personas: 9
```
````

Solo `abren` y `cierran` son obligatorias, y **la mesa que no traiga la sección
se pinta como siempre, sin hueco**: es la regla de todas las columnas que se han
ido portando de un repositorio a otro, porque los guiones viven en cada repo y
se tocan de uno en uno. Media cifra tampoco es un marcador: un «cierran 57»
solo no contesta la pregunta, así que sin las dos no se pinta la fila.

Las cifras se leen **solo dentro de esa sección**, que acaba donde empieza la
siguiente `##`. Leyendo por clave en todo el fichero, cualquier `tuyos: 3` de la
prosa se convertiría en un dato del marcador. Y una cifra imposible —un
`abren: -3`, un `puesto: 0`— se descarta en vez de pintarse: un marcador que
enseña un dato que no puede ser se cree igual.

### La semana va de martes a lunes

Porque **el lunes es el día de las revisiones**: lo que se cierra ese día es la
cosecha de la semana que acaba, no el arranque de la siguiente. Con el corte en
lunes —o en domingo— esos cierres se le apuntaban a la semana nueva y las dos
salían mal: la que acababa parecía floja y la que empezaba, disparada.

El `tramo` lo escribe el guion y el panel lo pinta tal cual, sin calendario
propio: un jueves es `MAR-JUE` y la semana acabada es `MAR-LUN`. Quien sabe por
dónde va es quien consultó Jira — **y por eso cambiar el día en que abre la
semana no toca el panel**: con el generador del mod es `"semanaAbre"` en el
`.mi-mesa.json` (desde la 1.20.0; `"lunes"`, `"miércoles"`… en español o en
inglés), y con un guion propio, el guion. El martes es el valor por defecto,
no una regla: un equipo que revisa otro día pone ese. Va en tres letras y
no en una porque en estas mesas el miércoles es `X` justamente porque `M` ya es
martes: `MAR-JUE` no se puede leer de dos maneras.

⚠️ Lo que el guion **no** debe usar es el `startOfWeek()` de Jira. El primer día
de la semana es un **ajuste de la instancia**, no una constante —y ninguna
instancia abre la semana en martes—; valía ya cuando el corte coincidía con uno
posible, porque el día que alguien lo mueva el marcador cuenta otro tramo y nada
lo delata. Se comprobó, y el experimento salió **empatado**: `startOfWeek()` y la
fecha escrita dieron las dos 64 porque ese domingo se crearon 0 tickets, que es
justo la clase de empate que esconde el fallo hasta el primer fin de semana con
trabajo. El guion calcula el día que abre y pasa la fecha:

```
created >= "2026-11-03"
```

### Las dos líneas de cifras van en negritas

La de la cuenta y la del marcador, las dos. Con una en gris apagado y la otra en
color no se leían como el par que son: son lo que se mira de un vistazo debajo
del título, y lo que distingue una cifra de otra es **el color, no el peso** —
ámbar el `+` de lo que entra, verde el `-` de lo que se termina, la flecha del
neto del color de su sentido, y lo tuyo sin color, que es lo único de la línea
que habla de ti—.

El rótulo y los separadores van en negritas y **sin color**, que es lo que los
deja detrás de las cifras sin apagarlos: `bold` y `dimColor` se pelean —uno baja
la intensidad y el otro la sube— y cada terminal resuelve ese par a su manera,
así que en el panel **no se usan juntos en ninguna parte**. Por eso la flecha que
no puede moverse **pierde las negritas** en lugar de ganar un apagado: dice lo
mismo quitando peso.

### Lo que le cuesta a la mesa

Una fila, y la mesa la paga: el reparto la cuenta en la cabecera de la sección,
así que la ventana pasa de `1-10/17` a `1-9/17`. Contarla de menos corría la
ventana y la última línea se perdía por debajo del corte sin que nada lo dijera.

En un panel estrecho lo que no cabe se cae **por la derecha y por grupos
enteros** —las dos cifras que se comparan, el neto que resume, lo tuyo—, que es
lo que deja la línea sin un `▏` colgando apuntando a un dato que no está. Donde
no cabe ni la primera cifra no se pinta la fila: ocuparía una fila de la mesa
para no decir nada.

El `✅` se mide como **dos columnas**, que es lo que ocupa en el terminal aunque
para JavaScript sea un carácter. Midiendo por caracteres la fila se pasa de
ancho justo en el panel acoplado, y una fila que envuelve descuadra la ventana
de la mesa entera, que reparte filas contando una por ticket: es el mismo fallo
que ya costó la columna del tipo.

## La carrera de la semana

Al pie de la mesa, justo encima de los mensajes, **los cierres de cada persona
del Team como una carrera**: una sola pista, un animal por persona, y encima de
cada uno su flecha y su cifra.

```
  21   19 18 (Tú)             11         7×2        3
  ▼    ▼  ▼                   ▼          ▼          ▼
🏁🐆╴╴╴🐇╴🐢╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴🚦
```

Cuenta **lo mismo que el marcador**: el mismo tramo de martes a lunes, el
trabajo hoja —subtareas sí, sus padres no— y por asignado al cerrarse.

🔑 **La meta es el trabajo del Team** (desde la 1.9.0), cuando el guion escribe
`meta`: todo lo que el Team tenía que hacer en el tramo, **lo pendiente —sin
asignar incluido— más lo cerrado**. Es la misma meta para todos, y cada animal
avanza con sus cerrados contra ella: delante va quien más cerró, y lo que falta
hasta la 🏁 es lo que le queda al Team. Medido contra la mesa de cada uno no era
parejo —quien tenía 1 abierto y cerró 1 iba al 50 % y en cabeza, por
delante de quien cerró 15 con 33 abiertos—. Lo normal es ir apiñados cerca de la
salida: el Team rara vez despacha en una semana la mitad de lo que tiene.

```
                                              30 22 16 (Tú) 2
                                              ▼  ▼  ▼       ▼
🏁╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴🐆╴🐇╴🐢╴╴🐢╴╴🐢🚦
```

Ahí el que cerró 9 no lleva cifra: no cabía sin pisar la tuya, y la pierde él
antes que su animal. **Nadie desaparece de la pista**: cada corredor deja hueco
para los que le quedan detrás.

Sin `meta` —guiones de la 1.8— la carrera mide la mesa de cada uno, como sigue:

🔑 **La meta era vaciar tu mesa** (1.8.0). Cada animal avanza según lo
que lleva despachado de su carga: **cerrados contra cerrados más abiertos**.
Solo llega a la meta quien deja su mesa vacía. Hasta la 1.7 la meta la marcaba
el líder, y quien corría solo llegaba siempre —16 cerrados con 75 abiertos y en
la meta—, que no es verdad. Encima de cada animal sigue la cifra de
**cerrados**; el avance lo dice la posición, así que quien cerró 3 de 6 va por
delante de quien cerró 16 de 91.

```
  18        3            12                  16 (Tú)       4
  ▼         ▼            ▼                   ▼             ▼
🏁╴🐆╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴🐇╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴🐢╴╴╴╴╴🐢╴╴╴🚦
   18/2 90 %     3/3 50 %   12/20 38 %          16/75 18 %   4/36 10 %
```

El guepardo 🐆 es de quien va más avanzado, la liebre 🐇 del segundo —y de todos
los que empaten ahí— y, del tercero para atrás, tortugas 🐢 (desde la 1.42.0).
**Quien corre solo no lleva guepardo** salvo que haya vaciado su mesa: uno al
18 % del camino diría que va bien. Y quien no cerró nada es tortuga aunque sea el
segundo.

🔑 **Sin nombres, salvo el tuyo.** Es la misma decisión que el marcador: la
comparación motiva y la lista de quién va último señala. Ves a cuánto estás del
líder y cuántos llevas detrás sin que la pista diga quién es nadie. Y no es que
el panel los esconda: **el guion ni los escribe**, así que no están en el
fichero.

🔑 **Con nombres, para quien supervisa** (desde la 1.11.0). Quien administra el
Team necesita saber quién va dónde: a quién apoyar y quién está saturado de
abiertos. Para eso está **«Carrera con nombres»** en `/config` → mi-mesa,
**apagado por defecto**. Encendido, cada cifra lleva las **iniciales de las dos
primeras palabras** del nombre, sin acentos, y un empate lleva las de todos:

```
                               MA 6 AM 5      3 (Tú)      AG·AA 0
                               ▼    ▼         ▼              ▼
🏁╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴╴🐆╴╴╴🐇╴╴╴╴╴╴╴╴🐢╴╴╴╴╴╴╴╴╴╴╴╴╴🐢🚦
```

Las iniciales solo se alargan si coinciden, y solo las que coinciden: con la
inicial de la palabra siguiente —`AML` y `AMG`— y, si ni así, con un número
—`AR` y `AR2`—. Las partículas («de», «del», «la»…) no dan inicial. Si con
iniciales una etiqueta no cabe, vuelve a la cifra sola —`0×2`— antes que
quedarse sin ella.

Hacen falta las dos cosas: que la mesa traiga los nombres y que el ajuste esté
encendido. Apagado, la pista es la de siempre aunque la mesa los traiga, y el
generador del mod solo los escribe con el ajuste encendido.

🔑 **La pista va al revés —meta a la izquierda, salida a la derecha— por los
emojis.** 🐆, 🐇 y 🐢 miran a la izquierda en la fuente de emojis de macOS, y un
terminal no puede voltear un glifo: así corren hacia donde miran. 🏁 marca la
meta y 🚦 la salida.

**Tú vas siempre donde te toca**, y quien te pisa se aparta:

- Los que van **detrás** de ti, y los que **empatan contigo** —como el empate
  con la banca—, retroceden hacia la salida hasta que su cifra deja de pisar la
  tuya.
- Los que van **delante** se apartan hacia la meta: retrocederlos los pondría
  detrás de ti con más cierres, y la carrera mentiría.
- Los demás que empatan entre sí son **un solo animal**, con `7×2`.
- Pegada a la salida, tu etiqueta crece hacia la meta y se lee `(Tú) 0`, para
  que la flecha siga cayendo debajo de la cifra.
- Si alguien no cabe al apartarse, pierde su cifra antes que pisar la tuya.

Ocupa **tres filas** sobre un fondo azul suave, que es lo que la separa de la mesa
y de los mensajes (desde la 1.36.0). Con el tema en `auto` no hay fondo, y en su
lugar van dos rayas, una encima y otra debajo. Las filas las paga la mesa, no los
mensajes. Se queda **fija al fondo** mientras la ventana se desplaza: es el pie de la mesa, no una fila más.
**La mesa manda**: si no le quedan tres filas de tickets, la carrera no se pinta
—entera, nunca a medias—, y tampoco en un panel tan estrecho que la pista no
mida 20 columnas. Los emojis se cuentan a dos columnas, y ninguna fila pasa de
`ancho - 1`.

### Lo que el guion tiene que escribir

Tres líneas más en la sección `## Pulso`:
- **un dorsal por persona**, la tuya incluida y en cualquier orden, con lo que
  cerró en el tramo y lo que le sigue abierto;
- `pendientes`, lo que sigue abierto a tu nombre;
- y `meta`, **el trabajo del Team en el tramo**: todos sus tickets abiertos
  —asignados o no— más los que cerró en el tramo, ya sumados.

```
tuyos: 16
pendientes: 75
meta: 203
carrera: 18/2 16/75 12/20 4/36 3/3
```

La meta cuenta con el mismo criterio que los dorsales —trabajo hoja, sin
padres de subtareas ni épicas— y con el mismo filtro del Team que el resto de la mesa. Los sin asignar
están en la meta y no en la pista: son trabajo del Team que nadie corre todavía.
Si la meta sale más corta que los cierres de alguien, ese alguien se queda en la
🏁; no la pasa.

Los abiertos cuentan con el mismo criterio que los cerrados —asignado, trabajo
hoja, sin épicas— y **todo lo abierto**, no solo lo que está en tu mesa
por un hilo activo: de los demás el guion no sabe qué hilos tienen. Quien tiene
abiertos y no cerró nada también corre, pegado a la salida.

Tu dorsal se encuentra por `tuyos/pendientes`, así que otra persona que cerró lo
mismo que tú no se confunde contigo. Si el guion no te puso, el panel te añade
igual: tu dorsal ya lo dicen esas dos claves.

**Los guiones de la 1.8 siguen valiendo**: sin `meta`, cada uno avanza contra
su propia mesa. **Y los de la 1.7**: `carrera: 21 18 11 7 3`, solo
cerrados, se pinta con la meta en el líder, igual que entonces. Basta con que a
un dorsal le falten los abiertos —o falte `pendientes`— para volver a esa regla:
sin los abiertos de alguien no se puede medir su mesa.

Sin `carrera` o sin `tuyos` no hay carrera, y la mesa se pinta como antes, sin
hueco. Una línea con algo que no sea un número —un nombre— no se lee.

**Los nombres, opcionales** (desde la 1.11.0): una línea `nombres` con uno por
dorsal, **en el mismo orden que `carrera`** y separados por `|`. `Tú` marca
el tuyo, y es mejor que buscarte por cifras: otra persona con tu mismo dorsal
no se confunde contigo.

```
carrera: 6/0 5/8 3/4 0/1 0/2
nombres: Miguel Ángel Canto Poot | Alejandro Magaña López | Tú | Allison González | Alejandro Aguirre Hau
```

Se escribe el nombre completo y el panel saca las iniciales. Si la cuenta no
cuadra con `carrera`, o falta alguno, **no se lee ninguno**: un nombre en el
sitio de otro es peor que ninguno. Sin la línea, la carrera es la de siempre.

Un ejemplo en JavaScript, el del guion del backend de Lanzadera
(`scripts/lib/pulso-de-la-semana.js`). Cada dorsal lleva su nombre hasta el
final, y solo al escribir se separan las dos líneas, así que el orden no se
puede descuadrar:

```js
// `porPersona` y `abiertosPorPersona`: Map<displayName, número>, sin subtareas.
// `yo`: tu displayName de /rest/api/3/myself, ya con trim().
const dorsales = [...new Set([...porPersona.keys(), ...abiertosPorPersona.keys()])]
  .map((n) => ({
    cerrados: porPersona.get(n) ?? 0,
    abiertos: abiertosPorPersona.get(n) ?? 0,
    nombre: n === yo ? 'Tú' : n.replace(/[|\s]+/g, ' '),
  }));
if (tuyos === 0 && pendientes === 0) dorsales.push({ cerrados: 0, abiertos: 0, nombre: 'Tú' });
dorsales.sort((a, b) => b.cerrados - a.cerrados || a.abiertos - b.abiertos || a.nombre.localeCompare(b.nombre));

lineas.push(`carrera: ${dorsales.map((d) => `${d.cerrados}/${d.abiertos}`).join(' ')}`);
// Sin saber cuál eres, ningún nombre: el tuyo correría como el de otra persona.
if (dorsales.filter((d) => d.nombre === 'Tú').length === 1)
  lineas.push(`nombres: ${dorsales.map((d) => d.nombre).join(' | ')}`);
```

Los nombres se escriben **siempre**: si se ven o no lo decide el interruptor de
cada uno en `/config`. Y se quitan los `|` de cada nombre, que son el
separador.

## Regenerar la mesa

El fichero lo escribe el generador del mod o el guion de cada repositorio, y
el panel pinta una **`↻`** en la barra del título, pegada a su borde derecho,
para regenerarlo sin salir de la sesión:

```
 MI MESA v1.15.0 · BACKEND_LANZADERA                ↻
2 tickets · 2 hilos · generada 2026-10-29
```

Va ahí y no en la línea de la fecha —donde estuvo primero— porque dentro de la
barra sale **en negritas y sobre su fondo**, y se encuentra sin buscarlo; en la
línea de abajo quedaba en gris apagado entre dos cifras —esa línea va **en
negritas desde la 1.6.0**, pero el motivo de la barra no era solo el contraste:
dentro de ella el glifo es parte del título—. El glifo lleva el fondo
de la barra porque va como hijo `Text` del botón y no como su `label`: un
`Button` no tiene `inverse` ni `color` propios. Y va `plain`, sin los corchetes
que el terminal le dibuja por su cuenta, que dentro de la barra se ven como un
botón pegado encima del título en vez de parte de él.

Detrás del repositorio, entre paréntesis, va **el nombre de la sesión** (desde
la 1.29.0): el de `/rename` o, si no le pusiste, el que le puso Claude. Cuando no
cabe se recorta, y por debajo de seis columnas no sale: el repositorio es lo que
dice qué mesa es. El motor no da ese nombre a los mods, así que se lee de
`~/.claude/sessions/`, donde Claude Code apunta las sesiones abiertas, al acabar
cada turno y cada 15 s. Es un formato sin documentar: si cambia, la barra se queda
sin nombre y nada más.

Antes de ejecutar nada **pregunta**, con el comando entero delante:

```
¿Regenerar la mesa con «node scripts/qa/listar-mi-mesa.js»?
  Regenerar · Dejarlo
```

Solo «Regenerar» corre el guion; «Dejarlo», el texto libre del *Other* y el
escape dejan todo como estaba. Y en un `-p`, donde no hay nadie a quien
preguntar, no corre: eso es lo que se quiere antes de ejecutar algo que nadie va
a ver.

Mientras corre, el aviso entra en la propia barra —` MI MESA v1.15.0 · BACKEND_LANZADERA
· REGENERANDO… `— y se queda con el sitio del botón: un control que se deja
pulsar y no hace nada se pulsa tres veces. Al acabar, la mesa se relee en el
momento. Si el guion falla, su primera línea de error sale debajo en
rojo y la mesa de antes se queda puesta: lo que falló es la generación, no la
lectura.

**Qué corre la `↻`** se decide solo, en este orden:

1. Lo que se haya puesto en `/config` (**Guion que regenera la mesa**), para el
   repositorio que lo tenga en otro sitio.
2. **El generador del mod**: siempre que el repo tenga `.mi-mesa.json`, y si
   no, cuando `/config` traiga URL y proyecto. Va antes que la cabecera a
   propósito: una copia vieja del guion se sigue nombrando en la cabecera de
   la mesa que escribe, y es justo la que hay que saltarse.
3. La cabecera de `docs/MI-MESA.md` —«🤖 **Generado** por
   `scripts/qa/listar-mi-mesa.js` el …»—: el fichero se autodeclara.
4. La convención: `scripts/qa/listar-mi-mesa.js` o `tool/listar_mi_mesa.dart`.
   Es lo que hace que el botón salga **antes de la primera generación**, que es
   cuando no hay cabecera que leer y cuando más falta hace.

Si no queda ninguna, **no hay botón**: un control que no puede hacer nada sobra.

**Con un `.mi-mesa.json` en el repo nunca se vuelve al guion**, aunque falte
algo. Lo que falte —el fichero de credenciales, el token, la URL— sale en rojo
bajo la cuenta **antes de pulsar**, y la `↻` lo repite en vez de preguntar:
confirmar algo que va a fallar es pulsar dos veces para enterarse. Ese aviso se
recalcula en cada ciclo de 15 s y se va solo al arreglarlo; el rojo de «lo que
falló la última vez» es otro, y lo cambia la siguiente regeneración.

### Se pone al día sola

Si la mesa **es de otro día**, se regenera sola (desde la 1.40.0): al abrir la
sesión, o con **el primer mensaje del día** si la sesión se quedó abierta de ayer.
No pregunta, y la barra del título dice `REGENERANDO…` mientras tanto. La sesión
no espera a Jira.

- **Solo la que ya escribió el generador del mod.** La primera de un repo, y la
  que escribe un guion, siguen pidiendo la `↻`: correr un guion es ejecutar código
  del repo. Una mesa versionada tampoco se toca.
- **Un intento al día por sesión.** Si Jira falla, el error sale en rojo, se queda
  la mesa de antes y no insiste; para reintentar, la `↻`.
- Dentro del mismo día no se regenera: lo que cambie en Jira por la tarde sigue
  necesitando la `↻`, o que Claude use la herramienta `mesa`.
- Se apaga con **«Mesa al día sola»** en `/config` → mi-mesa.

### Que Claude la regenere

La mesa es una foto, y el flujo de trabajo de cada repo pide regenerarla al
crear un ticket, ponerle la etiqueta de un hilo, pasarlo a En curso o
cerrarlo. Claude no puede pulsar la `↻`, así que corría el guion copiado del
repo, y ese guion pisaba la mesa del generador con el formato viejo.

Desde la 1.15.0 el mod le da a Claude la herramienta **`mesa`**
(`mcp__mi-mesa__mesa`): regenera con el generador del mod, **sin diálogo**
—se pide en cada cambio de estado—, y contesta en una frase:

- `Mesa regenerada con el generador de mi-mesa: 12 tickets en 5 hilos…`
- `No se regeneró la mesa: <lo que falta>`, el mismo aviso que sale en rojo.
- En un repo que todavía genera con su guion: `… todavía escribe la mesa con
  su guion… Propónle al usuario pasarlo al generador con la herramienta migrar;
  mientras no lo decida, córrelo tú: node scripts/qa/listar-mi-mesa.js`. La
  herramienta **no** corre el guion —eso es ejecutar código del repo—: se lo
  deja a Claude, con su permiso de siempre.

En el flujo de trabajo del repo basta con cambiar «corre
`node scripts/qa/listar-mi-mesa.js`» por «regenera la mesa con la herramienta
`mesa` de mi-mesa».

### Migrar un repo que usa su guion

Actualizar el mod no cambia nada en un repo cuya mesa escribe un guion copiado
(`scripts/qa/listar-mi-mesa.js`, `tool/listar_mi_mesa.dart`): mientras no tenga
`.mi-mesa.json`, la `↻` y Claude siguen corriendo ese guion, que no se
actualiza con el mod y no tiene el árbol de subtareas. Desde la 1.17.0 el
panel lo dice en una línea apagada —`La escribe scripts/qa/listar-mi-mesa.js,
sin árbol: pídele a Claude «migra la mesa»`— y basta con eso: **pídele a
Claude «migra la mesa»**.

Claude usa la herramienta **`migrar`** (`mcp__mi-mesa__migrar`), que:

1. **Propone el `.mi-mesa.json`** con lo que averigua sin preguntar: los
   proyectos, por las claves de la mesa de ahora; el sitio, por su cabecera, por
   el fichero de credenciales o por `/config` —el primero en que Jira deja leer
   el proyecto: con dos cuentas, el de `/config` puede ser el Jira de otra
   empresa—; el Team, pidiéndole a Jira el de tus tickets abiertos, que es
   el UUID de verdad —si salen varios, dice cuál eligió—; y el fichero de
   credenciales: primero el que leía tu guion —un `.env` de jira-lite, un
   `jira.env`, lo que nombre su código; se lee como texto, sin ejecutarlo—, y si
   no, un `~/.config/*/jira.env` con la URL de ese sitio.
2. **Comprueba que el generador podría escribir la mesa** —URL, correo,
   token y que Jira deja leer cada proyecto con ellos— **antes de preguntar**. Si falta algo, no escribe nada y le dice a
   Claude qué falta y dónde ponerlo: tu guion sigue escribiendo la mesa hasta
   que esté. (En la 1.17.0 escribía el fichero igual, y quien no tenía token en
   `/config` se quedaba sin poder regenerar.)
3. **Te lo enseña en un diálogo**, con avisos si propone más de tres proyectos
   sacados de la mesa —el guion viejo listaba todos— o varios Teams. Solo si
   dices que sí lo escribe y regenera la mesa con el generador del mod.
4. **Le devuelve a Claude lo que queda**, que es distinto en cada repo: versionar
   el fichero, cambiar en `CLAUDE.md`, los docs del flujo o los hooks de
   `.claude/settings*.json` lo que mande correr el guion, y que el guion no
   pise la mesa (borrarlo, o que no escriba si existe `.mi-mesa.json`). Eso lo
   hace Claude en una rama y con tu visto bueno; el mod no toca ficheros
   versionados del repo más allá del `.mi-mesa.json` que aceptaste.

Si el proyecto o el Team que propone no son, díselo a Claude: los pasa a la
herramienta y mandan sobre lo deducido. No migra nada solo al abrir sesión: el
`.mi-mesa.json` es un fichero versionado de tu repo, y el Team deducido puede
no ser el que quieres.

### Lo que el botón no ejecuta

La ruta sale de un fichero **versionado**, así que quien pueda commitear
`docs/MI-MESA.md` elegiría lo que corre al pulsar. Por eso no se ejecuta lo que
diga la cabecera, sino lo que pasa un filtro cerrado (`comandoDe`):

- `argv` y **nunca** `sh -c`: no hay shell que interprete nada.
- El **intérprete lo pone la extensión**, no el fichero: `.js` → `node`,
  `.dart` → `dart run`. Un `.sh`, un `.py` o algo sin extensión no se ejecutan.
- Ruta **relativa**, sin `..` y sin caracteres raros: una absoluta apunta a
  cualquier sitio de la máquina.
- Tiene que **existir** en disco, y se corre con `cwd` en la raíz del repo y un
  minuto de tope.

Lo peor que puede pasar al pulsar es que corra un guion del propio repositorio,
que es el que ya se corre a mano —y antes de eso hay que decir que sí—.

### Lo que el mod no toca

Lo que lee y escribe sale en parte de ficheros que **cualquiera puede
commitear**, así que el mod se cuida de ellos (1.15.0):

- **Ningún enlace simbólico que salga del repo.** `NOTAS.md`, `docs/MI-MESA.md`
  y `.mi-mesa.json` no se leen ni se escriben si son un enlace o si, siguiendo
  los de sus carpetas, caen fuera de la raíz del repo. Un `NOTAS.md` enlazado
  al `jira.env` pintaría el token en el post-it.
- **Credenciales solo en tu carpeta personal**: `~/…`, sin `..`, un fichero
  normal de menos de 16 KB y fuera del repo. Se lee como texto.
- **El token solo a la URL que viene con él**, y una URL solo con un host
  limpio: `https://acme.atlassian.net@otro.example` no vale ni para generar ni
  para abrir tickets. Desde la 1.17.1, una URL de Atlassian copiada del
  navegador (`https://acme.atlassian.net/jira/…`) se reduce a su sitio.
- **Una mesa versionada no se reescribe**: si el repo ya tiene
  `docs/MI-MESA.md` en git, la `↻` lo dice en vez de meter tu mesa en el diff.
- **Un Jira que no contesta** corta a los 60 s, como el guion, y deja la mesa
  de antes.
- **El título de un ticket que va a Claude** con el ▶️ va entre comillas: ver
  [Abrir y arrancar un ticket](#abrir-y-arrancar-un-ticket).

## El generador del mod

Los guiones `listar-mi-mesa` viven **copiados** en cada repositorio, así que
actualizar el mod desde el marketplace no les llega: quien tenía una copia de
antes del pulso se quedaba sin marcador ni carrera, y el panel no decía por
qué. Desde la 1.10.0 el mod trae su propio generador, y cada versión nueva lo
trae puesto.

Se activa con un [`.mi-mesa.json` en el repo](#configurar-el-repo-una-vez) o
en `/config` → **mi-mesa**:

| Campo | Qué poner |
| --- | --- |
| **Jira: URL** | `https://<instancia>.atlassian.net` |
| **Jira: correo** | el de tu cuenta de Jira |
| **Jira: API token** | uno de id.atlassian.com → Seguridad → API tokens. Es un campo **sensible**: se guarda en el almacenamiento seguro, no en `settings.json` |
| **Jira: proyectos** | la clave, p. ej. `ABC`, o **varias separadas por comas** —`LAN, PAG, NOT`— si el repo abarca varios espacios de Jira |
| **Jira: proyectos en pausa** | opcional, claves de la lista de arriba que no se consultan mientras tanto |
| **Jira: Team (UUID)** | opcional. El UUID que sale en la URL de la página del Team. Vacío: el proyecto entero |
| **Jira: etiquetas que no son hilo** | opcional, separadas por comas: áreas o componentes que no son un hilo de trabajo |

Con URL y proyecto —de `/config`, o del `.mi-mesa.json` y el fichero de credenciales—, la `↻` pregunta con lo que va a hacer delante
—«¿Regenerar la mesa con el generador de mi-mesa (instancia · ABC)?»—, pide a
Jira, escribe `docs/MI-MESA.md` y lo apunta en `.git/info/exclude`, porque la
mesa es por persona. Si Jira falla —el token, la URL, un Team que no existe—,
el error sale en rojo y **la mesa de antes se queda**.

### Configurar el repo una vez

Desde la 1.15.0 lo que es **del repositorio** va en un `.mi-mesa.json`
versionado en su raíz, y lo que es **de cada persona** sale del fichero de
credenciales que ya tenga:

```json
{
  "proyectos": ["LAN"],
  "team": "7d62bf4c-0211-44f8-8533-7c8f50da0fb6",
  "etiquetasNoHilo": ["backend"],
  "credenciales": "~/.config/lanzadera/jira.env"
}
```

| Clave | Qué es |
| --- | --- |
| `proyectos` | las claves de Jira, en lista o separadas por comas |
| `team` | el UUID del Team; `""` es el proyecto entero |
| `semanaAbre` | el día que abre la semana del pulso, por su nombre (`"lunes"`); sin él, el martes (desde la 1.20.0) |
| `etiqueta` | la etiqueta que hace de equipo: la mesa, los abiertos y el pulso se quedan con lo que la lleva, y no forma hilo (desde la 1.20.0) |
| `etiquetasNoHilo` | las que no agrupan: se suman a las de `/config`, y la mesa las nombra al pie (desde la 1.44.0) |
| `credenciales` | el fichero con `JIRA_URL`, `JIRA_EMAIL` y `JIRA_TOKEN` (o `JIRA_API_TOKEN`), en tu carpeta personal: `~/…` |
| `jira` | el sitio de Jira del repo, `https://<sitio>.atlassian.net`; manda sobre la URL de `/config` y la del fichero (desde la 1.16.0) |

**Un espacio sin Teams, con una etiqueta por repo** (desde la 1.20.0). Hay
espacios de Jira con un solo Team —o ninguno— en los que lo que separa la mesa
de un repo de la de otro es una **etiqueta** que se pone al crear cada ticket
(`ibaker-movil` la app, `ibaker-graphql` el backend). Filtrar por Team dejaría
las dos mesas iguales; con `"etiqueta"` el censo entero lleva
`AND labels = "…"`, igual que lleva el Team:

```json
{ "proyectos": ["IB"], "team": "", "etiqueta": "ibaker-movil" }
```

La etiqueta no forma hilo —la llevan todos los tickets del repo, y como hilo
los juntaría en uno— ni sale con `+`. Va **tal como se escribe en Jira**, sin
espacios ni comillas, y una que no tiene ningún abierto es un error y no una
mesa vacía, como un UUID de Team mal copiado. Un ticket sin la etiqueta **no
sale en la mesa de ningún repo**: es la convención de quien la usa ponerla al
crear.

Con eso, quien ya tiene su `jira.env` instala el mod, pulsa la `↻` y tiene su
mesa. **Lo del repo manda sobre `/config`**, que es uno para todos los repos:
con el proyecto en `/config`, el de un repo se colaba en otro. La pausa y la
carrera con nombres siguen en `/config`, que son de cada persona.

**El fichero de credenciales se lee como texto**: tres variables, con o sin
`export` y con o sin comillas. No se ejecuta con `source` ni se expande
`$ALGO`. **Si el repo lo nombra y trae token, manda el fichero** (desde la
1.19.1): su token, su correo y su URL. Si no trae token, manda `/config`, y
del fichero solo se toma el correo si `/config` no lo trae.

**Dos cuentas de Atlassian** —una por empresa, con tokens distintos— se
resuelven así: el token de una en `/config`, y cada repo de la otra con su
`"credenciales"` apuntando a un `~/.config/<empresa>/jira.env` de esa cuenta.
Hasta la 1.19.0 mandaba `/config`, y esos repos salían con un 401.

🔑 **Con `.mi-mesa.json`, deja vacíos en `/config` el proyecto y el Team.**
`/config` es uno para todos tus repos: un Team de backend puesto ahí se cuela
en cualquier repo que todavía no tenga su `.mi-mesa.json`, y la mesa sale con
los tickets de otro equipo. El fichero va **en la raíz** del repo; si el mod
encuentra uno más abajo —`scripts/qa/.mi-mesa.json`—, lo dice en rojo en vez
de generar con lo de `/config`.

**Un repo en otro sitio de Jira, con la misma cuenta.** El token es de tu
cuenta de Atlassian, no de un sitio: la misma cuenta entra en tu espacio y en
los que te invitan. Lo que cambia de un repo a otro es el **sitio**, y eso es
del repo, como el proyecto:

```json
{ "proyectos": ["TL"], "team": "", "jira": "https://rbsistemas.atlassian.net" }
```

Con eso, el correo y el token de `/config` van a ese sitio en ese repo, y a
la URL de `/config` en los demás. El `"team": ""` evita que un Team de
`/config` filtre un proyecto que no lo tiene.

🔴 **El repo no puede mandar tu token fuera de Atlassian.** La ruta de las
credenciales y el sitio los elige un fichero versionado, así que quien pueda
commitear los elige. Por eso `jira` solo admite `https://<sitio>.atlassian.net`
—sin `http` ni otro puerto; lo que vaya detrás del sitio, como en la URL del
navegador, se quita—: mandar el token a otro sitio de Atlassian
es mandárselo a quien lo emitió. Cualquier otra cosa se dice en rojo y no se
genera. Sin `jira`, el token de `/config` va a la URL de `/config`, y el del
fichero a la `JIRA_URL` de ese mismo fichero —o a la de `/config` si el
fichero no trae—. Que el fichero mande sobre `/config` no cambia esto: el
token de `/config` no viaja nunca a la URL del fichero.

Lo que falte se dice en rojo, antes de pulsar, con el sitio en que mirar:
`No encuentro ~/.config/lanzadera/jira.env, que nombra .mi-mesa.json`,
`Falta el token de Jira: JIRA_TOKEN en ~/.config/lanzadera/jira.env, o en
/plugin → mi-mesa → Configure`. Un `.mi-mesa.json` que no es JSON también, y
el diálogo de la `↻` dice si el proyecto sale de `/config` porque el repo no
tiene `.mi-mesa.json`.

⚠️ **El token de `/config` no sale en `/config`**: es un campo sensible y la
pantalla no lista esos. Se pone en `/plugin` → **Installed** → mi-mesa →
**Configure**, o con `/plugin configure mi-mesa@rbsistemas` —`mi-mesa@inline`
si el mod está cargado desde su carpeta—.

### Varios proyectos, y los que están en pausa

Desde la 1.12.0 caben **varios proyectos**, para el repositorio de
microservicios que en Jira tiene un espacio por servicio. Se consultan juntos
—`project in ("LAN", "PAG", "NOT")`— y la mesa, el pulso y la carrera son de
todos ellos a la vez.

🔑 **Los hilos siguen siendo las etiquetas, no los proyectos.** Un hilo es un
tema de trabajo y cruza servicios: el hilo `sesiones` junta la autenticación,
el reinicio de contraseña y los refresh tokens aunque cada uno viva en su
espacio. La clave de cada ticket ya dice de qué servicio es.

Un proyecto **en pausa** sigue en la lista y no se consulta: ni llena tu mesa
ni cuenta en el pulso. Fuera del pulso también, y no solo de la mesa, porque
sus abiertos engordarían la meta de la carrera con trabajo que nadie va a tocar
esa semana. Para reanudarlo basta con quitarlo de «en pausa», sin volver a
escribir la clave. La mesa los cuenta al pie, en «Lo que NO está aquí», para
que un servicio pausado no se olvide en silencio.

### No me sale el pulso

| Lo que ves | Por qué | Qué hacer |
| --- | --- | --- |
| `Sin pulso: pon el Jira en .mi-mesa.json o en /config…` | la `↻` corre el guion del repo, y es una copia de antes del pulso | un `.mi-mesa.json` en la raíz del repo, o tu Jira en `/config` → mi-mesa |
| lo mismo, con el Jira ya puesto | «Guion que regenera la mesa» tiene algo escrito, y ese campo manda sobre el generador del mod | déjalo vacío |
| `Sin pulso: pulsa la ↻ para generarlo con tu Jira` | el Jira está puesto, pero la mesa es de antes: la escribió un guion, o nadie ha pulsado la `↻` todavía; la mesa no se genera sola al abrir la sesión | pulsa la `↻` |
| `Sin pulso: …` en color de aviso | el generador del mod escribió la mesa, pero el pulso falló, y ese es el motivo | lo que diga: el token, un ticket sin tipo, Jira caído |

Desde la 1.12.1 el panel enseña **siempre** por qué falta el pulso: el motivo
que el generador del mod deja al pie de la mesa —antes solo estaba en el
fichero, que no abre nadie— o, con el Jira puesto y una mesa de antes, que
falta pulsar la `↻`.

Mientras la mesa no traiga pulso y no esté puesto el Jira, el panel lo dice en
una línea apagada bajo la cuenta: `Sin pulso: pon el Jira en .mi-mesa.json o en /config
y pulsa la ↻`.

**Lo decide por estructura, no por nombre**, porque lo usan equipos con su
propia instancia y en su idioma: lo hecho es `statusCategory`, la subtarea es
`issuetype.subtask`, la épica es `hierarchyLevel` y el campo Team se busca por
su tipo (`atlassian-team`) y no por un `customfield_10001` que es de una
instancia. Los nombres solo eligen el emoji del tipo y la prioridad corta, que
es lo único que puede fallar sin mentir: sale `❔`.

Qué escribe:

- **La mesa**: lo abierto que tienes asignado o creaste, sin épicas, agrupado
  por etiqueta. Cada ticket va una vez, en su hilo más grande, y los otros
  salen con `+`. Las subtareas van debajo de su padre y en su hilo, y el
  padre que no es tuyo se pide aparte, por clave, para dar contexto (ver
  [Historias y sus subtareas](#historias-y-sus-subtareas)). Lo que no tiene etiqueta va a `sin hilo`, y las etiquetas que
  empiezan por `bloqueado` o `blocked` marcan `🚧` en vez de hacer hilo. También
  lo marcan los enlaces: ver [Los bloqueados](#los-bloqueados).
- **El pulso y la carrera**, con el contrato de arriba y las mismas cuentas
  que el guion de backend. Contra la misma instancia, el mismo proyecto y el
  mismo Team, salen las mismas cifras.
- **Lo que NO está aquí**: tus épicas y los abiertos sin asignar, contados, y
  **qué etiquetas no hacen hilo** (desde la 1.44.0): las de bloqueo, siempre, y
  las apagadas —vengan del `.mi-mesa.json`, de `/config` o de la etiqueta del
  censo—, **nombradas una a una** y con el contraejemplo de un marcador que sí
  hace hilo. El repositorio que
  no ha apagado ninguna lo lee dicho así, porque ahí una etiqueta de área como
  `backend` sí hace hilo y nada más lo delata.

Lo que **no** hace, a propósito: la ventana de 14 días de actividad y los hilos
«dormidos» del guion de backend. La mesa del mod lista todo lo abierto tuyo.
Solo habla con **Jira Cloud** (API v3, `search/jql`).

## Abrir y arrancar un ticket

**La clave abre el ticket.** Con «Jira: URL» puesta en `/config` (basta la
URL, no hace falta el resto del generador), cada clave de la mesa es un botón
que abre `https://<instancia>.atlassian.net/browse/LAN-2754` en el navegador.
Es un botón y no un hipervínculo OSC 8 porque ese solo se pulsa en los
terminales que lo entienden, y Terminal.app no es uno de ellos con seguridad.
Sin URL la clave queda como texto y nada más cambia.

**La instancia es la de la mesa** (desde la 1.14.0). «Jira: URL» de `/config`
es una para todos los repositorios, y no todos van contra la misma instancia.
Por eso la mesa puede declarar la suya en la **cabecera** —lo de antes del
primer `##`—, junto a la línea de «Generado por»:

```markdown
> 🤖 **Generado** por `scripts/qa/listar-mi-mesa.js` el 2026-11-27, para …
> Jira: https://<instancia>.atlassian.net
```

Si la trae, manda sobre `/config`; si no, vale la de `/config`; sin ninguna, la
clave es texto. Se lee solo en la cabecera, porque un `Jira:` citado en un hilo
no es la instancia de nada, y solo `https://`, recortada a su origen. La escribe
el guion de cada repositorio, que es quien sabe a qué instancia pregunta, igual
que sabe el tramo de la semana; el generador del mod la escribe ya. La mesa que
no la trae se pinta como siempre.

La orden que abre el navegador depende del sistema que dice el motor
(`$.session.machine()`, desde la 1.13.1):

| Sistema | Orden, en el orden en que se prueba |
| --- | --- |
| macOS | `open` |
| Windows | `rundll32.exe url.dll,FileProtocolHandler` |
| WSL | `wslview` → `rundll32.exe` de Windows (por el PATH o por `/mnt/c`) → `xdg-open` |
| Linux | `xdg-open` |

Vale la primera que sale con 0. ⚠️ En Windows **no** se usa `cmd /c start "" url`:
depende de que el `""` del título llegue intacto a `cmd` y de que la URL no
traiga `&`, `^` ni `|`, mientras que `rundll32` abre con el navegador
predeterminado sin pasar por `cmd`. Tampoco `explorer.exe`, que abre pero sale
con 1, y el panel diría que falló. Si ninguna orden funciona, la dirección se
copia al portapapeles y el aviso lo dice.

**El ▶️ lo arranca.** Está pegado al borde derecho de cada ticket (desde la
1.21.0 es el emoji; antes, el `▷` de texto, que al lado del ojo se perdía). Un
emoji lleva sus propios colores, así que no se apaga ni se enciende como la
`×` de las notas. Al pulsarlo sale
el mismo diálogo que la `↻`:

```
¿Arrancar LAN-2754? Se enviará «arranca LAN-2754». Para añadirle algo, escríbelo.
  1. Arrancar
  2. Explicar de qué va
  3. Dejarlo
  4. (texto libre)
```

- **Arrancar** envía la frase tal cual.
- **Explicar de qué va** (desde la 1.33.0) no arranca nada: le pide a Claude que
  te cuente qué pide el ticket, por qué y qué tocaría, sin cambiar nada. La 👉,
  si la tenía, se queda.
- **Lo que escribas** se pega al final de la frase, sin sustituirla:
  `arranca LAN-2754 según docs/FLUJO.md previa revisión del ticket` + `y ojo
  que staging cambió`.
- **Dejarlo** o escape no envían nada.

Se envía directamente, sin dejarla en el prompt para que pulses Enter, porque
el diálogo ya confirma y la casilla libre ya sirve para retocarla. Llega como
tuya (`asUser`): el modelo la lee como una orden tuya y no como un mensaje
del mod. Si Claude está a media respuesta, el motor la pone en cola hasta que
termine.

**La frase** sale de «Frase para arrancar un ticket» en `/config`. `{clave}` es
la clave del ticket y `{titulo}` su resumen, **entre comillas** —`«Migrar
pagos a Stripe»`—, en una línea y con tope de 120 columnas. El título lo
escribe quien crea el ticket y la frase le llega a Claude como tuya: entre
comillas se lee como el nombre del ticket, no como una orden más. Vacío vale `arranca {clave}`,
que sirve a cualquier equipo, tenga o no un fichero de flujo. Una frase sin
`{clave}` lleva la clave al final, porque una orden que no dice qué ticket
arrancar no arranca ninguno.

**El `👁️` enseña el título entero** (desde la 1.21.0). Va a la izquierda del
▶️, apagado mientras está cerrado y en negritas mientras está abierto. La línea del ticket se recorta al ancho del panel, y un
título largo se queda en `La mesa no afirma dónde están los sin etiq…`: al
pulsar el `👁️`, el título completo sale debajo de la fila, envuelto y en cian,
y el ojo se queda encendido. Otra pulsación lo cierra; abrir el de otro ticket
cierra el anterior. Las filas del título son filas de la mesa: la ventana las
cuenta y se desplaza por ellas. Va también en los padres ajenos, que no se
arrancan pero sí se leen.

El generador del mod escribe el resumen entero en la mesa (hasta 255
caracteres, el tope de Jira; antes lo cortaba a 58). Una mesa que escribe el
guion propio de un repo trae lo que ese guion escriba: si corta, el `👁️` enseña
el título cortado.

La línea del ticket cede siete columnas para el `👁️ ▶️` (los dos son emojis y ocupan dos cada uno) y se rellena hasta
ellos, así que los botones quedan siempre en el mismo sitio y ninguna fila pasa
de `ancho - 1`.

## El PR de la rama

Debajo del título sale el PR de la rama en la que estás (desde la 1.32.0), y
pulsar la línea lo abre en el navegador:

```
 PR #43 · abierto · ✗ 1 de 5 checks · 2 en curso
```

- **El estado** es `abierto`, `borrador`, `fusionado` o `cerrado`.
- **Los checks** los clasifica `gh pr checks`: uno saltado cuenta como que pasa y
  uno cancelado, como que falla. `✓ 5 checks` es que pasan todos; `sin checks`,
  que el PR no tiene; y si no se pudieron leer, esa parte no sale.

**El panel no espera a GitHub**: `gh` corre en segundo plano, sin apilar
consultas, y la línea aparece cuando contesta. Se le pregunta una vez por minuto,
al acabar cada turno y con `/mi-mesa`. La rama se mira cada 15 s, y al cambiarla
se quita el PR de la anterior sin esperar a la red. No gasta tokens: no pasa por
Claude.

Sin PR, con el HEAD suelto, sin `gh` o sin sesión en GitHub **no hay línea**, ni
hueco, ni error. Si la red falla se queda lo último que se leyó de esa rama, que
puede estar atrasado.

## El PR de cada ticket

Si un ticket de tu mesa tiene un PR abierto en este repositorio, su fila lo dice
a la izquierda del `👁️` (desde la 1.35.0), y pulsarlo lo abre en el navegador:

| Marca | Qué pasa |
| --- | --- |
| `PR✗` | falla algún check, o se canceló |
| `PR!` | en la revisión pidieron cambios |
| `PR·` | es un borrador |
| `PR●` | hay checks en curso |
| `PR✓` | pasan todos los checks |
| `PR` | no tiene checks |

Sale una sola, la primera de la tabla que se cumpla: un borrador con checks que
fallan es `PR✗`. `PR✓` habla de los checks, no de que esté aprobado.

- **Qué PR es de qué ticket** lo dice la clave en el nombre de la rama o, si no
  está, en el título del PR. Con varios PR en un ticket sale el que más urge, y
  los borradores, los últimos.
- **Son los de todo el repositorio**, no solo los tuyos, para que sirva también en
  supervisión. Se miran los 50 abiertos más recientes.
- **Es una sola consulta a `gh`**, en segundo plano, como mucho una por minuto, al
  acabar cada turno y con `/mi-mesa`. Sin red se queda lo último leído.

La marca le quita cuatro columnas al resumen de su fila, no a las demás.

## Los bloqueados

Un ticket lleva `🚧` si tiene una etiqueta que empieza por `bloqueado` o
`blocked`, o si un enlace de Jira dice que lo bloquea otro **sin terminar**
(desde la 1.43.0). En ese caso la fila dice cuál, y cuántos más:

```
🚧 📖 LAN-2771 ALTA Reintentar el cobro fallido… ⛔LAN-2763+1 👁️ ▶️
```

- **El `👁️` los nombra todos**, debajo del título. En un panel estrecho la fila
  solo lleva el `🚧`.
- **Solo cuenta «is blocked by»**, leído desde el ticket: ni «blocks» ni «relates
  to». Vale también en español, o con el tipo `Blocks` de fábrica en otro idioma.
- **Terminado es la categoría de estado**, no el nombre, y la trae el propio
  enlace: quien bloquea puede ser de otro repo y no estar en la mesa.
- **Al cerrarse el último bloqueo**, la marca se va al regenerar la mesa.
- **En curso y bloqueado gana el `🚧`** al `▶`: lo que hay que ver es que está
  atascado. Si lleva una semana parado, lo sigue diciendo en ámbar.
- **No se hereda**: si está bloqueada la historia, sus subtareas no llevan la marca.

En el fichero es la primera columna de la cola, `⛔LAN-2763,LAN-2780`, entre el
resumen y el `[hechas/total]`. La escribe el generador del mod; la mesa que no la
trae se pinta como siempre.

## Los tickets estancados

Un ticket **en curso que lleva una semana o más sin moverse** lo dice en su fila,
en ámbar, a la izquierda de su PR y del `👁️` (desde la 1.37.0):

```
▶ ✅ LAN-2771 med  Reintentar el cobro fallido…  12d 👁️ ▶️
```

- **Moverse** es cualquier cambio en Jira, también un comentario: es la fecha de
  «Actualizado» del ticket. Los commits y los PR no cuentan, salvo que tu Jira
  lo actualice con ellos.
- **Los que tienen subtareas no lo llevan.** Una historia se mueve por ellas, y
  Jira no le cambia la fecha: saldría parada con gente trabajando debajo. Cada
  subtarea en curso lleva la suya.
- **Los días son hasta que se generó la mesa**, no hasta hoy: de lo que pasó
  después el fichero no sabe nada. Para ponerlos al día, la `↻`.
- Son días naturales, y el límite está en `DIAS_ESTANCADO`, en `hooks/parse.ts`.

En el fichero es una columna opcional de la cola, `~AAAA-MM-DD`, entre el
`↑PADRE` y los `+hilos`. La escribe el generador del mod; la mesa que no la trae
se pinta como siempre.

### Los que llevan mucho sin empezar

Un ticket **sin empezar que se creó hace noventa días o más** lo dice en el mismo
sitio, pero apagado (desde la 1.38.0):

```
· ✅ LAN-1899 med  Configurar por ciudad los parámetros…  104d 👁️ ▶️
```

- **Cuenta desde que se creó**, no desde su último cambio: que le pongan una
  etiqueta no acorta la espera. Si se empezó y volvió a la cola, también.
- **Con alguna subtarea empezada o hecha no sale**, porque ya está en marcha por
  debajo.
- Va apagado porque suelen ser muchos más, y en ámbar taparían a los que están a
  medias. El límite es `DIAS_ESPERANDO`, en `hooks/parse.ts`: con treinta días lo
  llevaba casi toda la mesa.

En el fichero es `*AAAA-MM-DD`, en el sitio del `~`: una línea lleva uno u otro.

### Limpiar los viejos

Pulsar esos días en gris, en un ticket tuyo, pregunta qué hacer con él (desde la
1.41.0):

```
LAN-1899 «Configurar por ciudad los parámetros…» lleva 104 días sin empezar. ¿Qué hacemos?
  Analizarlo · Sigue valiendo · Abrirlo en Jira · Dejarlo
```

- **Analizarlo** le pide a Claude que diga de qué va y que compruebe, en el
  código, en git y en los demás tickets, si sigue vigente, si caducó, si ya no
  tiene caso o si ya se hizo en otro. Acaba con un veredicto y no cambia nada.
- **Cerrarlo en Jira** ocupa el sitio de *Analizarlo* **cuando ya se analizó**: al
  volver a pulsar los días. Un ticket viejo puede seguir haciendo falta, y por los
  días no se sabe. Pregunta otra vez, con el título que tiene ahora en Jira y los
  estados de hecho de su flujo, para que elijas. Al acabar, la mesa se regenera.
- **Sigue valiendo** le quita los días durante noventa. Después vuelven, con la
  cuenta entera. Se guarda en tu equipo (`$.store`), no en Jira ni en el repo.
- **Abrirlo en Jira** lo abre y vuelve a preguntar por el mismo.

**`/mi-mesa viejos`** hace lo mismo por tandas: la primera vez ofrece analizar los
cinco más viejos en una sola petición, y la segunda los repasa uno a uno para
decidir. Se para con *Parar aquí* o con escape, y lo ya decidido se queda. Qué se
analizó se olvida al limpiar el contexto, que es donde estaba el veredicto.

El análisis **sí gasta tokens**: Claude lee Jira y el código. Para leer Jira
necesita su propia herramienta, que este mod no trae; sin ella lo dirá.

⚠️ **Cerrar es lo único que el mod escribe en Jira**, y lo ve tu equipo. No cierra:

- sin que elijas el estado: escape, *No cerrarlo* u otro texto lo dejan como está;
- uno que ya se empezó o se cerró desde que se generó la mesa;
- uno cuyo flujo pide rellenar algo, como una resolución: ese, en Jira;
- los de otra persona ni los que no tienen dueño: sus días no se pulsan.

Las subtareas abiertas no se tocan, y el diálogo dice cuántas hay. Lo que cierres
cuenta en el pulso de la semana y en la carrera, como cualquier otro cierre.

## El ticket en el que estás

Si el nombre de la rama lleva la clave de un ticket de tu mesa, su fila sale en
negritas sobre fondo verde (desde la 1.34.0). Vale en cualquier sitio de la rama
y en minúsculas: `LAN-2754-login`, `feat/lan-2754_login`. Si lleva varias, se
resalta la primera.

Se mira con `git`, cada 15 s y al acabar cada turno, sin red y sin que haga falta
un PR. En `main`, o en una rama sin clave, no se resalta nada. La mesa no se
desplaza sola hasta la fila: si queda fuera de la vista, búscala con la rueda o
con `🔍`.

## Fijar un hilo

Para atender un solo hilo sin que se pierda entre los demás (desde la 1.45.0),
**pulsa el pin** de su derecha, `⚲`, o su rótulo. El pin pasa a 📌 rojo, el hilo
sube al principio y los otros se quedan en una línea:

```
firma-digital (4)                                             📌
▶ 📖 LAN-2750 ALTA Login con firma digital 2/4             👁️ ▶️
  └ ▶ LAN-2763 med  Validar la firma del certificado       👁️ ▶️
· 🐞 LAN-2791 med  Firma caducada            de sesiones   👁️ ▶️

▸ sesiones (7)                                                ⚲
▸ pagos (3) · 1 PR falla                                      ⚲
```

- **Trae lo que está en otros hilos.** El generador pone cada ticket una sola vez,
  en su hilo más grande, y lo demás lo apunta en el fichero como `+hilo`. Los que
  llevan el fijado suben también, con su historia y sus subtareas. En un panel de
  60 columnas o más, la fila dice de qué hilo vienen.
- **Pulsar uno plegado lo abre** para mirarlo, sin cambiar el fijado. Su pin fija ese.
- **Pulsar el 📌 rojo** lo suelta y devuelve la mesa a su orden. También con el teclado:
  `/mi-mesa hilo firma` fija el que se llame así o lo contenga, y
  `/mi-mesa hilo` a secas lo suelta.
- **`🎯 ¿Qué toca ahora?`** propone primero los suyos y después el resto. Si toca uno
  de un hilo plegado, lo abre.
- **El buscador** mira en toda la mesa, también en lo plegado.
- **Se recuerda** como `"hilo"` en `.mi-mesa.local.json`: es tuyo y de ese repo, y
  sobrevive a limpiar el contexto. Lo que abriste para mirar, no.
- **Si se queda sin tickets**, se suelta solo y lo dice un aviso.

El pin apagado es un glifo de texto y no el 📌 en gris: el terminal no apaga un
emoji, y con el 📌 en todos parecía que todos estaban fijados.

Los demás se pliegan y no se difuminan porque el gris ya quiere decir «sin
empezar», y difuminados seguirían ocupando sus filas.

## Buscar un ticket

Debajo del título hay una casilla, `🔍 Buscar` (desde la 1.25.0), siempre a
la vista en su propia línea. Un clic en ella y filtra la mesa por la clave
mientras escribes: vale el número a secas (`2669`), la clave (`LAN-2669`) o sin
guion (`lan2669`). Los tickets que casan conservan el rótulo de su hilo, y la
cuenta dice cuántos son: `1 de 12 tickets · «2669»`.

**Esc** devuelve el teclado al prompt y deja el filtro puesto; la `×` del borde
lo quita y vuelve la mesa entera. Lo que tuvieras a medias en el prompt no se toca.

Busca **solo en tu mesa**, por clave y no por título. Si no está, el panel lo
dice y, con la URL de Jira puesta, ofrece `Abrir LAN-2669 en Jira`; con el
número a secas y varios proyectos en la mesa, una línea por proyecto.

## ¿Qué toca ahora?

El botón **`🎯 ¿Qué toca ahora?`**, encima de la cuenta (desde la 1.39.0),
propone **uno** de tus tickets, lo marca con el 👉, lleva la mesa hasta él y dice
por qué:

```
👉 LAN-2771 · a medias, 12 días parado · ¿otro?
```

Pulsarlo otra vez propone el siguiente, y al acabar la lista vuelve a empezar. El
orden es fijo.

Con un [hilo fijado](#fijar-un-hilo), los de ese hilo van antes que los demás. Dentro
de cada grupo:

1. Los que tienen **el PR en rojo**, y luego los que tienen **cambios pedidos**.
2. **Lo que está a medias**, del que lleva más tiempo parado al que menos.
3. **Lo que está sin empezar**, por prioridad y, a igual prioridad, del más viejo
   al más nuevo.

- **No propone** los de otra persona ni los que no tienen dueño, los bloqueados
  (`🚧`), ni una historia con subtareas por hacer, salvo que falle su propio PR.
- **No arranca nada**, no toca Jira y no gasta tokens: son reglas, no una pregunta
  a Claude. Para arrancarlo, su ▶️.
- Los días salen de la mesa, así que la propuesta vale lo que tenga de reciente.
  Sin las fechas —un guion propio— manda el orden de la mesa, y sin `gh` no hay
  primer grupo.
- **No sale** sin nada tuyo que proponer, con una búsqueda puesta, ni en un panel
  de menos de 24 filas.

## El ticket que sigue

Cuando Claude acaba una tarea y propone qué ticket seguir, lo marca en el panel
con la herramienta **`siguiente`** (`mcp__mi-mesa__siguiente`, desde la
1.22.0). La fila sale con un 👉 delante y la ventana de la mesa se desplaza
hasta ella:

```
👉 · ✅ REN-143 med  Si a una ficha de puerta le falta…  👁️ ▶️
```

- **Solo marca:** no arranca el ticket ni toca Jira. Para arrancarlo, su ▶️.
- **Solo tickets de tu mesa:** una clave que no está, o un padre ajeno, no se
  marca, y la herramienta se lo dice a Claude para que no lo dé por hecho.
- **Una marca a la vez:** la propuesta nueva quita la anterior, y pulsar el ▶️
  del ticket marcado la quita también: arrancado, ya no es una propuesta.
- **Sobrevive a limpiar el contexto** (desde la 1.24.0), que es lo que se suele
  hacer antes de arrancar el ticket propuesto, y también a recargar el mod y a
  reiniciar Claude Code. Se guarda como `"siguiente"` en
  `.mi-mesa.local.json`, el fichero tuyo de ese repo, fuera de git, junto a la
  supervisión. Si al volver el ticket ya no está en la mesa, porque se cerró, la
  marca no se pinta y se borra del fichero.

Que la use depende de Claude: la descripción de la herramienta le pide hacerlo
cada vez que sugiera el siguiente ticket, pero alguna vez puede proponer uno sin
marcarlo. El 👉 le quita tres columnas a su propia línea, no a las demás, así que
los botones no se mueven. En una subtarea no quita ninguna: va en los dos
espacios de su sangría, y su `├` sigue en la columna del de sus hermanas
(1.22.1).

## Sí, No, Clear y Exit

Al pie del panel, en su franja gris y siempre a la vista (desde la 1.26.0), cuatro botones para no
escribir. Actúan al momento, sin confirmación:

- **`Sí`** y **`No`** envían `sí` o `no` como mensaje tuyo.
- **`Clear`** corre `/clear`. Va en el otro extremo para que un clic desviado no
  vacíe la conversación; si pasa, `/resume` la recupera.
- **`Exit`** (desde la 1.27.0) corre `/exit` y cierra Claude Code. Para volver a
  la conversación, `claude --resume`.

Lo que tuvieras a medias en el prompt se queda. Solo se dejan pulsar **con
Claude parado**: mientras trabaja —también un agente en segundo plano— salen
apagados, porque un «sí» enviado a mitad de un turno se queda en cola y puede
acabar contestando a una pregunta que no habías leído. Un agente que sigue tras
el turno tarda hasta 15 s en apagarlos; pulsarlos entretanto avisa y no envía.

**No contestan a los diálogos** de permisos ni a las preguntas con opciones:
esos se responden donde salen, y mientras hay uno abierto los botones están
apagados.

## El post-it

**Las notas** salen de un `NOTAS.md` en la **raíz** del repositorio, no en
`docs/`: es lo que tienes encima de la mesa en ese repositorio y se quiere ver
al entrar, sin bajar a ninguna carpeta. Se relee con el mismo trato que la
mesa, cada 15 s y solo si cambió la fecha.

**El post-it es tuyo y no se sube.** Son las notas de una persona —como la
mesa—, y lo que alguien apunta para sí mismo no tiene por qué viajar en una
rama ni salir en un PR. El mod lo protege solo: al leerlo apunta `/NOTAS.md` en
**`.git/info/exclude`**, los ignores del clon de quien lo usa. Ahí y no en el
`.gitignore` del repositorio, que es un fichero del equipo y no hace falta
meterle una línea a todo el mundo para esto; un `.gitignore` que ya lo ignore
se respeta y no se duplica. En un worktree, un submódulo o una carpeta que no
es un clon, simplemente no se apunta nada y el post-it sigue funcionando.

⚠️ `exclude` **no desversiona** lo ya versionado: en un repositorio donde
alguien commiteó `NOTAS.md` antes, el fichero sigue dentro y sus recordatorios
salen en el siguiente PR. De ahí solo se sale a mano, así que el rótulo lo dice
con la orden escrita —` ▾ NOTAS (2) · SE SUBE A GIT: git rm --cached NOTAS.md `—
hasta que se haga.

La sección **solo existe cuando hay notas**: sin fichero, o con un fichero que
no deja ninguna línea útil, no se pinta ni el rótulo y el panel sale como
siempre. No hay formato que cumplir —no es la mesa—: se quitan las cabeceras,
las rayas y las citas, las viñetas se unifican en una sola y las líneas en
blanco se tiran.

**La nota se lee entera.** Una que no cabe en el ancho del panel se envuelve en
las filas que necesite, cortando por los espacios y sangrando las siguientes
bajo el texto, no bajo la viñeta —así se ve dónde empieza una y dónde sigue la
de arriba—. Una palabra más larga que la fila (un enlace, una ruta) se parte por
donde toque. Antes se recortaba a una fila con un `…`, y una nota de dos
renglones —que es la nota normal— había que ir a leerla al fichero, que es justo
lo que el panel ahorra.

Caben **cinco notas**, y como mucho **media altura del cuerpo**: con notas
largas el post-it se para ahí para no quedarse con el panel. La que no entra
entera no se pinta a medias; el rótulo dice cuántas quedan (` ▾ NOTAS (7) · +2 `) y el
fichero se abre para verlas. Una nota sola más larga que ese tope se pinta
igual: dejar el post-it en blanco teniendo algo escrito es peor.

**Pulsar el rótulo las pliega** (desde la 1.28.0): queda solo
` ▸ NOTAS (7) `, con el aviso de git si toca, y otra pulsación las devuelve. Se
recuerda entre sesiones, vale para todos tus repos y va aparte del plegado de
los mensajes. Añadir una nota estando plegadas no las abre: sube la cuenta.

Es **un** post-it, no un tablero: la idea es la nota de encima de la mesa, lo
que no quieres que se te pase esta semana. Para más de eso está la mesa.

## Poner y quitar notas

Por tres sitios: pidiéndoselo al modelo, tecleando `/nota`, o con la equis del
propio panel. Los tres pasan por el mismo código y escriben el mismo formato.

Pidiéndolo, en cualquier repositorio y sin saberse nada:

```
> crea una nota en mi mesa: el deploy del viernes no va
> quita la nota del deploy
```

El mod registra una herramienta (`mcp__mi-mesa__nota`) que el modelo alcanza con
eso. Va **no diferida** a propósito: diferida, el modelo solo ve el nombre y
tiene que pedir el esquema, y lo que se quiere es que la coja sin pensarlo. El
esquema en el prompt cuesta unos cien tokens por sesión; que no acierte cuesta
que alguien edite a mano `docs/MI-MESA.md`, que es generado y se reescribe.

Su descripción se lo dice al modelo con todas las letras: las notas van en
`NOTAS.md`, no se edita con Write ni con Edit, y `docs/MI-MESA.md` no se toca.
Por eso **no hay que documentarle nada al equipo ni añadir líneas a ningún
`CLAUDE.md`**: instalan el mod y la herramienta se explica sola.

**Con el ratón**, cuando la nota ya no hace falta: cada una lleva su **`×`**
delante. Al pulsarla se quita del fichero y del panel en el momento. Está
apagada mientras no la apuntes y se enciende en rojo al pasar por encima de la
nota —de la nota entera, no del glifo, que en un terminal es un blanco de un
carácter—.

La equis quita **la nota que señala**, por su sitio y no por su texto, así que
dos notas iguales se distinguen sin problema; `quitar` por texto se sigue
negando con dos candidatas, que ahí sí hay duda. Y si el fichero cambió desde
que se pintó el panel —a mano, desde otra sesión—, la equis **no quita nada**:
se relee y se enseña lo que hay, en vez de borrar la de al lado por un
redibujado tarde.

Se quita **en un clic, sin preguntar**: es una nota de una línea, y preguntar por
cada una cansa más de lo que salva. A cambio se puede **deshacer** (desde la
1.30.0): durante diez segundos sale en su sitio `Nota quitada · Deshacer`. Si
quitaste varias seguidas, cada pulsación devuelve una, empezando por la última. El
fichero vuelve a quedar como estaba; si alguien lo tocó mientras, no se pisa y la
nota se añade al final. ⚠️ Pasado ese rato no hay vuelta atrás: `NOTAS.md` no
guarda historia. Lo que se quita con `/nota --quitar` o pidiéndolo no lleva
«Deshacer».

**El `▶️` de cada nota se la envía a Claude** (desde la 1.30.0). Sale el mismo
diálogo que en un ticket, con la nota entera delante: «Enviar» la manda tal cual,
lo que escribas se le pega al final, y «Dejarlo» o escape no envían nada. Llega
como tuya. La nota se queda en el post-it: quítala tú cuando esté hecha.

Tecleando, cuando no quieres gastar un turno del modelo en tres palabras:

```
/nota el deploy del viernes no va      # la añade
/nota --quitar deploy                  # la quita
/nota                                  # lista las que hay
```

Las entradas pasan por el mismo código y escriben el mismo formato, así que no
acaban siendo dos post-its distintos según por dónde entres. Y todas relean el
fichero al escribir: el panel se entera en el momento, sin esperar el ciclo de
15 s.

**Quitar exige que no haya duda.** Se busca sin tildes ni mayúsculas, como se
busca a mano, y si el texto casa con dos notas —o con ninguna— no se toca el
fichero: se dice con cuáles casó. Borrar la nota equivocada es peor que no
borrar ninguna, y acertando a medias no hay manera de saber cuál era.

Añadir **no reescribe** el fichero: `NOTAS.md` lo escribes tú y puede tener lo
que quieras dentro, así que lo único que se toca es el final.

## El sonido

Al acabar un turno suena un clip corto (`sounds/listo.wav`, un fichero del
propio mod). Suena **solo al contestar**: una interrupción, un error de la API o
un rechazo callan, porque el aviso es de «ya está» y no de «pasó algo». Y solo
en el bucle principal: un turno que levanta cinco subagentes termina seis veces,
y sin filtrar por `agentId` sonaría seis.

⚠️ `$.audio.play` toca el clip con `afplay`, así que **suena en macOS**; en un
terminal de Linux o de Windows el motor no tiene reproductor y no suena nada
—sin fallar—. El clip se lanza sin esperarlo y con el fallo tragado: ni retrasa
ni rompe la respuesta.

Se apaga desde `/config`, en la fila **Sonido al acabar el turno** del mod, que
es lo que una máquina compartida o una videollamada quieren callar sin
desinstalar nada.

## El reparto de la pantalla

El post-it se queda las filas que necesite —las que ocupen las notas ya
envueltas al ancho menos la equis y el ▶️, más la del rótulo, y como mucho media altura
del cuerpo—, los botones del pie tres —la suya y una de
franja encima y otra debajo, que se quitan por debajo de 20 filas—, y lo que
sobra se reparte **tres cuartos para la mesa y uno para los mensajes**.
Pulsar el rótulo `▾ Últimos mensajes` los pliega (desde la 1.25.0): queda el
rótulo, con su raya encima si no tiene la carrera justo arriba, y la mesa se
lleva las demás filas. Otra pulsación los devuelve. Se recuerda entre sesiones y vale para todos tus repos.
Sin notas no ocupa nada. El alto lo da
`e.props.scroll.bodyRows`, que es el del cuerpo del propio panel; el del
viewport es el de la pantalla entera y además no redibuja al cambiar, así que no
sirve para partir. Por debajo de 12 filas de cuerpo —o en una superficie que no
mande esas props— **no parte**: las dos secciones van seguidas y la de abajo no
desaparece.

El ancho de la barra del título y de la línea divisoria es `bodyColumns`, no el
del viewport: con el panel acoplado al lado del transcript el viewport mide más
y la línea se pasaba de ancho y envolvía.

### La mesa que no cabe se desplaza

Lo que la mesa no puede enseñar de una vez **ya no se queda fuera**: la sección
de tickets es una **ventana** sobre la lista, y se mueve con la **rueda** del
ratón apuntando al panel, con las **flechas** del teclado cuando el panel lo
tiene (`ctrl+x tab`) y con las dos flechas **▲ ▼** que salen en la línea de la
cuenta, pegadas a su borde derecho como la `↻` del título —la línea se rellena
hasta el borde, que si no las flechas bailan de sitio cada vez que cambia el
número de tickets o la fecha—, y que mueven una ventana menos una fila —la última que leíste sigue ahí
arriba después del salto—. La línea de la cuenta dice por dónde va, un
`12-24/31`, y va antes de la fecha: en un panel acoplado la línea se recorta por
la derecha, y de las dos cosas la que se mira es esta. La mesa que cabe entera
no gana ni flechas ni indicador.

La ventana es **del mod y no del motor**: la sección se dibuja con
`overflow: hidden`, así que el motor nunca ve un árbol más alto que el cuerpo
del panel y no tiene nada que desplazar. El mod engancha `ui.scroll` del panel,
mueve su propia ventana y contesta `{}` sin llamar a `next`, de modo que el
cuerpo del panel se queda quieto y el post-it y los mensajes **no se van de la
pantalla** al bajar por la mesa. Para cortar por filas, la mesa se aplana a una
fila por línea —el rótulo de cada hilo, sus tickets y una fila en blanco entre
hilos— en lugar de una caja por hilo: con cajas, un hilo largo o entraba entero
o no entraba.

Una mesa recién regenerada vuelve arriba; el ciclo de 15 s, que relee sin que el
fichero haya cambiado, no toca la ventana.

## Colores

El rótulo del post-it va **negro sobre amarillo**, con los dos colores dichos y
no con `inverse` a secas: sin fondo dicho, pinta el texto del color del **fondo** del tema, que
en un tema claro es blanco, y blanco sobre amarillo no se lee. Negro sobre
amarillo es el contraste del post-it de verdad, y el mismo en los dos temas.

Las notas van en negritas y en **`warning`**, que es el ámbar del tema de quien
lo usa y no un hex clavado en el código: así contrasta con el gris del fondo del
panel en tema claro y en oscuro, mientras un hex fijo se apagaría en uno de los
dos. `yellow` a secas salía deslavado sobre ese gris.

El título de la mesa y el rótulo de los últimos mensajes (este, desde la 1.25.0)
van con `inverse` sobre `cyan`, de ancho completo; la línea de
abajo va en **negro**, que es lo que contrasta en un tema claro. **En un tema oscuro
las dos se verían apagadas**: están en un solo sitio cada una, al final de
`hooks/register.tsx`, y se cambian por el color del tema que prefieras.

La **cabecera** —del PR a la semana— lleva un azul más suave que el del título
(desde la 1.32.0), y la **carrera** del pie, el mismo (desde la 1.36.0): así los
tickets, en medio, son lo único con el fondo del panel. Son dos tonos,
`FONDO_CABECERA` en `hooks/register.tsx`: uno para los temas claros y otro para los oscuros, porque la letra de encima es la del
tema. Con `auto` o un tema propio el mod no sabe cuál toca y no pinta ninguno.

La **fila del ticket de la rama** (desde la 1.34.0) va en negro sobre verde claro,
`FILA_ACTUAL` en `hooks/register.tsx`, con los dos colores dichos para que se lea
en cualquier tema. Mientras está resaltada no lleva el color de su dueño.

### De quién es cada ticket

Desde la 1.23.0, el color de la línea dice de quién es el ticket y la
intensidad, en qué estado está:

| Ticket | En curso (`▶`, `🚧`) | Sin empezar (`·`) |
| --- | --- | --- |
| Tuyo (sin `→`) | sin color, intensidad plena | apagado, como siempre |
| `→ sin asignar` | gris, en cursiva | gris más claro, en cursiva |
| `→ Otra persona` | su color, pleno | su color, lavado |

El bloqueado por un enlace que está sin empezar va como lo no empezado (desde la
1.43.0), para no taparle el sitio a lo que sí se puede coger; el de la etiqueta,
a plena intensidad, como siempre.

El padre ajeno de contexto va como lo no empezado, en el color de su dueño. Los
datos ya están en la mesa, en el `→ Nombre` que escribe el generador, así que
vale para las mesas que ya tienes sin regenerarlas.

- **Dos tonos por persona y no `dimColor`.** En el terminal, `dimColor` no
  apaga el color del texto: lo cambia por el gris del tema, y un verde apagado
  salía gris. El tono lavado es el pleno mezclado a medias con un gris medio.
- **Son hex fijos**, a diferencia del resto del panel: el tema no trae colores
  para personas. Son tonos medios, para que se lean sobre fondo claro y oscuro.
  Si alguno no se lee bien en tu tema, están en `PALETA`, en `hooks/parse.ts`.
- **El color sale del nombre, no del orden.** Cada persona tiene siempre el
  mismo, en la mesa y en la carrera, aunque cambie el orden de la carrera. Hay
  seis colores: con más personas, o con mala suerte, dos comparten color, y el
  nombre sigue escrito al final de la línea. Fuera de la paleta van el cian de
  los hilos, el rojo de los errores y el ámbar de los avisos.
- **Lo sin asignar va en cursiva** además de gris: tus tickets sin empezar
  también salen grises, y sin la cursiva solo los separaría el texto.
- **En la carrera**, con «Carrera con nombres» encendido, las iniciales de
  cada persona van en su color, y la flecha también si corre sola. La cifra y
  el `·` de un empate siguen apagados, y lo tuyo, en negritas y sin color.

## Desarrollo

```bash
claude plugin validate .            # manifiesto y módulo, como los lee el motor
claude plugin test .                # 300 tests
```

Para los tipos hace falta que el motor haya cargado el mod alguna vez desde su
carpeta: entonces escribe `.claude-plugin/types/` (gitignorado, es la API de esa
build) y el `tsconfig.json` de aquí lo extiende.

```bash
CLAUDE_CODE_PLUGIN_DIRS=/ruta/a/plugins/mi-mesa claude   # cargarlo desde disco
pnpm exec tsc -p .                                       # una vez haya tipos
```

En cada PR lo hace el CI, que los genera con `scripts/generar-tipos.sh`.

El `tsconfig.json` de aquí **deja fuera `claude-code-mcp`**, que es uno de los
tres d.ts que escribe el motor: el de los esquemas de todas las herramientas MCP
que hubiera conectadas al guardar el mod. En una máquina con varios servidores
—trescientas y pico herramientas— la unión de `tool.call` se come el tope de
instanciaciones de `tsc`, y lo que sale es un **`TS2589`** en el primer
`$.tool.call` del programa, que no habla de nada de esto y se mueve de fichero
según cuántos servidores hubiera esa vez. Con él fuera, el chequeo baja de
**10,3 M de instanciaciones a 0,3 M** y no se pierde nada: la herramienta del
propio mod la declara `types/index.d.ts` ampliando `McpToolInputs` —por eso está
ahí— y el mod no llama a las de otros servidores.

En una sesión interactiva la carpeta se vigila: al guardar, el módulo se recarga
—`register` corre otra vez y los temporizadores del anterior se tiran—. Lo que
vive en `$.state` lo guarda el host y **sobrevive** a la recarga; las variables
del módulo empiezan de cero.

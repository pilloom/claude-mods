# mi-cuota

Una fila fija encima del prompt que dice **cuánto llevas hoy de tu cuota semanal
de Claude contra cuánto tocaría a esta hora**, para no andar sacando cuentas:

```
HOY ⇄ ███████░░░░░░│░░░░░░ 5.1 de 14.3 · 🔥 métele galleta · a esta hora tocan 9.2 · semana 33.7%
```

Lo relleno es lo que llevas hoy; la raya `│`, lo que tocaría a esta hora. Es una
referencia, no una obligación: a qué horas trabajas lo decides tú.

| Dice | Cuándo |
|------|--------|
| 🔥 métele galleta | vas más de un punto por debajo |
| 👌 vas parejo | a un punto o menos de lo que tocaría |
| 😌 relájate | vas más de un punto por encima |
| 🛑 ya usaste lo de hoy | llegaste al tope del día |

**Pulsa `HOY ⇄`** para comparar la semana entera (`SEMANA ⇄`), y otra vez para
volver. Lo elegido se guarda y vale para todas tus sesiones.

**En las últimas 24 horas** antes del reinicio dice también lo que queda por
gastar: `te quedan 33.0 · se reinicia mañana 11:00`.

## Instalar

```
/plugin install mi-cuota --marketplace pilloom/claude-mods
```

Necesita Claude Code 2.1.332 o posterior y una suscripción con cuota semanal. Con
clave de API no hay cuota que medir y la fila no sale.

## Cómo hace la cuenta

- **La semana son siete partes iguales**, 100/7 = 14.3 puntos por día.
- **Se acumula.** El tope de hoy es lo que falta para que, al acabar el día, la
  semana vaya pareja. Si ayer usaste 10, hoy el tope es 18.6; si usaste 20, es 8.6.
- **El día va de 00:00 a 23:59**, y el tope se reparte igual entre sus horas.
- **El día en que se reinicia la cuota queda partido**: a cada trozo le toca solo
  su parte. Con el reinicio a las 15:00, las nueve horas que quedan son 5.4 puntos.

El porcentaje y la hora del reinicio son los que Claude Code recibe con cada
respuesta, así que cuenta también lo que gastes en otros sitios. Se mira al acabar
cada turno y cada minuto, y se comparte entre todas tus sesiones.

## Lo que hay que saber

- **El primer día compara la semana entera** (`SEMANA` en vez de `HOY`): el mod no
  sabe cuánto llevabas a medianoche. Desde el día siguiente ya sale lo de hoy, y se puede alternar.
- **Lo que uses sin Claude Code abierto** —en la web, en otra máquina— se apunta al
  día en que el mod lo ve. Si fue anoche, cuenta como de hoy.
- **Tras el reinicio** la fila espera a la primera respuesta de Claude, que es
  cuando llega la cifra nueva.
- En un terminal angosto se quitan textos por la derecha: primero la semana y
  después lo que tocaría, que la raya ya enseña. El aviso del reinicio va antes.

## Desarrollo

```bash
claude plugin validate plugins/mi-cuota
claude plugin test plugins/mi-cuota      # 17 tests
claude --plugin-dir plugins/mi-cuota     # probarlo sin instalarlo
```

La cuenta está en `hooks/cuota.ts`, sin nada del motor; `hooks/register.tsx` lee,
guarda y pinta.

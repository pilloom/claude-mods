# claude-mods

Los mods de Claude Code de RBSistemas. Este repositorio **es** el marketplace:
se añade una vez y de ahí salen todos los mods, los de hoy y los que vengan.

## Instalar

En el prompt de una sesión de terminal:

```
/plugin install mi-mesa --marketplace pilloom/claude-mods
```

Lo que verás, en orden: `Add marketplace?` nombrando `github:pilloom/claude-mods`,
que se responde `y`; luego los detalles del plugin, con el ámbito **user** el
primero, que se toma con Enter; y al final `Installed mi-mesa. Plugin is now
active.` Desde ese momento corre en esa sesión, sin reiniciar, y en todas las que
abras después.

⚠️ Es una línea de **terminal**: en la pestaña Code de la app de escritorio el
comando contesta que no está disponible ahí. Un mod instalado desde el terminal
en el ámbito user sí carga en esa sesión local, y dibuja igual.

## Los mods

| Mod | Qué hace |
|-----|----------|
| [`mi-mesa`](plugins/mi-mesa/) | Un panel con el post-it de `NOTAS.md` —que se escribe pidiéndolo o con `/nota`—, tus tickets abiertos agrupados por hilo —las subtareas debajo de su historia— con el marcador de la semana —lo que se abre contra lo que se cierra— y la carrera del Team al pie, y los últimos mensajes que le pasaste a Claude Code; y un sonido al acabar el turno. |
| [`mi-cuota`](plugins/mi-cuota/) | Una fila encima del prompt con lo que llevas hoy de tu cuota semanal de Claude contra lo que tocaría a esta hora, repartiendo la semana en partes iguales y acumulando lo que sobró o faltó. |

## Añadir un mod nuevo

Su carpeta va en `plugins/<nombre>/` y su entrada en
`.claude-plugin/marketplace.json`. Quien ya tenga el marketplace añadido no
tiene que volver a añadirlo: le basta con instalar el nuevo por su nombre.

Antes de subir nada, los tres comandos que leen lo mismo que lee el motor:

```bash
claude plugin validate plugins/<nombre>   # manifiesto, marketplace y módulo
claude plugin test     plugins/<nombre>   # los *.test.ts contra el motor
pnpm exec tsc -p       plugins/<nombre>   # los tipos (ver el README del mod)
```

## El CI

Cada PR contra `main` pasa esos mismos tres comandos en GitHub, en tres jobs
(`.github/workflows/ci.yml`), sin login ni secretos:

- **`tests`**: `validate` y `test` de cada mod.
- **`minima`**: lo mismo con la versión más vieja de Claude Code en la que los
  mods tienen que cargar (`CLAUDE_MINIMA`).
- **`tipos`**: genera los tipos del motor y pasa `tsc`. El motor solo los
  escribe en una sesión interactiva, así que `scripts/generar-tipos.sh` abre una
  en un terminal simulado, con una clave falsa. Es un apaño: si falla con «No se
  generaron los tipos», lo roto es el apaño y no el mod.

En los PR, la versión de Claude Code está fija en el workflow
(`CLAUDE_VERSION`); súbela ahí cuando un mod necesite una más nueva. Los lunes
corre solo con `latest`, para ver venir lo que cambie el motor.

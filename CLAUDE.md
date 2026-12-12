# claude-mods

Marketplace de los mods de Claude Code de RBSistemas. Cada mod vive en
`plugins/<nombre>/` y lo que hace está en su README: léelo antes de tocarlo.

## Antes de cada commit

```bash
claude plugin validate plugins/<nombre>
claude plugin test     plugins/<nombre>
```

Los tipos se comprueban con `tsc -p plugins/<nombre>`, pero el repo no trae
TypeScript: si no está instalado, di que quedaron sin comprobar en local; los
comprueba el CI en el PR, con la versión de Claude Code que fija
`.github/workflows/ci.yml`. Ni los tests ni el CI ven cómo queda el panel bajo
el ratón; eso se mira en una sesión real.

## Reglas del motor

- Cada `read` y cada `update` nombra su atom directamente. Con el atom en un
  parámetro o sacado de una tabla, el módulo no carga.
- Un atom nuevo se declara también en `PluginState`, en `types/index.d.ts`.
- El terminal invierte los botones bajo el ratón. Un rótulo con fondo de color
  que sea botón va ya con `inverse`, o cambia de color al apuntarlo.
- La API de esta build está en `plugins/<nombre>/.claude-plugin/types/`. La
  escribe el motor y no se sube: consúltala, no la edites.

## Al cambiar un mod

Sube la versión en su `plugin.json`, añade la entrada a su `CHANGELOG.md` y pon
al día su README, incluida la cifra de tests. Lo nuevo lleva su test.

## Git

- Una rama y un PR contra `main` por cada cambio.
- Commits en español: `feat(mi-mesa): …`, `fix(mi-mesa): …`, con la versión
  entre paréntesis cuando la suben.
- Fusionar, solo si te lo piden. Al hacerlo se borra la rama, en local y en
  GitHub: `gh pr merge <n> --merge --delete-branch`.

## Estilo

Código, comentarios y documentación en español, con sus acentos. Los comentarios
explican el porqué, no lo que ya dice la línea.

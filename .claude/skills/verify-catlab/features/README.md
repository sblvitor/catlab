# catlab verification map

This directory is the maintained source for verifying catlab's user-facing behavior. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- A run is up: `eval "$($V up)"` with `V=.claude/skills/verify-catlab/bin/catlab-verify`, and `$V doctor` prints no `FAIL`.
- The page shows the built-in `sampleProject`, a 4 × 3 m room:
  - walls `w1` (front, y=0, door), `w2` (right, x=4000, radiator zone), `w3` (back, y=3000, window), `w4` (left, x=0).
  - `Prateleira` on `w4` at offset 1000 / elevation 1200.
  - `Nicho` on `w3` at offset 2500 / elevation 1800.
- The 3D view fills the window right of the sidebar. `scene.walls` has the four walls, `walls3d` is `4`, the pressed tool toggle is `Selecionar`, nothing is selected in the tree, and the hint line (`status`) reads `Clique numa parede, abertura, zona ou peça no 3D para selecionar`.
- The plan is hidden (`plan` is null). `$V key p` shows it with the same four walls and dimensions `4000`, `3000`, `4000`, `3000`, the door, window and radiator zone. It fits the room with about 1 m of margin, so points beyond roughly x 5000 need a `plan-zoom` first.
- At baseline, `warnings` is exactly `["Nicho sobrepõe a janela"]`. If it isn't, run `$V reset`.
- Never drive an instance that this run did not start, such as the user's `pnpm dev` on :5173.

## Driving conventions

- Start each recipe with `$V reset` unless its preconditions say otherwise. Reset also restores the default camera, hides the plan and picks `Selecionar`.
- Address pieces by catalog name (`Nicho`, `Prateleira`), never by pixel. The driver resolves the screen position from the live scene.
- Address both views in plan millimetres, never by pixel: `click 2000 0 --h 2600` in 3D (with a height, since the first thing under the mouse wins), `plan-click 6000 0` in the plan. Walls are addressed by id (`w5`) in `scene.walls`.
- Before a drag, check that the piece's `grabbable` is true in `$V state`. If it isn't, orbit sideways (`orbit --dx`), not down.
- Distances are millimetres along the wall face: `--along` follows the wall's `a→b` direction (`wallDir`), and `--up` is elevation.
- Treat commands as literal; keep names and flags unchanged.

## Proof and skip reporting

- Keep the `drag`/`key` JSON: before, during and after are all in `actions.jsonl`. Take a `$V shot <feature>/<step>.png` of each state you claim.
- A drag is proof only with `started: true` and the expected `plan_mm`/`bottom_mm` change in `after`.
- For a warning, assert both the `warnings[]` text and the piece's `warning` flag (orange render).
- Record the feature file and step with each artifact name.
- Report an unreachable path with the attempted command and the unmet precondition. Do not report it as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then has exactly four H2 sections, in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with catlab-verify` (starting with `Preconditions:`), and `Gotchas`. Keep implementation details out; name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Draw walls in 3D or in the plan](./draw-walls.md) covers the wall tool in both views: grid, axis and corner snapping, typed length, the preview and its length, closing a room, orbiting while drawing, undo and redo, and plan zoom and pan.
- [Place doors, windows and blocked zones](./place-openings.md) covers the tool toggles, the placement preview in 3D and in the plan, typed width, refused placements (overlap, no room), zones warning pieces, undo, and Escape back to `Selecionar`.
- [3D room view](./room-view.md) covers the initial render, orbit, zoom, and showing the plan beside it.
- [Drag a piece on its wall](./drag-piece.md) covers moving along and up the face, 10 mm snapping, clamping to the face end and wall height, and Escape cancel.
- [Placement warnings](./placement-warnings.md) covers the warnings list and orange pieces: appearing and clearing as pieces move, the warnings that need the properties panel or the palette, and the warnings about doors and windows themselves.
- [UI shell](./ui-shell.md) covers the toolbar, the project tree and selection from the tree or by clicking in 3D, the properties panel, deleting, adding pieces from the command palette, Enquadrar, and saving and opening project files, including the discard-changes confirmation.
- [Undo and redo](./undo-redo.md) covers Ctrl+Z, Ctrl+Shift+Z, and Ctrl+Y over piece moves. Undo of walls is in `draw-walls.md`.

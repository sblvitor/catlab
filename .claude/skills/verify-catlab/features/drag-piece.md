# Drag a piece on its wall

The user presses on a piece and drags it. The piece slides along the face of the wall it hangs on, horizontally (offset) and vertically (elevation). It snaps to 10 mm steps, stops at the end of the face (corner included) and at the wall's height, and commits on release. Pressing Escape mid-drag puts it back. The cursor shows `grab` on hover and `grabbing` while dragging.

## Sub-features

- `drag-along` moves the piece along the wall.
- `drag-up` changes the piece's elevation.
- `drag-snap` rounds offset and elevation to 10 mm.
- `drag-clamp` stops at the face end and at the wall's height; the piece never leaves the wall.
- `drag-cancel` puts the piece back when Escape is pressed before release.
- `drag-cursor` shows a `grab` cursor on hover and `grabbing` while dragging.

## How to get to it (user POV)

- Left-press on a visible piece in the 3D view, move the mouse, and release.
- Press Escape while still holding the button to cancel.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`. Nicho is at `plan_mm {x:1300, y:2775}`, `bottom_mm 1800`, `wallDir {x:-1, y:0}`.
- `$V state` shows `Nicho.grabbable: true`.

- **Drag along.** Drag Nicho 500 mm along its wall. Run `$V drag Nicho --along -500`. The output has `started: true`, `during.cursor` is `cursor-grabbing`, and `after` Nicho is at `plan_mm.x 1800` with `bottom_mm 1800`. Moving −500 along `wallDir (-1,0)` is +500 in plan x.
- **Drag up and along on the other piece.** Run `$V reset`, then `$V orbit --dx -80` to expose the shelf, then `$V drag Prateleira --along 500 --up 300`. The output has `started: true`, and `after` Prateleira is at `plan_mm.y 1200` (from 1700) with `bottom_mm 1500` (from 1200).
- **Clamp.** Run `$V reset`, then `$V drag Nicho --along 5000 --up 5000`. `after` Nicho is at `plan_mm.x 275`: the inner face of `w4` is x=75, plus half of the 400 mm width. `bottom_mm` is `2300`, the 2600 mm wall height minus the 300 mm piece height. The piece stays on the wall.
- **Cancel.** From the clamped state, run `$V drag Nicho --along -1500 --escape`. `during` shows Nicho moved, and `after` shows it back at `plan_mm.x 275`, `bottom_mm 2300`.
- **Proof.** After each step, run `$V shot drag-piece/<step>.png`. The `drag` JSON in `actions.jsonl` holds `before`, `during`, and `after` for each action.

## Gotchas

- In the default camera Prateleira is hidden behind the front wall (`grabbable: false`). Orbit sideways (`--dx -80`) to reach it, not downward.
- With a straight-down camera, a press on a piece never starts a drag, because the press ray is parallel to the wall face, so the app can't place the grab point. The camera orbits instead, the piece stays put, and `drag` exits 3 with `started: false`. This is current app behavior, not a driver bug. `grabbable` flags it.
- `drag` refuses a non-grabbable piece unless you pass `--force`. Use `--force` only to demonstrate a failure.
- Snapping is 10 mm. Assert exact values only for moves that are multiples of 10 and well inside the face.
- A piece can't move to another wall or side by dragging (out of scope in `docs/ARCHITECTURE.md`).
- `Ponte` is added from the palette (`$V palette Ponte` with a wall selected, see `ui-shell.md`); the steps above use the sample pieces.
- Pressing a piece to drag it also selects it: the piece gets a blue outline (`selected: true`) and the properties panel shows it (see `ui-shell.md`).
- Pieces drag only with `Selecionar`. With a creation tool a press on a piece starts nothing (`drag` exits 3 with `started: false`); press Escape until `tool` is `Selecionar`.

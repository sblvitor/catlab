# Draw walls in 3D or in the plan

With the `Parede` tool, the user clicks to place the first corner, then clicks each next corner, and a wall appears between consecutive corners. This works the same in the 3D view and in the optional 2D plan, which share the tool, the preview and the hint line. Clicks snap to an existing corner, then to the horizontal or vertical line through the last corner, then to a 100 mm grid. Instead of clicking, the user can type a length in millimetres and press Enter to draw a wall of that length toward the pointer. A dashed segment with a length label previews the next wall in both views. Clicking an existing corner, such as the first one, ends the chain. Each wall is one undo step and shows in both views.

## Sub-features

- `wall-start` starts a wall on the first click; the hint line changes to `Clique o próximo canto ou digite o comprimento (mm) · Esc encerra`.
- `wall-preview` shows a dashed blue segment from the last corner to the snapped pointer with its length (`scene.label` in 3D, a `for: "preview"` dimension in the plan).
- `wall-grid-snap` rounds a free click to the 100 mm grid (a small orange cross, `scene.snap: "grid"`).
- `wall-axis-snap` locks to the horizontal or vertical line through the last corner when the pointer is near it (in the plan, a dotted orange guide line).
- `wall-corner-snap` lands exactly on an existing corner near the pointer (an orange square, `scene.snap: "node"`), and ends the chain there.
- `wall-typed` draws a wall of the typed length toward the pointer on Enter; Backspace edits the buffer, which shows in the hint line and the length label. Typing needs no focus, only no text field focused.
- `wall-dimensions` labels every wall in the plan with its rounded length, outside its own room, never upside down.
- `wall-both-views` shows each new wall in both views, whichever view drew it. The 3D camera never moves while drawing.
- `wall-undo` removes the last wall with Ctrl+Z, and Ctrl+Y or Ctrl+Shift+Z puts it back.
- `wall-duplicate` refuses a second wall between two corners that already have one.
- `wall-zero` ignores a click on the last corner.
- `wall-cancel` ends the chain with Escape without adding anything; a second Escape picks `Selecionar`.
- `plan-zoom` zooms the plan about the pointer with the wheel; `plan-pan` moves it with a right- or middle-drag.

## How to get to it (user POV)

- Click `Parede` in the toolbar.
- In 3D, click on the floor for the first corner and each next one. With this tool the left button draws, the middle button orbits and the right button pans. Click the top of the first corner to close the room.
- Or, with a wall started, point the way the wall should go, type digits and press Enter. Press Escape to stop.
- Press `p` (or `Planta 2D`) to show the plan and click corners there instead. Scroll to zoom it, right-drag to pan it.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`. `scene.walls` has `w1`–`w4`, `walls3d` is `4`, and the plan is hidden (`plan` is null).

### In 3D

The steps below delete the sample room and draw the same 4 × 3 m room again, corners (0, 0), (4000, 0), (4000, 3000), (0, 3000).

- **Empty the project.** For each of `2000 0`, `4000 1500`, `2000 3000` and `0 1500`, run `$V click <x> <y> --h 2600` (the wall's top; that wall is `selected` in `scene.walls`), then `$V key Delete`. `scene.walls` ends empty, `walls3d` is `0`, and the pieces, door, window and zone went with their walls.
- **Start.** Run `$V tool Parede`, then `$V click 30 -40`. `status` starts with `Clique o próximo canto` and `scene.snap` is `grid`.
- **Typed length.** Run `$V move 2500 60`: `scene.label` is `2500`. Run `$V type 4000`: `status` is `Comprimento: 4000 mm · Enter confirma · Esc encerra` and `scene.label` is `4000`. Run `$V shot draw-walls/typed.png`, then `$V key Enter`. `w1` goes `[0, 0]` → `[4000, 0]` and `walls3d` is `1`.
- **Second wall.** Run `$V move 4040 1500`, `$V type 3000`, `$V key Enter`. `w2` goes `[4000, 0]` → `[4000, 3000]`.
- **Raise the camera.** Run `$V orbit --dy 60 --middle`. `rotated` is true. The left button would not orbit here (`rotated` false).
- **Third wall by click.** Run `$V move 30 2960` (`scene.label` is `4000`, axis snap) and `$V shot draw-walls/rubber-band.png`, then `$V click 30 2960`. `w3` goes `[4000, 3000]` → `[0, 3000]`.
- **Close on the first corner.** Run `$V move 0 0 --h 2600`: `scene.snap` is `node` and `scene.label` is `3000`. Run `$V shot draw-walls/corner-snap.png`, then `$V click 0 0 --h 2600`. `w4` goes `[0, 3000]` → `[0, 0]`, `status` is back to `Clique para começar uma parede · Esc volta a Selecionar`, and `walls3d` is `4`. Run `$V shot draw-walls/closed.png`.
- **Undo and redo.** Run `$V key Control+z`. `w4` is gone from `scene.walls` and `walls3d` is `3`. Run `$V key Control+y`: `w4` is back. `$V key Control+z` then `$V key Control+Shift+z` alternate the same two states.

### In the plan

- **Show the plan.** Run `$V reset`, then `$V key p`. `plan.walls` has `w1`–`w4`, each with its dimension (`4000`, `3000`, `4000`, `3000`).
- **Zoom out.** Run `$V plan-zoom --delta 600 --at -900 1500`. The plan now shows x up to about 13000.
- **Draw a room to the right.** Run `$V tool Parede`, `$V plan-click 6030 -40`, `$V plan-click 9970 60` (`w5` `[6000, 0]` → `[10000, 0]`), `$V plan-move 10020 2000`, `$V type 3000`, `$V key Enter` (`w6` `[10000, 0]` → `[10000, 3000]`), `$V plan-click 5980 3030` (`w7`), and `$V plan-click 6060 50` (`w8` closes on the first corner). Each new wall is also in `scene.walls`, and `walls3d` ends at `8`. Run `$V shot draw-walls/plan-room.png`: both rooms in the plan with dimensions outside each, both rooms in 3D.
- **Duplicate refused.** Run `$V reset`, `$V key p`, `$V tool Parede`, `$V plan-click 20 10`, then `$V plan-click 3990 -20` (corner to corner along `w1`). `scene.walls` still has only `w1`–`w4`, and the hint still says `Clique o próximo canto`. Run `$V key Escape`: the hint is back to idle. Run `$V key Escape` again: `tool` is `Selecionar`.
- **Zero length ignored.** Run `$V tool Parede`, `$V plan-click 3000 -600` and `$V plan-click 3020 -620`. No wall is added and the tool keeps drawing.
- **Pan.** Run `$V plan-pan --dx 100 --dy 50`. Both numbers at the start of `viewBox.after` are smaller than in `viewBox.before`, and `plan.walls` is unchanged.

## Gotchas

- In 3D the pointer is the first thing under the mouse among the walls, the door and window panels and the floor. A floor point behind a wall lands on that wall: the default camera hides the back of the room behind the front wall `w1`, so a click at (30, 2960) there draws along `w1`. Raise the camera (`orbit --dy 60 --middle`) first, and close a room on the top of the corner (`--h 2600`).
- Snapping uses a 10 px reach at the current zoom, in both views. Keep offsets you mean to snap well inside it, and offsets you mean to stay free well outside it.
- A typed length goes toward the snapped pointer, so `move` (or `plan-move`) there first. `key` does not move the mouse; moving it off the views clears the pointer and Enter then does nothing.
- `move`/`click` and `plan-click` refuse points off their view. Zoom out (`zoom` or `plan-zoom --delta 300`) and retry; don't pass screen pixels.
- An existing corner ends the chain only as the end of a wall. A first click on a corner starts a chain from that corner.
- Undo frees ids, so the next wall can reuse `w8`. A selection of a deleted wall comes back when a new wall reuses its id. Address walls by their endpoints when ids could have been reused.
- Redo after an undo-while-drawing resumes drawing from the restored corner. That is current behavior.
- Pieces are not drawn in the plan yet. Clicking the middle of a wall does not split it: there are no T-junctions yet.

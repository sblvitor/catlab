# Draw walls in the plan

The left half of the page is a 2D plan of the room. The user clicks to place the first corner, then clicks each next corner, and a wall appears between consecutive corners. Clicks snap to an existing corner, then to the horizontal or vertical line through the last corner, then to a 100 mm grid. Instead of clicking, the user can type a length in millimetres and press Enter to draw a wall of that length toward the cursor. Every wall shows its length as a dimension outside the room. Clicking an existing corner, such as the first one, ends the chain. Each wall is one undo step, and the same walls appear in the 3D view on the right.

## Sub-features

- `wall-start` starts a wall on the first click; the status line changes to `Clique o próximo canto ou digite o comprimento (mm) · Esc encerra`.
- `wall-preview` shows a dashed blue segment from the last corner to the snapped cursor, with a live dimension (`for: "preview"`).
- `wall-grid-snap` rounds a free click to the 100 mm grid (a small orange cross).
- `wall-axis-snap` locks to the horizontal or vertical line through the last corner when the cursor is near it (a dotted orange guide line).
- `wall-corner-snap` lands exactly on an existing corner near the cursor (an orange square), and ends the chain there.
- `wall-typed` draws a wall of the typed length toward the cursor on Enter; Backspace edits the buffer, which shows in the status line.
- `wall-dimensions` labels every wall with its rounded length, outside its own room, never upside down.
- `wall-3d` shows each new wall in the 3D view, which refits to keep all walls in frame.
- `wall-undo` removes the last wall in both views with Ctrl+Z, and Ctrl+Y or Ctrl+Shift+Z puts it back.
- `wall-duplicate` refuses a second wall between two corners that already have one.
- `wall-zero` ignores a click on the last corner.
- `wall-cancel` ends the chain with Escape without adding anything.
- `plan-zoom` zooms the plan about the cursor with the wheel; `plan-pan` moves it with a right- or middle-drag.

## How to get to it (user POV)

- Click anywhere in the plan (left half) to start; this also gives the plan keyboard focus (blue ring).
- Click the next corners. Click the first corner to close the room.
- Or, with a wall started, type digits and press Enter. Press Escape to stop.
- Scroll to zoom, right-drag to pan. Ctrl+Z / Ctrl+Y undo and redo.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`. `plan.walls` has `w1`–`w4`, `walls3d` is `4`, and `plan.status` is `Clique para começar uma parede`.

The steps below draw a 4 × 3 m room to the right of the sample, with corners (6000, 0), (10000, 0), (10000, 3000), (6000, 3000). Clicks are deliberately off-grid to show snapping.

- **Zoom out.** Run `$V plan-zoom --delta 600 --at -900 1500`. The left edge stays put and the plan now shows x up to about 13000.
- **Start.** Run `$V plan-click 6030 -40`. `after.plan.walls` is unchanged, `plan.status` starts with `Clique o próximo canto`, and `plan.focused` is true.
- **Preview and axis snap.** Run `$V plan-move 9970 60`, then `$V shot draw-walls/preview-axis.png`. `plan.dimensions` includes `{for: "preview", text: "4000"}`. The image shows the dashed preview and a dotted guide along y=0.
- **First wall.** Run `$V plan-click 9970 60`. A new wall `w5` has `from [6000, 0]`, `to [10000, 0]`, its dimension text is `4000`, and `walls3d` is `5`.
- **Typed length.** Run `$V plan-move 10020 2000`, then `$V type 3000`. `plan.status` is `Comprimento: 3000 mm · Enter confirma · Esc encerra` and the preview dimension reads `3000`. Run `$V shot draw-walls/typed.png`, then `$V key Enter`. `w6` goes `[10000, 0]` → `[10000, 3000]` with dimension `3000`, and `walls3d` is `6`.
- **Third wall.** Run `$V plan-click 5980 3030`. `w7` goes `[10000, 3000]` → `[6000, 3000]`.
- **Close on the first corner.** Run `$V plan-move 6060 50` and `$V shot draw-walls/corner-snap.png` (orange square on the corner). Run `$V plan-click 6060 50`. `w8` goes `[6000, 3000]` → `[6000, 0]`, `plan.status` is back to `Clique para começar uma parede`, and `walls3d` is `8`. The new dimensions read `4000`, `3000`, `4000`, `3000`. Run `$V shot draw-walls/closed.png`: both rooms in the plan with dimensions outside each, both rooms in 3D.
- **Undo and redo.** Run `$V key Control+z`. `w8` is gone from `plan.walls` and `walls3d` is `7`. Run `$V shot draw-walls/undo.png`. Run `$V key Control+y`: `w8` is back and `walls3d` is `8`. `$V key Control+z` then `$V key Control+Shift+z` alternate the same two states.
- **Duplicate refused.** Run `$V reset`, `$V plan-click 20 10`, then `$V plan-click 3990 -20` (corner to corner along the sample's `w1`). `plan.walls` still has only `w1`–`w4`, `walls3d` is `4`, and the status still says `Clique o próximo canto`. Run `$V key Escape`: the status is back to idle.
- **Zero length ignored.** Run `$V plan-click 3000 -600` and `$V plan-click 3020 -620`. No wall is added and the tool keeps drawing.
- **Undo while drawing.** Run `$V reset`, `$V plan-click 0 -700`, `$V plan-click 2000 -700` (adds `w5`), then `$V key Control+z`. `w5` is gone and the status is back to `Clique para começar uma parede`.
- **Pan.** Run `$V plan-pan --dx 100 --dy 50`. Both numbers at the start of `viewBox.after` are smaller than in `viewBox.before`, and `plan.walls` is unchanged.

## Gotchas

- Snapping uses a 10 px reach at the current zoom: a corner within it wins, then the horizontal or vertical line through the last corner, then the 100 mm grid. After the zoom-out step 10 px is about 230 mm. Keep offsets you mean to snap well inside that, and offsets you mean to stay free well outside it.
- `plan-click` refuses a point outside the plan. Zoom out (`plan-zoom --delta 300`) and retry; don't pass screen pixels.
- An existing corner ends the chain only as the end of a wall. A first click on a corner starts a chain from that corner.
- A typed length goes toward the snapped cursor, so `plan-move` there first. With an axis snap the wall is exactly horizontal or vertical. `key` hovers the 3D canvas before pressing; that does not move the plan cursor.
- Undo frees ids, so the next wall can reuse `w8`. Address walls by their endpoints when ids could have been reused.
- Redo after an undo-while-drawing resumes drawing from the restored corner. That is current behavior.
- The 3D camera animates a refit when the walls' extent changes; `state` waits for it to settle. The orbit angle is kept.
- Openings, zones and pieces are not drawn in the plan yet (stage 5). Clicking the middle of a wall does not split it: there are no T-junctions yet.
- The Vite DevTools badge covers the start of the status line in screenshots. Read `plan.status` instead.

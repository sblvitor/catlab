# Place doors, windows and blocked zones

A group of toggles in the toolbar picks the plan tool: `Parede` (draw walls), `Porta`, `Janela` or `Zona impedida`. With one of the last three selected, hovering a wall previews the item centred on the cursor at its default width (door 800, window 1200, zone 600 mm), with a width dimension outside the wall. Typing digits sets another width. A click places it and keeps the tool selected for the next one. The preview turns red and the click does nothing when the item does not fit on the wall or, for a door or window, overlaps another door or window on that wall. Doors and windows cut through the wall; a blocked zone covers the full wall height on the side of the wall the cursor is on, and pieces that overlap it get a warning. The plan draws doors with their leaf and swing, windows with their glass line, and wall zones as a red strip on their face. Each placement is one undo step, and the same openings and zones show in the 3D view.

## Sub-features

- `tool-row` shows four toggles; the pressed one is the current tool (`plan.tool`). Clicking one selects it, gives the plan keyboard focus, and drops any wall in progress.
- `place-preview` previews the item on the hovered wall (`plan.preview.what`), centred on the cursor in 10 mm steps and kept inside the wall, with a live width dimension (`for: "preview"`).
- `place-typed` sets the width from typed digits; Backspace edits it. The status line shows `Largura: <n> mm · …`. The width resets after each placement.
- `place-door`, `place-window` add an opening (`plan.openings`, ids `o1`, `o2`, …) that also cuts the wall in 3D.
- `place-zone` adds a wall zone (`plan.zones`, ids `z1`, …) on the cursor's side of the wall; pieces overlapping it are warned (`<Piece> sobrepõe uma zona impedida`) and turn orange.
- `place-blocked-overlap` turns the preview red with `Sobrepõe a porta` or `Sobrepõe a janela` and ignores the click.
- `place-blocked-no-room` turns the preview red with `Não cabe nesta parede` and ignores the click.
- `place-blocked-too-tall` turns the preview red with `Mais alta que a parede`. Default heights (door 2100) fit the sample's 2600 mm walls, so it can't be reached by placing alone.
- `place-undo` removes the last placed item with Ctrl+Z.
- `place-escape` returns to the wall tool with Escape.

## How to get to it (user POV)

- Click `Porta`, `Janela` or `Zona impedida` in the toolbar.
- Move the mouse onto a wall in the plan. For a zone, stay on the side of the wall it should go on.
- Optionally type a width in millimetres, then click.
- Ctrl+Z undoes the last placement. Escape (or the `Parede` toggle) goes back to drawing walls.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`. `plan.tool` is `Parede`, `plan.openings` has `door` (w1, offset 400, width 800) and `window` (w3, offset 1500, width 1200), `plan.zones` has `radiator` (w2, left), and `plan.preview` is null.
- The left wall `w4` runs from (0, 3000) down to (0, 0), so a point (x, y) near it is at offset `3000 - y`. The room is on each wall's left side, which for `w4` is x > 0.

- **Pick the door tool.** Run `$V plan-tool Porta`. `after.plan.tool` is `Porta`, `plan.focused` is true, and `plan.status` is `Clique numa parede para pôr a porta · digite a largura (mm) · Esc volta à parede`.
- **Door on w4.** Run `$V plan-move 30 700`. `plan.preview` is `{what: "door", problem: null}` and the preview dimension reads `800`. Run `$V shot place-openings/door-preview.png` (blue door swinging into the room). Run `$V plan-click 30 700`. `plan.openings` gains `{id: "o1", kind: "door", wall: "w4", offset: 1900, width: 800}`. Hovering the same spot now shows `Sobrepõe a porta`. Run `$V shot place-openings/door.png`: the door in the plan and a hole in the left wall in 3D.
- **Window with a typed width.** Run `$V plan-tool Janela`, `$V plan-move 2800 30`, then `$V type 900`. `plan.status` is `Largura: 900 mm · clique numa parede para pôr a janela · Esc volta à parede` and the preview dimension reads `900`. Run `$V shot place-openings/window-typed.png`, then `$V plan-click 2800 30`. `plan.openings` gains `{id: "o2", kind: "window", wall: "w1", offset: 2350, width: 900}`, and the preview dimension is back to `1200`.
- **Blocked by overlap.** Run `$V plan-move 1000 30` (over the sample door). `plan.preview` is `{what: "window", problem: "overlaps-opening"}` and `plan.status` is `Sobrepõe a porta`. Run `$V shot place-openings/blocked.png` (red preview), then `$V plan-click 1000 30`. `plan.openings` is unchanged.
- **No room.** Run `$V type 5000`, then `$V plan-move 3970 1500` (on `w2`, 3 m long). `plan.preview.problem` is `no-room` and `plan.status` is `Não cabe nesta parede`. Run `$V shot place-openings/no-room.png`, then `$V plan-click 3970 1500`. `plan.openings` is unchanged.
- **Zone over the Prateleira.** Run `$V orbit --dx -80` so the Prateleira is in view, then `$V plan-tool Zona impedida` and `$V plan-move 30 1700`. `plan.preview` is `{what: "zone", problem: null}`. Run `$V plan-click 30 1700`. `plan.zones` gains `{id: "z1", kind: "wall", side: "left", wall: "w4", offset: 1000, width: 600}`. Run `$V state`: `warnings` is `["Prateleira sobrepõe uma zona impedida", "Nicho sobrepõe a janela"]` and the Prateleira has `warning: true`. Run `$V shot place-openings/zone.png`: a red strip on the inner face of the left wall in the plan, and a red zone behind the orange shelf in 3D.
- **Undo.** Run `$V key Control+z`. `z1` is gone from `plan.zones`, `warnings` is back to `["Nicho sobrepõe a janela"]`, and the Prateleira's `warning` is false. Run `$V shot place-openings/undo.png`.
- **Back to the wall tool.** Run `$V key Escape`. `plan.tool` is `Parede`, `plan.preview` is null, and `plan.status` is `Clique para começar uma parede`.

## Gotchas

- `plan-tool` takes the toggle's label, spaces included: `$V plan-tool Zona impedida`.
- A wall is hit when the cursor is within 10 px of its face at the current zoom, about 90 mm at the default plan view. Keep `plan-move` points within 50 mm of the face.
- The preview follows the last plan position of the mouse. Clicking a tool toggle does not clear it, so the first `after` of `plan-tool` can already show a preview at the previous spot.
- Typed digits and Escape need plan focus. Clicking a tool toggle or the plan gives it; an `orbit` or `drag` in 3D takes it away. Pick the tool after orbiting, not before.
- Overlap is checked only between doors and windows on the same wall. Zones may overlap anything, and a door or window may cover a piece (the piece then gets a warning).
- A door always swings into the room, hinged at its start offset. Sizes and offsets are edited in the properties panel and items are deleted with Delete (see `ui-shell.md`); the swing side cannot be changed.

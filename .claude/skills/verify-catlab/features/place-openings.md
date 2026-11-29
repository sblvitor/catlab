# Place doors, windows and blocked zones

A group of toggles in the toolbar picks the tool: `Selecionar`, `Parede` (draw walls), `Porta`, `Janela` or `Zona impedida`. With one of the last three selected, hovering a wall, in the 3D view or in the optional plan, previews the item centred on the pointer at its default width (door 800, window 1200, zone 600 mm): a translucent ghost in 3D, the item with a width dimension in the plan. Typing digits sets another width. A click places it and keeps the tool selected for the next one. The preview turns red and the click does nothing when the item does not fit on the wall or, for a door or window, overlaps another door or window on that wall. Doors and windows cut through the wall; a blocked zone covers the full wall height on the side of the wall the pointer is on, and pieces that overlap it get a warning. In 3D a door shows a leaf and a window a glass panel in the hole; the plan draws doors with their leaf and swing, windows with their glass line, and wall zones as a red strip on their face. Each placement is one undo step.

## Sub-features

- `tool-row` shows five toggles; the pressed one is the current tool (`tool`). Clicking one selects it and drops any wall in progress.
- `place-preview` previews the item on the hovered wall (`scene.preview.what` in 3D, `plan.preview.what` in the plan), centred on the pointer in 10 mm steps and kept inside the wall.
- `place-typed` sets the width from typed digits; Backspace edits it. The hint line shows `Largura: <n> mm · …`. The width resets after each placement.
- `place-door`, `place-window` add an opening (`scene.openings`, ids `o1`, `o2`, …) that cuts the wall.
- `place-zone` adds a wall zone (`scene.zones`, ids `z1`, …) on the pointer's side of the wall; pieces overlapping it are warned (`<Piece> sobrepõe uma zona impedida`) and turn orange.
- `place-blocked-overlap` turns the preview red with `Sobrepõe a porta` or `Sobrepõe a janela` and ignores the click.
- `place-blocked-no-room` turns the preview red with `Não cabe nesta parede` and ignores the click.
- `place-blocked-too-tall` turns the preview red with `Mais alta que a parede`. Default heights (door 2100) fit the sample's 2600 mm walls, so it can't be reached by placing alone.
- `place-undo` removes the last placed item with Ctrl+Z.
- `place-escape` returns to `Selecionar` with Escape.

## How to get to it (user POV)

- Click `Porta`, `Janela` or `Zona impedida` in the toolbar.
- Move the mouse onto a wall in 3D (or in the plan, after `p`). For a zone, point at the face it should go on.
- Optionally type a width in millimetres, then click.
- Ctrl+Z undoes the last placement. Escape goes back to `Selecionar`.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`. `tool` is `Selecionar`, `scene.openings` has `door` (w1, offset 400, width 800) and `window` (w3, offset 1500, width 1200), `scene.zones` has `radiator` (w2, left), and `scene.preview` is null.
- From the default camera you see the outer faces of `w1` (front, y = -75) and `w2` (right, x = 4075) and the inner face of `w4` (x = 75). Aim at a face with `--h` inside the wall's height.

- **Pick the door tool.** Run `$V tool Porta`. `after.tool` is `Porta` and `status` is `Clique numa parede para pôr a porta · digite a largura (mm) · Esc volta a Selecionar`.
- **Door on w1.** Run `$V move 2500 -75 --h 1000`. `scene.preview` is `{what: "door", problem: null}`. Run `$V shot place-openings/door-preview.png` (a blue ghost through the front wall). Run `$V click 2500 -75 --h 1000`. `scene.openings` gains `{id: "o1", kind: "door", wall: "w1", width: 800}` at offset 2100 (± 10). The ghost on the same spot is now red with `Sobrepõe a porta`. Run `$V shot place-openings/door.png`: a door leaf in a new hole in the front wall.
- **Blocked by overlap.** Run `$V move 800 -75 --h 1000` (over the sample door). `scene.preview.problem` is `overlaps-opening` and `status` is `Sobrepõe a porta`. Run `$V shot place-openings/blocked.png` (red ghost), then `$V click 800 -75 --h 1000`. `scene.openings` is unchanged.
- **Window with a typed width.** Run `$V tool Janela`, `$V move 4075 1500 --h 1600`, then `$V type 900`. `status` is `Largura: 900 mm · clique numa parede para pôr a janela · Esc volta a Selecionar`. Run `$V shot place-openings/window-typed.png`, then `$V click 4075 1500 --h 1600`. `scene.openings` gains `{id: "o2", kind: "window", wall: "w2", offset: 1050, width: 900}`.
- **No room.** Run `$V type 5000`, then `$V move 4075 1500 --h 1600`. `scene.preview.problem` is `no-room` and `status` is `Não cabe nesta parede`. `$V click 4075 1500 --h 1600` changes nothing.
- **Zone over the Prateleira.** Run `$V tool Zona impedida`, then `$V move 75 1700 --h 2000` (inner face of `w4`). `scene.preview` is `{what: "zone", problem: null}`. Run `$V click 75 1700 --h 2000`. `scene.zones` gains `{id: "z1", wall: "w4", side: "left", offset: 1000, width: 600}`. Run `$V state`: `warnings` is `["Prateleira sobrepõe uma zona impedida", "Nicho sobrepõe a janela"]` and the Prateleira has `warning: true`. Run `$V shot place-openings/zone.png`.
- **Undo.** Run `$V key Control+z`. `z1` is gone from `scene.zones`, `warnings` is back to `["Nicho sobrepõe a janela"]`, and the Prateleira's `warning` is false.
- **Back to Selecionar.** Run `$V key Escape`. `tool` is `Selecionar`, `scene.preview` is null, and `status` is `Clique numa parede, abertura, zona ou peça no 3D para selecionar`.
- **Same in the plan.** Run `$V reset`, `$V key p`, `$V tool Porta`, `$V plan-move 30 700`, then `$V plan-click 30 700`. `plan.preview` showed `{what: "door", problem: null}` with a preview dimension `800`, and `plan.openings` and `scene.openings` gain `{id: "o1", kind: "door", wall: "w4", offset: 1900, width: 800}`.

## Gotchas

- `tool` and `plan-tool` take the toggle's label, spaces included: `$V tool Zona impedida`.
- A wall is hit when the pointer is within 10 px of its face at the current zoom. In 3D aim at the face itself; the first wall under the mouse wins, so a face hidden behind another wall can't be reached without orbiting (`orbit --middle` while a place tool is active).
- The preview follows the last pointer position. Clicking a tool toggle does not clear it, so the first `after` of `tool` can already show a preview at the previous spot.
- Typed digits reach the tool unless a text field has focus. After `prop-set`, move focus out (`tree-select`, or a `click` on empty floor) first.
- Overlap is checked only between doors and windows on the same wall. Zones may overlap anything, and a door or window may cover a piece (the piece then gets a warning).
- A door always swings into the room, hinged at its start offset. Sizes, offsets and the swing are edited in the properties panel and items are deleted with Delete (see `ui-shell.md`).

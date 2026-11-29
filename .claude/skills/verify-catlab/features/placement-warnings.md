# Placement warnings

When a piece's placement is a problem, the piece turns orange and a sentence appears in the warnings box at the top-left (`Avisos de posicionamento`), such as `Nicho sobrepõe a janela`. Warnings are advisory: the move still happens. The warnings update live while dragging and disappear when the problem is fixed.

## Sub-features

- `warn-opening` warns about a piece over a door or window (`<Peça> sobrepõe a porta|janela`).
- `warn-zone` warns about a piece over a forbidden wall zone (`<Peça> sobrepõe uma zona impedida`).
- `warn-piece` warns about two pieces overlapping (`<Peça> sobrepõe a peça <Outra>`).
- `warn-outside` warns about a piece outside its wall (`<Peça> sai da parede`).
- `warn-opening-self` warns about a door or window itself: `<Porta|Janela> <id> sai da parede`, `é mais alta que a parede`, or `sobrepõe a <porta|janela> <id>`. Only pieces turn orange.
- `warn-clear` removes the box and the orange colour when nothing is wrong.

## How to get to it (user POV)

- Load the app: the sample already has one warning.
- Drag a piece onto or off an opening.
- Edit a piece's `Offset` or `Elevação` in the properties panel, or add a piece on a wall from the palette (see `ui-shell.md`).

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`.

- **Initial warning.** Run `$V state`. `warnings` is `["Nicho sobrepõe a janela"]` and `Nicho.warning` is true. Run `$V aria placement-warnings/initial.txt`. The snapshot lists the item in a list named `Avisos de posicionamento`.
- **Clear it.** Drag the niche past the window. Run `$V drag Nicho --along 1000`. `after` has `warnings: []`, `Nicho.warning` false, and Nicho at `plan_mm.x 300`.
- **Live while dragging.** In that drag's JSON, `during` already shows `warnings: []` before release.
- **Bring it back.** Run `$V drag Nicho --along -1000`. Nicho is back at `plan_mm.x 1300` and `warnings` is again `["Nicho sobrepõe a janela"]`.
- **Outside the wall.** Run `$V reset`, `$V tree-select Prateleira shelf`, then `$V prop-set Offset 5000`. `after.warnings` includes `Prateleira sai da parede` and Prateleira has `warning: true`.
- **Over a zone.** Run `$V reset`, `$V tree-select Parede w2 · 3000 mm`, `$V palette Prateleira`, then `$V prop-set Elevação 300`. `after.warnings` includes `Prateleira sobrepõe uma zona impedida` (the radiator spans elevation 100–700).
- **Over the door.** Run `$V reset`, `$V tree-select Parede w1 · 4000 mm`, `$V palette Prateleira`, then `$V prop-set Offset 800`. `after.warnings` includes `Prateleira sobrepõe a porta`.
- **Over another piece.** Run `$V reset`, `$V tree-select Parede w3 · 4000 mm`, `$V palette Nicho`, `$V prop-set Offset 2500`, then `$V prop-set Elevação 1800`. `after.warnings` includes `Nicho sobrepõe a peça Nicho`, once for each of the two niches.
- **An opening outside its wall.** Run `$V reset`, `$V tree-select Janela window`, then `$V prop-set Offset 3500`. `after.warnings` is `["Janela window sai da parede"]`. The Nicho warning is gone too, because the window no longer covers it.
- **Proof.** Run `$V shot placement-warnings/warned.png` and `$V shot placement-warnings/clear.png` at the matching states. The box and the orange piece appear in one image and not in the other.

## Gotchas

- Dragging alone reaches only `warn-opening` and `warn-clear`, because a drag clamps to the face and keeps the piece on its wall. The other warnings need the properties panel (an `Offset` past the face end, an `Elevação` into a zone) or a second piece added from the palette, as in the steps above. The palette puts a new piece centred on the wall, 1200 mm up.
- The box has `pointer-events-none`; it never blocks a drag under it.
- When there are no warnings, the list element is absent, so the ARIA snapshot shows only `main`. Absence is the proof of `warn-clear`.

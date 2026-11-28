# Placement warnings

When a piece's placement is a problem, the piece turns orange and a sentence appears in the warnings box at the top-left (`Avisos de posicionamento`), such as `Nicho sobrepõe a janela`. Warnings are advisory: the move still happens. The warnings update live while dragging and disappear when the problem is fixed.

## Sub-features

- `warn-opening` warns about a piece over a door or window (`<Peça> sobrepõe a porta|janela`).
- `warn-zone` warns about a piece over a forbidden wall zone (`<Peça> sobrepõe uma zona impedida`).
- `warn-piece` warns about two pieces overlapping (`<Peça> sobrepõe a peça <Outra>`).
- `warn-outside` warns about a piece outside its wall (`<Peça> sai da parede`).
- `warn-clear` removes the box and the orange colour when nothing is wrong.

## How to get to it (user POV)

- Load the app: the sample already has one warning.
- Drag a piece onto or off an opening.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`.

- **Initial warning.** Run `$V state`. `warnings` is `["Nicho sobrepõe a janela"]` and `Nicho.warning` is true. Run `$V aria placement-warnings/initial.txt`. The snapshot lists the item in a list named `Avisos de posicionamento`.
- **Clear it.** Drag the niche past the window. Run `$V drag Nicho --along 1000`. `after` has `warnings: []`, `Nicho.warning` false, and Nicho at `plan_mm.x 300`.
- **Live while dragging.** In that drag's JSON, `during` already shows `warnings: []` before release.
- **Bring it back.** Run `$V drag Nicho --along -1000`. Nicho is back at `plan_mm.x 1300` and `warnings` is again `["Nicho sobrepõe a janela"]`.
- **Proof.** Run `$V shot placement-warnings/warned.png` and `$V shot placement-warnings/clear.png` at the matching states. The box and the orange piece appear in one image and not in the other.

## Gotchas

- Only `warn-opening` (window) and `warn-clear` are reachable from the UI today. The sample has one piece per wall, and pieces can't change wall, so `warn-piece` can't happen. Dragging clamps to the wall, so `warn-outside` can't happen. No piece hangs on `w2`, where the radiator zone is, so `warn-zone` can't happen. The door is on `w1`, which has no piece. Report these as unreachable with that reason. They are covered only by unit tests (`src/model/placement.test.ts`) until stage 5/6 adds pieces and openings through the UI.
- The box has `pointer-events-none`; it never blocks a drag under it.
- When there are no warnings, the list element is absent, so the ARIA snapshot shows only `main`. Absence is the proof of `warn-clear`.

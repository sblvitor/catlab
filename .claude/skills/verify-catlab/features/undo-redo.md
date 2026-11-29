# Undo and redo

Every committed change to the project is one history step: a piece move, a wall drawn in the plan (see `draw-walls.md`), a door, window or zone placed, a property value, a piece added from the palette, and a delete. A change that leaves the project as it was adds no step. Ctrl+Z (Cmd+Z on macOS) undoes it, and Ctrl+Shift+Z or Ctrl+Y redoes it. Warnings follow the restored state. A cancelled drag (Escape) adds no step.

## Sub-features

- `undo` restores the previous placement with Ctrl+Z.
- `redo-shift` reapplies it with Ctrl+Shift+Z.
- `redo-y` reapplies it with Ctrl+Y.
- `undo-cancel-noop` records no step for an Escape-cancelled drag.

## How to get to it (user POV)

- With focus anywhere on the page outside a text field, the 2D plan included, press the shortcut.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`.

- **Make a step.** Drag the niche off the window. Run `$V drag Nicho --along 1000`. `after` Nicho is at `plan_mm.x 300` and `warnings` is `[]`.
- **Undo.** Press Ctrl+Z. Run `$V key Control+z`. `after` Nicho is back at `plan_mm.x 1300` and `warnings` is `["Nicho sobrepõe a janela"]`.
- **Redo with Shift.** Run `$V key Control+Shift+z`. `after` Nicho is at `plan_mm.x 300` and `warnings` is `[]`.
- **Redo with Y.** Run `$V key Control+z`, then `$V key Control+y`. Each `after` alternates the same two states.
- **Cancel adds no step.** Run `$V drag Nicho --along -500 --escape`, then `$V key Control+z`. `after` is `plan_mm.x 1300`: the undo went to the state before the committed drag, not the cancelled one.
- **Proof.** Run `$V shot undo-redo/after-undo.png` and `$V shot undo-redo/after-redo.png`. The `key` JSON in `actions.jsonl` has `before` and `after` for each press.

## Gotchas

- Undo at the start of history is a no-op; `before` equals `after`.
- In a properties field, undo and redo still act on the project once the field has no uncommitted draft (see `ui-shell.md`). In other text fields, such as the palette search, shortcuts are ignored.
- A reload (`$V reset`) clears history, and so does opening a file.

# UI shell: toolbar, tree, properties, palette, save and open

A toolbar runs across the top: the tools (`Selecionar`, `Parede`, `Porta`, `Janela`, `Zona impedida`, one pressed at a time), the `Planta 2D` toggle, then `Desfazer`, `Refazer`, `Abrir`, `Salvar`, `Apagar seleção` and `Paleta`. Below it, a resizable sidebar holds the project tree (each wall, with its doors, windows, zones and pieces under it) above the properties of the selected item, then the 3D view, with the optional 2D plan between them. A hint line runs along the bottom. Selecting a tree row, or clicking an item in 3D with `Selecionar`, selects that item: the tree row is highlighted, and both views draw the selected wall, door, window, zone or piece in blue. The properties panel edits the selected item's sizes and offsets in millimetres and its side, one undo step per committed value, and its `Apagar` button (or the Delete key) deletes it. The command palette lists every action, including `Adicionar <peça>` for each catalog piece, which puts the piece on the room-facing face of the selected wall (or the wall of the selected item), centred, 1200 mm up, and selects it. `Salvar` (Ctrl+S) downloads the project as `catlab.json`; `Abrir` (Ctrl+O) reads such a file back, and a file that fails validation shows an error toast and leaves the current project alone.

## Sub-features

- `toolbar-tools` switches the tool; the pressed toggle is `tool`. `v` picks `Selecionar`. `Planta 2D` (`p`) shows or hides the plan.
- `toolbar-history` runs undo and redo; each button is disabled (`toolbar[].disabled`) when there is nothing to do.
- `tree` lists walls as `Parede <id> · <length> mm`, their items as `Porta <id>`, `Janela <id>`, `Zona <id>` or `<Peça> <id>`, and floor zones under `Zonas de piso`.
- `select-tree` selects from the tree; `select-3d` selects a wall, door, window, zone or piece by clicking it in 3D with `Selecionar`. A click that ends a camera drag selects nothing. A selection whose item disappears (delete, undo, open) is dropped.
- `properties` shows the title (`Janela window`, `Peça p1 · Prateleira`) and fields: wall `Espessura`, `Altura`; door `Offset`, `Largura`, `Altura`, `Abre para` (`Esquerdo`/`Direito`), `Dobradiça` (`Início`/`Fim`); window the same plus `Peitoril`; wall zone `Lado`, `Offset`, `Elevação`, `Largura`, `Altura`; piece `Lado`, `Offset`, `Elevação`.
- `properties-undo` makes each committed value one step that Ctrl+Z undoes.
- `delete` removes the selection with the Delete key, `Apagar seleção` or the properties `Apagar` button; undo brings it back, selected again.
- `palette-add` adds a piece from the palette on the selected wall and selects it.
- `save` downloads `catlab.json`, which the app's own parser accepts.
- `open` replaces the project with a saved file, clears history and the selection, and refits both views.
- `open-confirm` asks `Descartar alterações?` first when the project changed since the last save or open. `Cancelar` keeps the current project; `Descartar e abrir` opens the file.
- `enquadrar` refits the 3D view to the room with `f` (or `Enquadrar` in the palette), without changing the project.
- `open-invalid` shows a toast `Não foi possível abrir <file>` with the path and reason, such as `walls.w2.a: canto n9 não existe`, and keeps the project.

## How to get to it (user POV)

- Click a tool in the toolbar, a row in the tree on the left, or an item in the 3D view.
- Type a value in a properties field and press Enter or leave the field.
- Press Delete, or click `Apagar`, with focus outside a text field.
- Click `Paleta` (or press Ctrl+K), type `Prateleira`, press Enter.
- Click `Salvar` or press Ctrl+S; click `Abrir` or press Ctrl+O and pick a `.json` file.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`. `tree` has 9 rows, nothing is `selected`, `properties` is null, and `toolbar` shows `Desfazer` and `Refazer` disabled.
- Commands that read the shell print `before` and `after` with `tree`, `properties`, `toolbar`, `toasts`, `scene` (with `selected` on each wall, opening and zone), `plan` and `pieces[].selected`.

- **Tools from the toolbar.** Run `$V tool Janela`. `after.tool` is `Janela`. Run `$V key v`: `tool` is `Selecionar`. Run `$V reset`.
- **Select in 3D.** Run `$V click 4075 400 --h 2000` (the outer face of `w2`). The `Parede w2 · 3000 mm` row is `selected`, `properties.title` is `Parede w2`, and `w2` is `selected` in `scene.walls`. Run `$V click 2100 3000 --h 1600` (the window pane): `Janela window` is selected instead. Run `$V shot ui-shell/select-3d.png` (blue pane), then `$V reset`.
- **Select the window.** Run `$V tree-select Janela window`. The `Janela window` row is `selected`, the window is `selected` in `scene.openings`, and `properties` is `{title: "Janela window", fields: [Offset 1500, Largura 1200, Altura 1200, Peitoril 1000]}`. Run `$V shot ui-shell/window-selected.png` (blue window pane in 3D).
- **Change the sill.** Run `$V prop-set Peitoril 700`. The `Peitoril (mm)` field reads `700` and `Desfazer` is enabled. Run `$V shot ui-shell/sill-700.png`: the window in the back wall in 3D starts lower than in `window-selected.png`.
- **Undo the sill.** Run `$V tree-select Janela window` (moves focus out of the field), then `$V key Control+z`. `Peitoril (mm)` reads `1000`, `Desfazer` is disabled and `Refazer` enabled. Run `$V shot ui-shell/sill-undo.png`.
- **Add a shelf from the palette.** Run `$V tree-select Parede w3 · 4000 mm`, then `$V palette Prateleira`. `action.highlighted` is `Adicionar Prateleira`. `after.pieces` gains `Prateleira#2` at `plan_mm {x: 2000, y: 2800}`, `bottom_mm 1200`, `selected: true`; the tree has a selected `Prateleira p1` row; `properties.title` is `Peça p1 · Prateleira`; `warnings` adds `Prateleira sobrepõe a janela`. Run `$V shot ui-shell/palette-added.png` (blue-outlined shelf under the window).
- **Delete and undo.** Run `$V key Delete`. `Prateleira#2` and the `Prateleira p1` row are gone and `properties` is null. Run `$V key Control+z`. The shelf is back, selected, and the properties show it again. Run `$V shot ui-shell/delete-undo.png`.
- **Save.** Run `$V save ui-shell/saved.json`. `suggested` is `catlab.json` and `parsed` is `{ok: true, walls: 4, pieces: 3}`. `$V save ui-shell/saved-key.json --key` does the same through Ctrl+S.
- **Open it.** Run `$V reset` (2 pieces), then `$V open-file <evidence>/ui-shell/saved.json`. `after.pieces` has `Prateleira#2` again at `{x: 2000, y: 2800}`, the tree has 10 rows, and `Desfazer` is disabled (fresh history). Run `$V shot ui-shell/opened.png`.
- **Open a broken file.** Write a copy with `w2`'s `a` changed to `n9`, for example `sed 's/"a": "n2"/"a": "n9"/' saved.json > broken.json`. Run `$V open-file <evidence>/ui-shell/broken.json --key`. `after.toasts` is `["Não foi possível abrir broken.jsonwalls.w2.a: canto n9 não existe"]` and `pieces`, `tree` and `scene.walls` equal `before`. Run `$V shot ui-shell/open-broken.png`.
- **Door fields.** Run `$V reset`, then `$V tree-select Porta door`. `properties.fields` labels are `Offset (mm)`, `Largura (mm)`, `Altura (mm)`, `Abre para`, `Dobradiça`.
- **Open over unsaved changes.** Then run `$V prop-set Largura 900`, `$V tree-select Parede w3 · 4000 mm`, and `$V open-file <evidence>/ui-shell/saved.json`. `after.alert` is `{title: "Descartar alterações?", buttons: ["Cancelar", "Descartar e abrir"]}`. Run `$V shot ui-shell/open-confirm.png`. `$V button Cancelar` closes it with the tree still at 9 rows. Run `open-file` again, then `$V button Descartar e abrir`: the tree has 10 rows and `Desfazer` is disabled.
- **Enquadrar.** Run `$V reset`, `$V zoom --delta -400`, then `$V key f`. `after.zoom3d` is back below `before.zoom3d`, and the project is unchanged.

## Gotchas

- `palette` clicks the `Paleta` button by default; `--key` presses Ctrl+K.
- After `prop-set`, focus stays in the field (`properties.focused`). There, Ctrl+Z reverts a typed but uncommitted draft first, then Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo the project. Other shortcuts, Delete included, are ignored in the field, so move focus (`tree-select`) before `key Delete`.
- `tree-select` matches the row label exactly, including the `·` and the length: `$V tree-select Parede w3 · 4000 mm`.
- A new piece goes on the wall's room-facing face. On `w1` and `w2` that face points away from the default camera, so add on `w3` or `w4` to see it, or orbit.
- `save` checks the download with the app's own `parseProject` in the page; that is a read, not a mutation. `open-file` takes a path on this machine; keep files under the evidence dir.
- The 3D view spans x 301–1280 in the 1280 px window with the plan hidden, and half of that with the plan shown.
- `open-file` reports the confirm dialog in `after.alert` instead of loading the file; answer it with `$V button`. The **Open it** step loads straight away only because it runs right after `reset`.

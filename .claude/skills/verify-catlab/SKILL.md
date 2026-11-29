---
name: verify-catlab
description: Launch catlab (the Vite + React Three Fiber 3D cat-shelf editor) in an isolated headless Chrome, drive it like a user (draw walls and place doors, windows and blocked zones in the 2D plan, drag pieces on wall faces, orbit, undo/redo with keyboard, select and edit items in the tree and properties panel, add pieces from the command palette, save and open project files), and capture proof (plan and scene state JSON, dimensions, warnings, screenshots). Use when you need to show that a catlab change works in the real app, not just in Vitest.
---

# Verify catlab

catlab is a single-page web app (`src/App.tsx`) that shows the hard-coded `sampleProject` room at load:

- Top: a ui-sdk toolbar (`aria-label="Barra de ferramentas"`) with the plan tools as toggles (`Parede`, `Porta`, `Janela`, `Zona impedida`, in a group named `Ferramentas da planta`), then `Desfazer`, `Refazer`, `Abrir`, `Salvar`, `Apagar seleção` and `Paleta`.
- Left sidebar: the project tree (`aria-label="Projeto"`) above the properties panel of the selected item (`section[aria-label="Propriedades"]`), split by resizable handles.
- Middle: the 2D plan (`src/plan/PlanView.tsx`), an SVG (`aria-label="Planta"`). The wall tool places corners with snapping, digits + Enter give a typed length, and each wall shows a dimension. The other tools place a door, window or blocked wall zone on the hovered wall. The plan draws openings and wall zones, and the selected one in blue. A status line under it (`aria-live`) says what the next click does.
- Right: the 3D view (`src/view3d/Viewer.tsx`), a WebGL canvas. Pieces (Prateleira, Nicho, Ponte from `src/model/catalog.ts`) hang on wall faces and can be dragged; pressing one selects it (blue outline). A floating list (`aria-label="Avisos de posicionamento"`) shows placement warnings.

Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo, Delete deletes the selection, Ctrl+S saves, Ctrl+O opens and Ctrl+K opens the command palette, F (Enquadrar) refits the 3D. In a properties field, Ctrl+Z first reverts an uncommitted draft, then undo and redo act on the project; every other shortcut is ignored there and in other text fields (palette search). Salvar downloads `catlab.json`; Abrir reads one back and shows a toast when the file is invalid. A reload resets to the sample. Pieces are not drawn in the plan.

All driving goes through one helper, `bin/catlab-verify`, run from the repo root:

```sh
V=.claude/skills/verify-catlab/bin/catlab-verify
```

## Launch

```sh
eval "$($V up)"        # prints `export CATLAB_RUN=<id>`; eval it so later commands find the run
```

`up` does all of this, then returns:

- Installs repo deps if `node_modules` is missing, and the driver's own `playwright-core` (in `driver/node_modules`, gitignored).
- Starts Vite on a free 127.0.0.1 port with `--strictPort --bypass-lock`. Vite 8 refuses a second dev server per project otherwise, and the user often has their own `pnpm dev` on :5173. Never drive that one.
- Starts a headless Chromium (newest in `~/.cache/ms-playwright`, or `$CATLAB_CHROME`) with its own profile and a free CDP port, at `nice 10`. WebGL runs on the machine's GPU (`--use-angle=gl-egl`) when `/dev/dri/renderD*` is usable. If the GPU gives no hardware WebGL, `up` says so on stderr and relaunches on SwiftShader. `CATLAB_GL=gpu|swiftshader` forces either.
- Loads the app and waits until it is usable: the plan has fitted its view, the R3F scene has a wall mesh for each plan wall, and the camera has stopped moving. drei `<Bounds>` animates the initial fit, and again when the first wall appears in an empty project or on Enquadrar (`f`).

SwiftShader renders on the CPU. For as long as a command is attached it keeps about 6 cores busy, because the R3F canvas redraws every frame. On the GPU the same run costs under one core, so keep the default unless the GPU path fails. With either backend Chrome is idle between commands.

It prints `ready: <url> (evidence: <dir>)` on stderr. If startup fails, it kills what it started and exits non-zero. Each run is fully isolated (own port, browser, profile, in-memory state), so parallel runs are safe.

Teardown: `$V down` (see Cleanup).

## Doctor

Run first, and whenever anything looks off. It is read-only:

```sh
$V doctor
```

It checks that the Vite pid is alive, the port is owned by this run's Vite process group, the URL serves `<title>catlab</title>`, Chrome is alive, and CDP answers. It prints the WebGL renderer (`info webgl (gpu): ANGLE (Intel, Mesa …)`, or a `SwiftShader` string on the CPU fallback). It prints the git HEAD at launch vs now: Vite hot-reloads, but a changed HEAD means you should relaunch for a clean proof. It also lists the pieces with `(hidden)` when they can't be grabbed from the current camera, plus the warning count. Any `FAIL` exits 1: run `$V down` and `up` again rather than repairing in place.

## Drive

Every command prints JSON and appends `{at, command, args, result}` to `<evidence>/actions.jsonl`. A command takes about 0.8 s, `reset` about 2 s, and `orbit` about 4 s because it waits out the camera's damping. A locator that matches nothing, such as a mistyped tree label or button name, fails after 5 s.

| Command | What the user does | Output |
|---|---|---|
| `$V state` | looks at the screen | `{ready, title, cursor, zoom3d, warnings[], walls3d, plan, tree, properties, toolbar, palette, alert, toasts, pieces[]}` |
| `$V plan-move <x> <y>` | moves the mouse over the plan to plan point (x, y) in mm | `{action, before, after}` with `walls3d` and `plan` only |
| `$V plan-click <x> <y>` | moves there and left-clicks (places a corner, or a door/window/zone with a place tool; focuses the plan) | same |
| `$V plan-tool <Label>` | clicks the tool toggle with that label in the toolbar (`Parede`, `Porta`, `Janela`, `Zona impedida`; focuses the plan) | same |
| `$V type <text>` | types on the keyboard into the focused element, e.g. `type 3000` after a plan click | same |
| `$V plan-zoom --delta <n> [--at <x> <y>]` | scrolls the wheel over the plan centre, or over a plan point (positive = zoom out) | same |
| `$V plan-pan --dx <px> --dy <px>` | right-drags on the plan | same, plus `viewBox {before, after}` |
| `$V drag <Name> --along <mm> --up <mm> [--escape] [--force]` | presses on the piece, drags it along its wall face (`--along` = +offset direction of the wall, `--up` = +elevation), releases (or presses Escape before releasing) | `{action, started, before, during, after}`; exit 3 if the grab didn't start |
| `$V key <combo>` | presses a key on whatever has focus: `Control+z`, `Control+Shift+z`, `Control+y`, `Delete`, `Escape`, `Enter`, `Backspace` | `{action, before, after}` |
| `$V orbit --dx <px> --dy <px>` | left-drags on empty space near the canvas's bottom-right to rotate the camera | `{action, before, after}` |
| `$V zoom --delta <n>` | scrolls the wheel over the canvas centre (negative = zoom in) | `{action, before, after}` |
| `$V tree-select <label>` | clicks the tree row with exactly that label (`Janela window`, `Parede w3 · 4000 mm`) | `{action, before, after}` with the shell fields below and pieces without screen data |
| `$V prop-set <Label> <mm>` | clicks the `<Label> (mm)` field in the properties panel, selects its text, types the value, presses Enter | same |
| `$V prop-side <Esquerdo\|Direito>` | picks the side in the properties panel | same |
| `$V button <Label>` | clicks a button by exact name: `Desfazer`, `Refazer`, `Abrir`, `Salvar`, `Apagar seleção`, `Paleta`, or the properties `Apagar` | same |
| `$V palette <query> [--key]` | clicks `Paleta` (or presses Ctrl+K), types the query, presses Enter on the highlighted command | same, plus `action.highlighted` and `during.palette` (the listed commands) |
| `$V save <file.json> [--key]` | clicks `Salvar` (or Ctrl+S) and keeps the download under the evidence dir | `{suggested, saved, parsed}`; `parsed` is the app's own `parseProject` result on the file |
| `$V open-file <path> [--key]` | clicks `Abrir` (or Ctrl+O) and picks the file in the file chooser | `{action, before, after}` |
| `$V reset` | reloads the page (back to `sampleProject`, default camera) | same as `state` |
| `$V shot <file.png>` / `$V aria <file.txt>` | — | screenshot / ARIA snapshot written under the evidence dir |

`pieces[]` entries are the stable handles:

- `name`: the catalog name (`Prateleira`, `Nicho`, `Ponte`; `Nicho#2` for duplicates). Pieces are found by box size in the live scene, not by coordinates.
- `plan_mm`: the centre in plan millimetres (x right, y up, as in the model).
- `bottom_mm`: the elevation of the piece's bottom.
- `wallDir`: a unit vector in plan for the wall's `a→b` direction, which is what `--along` follows.
- `warning`: true when the piece renders orange (it is in the warnings list).
- `screen`: its pixel centre.
- `grabbable`: true when a press at `screen` would reach this piece. False means another object covers it, or the camera looks straight down its wall face.

Changes in `plan_mm` and `bottom_mm` are the observable proof of a move. The offset change equals `--along`, snapped to 10 mm and clamped to the face.

`plan` is read from the plan's DOM, in plan millimetres:

- `tool`: the label of the pressed tool toggle (`Parede`, `Porta`, `Janela`, `Zona impedida`).
- `walls[]`: `{id, from: [x, y], to: [x, y]}`, the centreline of each wall polygon, in model order.
- `openings[]`: `{id, kind: "door"|"window", wall, offset, width}`, in model order. Doors add `swing: {side: "left"|"right", hinge: "start"|"end"}`, the face the leaf opens toward and the end of the opening it hinges on.
- `zones[]`: `{id, kind: "wall", side, wall, offset, width}` for wall zones, `{id, kind: "floor"}` for floor zones.
- `preview`: `{what: "door"|"window"|"zone", problem}` while a place tool hovers a wall, else null. `problem` is null, `no-room`, `taller-than-wall` or `overlaps-opening`; with a problem the preview is red and a click does nothing.
- `dimensions[]`: `{for, text, at}`, one per wall (`for` is the wall id, `at` is the label position in plan mm, so it shows which side of the wall the dimension sits on) plus `for: "preview"` for the live dimension while drawing a wall or placing an item (its width).
- `status`: the status line text. `Clique para começar uma parede` means the wall tool is idle; `Clique o próximo canto…` means a wall is being drawn; `Comprimento: <n> mm…` shows the typed buffer. With a place tool it starts `Clique numa parede para pôr…`, `Largura: <n> mm…` with a typed width, or names the problem.
- `focused`: true when the plan has keyboard focus, so `type` and `key Enter` reach it.
- `selected`: ids of the walls, openings and zones drawn as selected.

The shell fields come from the DOM:

- `tree[]`: `{label, level, selected}` for each rendered tree row; rows under a collapsed wall are not rendered.
- `properties`: `{title, fields: [{label, value}], focused}` for the selected item, or null. `focused` is the label of the field that has keyboard focus. Numeric labels end in ` (mm)`; `Lado` and a door's `Abre para` read `Esquerdo` or `Direito`, and `Dobradiça` reads `Início` or `Fim`. `prop-side` clicks any of these options by its name.
- `toolbar[]`: `{label, disabled}` for the toolbar buttons after the tool toggles.
- `palette`: the command labels while the palette is open, else null.
- `alert`: `{title, description, buttons[]}` while a confirmation (alert dialog) is open, else null.
- `toasts[]`: the text of each toast, title and description run together.
- `pieces[].selected`: true when the piece has the blue selection outline.

`walls3d` counts the wall meshes in the R3F scene, which is the 3D side of the same proof. `zoom3d` is the 3D camera zoom, which changes on a refit or a wheel zoom.

`plan-move`/`plan-click` map plan millimetres to the screen through the plan SVG's own `getScreenCTM()` (y negated) and refuse a point outside the plan with a hint to zoom out. Clicks then land wherever the app's snapping puts them, so assert on `plan.walls`, not on the coordinates you passed.

How it reads the scene: the driver imports the app's own pre-bundled `@react-three/fiber` module (the exact `?v=` URL the page loaded) and `/src/model/catalog.ts`, and reads `_roots.get(canvas).store`. This is read-only. Every mutation goes through real mouse and keyboard input. Never call `execute`, `apply`, or store setters from `page.evaluate` as "proof".

Default camera (sample room, 1280×800 window, 3D canvas at x 791–1280): Nicho is grabbable, and Prateleira is hidden behind the front wall `w1`. `orbit --dx -80` from a fresh `reset` exposes Prateleira. Feature recipes are in `features/`; read `features/README.md` first.

## Evidence

Evidence lives in `<repo>/.verify/catlab/<run-id>/` (gitignored), or under `$CATLAB_EVIDENCE_ROOT` if set:

- `run.json`: ports, pids, Chrome binary, git HEAD, and whether `src/` was dirty at launch.
- `actions.jsonl`: every action with its before/during/after scene state.
- `*.png` / `*.txt`: your `shot` / `aria` captures.
- `vite.log`: copied in at teardown.

Proof standards:

- Drive the real user path: clicks on the plan, mouse drags on the canvas, and keyboard shortcuts. A drag only counts when `started: true` and `after` differs from `before` as expected. A wall only counts when it shows in both `plan.walls` and `walls3d`.
- Capture the action and the resulting state: keep the `drag`/`key` JSON (it's in `actions.jsonl`) and take a `shot` after each state you claim. For warnings, assert both `warnings[]` text and the piece's `warning` colour.
- Prove undo with a second observation: after `key Control+z`, the piece is back at its previous `plan_mm`/`bottom_mm` and the warnings revert, or the last wall is gone from `plan.walls` and `walls3d` drops by one.
- No mocks. The app has no backend, and the only "side effect" is in-memory history, which you observe through undo/redo.
- Name the evidence dir in your report and cite specific files.

## Cleanup

```sh
$V down
```

This kills exactly the two process groups this run started (Vite and Chrome, each launched with `setsid`), deletes the scratch dir `${XDG_RUNTIME_DIR:-/tmp}/catlab-verify/<run-id>` (state + Chrome profile), copies `vite.log` into the evidence dir, and leaves the evidence dir intact. Never `pkill vite`/`pkill chrome`: the user's own dev server and browser look the same. Run `down` after failed attempts too. Old evidence dirs can be deleted by hand when no longer needed.

## Helpers

- `bin/catlab-verify`: the entry point above (bash). `up`/`doctor`/`down`/`reset` live here.
- `driver/driver.mjs`: the browser half (Playwright over CDP). It is invoked by `catlab-verify`; you shouldn't need to call it directly (`node driver/driver.mjs <runDir> <command> [args]`).
- Env overrides: `CATLAB_CHROME` (browser binary), `CATLAB_GL` (`gpu` or `swiftshader`), `CATLAB_EVIDENCE_ROOT`, `CATLAB_RUNS_ROOT`.

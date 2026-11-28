---
name: verify-catlab
description: Launch catlab (the Vite + React Three Fiber 3D cat-shelf editor) in an isolated headless Chrome, drive it like a user (drag pieces on wall faces, orbit, undo/redo with keyboard), and capture proof (scene state JSON, warnings, screenshots). Use when you need to show that a catlab change works in the real app, not just in Vitest.
---

# Verify catlab

catlab is a single-page web app. The only user surface today is a WebGL canvas (`src/view3d/Viewer.tsx`) showing the hard-coded `sampleProject` room. Pieces (Prateleira, Nicho, Ponte from `src/model/catalog.ts`) hang on wall faces and can be dragged. A floating list (`aria-label="Avisos de posicionamento"`) shows placement warnings. Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo and redo. Nothing is persisted: a reload resets to the sample. There is no 2D plan, toolbar, or save/load yet (see `docs/PLAN.md` stages 4–6). When those land, add them to `features/`.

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
- Starts a headless Chromium (newest in `~/.cache/ms-playwright`, or `$CATLAB_CHROME`) with SwiftShader WebGL, its own profile, and a free CDP port.
- Loads the app and waits until it is usable: the R3F scene contains the pieces and the camera has stopped moving. drei `<Bounds>` animates the initial fit.

It prints `ready: <url> (evidence: <dir>)` on stderr. If startup fails, it kills what it started and exits non-zero. Each run is fully isolated (own port, browser, profile, in-memory state), so parallel runs are safe.

Teardown: `$V down` (see Cleanup).

## Doctor

Run first, and whenever anything looks off. It is read-only:

```sh
$V doctor
```

It checks that the Vite pid is alive, the port is owned by this run's Vite process group, the URL serves `<title>catlab</title>`, Chrome is alive, and CDP answers. It prints the git HEAD at launch vs now: Vite hot-reloads, but a changed HEAD means you should relaunch for a clean proof. It also lists the pieces with `(hidden)` when they can't be grabbed from the current camera, plus the warning count. Any `FAIL` exits 1: run `$V down` and `up` again rather than repairing in place.

## Drive

Every command prints JSON and appends `{at, command, args, result}` to `<evidence>/actions.jsonl`.

| Command | What the user does | Output |
|---|---|---|
| `$V state` | looks at the screen | `{ready, title, cursor, warnings[], pieces[]}` |
| `$V drag <Name> --along <mm> --up <mm> [--escape] [--force]` | presses on the piece, drags it along its wall face (`--along` = +offset direction of the wall, `--up` = +elevation), releases (or presses Escape before releasing) | `{action, started, before, during, after}`; exit 3 if the grab didn't start |
| `$V key <combo>` | presses a key with focus on the page: `Control+z`, `Control+Shift+z`, `Control+y`, `Escape` | `{action, before, after}` |
| `$V orbit --dx <px> --dy <px>` | left-drags on empty space near the canvas's bottom-right to rotate the camera | `{action, before, after}` |
| `$V zoom --delta <n>` | scrolls the wheel over the canvas centre (negative = zoom in) | `{action, before, after}` |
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

How it reads the scene: the driver imports the app's own pre-bundled `@react-three/fiber` module (the exact `?v=` URL the page loaded) and `/src/model/catalog.ts`, and reads `_roots.get(canvas).store`. This is read-only. Every mutation goes through real mouse and keyboard input. Never call `execute`, `apply`, or store setters from `page.evaluate` as "proof".

Default camera (sample room, 1280×800): Nicho is grabbable, and Prateleira is hidden behind the front wall `w1`. `orbit --dx -150` from a fresh `reset` exposes Prateleira. Feature recipes are in `features/`; read `features/README.md` first.

## Evidence

Evidence lives in `<repo>/.verify/catlab/<run-id>/` (gitignored), or under `$CATLAB_EVIDENCE_ROOT` if set:

- `run.json`: ports, pids, Chrome binary, git HEAD, and whether `src/` was dirty at launch.
- `actions.jsonl`: every action with its before/during/after scene state.
- `*.png` / `*.txt`: your `shot` / `aria` captures.
- `vite.log`: copied in at teardown.

Proof standards:

- Drive the real user path: mouse drags on the canvas and keyboard shortcuts. A drag only counts when `started: true` and `after` differs from `before` as expected.
- Capture the action and the resulting state: keep the `drag`/`key` JSON (it's in `actions.jsonl`) and take a `shot` after each state you claim. For warnings, assert both `warnings[]` text and the piece's `warning` colour.
- Prove undo with a second observation: after `key Control+z`, the piece is back at its previous `plan_mm`/`bottom_mm` and the warnings revert.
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
- Env overrides: `CATLAB_CHROME` (browser binary), `CATLAB_EVIDENCE_ROOT`, `CATLAB_RUNS_ROOT`.

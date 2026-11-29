# 3D room view

Opening catlab shows the sample room in an orthographic 3D view with CAD-style edges, filling the page right of the sidebar. The walls are white with a door leaf, a window pane, and a red radiator zone; the pieces are tan, or orange when warned. In `Selecionar` the user rotates the camera by dragging empty space; with a creation tool the middle button rotates instead. The wheel zooms. `Planta 2D` (`p`) shows the 2D plan beside it, and the two share the space.

## Sub-features

- `view-load` renders the room, both pieces, and the initial warning on page load.
- `view-orbit` rotates the camera by dragging empty space.
- `view-zoom` zooms with the mouse wheel.
- `view-plan` shows and hides the 2D plan between the sidebar and the 3D view without moving the camera.

## How to get to it (user POV)

- Open the app URL. The 3D view is the large pane right of the sidebar (`ui-shell.md`).
- Left-drag on empty space to orbit (middle-drag while a creation tool is active). Scroll the wheel to zoom.
- Press `p` or click `Planta 2D` to show the plan (`draw-walls.md`); press it again to hide it.

## Driving it with catlab-verify

Preconditions:

- Baseline from `features/README.md`, freshly `$V reset`.

- **Load.** Open the app. Run `$V reset`. Output has `ready: true`, `title: "catlab"`, pieces `Prateleira` and `Nicho`, and `warnings: ["Nicho sobrepõe a janela"]`. `Nicho.warning` is true and `Prateleira.warning` is false.
- **See it.** Run `$V shot room-view/load.png`. The 3D view shows four walls, the door opening in the front-left wall, the window in the back wall with the orange Nicho over it, and the warning box top-left.
- **Orbit.** Drag empty space to the left. Run `$V orbit --dx -80`. Each piece's `screen` changes between `before` and `after`, while `plan_mm` and `bottom_mm` stay the same. Afterwards `Prateleira.grabbable` is true.
- **Zoom.** Scroll in. Run `$V zoom --delta -400`. The `screen` positions spread away from the canvas centre (the middle of the 3D view, about x≈790 in a 1280 px window, where the canvas spans x 301–1280), and the model positions don't change.
- **Proof.** Run `$V shot room-view/orbited.png`. The room is seen from a different angle with the left-wall shelf visible.
- **Show the plan.** Run `$V key p`. `plan` is no longer null and has the four walls, and `zoom3d` is unchanged. Run `$V shot room-view/plan.png`: the plan and the 3D split the space right of the sidebar. Run `$V key p` again: `plan` is null and the 3D fills the space.

## Gotchas

- Orbit has damping inertia, so a fast drag keeps rotating after release. The driver moves in small steps and waits for the camera to settle. Still, `orbit --dy` of more than ~100 px quickly ends in a straight-down view.
- In a straight-down view, no piece can be grabbed, because the press ray is parallel to the wall faces. See `drag-piece.md`.
- The radiator zone (red, on `w2`) is only visible from angles that look at the inside of the right wall.

// Browser half of catlab-verify. Connects over CDP to the Chrome that `catlab-verify up` started,
// acts on the catlab page, prints JSON, and disconnects without closing the browser.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright-core";

const [runDir, command, ...args] = process.argv.slice(2);
const state = JSON.parse(readFileSync(resolve(runDir, "state.json"), "utf8"));

const browser = await chromium.connectOverCDP(`http://127.0.0.1:${state.cdpPort}`);
const context = browser.contexts()[0];
const page = context.pages().find((p) => p.url().startsWith(state.appUrl)) ?? context.pages()[0] ?? (await context.newPage());
// Playwright's 30 s default turns a wrong label into a 30 s hang with the browser rendering the whole time.
page.setDefaultTimeout(5000);
// Moves the mouse onto the canvas corner, off the plan and the panels. A raw move, not locator.hover():
// hover's actionability wait never passed on the canvas and sat out the whole timeout on every key.
const mouseToCanvas = async () => {
  const box = await page.locator("canvas").boundingBox();
  if (box) await page.mouse.move(box.x + 5, box.y + 5);
};

// Reads the live R3F scene. It imports the exact pre-bundled module URLs the app loaded, so it
// sees the app's own instances. It only reads; it never calls setters or commands.
const inspect = () =>
  page.evaluate(async () => {
    const urls = performance.getEntriesByType("resource").map((e) => e.name);
    const fiberUrl = urls.find((u) => u.includes("/node_modules/.vite/deps/@react-three_fiber.js"));
    if (!fiberUrl) return { ready: false, reason: "R3F module not loaded yet" };
    const fiber = await import(fiberUrl);
    const { starterCatalog } = await import("/src/model/catalog.ts");
    const canvas = document.querySelector("canvas");
    const root = canvas && fiber._roots.get(canvas);
    if (!root) return { ready: false, reason: "no R3F root on the canvas" };
    const s = root.store.getState();
    s.camera.updateMatrixWorld();
    const rect = canvas.getBoundingClientRect();
    const types = Object.values(starterCatalog);
    const close = (a, b) => Math.abs(a - b) < 1e-6;
    const toScreen = (v) => {
      const p = v.clone().project(s.camera);
      return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height, ndc: [p.x, p.y] };
    };
    const firstHandlerHit = (ndc) => {
      s.raycaster.setFromCamera({ x: ndc[0], y: ndc[1] }, s.camera);
      // Mirrors R3F: raycast each handler object recursively (so child <Edges> lines count, with the
      // raycaster's line threshold), then hand the nearest hit to its closest ancestor with handlers.
      const hits = s.internal.interaction.flatMap((o) => s.raycaster.intersectObject(o, true)).sort((a, b) => a.distance - b.distance);
      let o = hits[0]?.object ?? null;
      while (o && !o.__r3f?.eventCount) o = o.parent;
      return o;
    };
    const counts = {};
    const pieces = [];
    s.scene.traverse((o) => {
      if (!o.isMesh || o.geometry?.type !== "BoxGeometry") return;
      const g = o.geometry.parameters;
      const type = types.find((t) => close(t.size.width / 1000, g.width) && close(t.size.height / 1000, g.height) && close(t.size.depth / 1000, g.depth));
      if (!type) return;
      counts[type.name] = (counts[type.name] ?? 0) + 1;
      const center = o.getWorldPosition(o.position.clone());
      const screen = toScreen(center);
      const dir = { x: Math.cos(o.rotation.y), z: -Math.sin(o.rotation.y) };
      const normal = o.position.clone().set(Math.sin(o.rotation.y), 0, Math.cos(o.rotation.y));
      const edges = o.children.find((c) => c.material?.color);
      pieces.push({
        name: counts[type.name] === 1 ? type.name : `${type.name}#${counts[type.name]}`,
        plan_mm: { x: Math.round(center.x * 1000), y: Math.round(-center.z * 1000) },
        bottom_mm: Math.round(center.y * 1000 - type.size.height / 2),
        wallDir: { x: +dir.x.toFixed(4), y: +(-dir.z).toFixed(4) },
        warning: o.material.color.getHexString() === "f08c28",
        selected: edges?.material.color.getHexString() === "2563eb",
        screen: { x: Math.round(screen.x), y: Math.round(screen.y) },
        // The app grabs by intersecting the view ray with the wall face; a ray parallel to the
        // face (camera looking straight down) can never start a drag.
        grabbable: firstHandlerHit(screen.ndc) === o && Math.abs(s.raycaster.ray.direction.dot(normal)) > 0.02,
      });
    });
    let walls3d = 0;
    const scene = { walls: [], openings: [], zones: [], preview: null, snap: null, label: null };
    s.scene.traverse((o) => {
      if (o.isMesh && o.geometry?.type === "BufferGeometry" && o.material?.type === "MeshLambertMaterial") walls3d++;
      const u = o.userData;
      if (u.wall !== undefined && u.from) scene.walls.push({ id: u.wall, from: u.from, to: u.to, selected: u.selected });
      else if (u.opening !== undefined) scene.openings.push({ id: u.opening, kind: u.kind, wall: u.wall, offset: u.offset, width: u.width, selected: u.selected });
      else if (u.zone !== undefined) scene.zones.push({ id: u.zone, wall: u.wall, side: u.side, offset: u.offset, width: u.width, selected: u.selected });
      else if (u.preview !== undefined) scene.preview = { what: u.preview, problem: u.problem };
      else if (u.snap !== undefined) scene.snap = u.snap;
    });
    scene.label = document.querySelector("[data-preview-label]")?.textContent ?? null;
    const list = document.querySelector('ul[aria-label="Avisos de posicionamento"]');
    const svg = document.querySelector('svg[aria-label="Planta"]');
    const pair = (text) => text.split(",").map(Number);
    const onWall = (el) => ({ wall: el.dataset.wall, offset: Number(el.dataset.offset), width: Number(el.dataset.width) });
    const preview = svg?.querySelector("[data-preview]");
    const plan = svg && {
      walls: [...svg.querySelectorAll("[data-wall-id]")].map((el) => ({ id: el.dataset.wallId, from: pair(el.dataset.from), to: pair(el.dataset.to) })),
      openings: [...svg.querySelectorAll("[data-opening-id]")].map((el) => ({
        id: el.dataset.openingId,
        kind: el.dataset.kind,
        ...onWall(el),
        ...(el.dataset.swingSide && { swing: { side: el.dataset.swingSide, hinge: el.dataset.hinge } }),
      })),
      zones: [...svg.querySelectorAll("[data-zone-id]")].map((el) =>
        el.dataset.kind === "wall" ? { id: el.dataset.zoneId, kind: "wall", side: el.dataset.side, ...onWall(el) } : { id: el.dataset.zoneId, kind: el.dataset.kind },
      ),
      preview: preview ? { what: preview.dataset.preview, problem: preview.dataset.problem ?? null } : null,
      dimensions: [...svg.querySelectorAll("[data-dimension-for]")].map((el) => ({
        for: el.dataset.dimensionFor,
        text: el.textContent,
        at: [Math.round(Number(el.getAttribute("x"))), Math.round(-Number(el.getAttribute("y")))],
      })),
      selected: [...svg.querySelectorAll("[data-selected]")].map((el) => el.dataset.wallId ?? el.dataset.openingId ?? el.dataset.zoneId),
    };
    const tree = document.querySelector('[aria-label="Projeto"]');
    const properties = document.querySelector('section[aria-label="Propriedades"]');
    const fieldValue = (f) => {
      const input = f.querySelector("input:not([type=hidden])");
      if (input && input.type !== "radio") return input.value;
      return f.querySelector('[role="radio"][aria-checked="true"]')?.textContent ?? null;
    };
    return {
      ready: walls3d === scene.walls.length && (svg === null || (svg.hasAttribute("viewBox") && walls3d === plan.walls.length)),
      title: document.title,
      tool: document.querySelector('[aria-label="Ferramentas"] [aria-pressed="true"]')?.textContent ?? null,
      status: document.querySelector("[aria-live]")?.textContent ?? null,
      cursor: canvas.closest(".relative")?.className.match(/cursor-[\w-]+/)?.[0] ?? null,
      zoom3d: +s.camera.zoom.toFixed(3),
      // 3 decimals is ~0.1 px at the default zoom. Finer, and settled() waits seconds for the
      // OrbitControls damping tail to stop changing digits nobody can see.
      camera: s.camera.matrixWorld.elements.concat(s.camera.zoom).map((n) => +n.toFixed(3)).join(","),
      warnings: list ? [...list.querySelectorAll("li")].map((li) => li.textContent) : [],
      walls3d,
      scene,
      plan,
      tree: tree
        ? [...tree.querySelectorAll('[data-slot="tree-item"]')].map((el) => ({
            label: el.querySelector('[data-slot="tree-label"]').textContent,
            level: Number(el.dataset.level),
            selected: el.hasAttribute("data-selected"),
          }))
        : null,
      properties: properties
        ? {
            title: properties.querySelector("h2")?.textContent ?? null,
            fields: [...properties.querySelectorAll('[data-slot="field"]')].map((f) => ({ label: f.querySelector("label")?.textContent, value: fieldValue(f) })),
            focused: document.activeElement?.closest('[data-slot="field"]')?.querySelector("label")?.textContent ?? null,
          }
        : null,
      toolbar: [...document.querySelectorAll('[aria-label="Barra de ferramentas"] [data-slot="toolbar-button"]')].map((b) => ({
        label: b.textContent,
        disabled: b.hasAttribute("data-disabled"),
      })),
      alert: (() => {
        const dialog = document.querySelector('[role="alertdialog"]');
        if (!dialog) return null;
        const text = (slot) => dialog.querySelector(`[data-slot="${slot}"]`)?.textContent ?? null;
        return { title: text("alert-dialog-title"), description: text("alert-dialog-description"), buttons: [...dialog.querySelectorAll("button")].map((b) => b.textContent) };
      })(),
      palette: document.querySelector('[role="dialog"]') ? [...document.querySelectorAll('[role="dialog"] [role="option"]')].map((o) => o.textContent) : null,
      toasts: [...document.querySelectorAll('[data-slot="toast"]')].map((t) => t.textContent),
      pieces,
    };
  });

// Waits until the scene has pieces and the camera stopped moving (drei <Bounds> animates the fit).
async function settled(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    const snap = await inspect().catch((e) => ({ ready: false, reason: String(e) }));
    if (snap.ready && last?.ready && snap.camera === last.camera) return snap;
    last = snap;
    await page.waitForTimeout(150);
  }
  throw new Error(`scene not settled: ${JSON.stringify(last)}`);
}

const strip = ({ camera: _camera, ...rest }) => rest;
const findPiece = (snap, name) => {
  const piece = snap.pieces.find((p) => p.name === name);
  if (!piece) throw new Error(`no piece named ${name}; have ${snap.pieces.map((p) => p.name).join(", ")}`);
  return piece;
};
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};

// Projects a point on the piece's face plane to the screen, by asking the camera in-page.
const screenOf = (planX, planY, heightMm) =>
  page.evaluate(
    async ([x, y, h]) => {
      const url = performance.getEntriesByType("resource").map((e) => e.name).find((u) => u.includes("/node_modules/.vite/deps/@react-three_fiber.js"));
      const fiber = await import(url);
      const canvas = document.querySelector("canvas");
      const s = fiber._roots.get(canvas).store.getState();
      const rect = canvas.getBoundingClientRect();
      const p = s.camera.position.clone().set(x / 1000, h / 1000, -y / 1000).project(s.camera);
      return { x: rect.left + ((p.x + 1) / 2) * rect.width, y: rect.top + ((1 - p.y) / 2) * rect.height };
    },
    [planX, planY, heightMm],
  );

// Maps a plan point (mm, y up) to client pixels through the plan SVG's own screen matrix.
const planScreen = async (x, y) => {
  const at = await page.evaluate(
    ([px, py]) => {
      const svg = document.querySelector('svg[aria-label="Planta"]');
      const p = new DOMPoint(px, -py).matrixTransform(svg.getScreenCTM());
      const r = svg.getBoundingClientRect();
      return { x: p.x, y: p.y, inside: p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom };
    },
    [x, y],
  );
  if (!at.inside) throw new Error(`plan point (${x}, ${y}) is off-screen; zoom out first with plan-zoom --delta 300`);
  return { x: at.x, y: at.y };
};
const planOnly = (snap) => ({ tool: snap.tool, status: snap.status, walls3d: snap.walls3d, scene: snap.scene, plan: snap.plan });
const shellOnly = ({ camera: _camera, pieces, ...snap }) => ({ ...snap, pieces: pieces.map(({ name, plan_mm, bottom_mm, warning, selected }) => ({ name, plan_mm, bottom_mm, warning, selected })) });
const exactText = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
const parseInPage = (text) =>
  page.evaluate(async (t) => {
    const { parseProject } = await import("/src/model/projectFile.ts");
    const { starterCatalog } = await import("/src/model/catalog.ts");
    const result = parseProject(t, starterCatalog);
    return result.ok ? { ok: true, walls: Object.keys(result.project.walls).length, pieces: Object.keys(result.project.pieces).length } : result;
  }, text);

let result;
switch (command) {
  case "open": {
    await page.goto(state.appUrl, { waitUntil: "load" });
    result = strip(await settled());
    break;
  }
  case "state": {
    result = strip(await settled());
    break;
  }
  case "drag": {
    // drag <piece> --along <mm> --up <mm> [--escape] [--force]
    const name = args[0];
    const along = Number(flag("along", 0));
    const up = Number(flag("up", 0));
    const before = await settled();
    const piece = findPiece(before, name);
    if (!piece.grabbable && !args.includes("--force"))
      throw new Error(`${name} is not grabbable: something covers its screen centre, or the camera looks straight down its wall face. Reset or orbit sideways (orbit --dx).`);
    // The camera is orthographic, so a world-space move maps to the same screen delta anywhere.
    const target = await screenOf(piece.plan_mm.x + along * piece.wallDir.x, piece.plan_mm.y + along * piece.wallDir.y, 0);
    const origin = await screenOf(piece.plan_mm.x, piece.plan_mm.y, 0);
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const upPx = (await screenOf(piece.plan_mm.x, piece.plan_mm.y, up)).y - origin.y;
    const from = piece.screen;
    const to = { x: from.x + dx, y: from.y + dy + upPx };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    const during = strip(await inspect());
    if (args.includes("--escape")) await page.keyboard.press("Escape");
    await page.mouse.up();
    const after = strip(await settled());
    const started = during.cursor === "cursor-grabbing";
    result = { action: { command: "drag", name, along, up, escape: args.includes("--escape"), from, to }, started, before: strip(before), during, after };
    if (!started) process.exitCode = 3;
    break;
  }
  case "key": {
    // key <combo>, e.g. Control+z, Control+Shift+z, Control+y, Escape
    const before = strip(await settled());
    await page.keyboard.press(args[0]);
    result = { action: { command: "key", combo: args[0] }, before, after: strip(await settled()) };
    break;
  }
  case "plan-move":
  case "plan-click": {
    // plan-move|plan-click <x> <y>: moves the mouse over the plan to a plan point in mm, and presses there for a click
    const [x, y] = args.map(Number);
    const before = await settled();
    const screen = await planScreen(x, y);
    await page.mouse.move(screen.x, screen.y, { steps: 4 });
    if (command === "plan-click") await page.mouse.click(screen.x, screen.y);
    result = { action: { command, plan_mm: { x, y }, screen }, before: planOnly(before), after: planOnly(await settled()) };
    break;
  }
  case "move":
  case "click": {
    // move|click <x> <y> [--h <mm>]: moves the mouse over the 3D view to the plan point (x, y) at height h (default 0), and clicks there
    const [x, y] = args.map(Number);
    const h = Number(flag("h", 0));
    const before = await settled();
    const screen = await screenOf(x, y, h);
    const box = await page.locator("canvas").boundingBox();
    if (screen.x < box.x || screen.x > box.x + box.width || screen.y < box.y || screen.y > box.y + box.height)
      throw new Error(`plan point (${x}, ${y}) at ${h} mm is off the 3D view; zoom out first with zoom --delta 300`);
    await page.mouse.move(screen.x, screen.y, { steps: 4 });
    if (command === "click") await page.mouse.click(screen.x, screen.y);
    result = { action: { command, plan_mm: { x, y }, h, screen }, before: shellOnly(before), after: shellOnly(await settled()) };
    break;
  }
  case "tool":
  case "plan-tool": {
    const label = args.join(" ");
    const before = await settled();
    await page.getByRole("button", { name: label, exact: true }).click();
    result = { action: { command, label }, before: planOnly(before), after: planOnly(await settled()) };
    break;
  }
  case "plan-zoom": {
    // plan-zoom --delta <n> [--at <x> <y>]: scrolls the wheel over the plan centre, or over a plan point (negative = zoom in)
    const delta = Number(flag("delta", 300));
    const before = await settled();
    const box = await page.locator('svg[aria-label="Planta"]').boundingBox();
    const i = args.indexOf("--at");
    const at = i === -1 ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : await planScreen(Number(args[i + 1]), Number(args[i + 2]));
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, delta);
    result = { action: { command, delta, screen: at }, before: planOnly(before), after: planOnly(await settled()) };
    break;
  }
  case "plan-pan": {
    // plan-pan --dx <px> --dy <px>: right-drags on the plan to move the view
    const dx = Number(flag("dx", 0));
    const dy = Number(flag("dy", 0));
    const before = await settled();
    const box = await page.locator('svg[aria-label="Planta"]').boundingBox();
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const origin = await page.evaluate(() => document.querySelector('svg[aria-label="Planta"]').getAttribute("viewBox"));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(start.x + dx, start.y + dy, { steps: 8 });
    await page.mouse.up({ button: "right" });
    const viewBox = await page.evaluate(() => document.querySelector('svg[aria-label="Planta"]').getAttribute("viewBox"));
    result = { action: { command, dx, dy }, viewBox: { before: origin, after: viewBox }, before: planOnly(before), after: planOnly(await settled()) };
    break;
  }
  case "tree-select": {
    const label = args.join(" ");
    const before = await settled();
    await page.locator('[aria-label="Projeto"] [data-slot="tree-label"]').filter({ hasText: exactText(label) }).click();
    result = { action: { command, label }, before: shellOnly(before), after: shellOnly(await settled()) };
    break;
  }
  case "prop-set": {
    const [label, value] = args;
    const before = await settled();
    const input = page.getByLabel(`${label} (mm)`, { exact: true });
    await input.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type(value);
    await page.keyboard.press("Enter");
    result = { action: { command, label, value }, before: shellOnly(before), after: shellOnly(await settled()) };
    break;
  }
  case "prop-side": {
    const label = args.join(" ");
    const before = await settled();
    await page.getByRole("radio", { name: label, exact: true }).click();
    result = { action: { command, label }, before: shellOnly(before), after: shellOnly(await settled()) };
    break;
  }
  case "button": {
    const label = args.join(" ");
    const before = await settled();
    await page.getByRole("button", { name: label, exact: true }).click();
    result = { action: { command, label }, before: shellOnly(before), after: shellOnly(await settled()) };
    break;
  }
  case "palette": {
    const query = args.filter((a) => a !== "--key").join(" ");
    const before = await settled();
    if (args.includes("--key")) await page.keyboard.press("Control+k");
    else await page.getByRole("button", { name: "Paleta", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.type(query);
    const during = shellOnly(await inspect());
    const highlighted = await page.locator('[role="dialog"] [role="option"][data-highlighted]').textContent().catch(() => null);
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor({ state: "hidden" }).catch(() => {});
    result = { action: { command, query, key: args.includes("--key"), highlighted }, before: shellOnly(before), during: { palette: during.palette }, after: shellOnly(await settled()) };
    break;
  }
  case "save": {
    const name = args.find((a) => !a.startsWith("--")) ?? "catlab.json";
    const path = resolve(state.evidenceDir, name);
    mkdirSync(dirname(path), { recursive: true });
    await settled();
    const press = args.includes("--key") ? page.keyboard.press("Control+s") : page.getByRole("button", { name: "Salvar", exact: true }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), press]);
    await download.saveAs(path);
    result = { action: { command, key: args.includes("--key") }, suggested: download.suggestedFilename(), saved: path, parsed: await parseInPage(readFileSync(path, "utf8")) };
    break;
  }
  case "open-file": {
    const file = resolve(args.find((a) => !a.startsWith("--")));
    const before = await settled();
    await mouseToCanvas();
    const press = args.includes("--key") ? page.keyboard.press("Control+o") : page.getByRole("button", { name: "Abrir", exact: true }).click();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), press]);
    await chooser.setFiles(file);
    await page.waitForTimeout(300);
    result = { action: { command, file, key: args.includes("--key") }, before: shellOnly(before), after: shellOnly(await settled()) };
    break;
  }
  case "type": {
    // type <text>: types on the keyboard into whatever has focus (click the plan first)
    const before = await settled();
    await page.keyboard.type(args.join(" "));
    result = { action: { command, text: args.join(" ") }, before: planOnly(before), after: planOnly(await settled()) };
    break;
  }
  case "orbit": {
    // orbit --dx <px> --dy <px> [--middle]: left-drag (middle-drag with a creation tool) near the canvas corner to rotate the camera
    const dx = Number(flag("dx", 200));
    const dy = Number(flag("dy", 0));
    const button = args.includes("--middle") ? "middle" : "left";
    const first = await settled();
    const before = strip(first);
    const box = await page.locator("canvas").boundingBox();
    const start = { x: box.x + box.width - 60, y: box.y + box.height - 60 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down({ button });
    // Many small steps keep the last pointer delta tiny, so OrbitControls damping adds little inertia.
    await page.mouse.move(start.x + dx, start.y + dy, { steps: Math.max(12, Math.ceil(Math.hypot(dx, dy) / 2)) });
    await page.mouse.up({ button });
    const last = await settled();
    result = { action: { command: "orbit", dx, dy, button }, rotated: first.camera !== last.camera, before, after: strip(last) };
    break;
  }
  case "zoom": {
    const delta = Number(flag("delta", -300));
    const before = strip(await settled());
    const box = await page.locator("canvas").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, delta);
    result = { action: { command: "zoom", delta }, before, after: strip(await settled()) };
    break;
  }
  case "shot": {
    const path = resolve(state.evidenceDir, args[0] ?? `shot-${Date.now()}.png`);
    mkdirSync(dirname(path), { recursive: true });
    await settled();
    await page.screenshot({ path });
    result = { screenshot: path };
    break;
  }
  case "aria": {
    const path = resolve(state.evidenceDir, args[0] ?? `aria-${Date.now()}.txt`);
    mkdirSync(dirname(path), { recursive: true });
    const snapshot = await page.locator("body").ariaSnapshot();
    appendFileSync(path, snapshot + "\n");
    result = { aria: path, snapshot };
    break;
  }
  case "ping": {
    const webgl = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      return gl ? gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL) : null;
    });
    result = { url: page.url(), title: await page.title(), version: browser.version(), webgl };
    break;
  }
  default:
    throw new Error(`unknown driver command ${command}`);
}

const line = JSON.stringify({ at: new Date().toISOString(), command, args, result });
appendFileSync(resolve(state.evidenceDir, "actions.jsonl"), line + "\n");
console.log(JSON.stringify(result, null, 2));
process.exit(process.exitCode ?? 0);

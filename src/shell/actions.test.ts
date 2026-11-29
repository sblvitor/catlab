import { describe, expect, it, vi } from "vitest";
import { prateleiraId, starterCatalog } from "../model/catalog";
import { openingId, pieceId, wallId } from "../model/ids";
import { sampleProject } from "../model/sample";
import { selectTool } from "../tools/tool";
import { actionForKey, createActions, type ActionContext, type KeyPress } from "./actions";
import type { Selection } from "./selection";

const actions = createActions(starterCatalog);
const byId = (id: string) => actions.find((a) => a.id === id)!;

function context(selection: Selection = null, history = { canUndo: false, canRedo: false }): ActionContext {
  return {
    project: sampleProject,
    catalog: starterCatalog,
    selection,
    tool: selectTool,
    ...history,
    execute: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    setTool: vi.fn(),
    select: vi.fn(),
    save: vi.fn(),
    open: vi.fn(),
    openPalette: vi.fn(),
    fitView: vi.fn(),
    planShown: false,
    togglePlan: vi.fn(),
  };
}

const press = (key: string, mods: Partial<KeyPress> = {}): KeyPress => ({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });

describe("actions", () => {
  it("has the tools, edit and file actions and one add per catalog piece", () => {
    expect(actions.map((a) => a.label)).toEqual([
      "Selecionar",
      "Parede",
      "Porta",
      "Janela",
      "Zona impedida",
      "Desfazer",
      "Refazer",
      "Apagar seleção",
      "Paleta de comandos",
      "Abrir",
      "Salvar",
      "Enquadrar",
      "Planta 2D",
      "Adicionar Prateleira",
      "Adicionar Nicho",
      "Adicionar Ponte",
    ]);
  });

  it("gives a reason when undo, redo or delete have nothing to act on", () => {
    const ctx = context();
    expect(byId("undo").disabled(ctx)).toBe("Nada para desfazer");
    expect(byId("redo").disabled(ctx)).toBe("Nada para refazer");
    expect(byId("delete").disabled(ctx)).toBe("Nada selecionado");
    expect(byId("undo").disabled(context(null, { canUndo: true, canRedo: false }))).toBeNull();
  });

  it("deletes the selection through its delete command", () => {
    const ctx = context({ kind: "opening", id: openingId("window") });
    byId("delete").run(ctx);
    expect(ctx.execute).toHaveBeenCalledWith({ type: "deleteOpening", openingId: "window" });
  });

  it("adds a piece on the wall of what is selected and selects it", () => {
    expect(byId("add:prateleira").disabled(context())).toBe("Selecione uma parede ou algo preso a ela");
    const ctx = context({ kind: "opening", id: openingId("window") });
    expect(byId("add:prateleira").disabled(ctx)).toBeNull();
    byId("add:prateleira").run(ctx);
    expect(ctx.execute).toHaveBeenCalledWith({
      type: "placePiece",
      piece: { id: pieceId("p1"), typeId: prateleiraId, mount: expect.objectContaining({ wallId: wallId("w3"), side: "left", elevation: 1200 }) },
    });
    expect(ctx.select).toHaveBeenCalledWith({ kind: "piece", id: "p1" });
  });

  it("switches tools", () => {
    const ctx = context();
    byId("tool:window").run(ctx);
    expect(ctx.setTool).toHaveBeenCalledWith({ kind: "place", what: "window", typed: "" });
  });

  it.each<[KeyPress, string | undefined]>([
    [press("z", { ctrlKey: true }), "undo"],
    [press("z", { metaKey: true }), "undo"],
    [press("Z", { ctrlKey: true, shiftKey: true }), "redo"],
    [press("y", { ctrlKey: true }), "redo"],
    [press("s", { ctrlKey: true }), "save"],
    [press("o", { ctrlKey: true }), "open"],
    [press("k", { ctrlKey: true }), "palette"],
    [press("Delete"), "delete"],
    [press("f"), "fit"],
    [press("v"), "tool:select"],
    [press("p"), "plan"],
    [press("f", { ctrlKey: true }), undefined],
    [press("z"), undefined],
    [press("z", { ctrlKey: true, altKey: true }), undefined],
    [press("Delete", { ctrlKey: true }), undefined],
  ])("maps %j to %s", (event, id) => {
    expect(actionForKey(actions, event)?.id).toBe(id);
  });

  it.each<[KeyPress, string | undefined]>([
    [press("z", { ctrlKey: true }), "undo"],
    [press("Z", { ctrlKey: true, shiftKey: true }), "redo"],
    [press("y", { ctrlKey: true }), "redo"],
    [press("Delete"), undefined],
    [press("s", { ctrlKey: true }), undefined],
    [press("k", { ctrlKey: true }), undefined],
    [press("f"), undefined],
  ])("maps %j in a property field to %s", (event, id) => {
    expect(actionForKey(actions, event, "propertyField")?.id).toBe(id);
  });

  it("leaves every key to other text fields", () => {
    for (const event of [press("z", { ctrlKey: true }), press("y", { ctrlKey: true }), press("Delete"), press("f")]) {
      expect(actionForKey(actions, event, "textField")).toBeUndefined();
    }
  });
});

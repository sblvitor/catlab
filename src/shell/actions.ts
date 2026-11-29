import type { Catalog } from "../model/catalog";
import type { Command } from "../model/commands";
import { freshIds, type PieceId } from "../model/ids";
import type { PieceType, Project } from "../model/project";
import { presets, type Placeable } from "../tools/placeTool";
import { selectTool, wallIdle, type Tool } from "../tools/tool";
import { addPieceCommand } from "./addPiece";
import { deleteCommand, selectionWall, type Selection } from "./selection";

export type ActionContext = {
  project: Project;
  catalog: Catalog;
  selection: Selection;
  tool: Tool;
  canUndo: boolean;
  canRedo: boolean;
  execute(command: Command): void;
  undo(): void;
  redo(): void;
  setTool(tool: Tool): void;
  select(selection: Selection): void;
  save(): void;
  open(): void;
  openPalette(): void;
  fitView(): void;
  planShown: boolean;
  togglePlan(): void;
};

export type ActionGroup = "Ferramentas" | "Editar" | "Arquivo" | "Ver" | "Adicionar";

export type KeyScope = "app" | "propertyField" | "textField";

export type Action = {
  id: string;
  label: string;
  group: ActionGroup;
  keys?: string[];
  keysInPropertyField?: true;
  disabled(ctx: ActionContext): string | null;
  run(ctx: ActionContext): void;
};

const always = () => null;

export const toolValue = (tool: Tool): string => `tool:${tool.kind === "place" ? tool.what : tool.kind}`;

function toolAction(label: string, tool: Tool, keys?: string[]): Action {
  return { id: toolValue(tool), label, group: "Ferramentas", keys, disabled: always, run: (ctx) => ctx.setTool(tool) };
}

function addPieceAction(type: PieceType): Action {
  return {
    id: `add:${type.id}`,
    label: `Adicionar ${type.name}`,
    group: "Adicionar",
    disabled: (ctx) => (selectionWall(ctx.project, ctx.selection) === null ? "Selecione uma parede ou algo preso a ela" : null),
    run(ctx) {
      const wallId = selectionWall(ctx.project, ctx.selection);
      if (wallId === null) return;
      const [pieceId] = freshIds<PieceId>(ctx.project.pieces, "p", 1);
      ctx.execute(addPieceCommand(ctx.project, ctx.catalog, type.id, wallId, pieceId));
      ctx.select({ kind: "piece", id: pieceId });
    },
  };
}

export function createActions(catalog: Catalog): Action[] {
  return [
    toolAction("Selecionar", selectTool, ["v"]),
    toolAction("Parede", wallIdle),
    ...(Object.keys(presets) as Placeable[]).map((what) => toolAction(presets[what].label, { kind: "place", what, typed: "" })),
    {
      id: "undo",
      label: "Desfazer",
      group: "Editar",
      keys: ["mod+z"],
      keysInPropertyField: true,
      disabled: (ctx) => (ctx.canUndo ? null : "Nada para desfazer"),
      run: (ctx) => ctx.undo(),
    },
    {
      id: "redo",
      label: "Refazer",
      group: "Editar",
      keys: ["mod+shift+z", "mod+y"],
      keysInPropertyField: true,
      disabled: (ctx) => (ctx.canRedo ? null : "Nada para refazer"),
      run: (ctx) => ctx.redo(),
    },
    {
      id: "delete",
      label: "Apagar seleção",
      group: "Editar",
      keys: ["delete"],
      disabled: (ctx) => (ctx.selection === null ? "Nada selecionado" : null),
      run(ctx) {
        if (ctx.selection !== null) ctx.execute(deleteCommand(ctx.selection));
      },
    },
    { id: "palette", label: "Paleta de comandos", group: "Editar", keys: ["mod+k"], disabled: always, run: (ctx) => ctx.openPalette() },
    { id: "open", label: "Abrir", group: "Arquivo", keys: ["mod+o"], disabled: always, run: (ctx) => ctx.open() },
    { id: "save", label: "Salvar", group: "Arquivo", keys: ["mod+s"], disabled: always, run: (ctx) => ctx.save() },
    { id: "fit", label: "Enquadrar", group: "Ver", keys: ["f"], disabled: always, run: (ctx) => ctx.fitView() },
    { id: "plan", label: "Planta 2D", group: "Ver", keys: ["p"], disabled: always, run: (ctx) => ctx.togglePlan() },
    ...Object.values<PieceType>(catalog).map(addPieceAction),
  ];
}

export type KeyPress = { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean };

export function matchesKeys(combo: string, event: KeyPress): boolean {
  const parts = combo.split("+");
  const key = parts.at(-1)!;
  const mod = parts.includes("mod");
  return (
    event.key.toLowerCase() === key &&
    (event.ctrlKey || event.metaKey) === mod &&
    event.shiftKey === parts.includes("shift") &&
    !event.altKey
  );
}

export function actionForKey(actions: Action[], event: KeyPress, scope: KeyScope = "app"): Action | undefined {
  if (scope === "textField") return undefined;
  return actions.find(
    (action) => (scope === "app" || action.keysInPropertyField) && action.keys?.some((combo) => matchesKeys(combo, event)),
  );
}

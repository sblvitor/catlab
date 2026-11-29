import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  createConfirm,
} from "@ui-sdk/react/alert-dialog";
import { FileInput, createFileInputController } from "@ui-sdk/react/file-input";
import { Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/react/resizable";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { Toast, ToastClose, ToastDescription, ToastRegion, ToastTitle, toast } from "@ui-sdk/react/toast";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@ui-sdk/react/toolbar";
import { useEffect, useMemo, useRef, useState } from "react";
import { starterCatalog } from "./model/catalog";
import { serializeProject } from "./model/projectFile";
import { sampleProject } from "./model/sample";
import { PlanView } from "./plan/PlanView";
import { actionForKey, createActions, toolValue, type Action, type ActionContext, type KeyScope } from "./shell/actions";
import { openOutcome } from "./shell/openProject";
import { Palette } from "./shell/Palette";
import { Properties } from "./shell/Properties";
import { inspect } from "./shell/properties";
import { ProjectTree } from "./shell/ProjectTree";
import { liveSelection, type Selection } from "./shell/selection";
import { projectTree } from "./shell/tree";
import { createHistoryStore } from "./state/historyStore";
import { useHistory } from "./state/useHistory";
import { selectTool, toolClick, toolHint, toolKey, toolPreview, type Pointer, type Tool } from "./tools/tool";
import { Viewer } from "./view3d/Viewer";

const catalog = starterCatalog;
const actions = createActions(catalog);
const byId = (id: string) => actions.find((a) => a.id === id)!;
const toolActions = actions.filter((a) => a.group === "Ferramentas");
const toolbarActions = [["undo", "redo"], ["open", "save"], ["delete", "palette"]].map((ids) => ids.map(byId));

function App() {
  const [store] = useState(() => createHistoryStore(sampleProject));
  const { project, canUndo, canRedo } = useHistory(store);
  const [saved, setSaved] = useState(sampleProject);
  const [docKey, setDocKey] = useState(0);
  const [tool, setTool] = useState<Tool>(selectTool);
  const [pointer, setPointer] = useState<Pointer | null>(null);
  const [storedSelection, select] = useState<Selection>(null);
  const selection = liveSelection(project, storedSelection);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [fitRequest, setFitRequest] = useState(0);
  const [planShown, setPlanShown] = useState(false);
  const [files] = useState(createFileInputController);
  const [confirmDiscard] = useState(() => createConfirm<{ name: string }>());

  const openFile = async (file: File) => {
    const outcome = openOutcome(await file.text(), catalog, project, saved);
    if (outcome.kind === "invalid") {
      toast.error(`Não foi possível abrir ${file.name}`, { description: outcome.error, duration: Infinity });
      return;
    }
    if (outcome.kind === "confirm" && !(await confirmDiscard({ name: file.name }))) return;
    store.load(outcome.project);
    setSaved(outcome.project);
    select(null);
    setTool(selectTool);
    setDocKey((n) => n + 1);
  };

  const ctx: ActionContext = {
    project,
    catalog,
    selection,
    tool,
    canUndo,
    canRedo,
    execute: store.execute,
    undo: store.undo,
    redo: store.redo,
    setTool,
    select,
    save() {
      download(serializeProject(project), "catlab.json");
      setSaved(project);
    },
    open: () => files.open(),
    openPalette: () => setPaletteOpen(true),
    fitView: () => setFitRequest((n) => n + 1),
    planShown,
    togglePlan: () => setPlanShown((shown) => !shown),
  };
  useShortcuts(ctx, pointer);

  const preview = toolPreview(project, tool, pointer);
  const toolClickAt = (at: Pointer) => {
    const step = toolClick(project, tool, at);
    setTool(step.tool);
    if (step.command !== null) store.execute(step.command);
  };

  const items = useMemo(() => projectTree(project, catalog), [project]);
  const run = (action: Action) => action.disabled(ctx) === null && action.run(ctx);

  return (
    <div className="flex h-svh flex-col bg-white text-neutral-900">
      <Toolbar aria-label="Barra de ferramentas" className="shrink-0 border-b border-neutral-300 px-2 py-1">
        <ToggleGroup
          aria-label="Ferramentas"
          value={[toolValue(tool)]}
          deselectable={false}
          onValueChange={([id]) => id !== undefined && run(byId(id))}
        >
          {toolActions.map((action) => (
            <Toggle key={action.id} value={action.id}>
              {action.label}
            </Toggle>
          ))}
        </ToggleGroup>
        <ToolbarSeparator />
        <Toggle pressed={planShown} onPressedChange={() => run(byId("plan"))}>
          {byId("plan").label}
        </Toggle>
        {toolbarActions.map((group) => [
          <ToolbarSeparator key={`${group[0].id}-separator`} />,
          ...group.map((action) => {
            const reason = action.disabled(ctx);
            return (
              <ToolbarButton key={action.id} disabled={reason !== null} title={reason ?? undefined} onClick={() => run(action)}>
                {action.id === "palette" ? "Paleta" : action.label}
              </ToolbarButton>
            );
          }),
        ])}
      </Toolbar>
      <Resizable className="min-h-0 flex-1 rounded-none border-0">
        <ResizablePanel defaultSize="300px" minSize="220px" maxSize="40%" className="p-0">
          <Resizable orientation="vertical" className="h-full">
            <ResizablePanel defaultSize={55} minSize={20} className="overflow-auto p-2">
              <ProjectTree items={items} selection={selection} onSelect={select} />
            </ResizablePanel>
            <ResizableHandle aria-label="Redimensionar árvore" />
            <ResizablePanel minSize={20} className="overflow-auto p-3">
              <Properties inspection={inspect(project, catalog, selection)} execute={store.execute} onDelete={() => run(byId("delete"))} />
            </ResizablePanel>
          </Resizable>
        </ResizablePanel>
        <ResizableHandle aria-label="Redimensionar barra lateral" />
        <ResizablePanel minSize={20} className="p-0">
          <Resizable className="h-full rounded-none border-0">
            {planShown && (
              <ResizablePanel key="plan" id="plan" minSize={20} className="p-0">
                <PlanView key={docKey} project={project} preview={preview} selection={selection} onPointer={setPointer} onClick={toolClickAt} />
              </ResizablePanel>
            )}
            {planShown && <ResizableHandle key="plan-handle" aria-label="Redimensionar planta" />}
            <ResizablePanel key="view3d" id="view3d" minSize={20} className="p-0">
              <Viewer
                key={docKey}
                project={project}
                catalog={catalog}
                execute={store.execute}
                fitRequest={fitRequest}
                selection={selection}
                onSelect={select}
                creating={tool.kind !== "select"}
                preview={preview}
                onPointer={setPointer}
                onClick={toolClickAt}
              />
            </ResizablePanel>
          </Resizable>
        </ResizablePanel>
      </Resizable>
      <p aria-live="polite" className="shrink-0 border-t border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700">
        {toolHint(project, tool, preview)}
      </p>
      <FileInput
        accept=".json,application/json"
        controller={files}
        value={[]}
        onValueChange={([file]) => file !== undefined && void openFile(file)}
        className="hidden"
      />
      <AlertDialog controller={confirmDiscard.controller}>
        <AlertDialogBackdrop />
        <AlertDialogContent<{ name: string }> className="w-[26rem] max-w-full">
          {(state) => (
            <>
              <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
              <AlertDialogDescription>Abrir {state.payload?.name} troca o projeto atual, e as alterações não salvas se perdem.</AlertDialogDescription>
              <div className="flex justify-end gap-2">
                <AlertDialogClose>Cancelar</AlertDialogClose>
                <AlertDialogClose data-variant="destructive" value="confirm">
                  Descartar e abrir
                </AlertDialogClose>
              </div>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
      <Palette open={paletteOpen} onOpenChange={setPaletteOpen} actions={actions.filter((a) => a.id !== "palette")} ctx={ctx} />
      <ToastRegion side="bottom" align="end">
        {() => (
          <Toast className="w-96">
            <ToastTitle />
            <ToastDescription />
            <ToastClose aria-label="Fechar" />
          </Toast>
        )}
      </ToastRegion>
    </div>
  );
}

function useShortcuts(ctx: ActionContext, pointer: Pointer | null) {
  const latest = useRef({ ctx, pointer });
  useEffect(() => {
    latest.current = { ctx, pointer };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const { ctx, pointer } = latest.current;
      const scope = keyScope(event.target);
      const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
      const step = scope === "app" && plain ? toolKey(ctx.project, ctx.tool, event.key, pointer) : null;
      if (step !== null) {
        event.preventDefault();
        ctx.setTool(step.tool);
        if (step.command !== null) ctx.execute(step.command);
        return;
      }
      const action = actionForKey(actions, event, scope);
      if (action === undefined) return;
      event.preventDefault();
      if (action.disabled(ctx) === null) action.run(ctx);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function keyScope(target: EventTarget | null): KeyScope {
  if (!(target instanceof HTMLElement)) return "app";
  if (target.closest("[data-property-field]") !== null) return "propertyField";
  return target.isContentEditable || target.closest("input, textarea") !== null ? "textField" : "app";
}

function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default App;

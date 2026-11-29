import { useEffect, useState } from "react";
import { starterCatalog } from "./model/catalog";
import { sampleProject } from "./model/sample";
import { createHistoryStore, type HistoryStore } from "./state/historyStore";
import { useHistory } from "./state/useHistory";
import { PlanView } from "./plan/PlanView";
import { Viewer } from "./view3d/Viewer";

function App() {
  const [store] = useState(() => createHistoryStore(sampleProject));
  const { project } = useHistory(store);
  useUndoShortcuts(store);

  return (
    <main className="grid h-svh w-full grid-cols-2">
      <section className="min-h-0 min-w-0 border-r border-neutral-300">
        <PlanView project={project} execute={store.execute} />
      </section>
      <section className="min-h-0 min-w-0">
        <Viewer project={project} catalog={starterCatalog} execute={store.execute} />
      </section>
    </main>
  );
}

function useUndoShortcuts(store: HistoryStore) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || isEditable(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) store.undo();
      else if ((key === "z" && event.shiftKey) || (key === "y" && event.ctrlKey && !event.shiftKey)) store.redo();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [store]);
}

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea") !== null);
}

export default App;

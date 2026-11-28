import type { Command } from "../model/commands";
import * as history from "../model/history";
import type { History } from "../model/history";
import type { Project } from "../model/project";

export type HistoryStore = {
  getSnapshot(): History;
  subscribe(listener: () => void): () => void;
  execute(command: Command): void;
  undo(): void;
  redo(): void;
};

// Lives outside React so any caller (toolbar, shortcut, palette, agent) gets the throw of an invalid command.
export function createHistoryStore(project: Project): HistoryStore {
  let snapshot = history.createHistory(project);
  const listeners = new Set<() => void>();

  const update = (next: History) => {
    if (next === snapshot) return;
    snapshot = next;
    for (const listener of listeners) listener();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    execute: (command) => update(history.execute(snapshot, command)),
    undo: () => update(history.undo(snapshot)),
    redo: () => update(history.redo(snapshot)),
  };
}

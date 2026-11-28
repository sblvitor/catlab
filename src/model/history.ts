import { apply, type Command } from "./commands";
import type { Project } from "./project";

export type History = { past: Project[]; present: Project; future: Project[] };

export function createHistory(project: Project): History {
  return { past: [], present: project, future: [] };
}

export function execute(history: History, command: Command): History {
  const next = apply(history.present, command);
  if (next === history.present) return history;
  return { past: [...history.past, history.present], present: next, future: [] };
}

export function canUndo(history: History): boolean {
  return history.past.length > 0;
}

export function canRedo(history: History): boolean {
  return history.future.length > 0;
}

export function undo(history: History): History {
  if (!canUndo(history)) return history;
  return { past: history.past.slice(0, -1), present: history.past.at(-1)!, future: [history.present, ...history.future] };
}

export function redo(history: History): History {
  if (!canRedo(history)) return history;
  const [present, ...future] = history.future;
  return { past: [...history.past, history.present], present, future };
}

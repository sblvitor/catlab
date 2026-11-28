import { useSyncExternalStore } from "react";
import { canRedo, canUndo } from "../model/history";
import type { HistoryStore } from "./historyStore";

export function useHistory(store: HistoryStore) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { project: snapshot.present, canUndo: canUndo(snapshot), canRedo: canRedo(snapshot) };
}

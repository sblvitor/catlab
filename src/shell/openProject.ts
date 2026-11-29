import type { Catalog } from "../model/catalog";
import type { Project } from "../model/project";
import { parseProject } from "../model/projectFile";

export type OpenOutcome =
  | { kind: "invalid"; error: string }
  | { kind: "load"; project: Project }
  | { kind: "confirm"; project: Project };

export function openOutcome(text: string, catalog: Catalog, current: Project, saved: Project): OpenOutcome {
  const result = parseProject(text, catalog);
  if (!result.ok) return { kind: "invalid", error: result.error };
  return { kind: current === saved ? "load" : "confirm", project: result.project };
}

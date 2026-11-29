import { describe, expect, it } from "vitest";
import { starterCatalog } from "../model/catalog";
import { createHistory, execute, undo } from "../model/history";
import { openingId } from "../model/ids";
import { serializeProject } from "../model/projectFile";
import { sampleProject } from "../model/sample";
import { openOutcome } from "./openProject";

const file = serializeProject(sampleProject);
const edited = execute(createHistory(sampleProject), { type: "deleteOpening", openingId: openingId("window") });

describe("openOutcome", () => {
  it("opens directly when nothing changed since the last save or open", () => {
    const outcome = openOutcome(file, starterCatalog, sampleProject, sampleProject);
    expect(outcome.kind).toBe("load");
    expect(outcome.kind === "load" && serializeProject(outcome.project)).toBe(file);
  });

  it("asks before discarding an edit", () => {
    expect(openOutcome(file, starterCatalog, edited.present, sampleProject).kind).toBe("confirm");
  });

  it("opens directly again once undo returns to the saved project", () => {
    expect(openOutcome(file, starterCatalog, undo(edited).present, sampleProject).kind).toBe("load");
  });

  it("treats the edited project as clean once it is the one saved", () => {
    expect(openOutcome(file, starterCatalog, edited.present, edited.present).kind).toBe("load");
  });

  it("reports an invalid file without asking, even with unsaved work", () => {
    expect(openOutcome("{}", starterCatalog, edited.present, sampleProject)).toEqual({ kind: "invalid", error: expect.any(String) });
  });
});

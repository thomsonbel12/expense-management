import { describe, expect, it } from "vitest";
import { backupPath, backupsToDelete } from "./backup";

describe("backupPath", () => {
  it("puts each user's backups in their own folder, named by day", () => {
    expect(backupPath("abc", "2026-12-20")).toBe("abc/2026-12-20.json");
  });
});

describe("backupsToDelete", () => {
  it("keeps the newest 4 by date in the name and deletes the rest", () => {
    const names = ["2026-11-29.json", "2026-12-20.json", "2026-11-15.json", "2026-12-06.json", "2026-11-22.json", "2026-12-13.json"];
    expect(backupsToDelete(names).sort()).toEqual(["2026-11-15.json", "2026-11-22.json"]);
  });

  it("deletes nothing when there are 4 or fewer", () => {
    expect(backupsToDelete(["2026-12-20.json", "2026-12-13.json", "2026-12-06.json", "2026-11-29.json"])).toEqual([]);
    expect(backupsToDelete([])).toEqual([]);
  });

  it("orders across a year boundary", () => {
    const names = ["2027-01-03.json", "2026-12-27.json", "2026-12-20.json", "2026-12-13.json", "2026-12-06.json"];
    expect(backupsToDelete(names)).toEqual(["2026-12-06.json"]);
  });

  it("never deletes files that are not dated backups", () => {
    const names = ["notes.txt", ".emptyFolderPlaceholder", "2026-12-20.json", "2026-12-13.json", "2026-12-06.json", "2026-11-29.json", "2026-11-22.json"];
    expect(backupsToDelete(names)).toEqual(["2026-11-22.json"]);
  });
});

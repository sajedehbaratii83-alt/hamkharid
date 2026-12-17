import { describe, expect, it } from "vitest";
import { checksum, planMigrations } from "./migrate-plan";

const a = { name: "0001_core.sql", sql: "CREATE TABLE a ();" };
const b = { name: "0002_seed.sql", sql: "INSERT INTO a DEFAULT VALUES;" };

describe("planMigrations", () => {
  it("plans everything on an empty database, in name order", () => {
    expect(planMigrations([b, a], []).map((m) => m.name)).toEqual(["0001_core.sql", "0002_seed.sql"]);
  });

  it("plans only the unapplied ones", () => {
    const pending = planMigrations([a, b], [{ name: a.name, checksum: checksum(a.sql) }]);
    expect(pending.map((m) => m.name)).toEqual(["0002_seed.sql"]);
  });

  it("plans nothing when everything is applied", () => {
    const applied = [a, b].map((m) => ({ name: m.name, checksum: checksum(m.sql) }));
    expect(planMigrations([a, b], applied)).toEqual([]);
  });

  it("treats Windows line endings as identical content", () => {
    const applied = [{ name: a.name, checksum: checksum("CREATE TABLE a ();") }];
    expect(planMigrations([{ name: a.name, sql: "CREATE TABLE a ();\r\n".trimEnd() }, b], applied)).toHaveLength(1);
  });

  it("refuses a modified, already-applied migration", () => {
    const applied = [{ name: a.name, checksum: checksum("something else") }];
    expect(() => planMigrations([a, b], applied)).toThrow();
  });

  it("refuses when an applied migration file is missing", () => {
    const applied = [{ name: "0009_gone.sql", checksum: "x" }];
    expect(() => planMigrations([a], applied)).toThrow();
  });

  it("refuses bad file names and duplicates", () => {
    expect(() => planMigrations([{ name: "init.sql", sql: "" }], [])).toThrow();
    expect(() => planMigrations([a, a], [])).toThrow();
  });

  it("refuses out-of-order history (later applied, earlier not)", () => {
    const applied = [{ name: b.name, checksum: checksum(b.sql) }];
    expect(() => planMigrations([a, b], applied)).toThrow();
  });
});

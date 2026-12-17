import { createHash } from "node:crypto";

export interface MigrationFile {
  name: string;
  sql: string;
}

export interface AppliedMigration {
  name: string;
  checksum: string;
}

export function checksum(sql: string): string {
  return createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");
}

/**
 * Decide which migrations still have to run.
 * - Files must be named NNNN_description.sql and are applied in name order.
 * - An already-applied file whose content changed is an ERROR (migrations are immutable;
 *   fix mistakes with a new migration).
 * - An applied migration whose file disappeared is an ERROR.
 */
export function planMigrations(files: MigrationFile[], applied: AppliedMigration[]): MigrationFile[] {
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));

  for (const file of sorted) {
    if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(file.name)) {
      throw new Error(`Invalid migration file name: "${file.name}" (expected NNNN_description.sql)`);
    }
  }
  const names = sorted.map((f) => f.name);
  if (new Set(names).size !== names.length) throw new Error("Duplicate migration file names.");

  const appliedByName = new Map(applied.map((m) => [m.name, m.checksum]));
  for (const name of appliedByName.keys()) {
    if (!names.includes(name)) throw new Error(`Applied migration "${name}" is missing from the migrations folder.`);
  }

  const pending: MigrationFile[] = [];
  for (const file of sorted) {
    const done = appliedByName.get(file.name);
    if (done === undefined) {
      pending.push(file);
    } else if (done !== checksum(file.sql)) {
      throw new Error(`Migration "${file.name}" was changed after being applied. Create a new migration instead.`);
    }
  }

  // Once something is pending, nothing before it may be unapplied-but-skipped.
  const firstPending = pending[0];
  if (firstPending) {
    const idx = sorted.indexOf(firstPending);
    for (const later of sorted.slice(idx)) {
      if (appliedByName.has(later.name)) {
        throw new Error(`Migration order problem: "${later.name}" is applied but "${firstPending.name}" is not.`);
      }
    }
  }
  return pending;
}

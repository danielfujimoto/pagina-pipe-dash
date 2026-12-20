import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * A D1 stand-in backed by node:sqlite with the real migrations applied, so the
 * safety logic that lives in SQL (the atomic claim, json_each inserts, guard
 * triggers) actually runs in tests. `stats` counts round trips (a batch is one)
 * and statements (each one of a batch), to check the per-tick budget.
 */
const MIGRATIONS = path.resolve(import.meta.dirname, "../../db/migrations");

type Value = null | number | bigint | string | Uint8Array;

function toValue(argument: unknown): Value {
  if (argument === undefined) throw new Error("D1_TYPE_ERROR: Type 'undefined' not supported");
  if (typeof argument === "boolean") return argument ? 1 : 0;
  return argument as Value;
}

/** `schema` replaces the migrations, for a test that needs another database. */
export function createDb(schema?: string) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  if (schema !== undefined) sqlite.exec(schema);
  else {
    for (const file of readdirSync(MIGRATIONS).filter((name) => name.endsWith(".sql")).sort()) {
      sqlite.exec(readFileSync(path.join(MIGRATIONS, file), "utf8"));
    }
  }
  const stats = { roundTrips: 0, statements: 0 };

  function execute(sql: string, args: unknown[]) {
    stats.statements += 1;
    const statement = sqlite.prepare(sql);
    const values = args.map(toValue);
    if (statement.columns().length > 0) {
      const results = statement.all(...values).map((row) => ({ ...row }));
      const { c } = sqlite.prepare("SELECT changes() AS c").get() as { c: number };
      return { results, success: true, meta: { changes: Number(c), last_row_id: 0 } };
    }
    const info = statement.run(...values);
    return {
      results: [],
      success: true,
      meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
    };
  }

  class Statement {
    sql: string;
    args: unknown[];
    constructor(sql: string, args: unknown[] = []) {
      this.sql = sql;
      this.args = args;
    }
    bind(...args: unknown[]) {
      return new Statement(this.sql, args);
    }
    async first<T>(column?: string) {
      stats.roundTrips += 1;
      const row = (execute(this.sql, this.args).results[0] ?? null) as Record<string, unknown> | null;
      return (column ? (row?.[column] ?? null) : row) as T | null;
    }
    async all() {
      stats.roundTrips += 1;
      return execute(this.sql, this.args);
    }
    async run() {
      stats.roundTrips += 1;
      return execute(this.sql, this.args);
    }
  }

  const DB = {
    prepare: (sql: string) => new Statement(sql),
    async batch(statements: Statement[]) {
      stats.roundTrips += 1;
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((statement) => execute(statement.sql, statement.args));
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };

  return { db: DB as unknown as D1Database, sqlite, stats };
}

/** Synchronous helpers for arranging and asserting state. */
export function rows<T = Record<string, unknown>>(sqlite: DatabaseSync, sql: string, ...args: Value[]) {
  return sqlite.prepare(sql).all(...args).map((row) => ({ ...row })) as T[];
}

export function exec(sqlite: DatabaseSync, sql: string, ...args: Value[]) {
  return sqlite.prepare(sql).run(...args);
}

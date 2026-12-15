import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';

const require = createRequire(import.meta.url);

const normalizeArgs = (args) =>
  args.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value;
  });

function locateWasm() {
  try {
    return require.resolve('sql.js/dist/sql-wasm.wasm');
  } catch {
    return path.join(path.dirname(require.resolve('sql.js')), 'sql-wasm.wasm');
  }
}

class Statement {
  constructor(database, sql) {
    this.database = database;
    this.sql = sql;
  }

  all(...args) {
    const statement = this.database.prepare(this.sql);
    try {
      if (args.length) statement.bind(normalizeArgs(args));
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }

  get(...args) {
    return this.all(...args)[0];
  }

  run(...args) {
    this.database.run(this.sql, normalizeArgs(args));
    const result = this.database.exec('SELECT last_insert_rowid() AS id, changes() AS changed');
    const row = result[0]?.values?.[0] || [];
    return { lastInsertRowid: row[0] ?? 0, changes: row[1] ?? 0 };
  }
}

/**
 * Minimal synchronous-compatible wrapper around sql.js so the API layer can
 * keep using the same prepare/all/get/run calls as node:sqlite.
 * Used by the online preview deployment, where Node.js 20 is the runtime.
 */
class SqlJsDatabase {
  constructor(database, file) {
    this.database = database;
    this.file = file;
  }

  exec(sql) {
    try {
      this.database.exec(sql);
    } catch (err) {
      // WAL is meaningless for an in-memory sql.js database.
      if (/journal_mode/i.test(String(sql))) return;
      throw err;
    }
    this.persist();
  }

  prepare(sql) {
    return new Statement(this.database, sql);
  }

  persist() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, Buffer.from(this.database.export()));
    } catch {
      /* preview storage is best-effort */
    }
  }
}

export async function openSqlJsDatabase(file) {
  const SQL = await initSqlJs({ locateFile: () => locateWasm() });
  let existing = null;
  try {
    if (file && fs.existsSync(file)) existing = new Uint8Array(fs.readFileSync(file));
  } catch {
    existing = null;
  }
  const database = existing ? new SQL.Database(existing) : new SQL.Database();
  return new SqlJsDatabase(database, file);
}

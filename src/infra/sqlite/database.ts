import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { SQLITE_SCHEMA_SQL } from './schema';

let sqlModulePromise: Promise<SqlJsStatic> | null = null;

function isVitestEnv(): boolean {
  return (
    typeof process !== 'undefined' &&
    Boolean(process.env?.VITEST || process.env?.NODE_ENV === 'test')
  );
}

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlModulePromise) {
    sqlModulePromise = initSqlJs(
      isVitestEnv()
        ? {
            locateFile: (file: string) => `node_modules/sql.js/dist/${file}`,
          }
        : {
            locateFile: () => wasmUrl,
          },
    );
  }
  return sqlModulePromise;
}

export type SqlParams = SqlValue[];

export class SqliteDatabase {
  private db: Database;
  private txDepth = 0;

  private constructor(db: Database) {
    this.db = db;
    this.db.run('PRAGMA foreign_keys = ON;');
  }

  static async open(initialBytes?: Uint8Array | null): Promise<SqliteDatabase> {
    const instance = await SqliteDatabase.openRaw(initialBytes);
    instance.exec(SQLITE_SCHEMA_SQL);
    return instance;
  }

  /**
   * Abre o banco SQLite sem executar DDL/schema automaticamente.
   * Útil para validar arquivos importados antes de aplicar migrações.
   */
  static async openRaw(initialBytes?: Uint8Array | null): Promise<SqliteDatabase> {
    const SQL = await getSqlJs();
    const db = initialBytes ? new SQL.Database(initialBytes) : new SQL.Database();
    return new SqliteDatabase(db);
  }

  applySchema(): void {
    this.exec(SQLITE_SCHEMA_SQL);
  }

  exec(sql: string): void {
    this.db.run(sql);
  }

  run(sql: string, params: SqlParams = []): void {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      stmt.step();
    } finally {
      stmt.free();
    }
  }

  all<T = Record<string, SqlValue>>(sql: string, params: SqlParams = []): T[] {
    const stmt = this.db.prepare(sql);
    const rows: T[] = [];
    try {
      stmt.bind(params);
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  get<T = Record<string, SqlValue>>(
    sql: string,
    params: SqlParams = [],
  ): T | null {
    const rows = this.all<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  transaction<T>(fn: () => T): T {
    const depth = this.txDepth;
    const spName = `sp_${depth}`;
    if (depth === 0) {
      this.db.run('BEGIN TRANSACTION;');
    } else {
      this.db.run(`SAVEPOINT ${spName};`);
    }
    this.txDepth++;
    try {
      const result = fn();
      this.txDepth--;
      if (depth === 0) {
        this.db.run('COMMIT;');
      } else {
        this.db.run(`RELEASE SAVEPOINT ${spName};`);
      }
      return result;
    } catch (err) {
      this.txDepth--;
      try {
        if (depth === 0) {
          this.db.run('ROLLBACK;');
        } else {
          this.db.run(`ROLLBACK TO SAVEPOINT ${spName};`);
          this.db.run(`RELEASE SAVEPOINT ${spName};`);
        }
      } catch {
        // Evita mascarar o erro original se o SQLite já tiver feito rollback automático
      }
      throw err;
    }
  }

  exportBytes(): Uint8Array {
    return this.db.export();
  }

  close(): void {
    this.db.close();
  }
}

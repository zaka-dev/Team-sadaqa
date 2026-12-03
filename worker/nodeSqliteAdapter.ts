import { DatabaseSync } from 'node:sqlite';
import type { SqlExecutor, SqlParam } from './repository.ts';

/**
 * Node 22 built-in SQLite adapter implementing the exact same SqlExecutor interface
 * used by Cloudflare Durable Objects (`ctx.storage.sql`).
 * Used exclusively for local development preview and automated tests — never in Cloudflare production.
 */
export function createNodeSqlExecutor(dbPath: string): {
  executor: SqlExecutor;
  close: () => void;
} {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  let txDepth = 0;

  const executor: SqlExecutor = {
    exec<T extends Record<string, unknown> = Record<string, unknown>>(
      query: string,
      ...params: SqlParam[]
    ): T[] {
      const stmt = db.prepare(query);
      const trimmed = query.trim().toUpperCase();
      if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA') || trimmed.includes('RETURNING')) {
        return stmt.all(...params) as T[];
      }
      stmt.run(...params);
      return [];
    },
    transaction<T>(fn: () => T): T {
      const isOuter = txDepth === 0;
      const savepointName = `sp_${txDepth}`;
      txDepth++;
      try {
        db.exec(isOuter ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${savepointName}`);
        const result = fn();
        db.exec(isOuter ? 'COMMIT' : `RELEASE SAVEPOINT ${savepointName}`);
        return result;
      } catch (err) {
        try {
          db.exec(isOuter ? 'ROLLBACK' : `ROLLBACK TO SAVEPOINT ${savepointName}`);
        } catch {
          // Ignore rollback error if connection already closed
        }
        throw err;
      } finally {
        txDepth--;
      }
    },
  };

  return {
    executor,
    close: () => db.close(),
  };
}

import { DurableObject } from 'cloudflare:workers';
import { handleApiRequest } from './api.ts';
import { SadaqaRepository } from './repository.ts';
import type { SqlExecutor, SqlParam } from './repository.ts';

export interface WorkerEnv {
  SADAQA_STORE: DurableObjectNamespace<SadaqaStore>;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
}

/**
 * SQLite-backed Durable Object for Team Sadaqa Milano (compatible with Cloudflare Workers Free).
 * Guarantees durable persistence across cold starts and serialized consistency under concurrent writes.
 */
export class SadaqaStore extends DurableObject<WorkerEnv> {
  private readonly repo: SadaqaRepository;
  private sheetOpQueue: Promise<unknown> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: WorkerEnv) {
    super(ctx, env);

    const sqlAdapter: SqlExecutor = {
      exec: <T extends Record<string, unknown> = Record<string, unknown>>(
        query: string,
        ...params: SqlParam[]
      ): T[] => {
        return this.ctx.storage.sql.exec(query, ...params).toArray() as unknown as T[];
      },
      transaction: <T>(fn: () => T): T => {
        return this.ctx.storage.transactionSync(fn);
      },
    };

    this.repo = new SadaqaRepository(sqlAdapter);
  }

  private runSerialized<T>(task: () => Promise<T>): Promise<T> {
    const run = this.sheetOpQueue.then(task, task);
    this.sheetOpQueue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  async fetch(request: Request): Promise<Response> {
    return handleApiRequest(request, this.repo, {
      adminPassword: this.env.ADMIN_PASSWORD,
      runSerialized: (task) => this.runSerialized(task),
    });
  }
}

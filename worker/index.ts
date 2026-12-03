import { SadaqaStore } from './sadaqa-do.ts';
import type { WorkerEnv } from './sadaqa-do.ts';

export { SadaqaStore };

const PRIMARY_STORE_NAME = 'team-sadaqa-primary';

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    // Always route /api/* to the SQLite-backed Durable Object (never SPA HTML fallback)
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const id = env.SADAQA_STORE.idFromName(PRIMARY_STORE_NAME);
      const stub = env.SADAQA_STORE.get(id);
      return stub.fetch(request);
    }

    // Static assets & SPA fallback served directly by Cloudflare Workers Assets
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<WorkerEnv>;

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';

const requireCjs = createRequire(import.meta.url);
let prebundledServerMod: any = null;
try {
  // Static string literal inside requireCjs('./_server.cjs') at top level so
  // @vercel/nft traces api/_server.cjs and all its node_modules dependencies.
  prebundledServerMod = requireCjs('./_server.cjs');
} catch {
  prebundledServerMod = null;
}

let appPromise: Promise<any> | null = null;

async function resolveCreateApp(): Promise<() => Promise<any>> {
  if (typeof prebundledServerMod?.createApp === 'function') {
    return prebundledServerMod.createApp;
  }
  if (typeof prebundledServerMod?.default?.createApp === 'function') {
    return prebundledServerMod.default.createApp;
  }
  const devServerSpec = '../server';
  const esmMod = await import(devServerSpec);
  return esmMod.createApp;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!appPromise) {
      appPromise = resolveCreateApp().then((fn) => fn());
    }
    const rawUrl = req.url || '/';
    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      const pathParams = parsed.searchParams.getAll('path').filter(Boolean);
      if ((parsed.pathname === '/api' || parsed.pathname === '/') && pathParams.length > 0) {
        parsed.searchParams.delete('path');
        const cleanPath = pathParams.join('/').replace(/^\/+/, '');
        const search = parsed.searchParams.toString();
        req.url = `/api/${cleanPath}${search ? `?${search}` : ''}`;
      } else if (!parsed.pathname.startsWith('/api/') && parsed.pathname !== '/api') {
        req.url = `/api${parsed.pathname.startsWith('/') ? '' : '/'}${parsed.pathname}${parsed.search}`;
      }
    } catch {
      // preserve req.url as-is
    }
    const app = await appPromise;
    return app(req as any, res as any);
  } catch (err: any) {
    appPromise = null;
    console.error('[Vercel API Handler Error]:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          success: false,
          error: 'Internal server error. Please try again.',
        })
      );
    }
  }
}

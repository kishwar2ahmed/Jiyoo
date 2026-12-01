import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const requireCjs = createRequire(import.meta.url);
let prebundledServerMod: any = null;
let prebundledLoadError: unknown = null;

function tryLoadPrebundledServer(): any {
  const candidates: string[] = ['./_server.cjs'];
  try {
    candidates.push(path.resolve(process.cwd(), 'api', '_server.cjs'));
  } catch {
    // ignore cwd error
  }
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.resolve(dir, '_server.cjs'));
  } catch {
    // ignore url error
  }

  for (const candidate of Array.from(new Set(candidates))) {
    try {
      const mod = requireCjs(candidate);
      if (typeof mod?.createApp === 'function' || typeof mod?.default?.createApp === 'function') {
        return mod;
      }
    } catch (err) {
      prebundledLoadError = err;
    }
  }
  return null;
}

prebundledServerMod = tryLoadPrebundledServer();

let appPromise: Promise<any> | null = null;

async function resolveCreateApp(): Promise<() => Promise<any>> {
  if (!prebundledServerMod) {
    prebundledServerMod = tryLoadPrebundledServer();
  }
  if (typeof prebundledServerMod?.createApp === 'function') {
    return prebundledServerMod.createApp;
  }
  if (typeof prebundledServerMod?.default?.createApp === 'function') {
    return prebundledServerMod.default.createApp;
  }
  if (prebundledLoadError) {
    console.error('[Vercel API] Failed loading api/_server.cjs:', prebundledLoadError);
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

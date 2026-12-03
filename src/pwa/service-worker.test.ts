import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { common } from '@/locales/he/common';
import { OFFLINE_LOGO } from './offline-page';
import { CACHE_PREFIX, serviceWorkerSource } from './service-worker';

const ORIGIN = 'https://site.test';

type Handler = (event: unknown) => void;
type FakeRequest = { method: string; mode: string; url: string };

/** Runs the worker's script against fakes of the parts of the service worker world it uses. */
function startWorker({ cachedNames = [] as string[] } = {}) {
  const handlers = new Map<string, Handler>();
  const stores = new Map<string, Map<string, Response>>(cachedNames.map((name) => [name, new Map()]));
  const network = vi.fn<(request: FakeRequest | string) => Promise<Response>>(async () => new Response('from the network'));

  const caches = {
    open: vi.fn(async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        add: vi.fn(async (url: string) => {
          store.set(url, new Response(`cached ${url}`));
        }),
      };
    }),
    keys: async () => [...stores.keys()],
    delete: vi.fn(async (name: string) => stores.delete(name)),
    match: async (url: string) => {
      for (const store of stores.values()) if (store.has(url)) return store.get(url);
      return undefined;
    },
  };
  const self = {
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
    registration: { navigationPreload: { enable: vi.fn(async () => {}) } },
    location: { origin: ORIGIN },
  };

  runInNewContext(serviceWorkerSource(), { self, caches, fetch: network, Response, URL });

  function dispatch(type: string, event: object) {
    const handler = handlers.get(type);
    if (!handler) throw new Error(`no ${type} handler`);
    handler(event);
  }

  /** Lifecycle event: resolves with what was passed to waitUntil. */
  async function lifecycle(type: 'install' | 'activate') {
    let work: Promise<unknown> | undefined;
    dispatch(type, { waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  }

  /** Fetch event: resolves with the worker's answer, or `undefined` when it left the request alone. */
  async function request(
    path: string,
    { method = 'GET', mode = 'no-cors', origin = ORIGIN, preload = Promise.resolve<Response | undefined>(undefined) } = {},
  ) {
    let answer: Promise<Response> | undefined;
    dispatch('fetch', {
      request: { method, mode, url: origin + path },
      preloadResponse: preload,
      respondWith: (promise: Promise<Response>) => (answer = promise),
    });
    return answer === undefined ? undefined : await answer;
  }

  return { self, caches, stores, network, lifecycle, request };
}

describe('the service worker script', () => {
  it('is strict, and the same each time it is built', () => {
    const source = serviceWorkerSource();
    expect(source.startsWith("'use strict';\n")).toBe(true);
    expect(serviceWorkerSource()).toBe(source);
  });

  it('names its cache by its own content, so a changed page or worker gets a fresh cache', () => {
    const match = /const CACHE = CACHE_PREFIX \+ "([0-9a-f]{12})";/.exec(serviceWorkerSource());
    expect(match).not.toBeNull();
  });
});

describe('install', () => {
  it('keeps the logo for the offline page and takes over without waiting', async () => {
    const worker = startWorker();
    await worker.lifecycle('install');

    const [name] = [...worker.stores.keys()];
    expect(name).toMatch(new RegExp(`^${CACHE_PREFIX}[0-9a-f]{12}$`));
    expect(worker.stores.get(name ?? '')?.has(OFFLINE_LOGO)).toBe(true);
    expect(worker.self.skipWaiting).toHaveBeenCalled();
  });
});

describe('activate', () => {
  it("deletes older versions' caches only, turns on navigation preload and claims open pages", async () => {
    const worker = startWorker({ cachedNames: [`${CACHE_PREFIX}000000000000`, 'some-other-cache'] });
    await worker.lifecycle('install');
    await worker.lifecycle('activate');

    const names = [...worker.stores.keys()];
    expect(names).not.toContain(`${CACHE_PREFIX}000000000000`);
    expect(names).toContain('some-other-cache');
    expect(names.filter((name) => name.startsWith(CACHE_PREFIX))).toHaveLength(1);
    expect(worker.self.registration.navigationPreload.enable).toHaveBeenCalled();
    expect(worker.self.clients.claim).toHaveBeenCalled();
  });
});

describe('pages', () => {
  it('come from the network while it works', async () => {
    const worker = startWorker();
    const response = await worker.request('/suppliers', { mode: 'navigate' });
    expect(await response?.text()).toBe('from the network');
  });

  it('use the preloaded response when the browser started one', async () => {
    const worker = startWorker();
    const response = await worker.request('/', { mode: 'navigate', preload: Promise.resolve(new Response('preloaded')) });
    expect(await response?.text()).toBe('preloaded');
    expect(worker.network).not.toHaveBeenCalled();
  });

  it('get the Hebrew offline page when there is no connection', async () => {
    const worker = startWorker();
    worker.network.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const response = await worker.request('/suppliers', { mode: 'navigate' });

    expect(response?.status).toBe(503);
    expect(response?.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(response?.headers.get('Cache-Control')).toBe('no-store');
    const html = (await response?.text()) ?? '';
    expect(html).toContain(`<h1>${common.offline.title}</h1>`);
  });

  it('get the offline page when the preload itself fails', async () => {
    const worker = startWorker();
    const response = await worker.request('/', {
      mode: 'navigate',
      preload: Promise.reject(new TypeError('Failed to fetch')),
    });
    expect(response?.status).toBe(503);
  });

  it('keep a server error as it is: only a missing connection shows the offline page', async () => {
    const worker = startWorker();
    worker.network.mockResolvedValueOnce(new Response('server error', { status: 500 }));
    const response = await worker.request('/', { mode: 'navigate' });
    expect(response?.status).toBe(500);
  });
});

describe('requests it leaves alone', () => {
  it('a form sent without scripts', async () => {
    const worker = startWorker();
    expect(await worker.request('/suppliers/new', { method: 'POST', mode: 'navigate' })).toBeUndefined();
  });

  it("the app's data, scripts and other images", async () => {
    const worker = startWorker();
    expect(await worker.request('/suppliers?_rsc=abc', { mode: 'cors' })).toBeUndefined();
    expect(await worker.request('/_next/static/chunks/app.js')).toBeUndefined();
    expect(await worker.request('/logo.png')).toBeUndefined();
    expect(worker.network).not.toHaveBeenCalled();
  });

  it('a request to another site, even at the same path as the logo', async () => {
    const worker = startWorker();
    expect(await worker.request(OFFLINE_LOGO, { origin: 'https://elsewhere.test' })).toBeUndefined();
  });
});

describe('the offline logo', () => {
  it('comes from the cache, so the offline page shows it without a connection', async () => {
    const worker = startWorker();
    await worker.lifecycle('install');
    worker.network.mockRejectedValue(new TypeError('Failed to fetch'));

    const response = await worker.request(OFFLINE_LOGO);

    expect(await response?.text()).toBe(`cached ${OFFLINE_LOGO}`);
  });

  it('comes from the network if the cache lost it', async () => {
    const worker = startWorker();
    const response = await worker.request(OFFLINE_LOGO);
    expect(await response?.text()).toBe('from the network');
  });
});

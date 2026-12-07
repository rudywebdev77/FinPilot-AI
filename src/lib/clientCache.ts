// Simple fast in-memory client cache to eliminate page-to-page navigation lag
const clientCache = new Map<string, { data: any; timestamp: number }>();
const inFlightRequests = new Map<string, Promise<any>>();

export function getCachedData<T = any>(url: string, ttlMs = 30000): T | null {
  const cached = clientCache.get(url);
  if (cached && Date.now() - cached.timestamp < ttlMs) {
    return cached.data as T;
  }
  return null;
}

export async function fetchWithClientCache<T = any>(
  url: string,
  options?: RequestInit,
  ttlMs = 30000
): Promise<T> {
  // Only cache GET requests without custom non-cache headers
  const isGet = !options || !options.method || options.method.toUpperCase() === "GET";
  const now = Date.now();

  if (isGet) {
    const cached = clientCache.get(url);
    if (cached && now - cached.timestamp < ttlMs) {
      return cached.data as T;
    }
    const existing = inFlightRequests.get(url);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const reqPromise = (async () => {
    const res = await fetch(url, options);
    const data = await res.json();

    if (isGet && res.ok && data?.success) {
      clientCache.set(url, { data, timestamp: Date.now() });
    }

    return data as T;
  })();

  if (isGet) {
    inFlightRequests.set(url, reqPromise);
  }

  try {
    return await reqPromise;
  } finally {
    if (isGet) {
      inFlightRequests.delete(url);
    }
  }
}

export function invalidateClientCache(prefix?: string) {
  if (!prefix) {
    clientCache.clear();
  } else {
    for (const key of clientCache.keys()) {
      if (key.includes(prefix)) {
        clientCache.delete(key);
      }
    }
  }
}

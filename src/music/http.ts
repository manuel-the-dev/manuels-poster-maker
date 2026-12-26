/** Erst direkt, bei CORS- oder Netzfehlern über den kleinen lokalen Proxy (siehe proxy.ts). */
export async function get(url: string, o: { timeout?: number; signal?: AbortSignal } = {}): Promise<Response> {
  const signal = () => AbortSignal.any([AbortSignal.timeout(o.timeout ?? 20_000), ...(o.signal ? [o.signal] : [])])
  try {
    return await fetch(url, { signal: signal() })
  } catch {
    o.signal?.throwIfAborted()
    // Veröffentlicht gibt es keinen Proxy; ein zweiter Versuch hilft bei Aussetzern.
    if (import.meta.env.VITE_WEB === '1') return fetch(url, { signal: signal() })
    return fetch(`/proxy?url=${encodeURIComponent(url)}`, { signal: signal() })
  }
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const r = await get(url, { signal })
  if (!r.ok) throw new Error(`Antwort ${r.status}`)
  return r.json() as Promise<T>
}

/** Beim Tippen kommen dieselben Anfragen oft wieder; jede geht nur einmal ins Netz. */
const cache = new Map<string, unknown>()
export async function cachedJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  if (!cache.has(url)) {
    const v = await getJson<T>(url, signal)
    if (cache.size > 150) cache.clear()
    cache.set(url, v)
  }
  return cache.get(url) as T
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

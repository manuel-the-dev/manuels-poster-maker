/*
 * Läuft nur in der veröffentlichten Fassung:
 * 1. ergänzt die Kopfzeilen, mit denen das Freistellen mehrere Prozessorkerne nutzen darf (GitHub Pages kann das nicht),
 * 2. behält App und Modelle, damit nach dem ersten Besuch alles schnell und auch ohne Netz startet.
 */
const APP = 'app-1', MODELS = 'modelle-1'
const MODEL = /^https:\/\/(storage\.googleapis\.com\/mediapipe-models\/|huggingface\.co\/Xenova\/modnet\/)/

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== APP && k !== MODELS) await caches.delete(k)
  await self.clients.claim()
})()))

const isolated = (r) => {
  if (!r.status || r.type === 'opaque') return r
  const h = new Headers(r.headers)
  h.set('Cross-Origin-Opener-Policy', 'same-origin')
  h.set('Cross-Origin-Embedder-Policy', 'require-corp')
  h.set('Cross-Origin-Resource-Policy', 'cross-origin')
  return new Response([204, 304].includes(r.status) ? null : r.body, { status: r.status, statusText: r.statusText, headers: h })
}

async function kept(name, req) {
  const c = await caches.open(name), hit = await c.match(req.url)
  if (hit) return hit
  const r = await fetch(req)
  if (r.status === 200) await c.put(req.url, r.clone()).catch(() => {})
  return r
}

async function fresh(req) {
  const c = await caches.open(APP)
  try {
    const r = await fetch(req)
    if (r.status === 200) await c.put(req.url.split('?')[0], r.clone()).catch(() => {})
    return r
  } catch (e) {
    const hit = await c.match(req.url.split('?')[0])
    if (hit) return hit
    throw e
  }
}

self.addEventListener('fetch', (e) => {
  const { request: req } = e, url = new URL(req.url)
  if (req.method !== 'GET' || !url.protocol.startsWith('http')) return
  if (MODEL.test(req.url)) return e.respondWith(kept(MODELS, req))
  if (url.origin !== location.origin) return
  // Dateien in „assets“ tragen ihre Prüfsumme im Namen und ändern sich nie.
  e.respondWith((url.pathname.includes('/assets/') ? kept(APP, req) : fresh(req)).then(isolated))
})

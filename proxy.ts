import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

/** Nur diese Musikdienste dürfen über den lokalen Proxy abgerufen werden. */
const ALLOWED = ['itunes.apple.com', 'mzstatic.com', 'musicbrainz.org', 'coverartarchive.org', 'archive.org']

export function isAllowed(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && !u.port && ALLOWED.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))
  } catch {
    return false
  }
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  let target = new URL(req.url ?? '', 'http://localhost').searchParams.get('url') ?? ''
  const fail = (code: number, text: string) => {
    res.statusCode = code
    res.setHeader('content-type', 'text/plain; charset=utf-8')
    res.end(text)
  }
  if (req.method !== 'GET') return fail(405, 'Nur GET')
  try {
    // Weiterleitungen einzeln prüfen, damit der Proxy die Liste nie verlässt.
    for (let hop = 0; hop < 6; hop++) {
      if (!isAllowed(target)) return fail(403, 'Adresse nicht erlaubt')
      const r = await fetch(target, {
        redirect: 'manual',
        headers: { 'user-agent': 'MusikposterGenerator/0.1 (lokale App)' },
        signal: AbortSignal.timeout(30_000),
      })
      const loc = r.headers.get('location')
      if (r.status >= 300 && r.status < 400 && loc) {
        target = new URL(loc, target).href.replace(/^http:/, 'https:')
        continue
      }
      const body = Buffer.from(await r.arrayBuffer())
      res.statusCode = r.status
      res.setHeader('content-type', r.headers.get('content-type') ?? 'application/octet-stream')
      res.setHeader('x-content-type-options', 'nosniff')
      return res.end(body)
    }
    fail(508, 'Zu viele Weiterleitungen')
  } catch {
    fail(502, 'Dienst nicht erreichbar')
  }
}

export function musicProxy(): Plugin {
  return {
    name: 'music-proxy',
    configureServer: (s) => void s.middlewares.use('/proxy', (q, r) => void handle(q, r)),
    configurePreviewServer: (s) => void s.middlewares.use('/proxy', (q, r) => void handle(q, r)),
  }
}

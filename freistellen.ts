import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, mkdir, readFile, rename } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'

/**
 * Freistellen mit macOS selbst (wie „Motiv kopieren“ in Fotos): schneller und sauberer als das Modell im Browser.
 * Das kleine Swift-Programm wird einmal übersetzt. Geht das nicht, antwortet der Server mit 501 und der Browser rechnet selbst.
 */
const ROOT = dirname(fileURLToPath(import.meta.url)), SOURCE = join(ROOT, 'native/freistellen.swift')
const MAX = 60 * 1024 * 1024
let tool: Promise<string> | null = null

async function build(): Promise<string> {
  if (process.platform !== 'darwin') throw new Error('kein Mac')
  const id = createHash('sha256').update(await readFile(SOURCE)).digest('hex').slice(0, 12)
  const out = join(ROOT, 'modelle', `freistellen-${id}`)
  try { await access(out); return out } catch { /* noch nicht übersetzt */ }
  await mkdir(dirname(out), { recursive: true })
  await promisify(execFile)('/usr/bin/xcrun', ['swiftc', '-O', SOURCE, '-o', `${out}.teil`], { timeout: 120_000 })
  await rename(`${out}.teil`, out)
  return out
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const end = (code: number) => { res.statusCode = code; res.end() }
  // Nur die eigene Seite darf hier rechnen lassen.
  if (req.method !== 'POST' || !req.headers.origin || new URL(req.headers.origin).host !== req.headers.host) return end(403)
  try {
    const path = await (tool ??= build())
    const parts: Buffer[] = []
    let size = 0
    for await (const c of req) { size += (c as Buffer).length; if (size > MAX) return end(413); parts.push(c as Buffer) }
    const p = spawn(path, { timeout: 60_000 }), out: Buffer[] = []
    let note = ''
    p.stdout.on('data', (d: Buffer) => out.push(d))
    p.stderr.on('data', (d: Buffer) => { note += d })
    p.stdin.on('error', () => {})
    p.stdin.end(Buffer.concat(parts))
    const code = await new Promise<number | null>((ok, no) => { p.on('error', no); p.on('close', ok) })
    if (code === 4) return end(204)
    if (code !== 0) return end(500)
    if (/^[\d. e-]+$/.test(note)) res.setHeader('x-gesicht', note)
    res.setHeader('content-type', 'image/png')
    res.end(Buffer.concat(out))
  } catch { end(501) }
}

export function cutter(): Plugin {
  const use = (s: { middlewares: { use: (path: string, f: (q: IncomingMessage, r: ServerResponse) => void) => unknown } }) => {
    void (tool ??= build()).catch(() => {})
    s.middlewares.use('/freistellen', (q, r) => void handle(q, r))
  }
  return { name: 'freistellen-mac', configureServer: use, configurePreviewServer: use }
}

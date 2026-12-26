import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { loadFonts } from './poster/loadFonts'
import './styles.css'

/** Veröffentlicht sorgt der Service Worker für Mehrkern-Betrieb und schnellen Neustart; dafür einmal neu laden. */
async function serviceWorker() {
  if (import.meta.env.VITE_WEB !== '1' || !import.meta.env.PROD || !navigator.serviceWorker) return
  try {
    await navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' })
    if (crossOriginIsolated || sessionStorage.getItem('sw')) return
    await navigator.serviceWorker.ready
    sessionStorage.setItem('sw', '1')
    location.reload()
    await new Promise(() => {})
  } catch { /* dann eben ohne */ }
}

const root = createRoot(document.getElementById('root')!)
void serviceWorker().then(loadFonts).then(
  () => root.render(<StrictMode><App /></StrictMode>),
  () => root.render(<p className="fatal">Die Schriften konnten nicht geladen werden. Prüfe die Internetverbindung und lade die Seite neu.</p>),
)

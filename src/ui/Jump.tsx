import { useEffect, useState } from 'react'

/** Sprungleiste fürs Handy: bringt jeden Abschnitt mit einem Tipp unter das Poster. */
export function Jump() {
  const [names, setNames] = useState<string[]>([])
  const heads = () => [...document.querySelectorAll<HTMLElement>('.editor > section h2')]
  // Abschnitte kommen und gehen, etwa bei ausgewählter Person.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const n = heads().map((h) => h.textContent ?? '')
    setNames((o) => (o.join('|') === n.join('|') ? o : n))
  })
  return (
    <nav className="jump" aria-label="Abschnitte">
      {names.map((n, i) => <button key={n + i} onClick={() => heads()[i]?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{n}</button>)}
    </nav>
  )
}

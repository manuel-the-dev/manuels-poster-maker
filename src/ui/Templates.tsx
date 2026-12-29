import { Fragment, memo, useDeferredValue, useMemo } from 'react'
import { filled, sceneFor } from '../poster/formats'
import { isSingle, templates } from '../poster/templates'
import type { AlbumDoc, ImageAsset } from '../poster/types'
import type { SetDoc } from '../store'
import { SceneGroup } from './Preview'

type Key = AlbumDoc['template']

/** Vorlagen als Miniaturen des eigenen Posters. */
export function Templates({ doc, cover, set }: { doc: AlbumDoc; cover: ImageAsset | null; set: SetDoc }) {
  // Die Miniaturen dürfen beim Tippen einen Moment hinterherlaufen.
  const late = useDeferredValue(doc)
  const few = isSingle(doc)
  return (
    <>
    {(few ? [true, false] : [false, true]).map((single) => <Fragment key={String(single)}>
    <span className="label">{single ? 'Für Singles' : 'Für Alben'}</span>
    <div className="templates" role="group" aria-label={single ? 'Vorlagen für Singles' : 'Vorlagen für Alben'}>
      {(Object.keys(templates) as Key[]).filter((k) => !!templates[k].single === single).map((k) => (
        <button key={k} aria-pressed={doc.template === k} onClick={() => set((d) => ({ template: k, coverLook: {}, backdrop: { ...d.backdrop, kind: null, dark: null } }))}>
          <Mini doc={late} template={k} cover={late.coverId === cover?.id ? cover : null} />
          <span>{templates[k].name}</span>
        </button>
      ))}
    </div>
    </Fragment>)}
    {templates[doc.template].single && doc.template === 'zeilen' && !doc.customText.trim() && <p className="hint">Schreib unter „Texte“ bei „Eigener Text“ deine Lieblingszeile hinein, sie steht dann groß auf dem Poster.</p>}
    </>
  )
}

const Mini = memo(function Mini({ doc, template, cover }: { doc: AlbumDoc; template: Key; cover: ImageAsset | null }) {
  const scene = useMemo(() => sceneFor(filled(doc.template === template ? doc : { ...doc, template, coverLook: {}, backdrop: { ...doc.backdrop, kind: null, dark: null } }), cover), [doc, template, cover])
  return <svg viewBox={`0 0 ${scene.width} ${scene.height}`} aria-hidden="true"><SceneGroup scene={scene} px={150} /></svg>
})

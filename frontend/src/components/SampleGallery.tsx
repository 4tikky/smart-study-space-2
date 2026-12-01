import { useEffect, useState } from 'react'
import { ScanLine } from 'lucide-react'
import { Button, ErrorBox, Panel, Spinner } from './ui'

export type Sample = {
  type: 'image' | 'video'
  path: string
  thumbnail: string
  title: string
  description: string
}

const imagePath = /^\/samples\/images\/[a-z\d_-]+\.(jpe?g|png|webp)$/i
const videoPath = /^\/samples\/videos\/[a-z\d_-]+\.mp4$/i
const thumbnailPath = /^\/samples\/thumbnails\/[a-z\d_-]+\.(jpe?g|png|webp)$/i

function validSample(value: unknown): value is Sample {
  if (!value || typeof value !== 'object') return false
  const sample = value as Partial<Sample>
  return (sample.type === 'image' || sample.type === 'video') &&
    typeof sample.path === 'string' && (sample.type === 'image' ? imagePath : videoPath).test(sample.path) &&
    typeof sample.thumbnail === 'string' && thumbnailPath.test(sample.thumbnail) &&
    typeof sample.title === 'string' && Boolean(sample.title.trim()) &&
    typeof sample.description === 'string' && Boolean(sample.description.trim())
}

export function SampleGallery({ type, active, disabled, onRun }: {
  type: Sample['type']; active: string; disabled: boolean; onRun: (sample: Sample) => void
}) {
  const [samples, setSamples] = useState<Sample[] | null>(null)
  const [error, setError] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    setSamples(null)
    async function load() {
      try {
        const response = await fetch('/samples/manifest.json', { signal: controller.signal, mode: 'same-origin' })
        if (!response.ok) throw new Error()
        const manifest: unknown = await response.json()
        if (!Array.isArray(manifest) || !manifest.every(validSample) ||
          new Set(manifest.map(sample => sample.path)).size !== manifest.length) throw new Error()
        if (!controller.signal.aborted) setSamples(manifest.filter(sample => sample.type === type))
      } catch {
        if (!controller.signal.aborted) setError(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [type, revision])

  return <Panel title="Try Sample" description="Don't have an image or video to upload? Try one of our samples collected from a real university library environment.">
    {error ? <ErrorBox message="Daftar contoh media gagal dimuat." retry={() => setRevision(current => current + 1)} />
      : samples === null ? <p className="sample-status" role="status"><Spinner /> Memuat galeri…</p>
      : !samples.length ? <p className="muted">Contoh media belum tersedia. Kamu bisa memilih file dari perangkat.</p>
      : <div className="sample-gallery">
        {samples.map(sample => <article className="sample-card" key={sample.path}>
          <img src={sample.thumbnail} alt="" width={320} height={180} loading="lazy" />
          <div className="sample-card-body">
            <span className="demo-tag">{sample.type === 'image' ? 'Gambar' : 'Video'}</span>
            <h3>{sample.title}</h3>
            <p className="muted">{sample.description}</p>
            <Button type="button" variant="outline" className="stretch" disabled={disabled || Boolean(active)}
              aria-label={'Run Detection: ' + sample.title} onClick={() => onRun(sample)}>
              {active === sample.path ? <><Spinner /> Memuat contoh…</> : <><ScanLine size={16} /> Run Detection</>}
            </Button>
          </div>
        </article>)}
      </div>}
  </Panel>
}

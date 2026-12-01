import { Download, Image as ImageIcon, ScanLine } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { DetectionTable, FileDrop, InferenceFields, Preview, useMediaUrl } from '../components/Detection'
import { Metrics } from '../components/Occupancy'
import { Button, Empty, ErrorBox, PageTitle, Panel, Spinner, Toggle, useToast } from '../components/ui'
import { api, localInferenceApi, download, downloadText, upload } from '../services/api'
import { SampleGallery, type Sample } from '../components/SampleGallery'
import { useSampleMedia } from '../hooks/useSampleMedia'
import { browserMode } from '../services/runtime'
import type { ImageResult } from '../types'
import { defaults, elapsed } from '../utils'

export function ImageDetection({ demo = false }: { demo?: boolean }) {
  const [input, setInput] = useState<{ file: File; sample: boolean } | null>(null)
  const file = input?.file ?? null
  const [options, setOptions] = useState(defaults)
  const [result, setResult] = useState<ImageResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [boxes, setBoxes] = useState(true)
  const [error, setError] = useState('')
  const original = useMediaUrl(file)
  const toast = useToast()
  const analyzing = useRef<AbortController>(null)
  useEffect(() => () => analyzing.current?.abort(), [])
  const sample = useSampleMedia()

  function choose(next: File, isSample = false) {
    if (!/\.(jpe?g|png|webp)$/i.test(next.name) || !next.size || next.size > 20 * 1024 * 1024) {
      setError('Pilih gambar JPG, JPEG, PNG, atau WebP dengan ukuran hingga 20 MB.')
      return
    }
    if (!isSample) sample.reset()
    setInput({ file: next, sample: isSample }); setResult(null); setError('')
    return true
  }

  function reset() {
    sample.reset()
    analyzing.current?.abort()
    setInput(null); setResult(null); setError(''); setBusy(false)
  }

  async function runSample(entry: Sample) {
    const next = await sample.load(entry)
    if (next && choose(next, true)) void analyze(next, true)
  }

  async function analyze(next: File, isSample: boolean) {
    setBusy(true); setError(''); setResult(null)
    const controller = browserMode ? new AbortController() : null
    analyzing.current = controller
    try {
      const data = await (demo || isSample ? localInferenceApi : api)<ImageResult>('/api/detect/image', { ...upload(next, options), signal: controller?.signal })
      if (controller?.signal.aborted) return
      setResult(data)
      toast(data.summary.total ? 'Analisis gambar selesai.' : 'Analisis selesai. Belum ada kursi terdeteksi.')
    } catch (reason) {
      if (!controller?.signal.aborted) setError((reason as Error).message)
    } finally {
      if (!controller?.signal.aborted) setBusy(false)
    }
  }

  function exportRows(format: 'csv' | 'json') {
    if (!result) return
    const lines = ['id,kelas,status,confidence,x1,y1,x2,y2', ...result.rows.map(row =>
      [row.id, row.kelas, row.status, row.confidence, row.x1, row.y1, row.x2, row.y2].join(','))]
    if (format === 'csv') downloadText('\uFEFF' + lines.join('\r\n'), 'deteksi-gambar.csv', 'text/csv')
    else {
      const { annotated: _annotated, ...data } = result
      downloadText(JSON.stringify(data, null, 2), 'deteksi-gambar.json', 'application/json')
    }
  }

  return <>
    <PageTitle title="Deteksi Gambar" description="Analisis foto area belajar untuk menemukan kursi kosong dan terisi." />
    {(error || sample.error) && <ErrorBox message={error || sample.error} />}
    {result?.persistence_warning && <ErrorBox message={result.persistence_warning} />}
    <div className="workspace-grid">
      <Panel title="Gambar masukan"><FileDrop kind="image" file={file} choose={choose} disabled={busy || Boolean(sample.active)} />
        {browserMode && (file || sample.active) && <Button type="button" variant="ghost" className="panel-action" onClick={reset}>Reset deteksi</Button>}
      </Panel>
      <Panel title="Pengaturan deteksi"><InferenceFields options={options} set={setOptions} disabled={busy || Boolean(sample.active)} />
        <Button className="panel-action stretch" type="button" onClick={() => { if (input) void analyze(input.file, input.sample) }} disabled={!input || busy || Boolean(sample.active)}>
          {busy ? <Spinner /> : <ScanLine size={18} />}{busy ? 'Menganalisis…' : 'Analisis gambar'}</Button></Panel>
    </div>
    {browserMode && <SampleGallery type="image" active={sample.active} disabled={busy} onRun={runSample} />}
    <Panel title="Perbandingan gambar" description={result ? elapsed(result.elapsed_ms) + ' · ' + result.device : 'Gambar asli dan hasil inferensi YOLO'} action={
      <Toggle label="Bounding box" checked={boxes} set={setBoxes} disabled={!result} />}>
      <div className="two-columns">
        <Preview src={original} label="Gambar asli" placeholder={<Empty title="Belum ada gambar" detail="Pilih gambar untuk melihat pratinjau." icon={<ImageIcon />} />} />
        <Preview src={result ? (boxes ? result.annotated : original) : undefined} label="Hasil deteksi"
          placeholder={<Empty title={busy ? 'Menyiapkan model dan menganalisis gambar' : 'Belum ada hasil'} detail={busy ? 'YOLO sedang menganalisis gambar.' : 'Jalankan analisis untuk melihat hasil.'} icon={busy ? <Spinner /> : <ScanLine />} />} />
      </div>
      {result && <div className="action-row">
        <Button variant="outline" onClick={() => download(result.annotated, 'deteksi-gambar.png')}><Download size={17} /> Gambar anotasi</Button>
        <Button variant="outline" onClick={() => exportRows('csv')}><Download size={17} /> CSV</Button>
        <Button variant="outline" onClick={() => exportRows('json')}><Download size={17} /> JSON</Button>
      </div>}
    </Panel>
    {result && <><Metrics summary={result.summary} /><Panel title="Rincian deteksi">
      {result.rows.length ? <DetectionTable rows={result.rows} /> : <Empty title="Belum ada kursi terdeteksi" detail="Coba foto yang lebih jelas atau sesuaikan confidence minimum." icon={<ScanLine />} />}
    </Panel></>}
  </>
}

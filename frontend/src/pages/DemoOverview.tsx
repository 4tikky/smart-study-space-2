import { Camera, Image, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, PageTitle, Panel } from '../components/ui'

const tools = [
  { path: 'image', title: 'Deteksi Gambar', description: 'Analisis contoh atau foto dari perangkat dan unduh hasil anotasi.', icon: Image },
  { path: 'video', title: 'Deteksi Video', description: 'Lihat perubahan keterisian selama klip dan unduh video beranotasi.', icon: ScanLine },
  { path: 'live', title: 'Webcam Langsung', description: 'Gunakan kamera perangkat untuk menghitung kursi secara langsung.', icon: Camera },
]

export function DemoOverview() {
  return <>
    <PageTitle title="Ringkasan Demo" description="Pilih media untuk mencoba deteksi kursi kosong dan terisi di perangkat ini." />
    <div className="demo-tools">
      {tools.map(({ path, title, description, icon: Icon }) => <Panel key={path} title={title} description={description}>
        <Button asChild variant="outline"><Link to={path}><Icon size={17} /> Buka {title}</Link></Button>
      </Panel>)}
    </div>
    <p className="muted">Riwayat produksi, pengaturan, dan sumber kamera perpustakaan tersedia untuk operator terverifikasi. Unduh hasil demo sebelum meninggalkan halaman deteksi.</p>
  </>
}

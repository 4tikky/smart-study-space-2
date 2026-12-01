import { useEffect, useRef, useState } from 'react'
import type { Sample } from '../components/SampleGallery'

export function useSampleMedia() {
  const pending = useRef<AbortController>(null)
  const [active, setActive] = useState('')
  const [error, setError] = useState('')
  useEffect(() => () => pending.current?.abort(), [])

  function reset() {
    pending.current?.abort()
    pending.current = null
    setActive('')
    setError('')
  }

  async function load(sample: Sample) {
    reset()
    const request = new AbortController()
    pending.current = request
    setActive(sample.path)
    try {
      const response = await fetch(sample.path, { signal: request.signal, mode: 'same-origin' })
      if (!response.ok) throw new Error()
      const blob = await response.blob()
      request.signal.throwIfAborted()
      if (!blob.type.startsWith(sample.type + '/') || !blob.size) throw new Error()
      return new File([blob], sample.path.split('/').at(-1)!, { type: blob.type })
    } catch {
      if (!request.signal.aborted) setError('Contoh media gagal dimuat. Coba lagi atau pilih file dari perangkat.')
    } finally {
      if (pending.current === request) {
        pending.current = null
        setActive('')
      }
    }
  }

  return { active, error, load, reset }
}

import { expect, test, type Page } from '@playwright/test'
import { mockSampleMedia, uploadFixture, uploadVideoFixture } from './sample-media'

const supabaseOrigin = 'https://sss-demo-test.supabase.co'
const snapshot = () => ({
  server_now: new Date().toISOString(),
  floors: [{ id: 1, name: 'Lantai produksi', enabled: true, description: '' }],
  zones: [],
  cameras: [{ id: 1, floor_id: 1, name: 'Kamera produksi', enabled: true, kind: 'browser' }],
  reports: [],
  settings: { limited_at: 65, full_at: 90 },
})

async function mockDatabase(page: Page) {
  const requests: string[] = []
  await page.route(supabaseOrigin + '/**', async route => {
    const path = new URL(route.request().url()).pathname
    requests.push(path)
    if (path === '/rest/v1/rpc/public_snapshot') return route.fulfill({ json: snapshot() })
    return route.fulfill({ status: 403, json: { message: 'Unexpected request', code: '42501' } })
  })
  return requests
}

test('public entry on mobile and desktop preserves the dashboard and guards operator routes', async ({ page }) => {
  const requests = await mockDatabase(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Lantai produksi' })).toBeVisible()
  await page.getByRole('link', { name: 'Try Interactive Demo' }).click()
  await expect(page.getByRole('heading', { name: 'Ringkasan Demo' })).toBeVisible()
  await expect(page.getByText('Demo Mode', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Buka navigasi' }).click()
  await expect(page.getByRole('navigation', { name: 'Navigasi demo' }).getByRole('link', { name: 'Deteksi Gambar' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Pengaturan', exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ringkasan Demo' })).toBeVisible()
  await page.goto('/demo/settings')
  await expect(page.getByText('Fitur ini khusus operator')).toBeVisible()
  await page.goto('/operator/settings')
  await expect(page).toHaveURL(/\/masuk$/)
  await expect(page.getByText('or', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('link', { name: 'Continue as Demo Operator' }).click()
  await expect(page.getByRole('heading', { name: 'Ringkasan Demo' })).toBeVisible()
  await page.getByRole('link', { name: 'Exit Demo' }).click()
  await expect(page.getByRole('heading', { name: 'Lantai produksi' })).toBeVisible()
  expect(requests.length).toBeGreaterThan(0)
  expect(new Set(requests)).toEqual(new Set(['/rest/v1/rpc/public_snapshot']))
})

test('simultaneous demo tabs run real sample image and video inference with separate results and downloads', async ({ page, context }) => {
  const second = await context.newPage()
  const requests = await Promise.all([mockDatabase(page), mockDatabase(second)])
  await Promise.all([mockSampleMedia(page), mockSampleMedia(second)])
  await Promise.all([page.goto('/demo/image'), second.goto('/demo/video')])
  await expect(page.getByRole('heading', { name: 'Fixture Two' })).toBeVisible()
  await expect(second.getByRole('heading', { name: 'Fixture One' })).toHaveCount(0)
  await expect(page.locator('.sample-card img').first()).toHaveJSProperty('naturalWidth', 1400)
  for (const tab of [page, second]) {
    await tab.getByLabel('Resolusi inferensi').selectOption('320')
    await tab.getByRole('combobox').filter({ has: tab.getByRole('option', { name: 'CPU · WebAssembly' }) }).selectOption('cpu')
  }
  await Promise.all([
    page.getByRole('button', { name: 'Run Detection: Fixture One' }).click(),
    second.getByRole('button', { name: 'Run Detection: Video Fixture' }).click(),
  ])
  await expect(page.getByRole('heading', { name: 'Rincian deteksi' })).toBeVisible({ timeout: 60000 })
  await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible()
  const videoDownload = second.getByRole('button', { name: /Unduh (MP4|WEBM)/ })
  await expect(videoDownload).toBeVisible({ timeout: 60000 })
  for (const [tab, button, name] of [
    [page, page.getByRole('button', { name: 'JSON' }), /^deteksi-gambar\.json$/],
    [second, videoDownload, /^deteksi-video\.(mp4|webm)$/],
  ] as const) {
    const [download] = await Promise.all([tab.waitForEvent('download'), button.click()])
    expect(download.suggestedFilename()).toMatch(name)
    expect(await download.failure()).toBeNull()
  }
  const output = await second.locator('video[src^="blob:"]').last().getAttribute('src')
  expect(output).toMatch(/^blob:/)
  await expect(second.locator('video[src^="blob:"]').last()).toHaveJSProperty('videoWidth', 1280)
  await second.bringToFront()
  const original = second.locator('video[src^="blob:"]').first()
  await expect(original).toHaveJSProperty('controls', true)
  await expect(second.locator('video[src^="blob:"]').last()).toHaveJSProperty('controls', true)
  expect(await original.evaluate(async element => {
    const video = element as HTMLVideoElement
    video.muted = true
    video.loop = true
    await video.play()
    const playing = !video.paused && !video.ended
    video.pause()
    return playing
  })).toBe(true)
  await second.getByRole('navigation', { name: 'Navigasi demo' }).getByRole('link', { name: 'Ringkasan' }).click()
  await expect.poll(() => second.evaluate(url => fetch(url!).then(() => true, () => false), output)).toBe(false)
  await second.goto('/demo/video')
  await second.reload()
  await expect(second.getByText('Belum ada video hasil')).toBeVisible()
  await second.locator('input[type="file"]').setInputFiles(uploadVideoFixture)
  await expect(second.getByText('1280x720.mp4', { exact: true })).toBeVisible()
  await second.getByRole('button', { name: 'Proses video' }).click()
  await expect(videoDownload).toBeVisible({ timeout: 60000 })
  await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible()
  await page.getByRole('button', { name: 'Run Detection: Fixture Two' }).click()
  await expect(page.getByText('fixture-two.webp')).toBeVisible()
  await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible()
  await page.getByRole('button', { name: 'Reset deteksi' }).click()
  await expect(page.getByRole('table')).toHaveCount(0)
  await page.locator('input[type="file"]').setInputFiles(uploadFixture)
  await expect(page.getByText('library-study-room.webp', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Analisis gambar' }).click()
  await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible()
  expect(requests.flat()).toEqual([])
})

test('demo webcam requests permission on start, renders boxes and stops tracks on exit', async ({ page }) => {
  const requests = await mockDatabase(page)
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    const camera = { requests: 0, tracks: [] as MediaStreamTrack[] }
    Object.assign(window, { demoCamera: camera })
    navigator.mediaDevices.getUserMedia = async constraints => {
      camera.requests++
      const stream = await original(constraints)
      camera.tracks.push(...stream.getTracks())
      return stream
    }
  })
  await page.goto('/demo/live')
  await expect(page.getByText('Kamera belum aktif')).toBeVisible()
  expect(await page.evaluate(() => (window as any).demoCamera.requests)).toBe(0)
  await expect(page.getByLabel('Sumber pemantauan')).toHaveCount(0)
  await page.getByLabel('Resolusi inferensi').selectOption('320')
  await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'CPU · WebAssembly' }) }).selectOption('cpu')
  await page.getByRole('button', { name: 'Mulai pemantauan' }).click()
  await expect(page.getByRole('img', { name: 'Frame terbaru dari sumber pemantauan' })).toBeVisible({ timeout: 60000 })
  await expect(page.locator('.live-frame svg text').first()).toContainText('%')
  expect(requests).toEqual([])
  await page.getByRole('link', { name: 'Exit Demo' }).click()
  await expect.poll(() => page.evaluate(() => (window as any).demoCamera.tracks.map((track: MediaStreamTrack) => track.readyState))).toEqual(['ended'])
  expect(requests.every(path => path === '/rest/v1/rpc/public_snapshot')).toBe(true)
})

test('verified operator can still log in, open protected workspace, and log out', async ({ page }) => {
  const requests: string[] = []
  const operator = { id: '11111111-1111-4111-8111-111111111111', email: 'operator@example.test', aud: 'authenticated', role: 'authenticated' }
  const jwt = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: operator.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'c2ln'].join('.')
  await page.route(supabaseOrigin + '/**', async route => {
    const path = new URL(route.request().url()).pathname
    requests.push(path)
    if (path === '/auth/v1/token') return route.fulfill({ json: { access_token: jwt, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, user: operator } })
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 })
    if (path === '/rest/v1/rpc/is_operator') return route.fulfill({ json: true })
    if (path === '/rest/v1/rpc/public_snapshot') return route.fulfill({ json: snapshot() })
    if (path === '/rest/v1/history') return route.fulfill({ json: [] })
    if (path === '/rest/v1/rpc/record_detection') return route.fulfill({ json: 1 })
    return route.fulfill({ status: 404, json: { message: 'Unexpected request' } })
  })
  await page.goto('/masuk')
  await page.getByLabel('Email').fill(operator.email)
  await page.getByLabel('Kata sandi').fill('test-password')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page).toHaveURL(/\/operator$/)
  await expect(page.getByText('Operator terverifikasi')).toBeVisible()
  await page.getByRole('link', { name: 'Deteksi Gambar' }).click()
  await page.getByLabel('Resolusi inferensi').selectOption('480')
  await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'CPU · WebAssembly' }) }).selectOption('cpu')
  await page.getByRole('button', { name: 'Run Detection: Meja panjang saat ramai' }).click()
  await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible({ timeout: 60000 })
  expect(requests).not.toContain('/rest/v1/rpc/record_detection')
  await page.locator('input[type="file"]').setInputFiles(uploadFixture)
  await page.getByRole('button', { name: 'Analisis gambar' }).click()
  await expect(page.getByRole('table').getByRole('row').nth(1)).toBeVisible({ timeout: 60000 })
  expect(requests).toContain('/rest/v1/rpc/record_detection')
  await page.getByRole('link', { name: 'Deteksi Video' }).click()
  await page.getByLabel('Resolusi inferensi').selectOption('320')
  await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'CPU · WebAssembly' }) }).selectOption('cpu')
  await page.getByLabel('Interval sampling').selectOption('120')
  await page.getByRole('button', { name: 'Run Detection: Aktivitas di meja baca' }).click()
  await expect(page.getByRole('button', { name: /Unduh (MP4|WEBM)/ })).toBeVisible({ timeout: 120000 })
  expect(requests.filter(path => path === '/rest/v1/rpc/record_detection')).toHaveLength(1)
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Masuk operator' })).toBeVisible()
  expect(requests).toEqual(expect.arrayContaining(['/auth/v1/token', '/rest/v1/rpc/is_operator', '/auth/v1/logout']))
})

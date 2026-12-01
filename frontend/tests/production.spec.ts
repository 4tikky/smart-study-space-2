import { test, expect, type Page } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import type { Sample } from '../src/components/SampleGallery'
const worker = readdirSync(new URL('../dist/assets/', import.meta.url)).find(name => /^inference\.worker-.*\.js$/.test(name))!
const reference = JSON.parse(readFileSync(new URL('../../tools/onnx-validation.json', import.meta.url), 'utf8'))

test('static production bundle protects operator routes and makes no FastAPI requests', async ({ page }) => {
  const apiRequests: string[] = []
  page.on('request', request => { if (/\/api\/|:8000\/|\/ws\//.test(request.url())) apiRequests.push(request.url()) })
  await page.goto('/operator/video')
  await expect(page).toHaveURL(/\/masuk$/)
  await expect(page.getByRole('heading', { name: 'Masuk operator' })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Mode operator/ })).toBeVisible()
  expect(apiRequests).toEqual([])
})

test('production worker executes real ONNX under the deployment CSP', async ({ page }) => {
  const violations: string[] = []
  page.on('console', message => { if (/Content Security Policy|Refused to/.test(message.text())) violations.push(message.text()) })
  await page.goto('/masuk')
  const result = await page.evaluate(async workerFile => {
    const bitmap = await createImageBitmap(await (await fetch('/library-study-room.webp')).blob())
    const worker = new Worker('/assets/' + workerFile, { type: 'module' })
    try { return await new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Production inference timeout')), 120000)
      worker.onmessage = event => { clearTimeout(timer); event.data.error ? reject(new Error(event.data.error)) : resolve(event.data.result) }
      worker.onerror = event => { clearTimeout(timer); reject(new Error(event.message)) }
      worker.postMessage({ id: 1, bitmap, options: { confidence: 0.25, resolution: 320, device: 'cpu' } }, [bitmap])
    }) } finally { worker.terminate() }
  }, worker)
  const expected = reference.comparisons.find((row: any) => row.fixture === 'landscape' && row.resolution === 320 && row.confidence === 0.25)
  expect(result.rows.length).toBe(expected.detections)
  expect(result.device).toBe('WebAssembly')
  expect(violations).toEqual([])
})

async function readCatalog(page: Page): Promise<Sample[]> {
  const response = await page.request.get('/samples/manifest.json')
  expect(response.ok()).toBe(true)
  return response.json()
}

async function selectWasm(page: Page, resolution: string) {
  await page.getByLabel('Resolusi inferensi').selectOption(resolution)
  await page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'CPU · WebAssembly' }) }).selectOption('cpu')
}

test('homepage serves the library photograph on desktop and mobile', async ({ page }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/')
    const hero = page.getByRole('img', { name: 'Pengunjung belajar di meja panjang perpustakaan' })
    await expect(hero).toBeVisible()
    await expect(hero).toHaveAttribute('src', '/foto-ruang-belajar.jpg')
    await hero.evaluate(element => (element as HTMLImageElement).decode())
    await expect(hero).toHaveCSS('object-fit', 'cover')
    await expect(hero).toHaveCSS('object-position', width === 390 ? '50% 65%' : '51% 57%')
    await expect(page.getByRole('link', { name: 'Try Interactive Demo' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test('mobile demo loads every library photo and thumbnail and runs actual ONNX inference', async ({ page }) => {
  const photos = (await readCatalog(page)).filter(sample => sample.type === 'image')
  expect(photos.length).toBeGreaterThanOrEqual(4)
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('/demo/image')
  await selectWasm(page, '480')
  for (const photo of photos) {
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: photo.title, exact: true }) })
    const thumbnail = card.locator('img')
    await thumbnail.scrollIntoViewIfNeeded()
    await thumbnail.evaluate(element => (element as HTMLImageElement).decode())
    await expect(thumbnail).toHaveJSProperty('complete', true)
    await card.getByRole('button', { name: /Run Detection/ }).click()
    await expect(page.getByText(photo.path.split('/').at(-1)!, { exact: true })).toBeVisible()
    const rows = page.getByRole('table').getByRole('row')
    await expect(rows.nth(1)).toBeVisible({ timeout: 60000 })
    console.log(photo.path + ' detected seats:', await rows.count() - 1)
  }
})

test('production demo plays each library clip and runs actual ONNX inference', async ({ page }) => {
  const videos = (await readCatalog(page)).filter(sample => sample.type === 'video')
  expect(videos.length).toBeGreaterThanOrEqual(1)
  await page.goto('/demo/video')
  await selectWasm(page, '320')
  await page.getByLabel('Interval sampling').selectOption('60')
  for (const video of videos) {
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: video.title, exact: true }) })
    const thumbnail = card.locator('img')
    await thumbnail.scrollIntoViewIfNeeded()
    await thumbnail.evaluate(element => (element as HTMLImageElement).decode())
    await card.getByRole('button', { name: /Run Detection/ }).click()
    const original = page.locator('video[preload="metadata"]')
    await expect(original).toBeVisible()
    await expect.poll(() => original.evaluate(element => (element as HTMLVideoElement).duration)).toBeGreaterThan(0)
    await original.evaluate(async element => {
      const video = element as HTMLVideoElement
      video.muted = true
      await video.play()
      video.pause()
    })
    await expect(page.getByRole('button', { name: /Unduh (MP4|WEBM)/ })).toBeVisible({ timeout: 120000 })
    const count = page.locator('.metric').filter({ hasText: 'Kursi terdeteksi' }).locator('dd')
    expect(Number(await count.innerText())).toBeGreaterThan(0)
    await expect(page.locator('video').last()).toHaveJSProperty('controls', true)
    console.log(video.path + ' detected seats in displayed frame:', await count.innerText())
  }
  await page.goto('/operator/settings')
  await expect(page).toHaveURL(/\/masuk$/)
})

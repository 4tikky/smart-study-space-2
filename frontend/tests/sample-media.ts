import type { Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const image = fileURLToPath(new URL('../public/library-study-room.webp', import.meta.url))
const video = fileURLToPath(new URL('./fixtures/1280x720.mp4', import.meta.url))

// These fixtures are only exposed by the test runner. The published catalog
// can contain only approved media from the library.
export async function mockSampleMedia(page: Page) {
  const entries = [
    { type: 'image', path: '/samples/images/fixture-one.webp', title: 'Fixture One', description: 'First image fixture' },
    { type: 'image', path: '/samples/images/fixture-two.webp', title: 'Fixture Two', description: 'Second image fixture' },
    { type: 'video', path: '/samples/videos/fixture.mp4', title: 'Video Fixture', description: 'Video inference fixture' },
  ].map(entry => ({ ...entry, thumbnail: '/samples/thumbnails/fixture.webp' }))
  await page.route('**/samples/manifest.json', route => route.fulfill({ json: entries }))
  await page.route('**/samples/**/*.webp', route => route.fulfill({ path: image, contentType: 'image/webp' }))
  await page.route('**/samples/videos/fixture.mp4', route => route.fulfill({ path: video, contentType: 'video/mp4' }))
}

export const uploadFixture = image
export const uploadVideoFixture = video

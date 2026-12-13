// Run against the self-contained file. Optional snapshots are the public README images.
import { chromium, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--disable-gpu'],
})
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 900 } })
  const log = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') log.push(msg.text())
  })
  page.on('pageerror', (e) => log.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) log.push(r.url())
  })
  page.setDefaultTimeout(6000)
  await page.goto(pathToFileURL(resolve('TOPIUM-Manipulator-Studio.html')).href)
  const snap = async (name, fullPage = false) => {
    if (!process.argv.includes('--screenshots')) return
    await page.mouse.move(3, 3)
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    await page.screenshot({ path: 'docs/screenshots/' + name + '.png', fullPage })
  }
  const scene = async (name) => {
    await page.locator('.preset').click()
    await page.getByRole('dialog').getByRole('button', { name }).click()
    await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  }
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await snap('studio')
  await scene('Obstacle avoidance')
  await page.getByText('Plan path', { exact: true }).click()
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.getByRole('button', { name: 'Position', exact: true }).click()
  await snap('planning')
  await page.getByText(/RRT-Connect/).click()
  await expect(page.locator('.summary')).toContainText('4 waypoints')
  console.log(await page.locator('.summary').innerText())
  await page.keyboard.press('Escape')
  await page.getByLabel('Play', { exact: true }).click()
  await expect
    .poll(async () => Number(await page.getByLabel('Simulation time').inputValue()))
    .toBeGreaterThan(0.1)
  await page.getByLabel('Pause', { exact: true }).click()
  await page.getByLabel('Export', { exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByText('Trajectory CSV', { exact: true }).click()
  const contents = await readFile(await (await pending).path(), 'utf8')
  expect(contents.split('\n')).toHaveLength(362)
  await page.keyboard.press('Escape')
  await scene('Workspace analysis')
  await page.getByLabel('Toggle theme').click()
  await snap('workspace')
  await page.getByLabel('Toggle theme').click()
  await scene('Pick and place')
  await page.getByRole('button', { name: 'Velocity', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await snap('mobile', true)
  expect(log).toEqual([])
  console.log('Offline check passed. 361 CSV samples, no HTTP requests or browser errors.')
} finally {
  await browser.close()
}

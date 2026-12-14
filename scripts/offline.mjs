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
  const { version } = JSON.parse(await readFile('package.json', 'utf8'))
  await expect(page).toHaveTitle('TOPIUM · Manipulator Studio v' + version)
  const snap = async (name, fullPage = false) => {
    if (!process.argv.includes('--screenshots')) return
    await page.getByLabel('Simulation time').blur()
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
  const scrub = async (t) => {
    await page.getByLabel('Simulation time').fill(String(t))
    await expect(page.getByLabel('Simulation time')).toHaveValue(String(t))
  }
  await scrub(4)
  await expect(page.getByTestId('jaw-state')).toHaveText('Carrying')
  await expect(page.getByTestId('attachment')).toHaveText('Attached')
  await snap('carry')
  await scrub(6)
  await expect(page.getByTestId('attachment')).toHaveText('Detached')
  await expect(page.getByLabel('Joint 3 angle')).toHaveValue('-43.0')
  await page.getByLabel('Reset scenario').click()
  for (const [name, value] of [
    ['Target X', '-1.4'],
    ['Target Y', '1.3'],
  ]) {
    await page.getByLabel(name).fill(value)
    await page.getByLabel(name).press('Enter')
  }
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await scrub(3.1)
  await expect(page.getByTestId('jaw-state')).toHaveText('Grasped')
  await snap('behind')
  await page.getByLabel('Export', { exact: true }).click()
  const picked = page.waitForEvent('download')
  await page.getByText('Trajectory CSV', { exact: true }).click()
  const pickCSV = await readFile(await (await picked).path(), 'utf8')
  expect(pickCSV.split('\n')).toHaveLength(362)
  expect(pickCSV).toContain('1,Carrying,Carry')
  expect(pickCSV.trim().endsWith('0,Open,Complete')).toBe(true)
  await page.keyboard.press('Escape')
  console.log(
    'Baseball pickup, attachment, return and release verified. Negative X CSV has 361 samples.',
  )
  await scene('Elbow up vs. down')
  await page.locator('.branches').getByText('Elbow down').click()
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await expect(page.getByLabel('Target orientation')).toHaveCount(0)
  await scrub(3.1)
  await expect(page.getByTestId('jaw-state')).toHaveText('Grasped')
  await expect(page.getByTestId('attachment')).toHaveText('Attached')
  await expect(page.locator('.joint-summary code')).toHaveCount(2)
  await snap('two-link')
  await scrub(6)
  await expect(page.getByTestId('phase')).toHaveText('Complete')
  await expect(page.getByTestId('attachment')).toHaveText('Detached')
  await expect(page.getByLabel('Joint 1 angle')).toHaveValue('15.0')
  await expect(page.getByLabel('Joint 2 angle')).toHaveValue('25.0')
  await expect(page.getByTestId('gap')).toHaveText('140.0 mm gap')
  await page.getByLabel('Reset scenario').click()
  await page.getByText('3R Planar').click()
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.getByText('2R Planar').click()
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.locator('.preset').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Unreachable target/ })
    .click()
  await expect(page.locator('.canvas-status')).toHaveText('IK unavailable')
  await expect(page.getByLabel('Play', { exact: true })).toBeDisabled()
  await expect(page.getByTestId('baseball')).toBeVisible()
  await expect(page.getByTestId('gripper')).toBeVisible()
  await scene('Obstacle avoidance')
  await page.getByText('Plan path', { exact: true }).click()
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.getByRole('button', { name: 'Position', exact: true }).click()
  await snap('planning')
  await page.getByText(/RRT-Connect/).click()
  await expect(page.locator('.summary')).toContainText('9 waypoints')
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
  expect(contents.split('\n')[0].split(',')).toHaveLength(16)
  expect(contents).toContain('1,Carrying,Carry')
  expect(contents.trim().endsWith('0,Open,Complete')).toBe(true)
  await page.keyboard.press('Escape')
  await scene('Workspace analysis')
  await page.getByLabel('Toggle theme').click()
  await snap('workspace')
  await page.getByLabel('Toggle theme').click()
  await scene('Pick and place')
  await page.getByRole('button', { name: 'Velocity', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await scrub(4)
  await snap('mobile', true)
  await snap('phone-3r')
  await page.getByLabel('Reset scenario').click()
  await page.getByText('2R Planar').click()
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.evaluate(() => window.scrollTo(0, 0))
  await scrub(4)
  await expect(page.getByTestId('attachment')).toHaveText('Attached')
  await expect(page.getByTestId('jaw-state')).toHaveText('Carrying')
  await expect(page.getByTestId('gripper')).toBeVisible()
  await expect(page.getByTestId('baseball')).toBeVisible()
  await snap('mobile-2r', true)
  await snap('phone-2r')
  await scrub(6)
  await expect(page.getByTestId('phase')).toHaveText('Complete')
  console.log('Verified ' + version + ' 2R and 3R in Chromium ' + browser.version())
  expect(log).toEqual([])
  console.log('Offline check passed. 361 CSV samples, no HTTP requests or browser errors.')
} finally {
  await browser.close()
}

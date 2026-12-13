import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFile } from 'node:fs/promises'
const errors = new Map<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const log: string[] = []
  errors.set(page, log)
  page.on('pageerror', (e) => log.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') log.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) log.push(r.url())
  })
  await page.goto('./')
  await expect(page.getByText('Path validated')).toBeVisible()
})
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([])
  errors.delete(page)
})
async function set(field: Locator, v: string) {
  await field.fill(v)
  await field.press('Enter')
}
async function select(page: Page, name: string) {
  await page.getByLabel('Scenarios', { exact: true }).click()
  await page.getByRole('dialog').locator('button.item').filter({ hasText: name }).last().click()
}
async function drag(page: Page, item: Locator, dx: number, dy: number) {
  const b = (await item.boundingBox())!
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 6 })
  await page.mouse.up()
}
test('boots below the repository path with a validated scenario and no external resources', async ({
  page,
}) => {
  const urls = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name))
  expect(urls.some((x) => x.includes('/topium-manipulator-studio/assets/'))).toBe(true)
  expect(
    urls.every(
      (x) =>
        x.startsWith('http://127.0.0.1:4173/topium-manipulator-studio/') || /^(data|blob):/.test(x),
    ),
  ).toBe(true)
  await page.getByLabel('Toggle theme').click()
  await expect(page.locator('.studio')).toHaveClass(/light/)
  await page.getByLabel('Joint 1 slider').press('ArrowLeft')
  await expect(page.getByLabel('Joint 1 angle')).toHaveValue('68.9')
  await page.getByLabel('Reset scenario').click()
  await expect(page.getByLabel('Joint 1 angle')).toHaveValue('69.0')
})
test('drag target, compute in worker, change model and apply both branches', async ({ page }) => {
  const target = page.getByLabel('Target X')
  const x = await target.inputValue()
  await drag(page, page.getByTestId('target'), -45, 12)
  await expect(target).not.toHaveValue(x)
  await page.getByText('Plan path', { exact: true }).click()
  await expect(page.getByText('Path validated')).toBeVisible()
  await page.getByText('2R Planar').click()
  for (const branch of ['up', 'down']) {
    await page.getByText('Elbow ' + branch).click()
    await page.getByText('Apply IK').click()
    expect(Math.sign(Number(await page.getByLabel('Joint 2 angle').inputValue()))).toBe(
      branch === 'up' ? -1 : 1,
    )
  }
  await page.getByText('3R Planar').click()
  await set(page.getByLabel('Target X'), '10')
  await expect(page.getByRole('alert')).toContainText('Outside geometric reach')
  await expect(page.getByText('Plan path', { exact: true })).toBeDisabled()
})
test('places, drags, resizes and deletes obstacles, then validates a detour', async ({ page }) => {
  const scene = page.getByLabel('Planar arm workspace')
  await page.getByLabel('Place circle').click()
  await scene.click({ position: { x: 260, y: 440 } })
  const obstacle = page.getByLabel('Obstacle 1', { exact: true })
  const x = await obstacle.locator('circle').getAttribute('cx')
  await drag(page, obstacle, 70, -60)
  expect(await obstacle.locator('circle').getAttribute('cx')).not.toBe(x)
  await page.getByText('Obstacles', { exact: false }).first().click()
  await set(page.getByLabel('radius 1'), '0.35')
  await page.getByLabel('Delete obstacle 1').click()
  await page.getByText('Add rectangle').click()
  await scene.click({ position: { x: 320, y: 320 } })
  await expect(obstacle.locator('rect')).toBeVisible()
  await select(page, 'Obstacle avoidance')
  await page.getByText('Plan path', { exact: true }).click()
  await expect(page.getByText('Path validated')).toBeVisible()
  await page.getByText('RRT-Connect', { exact: false }).click()
  await expect(page.getByText(/all edges validated/)).toBeVisible()
})
test('play, pause, resume, scrub, inspect all plots, adjust time and rewind', async ({ page }) => {
  const slider = page.getByLabel('Simulation time')
  await page.getByLabel('Speed').selectOption('2×')
  await page.getByLabel('Play', { exact: true }).click()
  await expect.poll(async () => +(await slider.inputValue())).toBeGreaterThan(0.1)
  await page.getByLabel('Pause', { exact: true }).click()
  const held = await slider.inputValue()
  await page.waitForTimeout(100)
  expect(await slider.inputValue()).toBe(held)
  await page.getByLabel('Play', { exact: true }).click()
  await expect.poll(async () => +(await slider.inputValue())).toBeGreaterThan(+held)
  await page.getByLabel('Pause', { exact: true }).click()
  for (const name of ['Velocity', 'Acceleration', 'Position', 'Tool XY']) {
    await page.getByRole('button', { name, exact: true }).click()
    const chart = page.getByRole('img', { name: new RegExp(name + ' plot') })
    await chart.click()
    expect(Number(await slider.inputValue())).toBeCloseTo(3, 0)
  }
  await page.getByLabel('Trajectory settings').click()
  await set(page.getByLabel('Duration', { exact: true }), '3.5')
  await set(page.getByLabel('Sample rate', { exact: true }), '100')
  await page.keyboard.press('Escape')
  await expect(slider).toHaveAttribute('max', '3.5')
  await slider.press('End')
  await expect(slider).toHaveValue('3.5')
  await page.getByLabel('Rewind').click()
  await expect(slider).toHaveValue('0')
})
test('downloads, reloads, rejects broken inputs, and saves a local copy', async ({ page }) => {
  await page.getByLabel('Export', { exact: true }).click()
  async function get(label: string) {
    const pending = page.waitForEvent('download')
    await page.getByText(label, { exact: true }).click()
    return readFile(await (await pending).path(), 'utf8')
  }
  const scene = await get('Scenario JSON'),
    csv = await get('Trajectory CSV'),
    trajectory = JSON.parse(await get('Trajectory JSON'))
  expect(csv.split('\n')).toHaveLength(362)
  expect(trajectory.frames).toHaveLength(361)
  expect(trajectory.frames[0].q).toEqual(JSON.parse(scene).start)
  await page.keyboard.press('Escape')
  await page.getByLabel('Scenarios', { exact: true }).click()
  const file = page.getByLabel('Import JSON file')
  const upload = (s: string) =>
    file.setInputFiles({ name: 'case.json', mimeType: 'application/json', buffer: Buffer.from(s) })
  await upload('{"version":999}')
  await expect(page.getByText(/Import rejected/)).toBeVisible()
  await upload(scene.replace('Pick and place', 'Imported case'))
  await expect(page.locator('.preset')).toHaveText('Imported case')
  await page.getByLabel('Scenarios', { exact: true }).click()
  await page.getByLabel('Scenario name').fill('Custom arm')
  await page.getByText('Save copy').click()
  await page.reload()
  await select(page, 'Custom arm')
  await expect(page.locator('.preset')).toHaveText('Custom arm')
})
test('workspace sampling, zoom, pan and custom geometry', async ({ page }) => {
  const tip = page.getByTestId('target')
  const pos = async () => tip.getAttribute('transform')
  const init = await pos()
  await page.getByLabel('Zoom in').click()
  expect(await pos()).not.toBe(init)
  await page.getByLabel('Fit scene').click()
  expect(await pos()).toBe(init)
  await drag(page, page.getByLabel('Planar arm workspace'), 33, 50)
  expect(await pos()).not.toBe(init)
  await page.getByRole('switch', { name: 'Show workspace' }).click()
  await expect(page.getByText(/samples · approximate/)).toBeVisible()
  await set(page.getByLabel('Link 1 length'), '0.61')
  await page.getByLabel('Joint limits and thickness').click()
  await set(page.getByLabel('Maximum 1'), '60')
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Joint 1 angle')).toHaveValue('60.0')
})
test('responsive controls fit and remain interactive at phone and tablet sizes', async ({ page }) => {
  for (const [width, height] of [
    [320, 670],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.getByLabel('Joint 1 slider').press('ArrowLeft')
    await page.getByLabel('Reset scenario').click()
    await expect(page.getByText('Path validated')).toBeVisible()
  }
})
test('makes a goal invalid on contact and clears the previous plot', async ({ page }) => {
  await page.getByLabel('Place circle').click()
  const target = page.getByTestId('target').locator('circle').last()
  await target.click()
  await page.getByText('Plan path', { exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Invalid goal configuration')
  await expect(page.getByLabel('Play', { exact: true })).toBeDisabled()
})
test('loads all example scenes including numerical workspace and explicit IK failure', async ({
  page,
}) => {
  for (const name of [
    'Two-link basics',
    'Elbow up vs. down',
    'Unreachable target',
    'Near singularity',
    'Orientation control',
    'Workspace analysis',
    'Circular obstacle',
    'Obstacle avoidance',
    'Joint trajectory',
    'Pick and place',
  ]) {
    await select(page, name)
    await expect(page.locator('.preset')).toContainText(name)
    await expect(page.locator('.canvas-status')).toHaveText(
      name === 'Unreachable target' ? 'IK unavailable' : 'Path validated',
    )
  }
})
test('places a shape with the keyboard and toggles the exact thickness view', async ({ page }) => {
  await page.getByRole('button', { name: /Obstacles/ }).click()
  await page.getByRole('button', { name: 'Add circle' }).press('Enter')
  await expect(page.locator('main')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Obstacle 1', { exact: true })).toBeVisible()
  await page.getByLabel('Collision geometry').click()
  await expect(page.getByText('Capsules')).toBeVisible()
  await page.getByText('Plan path', { exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Invalid goal')
})

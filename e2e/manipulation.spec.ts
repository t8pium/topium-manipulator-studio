import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function dragBall(page: Page, x: number, y: number) {
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.evaluate(async () => {
    await document.fonts.ready
    window.scrollTo(0, 0)
  })
  const { from, to } = await page.evaluate(
    ([x, y]) => {
      const svg = document.querySelector('svg.scene')!
      const transform = (selector: string) =>
        (svg.querySelector(selector) as SVGGraphicsElement).getScreenCTM()!
      const scale = transform('[data-testid="gripper"]')
      const k = Math.hypot(scale.a, scale.b)
      const base = transform('.arm > g')
      const ball = transform('[data-testid="baseball"]')
      return { from: [ball.e, ball.f], to: [base.e + k * x, base.f - k * y] }
    },
    [x, y],
  )
  await page.mouse.move(from[0], from[1])
  await page.mouse.down()
  await page.mouse.move(to[0], to[1], { steps: 9 })
  await page.mouse.up()
}
async function readFrame(page: Page) {
  return page.evaluate(() => {
    const el = (key: string) => document.querySelector('[data-testid="' + key + '"]')!
    const matrix = (e: Element) => (e as SVGGraphicsElement).getCTM()!
    const ball = el('baseball'),
      b = matrix(ball),
      w = matrix(el('gripper'))
    const scale = Math.hypot(w.a, w.b)
    // Chromium's getCTM rounds to float32. Compute the sub-micrometre
    // alignment from the source transforms before rasterisation as well.
    const components = (key: string) =>
      el(key)
        .getAttribute('transform')!
        .match(/[-+0-9.]+(?:e[-+]?\d+)?/gi)!
        .map(Number)
    const [x, y, angle, k] = components('gripper')
    const [bx, by] = components('target')
    const theta = (angle * Math.PI) / 180
    const sourceOffsetError = Math.hypot(
      (bx - x) / k - 0.14 * Math.cos(theta),
      (by - y) / k - 0.14 * Math.sin(theta),
    )
    const count = document.querySelectorAll('.joint-summary code').length
    const joints = Array.from(document.querySelectorAll('.arm > g')).slice(-count).map(matrix)
    const points = [...joints, w]
    let clearance = Infinity
    for (let i = 0; i < count; i++) {
      const a = points[i],
        end = points[i + 1],
        dx = end.e - a.e,
        dy = end.f - a.f
      const u = Math.max(0, Math.min(1, ((b.e - a.e) * dx + (b.f - a.f) * dy) / (dx * dx + dy * dy)))
      clearance = Math.min(
        clearance,
        Math.hypot(a.e + u * dx - b.e, a.f + u * dy - b.f) / scale - 0.045 - 0.0366,
      )
    }
    const fingers = Array.from(
      el('gripper').querySelectorAll('g[data-gap] > g > line:first-child'),
    ).slice(-2)
    const gap = Number(fingers[1].getAttribute('y1')) - Number(fingers[0].getAttribute('y1')) - 0.022
    return {
      phase: el('phase').textContent,
      state: el('jaw-state').textContent,
      attached: ball.getAttribute('data-holding') === 'true',
      x: Number(ball.getAttribute('data-x')),
      y: Number(ball.getAttribute('data-y')),
      q: [1, 2, 3]
        .slice(0, count)
        .map((i) =>
          Number(
            (document.querySelector('[aria-label="Joint ' + i + ' angle"]') as HTMLInputElement).value,
          ),
        ),
      gap,
      clearance,
      sourceOffsetError,
      offsetError: Math.hypot(b.e - w.e - 0.14 * w.a, b.f - w.f - 0.14 * w.b) / scale,
      base: [joints[0].e, joints[0].f],
      wrist: Math.atan2(-w.b, w.a),
    }
  })
}
for (const [width, height] of [
  [1440, 900],
  [390, 844],
]) {
  for (const n of [3, 2])
    test(
      n + 'R drag behind the base, grasp, transport and release in the rendered scene at ' + width,
      async ({ page }) => {
        const errors: string[] = []
        page.on('pageerror', (e) => errors.push(e.message))
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text())
        })
        await page.setViewportSize({ width, height })
        await page.goto('./')
        await expect(page.locator('.preset')).toHaveText('Pick and place')
        if (n === 2) await page.getByText('2R Planar').click()
        await dragBall(page, -1.4, 1.3)
        await page.getByRole('button', { name: 'Plan path', exact: true }).click()
        await expect(page.locator('.canvas-status')).toHaveText('Path validated')
        const start = await readFrame(page)
        expect(start.x).toBeCloseTo(-1.4, 1)
        expect(start.y).toBeCloseTo(1.3, 1)
        expect(start.q).toEqual([69, -86, -43].slice(0, n))
        expect(start.gap).toBeCloseTo(0.14, 8)
        await page.getByLabel('Play', { exact: true }).click()
        const samples = [start]
        const until = Date.now() + 11000
        while (Date.now() < until) {
          const f = await readFrame(page)
          samples.push(f)
          if (f.phase === 'Complete') break
          await page.waitForTimeout(35)
        }
        const end = samples.at(-1)!
        expect(end.phase).toBe('Complete')
        for (const i of [0, 1, 2].slice(0, n))
          expect(samples.some((f) => Math.abs(f.q[i] - start.q[i]) > 1)).toBe(true)
        expect(samples.some((f) => Math.abs(f.wrist - start.wrist) > 0.2)).toBe(true)
        expect(samples.some((f) => f.state === 'Closing' && f.gap > 0.074 && f.gap < 0.14)).toBe(true)
        expect(samples.some((f) => f.state === 'Grasped' && f.attached)).toBe(true)
        const carried = samples.filter((f) => f.phase === 'Carry')
        expect(carried.length).toBeGreaterThan(3)
        expect(carried.some((f) => f.x < 0)).toBe(true)
        expect(carried.some((f) => f.x > 0)).toBe(true)
        for (const f of samples) {
          expect(f.clearance).toBeGreaterThan(0)
          expect(f.base).toEqual(start.base)
          if (f.phase === 'Approach' || f.state === 'Closing')
            expect([f.x, f.y]).toEqual([start.x, start.y])
          if (f.phase === 'Carry' || f.phase === 'Return') {
            expect(f.attached).toBe(true)
            expect(f.offsetError).toBeLessThan(0.00001)
            expect(f.gap).toBeCloseTo(0.0732, 8)
          }
        }
        expect(samples.some((f) => f.state === 'Releasing' && !f.attached)).toBe(true)
        expect(end.q).toEqual(start.q)
        const rad = Math.PI / 180
        expect(end.x).toBeCloseTo(
          n === 3 ? 1.604775865 : 1.21 * Math.cos(69 * rad) + 1.13 * Math.cos(-17 * rad),
          7,
        )
        expect(end.y).toBeCloseTo(
          n === 3 ? 0.1483 : 1.21 * Math.sin(69 * rad) + 1.13 * Math.sin(-17 * rad),
          3,
        )
        expect(end.sourceOffsetError).toBeLessThan(1e-8)
        expect(end.offsetError).toBeLessThan(0.00001)
        expect(
          samples.filter((f) => f.state === 'Releasing').every((f) => f.x === end.x && f.y === end.y),
        ).toBe(true)
        expect(end.gap).toBeCloseTo(0.14, 8)
        expect(end.attached).toBe(false)
        await page.waitForTimeout(150)
        expect(await readFrame(page)).toEqual(end)
        await page.getByLabel('Play', { exact: true }).click()
        await expect(page.getByTestId('phase')).toHaveText('Approach')
        const second = await readFrame(page)
        expect([second.x, second.y]).toEqual([end.x, end.y])
        await page.getByLabel('Reset scenario').click()
        expect((await readFrame(page)).x).toBe(0.65)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        expect(errors).toEqual([])
      },
    )
}
test('automatic replanning cancels obsolete work and rejects unsafe inputs', async ({ page }) => {
  await page.goto('./')
  const x = page.getByLabel('Target X')
  await x.fill('9')
  await x.press('Enter')
  await expect(page.getByLabel('Play', { exact: true })).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('No grasp pose')
  await x.fill('-1')
  await x.press('Enter')
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.getByLabel('Target orientation').click()
  await expect(page.getByLabel('Target heading')).toBeVisible()
  await page.getByLabel('Reset scenario').click()
  await page.waitForTimeout(500)
  expect((await readFrame(page)).x).toBe(0.65)
  await page.getByRole('button', { name: 'Grasp', exact: true }).click()
  await expect(page.getByTestId('phase')).toHaveText('Grasp')
  await page.getByRole('button', { name: 'Carry', exact: true }).click()
  await expect(page.getByTestId('attachment')).toHaveText('Attached')
  await page.getByLabel('Rewind').click()
  await expect(page.getByTestId('attachment')).toHaveText('Detached')
})
test('JSON persists release and CSV preserves both legs of the recorded task', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.canvas-status')).toHaveText('Path validated')
  await page.getByLabel('Simulation time').press('End')
  const end = await readFrame(page)
  await page.getByLabel('Export', { exact: true }).click()
  async function download(name: string) {
    const file = page.waitForEvent('download')
    await page.getByText(name, { exact: true }).click()
    return readFile(await (await file).path(), 'utf8')
  }
  const data = JSON.parse(await download('Scenario JSON'))
  expect(data.version).toBe(2)
  expect(data.target).toEqual({ x: end.x, y: end.y })
  expect(data.manipulation.closedGap).toBe(0.0732)
  const rows = (await download('Trajectory CSV')).split('\n')
  expect(rows[0]).toContain('object_x_m,object_y_m,jaw_gap_m,holding,gripper_state,phase')
  expect(rows[201]).toContain('1,Carrying,Carry')
  const history = JSON.parse(await download('Trajectory JSON'))
  expect(history.scenario.target.x).toBe(0.65)
  expect(history.frames.at(-1).handling.ball).toEqual(data.target)
})

import { it, expect, describe } from 'vitest'
import { collision, edgeFree, segmentDistance, pointSegment } from '../src/engine/geometry'
import { type World, type Point, rad, valid, mix } from '../src/engine/types'
import { rrtConnect } from '../src/engine/planner'
import { trajectory, evaluate } from '../src/engine/trajectory'
const robot = [1, 1].map((length) => ({ length, min: -Math.PI, max: Math.PI }))
const empty: World = { robot, thickness: 0.1, obstacles: [] }
const p = (x: number, y: number): Point => ({ x, y })
const circle = (x: number, y: number, radius = 0.2): World => ({
  ...empty,
  obstacles: [{ shape: 'circle', x, y, radius }],
})
const box = (x: number, y: number): World => ({
  ...empty,
  obstacles: [{ shape: 'box', x, y, width: 0.4, height: 0.4 }],
})
const options = { iterations: 1000, seed: 47, smoothing: 120, step: rad(12), resolution: rad(3) }
const start = [-0.65, 0],
  goal = [0.65, 0]
const scene = circle(1.6, 0)
describe('capsule clearance', () => {
  it.each([
    ['through', 0, true],
    ['tangent', 0.25, true],
    ['just clear', 0.250001, false],
  ] as const)('circle %s', (_, y, hit) => {
    expect(collision(circle(0.5, y), [0, 0]).hits.length > 0).toBe(hit)
  })
  it.each([
    ['through', 0, true],
    ['touch', 0.25, true],
    ['miss', 0.251, false],
  ] as const)('box %s', (_, y, hit) => {
    expect(collision(box(1.4, y), [0, 0]).hits.length > 0).toBe(hit)
  })
  it('handles corners, degenerate points, containment, collinear and crossed segments', () => {
    expect(collision(box(2.24, 0.24), [0, 0]).hits).toHaveLength(0)
    expect(collision(box(2.23, 0.23), [0, 0]).hits[0].link).toBe(1)
    expect(collision(box(0.01, 0), [0, 0]).hits[0].link).toBe(0)
    expect(pointSegment(p(1, 0), p(0, 0), p(0, 0))).toBe(1)
    expect(segmentDistance(p(0, 0), p(2, 0), p(1, 0), p(3, 0))).toBe(0)
    expect(segmentDistance(p(0, 0), p(2, 2), p(2, 0), p(0, 2))).toBe(0)
  })
  it('checks thickness and non-adjacent self-intersection', () => {
    expect(collision({ ...circle(0.4, 0.24), thickness: 0.02 }, [0, 0]).hits).toHaveLength(0)
    expect(collision({ ...empty, robot: [...robot, robot[0]] }, [0, rad(120), rad(120)]).hits).toEqual([
      { link: 0, other: 2 },
    ])
  })
  it('rejects sub-resolution crossings', () => {
    expect(edgeFree({ ...circle(1.5, 0.032, 0.001), thickness: 0.002 }, start, goal, 2)).toBe(false)
  })
})
describe('RRT-Connect', () => {
  it('takes a clear edge directly', () =>
    expect(rrtConnect(empty, start, goal, options).path).toEqual([start, goal]))
  it('solves a blocked motion reproducibly, including after shortcutting', () => {
    expect(edgeFree(scene, start, goal, 0.05)).toBe(false)
    const plan = rrtConnect(scene, start, goal, options)
    expect(plan.status).toBe('success')
    expect(plan.validated).toBe(true)
    expect(plan.path[0]).toEqual(start)
    expect(plan.path.at(-1)).toEqual(goal)
    expect(plan.shortened).toBe(true)
    expect(plan).toEqual(rrtConnect(scene, start, goal, options))
    for (let i = 1; i < plan.path.length; i++)
      for (let k = 0; k <= 500; k++) {
        const q = mix(plan.path[i - 1], plan.path[i], k / 500)
        expect(valid(robot, q)).toBe(true)
        expect(collision(scene, q).hits).toHaveLength(0)
      }
  })
  it('rejects invalid starts and goals', () => {
    expect(rrtConnect(scene, [0, 0], goal, options).status).toBe('invalid-start')
    expect(rrtConnect(scene, start, [0, 0], options).status).toBe('invalid-goal')
    expect(rrtConnect(scene, start, [4, 0], options).status).toBe('invalid-goal')
  })
  it('reports budget exhaustion with a separating obstacle on link 1', () => {
    const plan = rrtConnect(circle(0.5, 0), start, goal, { ...options, iterations: 120 })
    expect(plan.status).toBe('budget')
    expect(plan.iterations).toBe(120)
  })
})
describe('quintic motion', () => {
  const path = [start, [0.15, 1.2], goal]
  const m = trajectory(empty, path, 4.25, 30, 0.08)
  it('has exact duration and rests at every knot', () => {
    expect(m.frames.at(-1)?.t).toBe(4.25)
    m.knots.forEach((t, i) => {
      const f = evaluate(empty, m, t)
      expect(f.q).toEqual(path[i])
      expect([...f.v, ...f.a].every((z) => z === 0)).toBe(true)
      for (const offset of [-1e-7, 1e-7]) {
        const g = evaluate(empty, m, t + offset)
        expect(Math.hypot(...g.a, ...g.v)).toBeLessThan(1e-5)
      }
    })
  })
  it('matches central differences and respects joint bounds', () => {
    const h = 1e-5
    for (const t of [0.5, 1.2, 2.9, 3.4]) {
      const x = evaluate(empty, m, t - h),
        y = evaluate(empty, m, t + h),
        z = evaluate(empty, m, t)
      z.q.forEach((_, i) => {
        expect((y.q[i] - x.q[i]) / (2 * h)).toBeCloseTo(z.v[i], 7)
        expect((y.v[i] - x.v[i]) / (2 * h)).toBeCloseTo(z.a[i], 7)
      })
    }
    expect(m.frames.every((f) => valid(robot, f.q))).toBe(true)
  })
  it('rejects unsafe edges, waypoints and timing', () => {
    expect(() => trajectory(scene, [start, goal], 3, 20, 0.02)).toThrow()
    expect(() => trajectory(empty, [start, [4, 0]], 3, 20, 0.02)).toThrow()
    expect(() => trajectory(empty, [start, goal], 0, 20, 0.02)).toThrow()
  })
  it('checks the full RRT execution and handles stationary poses', () => {
    const plan = rrtConnect(scene, start, goal, options)
    const sample = trajectory(scene, plan.path, 5, 80, 0.05)
    expect(sample.frames.every((f) => !collision(scene, f.q).hits.length)).toBe(true)
    expect(trajectory(empty, [start, start], 2, 10, 0.1).frames.at(-1)?.q).toEqual(start)
  })
})

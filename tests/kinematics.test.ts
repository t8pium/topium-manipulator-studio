import { describe, it, expect } from 'vitest'
import { analytical, numerical } from '../src/engine/inverse'
import { forward, workspace, jacobian, nearSingular } from '../src/engine/kinematics'
import { rad, valid, wrap, distance } from '../src/engine/types'
const pi = Math.PI
const joints = (...lengths: number[]) => lengths.map((length) => ({ length, min: -pi, max: pi }))
const r = joints(1, 1),
  arm = joints(1, 0.8, 0.6)
const settings = { iterations: 250, tolerance: 1e-6, step: 0.25, damping: 0.01 }
describe('direct and inverse kinematics', () => {
  it.each([
    [[1, 1], [0, 0], 2, 0],
    [[1, 1], [90, 0], 0, 2],
    [[0.5, 2], [-90, 90], 2, -0.5],
    [[0.5, 1, 2], [90, -90, -90], 1, -1.5],
  ] as [number[], number[], number, number][])('evaluates %j at %j', (l, q, x, y) => {
    const p = forward(joints(...l), q.map(rad))
    expect(p.points).toHaveLength(l.length + 1)
    expect(p.x).toBeCloseTo(x, 12)
    expect(p.y).toBeCloseTo(y, 12)
    expect(p.phi).toBeCloseTo(rad(q.reduce((a, b) => a + b)), 12)
  })
  it('recovers both branches and verifies FK', () => {
    const t = { x: 1, y: 1 },
      sol = analytical(r, t)
    expect(sol.solutions.map((s) => s.branch)).toEqual(['up', 'down'])
    expect(sol.solutions[0].q[1]).toBeCloseTo(-pi / 2)
    for (const { q } of sol.solutions) expect(distance(forward(r, q), t)).toBeLessThan(1e-12)
  })
  it('rejects targets beyond outer and inside inner reach', () => {
    expect(analytical(r, { x: 2.0001, y: 0 }).ok).toBe(false)
    expect(analytical(joints(0.5, 1), { x: 0.4, y: 0 }).ok).toBe(false)
  })
  it('treats stretched and folded singularities as one physical branch', () => {
    for (const x of [0, 2, 2 + 1e-13]) {
      const a = analytical(r, { x, y: 0 })
      expect(a.solutions).toHaveLength(1)
      expect(a.best?.singular).toBe(true)
    }
  })
  it('filters by joint bounds', () => {
    const limited = [r[0], { ...r[1], min: 0 }]
    expect(analytical(limited, { x: 1, y: 1 }).solutions).toHaveLength(1)
    expect(analytical([{ ...r[0], max: -0.1 }, limited[1]], { x: 1, y: 1 }).ok).toBe(false)
  })
  it('round trips unequal links in all quadrants', () => {
    const pair = joints(0.93, 0.42)
    for (let i = 0; i < 100; i++) {
      const p = forward(pair, [i * 0.3, i * 0.5 + 0.03])
      const sol = analytical(pair, { x: p.x, y: p.y })
      expect(sol.solutions).toHaveLength(2)
      expect(sol.best!.error).toBeLessThan(1e-10)
    }
  })
  it.each([false, true])('converges with heading %s', (orientation) => {
    const { x, y, phi } = forward(arm, [0.4, -1.6, 0.7])
    const target = { x, y, phi: orientation ? phi + 2 * pi : undefined }
    const result = numerical(arm, target, [0.1, -0.3, 0.7], settings)
    expect(result.ok).toBe(true)
    const p = forward(arm, result.best!.q)
    expect(distance(p, target)).toBeLessThan(1e-6)
    if (orientation) expect(Math.abs(wrap(p.phi - target.phi!))).toBeLessThan(1e-6)
  })
  it('escapes a straight initial posture and respects bounds', () => {
    const sol = numerical(arm, { x: 1.2, y: 0 }, [0, 0, 0], settings)
    expect(sol.ok).toBe(true)
    expect(valid(arm, sol.best!.q)).toBe(true)
  })
  it('never accepts failed iterations, impossible wrist or impossible limits', () => {
    const t = { x: 1, y: 1 }
    expect(numerical(arm, t, [0, 0, 0], { ...settings, iterations: 1 }).ok).toBe(false)
    expect(numerical(arm, { x: 2.3, y: 0, phi: pi }, [0, 0, 0], settings).ok).toBe(false)
    const fail = numerical(
      arm.map((j) => ({ ...j, min: -0.02, max: 0.02 })),
      t,
      [0, 0, 0],
      settings,
    )
    expect(fail.ok).toBe(false)
    expect(fail.iterations).toBe(250)
  })
  it.each([
    [0, 0, 0],
    [1, 1e-8, -1e-9],
    [-0.5, 0.1, 1.6],
  ])('matches a central difference Jacobian at %s %s %s', (...q) => {
    const J = jacobian(arm, q, true),
      h = 1e-6
    q.forEach((_, i) => {
      const calc = (k: number) =>
        forward(
          arm,
          q.map((v, j) => v + (i === j ? k : 0)),
        )
      const a = calc(h),
        b = calc(-h)
      for (const [row, key] of (['x', 'y', 'phi'] as const).entries())
        expect(Math.abs((a[key] - b[key]) / (2 * h) - J[row][i])).toBeLessThan(1e-8)
    })
  })
  it('samples only the limited joint domain and flags loss of rank', () => {
    expect(nearSingular(arm, [0.6, 0, 0])).toBe(true)
    const samples = workspace(
      r.map((j) => ({ ...j, min: 0, max: 0.1 })),
      1000,
      0,
    )
    expect(samples).toHaveLength(1000)
    expect(samples.every((p) => p.y >= 0 && p.x > 1.95)).toBe(true)
  })
})

import { it, expect } from 'vitest'
import { examples, parseScenario, solve, solver, planner } from '../src/engine/scenarios'
import { forward } from '../src/engine/kinematics'
import { numerical } from '../src/engine/inverse'
import { rrtConnect } from '../src/engine/planner'
import { collision, edgeFree } from '../src/engine/geometry'
import { rad, wrap, valid, distance, mix } from '../src/engine/types'
import { evaluate, trajectory } from '../src/engine/trajectory'

it('round trips 60 asymmetric three-axis poses with optional wrapped heading', () => {
  const { robot } = examples[0]
  for (let i = 0; i < 60; i++) {
    const q = [Math.cos(i * 1.7) * 1.4, i % 2 ? -0.8 : -1.5, Math.sin(i * 0.7) * 1.5]
    const p = forward(robot, q)
    const start = q.map((a, j) => a + 0.15 * Math.cos(2 * i + j))
    const goal = { x: p.x, y: p.y, phi: i % 3 ? wrap(p.phi) : undefined }
    const sol = numerical(robot, goal, start, solver)
    expect(sol.ok).toBe(true)
    const r = forward(robot, sol.best!.q)
    expect(distance(r, p)).toBeLessThanOrEqual(solver.tolerance)
    expect(valid(robot, sol.best!.q)).toBe(true)
    if (goal.phi !== undefined)
      expect(Math.abs(wrap(r.phi - p.phi))).toBeLessThanOrEqual(solver.tolerance)
  }
})
it('keeps a small step budget effective beyond 80 updates', () => {
  const { robot, start, target } = examples[0]
  expect(numerical(robot, target, start, { ...solver, iterations: 1000, step: rad(0.1) }).ok).toBe(true)
})
it('fails safely on unsupported numeric settings', () => {
  const s = examples[0]
  expect(numerical(s.robot, s.target, s.start, { ...solver, damping: NaN }).ok).toBe(false)
  expect(() => rrtConnect(s, s.start, s.start, { ...planner, step: 0 })).toThrow()
  expect(() => parseScenario(JSON.stringify(s).replace('"hz":60', '"hz":1e999'))).toThrow()
})
it('rejects a self-contact inside a move even when both ends are valid', () => {
  const s = examples[0],
    a = [0, rad(152), 0],
    b = [0, rad(152), rad(165)]
  expect(collision(s, a).hits).toHaveLength(0)
  expect(collision(s, b).hits).toHaveLength(0)
  expect(edgeFree(s, a, b, 1)).toBe(false)
})
it('replays the four-knot obstacle example and checks 3003 intermediate poses', () => {
  const s = examples[8],
    goal = solve(s).chosen.q
  const p = rrtConnect(s, s.start, goal, s.planner)
  expect(p.iterations).toBe(105)
  expect(p.path.length).toBe(4)
  expect(p.length).toBeCloseTo(4.516, 4)
  expect(edgeFree(s, s.start, goal, s.planner.resolution)).toBe(false)
  for (let i = 1; i < p.path.length; i++)
    for (let j = 0; j <= 1000; j++) {
      const q = mix(p.path[i - 1], p.path[i], j / 1000)
      expect(collision(s, q).hits).toHaveLength(0)
    }
})
it('plays and validates all segments even at one sample per second', () => {
  const s = examples[8],
    g = solve(s).chosen.q
  const m = trajectory(s, rrtConnect(s, s.start, g, s.planner).path, 0.25, 1, s.planner.resolution)
  expect(m.frames.length).toBe(2)
  expect(evaluate(s, m, 0.125).q).not.toEqual(g)
  expect(m.knots.length).toBe(4)
})

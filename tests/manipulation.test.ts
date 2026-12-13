import { describe, expect, it } from 'vitest'
import { examples, csv, solve, parseScenario, changeModel } from '../src/engine/scenarios'
import { run } from '../src/engine/run'
import {
  type Obstacle,
  type Scenario,
  type Point,
  distance,
  valid,
  wrap,
  rad,
  mix,
} from '../src/engine/types'
import { baseball, centre, fingerRadius, jaws, payload, placed, wristGoal } from '../src/engine/gripper'
import { forward } from '../src/engine/kinematics'
import { actuationFree, collision, edgeFree, pointSegment } from '../src/engine/geometry'
import { evaluate, phases, retime, timing } from '../src/engine/trajectory'
import { manipulationPlan } from '../src/engine/manipulation'

const s = examples[0]
const { openGap, closedGap, radius, offset } = baseball
const behind = { ...s, target: { x: -1.4, y: 1.3 } }
const scene = (target: Point) => ({ ...s, target })
const target = solve(s).chosen.q
const result = run(s, target)
const m = result.motion!
const at = (fraction: number) => evaluate(s, m, s.duration * fraction)
const circle = (p: Point, r = 0.01): Obstacle => ({ shape: 'circle', x: p.x, y: p.y, radius: r })
const box = (p: Point): Obstacle => ({ shape: 'box', x: p.x, y: p.y, width: 0.02, height: 0.02 })
const grasp = { ...s, payload: payload(s) }
const carrying = { ...s, payload: payload(s, true) }
describe('distal wrist and independent parallel gripper', () => {
  it.each([s, behind, scene({ x: 0, y: 1 }), scene({ x: -0.3, y: 1 }), scene({ x: 0.5, y: 0.2 })])(
    'solves a full 3R pose for $target',
    (input) => {
      const ik = solve(input)
      expect(ik.ok).toBe(true)
      const q = ik.chosen.q
      expect(valid(input.robot, q)).toBe(true)
      const p = forward(input.robot, q)
      expect(distance(centre(p, baseball), input.target)).toBeLessThan(1e-9)
      expect(distance(input.target, p)).toBeCloseTo(offset, 9)
      expect(ik.chosen.angleError).toBeLessThan(1e-9)
      expect(manipulationPlan(input, q).plan.validated).toBe(true)
    },
  )
  it('respects a specified heading and the offset in an independently known pose', () => {
    const input = { ...s, target: { x: 1.5, y: 1.5, phi: Math.PI / 2 } }
    const q = solve(input).chosen.q
    const p = forward(s.robot, q)
    expect(wristGoal(input.target, Math.PI / 2, baseball)).toMatchObject({ x: 1.5 })
    expect(p.x).toBeCloseTo(1.5, 9)
    expect(p.y).toBeCloseTo(1.36, 9)
    expect(wrap(p.phi - Math.PI / 2)).toBeCloseTo(0, 9)
    expect(run(input, q).plan.validated).toBe(true)
  })
  it('rejects unreachable headings and narrow joint limits', () => {
    expect(solve({ ...s, target: { x: 2.6, y: 0, phi: Math.PI } }).ok).toBe(false)
    expect(
      solve({
        ...s,
        robot: s.robot.map((j, i) => ({ ...j, min: s.start[i] - 0.02, max: s.start[i] + 0.02 })),
      }).ok,
    ).toBe(false)
  })
  it('actuates symmetrically through the full aperture, ending tangent to the ball', () => {
    const origin = { x: 0, y: 0, phi: 0 }
    for (const gap of [openGap, (openGap + closedGap) / 2, closedGap]) {
      const fingers = jaws(origin, baseball, gap).filter((f) => f.finger)
      expect(fingers).toHaveLength(2)
      expect(fingers[0].a.y).toBe(-fingers[1].a.y)
      expect(fingers[1].b.y - fingers[0].b.y - 2 * fingerRadius).toBeCloseTo(gap, 12)
      for (const f of fingers)
        expect(pointSegment({ x: offset, y: 0 }, f.a, f.b) - f.radius).toBeCloseTo(gap / 2, 12)
    }
    expect(closedGap).toBe(2 * radius)
    expect(openGap).toBeGreaterThan(2 * radius)
  })
  it('joint 3 physically turns the tool about the fixed third pivot', () => {
    const a = forward(s.robot, s.start),
      b = forward(s.robot, [...s.start.slice(0, 2), 0])
    expect(a.points.slice(0, 3)).toEqual(b.points.slice(0, 3))
    expect(distance(a, b)).toBeGreaterThan(0.25)
    expect(distance(centre(a, baseball), centre(b, baseball))).toBeGreaterThan(distance(a, b))
  })
})
describe('closed-set contact and swept payload safety', () => {
  it('forbids a parked ball on any of the three links', () => {
    const p = forward(s.robot, s.start).points
    for (let i = 0; i < 3; i++) {
      const ball = { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 }
      expect(
        collision({ ...s, payload: payload(s, false, openGap, ball) }, s.start).hits,
      ).toContainEqual({ link: i, body: 'Baseball' })
    }
  })
  it('allows only intentional centred contact and rejects incidental finger contact', () => {
    expect(
      collision({ ...s, payload: payload(s, false, closedGap) }, target).hits.some(
        (h) => h.body === 'Gripper',
      ),
    ).toBe(true)
    expect(actuationFree(grasp, target)).toBe(true)
    expect(actuationFree(grasp, s.start)).toBe(false)
    expect(collision(carrying, target).hits).toEqual([])
    expect(
      collision({ ...s, payload: payload(s, true, closedGap - 0.001) }, target).hits.length,
    ).toBeGreaterThan(0)
  })
  it('rejects a finger sweep blocked strictly between the open and closed positions', () => {
    const p = forward(s.robot, target)
    const f = jaws(p, baseball, (openGap + closedGap) / 2).at(-1)!
    const o = circle({ x: f.a.x * 0.58 + f.b.x * 0.42, y: f.a.y * 0.58 + f.b.y * 0.42 }, 0.002)
    const blocked = { ...grasp, obstacles: [o] }
    expect(collision(blocked, target).hits).toHaveLength(0)
    expect(collision({ ...carrying, obstacles: [o] }, target).hits).toHaveLength(0)
    expect(actuationFree(blocked, target)).toBe(false)
  })
  it('detects payload against an earlier link even when the bare arm is clear', () => {
    const q = [0, rad(140), rad(130)]
    const folded = { ...s, thickness: 0.02 }
    expect(collision(folded, q).hits).toEqual([])
    expect(collision({ ...folded, payload: payload(s, true) }, q).hits).toContainEqual({
      link: 0,
      body: 'Baseball',
    })
  })
  for (const shape of [circle, box]) {
    it('checks carried ball against a ' + shape.name + ' beyond the last link', () => {
      const obstacles = [shape(placed(s, s.start))]
      expect(collision({ ...s, obstacles }, s.start).hits).toHaveLength(0)
      expect(collision({ ...carrying, obstacles }, s.start).hits).toContainEqual({
        link: -1,
        body: 'Baseball',
        obstacle: 0,
      })
      expect(run({ ...s, obstacles }, target)).toMatchObject({ stage: 'Release', motion: undefined })
    })
    it('cannot tunnel with clear endpoints and a coarse edge check through a ' + shape.name, () => {
      const a = [-0.41, 0, 0],
        b = [0.43, 0, 0],
        point = placed(s, mix(a, b, 0.309))
      const obstacles = [shape(point)]
      const world = { ...carrying, obstacles }
      for (const q of [a, b]) expect(collision(world, q).hits).toEqual([])
      expect(edgeFree({ ...s, obstacles }, a, b, 2)).toBe(true)
      expect(edgeFree(world, a, b, 2)).toBe(false)
    })
  }
  it('fails safely for a blocked pickup, a false grasp and an unreachable ball', () => {
    const blocked = { ...s, obstacles: [circle(s.target, 0.1)] }
    expect(run(blocked, target)).toMatchObject({ stage: 'Grasp', motion: undefined })
    expect(run(s, s.start).motion).toBeUndefined()
    expect(solve(scene({ x: 7, y: 1 })).ok).toBe(false)
  })
})
describe('task, timing and interchange', () => {
  it('plans two deterministic paths and commands all three joints', () => {
    expect(manipulationPlan(s, target).motion).toEqual(m)
    expect(result.plan.validated).toBe(true)
    expect(result.plan.path[0]).toEqual(s.start)
    expect(result.plan.path.at(-1)).toEqual(s.start)
    expect(result.plan.path).toContainEqual(target)
    for (let i = 0; i < 3; i++) expect(Math.abs(target[i] - s.start[i])).toBeGreaterThan(rad(10))
    expect([...new Set(m.frames.map((f) => f.handling!.phase))]).toEqual([...phases, 'Complete'])
  })
  it('holds still during closing, contact, release and all path knots', () => {
    for (const time of m.knots) {
      const f = evaluate(s, m, time)
      expect([...f.v, ...f.a].every((z) => z === 0)).toBe(true)
    }
    expect(at(0.45).handling).toMatchObject({ state: 'Closing', attached: false })
    expect(at(0.45).handling?.gap).toBeCloseTo((openGap + closedGap) / 2, 10)
    expect(at(0.52).handling).toMatchObject({ state: 'Grasped', attached: true, gap: closedGap })
    expect(at(0.9).q).toEqual(s.start)
    expect(at(0.9).handling?.attached).toBe(true)
    expect(at(0.96).handling).toMatchObject({ state: 'Releasing', attached: false })
    expect(at(1).handling).toMatchObject({
      state: 'Open',
      gap: openGap,
      attached: false,
      phase: 'Complete',
    })
  })
  it.each([s, behind])(
    'verifies 1001 intermediate poses, local attachment and no teleport for $target',
    (input) => {
      const task = run(input, solve(input).chosen.q).motion!
      const end = placed(input, input.start)
      let prev = input.target
      for (let i = 0; i <= 1000; i++) {
        const u = i / 1000,
          f = evaluate(input, task, u * input.duration),
          h = f.handling!
        const expected =
          u < timing.closed
            ? input.target
            : u >= timing.release
              ? end
              : { x: f.x + offset * Math.cos(f.phi), y: f.y + offset * Math.sin(f.phi) }
        expect(distance(h.ball, expected)).toBeLessThan(1e-9)
        expect(distance(h.ball, prev)).toBeLessThan(0.1)
        prev = h.ball
        const p = forward(input.robot, f.q).points
        for (let j = 0; j < 3; j++)
          expect(pointSegment(h.ball, p[j], p[j + 1])).toBeGreaterThan(radius + input.thickness / 2)
        expect(valid(input.robot, f.q)).toBe(true)
        const world = {
          ...input,
          payload: payload(
            input,
            h.attached,
            h.gap,
            h.ball,
            h.state === 'Closing' || h.state === 'Releasing',
          ),
        }
        expect(collision(world, f.q).hits).toEqual([])
      }
      expect(task.frames.at(-1)?.q).toEqual(input.start)
      expect(task.frames.at(-1)?.handling?.ball).toEqual(end)
    },
  )
  it('starts the next task at the released position without an artificial excursion', () => {
    const next = scene(at(1).handling!.ball)
    const motion = run(next, solve(next).chosen.q).motion!
    expect(motion.frames.every((f) => distance(f.handling!.ball, next.target) < 1e-10)).toBe(true)
    expect(motion.frames.every((f) => f.q.every((v, i) => v === s.start[i]))).toBe(true)
  })
  it('preserves task events during scrubbing and retiming independently of sample rate', () => {
    const r = retime(s, m, 2.5, 1)
    expect(r.frames.at(-1)?.t).toBe(2.5)
    for (const u of [0.98, 0.1, 0.45, 0.7, 0.48, 0.99]) {
      const f = evaluate(s, r, u * r.duration)
      expect(f.handling?.state).toBe(at(u).handling!.state)
      expect(distance(f.handling!.ball, at(u).handling!.ball)).toBeLessThan(1e-9)
    }
  })
  it('round-trips baseball inputs and enforces tool geometry and version boundaries', () => {
    const custom: Scenario = {
      ...s,
      manipulation: { ...baseball, openGap: 0.17, offset: 0.16 },
      target: { x: 1.55, y: 1, phi: 0.6 },
    }
    expect(parseScenario(JSON.stringify(custom))).toEqual(custom)
    for (const patch of [
      { version: 1 },
      { version: 3 },
      { manipulation: undefined },
      {
        robot: examples[1].robot,
        start: examples[1].start,
        alternate: undefined,
        target: { x: 1, y: 1, phi: 0 },
      },
      ...['radius', 'closedGap', 'offset', 'openGap'].map((k) => ({
        manipulation: { ...baseball, [k]: 0.003 },
      })),
    ]) {
      expect(() => parseScenario(JSON.stringify({ ...custom, ...patch }))).toThrow()
    }
    const two = changeModel(custom, 2)
    expect(two.manipulation).toEqual(custom.manipulation)
    expect(parseScenario(JSON.stringify(two))).toEqual(two)
    expect(changeModel(two, 3)).toEqual(custom)
  })
  it('adds six payload columns to every manipulation CSV', () => {
    const rows = csv(m.frames)
      .split('\n')
      .map((line) => line.split(','))
    expect(rows.length).toBe(362)
    expect(rows[0].slice(-6)).toEqual([
      'object_x_m',
      'object_y_m',
      'jaw_gap_m',
      'holding',
      'gripper_state',
      'phase',
    ])
    expect(rows.every((row) => row.length === 19)).toBe(true)
    expect(rows[201].slice(-3)).toEqual(['1', 'Carrying', 'Carry'])
    expect(rows.at(-1)?.slice(-3)).toEqual(['0', 'Open', 'Complete'])
    expect(Number(rows.at(-1)?.[13])).toBe(placed(s, s.start).x)
  })
})

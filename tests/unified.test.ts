import { describe, it, expect } from 'vitest'
import {
  changeModel,
  parseScenario,
  importScenario,
  solve,
  csv,
  examples,
} from '../src/engine/scenarios'
import {
  type Scenario,
  type Point,
  type Obstacle,
  distance,
  valid,
  rad,
  mix,
  wrap,
  randomSource,
} from '../src/engine/types'
import { forward, workspace, nearSingular, toolChain } from '../src/engine/kinematics'
import { compute, run, afterRelease } from '../src/engine/run'
import { evaluate, phases, timing } from '../src/engine/trajectory'
import { baseball, jaws, payload, placed } from '../src/engine/gripper'
import { actuationFree, collision, edgeFree, pointSegment } from '../src/engine/geometry'
import { hitLabel } from '../src/components/Inspector'

// Independent vector sum. The physical lengths never change with jaw position.
function endpoint(s: Scenario, q: number[]) {
  let x = 0,
    y = 0,
    theta = 0
  for (let i = 0; i < q.length; i++) {
    theta += q[i]
    const length = s.robot[i].length + (i === q.length - 1 ? s.manipulation.offset : 0)
    x += length * Math.cos(theta)
    y += length * Math.sin(theta)
  }
  return { x, y }
}
const two = examples[1]
describe('2R centre and elbow branches', () => {
  it.each([0.11, 0.14, 0.3])('solves a known right angle with offset %s on both branches', (offset) => {
    const s = { ...two, manipulation: { ...baseball, offset }, target: { x: 1, y: 1 + offset } }
    const ik = solve(s)
    expect(ik.solutions.map((sol) => sol.branch)).toEqual(['up', 'down'])
    for (const sol of ik.solutions) {
      const q = sol.q
      expect(distance(endpoint(s, q), s.target)).toBeLessThan(1e-12)
      expect(distance(forward(s.robot, q), s.target)).toBeCloseTo(offset, 12)
      expect(sol.error).toBeLessThan(1e-12)
      expect(forward(s.robot, q).phi).toBe(q[0] + q[1])
    }
    const down = solve({ ...s, branch: 'down' }).chosen
    expect(down.q[0]).toBeCloseTo(0, 12)
    expect(down.q[1]).toBeCloseTo(Math.PI / 2, 12)
    expect(s.robot[1].length).toBe(1)
  })
  it('checks limits, inner and outer reach, extension singularity and unavailable headings', () => {
    const s = { ...two, target: { x: 2.14, y: 0 } }
    expect(solve(s).solutions).toHaveLength(1)
    expect(solve(s).chosen.singular).toBe(true)
    for (const x of [2.14001, 0.13999]) expect(solve({ ...s, target: { x, y: 0 } }).ok).toBe(false)
    const robot = two.robot.map((j, i) => (i === 1 ? { ...j, min: 0 } : j))
    expect(solve({ ...two, robot }).solutions.map((sol) => sol.branch)).toEqual(['down'])
    expect(solve({ ...two, robot: robot.map((j) => ({ ...j, min: 0, max: 0.05 })) }).ok).toBe(false)
    expect(() => parseScenario(JSON.stringify({ ...s, target: { ...s.target, phi: 0 } }))).toThrow(/3R/)
  })
  it.each(['up', 'down'] as const)(
    'validates a complete %s branch, including centred pre-insertion',
    (branch) => {
      const s = { ...examples[2], branch }
      const { ik, result } = compute(s)
      expect(ik.chosen.branch).toBe(branch)
      expect(result?.plan.validated).toBe(true)
      expect(result?.insertion).toBe(true)
      const m = result!.motion!
      const pre = m.path[m.knots.indexOf(s.duration * timing.grasp) - 1]
      const pos = endpoint(s, pre)
      expect(distance(s.target, pos)).toBeCloseTo(0.115, 10)
      expect(wrap(Math.atan2(s.target.y - pos.y, s.target.x - pos.x) - pre[0] - pre[1])).toBeCloseTo(
        0,
        10,
      )
      expect(edgeFree({ ...s, payload: payload(s) }, pre, ik.chosen.q, s.planner.resolution)).toBe(true)
      expect(m.frames.at(-1)!.q).toEqual(s.start)
    },
  )
  it('validates a direct approach when insertion is outside the joint limits', () => {
    const s = {
      ...two,
      start: [0.214, -0.4],
      target: { x: 2.14, y: 0 },
      robot: [two.robot[0], { ...two.robot[1], min: -0.41 }],
    }
    const goal = solve(s).chosen.q
    const result = run(s, goal)
    expect(result.insertion).toBe(false)
    expect(result.plan.validated).toBe(true)
    expect(edgeFree({ ...s, payload: payload(s) }, s.start, goal, s.planner.resolution)).toBe(true)
  })
})
describe('all preset and model pairs', () => {
  it('retains the educational fixtures', () => {
    expect(examples).toHaveLength(10)
    for (const n of [2, 3]) {
      const presets = examples.map((x) => changeModel(x, n))
      const s = presets[4]
      expect(nearSingular(toolChain(s.robot, s.manipulation.offset), s.start, n === 3)).toBe(true)
      expect(presets[6]).toMatchObject({ workspace: true, density: 24000 })
      expect(presets[9].duration).toBe(4)
      expect(presets[7].obstacles.map((o) => o.shape)).toEqual(['circle'])
      expect(presets[8].obstacles.map((o) => o.shape)).toEqual(['circle', 'box'])
      expect(presets[5].target.phi).toBe(n === 3 ? rad(90) : undefined)
    }
  })
  for (const n of [2, 3])
    for (const original of examples) {
      it(n + 'R · ' + original.name + ' · full task or explicit reach failure', () => {
        const s = changeModel(original, n)
        expect(s).toMatchObject({ version: 2, manipulation: baseball, name: original.name })
        expect(s.robot).toHaveLength(n)
        expect(changeModel(s, original.robot.length)).toEqual(original)
        expect(parseScenario(JSON.stringify(s))).toEqual(s)
        const { ik, result } = compute(s)
        if (s.name === 'Unreachable target') {
          expect(ik.ok).toBe(false)
          expect(ik.reason).toContain('Outside geometric reach')
          expect(result).toBeUndefined()
          return
        }
        const goal = ik.chosen.q
        expect(valid(s.robot, goal)).toBe(true)
        expect(distance(endpoint(s, goal), s.target)).toBeLessThan(1e-9)
        if (s.target.phi !== undefined)
          expect(Math.abs(wrap(goal.reduce((a, b) => a + b) - s.target.phi))).toBeLessThan(1e-9)
        expect(result?.plan.validated).toBe(true)
        const m = result!.motion!
        const home = endpoint(s, s.start)
        expect(m.frames[0].q).toEqual(s.start)
        expect(m.frames.at(-1)!.q).toEqual(s.start)
        expect(m.frames.at(-1)!.handling).toMatchObject({
          phase: 'Complete',
          state: 'Open',
          attached: false,
        })
        expect([...new Set(m.frames.map((f) => f.handling!.phase))]).toEqual([...phases, 'Complete'])
        expect(csv(m.frames).split('\n')[0].split(',')).toHaveLength(10 + 3 * n)
        if (s.obstacles.length) {
          expect(
            edgeFree({ ...s, payload: payload(s, true) }, goal, s.start, s.planner.resolution),
          ).toBe(false)
          expect(result!.plan.iterations).toBeGreaterThan(0)
          expect(run(s, goal).plan).toEqual(result!.plan)
        }
        let last = s.target
        for (let i = 0; i <= 1000; i++) {
          const u = i / 1000,
            f = evaluate(s, m, s.duration * u),
            h = f.handling!
          expect(valid(s.robot, f.q)).toBe(true)
          const expected = u < 0.5 ? s.target : u >= 0.92 ? home : endpoint(s, f.q)
          expect(distance(h.ball, expected)).toBeLessThan(1e-9)
          expect(distance(h.ball, last)).toBeLessThan(0.18)
          last = h.ball
          expect(h.attached).toBe(u >= 0.5 && u < 0.92)
          if (h.attached) expect(h.gap).toBeCloseTo(0.0732, 11)
          if (u >= 0.88) expect(f.q).toEqual(s.start)
          const w = {
            ...s,
            payload: payload(
              s,
              h.attached,
              h.gap,
              h.ball,
              h.state === 'Releasing' || h.state === 'Closing',
            ),
          }
          expect(collision(w, f.q).hits).toEqual([])
        }
        const next = afterRelease(s, last)
        const again = compute(next).result!.motion!
        expect(again.path.every((q) => q.every((v, i) => v === s.start[i]))).toBe(true)
        expect(again.frames.every((f) => distance(f.handling!.ball, home) < 1e-9)).toBe(true)
      })
    }
})
for (const s of [two, examples[0]])
  describe(s.robot.length + 'R safety and sampling', () => {
    const goal = solve(s).chosen.q
    const at = { ...s, payload: payload(s) }
    const carrying = { ...s, payload: payload(s, true) }
    const tool = s.manipulation
    const pose = forward(s.robot, goal)
    const circle = (p: Point, radius = 0.01): Obstacle => ({ shape: 'circle', x: p.x, y: p.y, radius })
    it('samples gripper centres under joint limits using independent FK', () => {
      const random = randomSource(209)
      const positions = workspace(s.robot, 500, tool.offset)
      for (const p of positions) {
        const q = s.robot.map((j) => j.min + (j.max - j.min) * random())
        expect(distance(p, endpoint(s, q))).toBeLessThan(1e-12)
      }
    })
    it('blocks a stationary baseball on each link and unintended finger contact', () => {
      for (let i = 0; i < s.robot.length; i++) {
        const a = pose.points[i],
          b = pose.points[i + 1]
        const ball = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        const hits = collision({ ...s, payload: payload(s, false, tool.openGap, ball) }, goal).hits
        expect(hits).toContainEqual({ link: i, body: 'Baseball' })
      }
      const closed = { ...s, payload: payload(s, false, tool.closedGap) }
      expect(collision(closed, goal).hits.map(hitLabel)).toContain('Gripper · Baseball')
      expect(actuationFree(at, goal)).toBe(true)
      expect(collision(carrying, goal).hits).toEqual([])
      const shifted = { ...s.target, x: s.target.x + 0.0001 }
      expect(actuationFree({ ...s, payload: payload(s, false, tool.openGap, shifted) }, goal)).toBe(
        false,
      )
    })
    it('rejects closing and opening sweeps blocked only at intermediate gaps', () => {
      for (const q of [goal, s.start]) {
        const ball = placed(s, q)
        const mid = jaws(forward(s.robot, q), tool, (tool.openGap + tool.closedGap) / 2)[3]
        const p = { x: 0.55 * mid.a.x + 0.45 * mid.b.x, y: 0.55 * mid.a.y + 0.45 * mid.b.y }
        const w = {
          ...s,
          obstacles: [circle(p, 0.002)],
          payload: payload(s, false, tool.openGap, ball),
        }
        for (const gap of [tool.openGap, tool.closedGap])
          expect(collision({ ...w, payload: payload(s, false, gap, ball, true) }, q).hits).toEqual([])
        expect(actuationFree(w, q)).toBe(false)
        expect(run({ ...s, obstacles: w.obstacles }, goal).motion).toBeUndefined()
      }
    })
    it('detects a folded payload against the proximal link', () => {
      const robot =
        s.robot.length === 2 ? [s.robot[0], { ...s.robot[1], length: 0.4, max: Math.PI }] : s.robot
      const q = robot.length === 2 ? [0, rad(178)] : [0, rad(140), rad(130)]
      const w = { ...carrying, robot, thickness: 0.02 }
      const p = forward(robot, q).points
      expect(pointSegment(placed(w, q), p[0], p[1])).toBeLessThan(tool.radius + 0.01)
      expect(collision(w, q).hits).toContainEqual({ link: 0, body: 'Baseball' })
    })
    for (const shape of ['circle', 'box'] as const)
      it(shape + ' blocks fingers, parked ball, payload and sub-resolution crossings', () => {
        const obstacle = (p: Point): Obstacle =>
          shape === 'circle' ? circle(p) : { ...p, shape, width: 0.02, height: 0.02 }
        const o = obstacle(jaws(pose, tool, tool.openGap)[2].b)
        expect(collision({ ...at, obstacles: [o] }, goal).hits.map(hitLabel)).toContain(
          'Gripper · Obstacle 1',
        )
        expect(
          collision({ ...at, obstacles: [obstacle(s.target)] }, s.start).hits.map(hitLabel),
        ).toContain('Baseball · Obstacle 1')
        const a = s.start.map((_, i) => (i ? 0 : -0.41)),
          b = s.start.map((_, i) => (i ? 0 : 0.43))
        const obstacles = [obstacle(endpoint(s, mix(a, b, 0.309)))]
        const w = { ...carrying, obstacles }
        expect(collision(w, mix(a, b, 0.309)).hits.map(hitLabel)).toContain('Baseball · Obstacle 1')
        for (const q of [a, b]) expect(collision(w, q).hits).toEqual([])
        expect(edgeFree({ ...s, obstacles }, a, b, 2)).toBe(true)
        expect(edgeFree(w, a, b, 2)).toBe(false)
        expect(run({ ...s, obstacles: [obstacle(placed(s, s.start))] }, goal)).toMatchObject({
          stage: 'Release',
          motion: undefined,
        })
      })
    it('preserves settings, validates alternate geometry, migrates v1 without changing centre', () => {
      const legacy = { ...s, version: 1, alternate: undefined, manipulation: undefined }
      const { scenario, migrated } = importScenario(JSON.stringify(legacy))
      expect(migrated).toBe(true)
      expect(scenario).toMatchObject({ target: s.target, version: 2, manipulation: baseball })
      const alternate = changeModel(scenario, 5 - s.robot.length)
      expect(alternate.target).toEqual(s.target)
      expect(changeModel(alternate, s.robot.length)).toEqual({
        ...scenario,
        alternate: { robot: alternate.robot, start: alternate.start },
      })
      expect(() =>
        parseScenario(JSON.stringify({ ...s, alternate: { ...s.alternate, start: [0] } })),
      ).toThrow()
      expect(() =>
        parseScenario(JSON.stringify({ ...s, alternate: { robot: s.robot, start: s.start } })),
      ).toThrow()
    })
  })
it('diagnoses each contact pair without assigning a ball to generic gripper hits', () => {
  expect(hitLabel({ body: 'Gripper', link: -1 })).toBe('Gripper')
  expect(hitLabel({ body: 'Gripper', link: 0 })).toBe('Gripper · Link 1')
  expect(hitLabel({ link: 0, other: 2 })).toBe('Link 1 · Link 3')
  expect(hitLabel({ link: 1, obstacle: 2 })).toBe('Link 2 · Obstacle 3')
})

it('seeks exactly to every timed event for nonintegral durations', () => {
  const s = examples[1]
  for (const duration of [0.1, 0.3, 1.7, 3.5, 5.1, 59.9]) {
    const m = compute({ ...s, duration }).result!.motion!
    for (const [u, phase] of [
      [timing.approach, 'Approach'],
      [timing.grasp, 'Grasp'],
      [timing.carry, 'Carry'],
      [timing.home, 'Return'],
      [timing.release, 'Release'],
    ] as const) {
      expect(evaluate(s, m, u * duration).handling?.phase).toBe(phase)
    }
  }
})

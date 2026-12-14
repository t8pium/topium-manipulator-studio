import {
  type ArmConfig,
  type Scenario,
  type Target,
  type World,
  type Obstacle,
  rad,
  valid,
  clamp,
} from './types'

import { baseball } from './gripper'
import { graspIK } from './manipulation'
import { type Frame } from './trajectory'
export const solver = { iterations: 240, damping: 0.018, tolerance: 0.0001, step: rad(14) }
export const planner = { iterations: 1800, step: rad(12), resolution: rad(3), seed: 47, smoothing: 120 }
function arm(angles: number[], lengths = angles.length === 3 ? [1.05, 0.95, 0.5] : [1, 1]): ArmConfig {
  return {
    robot: lengths.map((length, i) => ({ length, min: rad(i ? -165 : -180), max: rad(i ? 165 : 180) })),
    start: angles.map(rad),
  }
}
function example(
  name: string,
  model: ArmConfig,
  alternate: ArmConfig,
  target: Target,
  changes: Partial<Scenario> = {},
): Scenario {
  return {
    version: 2,
    name,
    ...model,
    alternate,
    target,
    manipulation: baseball,
    branch: 'up',
    obstacles: [],
    thickness: 0.09,
    solver,
    planner,
    duration: 6,
    hz: 60,
    density: 10000,
    workspace: false,
    ...changes,
  }
}
const home3 = arm([69, -86, -43])
const home2 = arm([60, -70])
export const examples = [
  example('Pick and place', home3, arm([69, -86], [1.21, 0.99]), { x: 0.65, y: 2.21 }),
  example('Two-link basics', arm([32, 45]), arm([85, -105, -34]), { x: 1.4, y: 0.65 }),
  example('Elbow up vs. down', arm([15, 25]), home3, { x: 1.1, y: 1.0 }),
  example('Unreachable target', home2, home3, { x: 2.8, y: 1.05 }),
  example('Near singularity', arm([19, 0.15]), arm([19, 0.15, -40]), { x: 1.1, y: 1.5 }),
  example('Orientation control', arm([60, -50, -60]), home2, { x: 1.5, y: 1.5, phi: rad(90) }),
  example(
    'Workspace analysis',
    arm([55, -41, -38]),
    home2,
    { x: -1.2, y: 1.4 },
    { workspace: true, density: 24000 },
  ),
  example(
    'Circular obstacle',
    arm([72, -95]),
    home3,
    { x: 0.9, y: 1.65 },
    {
      obstacles: [{ shape: 'circle', x: 1.47, y: 0.85, radius: 0.16 }],
    },
  ),
  example(
    'Obstacle avoidance',
    arm([-37, 0]),
    arm([-37, 0, 0]),
    {
      x: Math.cos(rad(37)) + 1.14 * Math.cos(rad(33)),
      y: Math.sin(rad(37)) + 1.14 * Math.sin(rad(33)),
    },
    {
      obstacles: [
        { shape: 'circle', x: 1.6, y: 0, radius: 0.2 },
        { shape: 'box', x: 0.36, y: 1.32, width: 0.56, height: 0.35 },
      ],
    },
  ),
  example('Joint trajectory', arm([85, -105, -34]), home2, { x: 0.35, y: 1.9 }, { duration: 4 }),
]
export function solve(s: Scenario) {
  const result = graspIK(s)
  return {
    ...result,
    chosen: result.solutions.find((sol) => sol.branch === s.branch) ?? result.solutions[0],
  }
}
export function changeModel(s: Scenario, n: number): Scenario {
  if (n === s.robot.length) return s
  if (n !== 2 && n !== 3) throw Error('Expected 2R or 3R')
  // Imported single-model files share their first two physical links when first adapted.
  const { robot, start, heading } = s.alternate ?? {
    robot: n === 2 ? s.robot.slice(0, 2) : [...s.robot, home3.robot[2]],
    start: n === 2 ? s.start.slice(0, 2) : [...s.start, 0],
  }
  const { x, y, phi } = s.target
  return {
    ...s,
    robot,
    start,
    target: heading === undefined ? { x, y } : { x, y, phi: heading },
    alternate: { robot: s.robot, start: s.start, ...(phi === undefined ? {} : { heading: phi }) },
  }
}
function object(x: unknown): Record<string, unknown> {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw Error('Expected an object')
  return x as Record<string, unknown>
}
function num(x: unknown, min: number, max: number, integer = false) {
  if (
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    x < min ||
    x > max ||
    (integer && !Number.isInteger(x))
  )
    throw Error('Invalid number or out-of-range setting')
  return x
}
function point(o: Record<string, unknown>) {
  return { x: num(o.x, -20, 20), y: num(o.y, -20, 20) }
}
function obstacle(o: Record<string, unknown>): Obstacle {
  const shape = o.shape
  if (shape === 'circle') return { ...point(o), shape, radius: num(o.radius, 0.01, 5) }
  if (shape === 'box')
    return { ...point(o), shape, width: num(o.width, 0.02, 10), height: num(o.height, 0.02, 10) }
  throw Error('Unknown obstacle')
}
function parseArm(s: Record<string, unknown>): ArmConfig {
  if (
    !Array.isArray(s.robot) ||
    ![2, 3].includes(s.robot.length) ||
    !Array.isArray(s.start) ||
    s.start.length !== s.robot.length
  )
    throw Error('Expected a 2R or 3R arm')
  const robot = s.robot.map((v) => {
    const j = object(v),
      min = num(j.min, -Math.PI, Math.PI),
      max = num(j.max, -Math.PI, Math.PI)
    if (max - min < rad(1) - 1e-12) throw Error('Joint range must be at least 1°')
    return { length: num(j.length, 0.1, 3), min, max }
  })
  const start = s.start.map((q) => num(q, -Math.PI, Math.PI))
  if (!valid(robot, start)) throw Error('Start exceeds joint limits')
  return { robot, start }
}
export function parseScenario(data: string): Scenario {
  return importScenario(data).scenario
}
export function importScenario(data: string): { scenario: Scenario; migrated: boolean } {
  if (data.length > 100000) throw Error('Scenario is too large')
  const s = object(JSON.parse(data))
  if (s.version !== 1 && s.version !== 2) throw Error('Expected scenario version 1 or 2')
  if (s.version === 1 && s.manipulation !== undefined) throw Error('Manipulation requires version 2')
  if (typeof s.name !== 'string' || !s.name.trim() || s.name.length > 64)
    throw Error('Invalid scenario name')
  const { robot, start } = parseArm(s)
  let alternate: ArmConfig | undefined
  if (s.version === 2 && s.alternate !== undefined) {
    const alt = object(s.alternate)
    alternate = parseArm(alt)
    if (alternate.robot.length === robot.length) throw Error('Expected the other arm model')
    if (alt.heading !== undefined) {
      if (alternate.robot.length !== 3) throw Error('Heading requires 3R')
      alternate.heading = num(alt.heading, -Math.PI, Math.PI)
    }
  }
  if (!Array.isArray(s.obstacles) || s.obstacles.length > 24) throw Error('Expected up to 24 obstacles')
  const world: World = {
    robot,
    thickness: num(s.thickness, 0.01, 0.3),
    obstacles: s.obstacles.map((o) => obstacle(object(o))),
  }
  const t = object(s.target),
    target: Target = point(t)
  if (t.phi !== undefined) {
    if (robot.length !== 3) throw Error('Heading requires 3R')
    target.phi = num(t.phi, -Math.PI, Math.PI)
  }
  if (typeof s.workspace !== 'boolean' || (s.branch !== 'up' && s.branch !== 'down'))
    throw Error('Invalid view or elbow setting')
  let manipulation = baseball
  if (s.version === 2) {
    const g = object(s.manipulation)
    if (g.kind !== 'baseball' || g.radius !== baseball.radius || g.closedGap !== 2 * baseball.radius)
      throw Error('Expected matching baseball contact diameter')
    manipulation = {
      ...baseball,
      offset: num(g.offset, 0.11, 0.3),
      openGap: num(g.openGap, 0.09, 0.24),
    }
  }
  const a = object(s.solver),
    b = object(s.planner)
  // V1 migration preserves world coordinates and any 3R heading verbatim.
  // The point becomes the ball centre, including when out of reach.
  return {
    migrated: s.version === 1,
    scenario: {
      ...world,
      version: 2,
      manipulation,
      alternate,
      name: s.name,
      branch: s.branch,
      workspace: s.workspace,
      start,
      target,
      solver: {
        iterations: num(a.iterations, 1, 1000, true),
        tolerance: num(a.tolerance, 1e-7, 0.01),
        step: num(a.step, rad(0.1), rad(60)),
        damping: num(a.damping, 0.0001, 1),
      },
      planner: {
        iterations: num(b.iterations, 1, 10000, true),
        step: num(b.step, rad(1), rad(60)),
        resolution: num(b.resolution, rad(0.25), rad(10)),
        smoothing: num(b.smoothing, 0, 1000, true),
        seed: num(b.seed, 0, 4294967295, true),
      },
      duration: num(s.duration, 0.1, 60),
      hz: num(s.hz, 1, 240, true),
      density: num(s.density, 500, 50000, true),
    },
  }
}
export function csv(frames: Frame[]) {
  const headers = [
    'time_s',
    ...['rad', 'rad_s', 'rad_s2'].flatMap((u) => frames[0].q.map((_, i) => 'j' + (i + 1) + '_' + u)),
    'x_m',
    'y_m',
    'phi_rad',
    'object_x_m',
    'object_y_m',
    'jaw_gap_m',
    'holding',
    'gripper_state',
    'phase',
  ]
  return [
    headers.join(','),
    ...frames.map((f) => {
      const h = f.handling
      if (!h) throw Error('Expected a manipulation frame')
      return [
        f.t,
        ...f.q,
        ...f.v,
        ...f.a,
        f.x,
        f.y,
        f.phi,
        h.ball.x,
        h.ball.y,
        h.gap,
        Number(h.attached),
        h.state,
        h.phase,
      ].join(',')
    }),
  ].join('\n')
}
export function inWorld(p: { x: number; y: number }) {
  return { x: clamp(p.x, -20, 20), y: clamp(p.y, -20, 20) }
}

import { type Scenario, type Point, type Gripper, type World, mix, norm, valid } from './types'
import { forward } from './kinematics'
import { collision, edgeFree } from './geometry'
import { centre } from './gripper'

export const phases = ['Home', 'Approach', 'Grasp', 'Carry', 'Return', 'Release'] as const
export type Phase = (typeof phases)[number] | 'Complete'
export interface Handling {
  ball: Point
  gap: number
  attached: boolean
  state: 'Open' | 'Closing' | 'Grasped' | 'Carrying' | 'Releasing'
  phase: Phase
  rotation: number
}
interface Task {
  tool: Gripper
  initial: Point
  graspPhi: number
  released: Point
}
export const timing = {
  approach: 0.04,
  grasp: 0.4,
  closed: 0.5,
  carry: 0.54,
  home: 0.88,
  release: 0.92,
}
export interface Frame {
  handling?: Handling
  t: number
  q: number[]
  v: number[]
  a: number[]
  x: number
  y: number
  phi: number
}
export interface Motion {
  task?: Task
  path: number[][]
  knots: number[]
  duration: number
  frames: Frame[]
}
// Plain motion is an internal building block for a single checked leg.
// Only a task with explicit manipulation events is playable and exportable.
export type TaskMotion = Motion & { task: Task }
export function evaluate(world: World, m: Omit<Motion, 'frames'>, t: number): Frame {
  const { knots, path, duration } = m
  t = Math.min(duration, Math.max(0, t))
  let i = 0
  while (i + 2 < knots.length && knots[i + 1] < t) i++
  const dt = knots[i + 1] - knots[i],
    u = (t - knots[i]) / dt
  const s = u ** 3 * (10 + u * (-15 + 6 * u)),
    ds = (30 * u * u * (1 - u) ** 2) / dt,
    dds = (60 * u * (1 - u) * (1 - 2 * u)) / dt ** 2
  const p = path[i],
    b = path[i + 1]
  const q = u === 1 ? b : mix(p, b, Math.min(1, Math.max(0, s)))
  const v = p.map((z, j) => (b[j] - z) * ds),
    a = p.map((z, j) => (b[j] - z) * dds)
  const { x, y, phi } = forward(world.robot, q)
  const frame: Frame = { t, q, v, a, x, y, phi }
  if (m.task) {
    // A seek uses fraction * duration. Restore exact event fractions when
    // the inverse division would place a phase button one ulp too early.
    const u = Object.values(timing).find((value) => value * duration === t) ?? t / duration
    frame.handling = handling(m.task, frame, u)
  }
  return frame
}
export function trajectory(
  world: World,
  input: number[][],
  duration: number,
  hz: number,
  resolution: number,
): Motion {
  if (!Number.isFinite(duration * hz) || duration <= 0 || hz <= 0 || !input.length)
    throw Error('Invalid timing or empty path')
  const path = input.filter((p, i) => !i || norm(p, input[i - 1]) > 0)
  if (path.length === 1) path.push(path[0])
  const knots = [0]
  for (const [i, q] of path.entries()) {
    if (!valid(world.robot, q) || collision(world, q).hits.length) throw Error('Invalid waypoint')
    if (i) {
      if (!edgeFree(world, path[i - 1], q, resolution))
        throw Error('Motion intersects an obstacle or lacks clearance')
      knots.push(knots[i - 1] + Math.max(norm(path[i - 1], q), 1e-8))
    }
  }
  const total = knots.at(-1)!
  for (let i = 1; i < knots.length; i++) knots[i] = duration * (knots[i] / total)
  return sample(world, { path, duration, knots }, hz)
}
function sample<T extends Omit<Motion, 'frames'>>(world: World, spec: T, hz: number) {
  const { duration } = spec
  const frames: Frame[] = []
  for (let i = 0; i / hz < duration; i++) frames.push(evaluate(world, spec, i / hz))
  frames.push(evaluate(world, spec, duration))
  return { ...spec, frames }
}

export function retime(world: World, m: TaskMotion, duration: number, hz: number) {
  const knots = m.knots.map((t) => duration * (t / m.duration))
  return sample(world, { path: m.path, knots, duration, task: m.task }, hz)
}
export function pickMotion(
  s: Scenario,
  approach: World,
  carry: World,
  out: number[][],
  back: number[][],
) {
  const tool = s.manipulation,
    { duration, hz } = s
  // trajectory checks every waypoint and continuous edge again in its own world.
  const a = trajectory(approach, out, 1, 1, s.planner.resolution)
  const b = trajectory(carry, back, 1, 1, s.planner.resolution)
  const path = [s.start, ...a.path, ...b.path, s.start]
  const knots = [
    0,
    ...a.knots.map((v) => timing.approach + (timing.grasp - timing.approach) * v),
    ...b.knots.map((v) => timing.carry + (timing.home - timing.carry) * v),
    1,
  ].map((v) => v * duration)
  const task: Task = {
    tool,
    initial: { x: s.target.x, y: s.target.y },
    graspPhi: forward(s.robot, back[0]).phi,
    released: centre(forward(s.robot, s.start), tool),
  }
  return sample(s, { path, knots, duration, task }, hz)
}
function handling(task: Task, pose: Frame, u: number): Handling {
  const { tool, initial, graspPhi, released } = task
  const { approach, grasp, closed, carry, home, release } = timing
  const phase =
    u < approach
      ? 'Home'
      : u < grasp
        ? 'Approach'
        : u < carry
          ? 'Grasp'
          : u < home
            ? 'Carry'
            : u < release
              ? 'Return'
              : u < 1
                ? 'Release'
                : 'Complete'
  const attached = u >= closed && u < release
  const state =
    u < grasp || u >= 1
      ? 'Open'
      : u < closed
        ? 'Closing'
        : u < carry
          ? 'Grasped'
          : u < release
            ? 'Carrying'
            : 'Releasing'
  const fraction =
    u < grasp
      ? 0
      : u < closed
        ? (u - grasp) / (closed - grasp)
        : u < release
          ? 1
          : (1 - u) / (1 - release)
  const f = fraction ** 3 * (10 + fraction * (-15 + 6 * fraction))
  const gap = fraction === 1 ? tool.closedGap : tool.openGap + (tool.closedGap - tool.openGap) * f
  const ball = attached ? centre(pose, tool) : u < closed ? initial : released
  return { ball, gap, attached, state, phase, rotation: u < closed ? 0 : pose.phi - graspPhi }
}

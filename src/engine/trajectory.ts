import { type World, mix, norm, valid } from './types'
import { forward } from './kinematics'
import { collision, edgeFree } from './geometry'
export interface Frame {
  t: number
  q: number[]
  v: number[]
  a: number[]
  x: number
  y: number
  phi: number
}
export interface Motion {
  path: number[][]
  knots: number[]
  duration: number
  frames: Frame[]
}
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
  return { t, q, v, a, x, y, phi }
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
  const spec = { path, duration, knots }
  const frames: Frame[] = []
  for (let i = 0; i / hz < duration; i++) frames.push(evaluate(world, spec, i / hz))
  frames.push(evaluate(world, spec, duration))
  return { ...spec, frames }
}

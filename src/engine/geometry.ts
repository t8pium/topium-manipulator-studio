import { centre, centred, extension, jaws } from './gripper'
import { forward } from './kinematics'
import { type Point, type Obstacle, type World, clamp, mix, norm, valid } from './types'

export function pointSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d2 = dx * dx + dy * dy
  const u = d2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / d2, 0, 1) : 0
  return Math.hypot(a.x + u * dx - p.x, a.y + u * dy - p.y)
}
const cross = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (p.x - a.x) * (b.y - a.y)
export function segmentDistance(a: Point, b: Point, c: Point, d: Point) {
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0
  return Math.min(
    pointSegment(c, a, b),
    pointSegment(d, a, b),
    pointSegment(a, c, d),
    pointSegment(b, c, d),
  )
}
export function obstacleDistance(a: Point, b: Point, o: Obstacle) {
  if (o.shape === 'circle') return pointSegment(o, a, b) - o.radius
  const w = o.width / 2,
    h = o.height / 2
  if ([a, b].some((p) => Math.abs(p.x - o.x) <= w && Math.abs(p.y - o.y) <= h)) return 0
  const v = [
    { x: o.x - w, y: o.y - h },
    { x: o.x + w, y: o.y - h },
    { x: o.x + w, y: o.y + h },
    { x: o.x - w, y: o.y + h },
  ]
  return Math.min(...v.map((p, i) => segmentDistance(a, b, p, v[(i + 1) % 4])))
}
export interface Hit {
  body?: 'Baseball' | 'Gripper'
  contact?: 'Baseball'
  link: number
  obstacle?: number
  other?: number
}
const eps = 1e-10
export function collision(world: World, q: number[]) {
  const { robot, obstacles, thickness } = world
  const pose = forward(robot, q)
  const { points } = pose
  const hits: Hit[] = []
  let clearance = Infinity
  for (let i = 0; i < robot.length; i++) {
    const a = points[i],
      b = points[i + 1]
    for (let j = 0; j < obstacles.length; j++) {
      const gap = obstacleDistance(a, b, obstacles[j]) - thickness / 2
      clearance = Math.min(gap, clearance)
      if (gap <= eps) hits.push({ link: i, obstacle: j })
    }
    for (let j = i + 2; j < robot.length; j++) {
      const gap = segmentDistance(a, b, points[j], points[j + 1]) - thickness
      // Two moving bodies can close at twice the maximum point speed.
      clearance = Math.min(gap / 2, clearance)
      if (gap <= eps) hits.push({ link: i, other: j })
    }
  }
  const payload = world.payload
  if (payload) {
    const { tool, attached, gap, actuating } = payload
    const ball = attached ? centre(pose, tool) : payload.ball
    const record = (d: number, h: Hit, both = false) => {
      clearance = Math.min(clearance, both ? d / 2 : d)
      if (d <= eps) hits.push(h)
    }
    for (let i = 0; i < robot.length; i++) {
      record(
        pointSegment(ball, points[i], points[i + 1]) - tool.radius - thickness / 2,
        { link: i, body: 'Baseball' },
        attached,
      )
    }
    obstacles.forEach((o, i) =>
      record(obstacleDistance(ball, ball, o) - tool.radius, {
        link: -1,
        obstacle: i,
        body: 'Baseball',
      }),
    )
    for (const part of jaws(pose, tool, gap)) {
      const { a, b, radius } = part
      // The gripper is rigidly mounted to the last link. Earlier links remain collision bodies.
      for (let i = 0; i < robot.length - 1; i++) {
        record(
          segmentDistance(a, b, points[i], points[i + 1]) - radius - thickness / 2,
          { link: i, body: 'Gripper' },
          true,
        )
      }
      obstacles.forEach((o, i) =>
        record(obstacleDistance(a, b, o) - radius, { link: -1, obstacle: i, body: 'Gripper' }),
      )
      const intended =
        part.finger &&
        (attached || actuating) &&
        centred(ball, pose, tool) &&
        gap >= 2 * tool.radius - eps
      if (!intended)
        record(
          pointSegment(ball, a, b) - radius - tool.radius,
          { link: -1, body: 'Gripper', contact: 'Baseball' },
          attached,
        )
    }
  }
  return { hits, clearance }
}
// A midpoint bound certifies the whole subinterval, even for a feature narrower
// than the chosen resolution. Fail closed if separation cannot be established.
export function edgeFree(w: World, a: number[], b: number[], resolution: number) {
  if (!valid(w.robot, a) || !valid(w.robot, b) || !(resolution > 0)) return false
  const n = Math.max(1, Math.ceil(norm(a, b) / resolution))
  let theta = 0,
    sweep = 0
  w.robot.forEach((j, i) => {
    theta += b[i] - a[i]
    sweep += j.length * Math.abs(theta)
  })
  if (w.payload) sweep += extension(w.payload.tool) * Math.abs(theta)
  const check = (u: number, half: number, depth: number): boolean => {
    const gap = collision(w, mix(a, b, u)).clearance
    if (gap <= eps) return false
    if (gap > sweep * half + eps) return true
    if (depth >= 14) return false
    return check(u - half / 2, half / 2, depth + 1) && check(u + half / 2, half / 2, depth + 1)
  }
  for (let i = 0; i < n; i++) if (!check((i + 0.5) / n, 0.5 / n, 0)) return false
  return true
}

// While q is fixed only the fingers translate, each by half the gap change.
// The same spatial certificate covers opening and closing, including their endpoints.
export function actuationFree(world: World, q: number[]) {
  const load = world.payload
  if (!load || !valid(world.robot, q) || !centred(load.ball, forward(world.robot, q), load.tool))
    return false
  const { openGap, closedGap, radius } = load.tool
  if (closedGap !== 2 * radius || openGap <= closedGap) return false
  function certify(lo: number, hi: number, depth: number): boolean {
    const gap = (lo + hi) / 2
    const { clearance } = collision(
      { ...world, payload: { ...load!, gap, attached: false, actuating: true } },
      q,
    )
    if (clearance <= eps) return false
    if (clearance > (hi - lo) / 4 + eps) return true
    return depth < 14 && certify(lo, gap, depth + 1) && certify(gap, hi, depth + 1)
  }
  return certify(closedGap, openGap, 0)
}

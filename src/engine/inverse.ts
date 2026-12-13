import { forward, jacobian, nearSingular } from './kinematics'
import {
  type Branch,
  type Robot,
  type Target,
  type SolverOptions,
  clamp,
  distance,
  wrap,
  reach,
  valid,
  randomSource,
} from './types'
export interface Solution {
  q: number[]
  error: number
  angleError: number
  singular: boolean
  branch?: Branch
}
export interface IK {
  ok: boolean
  reason: string
  iterations: number
  solutions: Solution[]
  best?: Solution
}
function inspect(r: Robot, q: number[], goal: Target): Solution {
  const p = forward(r, q)
  return {
    q,
    error: distance(p, goal),
    angleError: goal.phi === undefined ? 0 : Math.abs(wrap(goal.phi - p.phi)),
    singular: nearSingular(r, q, goal.phi !== undefined),
  }
}
function failure(reason: string, iterations = 0, best?: Solution): IK {
  return { ok: false, reason, iterations, solutions: [], best }
}
// Try equivalent angles, including either representation of the travel seam.
function within(a: number, min: number, max: number, prior: number) {
  const k = Math.round((prior - a) / (2 * Math.PI))
  for (const i of [k, k - 1, k + 1]) {
    const v = a + 2 * Math.PI * i
    if (v >= min - 1e-10 && v <= max + 1e-10) return clamp(v, min, max)
  }
  return NaN
}
export function analytical(r: Robot, goal: Target, start = [0, 0]): IK {
  const [a, b] = r.map((j) => j.length),
    { x, y } = goal
  const c = (x * x + y * y - a * a - b * b) / (2 * a * b)
  if (Math.abs(c) > 1 + 1e-10) return failure('Outside geometric reach')
  // Roundoff in the cosine law otherwise splits a fully extended arm into
  // two tiny, opposite elbows. FK still validates the limiting solution.
  const cosine = Math.abs(1 - Math.abs(c)) <= 8 * Number.EPSILON ? Math.sign(c) : clamp(c, -1, 1)
  const solutions: Solution[] = []
  for (const sign of [-1, 1]) {
    const q2 = sign * Math.acos(cosine)
    const q1 =
      Math.hypot(x, y) < 1e-11 && Math.abs(a - b) < 1e-11
        ? clamp(start[0], r[0].min, r[0].max)
        : Math.atan2(y, x) - Math.atan2(b * Math.sin(q2), a + b * Math.cos(q2))
    const q = [q1, q2].map((v, i) => within(v, r[i].min, r[i].max, start[i]))
    if (!valid(r, q)) continue
    const sol = inspect(r, q, goal)
    if (
      sol.error < 1e-8 &&
      !solutions.some((s) => s.q.every((v, i) => Math.abs(wrap(v - q[i])) < 1e-9))
    )
      solutions.push({ ...sol, branch: sign === -1 ? 'up' : 'down' })
  }
  return solutions.length
    ? { ok: true, reason: 'Solved', iterations: 0, solutions, best: solutions[0] }
    : failure('No solution within joint limits')
}
const dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0)
// Solve the 2x2 or 3x3 positive-definite damped normal system by Cholesky.
function dls(J: number[][], e: number[], damping: number) {
  const L = J.map(() => J.map(() => 0))
  const y: number[] = [],
    z: number[] = []
  for (let i = 0; i < J.length; i++) {
    for (let j = 0; j <= i; j++) {
      const v = dot(J[i], J[j]) - dot(L[i], L[j])
      L[i][j] = i === j ? Math.sqrt(v + damping * damping) : v / L[j][j]
    }
    y[i] = (e[i] - y.reduce((t, w, j) => t + w * L[i][j], 0)) / L[i][i]
  }
  for (let i = y.length - 1; i >= 0; i--) {
    let sum = y[i]
    for (let j = i + 1; j < y.length; j++) sum -= L[j][i] * z[j]
    z[i] = sum / L[i][i]
  }
  return J[0].map((_, i) => z.reduce((t, v, k) => t + J[k][i] * v, 0))
}
export function numerical(r: Robot, goal: Target, start: number[], opt: SolverOptions): IK {
  if (
    !Number.isInteger(opt.iterations) ||
    opt.iterations < 1 ||
    ![opt.step, opt.tolerance, opt.damping].every((v) => Number.isFinite(v) && v > 0)
  )
    return failure('Invalid solver parameters')
  const { x, y, phi } = goal,
    radius = Math.hypot(x, y),
    outer = reach(r)
  const inner = Math.max(...r.map((j) => 2 * j.length - outer), 0)
  if (radius > outer + 1e-10 || radius < inner - 1e-10) return failure('Outside geometric reach')
  if (phi !== undefined && r.length === 3) {
    const w = Math.hypot(x - r[2].length * Math.cos(phi), y - r[2].length * Math.sin(phi))
    if (w > r[0].length + r[1].length + 1e-10 || w < Math.abs(r[0].length - r[1].length) - 1e-10)
      return failure('Unreachable wrist for this heading')
  }
  const random = randomSource(1307)
  let q = [...start],
    best = inspect(r, q, goal)
  const cost = (s: Solution) => Math.hypot(s.error, s.angleError)
  for (let it = 0; it <= opt.iterations; it++) {
    const current = inspect(r, q, goal)
    if (cost(current) < cost(best)) best = current
    if (current.error <= opt.tolerance && current.angleError <= opt.tolerance && valid(r, q)) {
      return { ok: true, reason: 'Converged', iterations: it, solutions: [current], best: current }
    }
    if (it === opt.iterations) break
    const p = forward(r, q),
      e = [x - p.x, y - p.y]
    if (phi !== undefined) e.push(wrap(phi - p.phi))
    const delta = dls(jacobian(r, q, phi !== undefined), e, opt.damping)
    const scale = opt.step / Math.max(opt.step, ...delta.map(Math.abs))
    let improved = false
    for (let f = scale; f >= scale / 64; f /= 2) {
      const next = q.map((v, i) => clamp(v + delta[i] * f, r[i].min, r[i].max))
      if (cost(inspect(r, next, goal)) < cost(current) - 1e-13) {
        q = next
        improved = true
        break
      }
    }
    // A singular start or a bound can trap a local search. Restart within the same budget.
    if (!improved) {
      q = r.map((j) => j.min + random() * (j.max - j.min))
    }
  }
  return failure('Iteration limit reached. Check limits or adjust the solver.', opt.iterations, best)
}

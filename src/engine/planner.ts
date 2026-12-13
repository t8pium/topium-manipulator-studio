import { collision, edgeFree } from './geometry'
import { type World, type PlannerOptions, norm, mix, valid, randomSource } from './types'
export type PlanStatus = 'invalid-start' | 'invalid-goal' | 'budget' | 'success' | 'validation'
export interface Plan {
  status: PlanStatus
  iterations: number
  path: number[][]
  length: number
  shortened: boolean
  validated: boolean
}
interface Node {
  q: number[]
  parent: number
}
export const lengthOf = (path: number[][]) => path.slice(1).reduce((s, q, i) => s + norm(path[i], q), 0)
function trace(tree: Node[], k: number) {
  const path: number[][] = []
  for (; k >= 0; k = tree[k].parent) path.push(tree[k].q)
  return path.reverse()
}
export function rrtConnect(w: World, start: number[], goal: number[], opts: PlannerOptions): Plan {
  const { resolution, step, iterations, smoothing, seed } = opts
  if (
    !Number.isFinite(step) ||
    step <= 0 ||
    !Number.isFinite(resolution) ||
    resolution <= 0 ||
    !Number.isInteger(iterations) ||
    iterations < 0 ||
    !Number.isInteger(smoothing) ||
    smoothing < 0
  )
    throw Error('Invalid planning parameters')
  const invalid = (q: number[]) => !valid(w.robot, q) || collision(w, q).hits.length > 0
  const fail = (status: PlanStatus, it = 0): Plan => ({
    status,
    iterations: it,
    path: [],
    length: 0,
    shortened: false,
    validated: false,
  })
  if (invalid(start)) return fail('invalid-start')
  if (invalid(goal)) return fail('invalid-goal')
  const free = (a: number[], b: number[]) => edgeFree(w, a, b, resolution)
  const random = randomSource(seed)
  function finish(path: number[][], it: number): Plan {
    const before = lengthOf(path)
    for (let k = 0; k < smoothing && path.length > 2; k++) {
      const i = Math.floor(random() * (path.length - 2))
      const j = i + 2 + Math.floor(random() * (path.length - i - 2))
      if (free(path[i], path[j])) path.splice(i + 1, j - i - 1)
    }
    if (!path.slice(1).every((q, i) => free(path[i], q))) return fail('validation', it)
    const length = lengthOf(path)
    return {
      status: 'success',
      iterations: it,
      path,
      length,
      shortened: length < before - 1e-10,
      validated: true,
    }
  }
  if (free(start, goal)) return finish([start, goal], 0)
  const A = [{ q: start, parent: -1 }],
    B = [{ q: goal, parent: -1 }]
  function extend(tree: Node[], toward: number[], connect: boolean) {
    let nearest = 0,
      d = Infinity
    for (let i = 0; i < tree.length; i++) {
      const len = norm(tree[i].q, toward)
      if (len < d) {
        nearest = i
        d = len
      }
    }
    while (d > 0) {
      const from = tree[nearest].q
      const q = d <= step ? toward : mix(from, toward, step / d)
      if (!free(from, q)) return -1
      tree.push({ q, parent: nearest })
      nearest = tree.length - 1
      if (!connect) break
      d = norm(q, toward)
    }
    return nearest
  }
  for (let it = 1; it <= iterations; it++) {
    const [first, second] = it % 2 ? [A, B] : [B, A]
    const sample = w.robot.map(({ min, max }) => min + random() * (max - min))
    const i = extend(first, sample, false)
    if (i < 0) continue
    const j = extend(second, first[i].q, true)
    if (j < 0) continue
    const path = [...trace(first, i), ...trace(second, j).reverse().slice(1)]
    return finish(first === A ? path : path.reverse(), it)
  }
  return fail('budget', iterations)
}

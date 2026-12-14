import { type Scenario, type Point } from './types'
import { manipulationPlan } from './manipulation'
import { solve } from './scenarios'

export type Result = ReturnType<typeof run>
export function run(s: Scenario, goal: number[]) {
  const t0 = performance.now()
  const task = manipulationPlan(s, goal)
  return { ...task, ms: performance.now() - t0 }
}

export function afterRelease(s: Scenario, position: Point): Scenario {
  // The preferred 2R branch for a new pickup at home is the home elbow.
  return {
    ...s,
    target: { x: position.x, y: position.y },
    branch: s.robot.length === 3 ? s.branch : s.start[1] > 0 ? 'down' : 'up',
  }
}
export function compute(s: Scenario) {
  const ik = solve(s)
  const result = ik.chosen ? run(s, ik.chosen.q) : undefined
  const release = result?.motion?.task?.released
  const homeIK = release ? solve(afterRelease(s, release)) : undefined
  return { ik, result, homeIK }
}

import { type Scenario } from './types'
import { rrtConnect, type Plan } from './planner'
import { trajectory, type Motion } from './trajectory'
import { manipulationPlan } from './manipulation'
export interface Result {
  plan: Plan
  ms: number
  motion?: Motion
  stage?: string
}
export function run(s: Scenario, goal: number[]): Result {
  const t0 = performance.now()
  if (s.manipulation) {
    const task = manipulationPlan(s, goal)
    return { ...task, ms: performance.now() - t0 }
  }
  const plan = rrtConnect(s, s.start, goal, s.planner)
  const ms = performance.now() - t0
  const motion = plan.validated
    ? trajectory(s, plan.path, s.duration, s.hz, s.planner.resolution)
    : undefined
  return { plan, ms, motion }
}

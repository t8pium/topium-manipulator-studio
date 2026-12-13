import { type Scenario } from './types'
import { rrtConnect } from './planner'
import { trajectory } from './trajectory'
export function run(s: Scenario, goal: number[]) {
  const t0 = performance.now()
  const plan = rrtConnect(s, s.start, goal, s.planner)
  const ms = performance.now() - t0
  const motion = plan.validated
    ? trajectory(s, plan.path, s.duration, s.hz, s.planner.resolution)
    : undefined
  return { plan, ms, motion }
}
export type Result = ReturnType<typeof run>

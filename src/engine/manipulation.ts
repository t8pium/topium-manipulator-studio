import { collision, actuationFree, edgeFree } from './geometry'
import { numerical, analytical, type IK } from './inverse'
import { forward, toolChain } from './kinematics'
import { centred, localPoint, payload, placed, wristGoal, type Pose } from './gripper'
import { type Plan, rrtConnect, lengthOf } from './planner'
import { type Scenario, rad, wrap, norm, distance, reach } from './types'
import { pickMotion } from './trajectory'

// The analytical 2R subproblem supplies alternative elbow seeds. The actual
// tool pose is solved and checked with the bounded 3R damped solver.
function seeds(s: Scenario, wrist: Pose) {
  const p = localPoint(wrist, -s.robot[2].length)
  const elbows = analytical(s.robot.slice(0, 2), p, s.start)
  return [
    s.start,
    ...elbows.solutions
      .map(({ q }) => [...q, wrap(wrist.phi - q[0] - q[1])])
      .filter((q) => q[2] >= s.robot[2].min && q[2] <= s.robot[2].max)
      .sort((a, b) => norm(a, s.start) - norm(b, s.start)),
  ]
}
const refine = (s: Scenario, w: Pose, start: number[]) =>
  numerical(s.robot, w, start, { ...s.solver, tolerance: Math.min(s.solver.tolerance, 1e-11) })
function planarIK(s: Scenario): IK {
  const { robot, start, target, manipulation } = s
  const ik = analytical(toolChain(robot, manipulation.offset), target, start)
  if (!ik.ok) return ik
  // Independently check the physical wrist plus offset. Pin a coincident
  // home solution to the exact input angles on repeated runs.
  const solutions = ik.solutions
    .map((sol) => {
      const q =
        norm(start, sol.q) < 1e-8 && centred(target, forward(robot, start), manipulation)
          ? start
          : sol.q
      return { ...sol, q, error: distance(placed(s, q), target) }
    })
    .filter((sol) => sol.error < 1e-9)
  return solutions.length
    ? { ...ik, solutions, best: solutions[0] }
    : { ok: false, reason: 'Baseball centre residual too large', iterations: 0, solutions: [] }
}
export function graspIK(s: Scenario): IK {
  if (s.robot.length === 2) return planarIK(s)
  if (Math.hypot(s.target.x, s.target.y) > reach(s.robot) + s.manipulation.offset + 1e-10)
    return {
      ok: false,
      reason: 'No grasp pose · Outside geometric reach',
      iterations: 0,
      solutions: [],
    }
  const tool = s.manipulation,
    ball = s.target,
    home = forward(s.robot, s.start)
  const radial = Math.atan2(ball.y, ball.x)
  const alreadyHome = centred(ball, home, tool)
  const headings =
    ball.phi !== undefined
      ? [ball.phi]
      : alreadyHome
        ? [home.phi]
        : [0, 20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 120, -120, 140, -140, 160, -160, 180].map(
            (a) => wrap(radial + rad(a)),
          )
  const world = { ...s, payload: payload(s) }
  // Every continuous bounded Q1 path sweeps the interval between its endpoints.
  // A blocked first-link sweep cannot be repaired by a detour of Q2 or Q3.
  const base = {
    robot: s.robot.slice(0, 1),
    thickness: s.thickness,
    obstacles: [
      ...s.obstacles,
      { shape: 'circle' as const, x: ball.x, y: ball.y, radius: tool.radius },
    ],
  }
  let blocked: IK | undefined, last: IK | undefined, other: IK | undefined
  for (const phi of headings) {
    const wrist = wristGoal(ball, phi, tool)
    for (const seed of seeds(s, wrist)) {
      const ik = refine(s, wrist, seed)
      last = ik
      const solution = ik.solutions[0]
      if (!solution || !centred(ball, forward(s.robot, solution.q), tool)) continue
      solution.error = distance(placed(s, solution.q), ball)
      if (!collision(world, solution.q).hits.length && actuationFree(world, solution.q)) {
        if (edgeFree(base, [s.start[0]], [solution.q[0]], s.planner.resolution)) return ik
        other ??= ik
      }
      blocked ??= ik
    }
  }
  return (
    other ??
    blocked ?? {
      ok: false,
      solutions: [],
      reason: 'No grasp pose within reach and joint limits. Try another heading.',
      iterations: last?.iterations ?? 0,
      best: last?.best,
    }
  )
}
// In 2R the insertion axis rotates with the elbow. Solve for a pose in
// which the ball lies a further 115 mm along that axis, then certify the
// actual joint interpolation. The virtual extension never enters the world.
function preGrasp(s: Scenario, goal: number[], pose: Pose) {
  if (s.robot.length === 3)
    return refine(s, { ...localPoint(pose, -0.115), phi: pose.phi }, goal).solutions[0]?.q
  const chain = toolChain(s.robot, s.manipulation.offset + 0.115)
  return analytical(chain, s.target, goal).solutions.find((sol) => sol.q[1] * goal[1] >= 0)?.q
}
export function manipulationPlan(s: Scenario, goal: number[]) {
  const tool = s.manipulation,
    home = s.start
  const approach = { ...s, payload: payload(s) },
    carry = { ...s, payload: payload(s, true) }
  const end = placed(s, home)
  const release = { ...s, payload: payload(s, false, tool.openGap, end) }
  function fail(status: Plan['status'], stage: string, iterations = 0) {
    const plan: Plan = { status, iterations, path: [], length: 0, shortened: false, validated: false }
    return { plan, stage, insertion: false, motion: undefined }
  }
  const pose = forward(s.robot, goal)
  if (
    !centred(s.target, pose, tool) ||
    (s.target.phi !== undefined && Math.abs(wrap(s.target.phi - pose.phi)) > 1e-9) ||
    !actuationFree(approach, goal)
  )
    return fail('invalid-goal', 'Grasp')
  if (collision(approach, home).hits.length) return fail('invalid-start', 'Home')
  if (!actuationFree(release, home) || collision(carry, home).hits.length)
    return fail('invalid-goal', 'Release')
  // Finish through the mouth of the open gripper. Certify the insertion
  // independently, since joint interpolation need not be Cartesian straight.
  const pre = preGrasp(s, goal, pose)
  const insert =
    pre && distance(s.target, end) > 0.12 && edgeFree(approach, pre, goal, s.planner.resolution)
  let out = rrtConnect(approach, home, insert ? pre : goal, s.planner)
  if (insert && out.validated) {
    out.path.push(goal)
    out.length = lengthOf(out.path)
  } else if (insert) out = rrtConnect(approach, home, goal, s.planner)
  if (!out.validated) return fail(out.status, 'Approach', out.iterations)
  const back = rrtConnect(carry, goal, home, s.planner)
  const iterations = out.iterations + back.iterations
  if (!back.validated) return fail(back.status, 'Carry', iterations)
  const plan: Plan = {
    status: 'success',
    iterations,
    path: [...out.path, ...back.path.slice(1)],
    length: out.length + back.length,
    shortened: out.shortened || back.shortened,
    validated: true,
  }
  return {
    plan,
    insertion: Boolean(insert && out.path.at(-2) === pre),
    stage: 'Complete',
    motion: pickMotion(s, approach, carry, out.path, back.path),
  }
}

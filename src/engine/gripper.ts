import { type Gripper, type Payload, type Point, type Scenario, type Target, distance } from './types'
import { forward } from './kinematics'

export const baseball: Gripper = {
  kind: 'baseball',
  radius: 0.0366,
  offset: 0.14,
  openGap: 0.14,
  closedGap: 0.0732,
}
export type Pose = Required<Target>
export const fingerRadius = 0.011
export const railX = 0.042
export const overhang = 0.022
export function localPoint(w: Pose, x: number, y = 0): Point {
  const c = Math.cos(w.phi),
    s = Math.sin(w.phi)
  return { x: w.x + x * c - y * s, y: w.y + x * s + y * c }
}
export const centre = (w: Pose, tool: Gripper) => localPoint(w, tool.offset)
export function wristGoal(ball: Point, phi: number, tool: Gripper): Pose {
  return { ...localPoint({ x: ball.x, y: ball.y, phi }, -tool.offset), phi }
}
export function jaws(w: Pose, tool: Gripper, gap: number) {
  const y = gap / 2 + fingerRadius,
    rail = tool.openGap / 2 + fingerRadius
  return [
    { a: localPoint(w, 0), b: localPoint(w, railX), radius: 0.018, finger: false },
    { a: localPoint(w, railX, -rail), b: localPoint(w, railX, rail), radius: 0.014, finger: false },
    ...[-y, y].map((v) => ({
      a: localPoint(w, railX, v),
      b: localPoint(w, tool.offset + overhang, v),
      radius: fingerRadius,
      finger: true,
    })),
  ]
}
export const extension = (tool: Gripper) =>
  Math.hypot(tool.offset + overhang, tool.openGap / 2 + fingerRadius) + 0.018
export function payload(
  s: Scenario,
  attached = false,
  gap?: number,
  ball: Point = s.target,
  actuating = false,
): Payload {
  const tool = s.manipulation!
  return { tool, ball, attached, actuating, gap: gap ?? (attached ? tool.closedGap : tool.openGap) }
}
export function placed(s: Scenario, q: number[]) {
  return centre(forward(s.robot, q), s.manipulation!)
}
export function centred(ball: Point, pose: Pose, tool: Gripper) {
  return distance(ball, centre(pose, tool)) < 1e-9
}

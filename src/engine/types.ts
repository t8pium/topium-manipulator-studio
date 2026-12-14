export interface Point {
  x: number
  y: number
}
export interface Joint {
  length: number
  min: number
  max: number
}
export type Robot = Joint[]
export type Obstacle = Point &
  ({ shape: 'circle'; radius: number } | { shape: 'box'; width: number; height: number })
export interface Gripper {
  kind: 'baseball'
  radius: number
  offset: number
  openGap: number
  closedGap: number
}
export interface Payload {
  tool: Gripper
  ball: Point
  gap: number
  attached: boolean
  // Only centred, stopped actuation allows intentional fingertip contact.
  actuating?: boolean
}
export interface World {
  payload?: Payload
  robot: Robot
  obstacles: Obstacle[]
  thickness: number
}
export interface Target extends Point {
  phi?: number
}
export interface SolverOptions {
  iterations: number
  tolerance: number
  damping: number
  step: number
}
export interface PlannerOptions {
  iterations: number
  step: number
  resolution: number
  seed: number
  smoothing: number
}
export type Branch = 'up' | 'down'
export interface ArmConfig {
  robot: Robot
  start: number[]
  heading?: number
}
export interface Scenario extends World {
  version: 2
  manipulation: Gripper
  // Retain the other arm's calibration, home and optional 3R heading across switches.
  alternate?: ArmConfig
  name: string
  start: number[]
  target: Target
  branch: Branch
  solver: SolverOptions
  planner: PlannerOptions
  duration: number
  hz: number
  density: number
  workspace: boolean
}
export const rad = (degrees: number) => (degrees * Math.PI) / 180
export const deg = (angle: number) => (angle * 180) / Math.PI
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const norm = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
export const mix = (a: number[], b: number[], u: number) => a.map((v, i) => v + (b[i] - v) * u)
export const reach = (r: Robot) => r.reduce((v, j) => v + j.length, 0)
export function valid(r: Robot, q: number[]) {
  return q.length === r.length && r.every(({ min, max }, i) => q[i] >= min && q[i] <= max)
}
export function randomSource(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

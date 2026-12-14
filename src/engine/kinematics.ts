import { type Robot, type Point, reach, randomSource } from './types'
export function forward(robot: Robot, q: number[]) {
  let phi = 0,
    x = 0,
    y = 0
  const points: Point[] = [{ x, y }]
  for (let i = 0; i < robot.length; i++) {
    phi += q[i]
    x += robot[i].length * Math.cos(phi)
    y += robot[i].length * Math.sin(phi)
    points.push({ x, y })
  }
  return { points, x, y, phi }
}
export function jacobian(robot: Robot, q: number[], orientation = false) {
  const { x, y, points } = forward(robot, q)
  // Rotating pivot j sweeps the entire remaining chain about that pivot.
  const rows = [robot.map((_, j) => points[j].y - y), robot.map((_, j) => x - points[j].x)]
  if (orientation) rows.push(robot.map(() => 1))
  return rows
}
export function nearSingular(robot: Robot, q: number[], orientation = false) {
  if (orientation && robot.length === 3) return Math.abs(Math.sin(q[1])) < 0.01
  const [a, b] = jacobian(robot, q)
  let det = 0
  for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) det += (a[j] * b[i] - a[i] * b[j]) ** 2
  return Math.sqrt(det) / reach(robot) ** 2 < 0.002
}
// Virtual chain for gripper-centre kinematics only. Never a collision body.
export function toolChain(robot: Robot, offset: number) {
  return robot.map((j, i) => (i === robot.length - 1 ? { ...j, length: j.length + offset } : j))
}
export function workspace(robot: Robot, count: number, offset: number) {
  const chain = toolChain(robot, offset)
  const random = randomSource(209)
  return Array.from({ length: count }, () => {
    const { x, y } = forward(
      chain,
      robot.map(({ min, max }) => min + (max - min) * random()),
    )
    return { x, y }
  })
}

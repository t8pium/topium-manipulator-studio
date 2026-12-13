import { it, expect } from 'vitest'
import { solve, examples, parseScenario, csv } from '../src/engine/scenarios'
import { run } from '../src/engine/run'
import { forward } from '../src/engine/kinematics'
import { rad, type Scenario } from '../src/engine/types'

// Preserve the v1.0 file contract and exact old point-target fixture even
// though the built-in demonstration now has a different, versioned task.
const { x, y, phi } = forward(examples[0].robot, [49, -28, -6].map(rad))
const legacy: Scenario = { ...examples[0], version: 1, manipulation: undefined, target: { x, y, phi } }
const v1 = [legacy, ...examples.slice(1)]
it.each(v1.map((s, i) => [s.name, i] as const))(
  'round trips %s and validates expected behavior',
  (_, i) => {
    const s = v1[i]
    expect(parseScenario(JSON.stringify(s))).toEqual(s)
    const solution = solve(s)
    expect(solution.ok).toBe(i !== 3)
    if (i === 3) return
    const { plan, motion } = run(s, solution.chosen.q)
    expect(plan.status).toBe('success')
    if (i === 8) expect(plan.path.length).toBeGreaterThan(2)
    expect(motion!.frames.at(-1)?.x).toBeCloseTo(s.target.x, 3)
  },
)
it.each([
  { start: [0, 0, 4] },
  { name: ' ' },
  { version: 2 },
  { robot: [{}] },
  { target: { x: '0', y: 0 } },
  { hz: -1 },
  { duration: null },
  { planner: { iterations: Infinity } },
  { obstacles: [{ shape: 'circle', x: 0, y: 1, radius: -1 }] },
])('rejects corrupt input %j', (patch) => {
  expect(() => parseScenario(JSON.stringify({ ...legacy, ...patch }))).toThrow()
})
it('exports a fixed number of unit-labelled fields and preserves values', () => {
  const s = legacy,
    frames = run(s, solve(s).chosen.q).motion!.frames
  const lines = csv(frames).split('\n')
  expect(lines).toHaveLength(362)
  expect(lines[0]).toContain('j3_rad_s2,x_m,y_m,phi_rad')
  expect(lines.every((l) => l.split(',').length === 13)).toBe(true)
  expect(lines.at(-1)?.split(',').map(Number).slice(-3)).toEqual([
    frames.at(-1)!.x,
    frames.at(-1)!.y,
    frames.at(-1)!.phi,
  ])
})

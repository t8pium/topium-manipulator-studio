import { jaws } from '../engine/gripper'
import { type Gripper, type Point, deg } from '../engine/types'
import { type Handling } from '../engine/trajectory'

export function Baseball({ r, rotation = 0 }: { r: number; rotation?: number }) {
  return (
    <g transform={'rotate(' + (-deg(rotation) + 18) + ') scale(' + r / 30 + ')'} pointerEvents="none">
      <circle r="30" fill="url(#leather)" stroke="#918d82" strokeWidth="1.1" />
      {[-1, 1].map((sign) => (
        <g key={sign} transform={'scale(' + sign + ' 1)'}>
          <path d="M17 -24 Q-1 0 17 24" stroke="#a52e36" strokeWidth="2.5" fill="none" />
          <path
            d="M17 -24 Q-1 0 17 24"
            stroke="#de3946"
            strokeDasharray="2 3"
            strokeWidth="7"
            fill="none"
          />
        </g>
      ))}
    </g>
  )
}

// Identical metre-space geometry for the main view and the magnified tool view.
export function Fingers({ tool, gap, hot = false }: { tool: Gripper; gap: number; hot?: boolean }) {
  const parts = jaws({ x: 0, y: 0, phi: 0 }, tool, gap)
  return (
    <g data-gap={gap} strokeLinecap="round" pointerEvents="none">
      {parts.map(({ a, b, radius, finger }, i) => (
        <g key={i}>
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={hot ? 'var(--danger)' : finger ? '#ffb634' : '#8093a7'}
            strokeWidth={2 * radius}
          />
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={finger ? '#ffe2a4' : '#dfe8ef'}
            strokeWidth={radius * 0.55}
          />
          {finger && <circle cx={a.x} cy={a.y} r=".0065" fill="#27303e" />}
        </g>
      ))}
    </g>
  )
}
export function ToolView({
  tool,
  hand,
  pose,
  ball,
}: {
  tool: Gripper
  hand?: Handling
  pose: Point & { phi: number }
  ball: Point
}) {
  const dx = ball.x - pose.x,
    dy = ball.y - pose.y,
    c = Math.cos(pose.phi),
    s = Math.sin(pose.phi)
  const span = Math.max(tool.offset + 0.095, tool.openGap + 0.06)
  return (
    <svg
      className="tool-detail"
      viewBox={[-0.025, -span / 2, span, span].join(' ')}
      role="img"
      aria-label="Magnified gripper in its local frame"
    >
      <path d="M0 0H.4" stroke="var(--edge)" strokeDasharray=".008 .009" strokeWidth=".002" />
      <Fingers tool={tool} gap={hand?.gap ?? tool.openGap} />
      <g transform={'translate(' + (dx * c + dy * s) + ' ' + (dx * s - dy * c) + ')'}>
        <Baseball r={tool.radius} rotation={(hand?.rotation ?? 0) - pose.phi} />
      </g>
    </svg>
  )
}

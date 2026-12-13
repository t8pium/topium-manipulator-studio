import { useState, useRef, useLayoutEffect, useMemo, useEffect } from 'react'
import {
  MousePointer2,
  Hand,
  Circle,
  Square,
  Maximize,
  Plus,
  Minus,
  Focus,
  Crosshair,
  Undo2,
  ScanLine,
} from 'lucide-react'
import { type Scenario, type Point, type Obstacle, clamp, reach, deg } from '../engine/types'
import { inWorld } from '../engine/scenarios'
import { forward, workspace } from '../engine/kinematics'
import { type Hit } from '../engine/geometry'
import { type Result } from '../engine/run'
import { timing, type Handling } from '../engine/trajectory'
import { centre } from '../engine/gripper'
import { Fingers, Baseball, ToolView } from './Gripper'
import { Arm, Materials } from './Arm'
import { type Patch } from './Setup'
import { fmt } from './Controls'
import { statusText } from './Inspector'

export type Tool = 'select' | 'pan' | 'circle' | 'box' | 'target'
interface View {
  x: number
  y: number
  scale: number
}
interface Props {
  s: Scenario
  points: Point[]
  hand?: Handling
  phi: number
  edit: Patch
  hits: Hit[]
  tool: Tool
  choose: (tool: Tool) => void
  result?: Result
  busy: boolean
  playing: boolean
  autoFrame: number
  goal?: number[]
  openObjects: () => void
  resetView: () => void
}
function frame(s: Scenario, w: number, h: number, path?: number[][]): View {
  const r = reach(s.robot)
  if (s.workspace) return { x: 0, y: 0, scale: Math.min(w - 55, h - 65) / (2 * r + 0.2) }
  const pts = [...forward(s.robot, s.start).points, s.target]
  if (s.manipulation) {
    pts.push({ x: -1.55, y: 1.75 }, centre(forward(s.robot, s.start), s.manipulation))
  }
  if (path)
    for (const [i, q] of path.entries()) {
      if (i === 0) continue
      const a = path[i - 1]
      for (let j = 1; j <= 10; j++) {
        const pose = forward(
          s.robot,
          q.map((v, k) => a[k] + ((v - a[k]) * j) / 10),
        )
        pts.push(...pose.points)
        if (s.manipulation) pts.push(centre(pose, s.manipulation))
      }
    }
  for (const ob of s.obstacles) {
    const a = ob.shape === 'box' ? ob.width / 2 : ob.radius,
      b = ob.shape === 'box' ? ob.height / 2 : ob.radius
    pts.push({ x: ob.x - a, y: ob.y - b }, { x: ob.x + a, y: ob.y + b })
  }
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.max(...ys),
    bottom = Math.min(...ys)
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    scale: Math.max(
      1,
      Math.min(
        (w - Math.min(180, w * 0.28)) / (right - left + 0.12),
        (h - Math.min(176, h * 0.34)) / (top - bottom + 0.15),
        Math.min(w, h) * 0.8,
      ),
    ),
  }
}
const ticks = (lo: number, hi: number, step: number) =>
  Array.from(
    { length: Math.max(0, Math.floor(hi / step) - Math.ceil(lo / step) + 1) },
    (_, i) => (i + Math.ceil(lo / step)) * step,
  )
function spacing(s: number) {
  const raw = 78 / s,
    pow = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].find((n) => n * pow >= raw)! * pow
}
export function Canvas({
  s,
  points,
  hand,
  phi,
  edit,
  hits,
  tool,
  choose,
  result,
  busy,
  playing,
  autoFrame,
  goal,
  openObjects,
  resetView,
}: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [envelope, setEnvelope] = useState(false)
  const [dims, setDims] = useState([760, 530]),
    [w, h] = dims
  const [view, setView] = useState<View>()
  const [initial, setInitial] = useState({ scene: s, path: result?.motion?.path })
  const drag = useRef<{
    id: number
    kind: string
    index: number
    from: Point
    origin: Point
    view: View
  } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const resize = () => {
      const box = el.getBoundingClientRect()
      if (box.width > 0 && box.height > 0) setDims([box.width, box.height])
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const prior = useRef(autoFrame)
  useLayoutEffect(() => {
    if (prior.current !== autoFrame) {
      prior.current = autoFrame
      setInitial({ scene: s, path: result?.motion?.path })
      setView(undefined)
    }
  }, [s, autoFrame, result])
  const fitted = useMemo(() => frame(initial.scene, w, h, initial.path), [initial, w, h])
  const camera = view ?? fitted
  const { scale: k } = camera
  const X = (x: number) => w / 2 + (x - camera.x) * k,
    Y = (y: number) => h / 2 - (y - camera.y) * k
  const screen = (p: Point) => ({ x: X(p.x), y: Y(p.y) })
  const step = spacing(k),
    unit = k * step
  const gridX = ticks(camera.x - w / (2 * k), camera.x + w / (2 * k), step)
  const gridY = ticks(camera.y - h / (2 * k), camera.y + h / (2 * k), step)
  const cloud = useMemo(
    () =>
      s.workspace
        ? workspace(s.robot, s.density)
            .map((p) => 'M' + p.x.toFixed(5) + ' ' + p.y.toFixed(5) + 'h.00001')
            .join('')
        : '',
    [s.workspace, s.robot, s.density],
  )
  const route = useMemo(() => {
    const m = result?.motion
    if (!m) return []
    // Plot the continuous tip trace independently of the export sampling frequency.
    const pts: Point[][] = [[], []]
    for (let i = 1; i < m.path.length; i++) {
      const a = m.path[i - 1],
        b = m.path[i]
      const count = Math.max(4, Math.ceil(Math.hypot(...b.map((v, j) => v - a[j])) * 65))
      for (let j = 0; j <= count; j++) {
        const pose = forward(
          s.robot,
          a.map((v, l) => v + ((b[l] - v) * j) / count),
        )
        pts[m.task && m.knots[i - 1] >= m.duration * timing.carry ? 1 : 0].push(
          m.task ? centre(pose, m.task.tool) : pose,
        )
      }
    }
    return pts.filter((line) => line.length).map((line) => line.map((p) => p.x + ',' + p.y).join(' '))
  }, [result, s.robot])
  function zoom(factor: number, px = w / 2, py = h / 2) {
    const scale = clamp(k * factor, 2, 4000)
    setView({
      x: camera.x + (px - w / 2) * (1 / k - 1 / scale),
      y: camera.y - (py - h / 2) * (1 / k - 1 / scale),
      scale,
    })
  }
  useEffect(() => {
    const el = ref.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const b = el.getBoundingClientRect()
      zoom(Math.exp(-clamp(e.deltaY, -180, 180) * 0.0018), e.clientX - b.left, e.clientY - b.top)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  const ball = hand?.ball ?? s.target
  const target = screen(ball)
  const tip = screen(points.at(-1)!)
  const toolSpec = s.manipulation
  const loc = (e: React.PointerEvent) => {
    const rect = ref.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  function begin(e: React.PointerEvent) {
    const from = loc(e)
    const el = (e.target as Element).closest('[data-kind]') as SVGElement | null
    const p = inWorld({ x: camera.x + (from.x - w / 2) / k, y: camera.y - (from.y - h / 2) / k })
    if (tool === 'circle' || tool === 'box') {
      if (s.obstacles.length < 24) {
        const obj: Obstacle =
          tool === 'circle'
            ? { ...p, shape: tool, radius: 0.18 }
            : { ...p, shape: tool, width: 0.42, height: 0.32 }
        edit({ obstacles: [...s.obstacles, obj] })
      }
      choose('select')
      return
    }
    const kind =
      tool === 'pan' || e.button === 1
        ? 'pan'
        : tool === 'target'
          ? 'target'
          : (el?.dataset.kind ?? 'pan')
    const index = Number(el?.dataset.index)
    if (tool === 'target') {
      edit({ target: { ...s.target, ...p } })
      choose('select')
    }
    drag.current = {
      kind,
      id: e.pointerId,
      index,
      from,
      origin: kind === 'obstacle' ? s.obstacles[index] : tool === 'target' ? p : ball,
      view: camera,
    }
    ref.current!.setPointerCapture(e.pointerId)
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const p = loc(e),
      dx = (p.x - d.from.x) / d.view.scale,
      dy = (d.from.y - p.y) / d.view.scale
    if (d.kind === 'pan') {
      setView({ ...d.view, x: d.view.x - dx, y: d.view.y - dy })
      return
    }
    const pos = inWorld({ x: d.origin.x + dx, y: d.origin.y + dy })
    if (d.kind === 'target') edit({ target: { ...s.target, ...pos } })
    else edit({ obstacles: s.obstacles.map((o, i) => (i === d.index ? { ...o, ...pos } : o)) })
  }
  const state = hits.length
    ? 'Collision'
    : busy
      ? 'Planning…'
      : playing
        ? 'Playing'
        : result
          ? statusText[result.plan.status]
          : !goal
            ? 'IK unavailable'
            : 'Manual'
  const failed = hits.length || (!goal && !busy) || (result && !result.plan.validated)
  const tools = [
    ['select', 'Select / drag', MousePointer2],
    ['pan', 'Pan', Hand],
    ['target', s.manipulation ? 'Place baseball' : 'Place target', Crosshair],
    ['circle', 'Place circle', Circle],
    ['box', 'Place rectangle', Square],
  ] as const
  return (
    <main className="canvas" tabIndex={-1}>
      <svg
        className={'scene ' + tool}
        ref={ref}
        role="img"
        aria-label="Planar arm workspace"
        viewBox={'0 0 ' + w + ' ' + h}
        onPointerDown={begin}
        onPointerMove={move}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerUp={() => (drag.current = null)}
      >
        <Materials />
        <defs>
          <pattern id="grid" x={X(0)} y={Y(0)} width={unit} height={unit} patternUnits="userSpaceOnUse">
            {[1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d={'M' + (i * unit) / 5 + ' 0v' + unit + ' M0 ' + (i * unit) / 5 + 'h' + unit}
                stroke="var(--minor)"
                strokeWidth=".8"
              />
            ))}
            <path d={'M0 ' + unit + 'V0H' + unit} fill="none" stroke="var(--major)" strokeWidth="2" />
          </pattern>
        </defs>
        <rect width={w} height={h} fill="url(#grid)" />
        <g className="axis">
          <path
            d={'M0 ' + Y(0) + 'H' + w + ' M' + X(0) + ' 0V' + h}
            stroke="var(--axis)"
            strokeWidth="1"
          />
          {gridX
            .filter((x) => x && X(x) > 16 && X(x) < w - 38)
            .map((x) => (
              <text key={x} x={X(x)} y={clamp(Y(0) + 19, 66, h - 56)} textAnchor="middle">
                {+fmt(x, 4)}
              </text>
            ))}
          {gridY
            .filter((y) => y && Y(y) > 60 && Y(y) < h - 25)
            .map((y) => (
              <text key={y} x={clamp(X(0) - 10, 36, w - 15)} y={Y(y) + 4} textAnchor="end">
                {+fmt(y, 4)}
              </text>
            ))}
          <text x={w - 36} y={Y(0) - 9}>
            X (m)
          </text>
          <text x={X(0) + 9} y={76}>
            Y (m)
          </text>
        </g>
        <g transform={'translate(' + X(0) + ' ' + Y(0) + ') scale(' + k + ' ' + -k + ')'}>
          {cloud && (
            <path
              d={cloud}
              stroke="var(--aqua)"
              fill="none"
              opacity=".5"
              strokeWidth={2 / k}
              strokeLinecap="round"
            />
          )}
          {route.map((line, i) => (
            <polyline
              key={i}
              points={line}
              stroke={i ? 'var(--aqua)' : 'var(--gold)'}
              fill="none"
              strokeWidth={2 / k}
              strokeDasharray={6 / k + ' ' + 5 / k}
            />
          ))}
        </g>
        {s.obstacles.map((o, i) => (
          <g
            key={i}
            data-kind="obstacle"
            data-index={i}
            role="img"
            aria-label={'Obstacle ' + (i + 1)}
            fill="url(#hatch)"
            stroke="var(--danger)"
            strokeWidth="1.5"
            onDoubleClick={openObjects}
          >
            {o.shape === 'circle' ? (
              <circle cx={X(o.x)} cy={Y(o.y)} r={o.radius * k} />
            ) : (
              <rect
                x={X(o.x - o.width / 2)}
                y={Y(o.y + o.height / 2)}
                width={o.width * k}
                height={o.height * k}
              />
            )}
            <text
              x={X(o.x)}
              y={Y(o.y) + 4}
              stroke="none"
              textAnchor="middle"
              fill="var(--danger)"
              fontSize="12"
            >
              O{i + 1}
            </text>
          </g>
        ))}
        {envelope ? (
          <g pointerEvents="none">
            {points.slice(1).map((b, i) => {
              const a = points[i],
                hot = hits.some((hit) => hit.link === i || hit.other === i)
              const color = hot ? 'var(--danger)' : ['var(--gold)', 'var(--aqua)', 'var(--purple)'][i]
              return (
                <g key={i}>
                  <line
                    x1={X(a.x)}
                    y1={Y(a.y)}
                    x2={X(b.x)}
                    y2={Y(b.y)}
                    stroke={color}
                    strokeWidth={s.thickness * k}
                    strokeLinecap="round"
                    opacity=".36"
                  />
                  <line
                    x1={X(a.x)}
                    y1={Y(a.y)}
                    x2={X(b.x)}
                    y2={Y(b.y)}
                    stroke={color}
                    strokeWidth="1.5"
                  />
                  <circle cx={X(a.x)} cy={Y(a.y)} r="3" fill={color} />
                </g>
              )
            })}
            <circle cx={X(points.at(-1)!.x)} cy={Y(points.at(-1)!.y)} r="4" fill="var(--gold)" />
          </g>
        ) : (
          <Arm
            parallel={!!toolSpec}
            points={points.map(screen)}
            gauge={Math.min(42, s.thickness * k)}
            hits={hits}
          />
        )}
        {toolSpec && (
          <g
            data-testid="gripper"
            transform={
              'translate(' + tip.x + ' ' + tip.y + ') rotate(' + -deg(phi) + ') scale(' + k + ')'
            }
          >
            <Fingers
              tool={toolSpec}
              gap={hand?.gap ?? toolSpec.openGap}
              hot={hits.some((h) => h.body === 'Gripper')}
            />
          </g>
        )}
        {toolSpec ? (
          <g
            data-kind="target"
            data-testid="target"
            transform={'translate(' + target.x + ' ' + target.y + ')'}
            aria-label="Baseball"
            role="img"
          >
            <g
              data-testid="baseball"
              data-x={ball.x}
              data-y={ball.y}
              data-radius={toolSpec.radius}
              data-holding={String(hand?.attached ?? false)}
            >
              <Baseball r={toolSpec.radius * k} rotation={hand?.rotation} />
              {!hand?.attached && !playing && (
                <g pointerEvents="none">
                  <circle
                    r={toolSpec.radius * k + 6}
                    stroke={goal ? 'var(--gold)' : 'var(--danger)'}
                    strokeDasharray="3 3"
                    fill="none"
                  />
                  <text
                    textAnchor="middle"
                    y={-toolSpec.radius * k - 15}
                    fontSize="11"
                    fill="var(--gold)"
                  >
                    {hand?.phase === 'Complete' ? 'Released' : 'Drag baseball'}
                  </text>
                </g>
              )}
              <circle r={Math.max(22, toolSpec.radius * k)} fill="transparent" />
            </g>
          </g>
        ) : (
          <g
            data-kind="target"
            data-testid="target"
            transform={'translate(' + target.x + ' ' + target.y + ')'}
            stroke={goal ? 'var(--gold)' : 'var(--danger)'}
            fill="none"
          >
            <circle r="23" stroke="none" fill="transparent" />
            <circle r="17" strokeWidth="1" opacity=".5" />
            <circle r="11" strokeWidth="1.7" />
            <path d="M-22 0H-6 M6 0H22 M0 -22V-6 M0 6V22" strokeWidth="1.6" />
            <circle r="2.6" fill={goal ? 'var(--gold)' : 'var(--danger)'} />
            {s.target.phi !== undefined && (
              <path
                transform={'rotate(' + -deg(s.target.phi) + ')'}
                d="M18 0H33L28 -4M33 0L28 4"
                strokeWidth="1.5"
              />
            )}
            <text
              textAnchor="middle"
              y="-30"
              stroke="none"
              fill={goal ? 'var(--gold)' : 'var(--danger)'}
              fontSize="12"
            >
              Target
            </text>
          </g>
        )}
      </svg>
      {toolSpec && hand && hand.phase !== 'Home' && (
        <div className="phone-grip floating">
          <ToolView tool={toolSpec} hand={hand} pose={{ ...points.at(-1)!, phi }} ball={ball} />
          <span>{hand.state}</span>
        </div>
      )}
      <div className="toolbar floating">
        {tools.map(([key, label, Icon]) => (
          <button
            className="icon"
            key={key}
            title={label}
            aria-label={label}
            aria-pressed={tool === key}
            disabled={(key === 'box' || key === 'circle') && s.obstacles.length >= 24}
            onClick={() => choose(key === tool ? 'select' : key)}
          >
            <Icon />
          </button>
        ))}
        <button
          className="icon"
          aria-label="Collision geometry"
          title="Show collision geometry"
          aria-pressed={envelope}
          onClick={() => setEnvelope(!envelope)}
        >
          <ScanLine />
        </button>
      </div>
      <div
        className={'canvas-status ' + (failed ? 'bad' : result?.plan.validated ? 'good' : '')}
        role="status"
      >
        <i className="dot" />
        {state}
      </div>
      {tool !== 'select' && tool !== 'pan' && (
        <button className="placing floating" onClick={() => choose('select')}>
          <Undo2 />
          Place {tool === 'box' ? 'rectangle' : tool} · Esc to cancel
        </button>
      )}
      {toolSpec && hand && (
        <div className="path-key">
          <span>Approach</span>
          <span>Carry</span>
        </div>
      )}
      <div className="axis-key">
        {s.workspace ? (
          <>
            <i className="dot" />
            {s.density.toLocaleString('en-US')} samples · approximate
          </>
        ) : (
          <>
            <span className="plane">{envelope ? 'Capsules' : 'XY'}</span>
            <span>Grid {+fmt(step, 4)} m</span>
          </>
        )}
      </div>
      <div className="zoom floating">
        <button className="icon" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(0.82)}>
          <Minus />
        </button>
        <button className="icon" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1.22)}>
          <Plus />
        </button>
        <button className="icon" title="Fit scene" aria-label="Fit scene" onClick={resetView}>
          <Maximize />
        </button>
        <button
          className="icon"
          aria-label="Centre base"
          title="Centre base"
          onClick={() => setView({ x: 0, y: 0, scale: k })}
        >
          <Focus />
        </button>
      </div>
    </main>
  )
}

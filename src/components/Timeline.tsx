import { useState, useLayoutEffect, useMemo, useRef } from 'react'
import { ChartSpline, Play, Pause, SkipBack, Settings2, Route } from 'lucide-react'
import { type Scenario, clamp, deg } from '../engine/types'
import { type Frame, type TaskMotion, phases, timing } from '../engine/trajectory'
import { centre } from '../engine/gripper'
import { type Patch } from './Setup'
import { colors, fmt, Field, Modal, Tabs, Select } from './Controls'

const metrics = ['Position', 'Velocity', 'Acceleration', 'Tool XY']
const units = ['°', '°/s', '°/s²', 'm']
function values(f: Frame, mode: number, m: TaskMotion) {
  if (mode === 3) {
    const p = centre(f, m.task.tool)
    return [p.x, p.y]
  }
  return [f.q, f.v, f.a][mode].map(deg)
}
function Chart({
  m,
  t,
  mode,
  seek,
}: {
  m: TaskMotion
  t: number
  mode: number
  seek: (v: number) => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [[width, height], resize] = useState([1100, 105])
  const [hover, setHover] = useState<number>()
  useLayoutEffect(() => {
    const el = ref.current!
    const ro = new ResizeObserver(() => resize([el.clientWidth, el.clientHeight]))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const left = 62,
    right = width - 27,
    top = 10,
    bottom = height - 21
  const { paths, ticks, unit } = useMemo(() => {
    const rows = m.frames.map((f) => values(f, mode, m))
    let lo = Infinity,
      hi = -Infinity
    rows.forEach((row) =>
      row.forEach((v) => {
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }),
    )
    const range = hi - lo || 1,
      power = 10 ** (Math.floor(Math.log10(range)) - 1)
    lo = Math.floor((lo - range * 0.04) / power) * power
    hi = Math.ceil((hi + range * 0.04) / power) * power
    const mid = (hi + lo) / 2
    const ticks = [hi, mid, lo].map((v, i) => ({
      y: top + ((bottom - top) * i) / 2,
      label:
        Math.abs(v) >= 10000 || range < 0.01 ? v.toExponential(1) : String(+fmt(v, range > 10 ? 1 : 3)),
    }))
    const stride = Math.max(1, Math.floor(rows.length / Math.max(500, width * 2)))
    const paths = rows[0].map((_, j) =>
      rows
        .map((r, i) =>
          i % stride && i !== rows.length - 1
            ? ''
            : (i ? 'L' : 'M') +
              (left + (m.frames[i].t / m.duration) * (right - left)).toFixed(2) +
              ' ' +
              (bottom - ((r[j] - lo) / (hi - lo)) * (bottom - top)).toFixed(2),
        )
        .join(''),
    )
    return { paths, ticks, unit: units[mode] }
  }, [m, mode, bottom, right, width])
  const X = (v: number) => left + (v / m.duration) * (right - left)
  const count = width < 600 ? 4 : 8
  const over =
    hover === undefined
      ? null
      : m.frames[Math.min(m.frames.length - 1, Math.round(hover * (m.frames.length - 1)))]
  function drag(e: React.PointerEvent) {
    const u = clamp(
      (e.clientX - e.currentTarget.getBoundingClientRect().left - left) / (right - left),
      0,
      1,
    )
    setHover(u)
    if (e.buttons === 1 || e.type === 'pointerdown') seek(m.duration * u)
  }
  return (
    <div className="chart">
      <svg
        ref={ref}
        role="img"
        aria-label={metrics[mode] + ' plot in ' + unit + ' over seconds'}
        onPointerMove={drag}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag(e)
        }}
        onPointerLeave={() => setHover(undefined)}
      >
        {ticks.map(({ label, y }, i) => (
          <g key={i}>
            <path stroke="var(--line)" d={'M' + left + ' ' + y + 'H' + right} />
            <text x={left - 10} y={y + 4} textAnchor="end">
              {label}
            </text>
          </g>
        ))}
        {Array.from({ length: count + 1 }, (_, i) => {
          const time = (m.duration * i) / count,
            x = X(time)
          return (
            <g key={i}>
              <path stroke="var(--line)" strokeDasharray="3 4" d={'M' + x + ' ' + top + 'V' + bottom} />
              <text x={x} y={height - 4} textAnchor="middle">
                {+fmt(time, 3)}s
              </text>
            </g>
          )
        })}
        {paths.map((d, i) => (
          <path key={i} stroke={colors[i]} d={d} strokeWidth="2" fill="none" strokeLinejoin="round" />
        ))}
        <path d={'M' + X(t) + ' 3V' + (bottom + 3)} stroke="var(--text)" strokeWidth="1.2" />
        <path d={'M' + (X(t) - 4) + ' 3h8l-4 6Z'} fill="var(--text)" />
        {over && <line x1={X(over.t)} x2={X(over.t)} y1={top} y2={bottom} stroke="var(--muted)" />}
      </svg>
      {over && (
        <div className="tooltip" style={{ left: clamp(X(over.t) - 80, 0, width - 190) }}>
          <b>{fmt(over.t, 3)} s</b>
          {values(over, mode, m).map((v, i) => (
            <span key={i} style={{ color: colors[i] }}>
              {mode === 3 ? ['X', 'Y'][i] : 'J' + (i + 1)} {fmt(v, 3)} {unit}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
export function Timeline({
  s,
  m,
  current,
  t,
  seek,
  playing,
  toggle,
  speed,
  rate,
  adjust,
  plan,
  canPlan,
  busy,
}: {
  s: Scenario
  m?: TaskMotion
  current?: Frame
  t: number
  seek: (v: number) => void
  playing: boolean
  toggle: () => void
  speed: number
  rate: (v: number) => void
  adjust: Patch
  plan: () => void
  canPlan: boolean
  busy: boolean
}) {
  const [mode, setMode] = useState(1),
    [open, setOpen] = useState(false)
  const live = current && m ? values(current, mode, m) : null
  const labels = mode === 3 ? ['X', 'Y'] : s.robot.map((_, i) => 'J' + (i + 1))
  return (
    <section className="timeline picking">
      <div className="phases" role="group" aria-label="Manipulation phases">
        {phases.map((label, i) => (
          <button
            key={label}
            disabled={!m}
            title={'Seek to ' + label}
            aria-current={current?.handling?.phase === label ? 'step' : undefined}
            onClick={() =>
              seek(
                s.duration *
                  [0, timing.approach, timing.grasp, timing.carry, timing.home, timing.release][i],
              )
            }
          >
            {label}
          </button>
        ))}
      </div>
      <div className="chart-top">
        <div className="heading">
          <ChartSpline />
          Motion analysis
        </div>
        <Tabs labels={metrics} active={mode} select={setMode} />
        <div className="legend push">
          {labels.map((label, i) => (
            <span key={label}>
              <i style={{ background: colors[i] }} />
              {label}
              {live && <b>{fmt(live[i], mode === 3 ? 3 : 2)}</b>}
            </span>
          ))}
          <small>({units[mode]})</small>
        </div>
      </div>
      {m ? (
        <Chart m={m} t={t} mode={mode} seek={seek} />
      ) : (
        <div className="empty">
          {canPlan ? (
            <button onClick={plan}>
              <Route />
              Plan path to view motion
            </button>
          ) : (
            <span>
              {busy
                ? 'Checking grasp and return…'
                : 'Choose a reachable baseball position to plot motion.'}
            </span>
          )}
        </div>
      )}
      <div className="player">
        <button
          className="icon"
          title="Rewind"
          aria-label="Rewind"
          disabled={!m}
          onClick={() => seek(0)}
        >
          <SkipBack fill="currentColor" />
        </button>
        <button
          className="primary icon"
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause' : 'Play'}
          disabled={!m}
          onClick={toggle}
        >
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <code>
          <span>{fmt(t)} s</span> / {fmt(s.duration)} s
        </code>
        <input
          className="range"
          type="range"
          aria-label="Simulation time"
          min={0}
          max={s.duration}
          step={0.001}
          disabled={!m}
          value={t}
          style={
            { '--track': colors[0], '--progress': (t / s.duration) * 100 + '%' } as React.CSSProperties
          }
          onChange={(e) => seek(+e.target.value)}
        />
        <Select
          label="Speed"
          items={['0.25×', '0.5×', '1×', '1.5×', '2×', '4×']}
          value={speed + '×'}
          onChange={(v) => rate(parseFloat(v))}
        />
        <button
          className="icon"
          aria-label="Trajectory settings"
          title="Duration and sample rate"
          onClick={() => setOpen(true)}
        >
          <Settings2 />
        </button>
      </div>
      {open && (
        <Modal title="Trajectory settings" close={() => setOpen(false)}>
          <p>
            Joint-space quintic interpolation comes to rest at each waypoint. Sample rate controls the
            plots and exported data. Playback uses continuous simulation time.
          </p>
          <div className="param">
            Duration
            <Field
              label="Duration"
              value={s.duration}
              min={0.1}
              max={60}
              unit="s"
              step={0.1}
              onChange={(duration) => adjust({ duration })}
            />
          </div>
          <div className="param">
            Sample rate
            <Field
              label="Sample rate"
              value={s.hz}
              min={1}
              max={240}
              unit="Hz"
              precision={0}
              step={1}
              integer
              onChange={(hz) => adjust({ hz })}
            />
          </div>
        </Modal>
      )}
    </section>
  )
}

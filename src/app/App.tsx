import { useState, useMemo, useEffect, useRef } from 'react'
import { Header } from '../components/Header'
import { Setup, Objects, type Patch } from '../components/Setup'
import { Inspector } from '../components/Inspector'
import { Timeline } from '../components/Timeline'
import { Canvas, type Tool } from '../components/Canvas'
import { examples, solve } from '../engine/scenarios'
import { type Scenario } from '../engine/types'
import { forward } from '../engine/kinematics'
import { payload } from '../engine/gripper'
import { collision } from '../engine/geometry'
import { evaluate, retime, timing } from '../engine/trajectory'
import { run, type Result } from '../engine/run'
import PlannerWorker from './plan.worker?worker&inline'
const initial = examples[0]

export function App() {
  const [scene, setScene] = useState(initial),
    [source, setSource] = useState(initial)
  const [result, setResult] = useState<Result | undefined>(() => run(initial, solve(initial).chosen.q))
  const [t, setTime] = useState(0),
    [speed, rate] = useState(1),
    [playing, play] = useState(false)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [autoFrame, frame] = useState(0),
    [tool, choose] = useState<Tool>('select')
  const [objects, setObjects] = useState(false),
    [settings, show] = useState(''),
    [light, setLight] = useState(false)
  const worker = useRef<Worker | null>(null)
  const m = result?.motion
  const current = m ? evaluate(scene, m, t) : undefined
  const hand = current?.handling
  // The original recording is immutable for scrubbing. All subsequent edits,
  // scenario saves and runs use the released position, including a second Play.
  const released = m?.task && t >= timing.release * m.duration ? m.task.released : undefined
  const s = useMemo(() => (released ? { ...scene, target: { ...released } } : scene), [scene, released])
  const ik = useMemo(() => solve(s), [s])
  const q = current?.q ?? s.start
  const pose = forward(s.robot, q)
  const hits = collision(
    s.manipulation
      ? {
          ...s,
          payload: payload(
            s,
            hand?.attached,
            hand?.gap,
            hand?.ball,
            hand?.state === 'Closing' || hand?.state === 'Releasing',
          ),
        }
      : s,
    q,
  ).hits
  const pending = useRef<number | undefined>(undefined)
  const seek = (time: number) => {
    play(false)
    setTime(time)
  }
  const resetView = () => frame((v) => v + 1)
  const stop = () => {
    window.clearTimeout(pending.current)
    worker.current?.terminate()
    worker.current = null
    setBusy(false)
    setError('')
  }
  useEffect(
    () => () => {
      window.clearTimeout(pending.current)
      worker.current?.terminate()
    },
    [],
  )
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') choose('select')
      if (
        e.key === 'Enter' &&
        (tool === 'circle' || tool === 'box') &&
        (document.activeElement === document.body ||
          document.activeElement?.classList.contains('canvas')) &&
        s.obstacles.length < 24
      ) {
        const { x, y } = s.target
        edit({
          obstacles: [
            ...s.obstacles,
            tool === 'circle'
              ? { shape: tool, x, y, radius: 0.18 }
              : { shape: tool, x, y, width: 0.4, height: 0.3 },
          ],
        })
        choose('select')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    if (!playing || !m) return
    let id = 0,
      prev = performance.now()
    function next(now: number) {
      const step = (Math.max(0, now - prev) * speed) / 1000
      prev = now
      setTime((t) => Math.min(t + step, s.duration))
      id = requestAnimationFrame(next)
    }
    id = requestAnimationFrame(next)
    return () => cancelAnimationFrame(id)
  }, [m, playing, speed, s.duration])
  useEffect(() => {
    if (t >= s.duration) play(false)
  }, [s.duration, t])
  function plan() {
    if (busy) {
      stop()
      return
    }
    compute(s)
  }
  function compute(input: Scenario, resume = false) {
    stop()
    const goal = solve(input).chosen
    if (!goal) return
    setScene(input)
    seek(0)
    setResult(undefined)
    setBusy(true)
    const fail = () => {
      stop()
      setError('Planning failed. Try a smaller search budget or reset the scene.')
    }
    try {
      const w = new PlannerWorker()
      worker.current = w
      w.onmessage = (e) => {
        if (worker.current !== w) return
        if (e.data) {
          stop()
          setResult(e.data)
          if (e.data.motion && input.manipulation) resetView()
          if (resume && e.data.motion) play(true)
        } else fail()
      }
      w.onerror = () => {
        if (worker.current === w) fail()
      }
      w.postMessage({ scenario: input, goal: goal.q })
    } catch {
      fail()
    }
  }
  const edit: Patch = (patch) => {
    stop()
    seek(0)
    setResult(undefined)
    const next = { ...s, ...patch }
    setScene(next)
    if (next.manipulation && patch.target && !patch.robot) {
      pending.current = window.setTimeout(() => compute(next), 240)
    }
    if (patch.robot && patch.robot.length !== s.robot.length) resetView()
  }
  const display: Patch = (patch) => {
    setScene((old) => ({ ...old, ...patch }))
    if (patch.workspace !== undefined) resetView()
  }
  const adjust: Patch = (patch) => {
    const next = { ...scene, ...patch }
    stop()
    seek((t / s.duration) * next.duration)
    setScene(next)
    if (result && m)
      setResult({
        ...result,
        motion: retime(next, m, next.duration, next.hz),
      })
  }
  function load(next: Scenario) {
    stop()
    seek(0)
    setSource(next)
    setScene(next)
    rate(1)
    resetView()
    choose('select')
    show('')
    setObjects(false)
    const goal = solve(next).chosen
    setResult(goal && examples.includes(next) ? run(next, goal.q) : undefined)
  }
  return (
    <div className={'studio' + (light ? ' light' : '')}>
      <Header
        s={s}
        m={m}
        recorded={scene}
        load={load}
        reset={() => load(source)}
        theme={() => setLight(!light)}
        light={light}
        modified={s !== source}
      />
      <div className="workbench">
        <Setup s={s} q={q} edit={edit} display={display} openObjects={() => setObjects(true)} />
        <Canvas
          s={s}
          points={pose.points}
          hand={hand}
          phi={pose.phi}
          edit={edit}
          hits={hits}
          tool={tool}
          choose={choose}
          result={result}
          busy={busy}
          playing={playing}
          autoFrame={autoFrame}
          goal={ik.chosen?.q}
          openObjects={() => setObjects(true)}
          resetView={resetView}
        />
        <Inspector
          s={s}
          pose={pose}
          hand={hand}
          q={q}
          hits={hits}
          edit={edit}
          ik={ik}
          result={result}
          plan={plan}
          busy={busy}
          settings={settings}
          show={show}
        />
      </div>
      <Timeline
        s={s}
        m={m}
        current={current}
        t={t}
        seek={seek}
        playing={playing}
        toggle={() => {
          if (t >= s.duration && s.manipulation) {
            compute(s, true)
            return
          }
          if (t >= s.duration) setTime(0)
          play(!playing)
        }}
        speed={speed}
        rate={rate}
        adjust={adjust}
        plan={plan}
        canPlan={!!ik.chosen && !busy}
      />
      {objects && (
        <Objects
          s={s}
          edit={edit}
          close={() => setObjects(false)}
          place={(shape) => {
            setObjects(false)
            choose(shape)
            requestAnimationFrame(() => {
              const el = document.querySelector('main')
              el?.focus({ preventScroll: true })
              el?.scrollIntoView({ block: 'nearest' })
            })
          }}
        />
      )}
      {error && (
        <button className="error" role="alert" onClick={() => setError('')}>
          {error}
        </button>
      )}
    </div>
  )
}

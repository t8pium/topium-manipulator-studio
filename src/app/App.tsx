import { useState, useMemo, useEffect, useRef } from 'react'
import { Header } from '../components/Header'
import { Setup, Objects, type Patch } from '../components/Setup'
import { Inspector } from '../components/Inspector'
import { Timeline } from '../components/Timeline'
import { Canvas, type Tool } from '../components/Canvas'
import { examples, changeModel } from '../engine/scenarios'
import { type Scenario } from '../engine/types'
import { forward } from '../engine/kinematics'
import { payload } from '../engine/gripper'
import { collision } from '../engine/geometry'
import { evaluate, retime, timing } from '../engine/trajectory'
import { type compute, afterRelease } from '../engine/run'
import PlannerWorker from './plan.worker?worker&inline'
const initial = examples[0]
type Job = { input: Scenario; resume?: boolean; delay?: number }
type Answer = ReturnType<typeof compute>
const idle = { ok: false, reason: '', iterations: 0, solutions: [], chosen: undefined }

export function App() {
  const [scene, setScene] = useState(initial),
    [source, setSource] = useState(initial)
  const [job, request] = useState<Job | undefined>({ input: initial })
  const [answer, receive] = useState<Answer>()
  const result = answer?.result
  const busy = !!job
  const [running, setRunning] = useState(false)
  const searching = busy && (!job.delay || running)
  const [t, setTime] = useState(0),
    [speed, rate] = useState(1),
    [playing, play] = useState(false)
  const [error, setError] = useState('')
  const [autoFrame, frame] = useState(0),
    [tool, choose] = useState<Tool>('select')
  const [objects, setObjects] = useState(false),
    [settings, show] = useState(''),
    [light, setLight] = useState(false)
  const generation = useRef(0)
  const m = result?.motion
  const current = m ? evaluate(scene, m, t) : undefined
  const hand = current?.handling
  // The original recording is immutable for scrubbing. All subsequent edits,
  // scenario saves and runs use the released position, including a second Play.
  const released = m?.task && t >= timing.release * m.duration ? m.task.released : undefined
  const s = useMemo(() => (released ? afterRelease(scene, released) : scene), [scene, released])
  const ik = (released ? answer?.homeIK : answer?.ik) ?? idle
  const q = current?.q ?? s.start
  const pose = forward(s.robot, q)
  const hits = collision(
    {
      ...s,
      payload: payload(
        s,
        hand?.attached,
        hand?.gap,
        hand?.ball,
        hand?.state === 'Closing' || hand?.state === 'Releasing',
      ),
    },
    q,
  ).hits

  const seek = (time: number) => {
    play(false)
    setTime(time)
  }
  const resetView = () => frame((v) => v + 1)
  // Increment immediately on input, including edits during a debounce interval.
  // An older worker cannot publish between the event and effect cleanup.
  function cancel() {
    generation.current++
    request(undefined)
    setRunning(false)
    setError('')
  }
  useEffect(() => {
    if (!job) return
    const id = generation.current
    let active = true
    let worker: Worker | undefined
    function finish(data: Answer | null) {
      if (!active || id !== generation.current) return
      request(undefined)
      setRunning(false)
      if (!data) {
        setError('Planning failed. Try a smaller search budget or reset the scene.')
        return
      }
      receive(data)
      resetView()
      if (job?.resume && data.result?.motion) play(true)
    }
    const timer = window.setTimeout(() => {
      try {
        setRunning(true)
        worker = new PlannerWorker()
        worker.onmessage = (e: MessageEvent<Answer | null>) => finish(e.data)
        worker.onerror = () => finish(null)
        worker.postMessage(job.input)
      } catch {
        finish(null)
      }
    }, job.delay ?? 0)
    return () => {
      active = false
      window.clearTimeout(timer)
      worker?.terminate()
    }
  }, [job])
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
  function schedule(input: Scenario, resume = false, delay = 0) {
    cancel()
    seek(0)
    receive(undefined)
    setScene(input)
    request({ input, resume, delay })
  }
  function plan() {
    if (searching) cancel()
    else schedule(s)
  }
  const edit: Patch = (patch) => {
    const next = { ...s, ...patch }
    schedule(next, false, patch.branch ? 0 : 240)
    if (patch.robot || patch.manipulation) resetView()
  }
  function switchModel(n: number) {
    if (n === s.robot.length) return
    const baseline = changeModel(source, n)
    setSource(baseline)
    const input = hand?.attached ? { ...s, target: { ...s.target, ...hand.ball } } : s
    schedule(input === source ? baseline : changeModel(input, n))
    resetView()
    choose('select')
  }
  const display: Patch = (patch) => {
    setScene((old) => ({ ...old, ...patch }))
    if (patch.workspace !== undefined) resetView()
  }
  const adjust: Patch = (patch) => {
    const next = { ...scene, ...patch }
    if (!answer || !result || !m) return schedule(next)
    seek((t / s.duration) * next.duration)
    setScene(next)
    receive({ ...answer, result: { ...result, motion: retime(next, m, next.duration, next.hz) } })
  }
  function load(next: Scenario) {
    setSource(next)
    schedule(next)
    rate(1)
    resetView()
    choose('select')
    show('')
    setObjects(false)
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
        <Setup
          switchModel={switchModel}
          s={s}
          q={q}
          edit={edit}
          display={display}
          openObjects={() => setObjects(true)}
        />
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
          cancelled={!answer && !busy}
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
          busy={searching}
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
          if (t >= s.duration) {
            schedule(s, true)
            return
          }
          play(!playing)
        }}
        speed={speed}
        rate={rate}
        adjust={adjust}
        plan={plan}
        busy={busy}
        canPlan={!busy && (!answer || !!ik.chosen)}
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

import { useState } from 'react'
import {
  Activity,
  CheckCircle2,
  Route,
  Settings2,
  LocateFixed,
  TriangleAlert,
  ArrowRight,
  Crosshair,
  Info,
} from 'lucide-react'
import { type Scenario, deg, rad, wrap, valid, distance } from '../engine/types'
import { type solve } from '../engine/scenarios'
import { type Handling } from '../engine/trajectory'
import { payload, centre } from '../engine/gripper'
import { ToolView } from './Gripper'
import { type Result } from '../engine/run'
import { type forward, nearSingular } from '../engine/kinematics'
import { collision, type Hit } from '../engine/geometry'
import { type Patch } from './Setup'
import { Field, Modal, fmt } from './Controls'

export const statusText = {
  success: 'Path validated',
  budget: 'No path within search budget',
  'invalid-goal': 'Invalid goal configuration',
  'invalid-start': 'Invalid start configuration',
  validation: 'Edge validation failed',
}
export function hitLabel(h: Hit) {
  if (h.body)
    return (
      h.body +
      ' · ' +
      (h.obstacle !== undefined
        ? 'Obstacle ' + (h.obstacle + 1)
        : h.link >= 0
          ? 'Link ' + (h.link + 1)
          : 'Baseball')
    )
  return (
    'Link ' +
    (h.link + 1) +
    ' · ' +
    (h.other === undefined ? 'Obstacle ' + (h.obstacle! + 1) : 'Link ' + (h.other + 1))
  )
}
interface Props {
  s: Scenario
  hand?: Handling
  pose: ReturnType<typeof forward>
  q: number[]
  hits: Hit[]
  edit: Patch
  ik: ReturnType<typeof solve>
  result?: Result
  plan: () => void
  busy: boolean
  settings: string
  show: (name: string) => void
}
export function Inspector({
  s,
  pose,
  hand,
  q,
  hits,
  edit,
  ik,
  result,
  plan,
  busy,
  settings,
  show,
}: Props) {
  const { robot, target, solver, planner } = s
  const [expanded, setExpanded] = useState(false)
  const three = robot.length === 3
  const goal = ik.chosen
  const tool = s.manipulation,
    ball = hand?.ball ?? target
  const blocked = goal && collision(tool ? { ...s, payload: payload(s) } : s, goal.q).hits.length > 0
  const atLimit = q.some((v, i) => Math.min(v - robot[i].min, robot[i].max - v) < 1e-6)
  const singular = nearSingular(robot, q, !!tool || target.phi !== undefined)
  const error = tool ? distance(centre(pose, tool), ball) : distance(pose, target)
  const poseOk = valid(robot, q) && !hits.length
  const diag = goal ?? ik.best
  function param(
    label: string,
    value: number,
    min: number,
    max: number,
    update: (v: number) => void,
    precision = 0,
    unit = '',
    integer = precision === 0 && !unit,
  ) {
    return (
      <div className="param">
        {label}
        <Field
          label={label}
          value={value}
          min={min}
          max={max}
          onChange={update}
          precision={precision}
          step={10 ** -precision}
          unit={unit}
          integer={integer}
        />
      </div>
    )
  }
  return (
    <aside className="inspector">
      <div className="heading">
        <Activity />
        Inspector
        <button
          aria-label="Numerical diagnostics"
          className="icon push"
          title="Numerical diagnostics"
          onClick={() => show('Diagnostics')}
        >
          <Info />
        </button>
      </div>
      <div className={tool ? 'inspection pick-panel' : 'inspection'}>
        <section>
          {tool && (
            <>
              <div className="row grasp-heading">
                <b data-testid="phase">{hand?.phase ?? 'Home'}</b>
                <span data-testid="attachment" className={'push ' + (hand?.attached ? 'good' : '')}>
                  {hand?.attached ? 'Attached' : 'Detached'}
                </span>
              </div>
              <div className="row grip-readout">
                <ToolView tool={tool} hand={hand} pose={pose} ball={ball} />
                <div>
                  <div>
                    Gripper <b data-testid="jaw-state">{hand?.state ?? 'Open'}</b>
                  </div>
                  <code data-testid="gap">{fmt((hand?.gap ?? tool.openGap) * 1000, 1)} mm gap</code>
                  <span className={hits.length ? 'bad' : 'good'}>
                    {hits.length ? hitLabel(hits[0]) : 'Collision-free'}
                  </span>
                </div>
              </div>
            </>
          )}
          <h3>{tool ? 'Wrist pose' : 'End effector'}</h3>
          <div className="pose">
            {(['x', 'y', 'phi'] as const).map((key, i) => (
              <div className="row" key={key}>
                <b>{['X', 'Y', 'φ'][i]}</b>
                {['Position', 'Position', 'Orientation'][i]}
                <code className="push" data-testid={'pose-' + key}>
                  {i === 2 ? fmt(deg(pose.phi), 2) : fmt(pose[key], 4)}{' '}
                  <small>{i === 2 ? '°' : 'm'}</small>
                </code>
              </div>
            ))}
          </div>
          {tool && (
            <div className="joint-summary">
              {q.map((v, i) => (
                <code key={i}>
                  J{i + 1} {fmt(deg(v), 1)}°
                </code>
              ))}
            </div>
          )}
        </section>
        <section className="target">
          <h3>
            <Crosshair />
            {tool ? 'Baseball · Ø 73.2 mm' : 'Target pose'}
            {tool ? (
              <button
                className="icon push"
                aria-label="Gripper settings"
                onClick={() => show('Gripper settings')}
              >
                <Settings2 />
              </button>
            ) : (
              <button
                className="icon push"
                aria-label="Target current pose"
                title="Use current pose as target"
                onClick={() =>
                  edit({
                    target: {
                      x: pose.x,
                      y: pose.y,
                      phi: target.phi === undefined ? undefined : wrap(pose.phi),
                    },
                  })
                }
              >
                <LocateFixed />
              </button>
            )}
          </h3>
          <div className="target-grid">
            {(['x', 'y'] as const).map((k) => (
              <div key={k}>
                {k.toUpperCase()}
                <Field
                  label={'Target ' + k.toUpperCase()}
                  min={-20}
                  max={20}
                  unit="m"
                  value={ball[k]}
                  precision={3}
                  onChange={(v) => edit({ target: { ...target, x: ball.x, y: ball.y, [k]: v } })}
                />
              </div>
            ))}
          </div>
          {three ? (
            <div className="row heading-toggle">
              <button
                className="switch"
                role="switch"
                aria-label="Target orientation"
                aria-checked={target.phi !== undefined}
                onClick={() =>
                  edit({
                    target: {
                      ...target,
                      phi:
                        target.phi === undefined
                          ? wrap(tool && goal ? goal.q.reduce((a, b) => a + b, 0) : pose.phi)
                          : undefined,
                    },
                  })
                }
              />
              {tool ? 'Set heading' : 'Heading'}
              {tool && target.phi === undefined && (
                <code className="push">
                  Auto {goal ? fmt(deg(wrap(goal.q.reduce((a, b) => a + b, 0))), 1) + '°' : '—'}
                </code>
              )}
              {target.phi !== undefined && (
                <div className="push">
                  <Field
                    label="Target heading"
                    value={deg(target.phi)}
                    onChange={(v) => edit({ target: { ...target, phi: rad(v) } })}
                    unit="°"
                    step={1}
                    precision={1}
                    min={-180}
                    max={180}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="branches">
              {ik.solutions.map((b) => (
                <button
                  key={b.branch}
                  aria-pressed={b === goal}
                  onClick={() => edit({ branch: b.branch })}
                >
                  Elbow {b.branch}
                  <small>{b.q.map((v) => fmt(deg(v), 1) + '°').join(' / ')}</small>
                </button>
              ))}
            </div>
          )}
        </section>
        <section className="solver">
          <h3>
            Inverse kinematics
            <button
              className="icon push"
              aria-label="Solver settings"
              title="Solver settings"
              onClick={() => show('Inverse kinematics')}
            >
              <Settings2 />
            </button>
          </h3>
          <div className="row">
            Solver
            <span className={'push badge ' + (ik.ok ? 'good' : 'bad')}>
              {ik.ok ? <CheckCircle2 /> : <TriangleAlert />}
              {ik.ok ? ik.reason : 'Failed'}
            </span>
          </div>
          {!ik.ok && (
            <p role="alert" className="bad">
              {ik.reason}
            </p>
          )}
          <div className="row">
            {tool ? 'Grasp distance' : 'Target distance'}
            <code className="push">{fmt(error, 4)} m</code>
          </div>
          {!tool && (
            <div className="row">
              Collision
              <span className={'push ' + (hits.length ? 'bad' : 'good')}>
                {hits.length ? hitLabel(hits[0]) : 'Clear'}
              </span>
            </div>
          )}
          <div className="row">
            Joint limits
            <span className={'push ' + (atLimit ? 'warn' : 'good')}>
              {atLimit ? 'At limit' : 'Within limits'}
            </span>
          </div>
          {(singular || goal?.singular) && (
            <p className="warn">Near singularity · {singular ? 'current pose' : 'goal'}</p>
          )}
          {blocked && <p className="bad">Goal intersects an obstacle or another link.</p>}
          <button
            className="flat detail row"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {three ? ik.iterations + ' iterations' : 'Analytical IK'} ·{' '}
            {diag ? 'residual ' + diag.error.toExponential(1) + ' m' : 'no solution'}
            <span className="push">{expanded ? '−' : '+'}</span>
          </button>
          {expanded && diag && (
            <div className="details">
              {goal ? 'Goal' : 'Best attempt'} · {diag.q.map((v) => fmt(deg(v), 2) + '°').join(' / ')}
              {(tool || target.phi !== undefined) && (
                <p>Heading residual {fmt(deg(diag.angleError), 5)}°</p>
              )}
            </div>
          )}
        </section>
      </div>
      <div className="actions">
        {result && result.plan.status !== 'success' && (
          <p className="bad" role="alert">
            {statusText[result.plan.status]}
          </p>
        )}
        <div className="row">
          {tool ? (
            <button onClick={() => show('Gripper settings')}>
              Gripper
              <Settings2 />
            </button>
          ) : (
            <button
              title="Apply the IK solution without planning"
              onClick={() => goal && edit({ start: goal.q })}
              disabled={!goal || blocked}
            >
              Apply IK
              <ArrowRight />
            </button>
          )}
          <button className="primary" onClick={plan} disabled={!goal && !busy}>
            <Route />
            {busy ? 'Cancel' : 'Plan path'}
          </button>
        </div>
        <button className="flat planner-info row" onClick={() => show('Motion planner')}>
          <Settings2 />
          RRT-Connect
          <span className="push">
            {result?.plan.validated ? result.plan.path.length + ' waypoints' : 'Settings'}
          </span>
        </button>
      </div>
      {settings && (
        <Modal title={settings} close={() => show('')}>
          {settings === 'Gripper settings' && tool ? (
            <>
              <p>
                The fingers close to the baseball diameter of 73.2 mm. The tool offset measures from the
                wrist to the centre between the jaws.
              </p>
              {param(
                'Tool offset',
                tool.offset,
                0.11,
                0.3,
                (offset) => edit({ manipulation: { ...tool, offset } }),
                3,
                'm',
              )}
              {param(
                'Open jaw gap',
                tool.openGap,
                0.09,
                0.24,
                (openGap) => edit({ manipulation: { ...tool, openGap } }),
                3,
                'm',
              )}
              <p>
                Closing and opening happen at rest. A rigid attachment carries the ball until release.
                Drag the ball to start from another location.
              </p>
            </>
          ) : settings === 'Diagnostics' ? (
            <>
              <h3>Current configuration</h3>
              <p>
                {poseOk ? 'Within bounds, no contact.' : hits.map(hitLabel).join(', ')}{' '}
                {singular ? 'Near singularity.' : ''}
              </p>
              {q.map((v, i) => (
                <div className="param" key={i}>
                  Joint {i + 1}
                  <code>{fmt(v, 6)} rad</code>
                </div>
              ))}
              <p>
                {tool ? 'Grasp centre to ball' : 'Tip distance to target'} {fmt(error, 6)} m. The solver
                residual measures the candidate goal separately.
              </p>
              <h3>IK result</h3>
              <p>
                {ik.reason} · {three ? ik.iterations + ' iterations' : 'closed form'}
              </p>
              {diag && (
                <p>
                  {ik.ok ? 'Solution' : 'Best attempt'} · {diag.q.map((v) => fmt(v, 5)).join(', ')} rad
                  <br />
                  Position error {diag.error.toExponential(4)} m<br />
                  {three && (tool || target.phi !== undefined)
                    ? 'Heading error ' + diag.angleError.toExponential(4) + ' rad'
                    : ''}
                </p>
              )}
            </>
          ) : settings === 'Inverse kinematics' ? (
            three ? (
              <>
                <p>
                  Damped least squares with bounded joint updates. The same numerical tolerance applies
                  to position in metres and optional heading in radians.
                </p>
                {param('Maximum iterations', solver.iterations, 1, 1000, (iterations) =>
                  edit({ solver: { ...solver, iterations } }),
                )}
                {param(
                  'Tolerance',
                  solver.tolerance,
                  1e-7,
                  0.01,
                  (tolerance) => edit({ solver: { ...solver, tolerance } }),
                  7,
                )}
                {param(
                  'Damping',
                  solver.damping,
                  0.0001,
                  1,
                  (damping) => edit({ solver: { ...solver, damping } }),
                  4,
                )}
                {param(
                  'Maximum update',
                  deg(solver.step),
                  0.1,
                  60,
                  (v) => edit({ solver: { ...solver, step: rad(v) } }),
                  1,
                  '°',
                )}
              </>
            ) : (
              <p>
                2R uses the analytical position solution. Choose one of the available branches under
                Target pose. Only distinct solutions within limits appear.
              </p>
            )
          ) : (
            <>
              <h3>RRT-Connect</h3>
              {tool && (
                <p>
                  Approach checks the stationary ball. Carry checks the attached ball. Both legs and
                  both jaw strokes must pass.{' '}
                  {result && !result.plan.validated ? 'Stopped at ' + result.stage + '.' : ''}
                </p>
              )}
              {result && (
                <div className="summary">
                  {statusText[result.plan.status]} · {result.plan.iterations} iterations ·{' '}
                  {fmt(result.ms)} ms
                  {result.plan.validated && (
                    <p>
                      {result.plan.path.length} waypoints · {fmt(result.plan.length, 4)} rad
                      <br />
                      Smoothing{' '}
                      {result.plan.shortened
                        ? 'shortened the path'
                        : planner.smoothing
                          ? 'made no change'
                          : 'off'}{' '}
                      · all edges validated
                    </p>
                  )}
                </div>
              )}
              <p>
                Zero search iterations means the direct edge passed. This planner searches for feasible
                paths with no optimality guarantee.
              </p>
              {param('Search budget', planner.iterations, 1, 10000, (iterations) =>
                edit({ planner: { ...planner, iterations } }),
              )}
              {param(
                'Extension step',
                deg(planner.step),
                1,
                60,
                (v) => edit({ planner: { ...planner, step: rad(v) } }),
                2,
                '°',
              )}
              {param(
                'Check resolution',
                deg(planner.resolution),
                0.25,
                10,
                (v) => edit({ planner: { ...planner, resolution: rad(v) } }),
                2,
                '°',
              )}
              {param('Random seed', planner.seed, 0, 4294967295, (seed) =>
                edit({ planner: { ...planner, seed } }),
              )}
              {param('Smoothing attempts', planner.smoothing, 0, 1000, (smoothing) =>
                edit({ planner: { ...planner, smoothing } }),
              )}
              <button
                className="primary"
                disabled={!goal || busy}
                onClick={() => {
                  show('')
                  plan()
                }}
              >
                Plan path
              </button>
            </>
          )}
        </Modal>
      )}
    </aside>
  )
}

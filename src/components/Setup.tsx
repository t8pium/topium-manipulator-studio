import { useState } from 'react'
import {
  SlidersHorizontal,
  Settings2,
  Trash2,
  Box,
  Plus,
  Circle,
  Square,
  Scan,
  Shapes,
} from 'lucide-react'
import { type Scenario, type Obstacle, clamp, deg, rad } from '../engine/types'
import { changeModel } from '../engine/scenarios'
import { Field, Range, Modal, colors, fmt } from './Controls'
export type Patch = (changes: Partial<Scenario>) => void
export function ArmIcon({ n }: { n: number }) {
  const d = n === 2 ? 'M4 19L10 5L22 12' : 'M4 19L9 5L17 9L21 16'
  return (
    <svg width="25" height="23" viewBox="0 0 26 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d={d} />
      <path d="M1 22H8" />
      {(n === 2
        ? [
            [4, 19],
            [10, 5],
            [22, 12],
          ]
        : [
            [4, 19],
            [9, 5],
            [17, 9],
            [21, 16],
          ]
      ).map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.2" fill="var(--panel)" />
      ))}
    </svg>
  )
}
interface Props {
  s: Scenario
  q: number[]
  edit: Patch
  display: Patch
  openObjects: () => void
}
export function Setup({ s, q, edit, display, openObjects }: Props) {
  const [modal, setModal] = useState('')
  const { robot } = s
  function adjust(i: number, change: Partial<Scenario['robot'][number]>) {
    const next = robot.map((j, k) => (i === k ? { ...j, ...change } : j))
    edit({ robot: next, start: s.start.map((v, k) => clamp(v, next[k].min, next[k].max)) })
  }
  return (
    <aside className="setup">
      <div className="heading">
        <SlidersHorizontal />
        Robot setup
        <button
          aria-label="Joint limits and thickness"
          title="Joint limits and thickness"
          className="icon push"
          onClick={() => setModal('Joint limits')}
        >
          <Settings2 />
        </button>
      </div>
      <div className="setup-body">
        <div className="models">
          {[2, 3].map((n) => (
            <button
              key={n}
              aria-pressed={robot.length === n}
              onClick={() => {
                if (robot.length !== n) edit(changeModel(s, n))
              }}
            >
              <ArmIcon n={n} />
              {n}R <span>Planar</span>
            </button>
          ))}
        </div>
        <section className="joints">
          <h3>Joint angles</h3>
          {robot.map((j, i) => {
            const update = (v: number) =>
              edit({ start: q.map((z, k) => (i === k ? clamp(rad(v), j.min, j.max) : z)) })
            return (
              <div className="joint" key={i}>
                <div className="row">
                  <i className="dot" style={{ background: colors[i] }} />
                  Joint {i + 1}
                  <div className="push">
                    <Field
                      label={'Joint ' + (i + 1) + ' angle'}
                      min={deg(j.min)}
                      max={deg(j.max)}
                      value={deg(q[i])}
                      onChange={update}
                      precision={1}
                      step={1}
                      unit="°"
                    />
                  </div>
                </div>
                <Range
                  label={'Joint ' + (i + 1) + ' slider'}
                  min={deg(j.min)}
                  max={deg(j.max)}
                  value={deg(q[i])}
                  color={colors[i]}
                  step={0.1}
                  onChange={update}
                />
                <div className="bounds">
                  <span>{+fmt(deg(j.min), 2)}°</span>
                  <span>{+fmt(deg(j.max), 2)}°</span>
                </div>
              </div>
            )
          })}
        </section>
        <section>
          <h3>Link lengths</h3>
          <div className="links">
            {robot.map((j, i) => (
              <div key={i}>
                <span>L{i + 1}</span>
                <Field
                  label={'Link ' + (i + 1) + ' length'}
                  value={j.length}
                  onChange={(v) => adjust(i, { length: v })}
                  min={0.1}
                  max={3}
                  unit="m"
                />
              </div>
            ))}
          </div>
        </section>
        <section className="environment">
          <h3>Environment</h3>
          <div className="row">
            <Scan />
            Workspace
            <button
              className="icon push"
              aria-label="Sampling density"
              title="Sampling density"
              onClick={() => setModal('Workspace sampling')}
            >
              <Settings2 />
            </button>
            <button
              role="switch"
              aria-checked={s.workspace}
              aria-label="Show workspace"
              className="switch"
              onClick={() => display({ workspace: !s.workspace })}
            />
          </div>
          <button className="flat row" onClick={openObjects}>
            <Shapes />
            Obstacles <small>{s.obstacles.length}</small>
            <Plus className="push" />
          </button>
        </section>
      </div>
      {modal && (
        <Modal title={modal} close={() => setModal('')}>
          {modal === 'Joint limits' ? (
            <>
              <p>
                Angles are relative to the previous link. Tightening a limit moves the start inside the
                new range.
              </p>
              <div className="limits">
                <b>Joint</b>
                <b>Min (°)</b>
                <b>Max (°)</b>
                {robot.map((j, i) => (
                  <div className="contents" key={i}>
                    <span>J{i + 1}</span>
                    <Field
                      label={'Minimum ' + (i + 1)}
                      value={deg(j.min)}
                      min={-180}
                      max={deg(j.max) - 1}
                      step={1}
                      precision={1}
                      onChange={(v) => adjust(i, { min: rad(v) })}
                    />
                    <Field
                      label={'Maximum ' + (i + 1)}
                      value={deg(j.max)}
                      min={deg(j.min) + 1}
                      max={180}
                      step={1}
                      precision={1}
                      onChange={(v) => adjust(i, { max: rad(v) })}
                    />
                  </div>
                ))}
              </div>
              <div className="param">
                Link thickness
                <Field
                  label="Link thickness"
                  value={s.thickness}
                  min={0.01}
                  max={0.3}
                  precision={3}
                  unit="m"
                  onChange={(thickness) => edit({ thickness })}
                />
              </div>
            </>
          ) : (
            <>
              <p>
                Numerical approximation of reachable tip positions using joint limits only. Unmarked
                regions may also be reachable. Obstacles and self-contact are ignored.
              </p>
              <div className="param">
                Sample count
                <Field
                  label="Sample count"
                  value={s.density}
                  min={500}
                  max={50000}
                  step={500}
                  precision={0}
                  integer
                  onChange={(density) => display({ density })}
                />
              </div>
              <button
                className="primary"
                onClick={() => {
                  display({ workspace: true })
                  setModal('')
                }}
              >
                Show samples
              </button>
            </>
          )}
        </Modal>
      )}
    </aside>
  )
}
export function Objects({
  s,
  edit,
  close,
  place,
}: {
  s: Scenario
  edit: Patch
  close: () => void
  place: (shape: Obstacle['shape']) => void
}) {
  const { obstacles } = s
  return (
    <Modal title="Obstacles" close={close}>
      <p>
        Choose a shape, then click the canvas to place its centre. Press Enter instead to place it at
        the target. Drag it to move or edit dimensions below. All values are in metres.
      </p>
      <div className="row">
        <button disabled={obstacles.length >= 24} onClick={() => place('circle')}>
          <Circle />
          Add circle
        </button>
        <button disabled={obstacles.length >= 24} onClick={() => place('box')}>
          <Square />
          Add rectangle
        </button>
      </div>
      {!obstacles.length && <p>No obstacles in this scene.</p>}
      {obstacles.map((o, i) => {
        const entries = Object.entries(o).filter(([k]) => k !== 'shape') as [string, number][]
        return (
          <section key={i}>
            <div className="row">
              <Box />
              Obstacle {i + 1} · {o.shape === 'circle' ? 'Circle' : 'Rectangle'}
              <button
                aria-label={'Delete obstacle ' + (i + 1)}
                className="icon push"
                onClick={() => edit({ obstacles: obstacles.filter((_, j) => i !== j) })}
              >
                <Trash2 />
              </button>
            </div>
            <div className="dimensions">
              {entries.map(([k, v]) => {
                const pos = k === 'x' || k === 'y',
                  r = k === 'radius'
                return (
                  <div key={k}>
                    {k}
                    <Field
                      label={k + ' ' + (i + 1)}
                      value={v}
                      min={pos ? -20 : r ? 0.01 : 0.02}
                      max={pos ? 20 : r ? 5 : 10}
                      onChange={(value) =>
                        edit({
                          obstacles: obstacles.map((obj, j) =>
                            j === i ? { ...obj, [k]: value } : obj,
                          ),
                        })
                      }
                    />
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </Modal>
  )
}

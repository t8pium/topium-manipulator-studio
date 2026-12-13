import { useState, useRef, useEffect, type ReactNode, type CSSProperties } from 'react'
import { X, ChevronDown } from 'lucide-react'
import { clamp } from '../engine/types'

export const colors = ['var(--gold)', 'var(--aqua)', 'var(--purple)']
export const fmt = (v: number, places = 2) =>
  (Math.abs(v) < 0.5 * 10 ** -places ? 0 : v).toFixed(places)
export function Field({
  label,
  value,
  onChange,
  min,
  max,
  unit = '',
  precision = 2,
  step = 0.01,
  integer = false,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  unit?: string
  precision?: number
  step?: number
  integer?: boolean
}) {
  const [draft, setDraft] = useState<string>()
  const bad =
    draft !== undefined &&
    (!draft.trim() ||
      !Number.isFinite(Number(draft)) ||
      +draft < min - 1e-10 ||
      +draft > max + 1e-10 ||
      (integer && !Number.isInteger(+draft)))
  function commit() {
    if (draft !== undefined && !bad) onChange(clamp(Number(draft), min, max))
    setDraft(undefined)
  }
  return (
    <label
      className={'field' + (bad ? ' invalid' : '')}
      title={label + ' (' + Number(min.toFixed(6)) + ' to ' + Number(max.toFixed(6)) + ')'}
    >
      <input
        aria-label={label}
        type="number"
        value={draft ?? fmt(value, precision)}
        min={min}
        max={max}
        step={step}
        aria-invalid={bad}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            setDraft(undefined)
            e.stopPropagation()
          }
        }}
      />
      {unit && <span>{unit}</span>}
    </label>
  )
}
export function Range({
  label,
  value,
  min,
  max,
  step,
  onChange,
  color = colors[0],
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (x: number) => void
  color?: string
}) {
  return (
    <input
      className="range"
      aria-label={label}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(+e.target.value)}
      style={
        { '--progress': ((value - min) / (max - min)) * 100 + '%', '--track': color } as CSSProperties
      }
    />
  )
}
export function Tabs({
  labels,
  active,
  select,
}: {
  labels: string[]
  active: number
  select: (i: number) => void
}) {
  return (
    <div className="tabs">
      {labels.map((label, i) => (
        <button key={label} aria-pressed={i === active} onClick={() => select(i)}>
          {label}
        </button>
      ))}
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="heading">
          {title}
          <button className="icon push" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  )
}
export function Select({
  value,
  label,
  onChange,
  items,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  items: string[]
}) {
  return (
    <label className="select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {items.map((i) => (
          <option key={i}>{i}</option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  )
}

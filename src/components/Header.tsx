import { useState, useRef } from 'react'
import {
  Layers3,
  ChevronDown,
  RotateCcw,
  Sun,
  Moon,
  Download,
  Upload,
  Save,
  Trash2,
  FolderOpen,
  HelpCircle,
  Check,
  FileJson,
  FileSpreadsheet,
} from 'lucide-react'
import { type Scenario } from '../engine/types'
import { csv, examples, parseScenario } from '../engine/scenarios'
import { type Motion } from '../engine/trajectory'
import { Modal } from './Controls'

function download(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2500)
}
const key = 'topium.scenarios.v1'
function saved() {
  const list = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(list)) throw Error()
  return list.map((v) => parseScenario(JSON.stringify(v)))
}
interface Props {
  s: Scenario
  recorded: Scenario
  m?: Motion
  load: (s: Scenario) => void
  reset: () => void
  theme: () => void
  light: boolean
  modified: boolean
}
export function Header({ s, recorded, m, load, reset, theme, light, modified }: Props) {
  const [panel, setPanel] = useState(''),
    [message, setMessage] = useState(''),
    [name, setName] = useState(''),
    [list, setList] = useState<Scenario[]>([])
  const file = useRef<HTMLInputElement>(null)
  function open(title: string) {
    setPanel(title)
    setMessage('')
    setName(s.name)
    if (title === 'Scenarios')
      try {
        setList(saved())
      } catch {
        setMessage('Browser storage unavailable. Use JSON to save or load.')
      }
  }
  function write(next: Scenario[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setList(next)
      setMessage('Updated saved scenarios on this device.')
    } catch {
      setMessage('Could not save locally. Export a JSON copy.')
    }
  }
  function select(next: Scenario) {
    load(next)
    setPanel('')
  }
  async function read(f: File) {
    try {
      if (f.size > 100000) throw Error('File too large')
      select(parseScenario(await f.text()))
    } catch (e) {
      setMessage(
        'Import rejected. ' + (e instanceof SyntaxError ? 'Invalid JSON.' : (e as Error).message),
      )
    }
  }
  const slug = s.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'topium'
  return (
    <header>
      <div className="brand">
        <svg viewBox="0 0 38 32" aria-hidden="true">
          <path
            fill="currentColor"
            d="M1 2H37L32.5 9.5H5.5ZM7 12.5H30.8L26.5 20H21L15 30H6L12 20H11Z"
          />
        </svg>
        TOPIUM
      </div>
      <div className="product">Manipulator Studio</div>
      <button
        className="preset"
        title="Scenarios and saved files"
        aria-label="Scenarios"
        onClick={() => open('Scenarios')}
      >
        <Layers3 />
        <span>
          {s.name}
          {modified ? ' *' : ''}
        </span>
        <ChevronDown />
      </button>
      <div className="header-tools">
        <button
          className="icon help"
          title="Quick guide"
          aria-label="Quick guide"
          onClick={() => open('Quick guide')}
        >
          <HelpCircle />
        </button>
        <button className="icon" title="Toggle theme" aria-label="Toggle theme" onClick={theme}>
          {light ? <Moon /> : <Sun />}
        </button>
        <button className="reset" aria-label="Reset scenario" title="Reset scenario" onClick={reset}>
          <RotateCcw />
          <span>Reset</span>
        </button>
        <button className="export" aria-label="Export" title="Export" onClick={() => open('Export')}>
          <Download />
          <span>Export</span>
          <ChevronDown />
        </button>
      </div>
      {panel && (
        <Modal title={panel} close={() => setPanel('')}>
          {panel === 'Scenarios' ? (
            <>
              <div className="row save">
                <input
                  aria-label="Scenario name"
                  value={name}
                  maxLength={64}
                  onChange={(e) => setName(e.target.value)}
                />
                <button
                  disabled={!name.trim() || list.some((item) => item.name === name.trim())}
                  onClick={() => write([...list, { ...s, name: name.trim() }])}
                >
                  <Save />
                  Save copy
                </button>
              </div>
              <button className="wide" onClick={() => file.current?.click()}>
                <Upload />
                Import scenario JSON
              </button>
              <input
                type="file"
                hidden
                ref={file}
                accept=".json,application/json"
                aria-label="Import JSON file"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void read(f)
                  e.target.value = ''
                }}
              />
              {message && <p role="status">{message}</p>}
              {list.length > 0 && <h3>On this device</h3>}
              {list.map((item, i) => (
                <div className="row" key={i}>
                  <button className="flat item" onClick={() => select(item)}>
                    <FolderOpen />
                    {item.name}
                  </button>
                  <button
                    className="icon"
                    aria-label={'Delete saved ' + item.name}
                    onClick={() => write(list.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <h3>Examples</h3>
              {examples.map((item) => (
                <button key={item.name} className="flat item" onClick={() => select(item)}>
                  <code>{item.robot.length}R</code>
                  {item.name}
                  {item.name === s.name && <Check className="push" />}
                </button>
              ))}
            </>
          ) : panel === 'Export' ? (
            <>
              <p>
                Scenario files contain editable inputs. Motion data uses seconds, radians and metres at{' '}
                {s.hz} Hz.
              </p>
              <button
                className="wide"
                onClick={() => download(slug + '.json', JSON.stringify(s, null, 2), 'application/json')}
              >
                <FileJson />
                Scenario JSON
              </button>
              <button
                className="wide"
                disabled={!m}
                onClick={() => m && download(slug + '-trajectory.csv', csv(m.frames), 'text/csv')}
              >
                <FileSpreadsheet />
                Trajectory CSV
              </button>
              <button
                className="wide"
                disabled={!m}
                onClick={() =>
                  m &&
                  download(
                    slug + '-trajectory.json',
                    JSON.stringify({
                      version: recorded.version,
                      units: {
                        t: 's',
                        q: 'rad',
                        v: 'rad/s',
                        a: 'rad/s²',
                        x: 'm',
                        y: 'm',
                        phi: 'rad',
                        ...(m.task ? { ball: 'm', gap: 'm', rotation: 'rad' } : {}),
                      },
                      scenario: recorded,
                      ...m,
                    }),
                    'application/json',
                  )
                }
              >
                <FileJson />
                Trajectory JSON
              </button>
              {!m && <p>Plan a valid path first to export motion.</p>}
            </>
          ) : (
            <>
              <h3>Planar kinematics</h3>
              <p>
                Press Play for a working example. Select the scenario name for saved scenes, JSON import
                and ten demonstrations. An asterisk marks edited inputs.
              </p>
              <p>
                In Pick and place, drag the baseball or edit X and Y to replan. Press Play to grasp it
                and bring it home. Play again uses the released ball. Rewind reviews the recorded
                motion. Reset restores the original example.
              </p>
              <p>
                In point mode, use the joint sliders or drag the target. Apply IK jumps to a reachable
                goal. Plan path checks the intervening motion and creates a new timeline. Change a
                planning input to clear the old path.
              </p>
              <p>
                Drag empty space to pan, scroll to zoom or use the view buttons. Add a shape from the
                toolbar, then click to place it. Edit sizes or remove shapes under Obstacles.
              </p>
              <p>
                The dashed path follows the grasp centre in Pick and place and the tip in point mode.
                Pick and place checks the jaw capsules and ball. Bearing details are illustrative.
                Select Collision geometry in the toolbar to inspect the exact link capsules. Sampled
                workspaces ignore collisions.
              </p>
              <p>
                Charts and exports describe kinematics only. Jaw motion is prescribed. No contact force,
                torque or load dynamics are simulated.
              </p>
            </>
          )}
        </Modal>
      )}
    </header>
  )
}

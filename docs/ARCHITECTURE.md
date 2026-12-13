# Architecture and data contracts

## Components

`src/main.tsx` mounts React and imports local styles. `App.tsx` owns the editable scenario, last loaded source, active tool, planner result, worker handle and playback state. Each input panel receives a typed subset of state and callbacks. There is no global store and no server.

- **Header** handles examples, user copies, import, export, reset, theme and help. Files are read as text. Downloads use a local Blob URL that is revoked after the click.
- **Setup** edits joint angles, dimensions, limits, capsule thickness, workspace settings and obstacles. Changing a limit projects an out-of-range initial joint to the nearest stop.
- **Canvas** converts metres to SVG pixels using a uniform scale. It flips the vertical axis exactly once. Pointer capture retains the drag outside the original shape. A ResizeObserver updates the viewport. Fit scene bounds physical links, the ball and jaw envelope, obstacles and samples along planned edges. Workspace mode includes the full tool reach and any outlying ball or obstacle. Grid spacing is selected in metres from a rounded progression.
- **Arm** draws the illustrative body and bearing colours. The optional Collision geometry overlay replaces it with the exact round-ended segments used in computation. Adjacent joints are allowed to meet.
- **Inspector** separates the current pose and contact state from the target solve. The 2R branch buttons and 3R heading controls request a fresh task. Plan path starts a new search. No IK control bypasses validation.
- **Timeline** draws each channel against the same time axis, maps pointer locations to seconds and supports scrubbing. Tool XY uses the gripper centre throughout. Its legend shows the live value on wide screens. Hover reads a sample, while playback evaluates the underlying polynomial.
- **Controls** centralizes fields, slider tracks, tabs and native dialogs. Numeric edits use a temporary string until blur or Enter. Only finite values within bounds are accepted.

## Engine modules

| Module | Main entry points | Contract |
| --- | --- | --- |
| `types.ts` | `Scenario`, `World`, `Robot`, `Point`, `randomSource` | Domain types, units, interval checks and seeded numbers |
| `kinematics.ts` | `forward`, `jacobian`, `nearSingular`, `workspace` | General serial-chain geometry and sampling |
| `inverse.ts` | `analytical`, `numerical` | Return status, solutions, residuals, warnings and iteration count. Failed results have no selectable solution. |
| `geometry.ts` | `collision`, `edgeFree` | Return contacts with link and obstacle indices or conservatively validate one motion edge. Internal indices start at zero. |
| `gripper.ts` | `centre`, `wristGoal`, `jaws`, `payload` | Shared tool transforms and metre-space geometry used for rendering and planning |
| `manipulation.ts` | `graspIK`, `manipulationPlan` | Solve a bounded 2R or 3R grasp, check jaw strokes and plan two different collision worlds |
| `planner.ts` | `rrtConnect` | Search on bounded coordinates, shortcut and validate. Report a typed failure or validated path. |
| `trajectory.ts` | `trajectory`, `evaluate` | Validate waypoints and edges, allocate knots, sample frames and evaluate any playback time. |
| `scenarios.ts` | `examples`, `solve`, `parseScenario`, `csv` | Input boundary, demos, branch choice and data serialization |
| `run.ts` | `compute`, `run`, `afterRelease` | Coordinate planning and timing. Wall-clock milliseconds are measured outside the deterministic planner. |

## Planning and lifecycle

Initial load, preset selection, saved copies, imports, model changes and reset all send a structured scenario to the bundled worker. It computes IK, plans the two paths, checks the strokes and returns the sampled task plus diagnostics for a subsequent pickup at home. No IK or tree search runs in the React render path. Edits invalidate the recording immediately and debounce a new job by 240 ms. Branch selection and an explicit plan start immediately. The job generation changes synchronously with the input. Effect cleanup clears the timer and terminates the worker. Late messages cannot replace a newer result.

The loaded baseline and live scene change model independently. Each preset includes an `alternate` arm. Switching swaps the active arm and alternate, retaining joint limits, lengths, home and any 3R heading in the appropriate record. The ball coordinates stay fixed when switching. Switching during carry detaches at the displayed position and discards the old timeline. The other scene settings remain shared. For single-model files the first switch takes the first two joints or adds a 0.5 m third link at zero. Reset restores the baseline in the selected model. Choosing a different example loads its native model.

Each successful plan passes a second check while constructing the trajectory. A failed plan contains no frames. Changing geometry, IK settings, targets or planner settings clears prior playback. Changing duration or sample rate resamples the validated path. Camera and workspace-only changes preserve it. Each rendered time advances by elapsed animation-frame time times the playback multiplier, capped at the duration. Scrubbing pauses the clock. Rewind restores time zero. Only a task with explicit handling data can be played or exported.

## Scenario version 2

The root is an object with the following required members. JSON uses SI units and radians. Display degrees stay in the UI. The parser constructs fresh records from approved fields and rejects invalid shapes, bounds, non-finite numbers and unknown versions. File import is capped at 100,000 bytes.

| Field | Meaning and bounds |
| --- | --- |
| `version`, `name` | Integer 2 and a nonblank name up to 64 characters |
| `robot`, `start` | Two or three records with `length` in [0.1, 3] m, `min` and `max` within ±π and separated by at least 1°. One in-range initial angle per record. |
| `target`, `branch` | `x` and `y` within ±20 m. Optional `phi` in ±π for 3R. Branch is `up` or `down`. |
| `thickness`, `obstacles` | [0.01, 0.3] m diameter. Up to 24 shapes with centre coordinates within ±20 m. A `circle` has radius [0.01, 5] m. A `box` has full width and height [0.02, 10] m. |
| `solver` | 1–1,000 iterations, tolerance [1e-7, 0.01], damping [0.0001, 1], step equivalent to 0.1–60°. |
| `planner` | 1–10,000 iterations, 1–60° step, 0.25–10° resolution, unsigned 32-bit seed and 0–1,000 smoothing attempts. |
| `duration`, `hz` | [0.1, 60] s and integer 1–240 Hz |
| `workspace`, `density` | Boolean visibility and 500–50,000 integer samples |
| `manipulation` | Required baseball and tool geometry, detailed below |
| `alternate` | Optional opposite model with the same `robot` and `start` checks. Optional `heading` within ±π for a stored 3R arm only. |

Use **Export → Scenario JSON** to obtain a complete working example. User copies are versioned scenes held in `localStorage` under `topium.scenarios.v2`. Scenario data does not contain camera state, selected chart, playback clock, executable expressions or trusted solver output.

## File and saved-scene migration

A v1 file is input only. Validate every legacy field, retain the original world XY as the baseball centre, preserve the optional 3R heading and assign the standard gripper below. Do not shift, clamp or solve away an infeasible pickup. A migration notice prompts the user to recheck reach and clearance. Existing single-arm v2 files remain valid. Both joint counts now share the same v2 semantics.

Opening Scenarios reads the new storage key first. When absent, it reads `topium.scenarios.v1`, validates each entry and writes a converted copy under the new key. The old key stays intact. Invalid entries prevent a partial rewrite while keeping valid siblings available. A storage failure is reported and the original list is left in place. Export JSON to move scenes across browser origins.

This fragment shows the standard tool.

```json
{
  "version": 2,
  "target": { "x": 0.65, "y": 2.21 },
  "manipulation": {
    "kind": "baseball", "radius": 0.0366, "offset": 0.14,
    "openGap": 0.14, "closedGap": 0.0732
  }
}
```

Offset must be 0.11–0.30 m and open gap 0.09–0.24 m. Radius and contact gap are fixed. A v1 file with conflicting manipulation fields, a 2R heading or an invalid alternate arm is rejected.

The recorded task stores the original ball and release coordinates separately. At release a scenario save, edit or new run uses the actual release centre and the home elbow in 2R or an automatic heading in 3R. The motion export keeps the original inputs. Seeking explicitly reviews the selected instant. Retiming scales the knots without reconstructing a path through the wrong collision world.

## Motion output

Trajectory JSON includes version, units, scenario, path, knots, duration and frames. A frame contains `t`, arrays `q`, `v`, `a` and scalars `x`, `y`, `phi`. CSV stores a flat row per frame with time, all positions, all velocities, all accelerations and then wrist pose and handling values. The 2R header is

```csv
time_s,j1_rad,j2_rad,j1_rad_s,j2_rad_s,j1_rad_s2,j2_rad_s2,x_m,y_m,phi_rad,object_x_m,object_y_m,jaw_gap_m,holding,gripper_state,phase
```

The 3R file adds the third joint to each group. The pose fields always describe the wrist. Tool XY adds the offset to the wrist position in the direction of `phi`. Holding is 0 or 1. JSON frames include the same information in `handling` with seam rotation in radians. The trajectory JSON is an analysis export. Import accepts editable scenario JSON only. No server synchronization is performed.

## Build boundary

Vite bundles the planner as an inline worker. A normal static build keeps the JS, fonts and stylesheet as separate files under the repository subpath. The optional packaging script reads the built entry, inlines those assets and embeds notices. It fails if the expected entry or local asset path is absent. The standalone edition therefore uses the same simulator code as Pages.

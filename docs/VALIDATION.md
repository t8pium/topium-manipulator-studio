# Validation report · v1.1.0 · 14 December 2026

## Reproduction

On Linux with Node 24.24.0, npm 11.21.3 and headless Chromium 143 supplied via `CHROMIUM_PATH`, a clean run of the following commands succeeded. The Pages workflow installs its own Playwright Chromium on GitHub runners.

```sh
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run portable
npm run test:e2e
npm run test:offline
```

| Check | Observed result |
| --- | --- |
| Vitest | 90 passed across six files. The v1 point fixture retains the original pose, 13-column CSV and malformed-input assertions. |
| Playwright | 14 passed, including desktop 1440 × 900 and phone 390 × 844 negative-X drags and full playback. Tests read rendered SVG transforms, compare clearance to link capsules, measure finger gaps and check the fixed base, all three joint changes, attachment, release and repeat run. |
| Standalone | With networking disabled, the default and negative-X tasks completed their checked events. Both the negative-X and legacy detour exports contained 361 data rows. No HTTP requests or browser errors were recorded. |
| Screenshots | `npm run screenshots` captures the standalone app. [Home](screenshots/studio.png), [carrying at 4.0 s](screenshots/carry.png), [negative-X grasp at 3.1 s](screenshots/behind.png), [phone](screenshots/mobile.png), [detour](screenshots/planning.png) and [workspace](screenshots/workspace.png). |

## Measured task results

The six-second example uses 60 Hz, seed 47, link lengths (1.05, 0.95, 0.50) m, 0.14 m offset and home angles (69°, −86°, −43°). Each leg runs a separate collision check. The iteration count covers tree search on the returned legs. A direct validated edge needs zero search iterations.

| Ball centre in metres | Grasp angles in degrees | Search iterations | Joint path length | Wrist position residual |
| --- | --- | ---: | ---: | ---: |
| (0.65, 2.21) | (105.460, −67.527, 35.678) | 0 | 3.436323 rad | 1.12 × 10⁻¹² m |
| (−1.40, 1.30) | (89.962, 101.298, −54.138) | 2 | 7.059253 rad | 5.62 × 10⁻¹² m |

Both tasks finished at the exact home joint vector with open fingers and a detached ball at (1.604775865, 0.148250070) m. The test suite inspects 1,001 times per task in addition to the planner's continuous checks. It also tests a blocked release, incidental finger contact, an obstruction strictly inside a jaw stroke, a folded arm colliding only with its payload, sub-resolution circle and rectangle crossings, unreachable headings, retiming, invalid input, stale worker cancellation and v2 persistence.

The original IO assertions initially reported three differences because the default scene now returns home, version 2 is valid for manipulation and CSV adds six columns. The v1 fixture exercises the old contract explicitly. Separate v2 tests verify the task and all 19 columns. A folded-arm test was corrected to use (0°, 140°, 130°) so the ball intersects link 1 while the bare arm clears it.

This evidence covers Chromium and emulated viewport sizes. No physical phone, force model, actuator or hardware safety testing is implied. Finite grasp searches can miss solutions. The history below records the original release and its earlier publication status.

---

# Validation report · 13 December 2026

## Scope and reproducibility

Local review build 1.0.0. Linux, Node 24.24.0, npm 11.21.3, TypeScript 5.9.3, Vite 7.3.8, Vitest 4.1.12, Playwright 1.66.0 and headless Chromium 143.0.7499.0. The browser was supplied separately via `CHROMIUM_PATH` because the environment's system launcher had no backing executable. The executable is not distributed with the project.

| Check | Observed outcome |
| --- | --- |
| Locked install | `npm ci` succeeded |
| Format and lint | Prettier and ESLint passed |
| Strict type check | `tsc --noEmit` passed |
| Engine and component tests | 64 passed in five files |
| Production application | Vite build succeeded with repository-prefixed asset references |
| Browser | 10 Playwright tests passed against Vite preview under `/topium-manipulator-studio/` |
| Standalone file | Launched via a local file URL in an offline context. Replanning, playback and a 361-row CSV export passed with no HTTP requests or browser errors. |
| Visual inspection | Desktop dark mode, light workspace, obstacle demonstration and the phone layout inspected. Captures are in [screenshots](screenshots/). |
| Remote execution | No remote configured. GitHub-hosted Actions and a live Pages deployment were not executed. |

Use the commands in the [README](../README.md) in order. Browser tests collect uncaught page errors, console errors and failed HTTP responses. The suite fails if those lists are non-empty. Playwright uses the actual production bundle on port 4173. The standalone check uses a separate offline context. No browser installation is necessary to use the app in an existing modern browser.

## Tests and numerical criteria

| File | Cases | What was checked |
| --- | ---: | --- |
| `tests/kinematics.test.ts` | 17 | Known FK values, elbow branches, singularities and joint limits, 100 unequal-link round trips, optional heading, unreachable poses, numerical Jacobian and workspace ranges |
| `tests/motion.test.ts` | 17 | Circle and rectangle crossing, tangency and misses, segment degeneracy, corners, thickness, self-contact, planning failures and repeats, derivative tests and knot behavior |
| `tests/io.test.ts` | 20 | All ten preset round trips and expected outcomes, invalid inputs, CSV columns, units and sample values |
| `tests/studio.test.tsx` | 4 | React events for arm changes, IK choice, numeric bounds, sampled workspace, reset and failure states |
| `tests/regression.test.ts` | 6 | 60 additional 3R solves, small solver steps, bad numeric parameters, a self-contact between clear endpoints, the demo detour and low-frequency playback |
| `e2e/studio.spec.ts` | 10 | Asset paths, theme, keyboard controls, slider and target edits, branches, obstacle operations, worker, playback, plots, downloads, import, saved copies, all presets, responsive widths and invalid goal behavior |

### Analytical checks

- With lengths $(1,1)$ m and relative angles $(0,0)$, FK yields $(2,0)$ m. Rotating the shoulder by $90^\circ$ yields $(0,2)$ m. Negative, unequal and three-link cases use 12-place comparisons.
- For target $(1,1)$ m, both 2R branches reproduce the target within $10^{-12}$ m. A round trip over 100 other poses checks the best error against $10^{-10}$ m. The analytical solver's internal verification limit is $10^{-8}$ m.
- Finite differences use $10^{-6}$ rad central perturbations. Maximum permitted absolute error per Jacobian entry is $10^{-8}$, including straight and almost straight starts.
- The numerical test fixtures use $10^{-6}$ m and rad tolerances. The additional 60-pose sweep uses the application default $10^{-4}$ for each. These are test sets, not a guarantee of global convergence.
- Endpoint position and zero derivatives are checked at every knot of a two-segment trajectory, including one-sided evaluations $10^{-7}$ s from the knot. Central differences at four interior times use $10^{-5}$ s spacing and seven-place comparisons. The exact last time is checked when duration times frequency is fractional.

### Planning reproduction

Load **Obstacle avoidance**. Its lengths are 1 m each, thickness 0.09 m, initial angles $(-37,0)^\circ$ and elbow-up goal $(37,-4)^\circ$. The circle is centred at $(1.6,0)$ m with radius 0.2 m. The rectangle is centred at $(0.36,1.32)$ m and measures 0.56 by 0.35 m. With seed 47, 1,800 search iterations available, 12° extension, 3° check resolution and 120 shortcuts, the direct edge failed and the trees connected at iteration 105. Smoothing shortened the path. The result had four waypoints and a joint length of 4.5160 rad rounded to four decimals. A separate dense traversal checked 1,001 interpolation values per segment for contact. This supplements the adaptive edge check.

A different test places an obstacle at $(0.5,0)$ m across the first link's sweep and expects budget exhaustion after 120 iterations. Invalid-start and invalid-goal results are distinct. A 3R test sweeps the last angle from 0° to 165° with the second held at 152°. Both endpoints are clear, but the edge is rejected for self-contact.

### Corrections during verification

An early circular-obstacle preset intersected the arm at its initial pose. The fixture was moved and all examples rerun. The initial desktop layout hid part of an axis label. The label and panel spacing were adjusted. Browser selectors were refined to distinguish a preset from its model badge, a saved item from its delete action and the target centre from its surrounding rings. A small-step test protects uninterrupted solver progress when more than 80 iterations are required.

## Acceptance matrix

| ID | Result | Evidence |
| --- | --- | --- |
| AC-01 | Passed locally | Development launch, production preview and portable file |
| AC-02 | Passed | 2R switching, joints, both branches and apply |
| AC-03 | Passed | 3R edits, heading cases and limits |
| AC-04 | Passed | Known FK cases and inverse round trips |
| AC-05 | Passed | 2R distinct branches, singular and unreachable cases |
| AC-06 | Passed | Damped solve, failure statuses and iteration limits |
| AC-07 | Passed | Sample range test and interactive approximation display |
| AC-08 | Passed | Closed capsule contacts and intervening self-contact |
| AC-09 | Passed | Repeated seed, detour, edge checks and failure modes |
| AC-10 | Passed | Quintic endpoint, derivative, continuity and validity checks |
| AC-11 | Passed | Play, pause, resume, scrub, change rate, end and rewind |
| AC-12 | Passed | Four plot tabs, labelled units, live values and chart seek |
| AC-13 | Passed | Actual downloads, parsed exports, load, rejection and local copies |
| AC-14 | Passed in Chromium | Interactions and horizontal fit at 320, 390, 768, 1024 and 1366 px, plus visual inspection at 1440 and 390 px |
| AC-15 | Passed | Specification, maths, architecture, validation, portfolio text, README, changelog and contribution notes |
| AC-16 | Passed | Type check and production build |
| AC-17 | Prepared and locally verified | Static assets loaded at the repository subpath. Workflow included. Hosted execution is pending owner review. |

## Limits of this evidence

Chromium viewport tests do not substitute for Safari, Firefox or physical-device testing. No hardware or real-time controller was tested. Sampling is approximate. A finite planner can run out of iterations, the conservative edge bound can reject very small clearances, and an IK solver can miss another feasible branch. Results do not establish optimal paths, actuator feasibility or a general solver success probability.

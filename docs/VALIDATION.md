# TOPIUM Manipulator Studio · v1.2.0 validation

[GitHub Pages deployed v1.2.0](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49218580845) after the automated checks passed. The [tagged source](https://github.com/t8pium/topium-manipulator-studio/tree/v1.2.0) matches the deployed revision. The original local test record follows.

## Pre-publication validation

14 December 2026 · Linux · Node 24.24.0 · npm 11.21.3 · Chromium 143.0.7499.0

Local branch `feature/unified-manipulation-v1-2` from [beead67](https://github.com/t8pium/topium-manipulator-studio/commit/beead67f0b5686c40d3f98eb822327f5974f20fe). No remote branch, pull request, deployment or separate portfolio change belongs to this validation.

## Root cause and corrective work

V1.1 allowed a scenario without a gripper. Nine presets constructed that shape. Model switching set version 1, erased the gripper and replaced XY, while Reset retained the previous model. The run, canvas, inspector, timeline and import paths could independently return to the old workflow. Built-in loading also ran the search on the UI thread.

The active type now requires version 2 and baseball geometry. The input boundary converts legacy XY to the ball centre and preserves valid 3R headings. The model switch swaps arm records in both the live scene and reset baseline. The worker receives the entire scenario, including the current ball, and returns a two-leg task or an explicit failure. Diagnostics distinguish an incidental finger contact from an obstacle strike. Tool XY, workspace and route all use the gripper centre. The physical wrist remains separately measurable.

## Results from a clean installation

| Check | Observed result |
| --- | --- |
| `npm ci` | 251 packages installed from the lockfile |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | Passed |
| `npm test` | 135 passed in seven files, 0 failed |
| `npm run build`, `npm run portable` | Both passed. Standalone copies in the root and distribution directory match byte for byte. |
| `npm run test:e2e` | 22 passed, 0 failed, no retries, production preview under `/topium-manipulator-studio/` |
| `npm run test:offline` | Passed on the local file with networking disabled. The check asserted no HTTP requests, page exceptions or console errors. |
| `npm run screenshots` | Repeated the offline checks and wrote ten genuine captures |

The command order is the table order. Supply a compatible Chromium via `CHROMIUM_PATH` or install Playwright Chromium. The local run used the former. The standalone HTML SHA-256 is `3ce43afd4292d5749b46c8184efe395c92e45f2db5f9d0fcc175ce3b5212828d`.

## Scenario matrix

Each successful cell gives **waypoints / tree iterations / joint path length in radians** across approach and loaded return. Counts exclude jaw dwells. Seed 47 and the stored branch were used. The last row is an additional negative-X placement in Pick and place. The first ten rows are the presets.

| Scene | 2R | 3R |
| --- | --- | --- |
| Pick and place | 4 / 0 / 2.4822 | 4 / 0 / 3.4363 |
| Two-link basics | 4 / 0 / 5.1543 | 5 / 69 / 4.1157 |
| Elbow up vs. down | 6 / 52 / 6.1428 | 5 / 61 / 4.9807 |
| Unreachable target | IK failure | IK failure |
| Near singularity | 5 / 41 / 3.8841 | 5 / 6 / 4.2199 |
| Orientation control | 4 / 0 / 2.0025 | 4 / 0 / 5.5991 |
| Workspace analysis | 5 / 44 / 4.0403 | 4 / 445 / 6.4504 |
| Circular obstacle | 6 / 53 / 1.9954 | 7 / 579 / 5.7006 |
| Obstacle avoidance | 9 / 246 / 9.5781 | 10 / 926 / 13.8685 |
| Joint trajectory | 5 / 9 / 2.0999 | 4 / 0 / 3.6509 |
| Behind | 5 / 52 / 3.9469 | 5 / 2 / 7.0593 |

The 18 successful preset/model pairs were checked at 1,001 instants each. Independent endpoint sums, legal joints, stationary approach, attachment, released coordinates, gap, collision and repeated execution were checked in addition to the engine's swept-edge tests. Both obstacle presets rejected a straight loaded joint edge in each model. The two expected failures keep the gripper and ball visible with playback disabled. The ball at (2.80, 1.05) m is about 2.99 m from the base, beyond the 2.14 m and 2.64 m reaches of those variants.

The default 3R configuration and ball at (0.65, 2.21) m were retained. Its 2R counterpart uses 1.21 m and 0.99 m links to provide 2.34 m centre reach and room to approach behind the base. Other built-in 2R arms use 1 m links. The two release positions differ because the home geometry differs.

| Ball XY (m) | Model | Grasp angles (degrees) | Centre residual (m) | Released XY (m) |
| --- | --- | --- | ---: | --- |
| (0.65, 2.21) | 2R | 83.385, −20.249 | 1.11 × 10⁻¹⁶ | (1.514249593, 0.799252290) |
| (0.65, 2.21) | 3R | 105.460, −67.527, 35.678 | 1.12 × 10⁻¹² | (1.604775865, 0.148250070) |
| (−1.40, 1.30) | 2R | 171.027, −70.585 | 3.14 × 10⁻¹⁶ | (1.514249593, 0.799252290) |
| (−1.40, 1.30) | 3R | 89.962, 101.298, −54.138 | 5.61 × 10⁻¹² | (1.604775865, 0.148250070) |

## Regression evidence

- **Engine.** `tests/unified.test.ts` checks both branches, asymmetric offsets, singularities, failed reach, pre-grasp, direct fallback, collision labels, fixed and moving balls, circle and box tunnelling, blocked strokes, fractional durations, model pairs and repeat cycles. The older bare-chain tests still exercise the numerical engine separately.
- **Worker.** `tests/studio.test.tsx` delays responses and delivers them out of order after model changes and cancellation. The active 2R solution survives both late replies.
- **Browser.** Both models run the negative-X drag through real playback at 1440 × 900 and 390 × 844. The tests inspect rendered joints, fixed base, jaw gap, gripper transform, capsule clearance, attachment, release and a second pickup. Controls and horizontal overflow are also checked at widths 320, 768, 1024 and 1366. Tests traverse all 20 preset variants, change geometry, fit the enlarged tool, reset each model, edit during carry, check Tool XY, migrate a mixed save list, protect malformed siblings and export the task.
- **Offline.** The title matches the package version. The 3R negative-X and 2R obstacle runs each exported 361 data rows at 60 Hz over 6 seconds, with 19 and 16 columns respectively. The script also checks the elbow-down grasp, switch, reset, expected reach failure, workspace and phone playback.

## Failures investigated

Initial candidate scenarios had two home collisions and a behind-base 2R insertion near the shoulder stop. The selected variants were rechecked after changing the home poses and link allocation. A roundoff error at full extension created two spurious elbows and tiny repeat motion. Correcting the cosine endpoint fixed both. The direct-fallback test now starts on a valid approach axis. Its original straight edge crossed a finger. Migration checks account for the newly cached alternate arm.

Screen matrices rounded sub-micrometre coordinates. The browser suite now checks both rendered matrices and the original SVG transforms before rasterisation. Branch clicks are scoped to the elbow choices. The plan and cancel controls have separate identities so the asynchronous change in action cannot reuse the button being clicked. Test cases for the retired pose jump now check the actual grasp and return. No tests were disabled.

## Captures and limits

[2R desktop](screenshots/two-link.png) · [3R desktop](screenshots/carry.png) · [2R phone](screenshots/phone-2r.png) · [3R phone](screenshots/phone-3r.png) · [2R full page](screenshots/mobile-2r.png) · [3R full page](screenshots/mobile.png) · [Home](screenshots/studio.png) · [Behind](screenshots/behind.png) · [Obstacle detour](screenshots/planning.png) · [Workspace](screenshots/workspace.png)

This is Chromium viewport coverage. No physical phone, Safari, Firefox, actuator, force, friction, inertia or real-world safety validation was performed. Sampled workspaces ignore obstacles. Finite heading choices, branch selection, joint stops, conservative clearance bounds and search budgets can reject otherwise feasible tasks. See [engineering mathematics](ENGINEERING_MATH.md) and [migration rules](ARCHITECTURE.md).

## Changed files against v1.1.0

`A` added, `M` modified, `D` deleted. The sole deletion is the obsolete v1.0 standalone bundle introduced in [fa6b84f](https://github.com/t8pium/topium-manipulator-studio/commit/fa6b84f396f56f1244e941f07adf7aa850d8899c). The portable output is generated from source.

```text
M	AGENTS.md
M	CHANGELOG.md
M	README.md
D	demo/index.html
M	docs/ARCHITECTURE.md
M	docs/ENGINEERING_MATH.md
M	docs/PORTFOLIO_ENTRY.md
M	docs/PROJECT_SPEC.md
M	docs/VALIDATION.md
M	docs/screenshots/behind.png
M	docs/screenshots/carry.png
A	docs/screenshots/mobile-2r.png
M	docs/screenshots/mobile.png
A	docs/screenshots/phone-2r.png
A	docs/screenshots/phone-3r.png
M	docs/screenshots/planning.png
M	docs/screenshots/studio.png
A	docs/screenshots/two-link.png
M	docs/screenshots/workspace.png
M	e2e/manipulation.spec.ts
M	e2e/studio.spec.ts
M	index.html
M	package-lock.json
M	package.json
M	scripts/offline.mjs
M	src/app/App.tsx
M	src/app/plan.worker.ts
M	src/components/Arm.tsx
M	src/components/Canvas.tsx
M	src/components/Header.tsx
M	src/components/Inspector.tsx
M	src/components/Setup.tsx
M	src/components/Timeline.tsx
M	src/engine/geometry.ts
M	src/engine/gripper.ts
M	src/engine/inverse.ts
M	src/engine/kinematics.ts
M	src/engine/manipulation.ts
M	src/engine/run.ts
M	src/engine/scenarios.ts
M	src/engine/trajectory.ts
M	src/engine/types.ts
M	src/styles/studio.css
M	tests/io.test.ts
M	tests/kinematics.test.ts
M	tests/manipulation.test.ts
M	tests/studio.test.tsx
A	tests/unified.test.ts
```

---

The records below describe the releases at the time of testing. Screenshot filenames now show v1.2.0. Use the [v1.1.0 snapshot](https://github.com/t8pium/topium-manipulator-studio/tree/beead67f0b5686c40d3f98eb822327f5974f20fe/docs/screenshots) for the earlier captures.

# Historical validation · v1.1.0 · 14 December 2026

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

# Historical validation · v1.0.0 · 13 December 2026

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

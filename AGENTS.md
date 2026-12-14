# Working on TOPIUM Manipulator Studio

## Project boundaries

The application is a static, browser-only planar kinematics workbench. Keep it runnable without secrets, remote APIs or a backend. Keep publication separate from local development. Do not create remotes, push, run deployment workflows or edit the owner's portfolio without explicit approval.

## Map

- `src/engine` contains independently testable TypeScript. Do not import React, DOM, workers or UI code into the maths. Measure elapsed time only at the boundary in `run.ts`.
- `src/app/App.tsx` owns state, planner cancellation, invalidation and animation timing. `plan.worker.ts` delegates to the engine. Use typed callbacks and terminate obsolete work.
- `src/components` owns the SVG scene, inspector, setup, timeline, controls and file UI. `src/styles/studio.css` contains dark and light design tokens and responsive layouts.
- `tests` contains Vitest and Testing Library cases. `e2e` targets the built Pages subpath. `scripts` contains offline packaging and verification.

## Invariants

1. Use metres, radians and seconds internally. Convert angles to degrees at display boundaries. Joint angles are relative, counterclockwise and bounded. Do not wrap a path through physical stops.
2. Check FK after solving IK. Treat heading modulo a turn. Preserve branch semantics, iteration budgets, residuals and explicit failures. Keep position reach, collision validity and planner success separate.
3. Collision uses closed capsules. Tangency is contact. Revalidate the whole motion after shortcutting. Preserve the midpoint displacement bound when changing edge checks. An uncertain interval is rejected.
4. Use seeded sampling and deterministic inputs. Never insert elapsed milliseconds into a deterministic comparison. Any change to defaults or seeds must explain changes to regression fixtures.
5. Quintic waypoint trajectories have zero velocity and acceleration at knots. Do not present them as dynamics. Preserve the exact final sample and the CSV units.
6. Reject untrusted input outside the documented ranges. Do not evaluate imported data. Bump the schema version and document migration if field meaning changes.
7. Keep `/topium-manipulator-studio/` aligned across Vite, Playwright, assertions, portable packaging and documentation. Do not commit build outputs or machine-specific browser paths.
8. Keep all active scenarios on schema v2 with a baseball and gripper. Convert v1 XY to the ball centre at the input boundary only. Preserve both model baselines when switching. Use the virtual final-link extension only for centre kinematics. Keep physical lengths in the collision world.
9. Run IK and planning in the cancellable worker on every load. Certify both legs and both jaw strokes. Exercise all ten examples on both arms, including the expected reach failure.

## Local checks

Use Node 24. Install with `npm ci`. For development use `npm run dev`. Format with `npx prettier --write src tests e2e scripts *.ts *.js tsconfig.json package.json index.html`. Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. For browser checks, install Chromium with `npx playwright install chromium` or supply `CHROMIUM_PATH`. Run `npm run test:e2e`, `npm run portable` and `npm run test:offline`. `npm run screenshots` rewrites ten genuine desktop and phone captures.

For changes affecting geometry, derive a known case and include a boundary or failure test. Compare Jacobian and trajectory derivatives against independent finite differences. Inspect at least one desktop and one phone viewport and test keyboard operation. Update engineering notes, results and changelog only after executing the relevant checks. Preserve the user's earlier work and keep future decisions traceable.

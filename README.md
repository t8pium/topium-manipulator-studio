# TOPIUM Manipulator Studio

[**Live Demo**](https://t8pium.github.io/topium-manipulator-studio/) · [Repository](https://github.com/t8pium/topium-manipulator-studio) · [Case study](https://t8pium.github.io/projects/manipulator-studio/) · [GitHub Actions](https://github.com/t8pium/topium-manipulator-studio/actions)

**v1.2.0 · Two arms, one baseball task.** Every preset uses a parallel gripper. Drag the ball, wait for **Path validated**, then press **Play**. Gold traces the approach. Cyan traces the return with the ball between the jaws. In the inspector, watch the magnified fingers close from 140 mm to the 73.2 mm ball diameter.

Can the arm **reach the ball and bring it home without a collision**? Try the same pickup with two joints and three. The two-link arm approaches along its final link. The third joint lets you choose a heading. Both arms use the same jaw geometry and check both the stationary baseball on approach and the attached payload on return.

[GitHub Pages deployed v1.2.0](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49218580845) after the automated checks passed. The [tagged source](https://github.com/t8pium/topium-manipulator-studio/tree/v1.2.0) matches the deployed revision.

![Three-link arm, draggable baseball and separate approach and carry paths](docs/screenshots/studio.png)

## Try it in one minute

1. Press **Play** in **Pick and place**. The wrist stops one tool offset short of the ball, the jaws close and the arm carries it home. Click a phase to inspect its start. Try **X = −1.4 m, Y = 1.3 m** to pick up behind the base. Use **Set heading** for a manual approach or **Gripper** to change the gap and tool offset.
2. Open the scenario name and select **Obstacle avoidance**. The direct move crosses the circle. Press **Plan path**, then open **RRT-Connect** to inspect the result. The gold dashes trace the tool through the validated joint-space path.
3. Select **Collision geometry** in the canvas toolbar to see the exact link capsules. Move the circle onto the baseball and replan. The goal is invalid and playback is disabled.
4. Select **Elbow up vs. down**. Choose each elbow branch and click **Grasp** after validation to inspect how it reaches the same ball. Switch to 3R and compare the approach. **Tool XY** plots the centre between the jaws in both models.

After release, **Play** starts from the new ball position. With the ball already at home the jaws can cycle without moving the links. Drag it elsewhere for a new pickup. **Rewind** reviews the recorded task. **Reset** restores the loaded scene in the selected model. The preset menu loads each example in its teaching model. Switching arms keeps the same ball and obstacles. **Unreachable target** fails IK in both models by design.

![Two-link arm grasping the ball with the elbow-down branch](docs/screenshots/two-link.png)

![Ball grasped behind the base with a magnified view of the contact](docs/screenshots/behind.png)

[Carrying the ball](docs/screenshots/carry.png) · [Grasp geometry and timing](docs/ENGINEERING_MATH.md#9-baseball-manipulation)

![Seeded detour around an obstacle](docs/screenshots/planning.png)

## Run locally

Run `npm ci` and `npm run portable`, then open `TOPIUM-Manipulator-Studio.html` in a browser. Its tab title identifies the version. The [published standalone HTML](https://t8pium.github.io/topium-manipulator-studio/TOPIUM-Manipulator-Studio.html) tracks the deployed build. The portable build embeds the scripts, styles, worker and fonts. JSON files are the most portable way to keep work between browsers.

For source development use Node.js 24 and npm. From the directory containing `package.json` run

```sh
npm ci
npm run dev
```

Open [the default development URL](http://127.0.0.1:5173/topium-manipulator-studio/) or the subpath URL printed by Vite. No login, paid API, backend, environment file or key is required. Dependency installation and browser installation require network access. The app itself has no runtime HTTP dependencies beyond its static assets.

## Controls and examples

| Area | What to try |
| --- | --- |
| Robot setup | Switch between 2R and 3R, edit lengths and relative angles, then use the settings icon for joint stops and common thickness. |
| Workspace | Turn on the sampled workspace. Its adjacent settings button controls density. Dots show sampled gripper-centre reach before collision checks. |
| Canvas | Drag the baseball or a shape. Drag empty space to pan, scroll to zoom, or use the buttons. Fit scene reframes geometry after edits. Use **Place baseball** to reposition the ball with one click. Escape cancels placement. |
| Obstacles | Choose a circle or rectangle and click its centre on the canvas. From the Obstacles dialog you can also press Enter after choosing a shape to place it at the ball. Edit dimensions or delete shapes in the dialog. |
| Inspector | Compare the current tool distance with the residual of the IK candidate. Toggle heading for 3R or choose a valid elbow branch for 2R. Solver settings expose numerical controls. The info icon opens diagnostics. |
| Motion | Plan path runs a cancellable search. The RRT-Connect row opens search parameters, timing and validation details. Planning inputs clear stale results. The playback settings adjust duration and sample frequency. |
| Data | Save a named copy from the scenario menu, load a version 2 file, or import a version 1 file. Migration keeps the old XY as the ball centre and preserves a 3R heading. Scenario exports always use version 2. CSV and trajectory JSON include object position, gap, attachment and phase. |

Ten presets cover pick and place, forward kinematics, elbow branches, an unreachable target, a near-singular posture, orientation control, workspace analysis, a circular obstacle, multi-obstacle planning and joint trajectory analysis. The asterisk after a name means inputs have been edited. Press Enter or leave a numeric field to commit. Invalid values revert. Inputs use degrees, metres and seconds. Exports use radians, metres and seconds. Playback speed changes the viewing rate only.

[Sampled workspace in light mode](docs/screenshots/workspace.png) · [2R phone](docs/screenshots/phone-2r.png) · [3R phone](docs/screenshots/phone-3r.png)

## Build and verify

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Strict TypeScript on the app, tests and configuration |
| `npm run lint` and `npm run format:check` | ESLint and Prettier checks |
| `npm test` | Vitest engine, regression and React Testing Library tests |
| `npm run build` | Type-check and generate the static `dist/` directory |
| `npm run preview` | Serve the built project at [the Pages subpath](http://127.0.0.1:4173/topium-manipulator-studio/) |
| `npx playwright install chromium` | One-time browser setup. On Linux use `--with-deps` if system libraries are missing. |
| `npm run test:e2e` | Run Playwright against the built app. Stop any existing preview on port 4173 first. |
| `npm run portable` | Rebuild the site and write the standalone HTML in the project root and in the Pages bundle |
| `npm run test:offline` | Exercise the portable file with networking disabled |
| `npm run screenshots` | Repeat the offline check and regenerate ten Chromium captures |

Set `CHROMIUM_PATH` to use another compatible local Chromium executable. See [Validation](docs/VALIDATION.md) for the actual results, tolerances and platform coverage.

## Implementation

React and strict TypeScript run on Vite. Custom SVG renders both scene and plots. CSS tokens support dark and light themes. Inter, IBM Plex Mono and Lucide assets are local. The engineering engine has no React dependency.

| Location | Responsibility |
| --- | --- |
| `src/engine/` | FK and Jacobian, analytical and damped IK, geometry, RRT-Connect, quintic timing, workspace, scenario validation and CSV |
| `src/app/` | Scene state, playback clock and planner worker |
| `src/components/` and `src/styles/` | SVG arm and camera, input panels, chart inspection, dialogs and responsive interface |
| `tests/` and `e2e/` | Analytical, numerical, component and browser tests |
| `scripts/` and `public/` | Portable packaging, offline checks and third-party notices |
| `docs/` | [Specification](docs/PROJECT_SPEC.md), [engineering mathematics](docs/ENGINEERING_MATH.md), [architecture](docs/ARCHITECTURE.md), [validation](docs/VALIDATION.md), [portfolio copy](docs/PORTFOLIO_ENTRY.md) and screenshots |
| `.github/workflows/pages.yml` | Static build, tests and GitHub Pages deployment |

## Engineering scope

- A prescribed gripper carries a rigidly attached ball. The ball stays where released. There is no gravity, slip, deformation, force or inertia calculation.
- Planar rigid links, ideal revolute joints and static obstacles. The model does not predict torque, power, loads, friction or real actuator behaviour.
- Numerical IK can converge to one of several postures or fail on a feasible target. The planner uses the chosen goal. Try another elbow branch or starting guess if the goal collides.
- Workspace samples do not certify reach or account for obstacles. The edge checker conservatively rejects unresolved close passes. A finite search can miss a valid path. RRT-Connect gives no global optimality guarantee.
- Velocities and accelerations are analytical with rest stops at waypoints. Sampling can miss extrema. No speed or acceleration limits are enforced.
- Saved copies are scoped to the current browser and origin. Storage policies for local files vary. Keep exported JSON for portability.

## GitHub Pages

[Open the published simulator](https://t8pium.github.io/topium-manipulator-studio/). The repository uses **Settings → Pages → GitHub Actions**. The Vite base is `/topium-manipulator-studio/`.

Pull requests run the full Node 24 checks including offline Chromium. Only `main` deploys. See [v1.2 validation and historical records](docs/VALIDATION.md) for the measurements.

The [initial production run](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49147162969) passed 64 Vitest cases and 10 Chromium tests before deploying the static bundle. Public verification included the 2R obstacle detour, animation, an unreachable target, workspace sampling and 3R heading control. The [original validation report](docs/VALIDATION.md) records the earlier local review.

To redeploy, merge a verified change into `main` or run **Verify and deploy Pages** on `main` from [Actions](https://github.com/t8pium/topium-manipulator-studio/actions). The build job installs locked dependencies on Node 24, runs lint, tests and type checking, builds the site, exercises the production preview and uploads `dist/`. Only the deployment job has Pages write and OIDC permissions.

If the repository name changes, update the subpath in Vite, Playwright, the asset assertion, the portable bundler and the published links.

[GitHub Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Vite static hosting guide](https://vite.dev/guide/static-deploy.html#github-pages) · [Third-party notices](public/THIRD-PARTY-NOTICES.txt)

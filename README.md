# TOPIUM Manipulator Studio

*An Interactive Robotic Manipulator Simulation, Kinematics and Motion-Planning Workbench.*

Build a two- or three-joint planar arm, choose a tool target and see what happens between the two poses. The engineering question behind the workbench is simple. Can the arm reach that target **and travel there without hitting anything**? A closed-form or numerical inverse solver answers the first question. A separate motion planner, collision checker and trajectory generator answer the second.

![Three-link arm, target and synchronized joint velocities](docs/screenshots/studio.png)

## Try it in one minute

1. Press **Play** on the opening Pick and place example. Switch between position, velocity, acceleration and tool coordinates, or drag the time cursor.
2. Open the scenario name and select **Obstacle avoidance**. The direct move crosses the circle. Press **Plan path**, then open **RRT-Connect** to inspect the result. The gold dashes trace the tool through the validated joint-space path.
3. Select **Collision geometry** in the canvas toolbar to see the exact link capsules. Move the circle onto the target and replan. The goal is invalid and playback is disabled.
4. Select **Elbow up vs. down**. Compare the branches and press **Apply IK** to jump to a solution. To animate a move, press **Plan path** while the start still differs from the goal.

![Seeded detour around an obstacle](docs/screenshots/planning.png)

## Run locally

For the bundled offline edition, open `TOPIUM-Manipulator-Studio.html` directly in a browser. The portable build embeds the scripts, styles, worker and fonts. JSON files are the most portable way to keep work between browsers.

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
| Workspace | Turn on the sampled workspace. Its adjacent settings button controls density. Dots show sampled reach before collision checks. |
| Canvas | Drag the target or a shape. Drag empty space to pan, scroll to zoom, or use the buttons. Fit scene reframes geometry after edits. The crosshair tool relocates the target. Escape cancels placement. |
| Obstacles | Choose a circle or rectangle and click its centre on the canvas. From the Obstacles dialog you can also press Enter after choosing a shape to place it at the target. Edit dimensions or delete shapes in the dialog. |
| Inspector | Compare the current tool distance with the residual of the IK candidate. Toggle heading for 3R or choose a valid elbow branch for 2R. Solver settings expose numerical controls. The info icon opens diagnostics. |
| Motion | Plan path runs a cancellable search. The RRT-Connect row opens search parameters, timing and validation details. Planning inputs clear stale results. The playback settings adjust duration and sample frequency. |
| Data | Save a named copy from the scenario menu, import version 1 JSON or use Export for scenario JSON and sampled CSV or JSON. Reset restores the last loaded scenario. |

Ten presets cover pick and place, forward kinematics, elbow branches, an unreachable target, a near-singular posture, orientation control, workspace analysis, a circular obstacle, multi-obstacle planning and joint trajectory analysis. The asterisk after a name means inputs have been edited. Press Enter or leave a numeric field to commit. Invalid values revert. Inputs use degrees, metres and seconds. Exports use radians, metres and seconds. Playback speed changes the viewing rate only.

[Sampled workspace in light mode](docs/screenshots/workspace.png) · [Phone layout](docs/screenshots/mobile.png)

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
| `npm run portable` | Rebuild the site and produce one standalone HTML file in the project root |
| `npm run test:offline` | Exercise the portable file with networking disabled |
| `npm run screenshots` | Repeat the offline check and regenerate all four README captures |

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

- Planar rigid links, ideal revolute joints and static obstacles. The model does not predict torque, power, loads, friction or real actuator behaviour.
- Numerical IK can converge to one of several postures or fail on a feasible target. The planner uses the chosen goal. Try another elbow branch or starting guess if the goal collides.
- Workspace samples do not certify reach or account for obstacles. The edge checker conservatively rejects unresolved close passes. A finite search can miss a valid path. RRT-Connect gives no global optimality guarantee.
- Velocities and accelerations are analytical with rest stops at waypoints. Sampling can miss extrema. No speed or acceleration limits are enforced.
- Saved copies are scoped to the current browser and origin. Storage policies for local files vary. Keep exported JSON for portability.

## GitHub Pages after review

The intended repository name is `topium-manipulator-studio`. The Vite base is `/topium-manipulator-studio/`. If renamed, update it in `vite.config.ts`, the Playwright configuration, asset assertion, portable bundler and documentation.

1. After approval for publication, create the matching repository and add the project files on `main`. If using the source ZIP, extract it and work from the folder containing this README. The ZIP omits Git metadata and generated builds.
2. In the repository, open **Settings → Pages** and choose **GitHub Actions** as the source.
3. Run **Verify and deploy Pages** from Actions on `main`, or push a subsequent change to `main`. The workflow installs locked dependencies, lints, runs unit and browser tests, and uploads `dist/`. A separate job deploys the checked artifact to the `github-pages` environment.
4. Check the deployment URL returned by Actions and run the opening example there. No live address is assumed.

The workflow follows the [Vite Pages guide](https://vite.dev/guide/static-deploy.html#github-pages) and [GitHub custom workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). This is a local release. No remote was created or deployed.

See [third-party notices](public/THIRD-PARTY-NOTICES.txt) for bundled libraries and fonts. The project owner can choose a distribution license before publication.

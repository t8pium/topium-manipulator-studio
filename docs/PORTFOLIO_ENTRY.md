# TOPIUM Manipulator Studio

[**Live Demo**](https://t8pium.github.io/topium-manipulator-studio/) · [Repository](https://github.com/t8pium/topium-manipulator-studio) · [Case study](https://t8pium.github.io/projects/manipulator-studio/) · [GitHub Actions](https://github.com/t8pium/topium-manipulator-studio/actions)

**A browser-based robotics workbench for exploring how a planar manipulator reaches a target, avoids obstacles and moves through time.**

## v1.1.0 demonstration

Drag the baseball to (−1.4, 1.3) m and press Play after the plan validates. The arm solves a 3R wrist pose, closes a parallel gripper to 73.2 mm and transports the ball back to (1.6048, 0.1483) m. The wrist and gripper have separate commands. The checker models the stationary ball, moving payload and full jaw strokes. Inspect the phase strip, attachment indicator and 19-column CSV. The model assumes an ideal rigid grasp and omits contact forces.

## Overview

A robot can reach a desired position even when the motion from its current pose would cross an obstacle. TOPIUM Manipulator Studio makes that difference visible. Users can configure a two- or three-link arm, drag a tool target, compare inverse solutions and test a planned motion against circular and rectangular obstacles.

The simulator separates a pure TypeScript engineering engine from its React and SVG controls. A seeded bidirectional planner searches joint space. The resulting path is checked again after smoothing and converted into a timed sequence of quintic moves. Synchronized plots and exports let users examine the joint motion behind the tool trace.

## Technical highlights

- **Kinematics** — Serial-chain forward kinematics, both analytical 2R elbow branches, a planar Jacobian and damped least-squares 3R targeting with optional heading.
- **Geometry** — Link capsules, segment distances, non-adjacent self-contact and a conservative bound on motion between checked poses.
- **Planning** — Cancellable RRT-Connect search in a browser worker, reproducible seeds and validated shortcuts.
- **Analysis** — Sampled workspaces, analytical derivatives, synchronized SVG charts, versioned scenarios and CSV or JSON exports.
- **Stack** — React, TypeScript, Vite, SVG, CSS, Vitest, React Testing Library, Playwright and GitHub Actions.

## Evidence for a demo

The Obstacle avoidance example rejects the direct edge. With seed 47 the search found a four-waypoint detour in 105 iterations. A regression test additionally checks 3,003 poses across the three segments. The v1.1 suite passed 90 Vitest checks and 14 Chromium tests locally. The [original v1.0 GitHub Pages build](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49147162969) passed 64 Vitest cases and 10 Chromium tests. The same tests passed locally. The offline check exported 361 samples with networking disabled.

The scope is kinematic simulation. The model does not predict actuator performance, dynamics or physical safety. The planner has no global optimality guarantee.

## Project media

| Asset | Location |
| --- | --- |
| Main interface | [docs/screenshots/studio.png](screenshots/studio.png) |
| Grasp behind the base | [behind.png](screenshots/behind.png) |
| Loaded return | [carry.png](screenshots/carry.png) |
| Avoidance demonstration | [docs/screenshots/planning.png](screenshots/planning.png) |
| Sampled workspace | [docs/screenshots/workspace.png](screenshots/workspace.png) |
| Phone layout | [docs/screenshots/mobile.png](screenshots/mobile.png) |

[Validation details](VALIDATION.md) · [Engineering mathematics](ENGINEERING_MATH.md)

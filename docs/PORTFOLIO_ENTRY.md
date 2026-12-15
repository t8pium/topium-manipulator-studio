# TOPIUM Manipulator Studio

[**Live Demo**](https://t8pium.github.io/topium-manipulator-studio/) · [Repository](https://github.com/t8pium/topium-manipulator-studio) · [Case study](https://t8pium.github.io/projects/manipulator-studio/) · [GitHub Actions](https://github.com/t8pium/topium-manipulator-studio/actions)

**A browser-based robotics workbench for exploring how a planar manipulator reaches a target, avoids obstacles and moves through time.**

## v1.2.0 demonstration

In Pick and place, drag the baseball to (−1.4, 1.3) m. Run the task with each arm. The two-link robot aligns its jaws along the second link. A third revolute joint lets the other arm choose its approach heading. Both stop, close to the 73.2 mm diameter and return under load. The same ball finishes at (1.5142, 0.7993) m for 2R and (1.6048, 0.1483) m for 3R because their home geometry differs.

[GitHub Pages deployed v1.2.0](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49218580845) after the automated checks passed. The [tagged source](https://github.com/t8pium/topium-manipulator-studio/tree/v1.2.0) matches the deployed revision.

## Overview

A robot can reach a desired position even when the motion from its current pose would cross an obstacle. TOPIUM Manipulator Studio makes that difference visible. Users can configure a two- or three-link arm, drag a baseball, compare inverse solutions and test a planned motion against circular and rectangular obstacles.

The simulator separates a pure TypeScript engineering engine from its React and SVG controls. A seeded bidirectional planner searches joint space. The resulting path is checked again after smoothing and converted into a timed sequence of quintic moves. Synchronized plots and exports let users examine the joint motion behind the tool trace.

## Technical highlights

- **Kinematics** — Serial-chain forward kinematics, both analytical 2R elbow branches, a planar Jacobian and damped least-squares 3R poses with automatic or manual heading.
- **Geometry** — Link capsules, segment distances, non-adjacent self-contact and a conservative bound on motion between checked poses.
- **Planning** — Cancellable RRT-Connect search in a browser worker, reproducible seeds and validated shortcuts.
- **Analysis** — Sampled workspaces, analytical derivatives, synchronized SVG charts, versioned scenarios and CSV or JSON exports.
- **Stack** — React, TypeScript, Vite, SVG, CSS, Vitest, React Testing Library, Playwright and GitHub Actions.

## Evidence for a demo

The validation matrix covers ten presets on two robot models. Eighteen combinations complete the cycle. Both Unreachable target variants reject the pickup before motion. For Obstacle avoidance, a direct loaded return collides. Seed 47 produces nine waypoints with two joints and ten with three. The tests independently evaluate 1,001 instants per successful preset and verify the repeat run. Compare the wrist and object fields in the 16-column 2R or 19-column 3R CSV.

The scope is kinematic simulation. The model does not predict actuator performance, dynamics or physical safety. The planner has no global optimality guarantee.

## Project media

| Asset | Location |
| --- | --- |
| Two-link grasp | [two-link.png](screenshots/two-link.png) |
| Main interface | [docs/screenshots/studio.png](screenshots/studio.png) |
| Grasp behind the base | [behind.png](screenshots/behind.png) |
| Loaded return | [carry.png](screenshots/carry.png) |
| Avoidance demonstration | [docs/screenshots/planning.png](screenshots/planning.png) |
| Sampled workspace | [docs/screenshots/workspace.png](screenshots/workspace.png) |
| Phone viewports | [2R](screenshots/phone-2r.png) and [3R](screenshots/phone-3r.png) |
| Full phone layouts | [2R](screenshots/mobile-2r.png) and [3R](screenshots/mobile.png) |

[Validation details](VALIDATION.md) · [Engineering mathematics](ENGINEERING_MATH.md)

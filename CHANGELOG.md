# Changelog

## 1.2.0 · 14 December 2026

[GitHub Pages deployed v1.2.0](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49218580845) after the automated checks passed. The [tagged source](https://github.com/t8pium/topium-manipulator-studio/tree/v1.2.0) matches the deployed revision.

- Unified all ten examples on the two-leg baseball task. Added a bounded 2R centre solve, both elbow branches and a checked insertion with a validated fallback. Retained the full-pose 3R solver.
- Stored both arm variants, separated the reset baseline from live edits, moved all IK and planning into a cancellable worker and migrated legacy files and saved copies to scenario v2.
- Aligned the workspace, Tool XY chart and camera with the jaw geometry. Distinguished gripper, baseball, link and obstacle contacts. Fixed a floating-point split at full extension.
- Added cross-model and offline regressions and ten browser captures. Removed the tracked v1.0 bundle at `demo/index.html`. Build a version-labelled standalone file with `npm run portable`.

## 1.1.0 · 14 December 2026

- Replaced the opening point move with a draggable baseball, full-pose 3R grasp, parallel jaw actuation and a loaded return to the original joint vector.
- Added swept checks for the ball and tool, separate approach and carry plans, phase seeking, a gripper close-up and persistent release coordinates.
- Added scenario v2, task CSV fields, six genuine captures, regression coverage and pull request validation. At this release v1 imports retained their original point semantics. The standalone file shipped in the Pages bundle.

## 1.0.0 · 13 December 2026

First public release.

- Added configurable 2R and 3R arms, analytical and damped numerical IK, forward kinematics and Jacobian checks.
- Added sampled workspace, exact pose contact tests, adaptive edge validation and seeded bidirectional RRT-Connect with shortcutting.
- Added piecewise quintic trajectories, synchronized SVG plots and playback, versioned input files, local copies and CSV or JSON motion export.
- Added ten demonstration scenes, dark and light controls, a collision geometry view and responsive layout.
- Added unit, component, browser and offline validation, reproducible screenshots, mathematical documentation and a GitHub Pages workflow.

[Published on GitHub Pages](https://t8pium.github.io/topium-manipulator-studio/) after [automated validation](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49147162969).

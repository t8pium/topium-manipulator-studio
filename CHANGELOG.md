# Changelog

## 1.1.0 · 14 December 2026

- Replaced the opening point move with a draggable baseball, full-pose 3R grasp, parallel jaw actuation and a loaded return to the original joint vector.
- Added swept checks for the ball and tool, separate approach and carry plans, phase seeking, a gripper close-up and persistent release coordinates.
- Added scenario v2, task CSV fields, six genuine captures, regression coverage and pull request validation. V1 imports retain their original point semantics. The current standalone file ships in the Pages bundle.

## 1.0.0 · 13 December 2026

First public release.

- Added configurable 2R and 3R arms, analytical and damped numerical IK, forward kinematics and Jacobian checks.
- Added sampled workspace, exact pose contact tests, adaptive edge validation and seeded bidirectional RRT-Connect with shortcutting.
- Added piecewise quintic trajectories, synchronized SVG plots and playback, versioned input files, local copies and CSV or JSON motion export.
- Added ten demonstration scenes, dark and light controls, a collision geometry view and responsive layout.
- Added unit, component, browser and offline validation, reproducible screenshots, mathematical documentation and a GitHub Pages workflow.

[Published on GitHub Pages](https://t8pium.github.io/topium-manipulator-studio/) after [automated validation](https://github.com/t8pium/topium-manipulator-studio/actions/runs/49147162969).

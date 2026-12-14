# TOPIUM Manipulator Studio · 1.2 specification

A single-user planar kinematics workbench. Browser only, no credentials, no server computation. React handles editing and SVG inspection. Independent TypeScript functions handle all geometry. The static bundle runs on GitHub Pages and as a standalone HTML file.

## Baseball task

Every reachable example in both 2R and 3R must approach a stationary ball, close the parallel jaws, carry the ball to the original joint vector, open the jaws and persist the new ball position. A plan is executable only if both legs and both jaw strokes validate. Coordinate edits invalidate playback and start a new search. Rewind inspects history. Reset restores the loaded demonstration in the selected model. V2 stores the ball centre, optional 3R approach heading and gripper dimensions. The loader converts v1 coordinates to ball centres, reports the migration and repeats validation.

The ten presets share a manipulation workflow. Each has a tested home configuration per model. Pick and place preserves the original 3R example. Two-link basics and Elbow up vs. down demonstrate analytical solutions. Near singularity starts close to a loss of rank. Orientation control constrains the 3R heading. Workspace analysis samples the gripper centre. Circular obstacle and Obstacle avoidance require detours on the loaded return. Joint trajectory uses a four-second cycle. Unreachable target deliberately exceeds the reach of both preset arms and must never enable playback.

Switching models retains the world, current ball, jaw geometry, timing, sampling, branch preference and search settings. Preserve each arm’s geometry and home separately. Never translate the ball to make a solve succeed. In 2R the gripper follows link 2. In 3R use a manual or automatically selected full pose.

## Contracts

- A serial arm is an ordered list of two or three joints with link length, lower and upper travel. Coordinates are right-handed with x right, y up, base at zero. Joint displacements are relative and counterclockwise. Internally use m, rad and s. Treat bounded axes as intervals, with no shortcuts through the travel stops.
- Forward kinematics returns every pivot, wrist and accumulated heading. Apply the offset to obtain the ball centre. Inverse solutions report residuals and feasibility. 2R returns distinct analytical branches, 3R uses a bounded damped Jacobian iteration. Optional heading is compared modulo a full turn. A failed solve cannot generate a goal.
- Obstacles use world centres and full dimensions. Links are closed capsules. Touch, including self-contact between links one and three, counts. Workspace samples describe unconstrained-by-obstacles reach inside joint limits.
- Planning accepts a scene, target IK result and deterministic search parameters. It returns a tagged failure or a checked joint polyline plus diagnostics. Smoothing cannot bypass edge validation. Measure runtime outside the engine.
- Playback time selects an analytical quintic state. Samples use the same evaluator for plots and export. Each waypoint is a rest stop. Any change to a planning input invalidates previous motion. Scenario JSON v2 stores only validated editable inputs. Imported results are recomputed locally.
- Primary flow is to load a demonstration, edit the arm or baseball, inspect the goal, plan, scrub or play and export. Provide exact numeric alternatives to pointer interactions. No dynamics, actuator feasibility or hardware safety claims.
- Verify with Vitest, Testing Library, Chromium, strict TypeScript and an actual build under /topium-manipulator-studio/. Record the observed results and limits in VALIDATION.md.

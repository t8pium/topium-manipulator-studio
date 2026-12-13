# TOPIUM Manipulator Studio · 1.1 specification

A single-user planar kinematics workbench. Browser only, no credentials, no server computation. React handles editing and SVG inspection. Independent TypeScript functions handle all geometry. The static bundle runs on GitHub Pages and as a standalone HTML file.

## Baseball task

The default 3R example must approach a stationary ball, close the parallel jaws, carry the ball to the original joint vector, open the jaws and persist the new ball position. A plan is executable only if both legs and both jaw strokes validate. Coordinate edits invalidate playback and start a new search. Rewind inspects history, while Reset restores the loaded demonstration. V2 stores the ball centre, optional approach heading and gripper dimensions. V1 point scenes remain readable.

## Contracts

- A serial arm is an ordered list of two or three joints with link length, lower and upper travel. Coordinates are right-handed with x right, y up, base at zero. Joint displacements are relative and counterclockwise. Internally use m, rad and s. Treat bounded axes as intervals, with no shortcuts through the travel stops.
- Forward kinematics returns every pivot, tip and accumulated heading. Inverse solutions report residuals and feasibility. 2R returns distinct analytical branches, 3R uses a bounded damped Jacobian iteration. Optional heading is compared modulo a full turn. A failed solve cannot generate a goal.
- Obstacles use world centres and full dimensions. Links are closed capsules. Touch, including self-contact between links one and three, counts. Workspace samples describe unconstrained-by-obstacles reach inside joint limits.
- Planning accepts a scene, target IK result and deterministic search parameters. It returns a tagged failure or a checked joint polyline plus diagnostics. Smoothing cannot bypass edge validation. Measure runtime outside the engine.
- Playback time selects an analytical quintic state. Samples use the same evaluator for plots and export. Each waypoint is a rest stop. Any change to a planning input invalidates previous motion. Scenario JSON v1 stores only validated editable inputs. Imported results are recomputed locally.
- Primary flow is to load a demonstration, edit the arm or target, inspect the goal, plan, scrub or play and export. Provide exact numeric alternatives to pointer interactions. No dynamics, actuator feasibility or hardware safety claims.
- Verify with Vitest, Testing Library, Chromium, strict TypeScript and an actual build under /topium-manipulator-studio/. Record the observed results and limits in VALIDATION.md.

# Engineering mathematics

## Frames, bounds and assumptions

The base is fixed at $(0,0)$. Positive $x$ points right and positive $y$ points up. Each revolute angle $q_i$ is counterclockwise relative to the preceding link, measured in radians. Lengths $L_i$ are in metres. Time is in seconds. Indices below start at one. Arrays in TypeScript start at zero. The range of joint $i$ is a closed interval $[l_i,h_i]$ inside $[-\pi,\pi]$. The two endpoints are not joined for planning. A sweep from $179^\circ$ to $-179^\circ$ travels through zero.

In the point examples, the displayed tool point is the nominal centre of the illustrative jaws. In Pick and place, the last link ends at the wrist and the model adds the jaw geometry described in section 9. Bearing and base details are illustrative. The collision model uses a common link diameter and includes the tool point as the last capsule end. The scene contains stationary obstacles. These assumptions exclude loads, drive limits, feedback, friction and torque.

## 1. Forward kinematics

The absolute heading of link $i$ is $\theta_i=\sum_{j=1}^i q_j$. Accumulate the rotated vectors to obtain the pivots.

$$
p_0=(0,0),\qquad p_i=p_{i-1}+L_i(\cos\theta_i,\sin\theta_i)
$$

The tip is $p_n=(x,y)$ and its accumulated orientation is $\phi=\theta_n$. This orientation can exceed one turn in magnitude. Heading residuals are wrapped, displayed accumulated orientation and exported orientation are not. For lengths $(0.5,1,2)$ and angles $(90,-90,-90)^\circ$, the pivots after the base are $(0,0.5)$, $(1,0.5)$ and $(1,-1.5)$ m. The heading is $-90^\circ$.

## 2. Closed-form 2R inverse kinematics

Squaring the sum of link vectors yields $x^2+y^2=L_1^2+L_2^2+2L_1L_2\cos q_2$. For a target $(x,y)$ compute

$$
c=\frac{x^2+y^2-L_1^2-L_2^2}{2L_1L_2},\quad
q_2=\pm\arccos c,\quad
q_1=\operatorname{atan2}(y,x)-\operatorname{atan2}(L_2\sin q_2,L_1+L_2\cos q_2).
$$

Reject $|c|>1+10^{-10}$ before correcting roundoff at the cosine bounds. Try equivalent turns inside the joint intervals, preferring the representation closest to the initial angle. A limit tolerance of $10^{-10}$ rad absorbs roundoff. Recompute FK and require a position error smaller than $10^{-8}$ m. Collapse duplicate branches modulo $2\pi$. At the origin with identical lengths, the shoulder is free. Retain its current feasible value and fold the elbow if allowed.

For an arm facing right, elbow up corresponds to negative $q_2$. Unit lengths targeting $(1,1)$ m give $(90,-90)^\circ$ and $(0,90)^\circ$. A unique feasible branch is selected automatically. Geometric reach and obstacle contact are separate checks.

## 3. Differential kinematics

A change in $q_j$ rotates every vector from link $j$ onward. Differentiate the cumulative sine and cosine terms to get each Jacobian column.

$$
J_{xj}=-\sum_{i=j}^n L_i\sin\theta_i=-(y-p_{j-1,y}),\qquad
J_{yj}=\sum_{i=j}^n L_i\cos\theta_i=x-p_{j-1,x}
$$

The pivot form reuses the FK result. For a heading constraint append $J_{\phi j}=1$. Compare the columns against central differences with perturbations $h=10^{-6}$ rad. For $q=(0,0)$ and unit links, the position Jacobian has rows $(0,0)$ and $(2,1)$, so instantaneous motion along $x$ is lost.

The warning for a position task uses $\sqrt{\det(JJ^T)}/(\sum_i L_i)^2<0.002$. The code computes the determinant as a sum of squared two-column minors to avoid cancellation. For full 3R pose control the determinant has magnitude $L_1L_2|\sin q_2|$. The warning uses $|\sin q_2|<0.01$. These thresholds indicate proximity to rank loss. They do not classify a converged pose as a failed solve.

## 4. Damped least-squares 3R solver

First check the unrestricted radial annulus. Its outer radius is $R=\sum_i L_i$, and its inner radius is $\max(0,2\max_i L_i-R)$. A prescribed heading also requires the wrist $(x-L_3\cos\phi_g,y-L_3\sin\phi_g)$ to lie in the 2R annulus. Passing these checks is necessary but does not establish joint-limit feasibility.

Start from the scenario's initial configuration. Let $e$ contain target minus current position. For orientation append $\operatorname{atan2}(\sin(\phi_g-\phi),\cos(\phi_g-\phi))$. Minimizing $\|J\Delta q-e\|^2+\lambda^2\|\Delta q\|^2$ gives

$$
(JJ^T+\lambda^2 I)z=e,\qquad \Delta q=J^Tz.
$$

The implementation uses Cholesky factorization of the damped 2 by 2 or 3 by 3 system. A positive damping term stabilizes the solve near singularity. Limit the largest absolute component of each update, project into the travel intervals and halve the step up to six times until the combined residual decreases. If no trial improves it, a seeded restart chooses another legal initial guess within the same total iteration budget. A restart is a new numeric guess and is never executed as motion.

Defaults are 240 iterations, $\lambda=0.018$, $14^\circ$ maximum update and $10^{-4}$ tolerance. The position norm in metres and, if active, the absolute heading error in radians must each meet tolerance. The objective uses equal numerical weights for a metre and a radian, a scale choice that affects convergence. A failed search reports its best residual where available and returns no usable goal. A local method can fail on feasible targets.

## 5. Sampled workspace

Draw each joint independently and uniformly within its limits, then plot the FK tip. The sampler uses a repeatable seed of 209 and defaults to 10,000 draws. The display aggregates them into one SVG path. Reducing a joint's range narrows its sampled interval. The result represents kinematic reach before obstacles or self-contact. Point density depends on the mapping from joint space. An empty patch is inconclusive, particularly near a boundary.

## 6. Collision geometry and moving edges

A link of thickness $d$ is the closed radius-$d/2$ capsule around segment $AB$. For a point $P$, project onto the segment with

$$
u=\operatorname{clamp}\left(\frac{(P-A)\cdot(B-A)}{\|B-A\|^2},0,1\right),\qquad
D(P,AB)=\|P-(A+u(B-A))\|.
$$

If the segment has zero length use $u=0$. For a circular obstacle of radius $r$ and centre $C$, contact occurs when $D(C,AB)\le r+d/2$. For a rectangle, detect containment and compute the minimum segment distance to its four sides. Strict crossing gives distance zero. Endpoint projections handle touching, collinear overlap and disjoint segments, including rounded capsule corners. For non-adjacent links use a centreline threshold $d$. Ignore adjacent pairs because they share a pivot. Surface gaps up to $10^{-10}$ m count as contact.

**Continuous edge check.** On the edge $q(u)=a+u(b-a)$, define

$$
B=\sum_i L_i\left|\sum_{j\le i}(b_j-a_j)\right|.
$$

By differentiating the link vectors and using the triangle inequality, $B$ bounds the speed of any centreline point per unit $u$. Over an interval of half-width $h$, a point moves at most $Bh$ from its midpoint position. Two moving links can close by at most $2Bh$. Therefore halve self-clearance before comparing all midpoint clearances with $Bh$ plus the gap tolerance. If the clearance is sufficient, accept the interval. If in contact, reject. Otherwise bisect, rejecting if still uncertain after 14 levels. Initial intervals have joint-space length at most the chosen check resolution. This conservative rule can reject a very close pass. It avoids relying on playback frames alone.

## 7. Motion search

Try the entire direct edge first. If obstructed, alternate two RRT-Connect trees rooted at the valid start and goal. Use ordinary Euclidean distance on the bounded joint coordinates. Sample each joint uniformly via the unsigned recurrence $x_{k+1}=(1664525 x_k+1013904223)\bmod 2^{32}$ and divide by $2^{32}$. Extend the nearest node by at most the requested step. Validate every edge and repeatedly extend the opposite tree toward the new node until blocked or joined. Follow parent links and reverse as needed to obtain a start-to-goal path.

Try random non-adjacent waypoint shortcuts, accepting only validated replacements. Recheck every final edge. The reported length is $\sum_k\|q_{k+1}-q_k\|_2$ in radians. Elapsed planning time excludes trajectory sampling. Exhausting a search budget establishes neither impossibility nor optimality. Seed, geometry, selected IK branch, joint limits and planner settings all affect the result.

**Reproduction.** Select Obstacle avoidance, keep seed 47, a $12^\circ$ extension, $3^\circ$ resolution, 1,800 iterations and 120 shortcut attempts. The direct edge intersects the circle. The reference run took 105 search iterations and produced four waypoints with total length 4.5160 rad.

## 8. Quintic timing

Remove consecutive duplicate poses. A stationary path becomes a hold. Allocate each segment a fraction of the requested time proportional to joint-space length with a $10^{-8}$ rad floor. For local duration $T$, normalized time $u=t/T$ and displacement $\Delta q=q_f-q_0$,

$$
s(u)=10u^3-15u^4+6u^5,\qquad q(t)=q_0+\Delta q\,s(u)
$$

$$
\dot q=\frac{\Delta q}{T}(30u^2-60u^3+30u^4),\qquad
\ddot q=\frac{\Delta q}{T^2}(60u-180u^2+120u^3).
$$

At the endpoints $s=0,1$ and both derivatives vanish. Each shared waypoint therefore has continuous position, velocity and acceleration. Jerk can jump. Since $s'=30u^2(1-u)^2\ge 0$, the motion traverses the same validated edge and remains within its joint bounds. The Cartesian tip trace usually curves. For a single 1 rad displacement over 2 s, the midpoint displacement is 0.5 rad, speed is 0.9375 rad/s and acceleration is zero.

Samples occur at $k/f_s$ before the end, plus the exact final time. A low frequency can miss extrema. The cursor pose comes from the analytic interpolant independently of chart sampling.

## 9. Baseball manipulation

Let $p_b$ denote the centre of the ball and $e=(\cos\phi,\sin\phi)$. With wrist-to-centre offset $d$, the numerical 3R target is $(p_b-de,\phi)$. The base remains at the origin. Joint 3 turns link 3. Jaw travel is a separate scalar. The solver starts at the home joint vector and can use alternate elbow seeds from the first two links after subtracting the third link vector. The bounded damped solver verifies position and wrapped heading, tightening its per-attempt tolerance to at most $10^{-11}$. The computed centre must agree within $10^{-9}$ m.

The automatic heading starts along the base-to-ball direction. If needed, the search tries offsets on either side in 20° increments. A manual heading restricts the search to that direction. A feasible first-link sweep is preferred because no motion of joints 2 and 3 can clear an obstruction on link 1. At home the current tool heading permits another grasp in place. This finite search can miss a valid pose.

### Contact geometry

In wrist coordinates the two finger centrelines run from $x=0.042$ m to $x=d+0.022$ m at $y=\pm(g/2+0.011)$ m. Each has radius 0.011 m. The cross rail and central mount have radii 0.014 and 0.018 m. With $g=0.140$ m a centred 0.0366 m radius baseball has 0.0334 m free on either side. At $g=0.0732$ m the inner surfaces are tangent. A 0.078 m gap would leave 0.0024 m per side. Only centred finger contact during actuation and attachment is intentional. The palm, arm links and obstacles must clear the ball. Mounting contact with the last link is permitted.

The approach uses the fixed world ball. When available, a pre-grasp pose 0.115 m back along the tool direction gives a separately certified final insertion. The fallback plans directly to the grasp with the same checks. The return uses a second seeded RRT-Connect search. At every carried pose the ball centre is $p_w(q)+de(q)$ and the seam rotates with the wrist. Each link-to-ball distance must exceed the sum of radii. For a rectangle the ball is tested as a zero-length segment with its own radius. Obstacle contact, other self-contact and unprovable intervals reject the motion.

### Continuous bounds and timing

For a joint edge, augment the bound $B$ in section 6 by $R|\sum_i\Delta q_i|$, where $R$ bounds the furthest tool or payload point from the wrist. The implementation uses the hypotenuse of the maximum jaw tip coordinates plus 0.018 m. Relative motion of two moving bodies uses twice this bound. During a jaw stroke the arm rests. Over an aperture interval of width $\Delta g$ each finger can move at most $\Delta g/4$ from its midpoint position. The recursive clearance check rejects unresolved intervals at depth 14. Neither check depends on CSV frequency.

| Fraction of task | Action |
| --- | --- |
| 0–4% | Open at home |
| 4–40% | Approach and insert |
| 40–50% | Close symmetrically using a quintic profile |
| 50–54% | Hold at the grasp with the ball attached |
| 54–88% | Carry along the validated return path |
| 88–92% | Rest at the original joint vector with the ball attached |
| 92–100% | Detach at the stationary home centre and open the fingers |

The model prescribes a rigid grasp and a stationary release. It integrates no forces, friction, slip, deformation, gravity, torque, inertia or motor response. The clearances refer to ideal geometric bodies only.

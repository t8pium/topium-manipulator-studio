import { type Point, deg, distance } from '../engine/types'
import { type Hit } from '../engine/geometry'
import { colors } from './Controls'

export function Materials() {
  return (
    <defs>
      <radialGradient id="leather" cx=".36" cy=".27" r=".77">
        <stop stopColor="#fff" />
        <stop offset=".68" stopColor="#f8f3e7" />
        <stop offset="1" stopColor="#b5b2ac" />
      </radialGradient>
      <linearGradient id="machined" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#fcfdff" />
        <stop offset=".075" stopColor="#c0cbd9" />
        <stop offset=".16" stopColor="#8595a7" />
        <stop offset=".23" stopColor="#dce3ed" />
        <stop offset=".6" stopColor="#adbacc" />
        <stop offset=".83" stopColor="#92a2b4" />
        <stop offset=".88" stopColor="#617085" />
        <stop offset="1" stopColor="#3e4b5f" />
      </linearGradient>
      <linearGradient id="bevel" x1="0" y1="0" x2=".42" y2="1">
        <stop stopColor="#eff5ff" />
        <stop offset=".36" stopColor="#b4c1cf" />
        <stop offset=".52" stopColor="#718096" />
        <stop offset=".67" stopColor="#acb7c6" />
        <stop offset="1" stopColor="#4c5a6b" />
      </linearGradient>
      <linearGradient id="blackmetal" x1="0" y1="0" x2=".25" y2="1">
        <stop stopColor="#455263" />
        <stop offset=".55" stopColor="#25303e" />
        <stop offset="1" stopColor="#111721" />
      </linearGradient>
      <linearGradient id="amber" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#ffe291" />
        <stop offset=".12" stopColor="#ffbd41" />
        <stop offset=".78" stopColor="#ed9a12" />
        <stop offset="1" stopColor="#a05b10" />
      </linearGradient>
      <pattern
        id="hatch"
        width="8"
        height="8"
        patternTransform="rotate(45)"
        patternUnits="userSpaceOnUse"
      >
        <rect width="8" height="8" fill="var(--danger)" opacity=".09" />
        <path d="M0 0V8" stroke="var(--danger)" strokeWidth="1.7" opacity=".45" />
      </pattern>
      <pattern
        id="ground"
        width="8"
        height="10"
        patternTransform="rotate(45)"
        patternUnits="userSpaceOnUse"
      >
        <path d="M0 0V10" stroke="var(--muted)" strokeWidth="2" />
      </pattern>
    </defs>
  )
}

function Bearing({ p, r, i, hit }: { p: Point; r: number; i: number; hit: boolean }) {
  const color = hit ? 'var(--danger)' : colors[i]
  return (
    <g transform={'translate(' + p.x + ' ' + p.y + ') scale(' + r / 30 + ')'}>
      <circle cy="2" r="30.5" fill="#0b1018" stroke="#070b11" strokeWidth="2" />
      <circle r="30" fill="url(#bevel)" stroke={hit ? color : '#aab5c2'} strokeWidth="1.3" />
      <circle r="26" fill="url(#blackmetal)" stroke="#151b25" strokeWidth="2" />
      <circle r="22" fill="none" stroke={color} strokeWidth="3.5" />
      <circle r="17" fill="url(#bevel)" stroke="#111923" strokeWidth="1.7" />
      <circle r="13.8" fill="#1a222e" stroke="#e5edf2" strokeWidth=".75" />
      <text
        y="4.5"
        textAnchor="middle"
        fill={color}
        fontFamily="var(--mono)"
        fontSize="13"
        fontWeight="600"
      >
        J{i + 1}
      </text>
      {[45, 135, 225, 315].map((a) => (
        <circle key={a} transform={'rotate(' + a + ')'} cx="28" r="1.35" fill="#243040" />
      ))}
    </g>
  )
}
export function Arm({
  points,
  hits,
  gauge,
  parallel,
}: {
  parallel?: boolean
  points: Point[]
  hits: Hit[]
  gauge: number
}) {
  const base = points[0],
    size = parallel ? Math.max(4, gauge * 0.5) : Math.max(10, gauge * 0.5)
  const joints = points.slice(0, -1)
  const hot = (i: number) => hits.some((h) => h.link === i || h.other === i)
  const firstR = parallel ? Math.min(size + 13, Math.max(10, gauge * 1.45)) : size + 14
  return (
    <g pointerEvents="none" className="arm">
      <g transform={'translate(' + base.x + ' ' + base.y + ') scale(' + firstR / 30 + ')'}>
        <rect x="-54" y="33" width="108" height="10" fill="url(#ground)" opacity=".75" />
        <path d="M-41 27L-25-8H25L41 27" fill="url(#blackmetal)" stroke="#0c1017" strokeWidth="2" />
        <rect x="-49" y="23" width="98" height="10" rx="2" fill="url(#machined)" stroke="#15202a" />
        <path d="M-56 33H56" stroke="#8393a4" strokeWidth="2" />
        {[-40, 40].map((x) => (
          <rect key={x} x={x - 4} y="18" width="8" height="5" rx="1" fill="url(#bevel)" />
        ))}
      </g>
      {joints.map((p, i) => {
        const end = points[i + 1],
          len = distance(p, end),
          theta = deg(Math.atan2(end.y - p.y, end.x - p.x))
        const last = i === joints.length - 1
        const b = last && parallel ? Math.min(size, gauge / 2) : size + 4 - i * 1.5

        const body = last && !parallel ? Math.max(0, len - 32) : len
        return (
          <g key={i} transform={'translate(' + p.x + ' ' + p.y + ') rotate(' + theta + ')'}>
            <rect
              x="0"
              y={-gauge / 2}
              width={len}
              height={gauge}
              rx={gauge / 2}
              fill={hot(i) ? 'var(--danger)' : '#6e8199'}
              opacity=".35"
            />
            <rect
              x="-2"
              y={-b}
              width={body + 4}
              height={b * 2 + 2}
              rx={b * 0.5}
              stroke={hot(i) ? 'var(--danger)' : '#080e17'}
              strokeWidth={hot(i) ? 4 : 2}
              fill={hot(i) ? '#d85351' : 'url(#machined)'}
            />
            {body > 80 && (
              <>
                <rect
                  x={30}
                  y={-b * 0.43}
                  rx={b * 0.38}
                  height={b * 0.86}
                  width={body - 60}
                  fill="#566476"
                  stroke="#e4edf3"
                  strokeWidth=".9"
                />
                <rect
                  x={31}
                  y={-b * 0.4}
                  rx={b * 0.35}
                  height={b * 0.74}
                  width={body - 62}
                  fill="url(#blackmetal)"
                  stroke="#151c25"
                  strokeWidth="1.4"
                />
                <path
                  d={'M36 0H' + (body - 36)}
                  stroke={hot(i) ? 'var(--danger)' : colors[i]}
                  strokeWidth="2.3"
                  opacity=".95"
                  strokeLinecap="round"
                />
              </>
            )}
            {body > 125 &&
              [20, body - 25].map((x) => (
                <g key={x}>
                  <rect x={x} y={-b - 1} width="7" height={2 * b + 2} fill="url(#blackmetal)" />
                  <rect x={x + 2} width="2" y={-b} height={2 * b} fill="#657389" />
                </g>
              ))}
            {last && !parallel && (
              <g transform={'translate(' + len + ' 0) scale(' + Math.min(1, len / 62) + ')'}>
                <rect
                  x="-44"
                  y="-14"
                  width="21"
                  height="28"
                  fill="url(#blackmetal)"
                  rx="3"
                  stroke="#111a25"
                />
                <path
                  d="M-30 -10L-20 -18H0L7 -12V-6H-1V-10H-16L-24 -3Z M-30 10L-20 18H0L7 12V6H-1V10H-16L-24 3Z"
                  fill="url(#amber)"
                  stroke="#412d15"
                  strokeWidth="1.5"
                />
                <rect
                  x="-36"
                  y="-17"
                  width="12"
                  height="34"
                  fill="url(#bevel)"
                  rx="2"
                  stroke="#202931"
                />
                <circle r="4.8" fill="#f9b43a" stroke="#151e28" strokeWidth="1.6" />
              </g>
            )}
          </g>
        )
      })}
      {joints.map((p, i) => (
        <Bearing key={i} p={p} r={firstR - i * 2.5} i={i} hit={hot(i) || hot(i - 1)} />
      ))}
    </g>
  )
}

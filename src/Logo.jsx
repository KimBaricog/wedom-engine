// The Wedom Engine mark: a pixel "W" on a dark tile. Same drawing as public/favicon.svg.
const W = ['X...X', 'X...X', 'X.X.X', 'X.X.X', '.X.X.']

const logoPixels = W.flatMap((row, y) => [...row].map((c, x) => (c === 'X' ? [x, y] : null)).filter(Boolean))

export default function Logo({ size = 32, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#1b2130" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="6.5" fill="none" stroke="#4c9bf5" strokeOpacity="0.35" />
      {logoPixels.map(([x, y]) => (
        <rect key={`${x},${y}`} x={6 + x * 4} y={6 + y * 4} width="4" height="4" fill="#4c9bf5" />
      ))}
    </svg>
  )
}

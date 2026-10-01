import { MARKER, type MarkerKind } from './markers'

/** A landmark's marker as a small SVG, for lists and the marker key. */
export function MarkerIcon({ kind, size = 12 }: { kind: MarkerKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-6 -6 12 12" aria-hidden className="shrink-0">
      <Marker kind={kind} x={0} y={0} r={4.5} />
    </svg>
  )
}

function Marker({ kind, x, y, r }: { kind: MarkerKind; x: number; y: number; r: number }) {
  const { color } = MARKER[kind]
  const stroke = { stroke: 'white', strokeWidth: r * 0.35 }
  if (kind === 'estimated') {
    return (
      <rect
        x={x - r * 0.8}
        y={y - r * 0.8}
        width={r * 1.6}
        height={r * 1.6}
        transform={`rotate(45 ${x} ${y})`}
        fill={color}
        {...stroke}
      />
    )
  }
  if (kind === 'confirmed') {
    return (
      <>
        <circle cx={x} cy={y} r={r} fill={color} {...stroke} />
        <circle cx={x} cy={y} r={r * 0.35} fill="white" />
      </>
    )
  }
  return <circle cx={x} cy={y} r={r} fill={color} {...stroke} />
}

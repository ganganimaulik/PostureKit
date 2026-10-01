import { BlobImage } from '@/components/BlobImage'
import type { Landmark } from '@/core'
import { MARKER, markerKind, type MarkerKind } from './markers'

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

interface LandmarkOverlayProps {
  image: Blob
  width: number
  height: number
  landmarks: readonly Landmark[]
  showLabels?: boolean
  alt: string
}

/**
 * Read-only landmarks over the stored photo (M3). The Konva editor (M4) replaces it for editing.
 * Coordinates are image px, so the SVG uses the image's size as its viewBox.
 */
export function LandmarkOverlay({
  image,
  width,
  height,
  landmarks,
  showLabels,
  alt,
}: LandmarkOverlayProps) {
  const r = Math.max(width, height) * 0.0075
  return (
    // self-start: in a grid or flex row the box must not stretch past the photo, or the SVG
    // (which keeps the photo's aspect ratio) would drift away from it.
    <div className="relative self-start overflow-hidden rounded-lg border bg-muted/40">
      <BlobImage blob={image} alt={alt} className="block h-auto w-full" />
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden
        data-testid="landmark-overlay"
      >
        {landmarks.map((landmark) => (
          <g key={landmark.id} data-landmark={landmark.id} data-kind={markerKind(landmark)}>
            <Marker kind={markerKind(landmark)} x={landmark.x} y={landmark.y} r={r} />
            {showLabels && (
              <text
                x={landmark.x + r * 1.6}
                y={landmark.y + r * 0.5}
                fontSize={r * 2.2}
                fill="black"
                stroke="white"
                strokeWidth={r * 0.5}
                paintOrder="stroke"
                fontFamily="system-ui, sans-serif"
              >
                {landmark.id}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

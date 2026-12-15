import { CAPTURE_CHECK } from '@/pose'
import type { liveResults } from './live-results'

type Reading = ReturnType<typeof liveResults>

const edges = [
  [7, 11],
  [8, 12],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [27, 31],
  [28, 32],
] as const

export function LiveSkeleton({ reading }: { reading: Reading }) {
  const { points, width, height } = reading
  if (!points) return null
  const visible = points.map((p) =>
    p.visibility >= CAPTURE_CHECK.minVisibility &&
    p.x >= 0 &&
    p.x <= width &&
    p.y >= 0 &&
    p.y <= height
      ? p
      : null,
  )
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 size-full drop-shadow-md"
      viewBox={`0 0 ${width} ${height}`}
      stroke="#5eead4"
      strokeWidth={Math.max(width, height) / 400}
    >
      {reading.plumbX != null && (
        <line
          x1={reading.plumbX}
          x2={reading.plumbX}
          y1={0}
          y2={height}
          stroke="white"
          strokeDasharray="6 5"
        />
      )}
      {edges.map(([i, j]) => {
        const a = visible[i],
          b = visible[j]
        return a && b && <line key={i + '-' + j} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      })}
      {visible.map(
        (p, i) =>
          p &&
          (i === 7 || i === 8 || i >= 11) && (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={Math.max(width, height) / 240}
              fill="white"
              stroke="#115e59"
            />
          ),
      )}
      {reading.markers?.map((p, i) => (
        <circle
          key={'marker' + i}
          cx={p.x}
          cy={p.y}
          r={Math.max(width, height) / 110}
          stroke="white"
          fill="none"
        />
      ))}
      {reading.markers?.[0] && reading.markers[1] && (
        <line
          x1={reading.markers[0].x}
          y1={reading.markers[0].y}
          x2={reading.markers[1].x}
          y2={reading.markers[1].y}
          stroke="#fbbf24"
        />
      )}
    </svg>
  )
}

export function LivePanel({
  reading,
  message,
  markers,
  toggleMarkers,
}: {
  reading?: Reading | null
  message: string
  markers?: boolean
  toggleMarkers: () => void
}) {
  return (
    <section
      aria-label="Live measurements"
      className="border-y border-white/15 bg-zinc-950 px-3 py-2"
    >
      <div className="flex items-center gap-3 text-xs">
        <strong className="shrink-0 text-teal-300">Live · Preliminary</strong>
        <span className="flex-1 text-white/80">
          {reading
            ? (reading.hint ??
              (reading.measurements.length
                ? reading.measurements.length > 3
                  ? 'Scroll for more readings'
                  : 'Edit landmarks after capture'
                : 'No reliable measurements yet'))
            : message}
        </span>
        {markers !== undefined && (
          <button
            type="button"
            aria-pressed={markers}
            onClick={toggleMarkers}
            className="shrink-0 rounded-md border border-white/30 px-2 py-2 text-amber-200"
          >
            Pelvic tilt {markers ? 'on' : 'off'}
          </button>
        )}
      </div>
      {markers && (
        <p className="mt-1 text-xs text-amber-200">
          {reading?.markers?.length === 2
            ? 'Check both marker rings. Live estimate only.'
            : 'Place two round magenta dots on the near ASIS and PSIS. Keep both visible.'}
        </p>
      )}
      <dl className="mt-1 grid max-h-[min(19svh,10rem)] min-h-12 grid-cols-2 gap-x-3 gap-y-2 overflow-y-auto overscroll-contain sm:grid-cols-3 lg:grid-cols-4">
        {reading?.measurements.map((m) => (
          <div key={m.key}>
            <dt className="text-xs text-white/80">
              {m.label}
              {m.estimated && (
                <span className="ml-1 inline-block rounded bg-amber-400/15 px-1 font-medium text-amber-200">
                  Estimated
                </span>
              )}
            </dt>
            <dd className="text-sm font-medium tabular-nums">{m.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

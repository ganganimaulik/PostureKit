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
    </svg>
  )
}

export function LivePanel({ reading, message }: { reading?: Reading | null; message: string }) {
  return (
    <section
      aria-label="Live measurements"
      className="border-y border-white/15 bg-zinc-950 px-3 py-2"
    >
      <div className="flex items-center gap-3 text-xs">
        <strong className="shrink-0 text-teal-300">Live · Preliminary</strong>
        <span className="text-white/80">
          {reading
            ? (reading.hint ??
              (reading.measurements.length
                ? 'Verify landmarks after capture'
                : 'No reliable measurements yet'))
            : message}
        </span>
      </div>
      <dl className="mt-1 flex min-h-12 gap-5 overflow-x-auto whitespace-nowrap">
        {reading?.measurements.map((m) => (
          <div key={m.key}>
            <dt className="text-xs text-white/70">{m.label}</dt>
            <dd className="font-medium tabular-nums">{m.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

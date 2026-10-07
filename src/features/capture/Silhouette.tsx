import type { Protocol, ViewKind } from '@/core'

/**
 * Static framing guide over the camera preview (docs/SPEC.md §6; no live AI in the MVP). A dark
 * under-stroke keeps the white outline visible on any background.
 */
export function Silhouette({
  kind,
  protocol,
  facing = 1,
}: {
  kind: ViewKind
  protocol: Protocol
  /** Side views: 1 if the patient faces image-right, -1 if image-left (mirrors the drawing). */
  facing?: 1 | -1
}) {
  const shapes =
    protocol === 'sitting' ? (
      <Sitting />
    ) : kind === 'feet' ? (
      <Feet />
    ) : kind === 'side' ? (
      <Side />
    ) : (
      <Front />
    )
  const viewBox =
    protocol === 'sitting' ? '0 0 100 75' : kind === 'feet' ? '0 0 80 100' : '0 0 60 100'
  const width = protocol === 'sitting' ? 100 : kind === 'feet' ? 80 : 60
  const mirror = facing === -1 && (kind === 'side' || protocol === 'sitting')
  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    >
      <g
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform={mirror ? `translate(${width} 0) scale(-1 1)` : undefined}
      >
        <g stroke="rgb(0 0 0 / 0.45)" strokeWidth={1.4}>
          {shapes}
        </g>
        <g stroke="white" strokeWidth={0.6}>
          {shapes}
        </g>
      </g>
    </svg>
  )
}

/** Front or back: head to feet between the guide lines, centred on the dashed line. */
function Front() {
  return (
    <>
      <line x1={8} y1={5} x2={52} y2={5} strokeDasharray="2 2" />
      <line x1={8} y1={95} x2={52} y2={95} strokeDasharray="2 2" />
      <line x1={30} y1={3} x2={30} y2={97} strokeDasharray="1 2" />
      <circle cx={30} cy={11} r={5} />
      <path d="M22 19 Q30 17 38 19 L40 46 L34 47 L33 92 L28 92 L27 52 L26 47 L20 46 Z" />
      <path d="M22 20 L16 44 M38 20 L44 44" />
      <path d="M33 47 L33 92" />
    </>
  )
}

/** Standing side view with a plumb line through the ankle. */
function Side() {
  return (
    <>
      <line x1={8} y1={5} x2={52} y2={5} strokeDasharray="2 2" />
      <line x1={8} y1={95} x2={52} y2={95} strokeDasharray="2 2" />
      <line x1={29} y1={3} x2={29} y2={97} strokeDasharray="1 2" />
      <circle cx={30} cy={11} r={5} />
      <path d="M26 18 Q33 19 34 26 L33 47 L32 70 L31 92 L26 92 L27 70 L25 47 L24 26 Z" />
      <path d="M31 92 L36 92" />
    </>
  )
}

/** Heel close-up: both lower legs and heels fill the frame. */
function Feet() {
  return (
    <>
      <path d="M18 4 Q14 40 22 70 L22 90 L32 90 L32 70 Q38 40 34 4" />
      <path d="M46 4 Q42 40 48 70 L48 90 L58 90 L58 70 Q66 40 62 4" />
      <line x1={6} y1={94} x2={74} y2={94} strokeDasharray="2 2" />
    </>
  )
}

/** Sitting side view with the screen in frame. */
function Sitting() {
  return (
    <>
      <circle cx={36} cy={13} r={5} />
      <path d="M33 19 L31 42 L52 42 L53 66 M31 42 L30 50" />
      <path d="M33 24 L37 33 L50 33" />
      <rect x={70} y={10} width={20} height={14} rx={1} />
      <line x1={80} y1={24} x2={80} y2={34} />
      <line x1={62} y1={34} x2={95} y2={34} />
      <line x1={5} y1={70} x2={95} y2={70} strokeDasharray="2 2" />
    </>
  )
}

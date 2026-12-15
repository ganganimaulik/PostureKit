import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Movement, MovementFrame } from '@/data'
import { detectReps, keyFrames, phaseAt, visitLabel, type Rep } from './analysis'

const seconds = (ms: number) => (ms / 1000).toFixed(2) + ' s'
const degrees = (n?: number) => (n === undefined ? '—' : Math.round(n) + '°')
const colors = { knee: '#0d9488', hip: '#d97706' }
const card = 'min-w-0 space-y-4 rounded-xl border bg-card p-4'
const select = 'max-w-full rounded-md border p-1.5 text-sm'

function useImages(visit: Movement) {
  const [images, setImages] = useState<string[]>([])
  useEffect(() => {
    const urls = visit.frames.map((frame, i) =>
      URL.createObjectURL(
        visit.media.slice(visit.frames[i - 1]?.endByte ?? 0, frame.endByte, 'image/jpeg'),
      ),
    )
    // Blob URLs are external resources allocated only after commit.
    // oxlint-disable-next-line react/set-state-in-effect
    setImages(urls)
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [visit])
  return images
}

function Plot({ series, cursor }: { series: MovementFrame[][]; cursor?: number }) {
  const duration = series[0]!.at(-1)!.ms
  return (
    <div className="text-xs text-muted-foreground">
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-right">
          {[180, 135, 90, 45, 0].map((v) => (
            <span key={v}>{v}°</span>
          ))}
        </div>
        <svg
          viewBox="0 0 500 180"
          preserveAspectRatio="none"
          className="my-2 h-40 min-w-0 flex-1 overflow-visible"
          aria-label="Knee and hip interior angles in degrees"
        >
          {[0, 45, 90, 135, 180].map((y) => (
            <line key={y} x2="500" y1={y} y2={y} stroke="currentColor" opacity=".2" />
          ))}
          {series.map((frames, n) => {
            const start = frames[0]!.ms
            const length = frames.at(-1)!.ms - start
            return (['knee', 'hip'] as const).map((joint) => {
              const d = frames
                .map(({ pose, ms }, i) =>
                  pose
                    ? `${frames[i - 1]?.pose ? 'L' : 'M'}${(500 * (ms - start)) / length} ${180 - pose[joint]}`
                    : '',
                )
                .join(' ')
              return (
                <path
                  key={joint + n}
                  d={d}
                  fill="none"
                  stroke={colors[joint]}
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray={n ? '5 5' : undefined}
                />
              )
            })
          })}
          {cursor !== undefined && (
            <line
              x1={(500 * cursor) / duration}
              x2={(500 * cursor) / duration}
              y2="180"
              stroke="currentColor"
              strokeWidth="2"
            />
          )}
        </svg>
      </div>
      <div className="ml-9 flex justify-between">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <span key={t}>{cursor === undefined ? t * 100 + '%' : seconds(t * duration)}</span>
        ))}
      </div>
    </div>
  )
}

function Legend({ frame }: { frame?: MovementFrame }) {
  return (
    <div className="flex gap-5 text-sm font-medium tabular-nums">
      {(['knee', 'hip'] as const).map((joint) => (
        <span key={joint} className="flex items-center gap-2 capitalize">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[joint] }} />
          {joint} {frame && degrees(frame.pose?.[joint])}
        </span>
      ))}
    </div>
  )
}

const Comparison = memo(function Comparison({
  visits,
  current,
  index,
}: {
  visits: Movement[]
  current: Movement
  index: number
}) {
  const [choice, setChoice] = useState('')
  const options = useMemo(
    () =>
      visits.flatMap((v) =>
        detectReps(v.frames).map((rep, i) => ({
          v,
          rep,
          id: v.id + ':' + i,
          label: (v.id === current.id ? 'This visit' : visitLabel(v)) + ' · Rep ' + (i + 1),
        })),
      ),
    [visits, current],
  )
  const active = options.find((o) => o.id === current.id + ':' + index)!
  const others = options.filter((o) => o !== active)
  const reference = others.find((o) => o.id === choice) ?? others[0]
  if (!reference)
    return (
      <p className="text-sm text-muted-foreground">
        Record another squat to compare repetitions or visits.
      </p>
    )
  const pair = [active, reference]
  return (
    <section className={card}>
      <h2 className="font-semibold">Compare repetitions</h2>
      <label className="block text-sm">
        Compare rep {index + 1} with{' '}
        <select className={select} value={reference.id} onChange={(e) => setChoice(e.target.value)}>
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid items-center gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <Legend />
          <Plot series={pair.map(({ v, rep }) => v.frames.slice(rep.start, rep.end + 1))} />
          <p className="text-xs text-muted-foreground">
            Each trace spans one repetition from standing to standing. Dashed lines show the
            comparison.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead>
              <tr>
                <th className="text-left">Metric</th>
                <th>Rep {index + 1}</th>
                <th>Comparison</th>
              </tr>
            </thead>
            <tbody>
              {['Descent', 'Ascent', 'Total time', 'Knee at bottom', 'Hip at bottom'].map(
                (label, i) => (
                  <tr key={label} className="border-t">
                    <td className="py-2 text-left">{label}</td>
                    {pair.map(({ id, v, rep }) => {
                      const a = v.frames[rep.start]!,
                        b = v.frames[rep.bottom]!,
                        c = v.frames[rep.end]!
                      return (
                        <td key={id}>
                          {
                            [
                              seconds(b.ms - a.ms),
                              seconds(c.ms - b.ms),
                              seconds(c.ms - a.ms),
                              degrees(b.pose?.knee),
                              degrees(b.pose?.hip),
                            ][i]
                          }
                        </td>
                      )
                    })}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
})

export function Review({ visit, visits }: { visit: Movement; visits: Movement[] }) {
  const { frames, width, height } = visit
  const images = useImages(visit)
  const reps = useMemo(() => detectReps(frames), [frames])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(0.5)
  const [overlay, setOverlay] = useState(true)
  const position = useRef(0)
  const last = frames.length - 1
  const frame = frames[index]!
  const repIndex = Math.max(
    0,
    reps.findLastIndex((r) => r.start <= index),
  )
  const rep = reps[repIndex]
  function seek(i: number) {
    setPlaying(false)
    position.current = frames[i]!.ms
    setIndex(i)
  }
  useEffect(() => {
    if (!playing) return
    let previous = performance.now()
    let handle: number
    function tick(now: number) {
      position.current += Math.max(0, now - previous) * rate
      previous = now
      const i = frames.findLastIndex((f) => f.ms <= position.current)
      setIndex(i)
      if (i === last) setPlaying(false)
      else handle = requestAnimationFrame(tick)
    }
    handle = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(handle)
  }, [frames, last, playing, rate])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <div className="flex justify-between text-sm">
            <strong>{phaseAt(frames, reps, index)}</strong>
            <label>
              <input
                type="checkbox"
                checked={overlay}
                onChange={(e) => setOverlay(e.target.checked)}
              />{' '}
              Joint overlay
            </label>
          </div>
          <svg
            className="h-[38vh] w-full rounded-lg bg-black"
            viewBox={`0 0 ${width} ${height}`}
            aria-label="Recorded squat frame"
          >
            <image href={images[index]} width={width} height={height} />
            {overlay && frame.pose && (
              <g stroke="white" strokeWidth="2">
                <polyline
                  points={frame.pose.points.map((p) => p.x + ',' + p.y).join(' ')}
                  fill="none"
                  stroke="#5eead4"
                  strokeWidth="4"
                />
                {frame.pose.points.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r="6"
                    fill={i === 1 ? colors.hip : i === 2 ? colors.knee : 'white'}
                  />
                ))}
                {(['hip', 'knee'] as const).map((joint, i) => {
                  const point = frame.pose!.points[i + 1]!
                  const left = point.x > width * 0.7
                  return (
                    <text
                      key={joint}
                      x={point.x + (left ? -12 : 12)}
                      y={Math.max(24, point.y - 8)}
                      textAnchor={left ? 'end' : 'start'}
                      fontSize="22"
                      fontWeight="bold"
                      stroke="black"
                      strokeWidth="4"
                      paintOrder="stroke"
                      fill="white"
                    >
                      {degrees(frame.pose![joint])}
                    </text>
                  )
                })}
              </g>
            )}
          </svg>
          <input
            type="range"
            aria-label="Recording frame"
            className="block w-full"
            min={0}
            max={last}
            value={index}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Button
              onClick={() => {
                if (index === last) seek(0)
                setPlaying(!playing)
              }}
            >
              {playing ? 'Pause' : 'Play'}
            </Button>
            <Button
              variant="outline"
              disabled={!index}
              onClick={() => seek(index - 1)}
              aria-label="Previous frame"
            >
              −1
            </Button>
            <Button
              variant="outline"
              disabled={index === last}
              onClick={() => seek(index + 1)}
              aria-label="Next frame"
            >
              +1
            </Button>
            <select
              className={select}
              aria-label="Playback speed"
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            >
              {[0.25, 0.5, 1].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <span className="ml-auto text-xs tabular-nums">
              {seconds(frame.ms)} / {seconds(frames[last]!.ms)}
            </span>
          </div>
        </section>
        <section className={card}>
          <h2 className="font-semibold">Joint angles</h2>
          <Legend frame={frame} />
          <Plot series={[frames]} cursor={frame.ms} />
          <p className="text-xs text-muted-foreground">
            Estimated interior angles. Gaps indicate missing tracking. Verify the overlay before
            interpreting measurements.
          </p>
          {rep ? (
            <KeyFrames {...{ frames, images, rep, seek }} reps={reps} selected={repIndex} />
          ) : (
            <p className="rounded-lg bg-muted p-3 text-sm">
              No complete squat detected. Check the camera side, keep the whole body visible and
              pause briefly in standing before and after each squat.
            </p>
          )}
        </section>
      </div>
      {rep && <Comparison visits={visits} current={visit} index={repIndex} />}
    </div>
  )
}

function KeyFrames({
  frames,
  images,
  rep,
  reps,
  selected,
  seek,
}: {
  frames: MovementFrame[]
  images: string[]
  rep: Rep
  reps: Rep[]
  selected: number
  seek: (i: number) => void
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Key frames</h2>
        {reps.map((r, i) => (
          <Button
            key={r.start}
            size="sm"
            variant={i === selected ? 'default' : 'outline'}
            onClick={() => seek(r.bottom)}
          >
            Rep {i + 1}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-1">
        {keyFrames(frames, rep).map((f, i) => (
          <button
            key={i}
            className="cursor-pointer space-y-1 rounded text-xs hover:underline"
            onClick={() => seek(f)}
          >
            <img src={images[f]} alt="" className="h-20 w-full rounded bg-black object-contain" />
            <span>{['Start', 'Descent', 'Bottom', 'Ascent', 'Finish'][i]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

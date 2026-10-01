import { CartesianGrid, Line, LineChart, ReferenceArea, Tooltip, XAxis, YAxis } from 'recharts'
import { round1 } from '@/core'
import { formatDate } from '@/lib/format'
import type { TrendSeries } from './trends'

const UNIT_SUFFIX = { deg: '°', cm: ' cm' } as const

/**
 * One measurement over the patient's finalized assessments (recharts, loaded with this
 * component only). The shaded band is the normal range stored with the latest assessment.
 */
export default function TrendChart({ series, label }: { series: TrendSeries; label: string }) {
  const unit = UNIT_SUFFIX[series.unit]
  const data = series.points.map((point) => ({
    date: formatDate(point.date),
    value: round1(point.plotted),
  }))
  const { normalMin, normalMax } = series.range ?? {}
  const low = normalMin ?? (series.symmetric ? 0 : undefined)
  return (
    <LineChart
      data={data}
      responsive
      style={{ width: '100%', height: 240 }}
      margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
      title={`${label} over time`}
      accessibilityLayer
    >
      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
      <XAxis
        dataKey="date"
        tick={{ fontSize: 12 }}
        stroke="var(--muted-foreground)"
        padding={{ left: 32, right: 32 }}
      />
      {/* Room around the values, so points never sit on the chart's edge. */}
      <YAxis
        unit={unit}
        width={60}
        tick={{ fontSize: 12 }}
        stroke="var(--muted-foreground)"
        domain={[(min: number) => Math.floor(min - 2), (max: number) => Math.ceil(max + 2)]}
      />
      {(low !== undefined || normalMax !== undefined) && (
        <ReferenceArea
          y1={low}
          y2={normalMax}
          ifOverflow="extendDomain"
          fill="#16a34a"
          fillOpacity={0.1}
          stroke="none"
        />
      )}
      <Tooltip
        formatter={(value) => [`${String(value)}${unit}`, series.symmetric ? 'Size' : 'Value']}
      />
      <Line
        type="monotone"
        dataKey="value"
        stroke="var(--primary)"
        strokeWidth={2}
        dot={{ r: 4 }}
        isAnimationActive={false}
      />
    </LineChart>
  )
}

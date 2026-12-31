import { useMemo, useState } from 'react'

const DONUT_COLORS = ['var(--primary)', 'var(--primary-soft)', '#6366f1', '#ec4899', '#38bdf8', '#10b981']

function aggregateSeries(daily = [], mode = 'day') {
  if (!Array.isArray(daily) || daily.length === 0) return []
  if (mode === 'day') return daily

  const buckets = new Map()
  for (const item of daily) {
    const d = new Date(`${item.date}T00:00:00`)
    if (Number.isNaN(d.getTime())) continue
    let key = item.date
    if (mode === 'week') {
      const start = new Date(d)
      start.setDate(d.getDate() - d.getDay())
      key = start.toISOString().slice(0, 10)
    } else if (mode === 'month') {
      key = item.date.slice(0, 7)
    }
    buckets.set(key, (buckets.get(key) || 0) + (item.count || 0))
  }
  return Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, count]) => ({ date, count }))
}

export function ReportsAreaChart({ dailyReports = [], granularity = 'day' }) {
  const [hoveredIdx, setHoveredIdx] = useState(null)
  const points = useMemo(() => aggregateSeries(dailyReports, granularity), [dailyReports, granularity])

  if (points.length === 0) {
    return <p className='ts-muted'>Sin denuncias registradas en este período.</p>
  }

  const width = 560
  const height = 210
  const padX = 36
  const padY = 20
  const maxVal = Math.max(1, ...points.map((p) => p.count))
  const stepX = points.length > 1 ? (width - padX * 2) / (points.length - 1) : 0

  const coords = points.map((p, i) => {
    const x = points.length > 1 ? padX + i * stepX : width / 2
    const y = height - padY - (p.count / maxVal) * (height - padY * 2)
    return { x, y, ...p }
  })

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ')
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`
      : ''

  const active = hoveredIdx !== null && coords[hoveredIdx] ? coords[hoveredIdx] : null

  return (
    <div className='ts-chart-wrap'>
      <svg viewBox={`0 0 ${width} ${height}`} className='ts-area-svg' role='img' aria-label='Evolución de denuncias'>
        <defs>
          <linearGradient id='tsAreaGrad' x1='0' y1='0' x2='0' y2='1'>
            <stop offset='0%' stopColor='var(--primary)' stopOpacity='0.42' />
            <stop offset='100%' stopColor='var(--primary)' stopOpacity='0.02' />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = height - padY - ratio * (height - padY * 2)
          const label = Math.round(maxVal * ratio)
          return (
            <g key={ratio}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke='var(--border)' strokeDasharray='3 3' />
              <text x={padX - 8} y={y + 4} textAnchor='end' fill='var(--text-muted)' fontSize='10'>{label}</text>
            </g>
          )
        })}

        {areaPath && <path d={areaPath} fill='url(#tsAreaGrad)' />}
        {coords.length > 1 && (
          <path d={linePath} fill='none' stroke='var(--primary-soft)' strokeWidth='2.5' strokeLinecap='round' strokeLinejoin='round' />
        )}

        {coords.map((c, idx) => (
          <g key={c.date}>
            <circle
              cx={c.x}
              cy={c.y}
              r={hoveredIdx === idx ? 5.5 : 3.5}
              fill={hoveredIdx === idx ? 'var(--on-primary)' : 'var(--primary-soft)'}
              stroke='var(--primary)'
              strokeWidth='2'
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          </g>
        ))}

        {coords.length > 0 && (
          <>
            <text x={coords[0].x} y={height - 4} textAnchor='start' fill='var(--text-muted)' fontSize='10'>{coords[0].date}</text>
            {coords.length > 1 && (
              <text x={coords[coords.length - 1].x} y={height - 4} textAnchor='end' fill='var(--text-muted)' fontSize='10'>
                {coords[coords.length - 1].date}
              </text>
            )}
          </>
        )}
      </svg>
      {active && (
        <div className='ts-chart-tooltip'>
          <strong>{active.date}</strong> · {active.count} {active.count === 1 ? 'denuncia' : 'denuncias'}
        </div>
      )}
    </div>
  )
}

export function CategoryDonutChart({ categories = [] }) {
  const total = categories.reduce((acc, c) => acc + (c.count || 0), 0)
  if (total === 0) {
    return <p className='ts-muted'>Sin categorías registradas en este período.</p>
  }

  const radius = 52
  const circumference = 2 * Math.PI * radius
  const segments = categories.slice(0, 6).reduce(
    (acc, item, idx) => {
      const pct = (item.count || 0) / total
      const dash = pct * circumference
      const next = {
        ...item,
        pct: Math.round(pct * 100),
        dash,
        offset: acc.offset,
        color: DONUT_COLORS[idx % DONUT_COLORS.length]
      }
      return { offset: acc.offset + dash, items: [...acc.items, next] }
    },
    { offset: 0, items: [] }
  ).items

  return (
    <div className='ts-donut-layout'>
      <svg viewBox='0 0 140 140' className='ts-donut-svg' role='img' aria-label='Distribución de denuncias por categoría'>
        <circle cx='70' cy='70' r={radius} fill='none' stroke='var(--border)' strokeWidth='16' />
        {segments.map((seg) => (
          <circle
            key={seg.category}
            cx='70'
            cy='70'
            r={radius}
            fill='none'
            stroke={seg.color}
            strokeWidth='16'
            strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
            strokeDashoffset={-seg.offset}
            transform='rotate(-90 70 70)'
          />
        ))}
        <text x='70' y='67' textAnchor='middle' fill='var(--text)' fontSize='20' fontWeight='700'>{total}</text>
        <text x='70' y='83' textAnchor='middle' fill='var(--text-muted)' fontSize='10'>Total</text>
      </svg>

      <ul className='ts-donut-legend'>
        {segments.map((seg) => (
          <li key={seg.category} className='ts-donut-legend__item'>
            <span className='ts-donut-dot' style={{ backgroundColor: seg.color }} />
            <span className='ts-donut-label'>{seg.category}</span>
            <strong>{seg.pct}%</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function MiniSparkline({ values = [] }) {
  const safe = values.length >= 2 ? values : [0, 1, 0, 2, 1]
  const max = Math.max(1, ...safe)
  const w = 100
  const h = 28
  const step = w / (safe.length - 1)
  const pts = safe.map((v, i) => `${i * step},${h - (v / max) * (h - 4) - 2}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className='ts-sparkline' aria-hidden='true'>
      <polyline fill='none' stroke='var(--primary-soft)' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' points={pts} />
    </svg>
  )
}

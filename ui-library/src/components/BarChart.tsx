import type { ReactElement } from 'react'

export type BarChartItem = { label: string, value: number }
export type BarChartProps = { data: readonly BarChartItem[], title?: string }

/** Values are counts: each bar shows its share of the sum of valid values. */
export function BarChart({ data, title = 'Распределение ответов' }: BarChartProps): ReactElement {
  const values: BarChartItem[] = data.map(({ label, value }) => ({
    label,
    value: Number.isFinite(value) && value > 0 ? value : 0
  }))
  const total: number = values.reduce((sum, item) => sum + item.value, 0)

  return (
    <figure aria-label={title} style={{ margin: 0 }}>
      {values.length === 0 ? <p role="status">Нет данных для диаграммы</p> : (
        <ul className="results" style={{ listStyle: 'none', margin: 0, padding: '14px 0', display: 'grid', gap: 28 }}>
          {values.map((item, index) => {
            const share: number = total === 0 ? 0 : item.value / total * 100
            const percentage: number = Math.round(share)

            return (
              <li key={index} className="result-item">
                <div className="result-label" style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
                  <span>{item.label}</span><strong>{percentage}%</strong>
                </div>
                <div role="meter" aria-label={item.label} aria-valuemin={0} aria-valuemax={100}
                  aria-valuenow={percentage} aria-valuetext={`${item.value} голосов, ${percentage}%`}
                  style={{ height: 14, background: 'var(--track, #edf0f8)', borderRadius: 99, overflow: 'hidden', marginTop: 10 }}>
                  <div data-testid="bar-fill" style={{ width: `${share}%`, height: '100%', background: 'var(--bar, #6573e0)', borderRadius: 99 }} />
                </div>
                <small>{item.value} голосов</small>
              </li>
            )
          })}
        </ul>
      )}
    </figure>
  )
}

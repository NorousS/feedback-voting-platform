import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { BarChart } from './BarChart'

afterEach(cleanup)

describe('BarChart', () => {
  it('renders counts, percentages and proportional widths', () => {
    render(<BarChart title="Ответы" data={[{ label: 'Да', value: 3 }, { label: 'Нет', value: 1 }]} />)
    expect(screen.getByRole('figure', { name: 'Ответы' })).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Да' })).toHaveAttribute('aria-valuenow', '75')
    expect(screen.getByRole('meter', { name: 'Нет' })).toHaveAttribute('aria-valuetext', '1 голосов, 25%')
    expect(screen.getByText('3 голосов')).toBeInTheDocument()
    expect(screen.getAllByTestId('bar-fill')[0]).toHaveStyle({ width: '75%' })
    expect(screen.getAllByTestId('bar-fill')[1]).toHaveStyle({ width: '25%' })
  })

  it('renders an empty data message and default title', () => {
    render(<BarChart data={[]} />)
    expect(screen.getByRole('figure', { name: 'Распределение ответов' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Нет данных')
    expect(screen.queryByRole('meter')).not.toBeInTheDocument()
  })

  it('handles all zero counts without invalid widths', () => {
    render(<BarChart data={[{ label: 'Пока нет голосов', value: 0 }]} />)
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByTestId('bar-fill')).toHaveStyle({ width: '0%' })
  })

  it('normalizes negative and non-finite values and permits duplicate labels', () => {
    render(<BarChart data={[
      { label: 'Вариант', value: -2 }, { label: 'Вариант', value: Number.NaN },
      { label: '∞', value: Number.POSITIVE_INFINITY }, { label: 'Ответ', value: 2 }
    ]} />)
    expect(screen.getAllByRole('meter').map((meter) => meter.getAttribute('aria-valuenow'))).toEqual(['0', '0', '0', '100'])
  })

  it('updates when new votes arrive and rounds percentage labels', () => {
    const { rerender } = render(<BarChart data={[{ label: 'Да', value: 1 }, { label: 'Нет', value: 2 }]} />)

    expect(screen.getByRole('meter', { name: 'Да' })).toHaveAttribute('aria-valuenow', '33')
    rerender(<BarChart data={[{ label: 'Да', value: 2 }, { label: 'Нет', value: 2 }]} />)
    expect(screen.getByRole('meter', { name: 'Да' })).toHaveAttribute('aria-valuenow', '50')
  })
})

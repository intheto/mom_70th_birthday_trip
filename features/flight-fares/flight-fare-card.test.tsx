import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { FlightFareCard } from './flight-fare-card';

function row(day: string, total: number | null) {
  return {
    day, total, checked_at: day + 'T04:00:00+09:00', state: total ? 'found' : 'failed',
    airport: 'ICN', outbound: 'KE729 · 06:55', inbound: 'KE726 · 18:15',
  };
}

it('누락일은 선을 끊고 이전 성공 금액을 유지하며 과거 기록을 보존한다', () => {
  render(<FlightFareCard today="2026-12-17" records={[
    row('2026-12-17', null), row('2026-12-16', 6700000), row('2026-12-15', null),
    row('2026-12-14', 6800000), row('2026-12-13', 6800000), row('2026-11-17', 1000000),
  ]} />);
  expect(screen.getByRole('status')).toHaveTextContent('실패');
  expect(screen.getByText(/2026.12.16 04:00/)).toBeVisible();
  expect(screen.getByText(/100,000원 하락/)).toBeVisible();
  const chart = screen.getByRole('img');
  expect(chart.querySelectorAll('circle')).toHaveLength(4);
  expect(chart.querySelectorAll('g line')).toHaveLength(2);
  expect(screen.getByText('최저 1,000,000원')).toBeVisible();
});

it('한 번만 조회했을 때 가짜 변동을 만들지 않는다', () => {
  render(<FlightFareCard today="2026-12-17" records={[row('2026-12-17', 6900000)]} />);
  expect(screen.getByRole('img').querySelectorAll('circle')).toHaveLength(1);
  expect(screen.getByRole('img').querySelectorAll('text')[0]).toHaveTextContent('6,900,000원');
  expect(screen.getByRole('img').querySelectorAll('text')[1]).toHaveTextContent('12/17');
  expect(screen.getByRole('img').querySelector('g line')).toBeNull();
});

it('가격이 같아도 그래프가 표시된다', () => {
  render(<FlightFareCard today="2026-12-17" records={[row('2026-12-17', 10), row('2026-12-16', 10)]} />);
  expect(screen.getByText(/변동 없음/)).toBeVisible();
  expect(screen.getByRole('img').innerHTML).not.toContain('NaN');
});

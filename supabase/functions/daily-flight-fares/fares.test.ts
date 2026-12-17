import { expect, it } from 'vitest';
import { lowestFare } from './fares';

function offer(number: string, price: number, time: string, token?: string, airport = 'ICN') {
  return {
    price, departure_token: token,
    flights: [{
      airline: 'Korean Air', flight_number: number,
      departure_airport: {
        id: token ? airport : 'KIX',
        time: (token ? '2027-05-13 ' : '2027-05-16 ') + time,
      },
      arrival_airport: { id: token ? 'KIX' : airport },
    }],
  };
}

it('같은 편으로 귀국할 때의 두 묶음 왕복 총액을 비교한다', async () => {
  const result = await lowestFare(async params => {
    expect(params.get('currency')).toBe('KRW');
    const airport = params.get('departure_id');
    expect(['ICN', 'GMP']).toContain(airport);
    const a = params.get('adults') === '4';
    expect(params.get('children')).toBe(a ? '1' : '2');
    const token = params.get('departure_token');
    if (!token) return { best_flights: [airport === 'ICN'
      ? offer('KE 729', 2000000, '06:55', a ? 'i1' : 'i2')
      : offer('KE 2117', 3000000, '09:15', a ? 'g1' : 'g2', 'GMP')] };
    expect(token.endsWith(a ? '1' : '2')).toBe(true);
    if (token.startsWith('g')) return { other_flights: [
      offer('KE 2120', a ? 3400000 : 3150000, '19:35', undefined, 'GMP'),
    ] };
    return { other_flights: [
      offer(a ? 'KE 734' : 'KE 726', 2000000, '18:15'),
      offer('KE 730', 3600000, '19:10'),
      offer('KE 731', 500000, '17:59'),
    ] };
  });
  expect(result).toEqual({ airport: 'GMP', outbound: 'KE2117 · 09:15', inbound: 'KE2120 · 19:35', total: 6550000 });
});

it('다른 회사 운항, 경유편, 오후 출발 및 다른 공항 귀국은 합산하지 않는다', async () => {
  const codeShare = offer('KE 100', 1000, '18:15');
  const transfer = offer('KE 101', 1200, '18:15');
  transfer.flights.push(transfer.flights[0]);
  const result = await lowestFare(async params => params.has('departure_token')
    ? { best_flights: [
      { ...codeShare, extensions: ['Operated by Jin Air'] }, transfer,
      offer('KE 2120', 1234, '19:35', undefined, 'GMP'),
    ] }
    : { best_flights: [offer('KE 729', 1000, '06:55', 'i'), offer('KE 100', 500, '12:00', 'x')] });
  expect(result).toBeNull();
});

it('검색 오류와 일치하는 항공편 없음을 구별한다', async () => {
  await expect(lowestFare(async () => ({ error: 'limit' }))).rejects.toThrow();
  await expect(lowestFare(async () => ({}))).resolves.toBeNull();
});

it('인천 한 묶음이 비어도 두 묶음이 모두 조회된 김포 왕복편을 사용한다', async () => {
  const result = await lowestFare(async params => {
    const a = params.get('adults') === '4';
    if (params.get('departure_id') === 'ICN') {
      return a ? { best_flights: [offer('KE 729', 3644800, '06:55', 'i1')] }
        : { error: "Google Flights hasn't returned any results for this query." };
    }
    const price = a ? 3702400 : 3543300;
    return { best_flights: [params.has('departure_token')
      ? offer('KE 2120', price, '19:35', undefined, 'GMP')
      : offer('KE 2115', price, '08:10', 'g', 'GMP')] };
  });
  expect(result?.total).toBe(7245700);
  expect(result?.airport).toBe('GMP');
});

it('인천의 빈 응답만 넓게 재조회하고 귀국편에도 같은 조건을 전달한다', async () => {
  const result = await lowestFare(async params => {
    if (params.get('departure_id') === 'GMP') return {};
    const a = params.get('adults') === '4';
    const broad = !params.has('include_airlines');
    const returning = params.has('departure_token');
    if (!a && !returning && !broad) return {};
    expect(broad).toBe(!a);
    const price = a ? 3644800 : 3488600;
    return { best_flights: returning
      ? [offer('KE 726', price, '18:15'), offer('LJ 002', 5000, '18:20')]
      : [offer('KE 729', price, '06:55', 'i'), offer('KE 725', 7000, '14:00', 'late')] };
  });
  expect(result).toEqual({ airport: 'ICN', outbound: 'KE729 · 06:55', inbound: 'KE726 · 18:15', total: 7133400 });
});

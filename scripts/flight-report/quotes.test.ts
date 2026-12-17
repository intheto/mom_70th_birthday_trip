import { expect, it } from 'vitest';
import { compare, webtourQuote } from './quotes';

const detail = `인천간사이 대한항공
0729편 인천
2027.05.13(목) 06:55 간사이
2027.05.13(목) 09:00 일반석 OK
간사이인천 대한항공
0726편 간사이
2027.05.16(일) 18:15 인천
2027.05.16(일) 20:05 일반석 OK
총 항공 예상요금
성인4명 2,962,000원
소아1명 614,000원
총 항공 예상요금
성인 4인 / 소아 1인 / 유아 0인
웹투어특가
3,576,000원`;

it('표시된 인원, 편명, 소아와 성인 총액을 검사한다', () => {
  expect(webtourQuote(detail, 4)).toEqual({
    airport: 'ICN', outbound: 'KE729 · 06:55', inbound: 'KE726 · 18:15',
    source: '웹투어 특가', price: 3576000,
  });
  expect(webtourQuote(detail.replace('웹투어특가','성인/우리카드'),4)?.source).toBe('웹투어 · 성인/우리카드');
  expect(webtourQuote(detail, 3)).toBeNull();
  for (const [from, to] of [['614,000', '514,000'], ['18:15', '17:55'], ['06:55', '13:00'],
    ['웹투어특가', '삼성카드'], ['대한항공', '진에어'], ['일반석', '비즈니스석']]) {
    expect(webtourQuote(detail.replace(from, to), 4)).toBeNull();
  }
});

it('두 그룹의 동일 판매처와 왕복 편명만 합산하고 최저 합계 순으로 정렬한다', () => {
  const a = webtourQuote(detail, 4)!;
  const b = { ...a, price: 3449500 };
  const other = { ...a, outbound: 'KE723 · 09:35', price: 3631200 };
  const rows = compare([other, a], [{ ...other, price: 3502400 }, b]);
  expect(rows.map(r => r.total)).toEqual([7025500, 7133600]);
  expect(compare([a], [{ ...b, source: 'Google 항공편' }, { ...b, inbound: 'KE734 · 19:45' }])).toEqual([]);
});

export const cardIssuers = ['현대', '신한', '우리', '하나', '카카오뱅크', '토스', '롯데'] as const;

export function webtourSource(label: string) {
  if (label === '웹투어특가') return '웹투어 특가';
  if (label === '일반요금') return '웹투어 일반요금';
  return cardIssuers.some(issuer => label.includes(issuer)) ? '웹투어 · ' + label : null;
}

export type Option = {
  airport: string; outbound: string; inbound: string; source: string; price: number;
};

export function compare(first: Option[], second: Option[]) {
  const rows = [];
  for (const a of first) {
    const b = second.find(x => a.source === x.source && a.airport === x.airport &&
      a.outbound === x.outbound && a.inbound === x.inbound);
    if (!b || ![a.price, b.price].every(n => Number.isSafeInteger(n) && n > 0)) continue;
    const { source, airport, outbound, inbound } = a;
    rows.push({ source, airport, outbound, inbound, groupA: a.price, groupB: b.price, total: a.price + b.price });
  }
  return rows.sort((a, b) => a.total - b.total || a.outbound.localeCompare(b.outbound));
}

export function webtourQuote(text: string, adults: number): Option | null {
  // 그룹별 예상 총액과 성인·소아 소계를 모두 확인한다.
  const fare = text.match(/총 항공 예상요금\s+성인\s*(\d+)인\s*\/\s*소아\s*(\d+)인\s*\/\s*유아\s*0인\s+([^\n]{1,70}?)\s+([\d,]+)원/);
  const source = fare && webtourSource(fare[3].trim());
  if (!fare || !source || Number(fare[1]) !== adults || Number(fare[2]) !== 5 - adults) return null;
  const amount = (value?: string) => Number(value?.replaceAll(',', ''));
  const adult = amount(text.match(/성인\d+명[^\n]*?\s([\d,]+)원/)?.[1]);
  const child = amount(text.match(/소아\d+명[^\n]*?\s([\d,]+)원/)?.[1]);
  const price = amount(fare[4]);
  if (adult + child !== price || !adult || !child) return null;
  const legs = [...text.matchAll(/(인천|김포|간사이)(인천|김포|간사이)\s+대한항공\s+0*(\d+)편\s+\S+\s+2027\.05\.(13|16)\(.\) (\d\d:\d\d)[^\n]*\n[^\n]*일반석\s+OK/g)];
  if (legs.length !== 2 || /공동운항|실제 운항사/.test(text.split('총 항공 예상요금')[0])) return null;
  const [out, back] = legs;
  const airport = out[1] === '인천' ? 'ICN' : 'GMP';
  if (out[1] === '간사이' || out[2] !== '간사이' || back[1] !== '간사이' || out[1] !== back[2] ||
      out[4] !== '13' || back[4] !== '16' || out[5] >= '12:00' || back[5] < '18:00') return null;
  return { airport, outbound: 'KE' + out[3] + ' · ' + out[5], inbound: 'KE' + back[3] + ' · ' + back[5],
    source, price };
}

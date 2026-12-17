import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { googleFlights, webtour } from './browser';
import links from './google-search-links.json';
import { compare } from './quotes';

export function koreaDay(date = new Date()) {
  return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
}

export function research(web: Awaited<ReturnType<typeof webtour>>[], google: Awaited<ReturnType<typeof googleFlights>>) {
  const direct = compare(web[0].prices, web[1].prices);
  const other = compare(...google.groups);
  const options = [...direct, ...other].sort((a,b) => a.total - b.total);
  const coverage = [
    direct.length ? '웹투어 ' + direct.length + '개 조합 확인' +
      (direct.length < Math.max(...web.map(g => g.count)) ? ' (일부 미확인)' : '') : '웹투어 총액 미확인',
    other.length ? 'Google 항공편 ' + other.length + '개 조합 확인' : 'Google 항공편 ' + google.status,
  ];
  return { checkedAt: new Date().toISOString(), coverage, options };
}

export function createDraft(report: ReturnType<typeof research>) {
  mkdirSync('.flight-reports', { recursive: true });
  writeFileSync('.flight-reports/' + koreaDay() + '.json', JSON.stringify(report), { mode: 0o600 });
  console.log(JSON.stringify({ coverage: report.coverage, options: report.options.map(o =>
    [o.source, o.airport, o.outbound, o.inbound, o.total]) }));
}

export async function scan() {
  const web = [];
  for (const adults of [4, 3]) {
    const group = await webtour(adults);
    if (group.prices.length > 0 && group.count > group.prices.length) {
      await webtour(adults, group.prices);
    }
    web.push(group);
  }
  createDraft(research(web, await googleFlights(links)));
}

export async function publish(note: string) {
  const day = koreaDay();
  const report: ReturnType<typeof research> = JSON.parse(readFileSync('.flight-reports/' + day + '.json', 'utf8'));
  if (koreaDay(new Date(report.checkedAt)) !== day || Date.now() - Date.parse(report.checkedAt) > 3600000) {
    throw new Error('오늘 조회한 최신 자료가 필요합니다.');
  }
  if (!note.trim() || note.length > 180 || /[0-9]|https?:/i.test(note)) throw new Error('숫자와 링크 없이 한두 문장으로 요약해 주세요.');
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const best = report.options[0];
  const { data: previous, error } = await db.from('daily_flight_fares').select('state, total, report').eq('day', day).maybeSingle();
  if (error) throw new Error('기존 기록 조회 실패');
  if (previous?.state === 'found' && (!best || (previous.report && (previous.total < best.total || previous.report.version === 2)))) {
    console.log('이미 저장된 오늘의 조회 결과 유지', previous.total);
    return;
  }
  const { data, error: saveError } = await db.from('daily_flight_fares').upsert({
    day, checked_at: report.checkedAt, state: best ? 'found' : 'failed', request_token: null,
    airport: best?.airport ?? null, outbound: best?.outbound ?? null, inbound: best?.inbound ?? null,
    total: best?.total ?? null, report: { ...report, version: 2, note, previousTotal: previous?.total ?? null },
  }, { onConflict: 'day' }).select('day, state, total').single();
  if (saveError || !data || data.total !== (best?.total ?? null)) throw new Error('저장 결과 확인 실패');
  console.log(JSON.stringify(data));
}

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { Database } from '@/lib/supabase/database.types';

type FareRow = Database['public']['Tables']['daily_flight_fares']['Row'];
type RecordRow = Omit<FareRow, 'request_token' | 'report'> & { report?: FareRow['report'] };
type Quote = RecordRow & { total: number };

const won = (price: number) => price.toLocaleString('ko-KR') + '원';
const shortDate = (day: string) => day.slice(5).replace('-', '/');

function PriceReport({ report }: { report: NonNullable<RecordRow['report']> }) {
  const [best] = report.options;
  const issuers = ['현대', '신한', '우리', '하나', '카카오뱅크', '토스', '롯데'];
  const google = best?.source === 'Google 항공편';
  return (
    <div className="grid gap-2">
      <p className="text-sm leading-relaxed">{report.note}</p>
      <p className="text-muted-foreground">{report.coverage.join(' · ')}</p>
      {best && <div className="grid gap-2 border-t pt-4">
        <h3 className="text-base font-semibold">이 가격으로 예매하려면</h3>
        <p>{best.airport === 'ICN' ? '인천' : '김포'} ↔ 간사이 왕복 일반석을 선택하세요. 5월 13일 {best.outbound} 출국, 5월 16일 {best.inbound} 귀국편이에요.</p>
        <p>성인 4명·소아 1명과 성인 3명·소아 2명으로 각각 조회했어요. 요금명 ‘{best.source}’와 두 그룹의 잔여 좌석을 결제 전에 확인하세요.</p>
        <a className="font-semibold text-primary underline" target="_blank" rel="noreferrer"
          href={google ? 'https://www.google.com/travel/flights' : 'https://air.webtour.com/aa/aaindex.asp'}>
          {google ? 'Google 항공편에서 검색 후 판매처로 이동 ↗' : '웹투어 해외항공에서 왕복 검색 ↗'}
        </a>
        <details><summary className="cursor-pointer py-2 font-semibold">보유 카드별 조회가</summary>
          <ul className="divide-y">{issuers.map(issuer => {
            const deal = report.options.find(o => o.source.startsWith('웹투어 · ') && o.source.includes(issuer));
            const standard = deal && report.options.find(o => ['웹투어 특가', '웹투어 일반요금'].includes(o.source)
              && o.outbound === deal.outbound && o.inbound === deal.inbound);
            return <li key={issuer} className="grid gap-1 py-2">
              <div className="flex flex-wrap justify-between gap-2"><span>{issuer}</span>
                <strong>{deal ? won(deal.total) : '확인된 할인 운임 없음'}</strong></div>
              {deal && <span className="text-muted-foreground">{deal.source.replace('웹투어 · ', '')}
                {standard && standard.total > deal.total && ' · 같은 편 일반 특가보다 ' + won(standard.total - deal.total) + ' 저렴'}</span>}
            </li>;
          })}</ul><p>판매처가 지정한 카드 상품과 결제 조건이 맞을 때 적용되는 예상 금액이에요.</p>
        </details>
      </div>}
      {best && (
        <details>
          <summary className="cursor-pointer py-2 text-sm font-semibold text-primary">
            왕복 운임 {report.options.length}개 비교하기
          </summary>
          <dl className="grid gap-1 bg-muted p-3 tabular-nums">
            <div className="flex flex-wrap justify-between gap-1"><dt>최저가 · 성인 4명과 소아 1명</dt><dd>{won(best.groupA)}</dd></div>
            <div className="flex flex-wrap justify-between gap-1"><dt>최저가 · 성인 3명과 소아 2명</dt><dd>{won(best.groupB)}</dd></div>
          </dl>
          <ol className="divide-y">
            {report.options.map(option => (
              <li key={option.source + option.outbound + option.inbound} className="grid gap-1 py-3">
                <div className="flex flex-wrap justify-between gap-1 text-sm">
                  <span>{option.airport === 'ICN' ? '인천' : '김포'} · {option.source}</span>
                  <strong className={option.total === best.total ? 'text-primary' : ''}>{won(option.total)}</strong>
                </div>
                <p className="text-muted-foreground">출국 {option.outbound}　귀국 {option.inbound}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

function FareTrend({ quotes, failedDays }: { quotes: Quote[]; failedDays: string[] }) {
  const prices = quotes.map(quote => quote.total);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const first = quotes[0].day;
  const last = quotes[quotes.length - 1].day;
  const width = Math.max(270, quotes.length * 108);
  const points = quotes.map(({ day, total }, index) => ({
    day, total,
    x: quotes.length === 1 ? width / 2 : 49 + index * (width - 98) / (quotes.length - 1),
    y: low === high ? 67 : 25 + 84 * (high - total) / (high - low),
  }));

  return (
    <figure className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-1">
        <strong className="text-sm">가격 변동</strong>
        <span className="text-muted-foreground">조회 {quotes.length}일</span>
      </figcaption>
      <div className="flex flex-wrap justify-between gap-1 tabular-nums">
        <span className="font-medium text-primary">최저 {won(low)}</span>
        <span className="text-muted-foreground">최고 {won(high)}</span>
      </div>
      <div dir="rtl" className="min-w-0 overflow-x-auto" tabIndex={0} aria-label="조회 날짜별 가격 그래프">
      <svg direction="ltr" viewBox={`0 0 ${width} 140`} className="mx-auto block w-full text-primary" style={{ minWidth: quotes.length * 102, maxWidth: width + 80 }} role="img" aria-label={`${shortDate(first)}부터 ${shortDate(last)}까지 왕복 최저가 변화`}>
        {[25, 67, 109].map(y => <line key={y} x1="20" x2={width - 20} y1={y} y2={y} stroke="var(--border)" strokeDasharray="4 3" />)}
        {points.map(({ day, total, x, y }, index) => {
          const previous = points[index - 1];
          return (
            <g key={day}>
              {previous && !failedDays.some(d => previous.day < d && d < day) &&
                <line x1={previous.x} y1={previous.y} x2={x} y2={y} stroke="currentColor" strokeWidth="2" />}
              <circle cx={x} cy={y} r={day === last ? 4 : 2.5} fill="currentColor">
                <title>{`${shortDate(day)} · ${won(total)}`}</title>
              </circle>
              <text x={x} y={y - 10} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" stroke="var(--card)" strokeWidth="4" paintOrder="stroke">{won(total)}</text>
              <text x={x} y="132" textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">{shortDate(day)}</text>
            </g>
          );
        })}
      </svg>
      </div>
      <details>
        <summary className="cursor-pointer py-2 text-sm font-medium">날짜별 최저가 보기</summary>
        <div className="divide-y tabular-nums">
          {quotes.toReversed().map(({ day, total, airport }) => (
            <p key={day} className="py-2">{shortDate(day)} · {airport === 'ICN' ? '인천' : '김포'} · {won(total)}</p>
          ))}
        </div>
      </details>
    </figure>
  );
}

function status(records: RecordRow[] | null, today: string) {
  if (!records) return '가격 기록을 불러오지 못했어요.';
  if (today >= '2027-05-13') return '출발일이 되어 자동 조회를 마쳤어요.';
  const latest = records[0];
  if (!latest) return '첫 자동 조회를 기다리고 있어요.';
  switch (latest.state) {
    case 'found': return null;
    case 'unconfigured': return '항공권 검색 서비스 연결을 기다리고 있어요.';
    case 'empty': return '최근 조회에서 가족 모두가 함께 탈 왕복편을 찾지 못했어요.';
    case 'pending':
    case 'searching':
      if (latest.day === today) return '항공권을 조회하고 있어요.';
  }
  return '최근 조회에 실패했어요. 다음 조회 때 다시 확인할게요.';
}

export function FlightFareCard({ records, today }: { records: RecordRow[] | null; today: string }) {
  const message = status(records, today);
  const current = records?.[0];
  const quotes = (records ?? []).filter((row): row is Quote => row.state === 'found' && row.total !== null);
  const [latest, previous] = quotes;
  const series = quotes.toReversed();
  const lowestTotal = Math.min(...quotes.map(row => row.total));
  const savedLows = quotes.filter(row => row.total === lowestTotal && row.report && row.day !== latest?.day);
  const failedDays = (records ?? []).filter(row => row.state !== 'found').map(row => row.day);
  const change = previous ? latest.total - previous.total : null;

  return (
    <section aria-labelledby="daily-airfare">
      <Card className="[--card-spacing:--spacing(5)]">
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="outline">항공권 리포트</Badge>
            <span className="text-muted-foreground">3일마다 오전 4시 · 한국 시간</span>
          </div>
          <CardTitle><h2 id="daily-airfare" className="text-2xl font-semibold leading-snug tracking-tight">대한항공 왕복 최저가</h2></CardTitle>
          <CardDescription className="break-keep leading-relaxed">
            2027.05.13–05.16 · 가족 10명 · 일반석 직항<br />
            인천·김포에서 오전 출발, 간사이에서 저녁 6시 이후 출발
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 break-keep">
          {message && <p role="status" className="bg-muted p-3 text-sm">{message}</p>}
          {current?.report && current.state !== 'found' && <PriceReport report={current.report} />}
          {latest && (
            <div className="grid gap-2 bg-muted p-4">
              <span className="text-muted-foreground">
                {latest.day.replaceAll('-', '.')} {new Date(latest.checked_at).toLocaleTimeString('ko-KR', {
                  timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false,
                })} 조회 · 10명 합계
              </span>
              <span className="text-xs font-medium text-primary">{latest.report?.options[0]?.source ?? 'Google 항공편 · SerpApi'} · 확인한 최저가</span>
              <strong className="text-3xl font-bold tracking-tight tabular-nums">{won(latest.total)}</strong>
              {change !== null && <p className="font-medium text-primary">직전 조회 대비 {change === 0 ? '변동 없음' : won(Math.abs(change)) + (change < 0 ? ' 하락' : ' 상승')}</p>}
              <Separator />
              <p className="leading-loose">{latest.airport === 'ICN' ? '인천' : '김포'} 출발　{latest.outbound}<br />간사이 출발　{latest.inbound}</p>
            </div>
          )}
          {latest?.report && <PriceReport report={latest.report} />}
          {series.length > 0 && <FareTrend quotes={series} failedDays={failedDays} />}
          {savedLows.map(recordLow => <details key={recordLow.day}>
            <summary className="cursor-pointer py-2 font-semibold">역대 최저가 리포트 · {recordLow.day} · {won(recordLow.total)}</summary>
            <PriceReport report={recordLow.report!} />
          </details>)}
          <p className="leading-relaxed text-muted-foreground">

            성인 운임 7명과 소아 3명을 5명씩 나눠 같은 왕복편으로 조회한 합계예요. 10석 확보와 최종 결제 금액은 예약할 때 확인해 주세요.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

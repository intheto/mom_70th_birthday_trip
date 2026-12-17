import { execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { cardIssuers, webtourSource, webtourQuote, type Option } from './quotes';

const session = 'osaka-fares-' + process.pid;
export function browser(...args: string[]) {
  return execFileSync('agent-browser', ['--session', session, ...args], {
    encoding: 'utf8', timeout: 45000, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

export function read<T>(expression: string): T {
  return JSON.parse(browser('eval', expression));
}

async function until(condition: string, attempts = 20) {
  for (let count = 0; count < attempts; count++) {
    if (read<boolean>('Boolean(' + condition + ')')) return;
    await wait(500);
  }
  throw new Error('화면 대기 시간 초과');
}

const visible = (selector: string) =>
  `Array.from(document.querySelectorAll('${selector}')).filter(n=>n.offsetWidth)`;

function clickText(selector: string, text: string) {
  browser('eval', `${visible(selector)}.find(n=>n.innerText.trim()===${JSON.stringify(text)}).click()`);
}

async function search(adults: number) {
  browser('open', 'https://air.webtour.com/aa/aaindex.asp');
  await until('document.querySelector(".passenger-btn")');
  if (!read<boolean>('document.querySelector("[placeholder=도착도시검색]").value.endsWith("KIX")')) {
    browser('click', '[placeholder=도착도시검색]');
    await until(`${visible('a')}.some(n=>n.innerText.trim()==='오사카')`);
    clickText('a', '오사카');
    await wait(400);
  }
  if (read<string>('document.querySelector(".date-inp").value') !== '2027.05.13 - 2027.05.16') {
    browser('click', '.date-inp');
    await wait(450);
    for (let i = 0; i < 6; i++) {
      if (read<boolean>('!!document.querySelector("[data-date=\\"20270513\\"] a em")?.offsetWidth')) break;
      browser('click', 'a.abtn.next.on');
      await wait(450);
    }
    for (const day of [13, 16]) {
      browser('eval', `document.querySelector('[data-date="202705${day}"] a em').click()`);
      await wait(400);
    }
    clickText('a', '완료');
  }
  browser('check', '#DirectChk');
  browser('click', '.passenger-btn');
  await until(`${visible('.ctr .num')}.length >= 3`);
  for (const [index, count] of [adults, 5 - adults, 0].entries()) {
    const current = read<number>(`Number(${visible('.ctr .num')}[${index}].innerText)`);
    for (let i = 0; i < Math.abs(count - current); i++) {
      browser('eval', `${visible(count > current ? '.ctr .p' : '.ctr .m')}[${index}].click()`);
    }
  }
  clickText('a', '완료');
  const form = read<string[]>(`['[placeholder=출발도시검색]','[placeholder=도착도시검색]','.date-inp','.passenger-btn']
    .map(s=>document.querySelector(s).value || document.querySelector(s).innerText)`);
  if (!form[0].endsWith('SEL') || !form[1].endsWith('KIX') || form[2] !== '2027.05.13 - 2027.05.16' ||
      !form[3].includes(`성인${adults}, 소아${5-adults}, 유아0`)) throw new Error('검색 조건 확인 실패');
  browser('click', 'a.wtbtn-big-red.commit');
}

const candidates = `Array.from(document.querySelectorAll('li.two_way')).flatMap(row=>{
  const text=row.innerText, times=text.match(/\\d\\d:\\d\\d/g), codes=text.match(/ICN|GMP|KIX/g);
  if(!/대한항공\\s+대한항공/.test(text)|| !text.includes('직항') || times?.length!==4 ||
     times[0]>='12:00'||times[2]<'18:00'||codes?.length!==4||codes[0]!==codes[3]||codes[1]!=='KIX'||codes[2]!=='KIX')return [];
  return Array.from(row.querySelectorAll('.price-list')).flatMap(item=>{
    const label=item.querySelector('.tit')?.textContent.trim() || '';
    if(!['웹투어특가','일반요금'].includes(label) && !${JSON.stringify(cardIssuers)}.some(c=>label.includes(c)))return [];
    const price=Number(item.querySelector('strong').textContent.replace(/[^0-9]/g,''));
    return price>0?[{id:[codes[0],times[0],times[2],label].join('|'),label,price,item}]:[];
  });
})`;

async function loadList() {
  await until('document.querySelector("li.two_way")', 50);
  // 목록은 스크롤할 때마다 열 개씩 추가된다.
  browser('eval', `(async()=>{
    let last = 0, stable = 0;
    for(let i=0;i<55 && stable<3;i++){
      const count=document.querySelectorAll('li.two_way').length;
      stable=count===last?stable+1:0;
      last=count;
      window.scrollTo(0,document.body.scrollHeight);
      await new Promise(r=>setTimeout(r,200));
    }
    return last;
  })()`);
  return read<{id:string;label:string;price:number}[]>(candidates+'.map(({id,label,price})=>({id,label,price}))');
}

export async function webtour(adults: number, prices: Option[] = []) {
  let count = 0;
  try {
    await search(adults);
    const list = await loadList();
    // 카드 상품별로 성인 표시가가 가장 낮은 후보를 상세 조회한다. 같은 가격은 편명 순서에 맞춘다.
    const sorted = list.sort((a,b)=> a.price-b.price || a.id.localeCompare(b.id));
    const selected = new Map<string, string>();
    for (const row of sorted) {
      const key = cardIssuers.some(c => row.label.includes(c)) ? row.label : row.id.split('|').slice(0,3).join('|');
      if (!selected.has(key)) selected.set(key, row.id);
    }
    const ids = [...selected.values()];
    count = ids.length;
    const remaining = ids.filter(id => !prices.some(row =>
      [row.airport, row.outbound.slice(-5), row.inbound.slice(-5)].join('|') === id.split('|').slice(0,3).join('|') && row.source === webtourSource(id.split('|')[3])));
    for (const [index, id] of remaining.entries()) {
      if (index) {
        browser('back');
        if (!(await loadList()).some(row => row.id === id)) {
          if (!(await loadList()).some(row => row.id === id)) break;
        }
      }
      // 검색 목록의 요금 상세까지만 이동한다. 약관, 승객 입력, 예약 확정은 건드리지 않는다.
      browser('eval', `${candidates}.filter(row=>row.id===${JSON.stringify(id)}).sort((a,b)=>a.price-b.price)[0].item.querySelector('a.wtbtn-price').click()`);
      await until('location.pathname.endsWith("/aaReserve.asp") && document.body.innerText.includes("총 항공 예상요금")', 40);
      const quote = webtourQuote(read<string>('document.body.innerText.split("예약규정 약관동의")[0]'), adults);
      if (quote && quote.source === webtourSource(id.split('|')[3])) prices.push(quote);
      console.error('웹투어', adults, id, quote?.price ?? '상세 운임 미확인');
    }
  } catch (error) {
    const message = (error as Error).message;
    console.error('웹투어', adults, message.startsWith('Command failed') ? message.split(' ').slice(0,6).join(' ').slice(0,70) : '화면 확인 실패');
  } finally {
    try { browser('close'); } catch { /* 이미 닫힌 세션 */ }
  }
  return { prices, count };
}

// 기존 조사에 보관된 Google 항공편의 그룹별 재조회 링크로 같은 왕복편을 대조한다.
// 지난 보고서의 금액은 읽지 않는다. 화면에서 인원·편명·총액이 확인될 때만 채택한다.
export async function googleFlights(links: string[]) {
  const groups: [Option[], Option[]] = [[], []];
  let status = '총액 미확인';
  try {
    for (const [i, url] of links.entries()) {
      browser('open', url);
      await wait(3500);
      const body = read<string>('document.body.innerText');
      if (/비정상적인 트래픽|로봇이 아|unusual traffic|사람인지 확인|captcha/i.test(body)) {
        status = '사람 확인 필요';
        break;
      }
      const quote = googleQuote(body, i % 2 === 0 ? 4 : 3);
      if (quote) groups[i % 2].push(quote);
    }
  } catch {
    status = '접속 실패';
  } finally {
    try { browser('close'); } catch { /* 이미 닫힌 세션 */ }
  }
  return { groups, status };
}

function googleQuote(text: string, adults: number): Option | null {
  const t = text.replace(/\s+/g, ' ');
  const amount = t.match(/(?:총액|총 요금|총 가격)\s*₩([\d,]+)/)?.[1];
  if (!amount || !new RegExp('성인 ' + adults + '명.*?(?:어린이|소아) ' + (5 - adults) + '명').test(t) ||
      !t.includes('일반석') || /공동운항|다른 항공사 운항/.test(t)) return null;
  const segments = t.split(/5월 16일/);
  if (segments.length !== 2 || !segments[0].includes('5월 13일')) return null;
  const [out, back] = segments.map(segment => segment.match(
    /(오전|오후) (\d{1,2}:\d\d).*?\((GMP|ICN|KIX)\).*?\((GMP|ICN|KIX)\).*?대한항공.{0,80}?KE\s*(\d+)/,
  ));
  if (!out || !back || out[1] !== '오전' || back[1] !== '오후' ||
      out[3] !== back[4] || out[4] !== 'KIX' || back[3] !== 'KIX' || out[3] === 'KIX') return null;
  const clock = (s: string, offset: number) => String(Number(s.split(':')[0]) % 12 + offset).padStart(2, '0') + s.slice(-3);
  if (clock(back[2], 12) < '18:00') return null;
  return { source: 'Google 항공편', price: Number(amount.replaceAll(',', '')), airport: out[3],
    outbound: 'KE' + out[5] + ' · ' + clock(out[2], 0), inbound: 'KE' + back[5] + ' · ' + clock(back[2], 12) };
}

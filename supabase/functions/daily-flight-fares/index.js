import { lowestFare } from './fares.ts';

async function update(filters, values) {
  const url = new URL('/rest/v1/daily_flight_fares', Deno.env.get('SUPABASE_URL'));
  url.search = new URLSearchParams({ ...filters, select: 'day' }).toString();
  const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      apikey: key ?? legacy,
      ...(!key && { Authorization: 'Bearer ' + legacy }),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(values),
  });
  if (!response.ok) throw new Error('운임 기록 저장 실패');
  return (await response.json()).length === 1;
}

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const token = request.headers.get('authorization')?.match(/^Bearer ([\da-f-]{36})$/i)?.[1];
  const body = await request.json().catch(() => null);
  const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  if (!token || body?.day !== day || day >= '2027-05-13') return new Response(null, { status: 403 });

  const apiKey = Deno.env.get('SERPAPI_API_KEY');
  const accepted = await update(
    { day: 'eq.' + day, request_token: 'eq.' + token, state: 'eq.pending' },
    { request_token: null, state: apiKey ? 'searching' : 'unconfigured' },
  );
  if (!accepted) return new Response(null, { status: 403 });
  if (!apiKey) return Response.json({ state: 'unconfigured' });

  let report;
  try {
    const fare = await lowestFare(async params => {
      params.set('api_key', apiKey);
      const result = await fetch('https://serpapi.com/search.json?' + params, {
        signal: AbortSignal.timeout(35000),
      });
      if (!result.ok) throw new Error('운임 응답 오류');
      return result.json();
    });
    report = fare ? { state: 'found', ...fare } : { state: 'empty' };
  } catch {
    // 요청 URL에는 API 키가 있으므로 응답과 오류 원문을 기록하지 않는다.
    report = { state: 'failed' };
  }
  await update({ day: 'eq.' + day }, report);
  return Response.json({ state: report.state }, { status: report.state === 'failed' ? 502 : 200 });
});

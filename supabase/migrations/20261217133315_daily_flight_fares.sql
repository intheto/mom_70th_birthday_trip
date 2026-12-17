create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table public.daily_flight_fares (
  day date primary key,
  checked_at timestamptz not null default now(),
  state text not null default 'pending'
    check (state in ('pending', 'searching', 'unconfigured', 'failed', 'empty', 'found')),
  request_token uuid default gen_random_uuid(),
  total integer check (total > 0),
  airport text check (airport in ('ICN', 'GMP')),
  outbound text,
  inbound text,
  check (state <> 'found' or
    (total is not null and airport is not null and outbound is not null and inbound is not null))
);

alter table public.daily_flight_fares enable row level security;
revoke all on public.daily_flight_fares from public, anon, authenticated;
grant select, update on public.daily_flight_fares to service_role;

-- UTC 19:00 = 다음 날 한국 시간 04:00. 출발일부터는 검색을 요청하지 않는다.
-- 같은 날짜에는 한 번만 발급하며 함수가 처음 요청을 수락할 때 토큰을 지운다.
select cron.schedule('osaka-daily-flight-fares', '0 19 * * *', $job$
  with scheduled as (
    insert into public.daily_flight_fares (day)
    select (now() at time zone 'Asia/Seoul')::date
    where (now() at time zone 'Asia/Seoul')::date < date '2027-05-13'
    on conflict (day) do nothing
    returning day, request_token
  )
  select net.http_post(
    url := 'https://biwfbbdcgvtbxuaxvzaw.supabase.co/functions/v1/daily-flight-fares',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || request_token),
    body := jsonb_build_object('day', day),
    timeout_milliseconds := 120000
  ) from scheduled;
$job$);

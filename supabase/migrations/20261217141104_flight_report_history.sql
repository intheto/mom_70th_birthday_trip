-- 수동 조사 당시 확인한 최저 합계를 가격 추이에 포함한다.
insert into public.daily_flight_fares(day, checked_at, state, total, airport, outbound, inbound, request_token)
values ('2026-11-22','2026-11-22T22:37:34+09:00','found',7267800,'ICN','KE729 · 06:55','KE726 · 18:15',null)
on conflict(day) do nothing;

create function public.prune_flight_reports() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.daily_flight_fares
  set report = null
  where report is not null
    and day < (select max(day) from public.daily_flight_fares where state='found')
    and total is distinct from (select min(total) from public.daily_flight_fares where state='found');
  return null;
end;
$$;
create trigger prune_old_flight_reports after insert or update of total, state on public.daily_flight_fares
for each statement execute function public.prune_flight_reports();

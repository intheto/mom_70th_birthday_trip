-- 기존 가격 이력을 유지하고 날짜별 비교 내역을 같은 행에 저장한다.
alter table public.daily_flight_fares add column report jsonb;
grant insert on public.daily_flight_fares to service_role;

-- 새 설치에서도 SerpApi 예약은 비활성 상태로 둔다.
select cron.alter_job(jobid, active := false)
from cron.job where jobname = 'osaka-daily-flight-fares';

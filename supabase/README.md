# 가족 로그인과 방명록 DB

대상 프로젝트: `biwfbbdcgvtbxuaxvzaw`. Supabase CLI 3에서는 원격 대상을 명시한다.

```sh
supabase db push --remote=biwfbbdcgvtbxuaxvzaw --yes
```

앱 실행에는 비공개 `.env.local`의 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`가 필요하다. 키는 서버 전용이며 `NEXT_PUBLIC_` 접두사를 붙이지 않는다. 가족 암호는 앱 실행 환경변수로 비교하지 않고 DB 해시와 비교한다.

가족 정보를 다시 준비할 때만 `FAMILY_MOTHER_PIN`, `FAMILY_SON_PIN`, `FAMILY_DAUGHTER_PIN`을 비공개 환경변수에 네 자리 문자열로 준비하고 실행한다. 실제 값은 Git에 넣지 않는다.

```sh
bun --env-file=.env.local scripts/seed-family-login.ts
```

이 작업은 가족과 구성원을 갱신하며 방명록을 지우지 않는다. 암호 해시·세션·방명록은 RLS가 활성화된 테이블에 저장한다. `anon`·`authenticated`의 직접 접근 권한은 없고 Next.js 서버가 세션을 확인한 다음 접근한다.

## 준비 체크 리스트

공동·가족·개별 완료 상태는 `preparation_shared_checks`, `preparation_family_checks`, `preparation_personal_checks`에 저장한다. 아직 행이 없는 항목은 미완료다. 가족 항목은 가족 ID와 항목 ID의 조합으로 저장하므로 같은 가족의 여러 구성원이 체크해도 집계가 중복되지 않는다.

공동 항목은 김영욱만, 가족 항목은 같은 가족 구성원 누구나, 개별 항목은 본인만 변경한다. 대상 가족·구성원 ID는 클라이언트 입력 대신 서버에서 확인한 로그인 세션으로 결정한다. 공동 의견은 `preparation_comments`에 주제별로 저장한다. 모든 새 테이블은 RLS를 활성화하고 브라우저의 직접 접근을 차단한다.

## 대한항공 가족 왕복 운임

Codex의 로컬 예약 작업이 한국 시간 3일마다 오전 4시에 이 폴더에서 실행된다. Mac이 깨어 있고 인터넷과 Codex 앱이 연결되어 있어야 한다. 자동화 편집 화면에서 모델과 추론 강도를 바꿀 수 있다. 기본값은 GPT-6 Luna와 low다. 2027년 5월 13일부터 수집과 발행을 중지한다.

- `agent-browser`로 웹투어의 실제 목록에서 인천·김포와 간사이 간의 대한항공 직항 일반석 왕복을 검색한다. 5월 13일 정오 전 출발, 16일 18시 이후 출발, 같은 국내 공항 귀국 조건이다. 선택한 상품의 상세 견적까지만 읽는다.
- 성인 운임 4명과 소아 1명, 성인 운임 3명과 소아 2명을 따로 조회한다. 두 그룹의 편명, 출발 시각, 공항, 판매처와 요금 유형이 일치한 왕복만 비교한다. 웹투어 일반 운임과 보유 카드(현대·신한·우리·하나·카카오뱅크·토스·롯데)의 요금명을 선별한다. 카드 상품별 성인 표시가가 가장 낮은 후보에서 두 그룹의 실제 총액을 확인한다. Google 항공편은 11월 보고서의 5개 왕복편 재조회 링크를 사용한다. 사람 확인 화면이 뜨면 해당 사이트 조회를 중단한다.
- 확인된 가격 범위에 한정된 예상 합계이며 10석 동시 발권 가격을 보장하지 않는다. 로컬 초안은 Git에서 제외한 `.flight-reports/`에 저장한다. Codex는 비교 결과를 짧게 요약한다. 가격 계산과 DB 저장은 코드가 처리한다.
- 앱의 `daily_flight_fares` 테이블에 한국 날짜당 한 건씩 기록한다. 성공한 당일 리포트는 덮어쓰지 않는다. 가격을 얻지 못한 날은 실패로 기록하고 그래프에서 제외한다. 최신 성공 리포트와 역대 최저가 상세를 보존하고 다른 날짜는 그래프용 금액을 유지한다.
- 이전 Supabase Cron `osaka-daily-flight-fares`는 중복 방지를 위해 비활성화했다. 새 작업은 SerpApi 키와 OpenAI API 키를 사용하지 않는다.

### 수동 실행

예약 작업과 같은 프로젝트 루트에서 실행한다. `bun`, `agent-browser`와 Chrome, 서버 전용 `.env.local`이 필요하다. 웹사이트에 로그인하거나 약관 동의, 실제 예약 또는 발권을 진행하지 않는다.

```sh
bun scripts/flight-report/main.ts scan
bun --env-file=.env.local scripts/flight-report/main.ts publish '확인한 항공편의 가격과 출발 시간을 아래에서 비교해 보세요.'
```

수집 후 한 시간 안에 당일 자료만 발행한다. 보고서 문장에는 숫자나 링크를 넣지 않는다.

```sql
select day, checked_at, state, total, report->'coverage'
from public.daily_flight_fares order by day desc limit 7;
```

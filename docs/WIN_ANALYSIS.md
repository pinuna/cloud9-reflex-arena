# WIN_ANALYSIS — Cloud9 × JetBrains 2026 · Category 3(Event Mini Game) 우승 가능성 냉철 분석

> **작성:** 2026-12-30 20:55 KST · **대상 대회:** Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Devpost · 참가 7,056명)
> **분석 대상:** 「Cloud9 Reflex Arena」 **v1.0.1** — https://pinuna.github.io/cloud9-reflex-arena/ · https://github.com/pinuna/cloud9-reflex-arena (MIT)
> **목표 상:** Category 3 Best of Event Mini Game — **$6,000 + GDC Festival of Gaming 2027 티켓 + GDC 왕복 항공·호텔 + JetBrains All Products Pack 1년 + GRID Premium Media Package 1년 + Cloud9 스토어 기프트 카드 $100** (러너업 $2,000 / 보너스 Best AI-Powered Workflow Story $1,000)
> **남은 기간:** 제출 마감 **2027-01-13 04:00 KST** (D-13) · 심사 2027-01-27~02-03(PT) · 발표 2027-02-08경(PT)

---

## 0. 먼저 밝히는 한계 — 이 분석이 '엄격'한 이유

1. **공식 Project Gallery는 아직 비공개다.** 2026-12-30 조회 시 `https://cloud9.devpost.com/project-gallery`는
   *"The hackathon managers haven't published this gallery yet, but hang tight!"* 만 표시한다.
   따라서 경쟁작 표본은 **Devpost에 공개 인덱싱된 프로젝트 페이지 중 이 해커톤·Category 3를 명시한 20건**을
   웹 검색으로 수집한 **비공식 표본**이다(전수 아님, 마감까지 계속 늘어남).
2. 경쟁작의 **실플레이·영상·코드 품질은 직접 검증하지 않았다** — 각 출품 페이지의 자기 서술 기준이다.
   자기 서술은 과장될 수 있으므로 "텍스트상 주장 기준"으로만 읽었다.
3. 우리 점수는 **저장소 실측값**(테스트 결과 `tests/e2e-report.json`, 라이브 e2e 56/56, 단위 30/30)만 근거로 삼았다.
4. 점수(1–10)는 공식 5개 기준을 동등 가중(20%씩)으로 두고, **상위권 컷 = "본선 심사에서 상위 2팀 안에 들 수 있는 수준"**으로 잡은 상대 추정치다. 절대 점수가 아니다.

---

## 1. 공식 심사 구조 (원문 기준)

### 1-1. 심사 절차 (Official Rules §6)
- **Stage One (pass/fail):** 테마 적합성 + 필수 JetBrains 도구를 "합리적으로" 적용했는가.
- **Stage Two:** 아래 5개 기준을 **동일 가중치(equally weighted)**로 평가.
- **동점 처리:** 위 기준 **나열 순서대로** 높은 점수 팀이 우선 — 즉 **1번 Technological Implementation이 첫 타이브레이커**다.

### 1-2. Stage Two 5개 심사 기준 (원문)
| # | 기준 | 원문 질문 |
|---|---|---|
| 1 | **Technological Implementation** | *How thoroughly and skillfully does the project use JetBrains tools? Does the project reflect genuine effort and a working, non-trivial implementation?* |
| 2 | **Design** | *Does the project deliver a complete, coherent product experience, not just a technical proof of concept?* |
| 3 | **Potential Impact** | *Does the project make a credible, specific case for solving a real problem for a real audience, and does the solution actually address that problem based on what's demonstrated?* |
| 4 | **Quality of the Idea** | *How creative and novel is the concept and does the project differ from existing concepts?* |
| 5 | **Presentation** | *Does the video clearly demonstrate the project working end-to-end? Does the pitch communicate what problem is solved, who it's for, and why it matters? Is the overall presentation easy to follow?* |

### 1-3. Category 3(Event Mini Game) 제출 요건·힌트 (Submission Specifics)
- **필수 JetBrains 도구:** JetBrains IDE(IntelliJ IDEA·PyCharm·WebStorm·Rider·DataGrip 등), JetBrains Air, AI Coding Agent Junie 중 **최소 1개**.
  - ⚠️ **"Category 3는 Rider를 강력 권장(Rider is highly recommended for game development)"** — 선택 사항이지만 심사관의 기대값에 영향.
  - ⚠️ 올해 대회의 **전면 피처는 JetBrains Air(+Junie)** — 메인 페이지·업데이트가 반복 강조.
- **What Judges Look For:** *"완전한 플레이 루프(start → play → clear ending/score screen)"* + *"반복 부스 운영 적합성(플레이어 간 클린 리셋, 지속 사용 중 응답성)"*.
- **Next level:** 유용한 게이머 스킬을 보여줄 것 + **와이파이 없이 동작하는 로컬 라이브 리더보드(별도 모니터 표시)** = "massive plus".
- **제출물(하드 요건):** ① 공개 저장소(GitHub/GitLab/Bitbucket) + **루트 라이선스 파일(About에 표시)** + `.idea`/`.junie`/`.air` 커밋 권장 ② 동작 데모 링크 ③ 영문 텍스트 설명(**Tooling Explanation 포함**) ④ **Methodology Write-up** ⑤ **3분 이하 공개 YouTube 데모 영상** ⑥ 카테고리 1개 ⑦ (선택) 보너스 AI Workflow Story 링크.
- **주의:** 영상은 "should"가 아니라 제출 요건 목록에 들어 있다. **영상 없는 제출은 불완전 제출**이다.

### 1-4. 일정·경쟁 규모
| 항목 | 값 |
|---|---|
| 등록·제출 | 2026-11-17 ~ **2027-01-12 11:00 PT = 2027-01-13 04:00 KST** |
| 참가자 | **7,056명** (전년 2,293명 대비 3.1배) |
| 전년(2025) 실적 | 출품 **180건** / 4개 카테고리 / Event Game 우승 **「Junie's Arcade」** → GDC JetBrains 부스에 실제 설치되어 *"hundreds of GDC attendees"* 가 플레이 |
| 카테고리 3 상 | 최우수 1팀($6,000+GDC) · 러너업 1팀($2,000) — **총 2팀만 수상** |
| 보너스 | Best AI-Powered Workflow Story $1,000 (도구 요건: **JetBrains IDE / Junie / JetBrains Air**) |

---

## 2. 경쟁 구도 — 공개 Category 3 출품 20건 스캔

> 표본: 2026-12-30 기준 Devpost 공개 페이지(검색 수집). 각 항목은 **출품 페이지 자기 서술** 요약. 위협도 ★는 공식 5기준 관점의 상대 추정.

| # | 출품 | 한 줄 요지 | JetBrains 증빙(자기 서술) | 차별점·부스 기능 | 위협도 |
|---|---|---|---|---|---|
| 1 | **Skyline Gauntlet** (Sherif M. A. Ibrahim) | 60초 3종(Flick/Track/Clutch), 마우스+게임패드 | **WebStorm + Junie in JetBrains Air**(게임패드 기능을 Junie가 구현·테스트), AI_SHOWCASE.md | **Ghost Duel**(오늘의 1위 고스트와 동시 레이스·같은 시드), **QR 스킬 카드**, 오프라인 2번째 모니터 보드(IndexedDB+BroadcastChannel), **스태프 PIN 패널**, **내장 소크 테스트(봇+FPS/메모리)**, 사람 플레이테스트로 난이도 튜닝, TS+Vite | ★★★★★ |
| 2 | **Skyline Reflex: Cloud9 Booth Blitz** (向东 李) | 60초 3페이즈(FLICK→유틸리티 홀드 Q/E/R→클러치 디퓨즈) | **WebStorm + Qodana CI(failThreshold 0)**, `.idea`, node:test | **오토플레이 어트랙트 데모**, 4분면 에임 히트맵, **GRID 호환 텔레메트리 JSON**, AI 마이크로 코치, Cloudflare Workers 리더보드, 결정론 mulberry32 엔진 | ★★★★★ |
| 3 | **C9 Aim Trainer** (ZyeL13) | 60초 플릭 에임 트레이너(30/60/90초) | **WebStorm(.idea 커밋)**, AI_SHOWCASE.md | **Kiosk Mode + 90초 유휴 어트랙트 + 숨김 관리자(길게 누르기+`CLEAR` 입력)**, Clutch Challenge 모드(움직이는 타깃·금/적), **Performance Card + QR**(점수 휴대폰 전송), 모드별 공정 보드·타이브레이크 | ★★★★☆ |
| 4 | **CALL IT** (Likhith Sai Seemala) | **판단력(게임 센스) 3문제**: 스파이크 사이트 콜·클러치 바이·로테이션을 2초 안에 | **WebStorm + Junie**(Junie 공동작성 커밋, `.air/` 폴더·task-spec), 단일 HTML 오프라인 | 에임 트레이너가 아닌 **의사결정 스킬**(카테고리 내 희소), 데일리 시드, 2번째 모니터 보드 | ★★★★☆ |
| 5 | **Sky Circuit** (Mark Larsh) | 60초 **점령 구역 회전 + 파편 콤보 + 라이벌 봇 대시** | **WebStorm 2026.3(.idea, 실행 구성)**, `.idea` 커밋, AI_SHOWCASE | 가장 "게임"다운 게임성(적 봇·파워업·대시), **200라운드 시뮬레이션 벤치마크 + 22 테스트**, 18초 유휴 어트랙트, 터치 조이스틱 | ★★★★☆ |
| 6 | **Booth Rush** (정환 박) | **원키 60초 타이밍 게임**(바늘이 켜진 호를 지나갈 때) | **Qodana CI**, Canvas/WebAudio | **QR로 방문객 휴대폰에 같은 게임**, 휴대폰 점수가 부스 보드에 합산, 별도 창 2번째 모니터 보드 | ★★★★ |
| 7 | **CLUTCH!** (roby rusmana) | **1v4 택티컬 슈터 미니게임** | **WebStorm + Junie**, `.idea`·`.junie` 커밋, Playwright 스모크 20/20 | 장르 차별화(직접 슈팅), TS+Vite, 오리지널 코드 드로잉·WebAudio | ★★★★ |
| 8 | **SkyPulse Relay** (chen weiyi) | 60초 플릭 노드+펄스 싱크 게이트+디코이 | (페이지 내 도구 명시 약함) | **3모드: Arcade 60s / Daily Seed / 2P 핫시트**, Top10 CSV | ★★★ |
| 9 | **SkyPulse C9** (jie zhou) | 60초 오브/코어/디코이 + 5× 오버드라이브 | **WebStorm 규약 + Qodana CI**, 단위 4개, WORKFLOW_STORY.md | 스카우팅 리포트 카드, Top-8 보드 | ★★★☆ |
| 10 | **Skyline Sprint** (Zulfan Amin) | 120초 4페이즈(오브·골든·디코이) | (명시 약함) | 어트랙트 모드, 휴대폰 가로 회전 안내, 영상 배경(마스코트) | ★★★ |
| 11 | **C9 SKY CLUTCH** (Muhammad Fadli) | 60초 구름 팝 에임 러시 | (명시 약함) | Clutch Time(마지막 10초 2배), Top5 오프라인 보드 | ★★★ |
| 12 | **Cloud9 Skyline Breach** (aipetewang) | 60초 아케이드+Q/E/R 3능력, 12× 콤보 | **WebStorm + AI 워크플로** | 2번째 모니터 보드(BroadcastChannel), 오프라인 | ★★★☆ |
| 13 | **Cloud9 Booth Triathlon** (Bayu L. Fadilah) | 3×45초 미니게임(벌레 잡기·드래프트 기억·러너) | **IntelliJ IDEA 2025.3(.idea 커밋)** | 3종 미니게임 + Champion Points, 어트랙트 메뉴, 헤드리스 자동 플레이 검증 | ★★★☆ |
| 14 | **CloudStrike Arcade** (Trí Võ) | 45초 사이버 리플렉스(코어/플릭 링/오버드라이브) | (약함) | 3단 난이도 프리셋, 서버측 리플레이 검증 API, 등급 | ★★☆ |
| 15 | **Cloud9 Strike** (Gallagher Satrio) | 레이캐스팅 **택티컬 FPS**(1대5, 폭탄 설치/해제) | WebStorm `.idea`(단, **"IDE에서 아직 열어보지 않았다"고 본인 명시**) | 게임성 차별화(최초 FPS 시도), 오프라인 | ★★☆ |
| 16 | **SKYLINE REFLEX — Booth Aim & Reaction Trainer** (Techfrontiers) | 45초 플릭·리액션, 3종 타깃(청/금/적) | (명시 약함) | **듀얼 모니터 TV 리더보드(?mode=leaderboard)**, JSON Export·Reset Day | ★★★ |
| 17 | **Sky's the Limit: Reflex Arena** (AirdropGlobe) | 2분 3종(Flick Shot/Reaction Rush/Cloud Catch) | (명시 약함) | `?display=1` 2번째 모니터 보드, 60초 유휴 어트랙트, 의존성 0 | ★★★ |
| 18 | **Sky's The Limit — Booth Mini-Game** (Tareq Alrowaili / ensidex) | 60초 플릭+리액션(45/60/90초) | **WebStorm 2026.3** | 2번째 모니터 보드(BroadcastChannel), 25초 자동 리셋, 라이브 데모 호스팅 | ★★★ |
| 19 | **Cloud9 Booth Rush** (Nivetha V 외) | 60초 아케이드(기획 단계 서술 비중 큼) | **JetBrains Air + Junie/Codex/Claude** | 리더보드·사운드·테마는 "향후 계획"으로 남음 → 완성도 낮음 | ★★ |
| 20 | **Sky Flick** (bodiovn, GitHub) | 60초 플릭 에임 트레이너 | **WebStorm + Junie CLI/Air**, `.junie/plans`, AI_SHOWCASE | 스카우팅 리포트(반응속도·불스아이 등), "왜 WebStorm인가(Rider 아님)" 명시 | ★★★ |

### 2-1. 이 표본에서 읽히는 5가지 냉철한 사실
1. **60초 flick/reaction aim trainer는 기본값(포화)이다.** 20건 중 14건 이상이 같은 골격(타깃 클릭 + 콤보 + 등급 + localStorage 보드 + WebAudio). "우리만의 아이디어"라고 부를 수 있는 여지는 6건(CALL IT·Sky Circuit·CLUTCH!·Cloud9 Strike·Skyline Reflex 3페이즈·Triathlon)에 불과하다.
2. **상위권은 "부스 운영 디테일"로 갈린다.** Ghost Duel(Skyline Gauntlet), QR 스킬 카드, Kiosk/숨김 관리자(C9 Aim Trainer), 스태프 PIN, 내장 소크 테스트, 오토플레이 어트랙트, 2P 핫시트, 데일리 시드, 휴대폰 QR 연동(Booth Rush)은 우리에게 **아직 없는 기능**이다.
3. **JetBrains/AI 깊이의 기준선이 높아졌다.** 상위 8건이 **WebStorm + Junie / JetBrains Air / Qodana CI / `.junie`·`.air` 폴더 / Junie 공동작성 커밋**을 전면에 내세운다. "IDE를 켰다" 수준은 통과는 되지만 1번 기준에서 밀린다.
4. **작년 우승작(Junie's Arcade)의 교훈:** (a) 3종 미니게임 묶음 자체는 이미 우승 공식이었다(우리 구성과 유사), (b) 우승작은 **JetBrains 도구(Junie)를 제품 서사·이름에 녹였다**, (c) GDC 부스에 실제로 설치될 수 있는 **운영 완성도**가 뽑혔다. 올해는 **Air/Junie가 전면 피처** — 보너스 $1,000 역시 JetBrains IDE·Junie·Air 사용 서사가 요건이다.
5. **참가 7,056명 → 전년 180출품의 3배 규모(추정 400~600출품)라면 Category 3만 대략 100~200건.** 수상은 2팀 → 상위 1~2% 컷. "잘 만든 60초 견제형 에임 게임"만으로는 컷 밖이다.

---

## 3. 공식 5기준 자가평가 — 현재 v1.0.1 (냉철)

| # | 기준 | 현재 점수 | 근거(실측·증빙) | 감점 요인(치명도) | 표본 최상위 추정 |
|---|---|---:|---|---|---:|
| 1 | **Technological Implementation** | **5.5 / 10** | 구현 자체는 비사소: 결정론 시드 엔진(입력 로그 `[t,kind,x,y]` → 리플레이 재현·점수 검증 `REPLAY VERIFIED`), 단위 30/30, e2e 56/56(라이브), 6프로필×24시드 캘리브레이션, PyCharm Community 2025.3 headless inspection(979→289, 실수정 10범주), `.idea` 커밋 | **JetBrains 활용이 "사후 headless 정적검사 1종"뿐.** IDE 안에서 만들고 디버그한 흔적·실행 구성 없음, Air/Junie 없음, Qodana 없음, Rider(권장) 없음, `.junie/.air` 없음. 기준 문구가 *"how thoroughly and skillfully does the project use JetBrains tools"*인데 **절반을 잃는 구조**(치명) | 8.5–9 (Skyline Gauntlet·Booth Blitz) |
| 2 | **Design** | **7.5 / 10** | 완전한 루프(어트랙트→태그→3라운드→결과→25초 자동 리셋), 등급 6단(S+이름이 대회 태그라인 「SKY'S THE LIMIT」), 결과 브레이크다운·공유 카드 1080×1350·리플레이·보드(ALL-TIME/TODAY)·부스 디스플레이(?display=1)·CSV·리듀스드 모션·키보드/터치·오프라인 PWA·반응형(390/1440px, 오버플로 0). v1.0.1에서 FLICK 겹침·STEAL 모바일 가림 수정 | 부스 키오스크 디테일 공백: ① 어트랙트 오토플레이 데모 없음(정지 화면) ② **태그 입력이 OS 키보드 의존**(터치 키오스크에서 이니셜 입력 UI 없음) ③ 스태프/PIN 모드 없음(누구나 설정 열람·리셋 가능) ④ 내장 소크 테스트/FPS 표시 없음 ⑤ 16:9 부스 모니터 전용 레이아웃(가로 최적화) 없음 ⑥ QR 테이크홈 없음(다운로드 PNG만) | 8.5–9 |
| 3 | **Potential Impact** | **7.5 / 10** | 카테고리 문제를 정면으로: 51초 런(<3분), 제로 튜토리얼, 오프라인 100%(SW+폰트·아이콘·오디오 로컬), **와이파이 없는 2번째 모니터 라이브 보드(BroadcastChannel)**, 운영자 CSV, 자동 리셋, 접근성 | **실제 사람 플레이테스트 증거 0** — 모든 플레이는 스크립트 봇/자동화(51.1초·52.2초). 현장 데이터(처리량, 재도전율, 사람 점수 분포) 없음, 부스 파일럿·스태프 피드백 없음, 이벤트별 브랜딩/확장 계획 없음 | 8.5 |
| 4 | **Quality of the Idea** | **6.5 / 10** | 3개 미세 스킬(플릭 에임·반응·타이밍)을 한 런에 묶은 "gauntlet" 서사 + 최상위 등급명 「SKY'S THE LIMIT」 + **리플레이 무결성 검증(시드+입력 로그)**은 이 표본에서 유일무이. 스코어링·등급을 시뮬레이션으로 캘리브레이션 | 장르 자체가 카테고리 기본값(Devpost이 직접 "aim-trainer·reaction drill"을 예시) → **차별화 약함**. JetBrains 네이티브 트위스트(Air/Junie/IDE 서사) 없음, Cloud9 고유 IP/서사도 없음. "3종 묶음"은 작년 우승작 Junie's Arcade와 구성이 겹침 | 8.5–9 (CALL IT·Sky Circuit·Junie's Arcade형) |
| 5 | **Presentation** | **0 / 10 (미제출 상태)** → 제작 시 잠재 8.0 | 3분 이하 스토리보드(타임코드·내레이션·샷리스트)는 준비됨(`DEMO_VIDEO_SCRIPT.md`), 스크린샷 22장+ux-fix 8장 | **공개 YouTube 영상이 아직 없다.** 심사 기준 5번은 영상이 전제이고, 제출 요건이기도 하다. 현재 상태 = 제출 불가. 스크립트도 v1.0.0 기준(구 UI·구 수치)이라 수정 필요 | 8.5 |

### 3-1. 종합 판정 (현재 상태)
- **현재 점수 평균: (5.5 + 7.5 + 7.5 + 6.5 + 0) ÷ 5 = 5.4 / 10.**
- Stage One(적격성)은 통과 예상. 그러나 **Stage Two에서 수상권(카테고리 상위 2팀) 밖**이 확실시된다.
  약점 순서: **Presentation(영상 부재) > Technological Implementation(JetBrains 깊이) > Quality of the Idea(차별화) > Potential Impact(실증) > Design(키오스크 디테일)**.
- 영상 없이 제출하면 제출 요건 미충족으로 **Stage One 실격 위험**까지 있다. 즉 "지금 상태 점수"는 사실상 0에 가깝다.
- **조건부 재평가:** 아래 P0 4가지를 1주 안에 끝내면 평균 ~8.0–8.3까지 올라 **우승 경쟁권(표본 상위 2~4위 추정)** 진입이 가능하다. P0 없이는 불가.

---

## 4. 강점 vs 약점 Top 5 (요청 5개 축)

### 축 ① 게임성(Gameplay) — **강점 7.5 / 약점 보완 필요**
| | 내용 |
|---|---|
| **강점** | ① 한 런에 **세 가지 다른 스킬 축**(에임/반응/타이밍) — 단조로움 방지·3막 구조(20초+5시행+6회) ② 점수식이 스킬을 실제로 반영(속도 보너스·반응 ms→점수·타이밍 정밀도) ③ **시뮬레이션 캘리브레이션**(6프로필×24시드→등급 컷)과 v1.0.1에서 고친 실제 UX 결함(FLICK 상단 겹침, STEAL 엄지 가림) ④ 51초 완주, 0 튜토리얼 |
| **약점** | ① 같은 장르 14+건 → "또 에임 트레이너" ② 모드 간 난이도 곡선이 고정(플레이어 실력 적응 없음, 진행 중 난이도 램프 없음) ③ 2인 대전·고스트·데일리 시드 없음 ④ 게임패드 미지원 ⑤ STEAL은 모바일 전용 버튼(v1.0.1)으로 개선했지만 데스크톱은 클릭/스페이스 혼용 — 문제 없음 |
| **처방** | **데일리 시드 + 고스트 레이스**(오늘의 1위 입력 로그를 고스트 커서로 재생 — 우리 리플레이 엔진 재활용이라 2~3h) · **2P 핫시트**(같은 시드 2런 비교) · FLICK 난이도 램프(시간 경과에 따라 타깃 수명 −, 반경 −) |

### 축 ② Juicy Feel — **강점(표본 상위권)**
| | 내용 |
|---|---|
| **강점** | 파티클·충격파 링·플로팅 점수·스트릭 배율 칩(전용 레인)·화면 흔들림·골드 PERFECT 펄스·GO 플래시·스캔 링·미스 색 피드백·WebAudio 합성음(외부 음원 0)·진동·리듀스드 모션 — "느낌"의 밀도는 상위권 수준. 60fps 캔버스·DPR 캡·이펙트 나이 컬링으로 지속 사용 안정 |
| **약점** | ① 화면 전환(라운드 배너)은 정적 ② 결과 화면의 카운트업 외 연출 부족(티어 승급 팡파레·NEW RECORD 축하 연출은 단순) ③ 사운드가 전부 합성톤 — 부스 스피커에서의 "웅장함/현장감"은 약함 ④ 히트 스톱·콤보 음정 상승 등 표본 상위작들의 미세 연출 대비 한 단계 낮음 |
| **처방** | 라운드 시작 "3-2-1" 카운트다운 + 사운드 스팅, 등급 승급 시 풀스크린 골드 셰이크+사운드, 콤보 사운드 음정 상승(이미 일부 있음 — 명시적으로 강화), NEW RECORD 시 스크린 플래시. 영상에서 이 구간을 클로즈업 |

### 축 ③ 부스 차별점(Booth Differentiation) — **강점과 공백이 뚜렷**
| | 내용 |
|---|---|
| **강점** | ① **오프라인 100% + PWA 설치** ② **2번째 모니터 부스 디스플레이(?display=1)**: Top10 + "SCORE TO BEAT" 히어로 + 신규 엔트리 토스트(무네트워크 BroadcastChannel) — 카테고리 "massive plus" 정면 충족 ③ 운영자: CSV 내보내기·리셋 확인 모달·사운드/모션/전체화면 ④ 25초 자동 리셋(모달 열림/탭 숨김 시 정지) ⑤ 공유 카드 1080×1350 PNG ⑥ **리플레이 검증**("점수 조작 불가" 공정성 서사 — 표본 유일) |
| **약점** | ① **어트랙트 오토플레이 없음**(줄 서 있는 사람에게 플레이 장면을 못 보여줌) ② **터치 키오스크에서 이니셜 입력 불가능**(OS 키보드 없으면 GUEST 고정) ③ 스태프 모드/PIN 없음 ④ **내장 소크 테스트 없음**(`tests/bot.js`를 UI로 노출하면 1시간 작업) ⑤ QR 테이크홈 없음(공유 카드는 다운로드 파일 — 부스 태블릿에서 공유 어려움) ⑥ 16:9 가로 부스 모니터 전용 "TV 모드" 없음(현재 세로 우선) ⑦ 이벤트별 테마/브랜딩 없음 |
| **처방** | **QR 테이크홈**(오프라인 QR 생성 — C9 Aim Trainer·Skyline Gauntlet이 이미 채택) · **온스크린 3글자 이니셜 입력**(터치) · **어트랙트 오토플레이**(봇 입력 재생) · **운영자 패널(숨김: 리셋/CSV/소크 테스트/디스플레이)** · 가로 1920×1080 TV 레이아웃 검증 |

### 축 ④ JetBrains 활용 증빙 — **가장 큰 약점**
| | 내용 |
|---|---|
| **강점** | 정직하고 구체적: PyCharm Community 2025.3(무료·Apache-2.0) headless inspection 3회(979→289), 실수정 10범주(미사용 심볼/import/CSS 단위/중복 PRNG·봇/Python lint 등), `.idea/`·`tools/pycharm/audit-profile.xml`·XML 원본·summary.json·리포트 스크린샷·`JETBRAINS_EVIDENCE.md`·`TOOLING.md` — "IDE 산출물을 증거로 남겼다"는 점에서 깔끔 |
| **약점** | ① 심사 기준 1번은 *"thoroughly and skillfully use JetBrains tools"* — **CLI 정적검사 1종은 "thorough"가 아니다** ② Category 3 강력 권장 **Rider 미사용**(PyCharm은 허용 도구이나 기대값 차이) ③ **Air/Junie 미사용** — 올해 전면 피처, 보너스 $1,000 요건 ④ **Qodana 미사용**(경쟁 상위권 다수 Qodana CI) ⑤ `.idea` 실행 구성/테스트 실행기/디버그 세션 등 "IDE 안에서 작업했다"는 흔적 없음 ⑥ **문서 정확성 문제:** TOOLING.md에 *"No Junie, JetBrains Air … not available without cost"* 라고 썼는데, 실제로는 **Junie Lite는 모든 JetBrains 계정에 무료**(Air/ Junie CLI에서 사용, 카드 불필요)이고 **WebStorm·Rider는 비상업적 사용 무료**다. 사실과 다르므로 반드시 수정 필요 |
| **처방 (최우선)** | **$0 경로가 열려 있다:** (1) **WebStorm 비상업 무료 라이선스**로 프로젝트 열기 + 런 구성·테스트 실행기로 `tests/unit.html`/e2e 실행 + IDE 검사 스크린샷(+선택: Rider 비상업 무료 설치로 "권장 IDE"도 커버) (2) **JetBrains Air + Junie Lite(무료, 카드 불필요)**로 실제 작업 1~2건 수행(예: 데일리 시드·QR 기능 구현/리팩터, 문서 생성) → **`.junie/` 가이드라인·플랜 커밋**, Junie 공동작성 커밋 트레일러, `AI_SHOWCASE.md`를 "Air+Junie Lite로 이 기능을 이렇게 만들었다"로 재작성 → **보너스 $1,000 자격 확보** (3) 선택: **Qodana**(IDE 내장 Qodana 탭 또는 GitHub Actions — 무료 오픈소스 조건 확인) (4) `TOOLING.md` 재작성: 도구별 역할·명령·증거 링크를 "IDE 워크플로 → AI 에이전트 → 정적검사 → 테스트 → 배포" 파이프라인으로 정리. **예상 반나절~1일, 비용 $0 (JetBrains 계정 로그인만 필요)** ※ Junie Lite 제공 조건은 마케팅 페이지에 "Offer valid until 31 Dec 2026" 표기가 있고 문서 페이지는 상시 무료 티어로 서술 — 사용 전 약관 재확인 |

### 축 ⑤ 데모 영상 임팩트 — **현재 0점, 최대 레버리지**
| | 내용 |
|---|---|
| **강점** | 스토리보드 완성도 높음(타임코드·내레이션·샷리스트·녹화 팁·YouTube 설명문), 라이브 사이트·실기기(데스크톱+390px 휴대폰)·2번째 모니터까지 실제로 보여줄 소재 보유, 티어명이 대회 태그라인과 동일 |
| **약점** | **영상 자체가 없다(제출 불가 상태).** 스크립트가 v1.0.0 기준 구 수치·구 UI(STEAL 하단 게이지, 콤보 우상단)이고, 점수 예시(13,406)도 라이브 최신 플레이(12,500 ELITE/9,953 PRO)와 다름. "누가 왜 이 게임을 쓰는가"의 도입부가 8초로 짧음 — 표본 상위작들은 문제 정의(줄·무튜토리얼·와이파이 단절)를 더 선명하게 보여줌. 내레이션이 영어여야 한다(제출물 영문 요건) |
| **처방** | **D-1순위로 즉시 녹화:** 2:40~2:50, ① 0:00-0:15 문제+해결 한 줄 → ② 0:15-0:35 어트랙트·3모드·ZERO 튜토리얼 → ③ 0:35-1:15 실제 런(FLICK→REACT→STEAL, v1.0.1 UI 그대로, 컷은 라운드 전환에서만) → ④ 1:15-1:35 결과+리플레이 검증(`REPLAY VERIFIED`) → ⑤ 1:35-1:55 공유 카드+부스 디스플레이 라이브 싱크(2번째 창에서 NEW ENTRY 토스트) → ⑥ 1:55-2:15 모바일(390px) 터치 플레이 + 오프라인(비행기 모드 리로드) → ⑦ 2:15-2:35 JetBrains 워크플로(JetBrains Air/Junie Lite·WebStorm·Qodana/PyCharm 증거 화면) + 30/30·56/56 테스트 → ⑧ 2:35-2:45 엔드카드(URL+저장소+MIT). **영어 내레이션 또는 영어 자막 필수**, 자막은 화면 하단 고정 |

---

## 5. 우승권 진입 처방전 (D-13 → 제출까지)

> 원칙: **1번 기준(JetBrains 깊이)이 타이브레이커이자 최대 감점** → 여기에 가장 먼저 투자한다. **5번(Presentation/영상)**은 하드 요건 → 최우선 완료. **4번(차별화)**은 1개 기능만 확실히. **3번(실증)**은 작게라도 실제 사람 데이터.

### P0 — 이거 없으면 수상권 진입 불가 (12/30~1/6, 총 ~1.5일 분량, 전부 $0)
| 순위 | 작업 | 겨냥 기준 | 구체안 | 비용 | 예상 소요 | 필요 권한/의존 |
|---|---|---|---|---|---|---|
| P0-1 | **데모 영상 제작·공개 업로드** | Presentation(5), 제출 요건 | `docs/DEMO_VIDEO_SCRIPT.md`를 v1.0.1 기준으로 갱신(수치 12,500/51.1s·9,953/52.2s, 새 STRIKE 버튼·콤보 레인·safe zone) 후 1080p 60fps 화면 녹화 + 영어 내레이션(또는 영어 자막) → YouTube **공개(Public)** 업로드(제목/설명에 라이브 URL·저장소) → Devpost 영상 필드에 링크 | $0 | 녹화·편집 1.5~2h | **서현 님**: 목소리 녹음(또는 자막만으로 진행 결정)·YouTube 업로드 확인 |
| P0-2 | **JetBrains 깊이 확장(free)** | Technological Implementation(1), 보너스 | ① WebStorm 비상업 무료(Rider도 비상업 무료)로 프로젝트 열고 `.idea` 런 구성·테스트 실행기·IDE 검사 결과 커밋 + 스크린샷 ② **JetBrains Air + Junie Lite(무료, 카드 불필요)**로 실제 기능 1~2건 구현(예: 데일리 시드/QR) → `.junie/` 가이드라인·플랜 파일 커밋, 커밋 트레일러 `Co-authored-by: Junie` ③ `TOOLING.md`·`AI_SHOWCASE.md`를 "Air+Junie Lite → IDE → Qodana/PyCharm → 테스트 → Pages" 파이프라인으로 재작성 ④ (선택) Qodana IDE 탭/CI | $0 | 반나절~1일 | **서현 님**: JetBrains 계정 로그인(또는 신규 무료 계정 생성) 1회 |
| P0-3 | **차별점 1개 확실히: 데일리 시드 + '오늘의 1위 고스트'** | Quality of the Idea(4), 게임성 | 엔진이 이미 시드 결정론·입력 로그 보유 → 날짜 기반 시드(`DAY_SEED`)로 전원 같은 타깃 순서 + 오늘 1위 입력을 고스트 커서로 실시간 재생(이미 리플레이 렌더러 있음) + 결과에 "vs 1위 +120" 표시. 어트랙트/보드에도 "TODAY'S COURSE" 표기 | $0 | 2~3h | 없음(우리 작업) |
| P0-4 | **실사용 근거 만들기(작게라도)** | Potential Impact(3) | 지인 5~10명에게 실제 플레이(폰/PC 모두) → 점수·런타임·재도전 여부·문제점 기록(개인정보 없이 익명) → `docs/FIELD_TEST.md`에 표·정성피드백. 60초 런 기준 시간당 처리량(예: 60s+25s 리셋 → 최대 ~40명/시간) 계산·명시 | $0 | 1~2h | **서현 님**: 지인 몇 명 테스트 협조(원치 않으면 본인 3~5회 세션으로 축소) |

### P1 — 수상 경쟁력을 한 단계 올리는 부스 기능 (1/7~1/10, 각 1~3h)
| 작업 | 겨냥 | 효과 |
|---|---|---|
| **QR 테이크홈 스킬 카드**(오프라인 QR 생성, 카드 결과를 URL fragment로 인코딩) | Design(2), Potential Impact(3) | 표본 상위 2건이 채택한 "줄 서 있는 사람이 결과를 가져가는" 대표 기능. 기존 sharecard.js 재활용 |
| **온스크린 3글자 이니셜 입력**(터치 키오스크) | Design(2) | 키보드 없는 태블릿 부스에서 태그 가능(현재 GUEST 고정) |
| **어트랙트 오토플레이 데모**(봇이 어트랙트 화면 뒤에서 플레이, 터치하면 시작) | Design(2), 게임성 | 줄 선 사람에게 "무엇을 하는 게임"인지 즉시 전달. `tests/bot.js` 재활용 |
| **운영자(Staff) 패널 + 내장 소크 테스트** | Design(2), Technological Implementation(1) | PIN/숨김 조합(설정 → 운영자 모드): 리셋·CSV·디스플레이·봇 N런 소크 테스트(FPS/오류 카운트 표시) — "신뢰성"을 화면으로 증명 |
| **가로 16:9 TV 모드 점검**(1920×1080에서 어트랙트·게임·보드 가독성) | Design(2) | 부스 모니터에서의 완성도 |
| **2P 핫시트**(같은 시드 2런 비교) | Quality of the Idea(4) | 표본 1건(SkyPulse Relay)만 보유 — 차별화 가점 |

### P2 — 제출 직전 하이진 (1/11~1/12)
1. **저장소 About 보강(1분):** 현재 GitHub About의 description·homepage가 **비어 있다**(확인: `gh repo view pinuna/cloud9-reflex-arena` → `"description":""`, `"homepageUrl":""`). 라이선스(MIT)는 노출됨. → 설명·홈페이지에 `https://pinuna.github.io/cloud9-reflex-arena/` 설정 권장.
2. **README 최상단**: 라이브 데모 버튼·3분 영상 링크·카테고리 명시·JetBrains 도구 요약을 첫 화면에 배치.
3. **Devpost 제출 폼**: 카테고리 3 선택 · repo URL · live URL · 영상 URL · 영문 설명(Tooling Explanation 포함) · Methodology(리포 파일 링크) · 스크린샷 5~8장 · **보너스 AI Workflow Story 링크**(Junie/Air 사용 후 `docs/AI_SHOWCASE.md` 또는 사례 글 URL).
4. **최종 QA**: 라이브 사이트에서 e2e 56/56 재실행, 오프라인(서비스워커) 동작 확인, 시크릿 브라우저에서 데모 URL·영상 링크 공개 상태 확인.
5. **제출은 1/11까지 완료**(마감 1/13 04:00 KST 직전 Devpost 트래픽 폭주 대비). 제출 후 갤러리 공개 시 경쟁작 재스캔.

### 하지 말 것(시간 대비 효과 낮음)
- 3D/고급 그래픽 엔진 전환, 새 미니게임 추가(3종으로 충분), 유료 JetBrains 라이선스·유료 API·서버 인프라(오프라인 로컬 원칙과 충돌), 모바일 앱 패키징, 과도한 리팩터.

---

## 6. "우승권 컷"을 맞추기 위한 스코어 시뮬레이션

| 시나리오 | Tech Impl | Design | Impact | Idea | Presentation | 평균 | 판정 |
|---|---:|---:|---:|---:|---:|---:|---|
| 현재 그대로 제출(영상 없음) | 5.5 | 7.5 | 7.5 | 6.5 | 0 | **5.4** | 상위 20% 밖 · 제출 요건 위반 위험 |
| 영상만 추가 | 5.5 | 7.5 | 7.5 | 6.5 | 8.0 | **7.0** | 본선 통과·수상권 밖(상위 10~20% 추정) |
| P0 전체(영상+JetBrains 확장+데일리 시드·고스트+현장테스트) | 8.0 | 7.5 | 8.0 | 8.0 | 8.3 | **8.0** | **수상 경쟁권(상위 2~4위 추정)** |
| P0+P1(Q R카드·이니셜입력·오토플레이·스태프/소크·TV모드) | 8.5 | 8.5 | 8.5 | 8.5 | 8.5 | **8.5** | **우승 후보(상위 1~2위 추정)** |
| 표본 최상위(Skyline Gauntlet·Booth Blitz급) 추정 | 8.5–9 | 8.5–9 | 8–8.5 | 8.5–9 | 8.5 | **8.5–9** | 현 기준선 |

> **결론 한 줄:** 우리 프로젝트는 **기술적 완성도·게임 필·부스 오프라인 설계는 이미 상위권**이지만, **"JetBrains를 얼마나 깊이 썼는가"(1번 기준·타이브레이커)와 "영상"(5번·제출 요건)이 결정적으로 비어 있어 지금은 우승권이 아니다.** P0 4건(약 1.5일, $0)으로 8.0까지, P1까지 하면 8.5 — 즉 **"13일 중 3~4일을 쓰면 우승 경쟁권에 오를 수 있다."**

---

## 7. 출처 (2026-12-30 조회)

**공식**
- 대회 홈(참가 7,056명·상금·요건): https://cloud9.devpost.com/
- Official Rules(§6 Judges & Criteria·일정·제출 요건): https://cloud9.devpost.com/rules
- Submission Specifics(Category 3 세부·Judges Look For·보너스): https://cloud9.devpost.com/details/submission-specifics
- Updates("Think Like a Coach", "Tell Your AI Story" 등): https://cloud9.devpost.com/updates
- Project Gallery(미공개 확인): https://cloud9.devpost.com/project-gallery
- 전년(2025) 대회·우승작: https://cloud9-25.devpost.com/ · https://devpost.com/software/junie-s-arcade · JetBrains Blog https://blog.jetbrains.com/blog/2026/04/16/sky-s-the-limit-hackathon-180-projects-connecting-developers-and-esports/
- Junie Lite(무료 티어): https://junie.jetbrains.com/docs/junie-lite.html · https://junie.jetbrains.com/
- JetBrains Air + Junie 문서: https://junie.jetbrains.com/docs/junie-in-air.html
- WebStorm/Rider 비상업 무료: https://www.jetbrains.com/non-commercial/ · https://sales.jetbrains.com/hc/en-gb/articles/18950890312210

**경쟁작(위 표 20건)**
- devpost.com/software/skyline-gauntlet · skyline-reflex-cloud9-booth-blitz · c9-aim-trainer · call-it-a-decision-speed-game-sense-mini-game · sky-circuit · booth-rush-pyie7q · clutch-5rw0xv · skypulse-relay · skypulse-c9 · skyline-sprint-fzdym0 · c9-sky-clutch · cloud9-skyline-breach · cloud-rider-cloud9-booth-arcade · cloudstrike-arcade · cloud9-strike · skyline-reflex-booth-aim-reaction-trainer · sky-s-the-limit-reflex-arena · sky-s-the-limit-booth-mini-game · cloud9-booth-rush · github.com/bodiovn-sys/sky-flick

**우리 저장소 실측**
- 라이브: https://pinuna.github.io/cloud9-reflex-arena/ (v1.0.1) · 저장소: https://github.com/pinuna/cloud9-reflex-arena (MIT)
- `tests/e2e-report.json`(라이브 56/56, 2026-12-30 20:46) · `tests/unit.js` 30/30 · `docs/METHODOLOGY.md` · `docs/TOOLING.md` · `docs/JETBRAINS_EVIDENCE.md` · `docs/AI_SHOWCASE.md` · `docs/DEMO_VIDEO_SCRIPT.md` · `docs/screenshots/ux-fix/`(전후 8장)

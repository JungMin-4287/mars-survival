# MISSION MARS 2050

중학교 1~3학년 과학 수업용 한국어 화성 생존 게임입니다. 탐사대원 4명, 장비 예산 1,000P, 5일씩 6턴으로 진행합니다. 같은 시드와 난이도를 쓰면 학급에서 동일한 출발 조건으로 전략을 비교할 수 있습니다. 학년 설정은 힌트에만 영향을 줍니다.

## 3D 기지 조작

학생은 브라우저에서 참여하며 별도 설치가 필요 없습니다. WebGL 2를 지원하면 3D 지도가 열립니다. 지원하지 않는 브라우저에서는 Canvas 2D로 같은 3D 모델을 그립니다. 조명과 표면 묘사를 줄여 건설과 직접 운전 기능을 유지합니다. 3D 모듈을 불러올 수 없는 경우에는 평면 건설 지도를 표시합니다.

- 1구역에 태양광 패널, 2구역에 배터리를 건설해 전력선을 연결해 보세요. 인접한 물 재활용 장치와 산소발생기도 펌프 전력을 절약합니다. 직결 효과는 새 임무부터 적용됩니다.
- 드래그로 지도를 회전하고, 구역 선택 후 확대할 수 있습니다. 지상 시점과 큰 화면을 함께 사용할 수 있습니다. Esc로 큰 화면을 닫습니다. 밤 버튼은 조명만 바꿉니다.
- 직접 운전을 누르고 화살표 키, WASD 또는 화면 조이스틱으로 이동합니다. 목표에서 작업 버튼이나 E를 누르고 정차한 뒤, 기지에 돌아와 인계합니다. 5일마다 세 곳을 한 번씩 방문할 수 있습니다. 건설 단계의 보급 기록은 임무 시작 시 함께 저장됩니다.

## 개발용 실행 및 검증

개발하려면 Node.js 22.16 이상이 필요합니다.

```bash
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run test:city
```

3D 건설과 운전은 `test:city`로 검증합니다. 그래픽 가속 없는 환경은 `MARS_FALLBACK=1 npm run test:city`와 `MARS_FALLBACK=1 npm run test:browser`로 검증합니다.

`npm run test:browser`는 `dist/`를 로컬에서 제공하고 Chromium으로 실제 UI를 진행합니다. 시스템 Chromium을 사용하려면 `MARS_CHROMIUM=/usr/bin/chromium npm run test:browser`를 실행하세요. `MARS_KEEP_SCREENSHOTS=1`을 추가하면 임시 디렉터리에 화면을 저장합니다. 배포용 파일은 `dist/`에 생성됩니다.

## 수업 진행

1. 임무 설명 5분. 30일간 건강을 유지하면서 자원을 확보하고 과학 성과를 쌓는 것이 목표입니다.
2. 장비 편성 10분. 지도에서 구역과 시설을 차례로 누르면 그 자리에 시설이 건설됩니다. 양지 능선은 태양광 발전량이 높습니다. 출발 전에는 시설을 철거하고 건설비 전액을 돌려받을 수 있습니다.
3. 작전 30분. 관측 자료를 바탕으로 대응, 기지 운전, 탐사·정비를 조합합니다. 5일 뒤 자원 변화 예측을 살펴보고 선택을 확정합니다. 작전 전에 출동을 예약하거나 작전이 진행되는 동안 지도에서 탐사차 또는 대원을 보낼 수 있습니다. 얼음 퇴적층에서는 물을 회수하고 현무암 지대에서는 탐사 점수를 얻습니다. 한 번의 출동으로 한 구역을 조사하며 같은 반이 조사한 구역은 학급 탐사 지도에 함께 표시됩니다. 재생 중 멈추거나 바로 결과로 이동할 수 있고, 다음 결정 전에는 시간이 멈춥니다.
4. 결과 분석 10분. 자원 그래프와 작전 기록을 비교하고 잘된 선택과 바꿀 선택을 하나씩 고릅니다.
5. 공유 5분. 예를 들어 먼지 폭풍 속 태양광 운용과 원자력 보조 전략의 장단점을 설명합니다.

결과는 브라우저에 자동 저장되고 JSON으로 다운로드하거나 인쇄할 수 있습니다. 같은 브라우저에서 다시 열면 마지막으로 확정한 턴 이후부터 재개합니다. 하루별 계기 변화는 턴 계산 결과를 보여 주는 시각화입니다. 게임의 자원량 및 건강 점수는 교육용 가상 수치입니다. 과학 배경은 NASA의 [화성 개요](https://science.nasa.gov/mars/facts/), [화성의 먼지 폭풍](https://science.nasa.gov/solar-system/planets/mars/the-fact-and-fiction-of-martian-dust-storms/), [물 회수 시스템](https://www.nasa.gov/missions/station/iss-research/nasa-achieves-water-recovery-milestone-on-international-space-station/), [화성 산소 생산 실험 MOXIE](https://science.nasa.gov/mission/mars-2020-perseverance/moxie/)를 참고할 수 있습니다. MOXIE는 화성 대기의 이산화탄소에 고체산화물 전기분해를 적용한 실험이며 게임의 구매 장비는 저장된 물을 전기분해합니다.

## 구조와 Firebase 확장 지점

| 모듈 | 책임 |
| --- | --- |
| `src/catalog.ts` | 자원, 장비, 난이도 및 학년 정의 |
| `src/events.ts` | 돌발 상황 32종, 대응 비용, 과학 설명, 시드 기반 추첨 |
| `src/colony.ts` / `src/colonyArt.ts` | Three.js 지형과 시설, 실시간 물류 및 카메라 조작 |
| `src/engine.ts` | 장비 예산 검사, 순수 턴 계산, 상태·점수 산정 |
| `src/storage.ts` | 버전이 붙은 명령 기록, 재생 검증, 비동기 저장 인터페이스 |
| `src/main.ts` / `src/visuals.ts` | 한국어 화면, 키보드 흐름, 기지 SVG, 자원 그래프 및 출력 |

연습 모드는 `LocalMissionRepository`를 사용합니다. 2차 학급 모드에서는 인증된 학생과 학급 세션에 범위를 제한한 Firestore 구현체를 `MissionRepository`에 맞추어 주입할 수 있습니다. 턴 확정 시 세션 ID와 익명 UID를 경로에 사용하고, 명령 배열 길이를 턴 번호와 함께 트랜잭션으로 확인하면 재시도와 중복 제출을 처리할 수 있습니다. 명령 스키마 버전은 사건과 엔진 규칙을 함께 식별하므로 밸런스 변경 시 기존 기록을 유지할 재생 경로나 마이그레이션이 필요합니다.

Firebase 인증, 승인 교사 권한, 세션, 실시간 현황, CSV, Firestore 보안 규칙 및 Emulator 테스트는 [2차 명세](PROJECT_SPEC.md#2차-개발--firebase-학급-모드)의 범위입니다. 1차 앱은 Firebase 설정과 외부 API 없이 실행됩니다.

## Firebase 학급 채널 연결

Firebase Hosting에서는 웹 설정을 `/__/firebase/init.json`에서 가져옵니다. 교사 화면은 `/teacher`이며 21개 채널을 선택할 수 있습니다. Authentication에서 Google과 익명 로그인을 활성화하고 기본 Firestore 데이터베이스를 생성합니다. 교사 Google 로그인 후 표시되는 UID를 확인하고 프로젝트 관리자가 `teachers/{UID}` 문서를 만듭니다. 각 교사의 채널 목록은 본인만 읽으며 학생은 무작위 참여 링크로 해당 수업의 운영 상태를 구독합니다. 개인 게임 기록은 이 버전에서 기기에 저장됩니다.

`npm run test:firebase`로 Firestore Emulator에서 권한을 검사하고, `npm run build` 후 `npx firebase deploy --only firestore,hosting --project PROJECT_ID`로 배포합니다.

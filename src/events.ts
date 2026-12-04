import type { Effects, Gear } from './catalog.ts'

export interface Response {
  label: string
  cost: number
  effects: Effects
  gear?: Gear
}

export interface Incident {
  id: string
  type: keyof typeof sectors
  title: string
  observation: string
  impact: Effects
  responses: [Response, Response, ...Response[]]
  science: string
  advanced: string
  sunlight?: number
  wear?: { gear: Gear; loss: number }
}

export const sectors = {
  dust: { icon: '≋', name: '기상' }, air: { icon: '◌', name: '대기' },
  cold: { icon: '❄', name: '열 제어' }, radiation: { icon: '☢', name: '방사선' },
  water: { icon: '◈', name: '수자원' }, equipment: { icon: '⚙', name: '설비' },
  survey: { icon: '◎', name: '탐사' }, food: { icon: '✦', name: '식량' },
} as const

const option = (label: string, effects: Effects, cost = 0, gear?: Gear): Response =>
  ({ label, effects, cost, gear })

export const incidents: readonly Incident[] = [
  { id: 'global-dust', type: 'dust', title: '광역 먼지 폭풍', observation: '정오에도 일사량이 평소의 35%로 떨어졌다. 대기 중 먼지 농도가 계속 상승한다.', impact: { power: -9 }, sunlight: 0.35,
    responses: [option('연구실 부하를 줄인다', { power: 10, science: -3 }), option('예비 전력 팩을 꺼낸다', { power: 19 }, 38), option('차폐된 배선으로 우회한다', { power: 14 }, 10, 'reactor')],
    science: '떠다니는 먼지는 빛을 산란시켜 지표에 도달하는 햇빛을 줄인다.', advanced: '일사량이 35%라면 정격 25 kWh의 태양광은 내구도 손실을 빼기 전에도 약 8.75 kWh만 생산한다.' },
  { id: 'dust-coating', type: 'dust', title: '태양광 표면 퇴적', observation: '하늘은 맑아졌지만 패널 위에 먼지 막이 남았다. 출력이 평소의 60% 수준이다.', impact: { power: -5 }, sunlight: 0.6, wear: { gear: 'solar', loss: 12 },
    responses: [option('정전기 브러시를 구동한다', { power: 8 }, 22), option('전력 사용 순서를 바꾼다', { power: 6, science: -2 }), option('로봇으로 패널을 턴다', { power: 11 }, 0, 'rover')],
    science: '패널에 쌓인 먼지가 빛을 가리면 하늘이 맑아도 발전량이 떨어진다.', advanced: '대기 먼지와 표면 먼지는 다른 경로로 광량을 줄인다. 청소는 표면 퇴적에만 효과가 있다.' },
  { id: 'dust-devil', type: 'dust', title: '먼지 회오리 접근', observation: '카메라에서 좁고 이동이 빠른 먼지 기둥을 포착했다.', impact: { power: -4 }, sunlight: 0.82,
    responses: [option('외부 작업을 미룬다', { health: 3, science: -2 }), option('고정 카메라로 추적한다', { power: -5, science: 7 })],
    science: '지표 가까운 공기가 가열되어 상승하면 회전하는 먼지 기둥이 생길 수 있다.', advanced: '짧게 지나가는 국지 현상은 여러 날 지속되는 광역 폭풍과 에너지 계획이 달라야 한다.' },
  { id: 'abrasion', type: 'dust', title: '외부 필터 마모', observation: '환기 전처리 장치의 압력 차가 평소보다 30% 커졌다.', impact: { power: -6, health: -4 },
    responses: [option('필터를 교체한다', { power: 5, health: 4 }, 32), option('통과 유량을 제한한다', { power: 3, oxygen: -4 }), option('외부 공기 흡입구를 닫는다', { power: 2, science: -2 })],
    science: '필터가 막히면 같은 양의 기체를 보내는 데 팬이 더 많은 에너지를 쓴다.', advanced: '필터 양쪽의 압력 차는 막힘을 추정하는 간접 지표다.' },
  { id: 'seal', type: 'air', title: '에어록 미세 누출', observation: '격실 압력이 느리게 떨어지고 문 가장자리의 초음파 신호가 강해졌다.', impact: { oxygen: -14, health: -3 },
    responses: [option('격실을 분리한다', { oxygen: 9, science: -3 }), option('밀봉재로 누출부를 막는다', { oxygen: 12, health: 3 }, 44)],
    science: '기체는 압력이 높은 실내에서 압력이 낮은 바깥으로 빠져나간다.', advanced: '격실을 분리하면 누출과 연결된 기체 부피를 줄여 나머지 기지 압력을 보호할 수 있다.' },
  { id: 'scrubber', type: 'air', title: '이산화탄소 제거제 포화', observation: '산소 계기는 정상이나 실내 이산화탄소 농도가 상승한다.', impact: { health: -9, power: -3 },
    responses: [option('흡착통을 교체한다', { health: 9 }, 35), option('예비 흡착통을 재생한다', { health: 7, power: -8 }), option('저부하 격실로 이동해 활동을 줄인다', { health: 3, science: -3 })],
    science: '산소가 충분해도 이산화탄소가 쌓이면 호흡 환경이 나빠진다.', advanced: '재생형 흡착제는 열 등을 사용해 붙잡은 기체를 떼어 내고 다시 사용할 수 있다.' },
  { id: 'sensor', type: 'air', title: '산소 센서 불일치', observation: '같은 방의 센서 두 개가 서로 다른 농도를 보고한다.', impact: { power: -3 },
    responses: [option('표준 기체로 두 센서를 점검한다', { science: 5 }, 25), option('예비 센서로 교차 측정한다', { science: 3, power: -3 }), option('보수적으로 산소를 추가한다', { oxygen: -5, health: 2 }), option('측정이 확인된 격실로 이동한다', { health: 1, science: -2 })],
    science: '한 센서만으로는 실제 변화와 계측기 오류를 구분하기 어렵다.', advanced: '교정은 알려진 기준값과 센서 응답을 비교하는 과정이다.' },
  { id: 'membrane', type: 'air', title: '전기분해 막 열화', observation: '같은 전력을 넣어도 발생기에서 나오는 산소가 줄었다.', impact: { oxygen: -9 }, wear: { gear: 'electrolyzer', loss: 23 },
    responses: [option('예비 산소를 공급한다', { oxygen: 8 }, 28), option('가동 시간을 늘린다', { oxygen: 7, power: -8, water: -8 }), option('격실의 비필수 운전을 중지한다', { oxygen: 4, science: -2 })],
    science: '물을 산소와 수소로 나누려면 물과 전기 에너지가 필요하다.', advanced: '이상적으로 물 9 kg에서 산소 8 kg과 수소 1 kg을 얻는다. 실제 계통에는 추가 손실이 있다.' },
  { id: 'frozen-line', type: 'cold', title: '급수관 동결', observation: '외부 배관 온도가 영하로 내려간 뒤 유량계 값이 급격히 낮아졌다.', impact: { water: -15, power: -4 },
    responses: [option('히터로 배관을 녹인다', { water: 13, power: -8 }), option('저장 탱크로 우회한다', { water: 7 }, 16), option('동결 구간을 격리한다', { water: 3 })],
    science: '배관 속 물이 얼면 흐름이 막히며 팽창으로 관이 손상될 수 있다.', advanced: '온도가 녹는점에 도달해도 얼음이 녹는 동안에는 추가로 융해열이 필요하다.' },
  { id: 'thermal', type: 'cold', title: '냉각 회로 온도 이상', observation: '순환 펌프는 도는데 전자 장비 온도가 평소보다 높다.', impact: { power: -8, science: -3 },
    responses: [option('예비 펌프를 연결한다', { power: 6, science: 3 }, 30), option('고열 장비 작동을 멈춘다', { power: 10, science: -3 })],
    science: '냉각수는 높은 온도의 장비에서 낮은 온도의 방열부로 열을 옮긴다.', advanced: '방열기는 복사로 에너지를 내보낸다. 냉각 흐름이 부족하면 열원이 과열되기 쉽다.' },
  { id: 'night-cold', type: 'cold', title: '야간 난방 수요 급증', observation: '밤 기온 하락으로 기지 벽을 통한 열 손실이 늘었다.', impact: { power: -13, health: -4 },
    responses: [option('공용 공간만 집중 난방한다', { power: 8, health: 2 }), option('보조 단열 덮개를 설치한다', { power: 11, health: 4 }, 42)],
    science: '실내외 온도 차가 커지면 같은 벽을 통한 열 이동이 증가한다.', advanced: '단열을 강화하면 온도 차가 같아도 열 손실률을 줄일 수 있다.' },
  { id: 'condensation', type: 'cold', title: '차가운 내벽의 결로', observation: '잠자는 격실 벽에 물방울이 생겼고 실내 습도가 계속 높다.', impact: { health: -5 },
    responses: [option('응축수를 모아 정제한다', { water: 6, power: -5, health: 4 }), option('제습 장치의 필터를 교체한다', { health: 5 }, 20), option('침상을 마른 격실로 옮긴다', { health: 2 })],
    science: '물기를 머금은 공기가 차가운 벽을 만나면 수증기가 물방울로 변할 수 있다.', advanced: '공기가 이슬점 아래로 식으면 수증기 일부가 응결한다.' },
  { id: 'solar-particles', type: 'radiation', title: '태양 입자 경보', observation: '입자 검출기가 급증을 감지했다. 예정된 외부 작업이 남아 있다.', impact: { health: -18 },
    responses: [option('물탱크 뒤 대피실에 머문다', { health: 13, science: -4 }), option('외부 측정을 로봇에 맡긴다', { health: 11, power: -6, science: 4 }, 0, 'rover'), option('차폐 격실에서 실내 연구를 계속한다', { health: 10, science: 2 }, 0, 'shield')],
    science: '태양에서 날아온 고에너지 입자는 우주비행사의 피폭량을 높일 수 있다.', advanced: '물처럼 수소가 많은 물질은 일부 입자의 에너지를 줄이는 데 쓰인다. 차폐 효과는 입자 종류와 에너지에 따라 다르다.' },
  { id: 'dose', type: 'radiation', title: '누적 피폭 경고', observation: '이번 구간 외부 작업자의 선량계 누적값이 운영 기준에 가까워졌다.', impact: { health: -10 },
    responses: [option('외부 작업을 교대·단축한다', { health: 8, science: -2 }), option('시료를 원격으로 분석한다', { health: 7, power: -7, science: 5 })],
    science: '방사선에 노출되는 시간과 세기가 커지면 누적 선량이 늘어난다.', advanced: '노출 시간을 줄이는 전략과 차폐로 선량률을 낮추는 전략은 함께 적용할 수 있다.' },
  { id: 'dosimeter', type: 'radiation', title: '선량계 데이터 공백', observation: '외부 작업자의 선량계 한 대가 기록을 중단했다.', impact: { science: -4 },
    responses: [option('보조 선량계를 배치한다', { science: 7 }, 24), option('계측 복구까지 실내 작업을 한다', { health: 3, science: 1 })],
    science: '방사선은 눈에 보이지 않으므로 계측 자료를 바탕으로 계획해야 한다.', advanced: '측정값이 비어 있는 구간은 선량이 0이라는 의미가 아니다.' },
  { id: 'shelter', type: 'radiation', title: '대피실 차폐 틈 발견', observation: '대피실 출입구와 벽 쪽 선량계 사이에 차이가 있다.', impact: { health: -8 }, wear: { gear: 'shield', loss: 16 },
    responses: [option('물통을 옮겨 입구를 보강한다', { health: 6, power: -4 }), option('차폐 블록을 추가한다', { health: 8 }, 38), option('선량이 가장 낮은 구역으로 이동한다', { health: 4 })],
    science: '차폐가 얇은 부분을 통과하는 입자가 상대적으로 많을 수 있다.', advanced: '평균 두께가 같아도 사람과 입자 경로에 따른 차폐 두께가 달라질 수 있다.' },
  { id: 'water-ice', type: 'water', title: '얕은 지하 얼음 후보', observation: '레이더 반사와 저온 지층이 같은 위치에서 확인됐다.', impact: {},
    responses: [option('채취한 시료를 녹이고 정제한다', { water: 14, power: -9, science: 8 }, 25), option('지도를 보강하고 채취를 보류한다', { science: 4 }), option('로봇으로 얕은 층을 시추한다', { power: -5, science: 9 }, 0, 'rover')],
    science: '얼음 후보 지층의 물도 녹이고 정제한 뒤에야 이용할 수 있다.', advanced: '레이더는 물 얼음을 직접 확인하지 않는다. 다른 물질도 비슷한 반사 신호를 낼 수 있다.' },
  { id: 'brine', type: 'water', title: '염분 높은 원수', observation: '수원 샘플의 전기 전도도가 기준보다 높다.', impact: { water: -10 },
    responses: [option('담수화 장치를 가동한다', { water: 14, power: -9, science: 3 }), option('오염 원수를 분리한다', { water: 4 }, 12), option('처리가 끝날 때까지 취수를 중단한다', { science: -2 })],
    science: '물에 녹은 이온이 많으면 전류가 더 잘 흐른다.', advanced: '전도도는 총 용존 이온의 간접 지표다. 안전성을 확인하려면 어떤 물질인지도 분석해야 한다.' },
  { id: 'filter', type: 'water', title: '재활용 필터 막힘', observation: '같은 펌프 출력에서 정제수가 평소의 절반만 나온다.', impact: { water: -13 }, wear: { gear: 'recycler', loss: 22 },
    responses: [option('역세척을 실시한다', { water: 9, power: -5 }), option('필터 카트리지를 교체한다', { water: 12 }, 38), option('해당 회수 계통을 차단한다', { water: 3 })],
    science: '필터에 입자가 쌓이면 물이 통과하기 어려워진다.', advanced: '역세척은 흐름의 방향을 바꿔 퇴적물을 제거하지만 세척수와 에너지가 든다.' },
  { id: 'tank', type: 'water', title: '저장 탱크 수위 저하', observation: '사용량은 그대로인데 저장 탱크 수위가 계속 내려간다.', impact: { water: -17 },
    responses: [option('탱크 밸브를 잠근다', { water: 8, science: -1 }), option('예비 탱크로 이송한다', { water: 13, power: -4 }, 25)],
    science: '탱크 유입량과 배출량의 차이로 설명되지 않는 감소는 누출 신호일 수 있다.', advanced: '질량 수지를 적용하면 계측 오차와 실제 손실을 비교할 수 있다.' },
  { id: 'battery', type: 'equipment', title: '배터리 유효 용량 감소', observation: '충전량 표시가 가득 차도 방전 중 전압이 빠르게 떨어진다.', impact: { power: -11 }, wear: { gear: 'battery', loss: 23 },
    responses: [option('충전·방전 전류를 제한한다', { power: 6, science: -2 }), option('예비 셀을 교체한다', { power: 11 }, 40)],
    science: '배터리가 노후되면 같은 크기라도 저장하거나 꺼내 쓸 수 있는 에너지가 줄어든다.', advanced: '내부 저항이 증가하면 큰 전류가 흐를 때 전압 강하와 발열이 커진다.' },
  { id: 'breaker', type: 'equipment', title: '전원 차단기 작동', observation: '난방기와 시료 분석기가 동시에 켜질 때 차단기가 떨어졌다.', impact: { power: -9, science: -3 },
    responses: [option('장비를 순서대로 가동한다', { power: 7, science: 2 }), option('예비 회로에 부하를 분산한다', { power: 9, science: 4 }, 32)],
    science: '여러 장비를 동시에 켜면 순간 전력 요구량이 커진다.', advanced: '순간 전력(kW)과 한 구간에 소비한 에너지(kWh)는 서로 다른 값이다.' },
  { id: 'rover-wheel', type: 'equipment', title: '로봇 바퀴 헛돎', observation: '바퀴는 도는데 영상 속 로봇 위치가 거의 변하지 않는다.', impact: { science: -5 }, wear: { gear: 'rover', loss: 27 },
    responses: [option('경사가 완만한 쪽으로 우회한다', { power: -3, science: 5 }), option('탐사 구간을 축소한다', { power: 3, science: 2 }), option('로봇 속도를 낮추고 접지력을 확보한다', { power: -5, science: 9 }, 0, 'rover')],
    science: '느슨한 모래에서는 회전력이 앞으로 나아가는 힘으로 잘 전달되지 않는다.', advanced: '바퀴의 회전 이동거리와 실제 이동거리를 비교하면 미끄러짐의 크기를 추정할 수 있다.' },
  { id: 'reactor-cooling', type: 'equipment', title: '보조 열교환기 성능 저하', observation: '보조 전력 계통에서 열교환기 온도가 올라가 출력이 제한됐다.', impact: { power: -9 }, wear: { gear: 'reactor', loss: 20 },
    responses: [option('발전 부하를 낮추고 방열한다', { power: 4, science: -2 }), option('예비 열교환기를 사용한다', { power: 10 }, 44)],
    science: '열을 이용하는 발전 장치도 정상 작동하려면 남는 열을 밖으로 내보내야 한다.', advanced: '화성 표면에서는 방열 설계가 기압, 복사, 먼지 조건의 영향을 받는다.' },
  { id: 'strata', type: 'survey', title: '층리가 뚜렷한 노두', observation: '절벽 단면에서 서로 색이 다른 평행한 암석층을 발견했다.', impact: {},
    responses: [option('여러 층을 분리 채취한다', { science: 13, oxygen: -5, health: -3 }), option('멀리서 영상과 위치를 기록한다', { science: 6, power: -2 }), option('기지 지도에 노두 위치만 표시한다', { science: 2 })],
    science: '서로 다른 층은 시간이 지나면서 퇴적 조건이 바뀌었다는 단서다.', advanced: '층의 순서는 상대적 시간 정보를 주지만 교란이나 침식 여부를 함께 확인해야 한다.' },
  { id: 'magnetic', type: 'survey', title: '국소 자기 이상', observation: '나침반 계측값이 짧은 구간 안에서 크게 달라진다.', impact: {},
    responses: [option('격자 경로로 반복 측정한다', { power: -8, science: 11 }), option('한 지점의 이상값을 기록한다', { science: 4 })],
    science: '암석에 남은 자화는 주변 자기장에 영향을 줄 수 있다.', advanced: '측정 위치를 바꿔 반복하면 장비 오차와 공간적 패턴을 비교할 수 있다.' },
  { id: 'meteorite', type: 'survey', title: '금속질 암석 발견', observation: '주변 지층과 색과 반사율이 다른 암석을 찾았다.', impact: {},
    responses: [option('시료 질량과 부피를 측정한다', { science: 8, power: -5 }), option('사진과 주변 지형을 기록한다', { science: 4 }), option('휴대 분석기로 조성을 측정한다', { science: 12, power: -8 }, 18)],
    science: '암석의 색 외에도 밀도와 조성 같은 여러 증거를 함께 비교해야 한다.', advanced: '유사한 밀도나 표면색을 가진 물질이 있을 수 있어 단일 측정으로 기원을 확정하기 어렵다.' },
  { id: 'communication', type: 'survey', title: '통신 중계 창 단축', observation: '지형이 중계 신호를 가려 오늘 전송할 수 있는 시간이 짧아졌다.', impact: { science: -4 },
    responses: [option('핵심 관측부터 압축 전송한다', { science: 8, power: -3 }), option('안테나를 높은 곳으로 옮긴다', { science: 12, power: -7, oxygen: -4 }), option('관측 자료를 저장하고 다음 통신 창을 기다린다', { science: 4 })],
    science: '중계기와 안테나 사이에 지형이 있으면 신호가 약해질 수 있다.', advanced: '전송 가능 시간이 짧을수록 데이터 압축과 전송 순서의 영향이 커진다.' },
  { id: 'led', type: 'food', title: '재배 시험대 조명 저하', observation: '빛 센서 값이 떨어졌고 새 잎이 가늘게 자란다.', impact: { food: -5 }, wear: { gear: 'greenhouse', loss: 18 },
    responses: [option('효율이 높은 예비 조명을 설치한다', { food: 5, science: 4 }, 34), option('재배 조명을 끄고 수확을 미룬다', { science: -3, power: 5 }), option('빛을 많이 받는 칸으로 모종을 옮긴다', { food: 4, power: -3 }, 0, 'greenhouse')],
    science: '식물은 광합성에 빛을 필요로 하고 먹을 수 있는 부분이 자라는 데 시간이 걸린다.', advanced: '광량이 낮으면 생장이 제한된다. 30일 임무에서는 작물이 비축 식량을 일부 보충한다.' },
  { id: 'nutrient', type: 'food', title: '양액 농도 변화', observation: '재배 시험대에서 말린 잎이 늘고 양액 전도도가 올랐다.', impact: { food: -4 },
    responses: [option('물로 농도를 조절한다', { water: -7, food: 4, science: 3 }), option('손상 구획을 분리한다', { food: 2, health: 1 })],
    science: '농도가 지나치게 높으면 뿌리가 물을 흡수하기 어려울 수 있다.', advanced: '이 현상은 뿌리와 양액 사이의 물이 이동하려는 정도가 달라지는 것과 관련된다.' },
  { id: 'stowage', type: 'food', title: '식량 포장 밀봉 손상', observation: '보관함 점검 중 밀봉이 풀린 식량 포장이 발견됐다.', impact: { food: -12 },
    responses: [option('손상 포장을 격리하고 예비식을 꺼낸다', { food: 9 }, 36), option('온전한 재고로 식단을 다시 짠다', { food: 5, health: -2 })],
    science: '포장 밀봉은 수분이 드나들거나 미생물이 들어가는 것을 줄인다.', advanced: '저장 안정성은 포장뿐 아니라 온도와 식품이 머금은 물의 상태에도 좌우된다.' },
  { id: 'menu', type: 'food', title: '작업량과 식단 불균형', observation: '외부 작업 후 피로를 호소하는 대원이 늘었다.', impact: { health: -7 },
    responses: [option('고강도 작업 구간의 배식을 늘린다', { food: -7, health: 7 }), option('작업 순서를 바꾸고 휴식 시간을 늘린다', { health: 5, science: -3 })],
    science: '활동량이 늘면 에너지를 더 많이 쓰므로 배식과 휴식 계획을 함께 조정해야 한다.', advanced: '건강은 식량 총량 외에도 노동 강도와 회복 시간의 영향을 받는다.' },
]

export function eventSchedule(seed: string): Incident[] {
  // FNV-1a hashes the visible seed, then a seeded shuffle draws without replacement.
  let state = 2166136261
  for (const character of seed) state = Math.imul(state ^ character.codePointAt(0)!, 16777619)
  const deck = [...incidents]
  for (let index = deck.length - 1; index > 0; index--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    const other = Math.floor(state / 4294967296 * (index + 1))
    ;[deck[index], deck[other]] = [deck[other], deck[index]]
  }
  return deck.slice(0, 6)
}

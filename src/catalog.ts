export const supplies = ['oxygen', 'water', 'food', 'power'] as const
export type Supply = typeof supplies[number]
export type Metric = Supply | 'health' | 'science'
export type Effects = Partial<Record<Metric, number>>

export const metrics = {
  oxygen: { name: '산소', unit: 'kg', icon: '◌', color: '#7bd8fa' },
  water: { name: '물', unit: 'L', icon: '◈', color: '#9b9efa' },
  food: { name: '식량', unit: '인분', icon: '✦', color: '#a9d387' },
  power: { name: '전력', unit: 'kWh', icon: 'ϟ', color: '#ffc36f' },
  health: { name: '건강', unit: '점', icon: '✚', color: '#fc998c' },
  science: { name: '탐사 성과', unit: '점', icon: '◎', color: '#e0a7f2' },
} satisfies Record<Metric, { name: string; unit: string; icon: string; color: string }>

export const equipment = {
  electrolyzer: { name: '산소발생기', icon: '◌', price: 240, effect: '5일에 산소 최대 9 kg 생산', limit: '전력 12 kWh와 물 10 L 사용. 전력이 부족하면 생산량도 감소.' },
  solar: { name: '태양광 패널', icon: '▦', price: 200, effect: '맑을 때 5일에 전력 최대 25 kWh 추가', limit: '먼지로 일사량이 줄면 발전량 감소.' },
  recycler: { name: '물 재활용 장치', icon: '◈', price: 220, effect: '5일에 물 최대 24 L 회수', limit: '전력 8 kWh 사용. 회수 과정에서 물 일부 손실.' },
  greenhouse: { name: '식물 재배실', icon: '✦', price: 160, effect: '15일째부터 5일에 식량 최대 6인분 수확', limit: '전력 6 kWh와 물 3 L 사용. 주 산소 공급원은 기지 설비.' },
  reactor: { name: '소형 원자력 전력원', icon: '☢', price: 360, effect: '5일에 전력 최대 33 kWh 추가', limit: '일사량과 무관. 높은 가격과 내구도 관리 부담.' },
  battery: { name: '배터리', icon: '▰', price: 110, effect: '전력 저장 한도 최대 55 kWh 증가', limit: '전력을 생산하지 않으며 내구도가 떨어지면 저장 한도 감소.' },
  rover: { name: '탐사 로봇', icon: '▣', price: 190, effect: '원격 탐사로 최대 8점 획득', limit: '전력 7 kWh 사용. 내구도가 낮으면 탐사 성과 감소.' },
  shield: { name: '방사선 차폐', icon: '⬡', price: 170, effect: '방사선 사건의 건강 손실 최대 약 50% 감소', limit: '완전한 차폐는 불가능. 내구도에 따라 효과 감소.' },
} as const
export type Gear = keyof typeof equipment
export const gearIds = Object.keys(equipment) as Gear[]
export const difficulties = {
  training: { name: '입문', stock: 1.18, demand: 0.93, hazard: 0.82, reward: 1 },
  standard: { name: '표준', stock: 1, demand: 1, hazard: 1, reward: 1.1 },
  advanced: { name: '도전', stock: 0.84, demand: 1.1, hazard: 1.23, reward: 1.2 },
} as const
export type Difficulty = keyof typeof difficulties
export const grades = [1, 2, 3] as const
export type Grade = typeof grades[number]

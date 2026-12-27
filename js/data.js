// ───────── 게임 데이터: 밸런스와 콘텐츠는 여기만 고치면 된다 ─────────
const FLOORS = 20, RAMP = 15; // RAMP: 층에 따라 변하는 지도 수치(뼈 화살표, 막다른 길)가 끝값에 닿는 층
const CS = 5, WALLH = 3.6;               // 한 칸 크기, 천장 높이(m)
const BAGW = 6, BAGH = 5;
const COLORS = ['#ff7a59', '#4fc3f7', '#ffd24a', '#b98cff'];
const CNAMES = ['당근', '하늘', '병아리', '포도'];

// 5층 단위 구간: size 한 변의 칸 수(구간 4번째 층부터 +1), mobs 추가 마릿수, say 구간 첫 층 안내. 몬스터 수치는 배율 없이 MOBS에 적힌 그대로다
const TIERS = [
  { size: 11, mobs: 1 },
  { size: 13, mobs: 3, say: '6층부터는 새로운 구역이다. 엘리트 몬스터가 돌아다닌다!' },
  { size: 15, mobs: 5, say: '11층부터는 더 넓고 더 험하다!' },
  { size: 16, mobs: 7, say: '여기부터 공허층이다. 온갖 몬스터가 뒤섞여 있다!' },
];
const NP_SIZE = [0, 0, 1, 1, 2];         // 인원수(0~4명)마다 한 변에 더하는 칸
const BOSS_EVERY = 5, isBoss = (floor) => floor % BOSS_EVERY === 0; // 5의 배수 층은 보스 층: 늘 같은 지도, 종 세 개
const BOSS_SIZE = { 5: 14, 10: 16, 15: 18, 20: 18 }; // 보스 층은 인원과 상관없이 고정된 넓이
// 공허층의 한 줄, 한 열 길: len 칸 수(혼자일 때), np 한 명 늘 때마다 더하는 칸, mobs 칸마다 몬스터 수, max 상한, gang 한 사람에게 한꺼번에 덤비는 수(나머지는 어슬렁거린다. 때리면 덤빈다), chests 상자 수, gift 문에서 가까운 상자부터 꼭 들어 있는 돌파 도구, pace 20층이 이 길일 때 용암 빠르기, v 이 빠르기(m/s)로만 나아가도 용암보다 먼저 나갈 수 있게 맞춘다
const LINE = { len: 24, np: 2, mobs: 2.2, max: 60, gang: 3, chests: 7, gift: ['cloak', 'bomb', 'bolt'], pace: 0.42, v: 1.5 }, BLAST = { v: 1.5, mobs: 0.7 }; // BLAST(20층): v 종 셋을 울리고 나가는 빠르기의 기준, mobs 미로일 때 마릿수에 곱하는 배율(보스가 둘이라서). 한 줄 길은 줄이지 않는다
// 용암이 퍼지는 빠르기: pace는 층마다의 기준(버전 1에서 잰 값. 5층과 10층은 종을 치러 돌아다닐 몫만큼 늦췄다), mul은 거기에 곱하는 배율, boss는 보스 층 배율
const BELL = { at: [0.3, 0.58, 0.85], side: 6, sign: 5 }; // 보스 층의 종 세 개: 출구까지 가는 길의 어디쯤에, 길에서 몇 칸 벗어나 둘지. 다 울리고도 용암보다 먼저 나갈 수 있어야 한다. sign: 화살표 사이의 최소 칸
const LAVA = { pace: [0.216, 0.28, 0.29, 0.3, 0.231, 0.35, 0.36, 0.37, 0.38, 0.231, 0.48, 0.5, 0.53, 0.57, 0.231, 0.58, 0.59, 0.6, 0.62, 0.231], mul: 2, boss: 1.6 };
const DOOR_SLACK = 18; // 휴식터 문을 나선 뒤 출구까지 달아날 여유가 적어도 이만큼(초)은 되게 용암을 맞춘다
const SIGNS = [0.21, 0.1];              // 갈림길에 뼈 화살표가 있을 확률: 첫 층, 마지막 층
const CHEST = { more: 0.45 }; // 상자에 물건이 하나 더 들어 있을 확률
const DROP = { mob: 0.06, tear: 0.12 }; // 상자 밖에서 물건이 나올 확률: 몬스터 처치, 덩굴과 거미줄 뜯기
const tierOf = (floor) => Math.min(TIERS.length - 1, Math.floor((floor - 1) / 5));
const sizeOf = (floor, np) => BOSS_SIZE[floor] || TIERS[tierOf(floor)].size + ((floor - 1) % 5 >= 3 ? 1 : 0) + (NP_SIZE[np] || 0);
// 함정: 가시는 한 칸(5m)을 통째로 차지한다. 균열은 달아올랐다 식기를 되풀이한다. mob은 함정에 걸린 몬스터가 받는 피해
const RIP = { dmg: 12, max: 24, gap: 0.9, step: 4, low: 0.45, cut: 40 }; // 뜯기: 첫 힘, 최대, 이 시간 안에 또 뜯으면 step씩 세진다. low 이하로 남으면 밑동, cut 이상으로 자르면 싹둑
const NICE = { gap: 6, zip: 1.18, last: 0.9, stam: 10, say: { hop: ['사뿐!', '폴짝!', '넘었다!'], dodge: ['아슬아슬!', '휴, 살았다!'], rip: ['북북!', '시원하다!', '쫘아악!'], cut: ['싹둑!', '뎅강!'] } };
const GRAB = { size: 100, hp: 50 }; // 이 크기 이하는 한 손으로 바로, 더 크면 체력이 절반 아래이면서 hp 이하일 때 두 손으로
const SPIKE = { dmg: 26, half: 2.3, mob: 12 }, CRACK = { dmg: 7, every: 0.45, share: 0.5, cold: 2.2, warm: 0.9, hot: 2.4, mob: 6, half: 0.7, len: 4.7 };
// 강화: 재료 하나가 올려 주는 단계는 ITEMS의 up. max 최고 단계, dmg 단계마다 오르는 공격력
const UP = { max: 10, dmg: 0.12 };

// 테마를 추가하려면 이 배열에 한 줄 더 넣으면 된다. tier 구간(0: 1~5층, 1: 6~10층, 2: 11~14층) 안에서 순서가 판마다 섞인다.
// block: 길을 막는 구조물(칼을 인원수-1개 지급), slip: 미끄러움, spikes: 가시 칸 비율, cracks: 달아오르는 균열, hurdle: 길목에 놓인 문턱 비율, spring: 점프 버섯, props: [부술 수 있는 소품(PROP), 놓일 칸의 비율]
const THEMES = [
  { id: 'jail', tier: 0, n: '뼈무덤 감옥', wall: ['#8d7fae', '#7b6c9c', '#9c90bb'], floor: ['#6a5c86', '#5f5179'], trim: '#5a4b78', ceil: '#3e3258', fog: '#2c2142', torch: '#ffab4a', sky: '#b9a4e8', mobs: ['bat', 'bat', 'zombie', 'spider'], hurdle: 0.1, tip: '박쥐는 물기 전에 뒤로 젖힌다. 천장도 가끔 올려다보자.' },
  { id: 'vine', tier: 0, n: '덩굴 온실', wall: ['#86a873', '#769a68', '#98b783'], floor: ['#6f8a4e', '#7b9657'], trim: '#5b4a35', ceil: '#2f4d38', fog: '#1f4031', torch: '#fff3c4', sky: '#c9f0b0', mobs: ['shroom', 'bat', 'scarab', 'spider'], block: 'vine', tip: '덩굴이 길을 막는다. 칼로 베거나 손으로 뜯자. 가끔 쓸 만한 줄기가 나온다.' },
  { id: 'web', tier: 1, n: '거미줄 창고', wall: ['#b98a5e', '#a67a50', '#c79a6e'], floor: ['#8a6546', '#7d5a3d'], trim: '#5e3f2a', ceil: '#41291f', fog: '#38231c', torch: '#ffb75a', sky: '#ffd9a8', mobs: ['spider', 'spider', 'bat', 'zombie'], block: 'web', tip: '거미줄을 손으로 뜯다 보면 가끔 뭉치가 남는다. 던져서 거미를 묶자.' },
  { id: 'ice', tier: 1, n: '얼음 저장고', wall: ['#a9d8ee', '#93c8e4', '#c2e6f5'], floor: ['#c9e9f4', '#b6deee'], trim: '#6ea3c4', ceil: '#4f7f9f', fog: '#4b7c9e', torch: '#8fe9ff', sky: '#eafaff', mobs: ['imp', 'imp', 'bat', 'ram', 'rocker'], slip: true, hurdle: 0.05, tip: '바닥이 미끄럽다. 뼈는 원래 미끄럽다.' },
  { id: 'mush', tier: 0, n: '버섯 동굴', wall: ['#a9628e', '#97557f', '#bb749e'], floor: ['#6b4470', '#774c7a'], trim: '#4d2f56', ceil: '#3c2146', fog: '#3a1d47', torch: '#7dffd0', sky: '#ffb8e6', mobs: ['shroom', 'shroom', 'bat', 'zombie', 'ram'], spring: true, hurdle: 0.08, tip: '빨간 버섯을 밟으면 천장까지 튄다.' },
  { id: 'sand', tier: 1, n: '모래 유적', wall: ['#dfb26b', '#d0a15b', '#eac282'], floor: ['#e8c98d', '#dfbd7c'], trim: '#a5713a', ceil: '#8a5c33', fog: '#7c4f2e', torch: '#ffc15a', sky: '#fff0c4', mobs: ['mummy', 'mummy', 'scarab', 'bat', 'rocker'], spikes: 0.1, hurdle: 0.06, tip: '구멍 난 칸은 통째로 가시가 솟는다. 들어간 틈에 지나가자.' },
  { id: 'glow', tier: 1, n: '발광 버섯지대', wall: ['#3f5f86', '#365377', '#4a6d95'], floor: ['#2f4660', '#294057'], trim: '#22344f', ceil: '#17233a', fog: '#10203a', torch: '#5ff0e0', sky: '#7fb8e8', mobs: ['flash', 'flash', 'toad', 'toad', 'shroom', 'bat', 'spider'], spring: true, hurdle: 0.05, props: ['cap', 0.32], tip: '큰 빛버섯을 때리면 터지면서 곁의 몬스터가 비틀거린다. 번쩍버섯이 빛나면 고개를 돌리자.' },
  { id: 'church', tier: 2, n: '무너진 성당', wall: ['#8a8496', '#7a7488', '#9a94a6'], floor: ['#6b6478', '#5f596c'], trim: '#453f55', ceil: '#2c2838', fog: '#231f30', torch: '#ffcf7a', sky: '#d8cfe8', mobs: ['gargoyle', 'gargoyle', 'monk', 'monk', 'knight', 'bat', 'zombie'], hurdle: 0.05, props: ['pew', 0.24], tip: '가고일은 쳐다보면 돌이 되고 등을 보이면 달려온다. 돌은 망치나 폭탄으로 깨자.' },
  { id: 'forge', tier: 2, n: '꺼진 대장간', wall: ['#7d6663', '#6d5856', '#8c7470'], floor: ['#574a4e', '#4c4045'], trim: '#3a2c30', ceil: '#2f2428', fog: '#2f1d1e', torch: '#ff7a3a', sky: '#ffcdb0', mobs: ['knight', 'knight', 'bomber', 'rocker', 'bat'], spikes: 0.08, hurdle: 0.09, tip: '속 빈 갑옷들이 여기서 태어난다. 바닥 가시도 여기서 만든다.' },
  { id: 'ember', tier: 2, n: '들끓는 화로', wall: ['#8a4438', '#77382f', '#9d5243'], floor: ['#4a3036', '#40292f'], trim: '#2f1c22', ceil: '#2a161a', fog: '#3a1512', torch: '#ff6a2a', sky: '#ffb08a', mobs: ['bomber', 'bomber', 'ram', 'rocker', 'bat', 'knight'], cracks: true, tip: '바닥의 균열이 달아올랐다 식는다. 붉게 빛나면 밟지 말자.' },
  { id: 'crystal', tier: 2, n: '수정 광맥', wall: ['#7f8ad8', '#6d78c8', '#949ee6'], floor: ['#8790cf', '#7a83c2'], trim: '#4a4f8c', ceil: '#33376b', fog: '#2b2f61', torch: '#a8f0ff', sky: '#e2e4ff', mobs: ['imp', 'rocker', 'knight', 'bat', 'scarab'], slip: true, spring: true, hurdle: 0.06, tip: '매끈한 수정 바닥은 미끄럽다. 버섯을 밟아 튀어 오르자.' },
  { id: 'thorn', tier: 2, n: '가시덤불 정원', wall: ['#8b8198', '#7a7088', '#9a90a8'], floor: ['#5f6d56', '#54614c'], trim: '#3f3a4a', ceil: '#2b3036', fog: '#232a2c', torch: '#d7ff9a', sky: '#d9e8cf', mobs: ['shroom', 'zombie', 'mummy', 'spider', 'ram'], block: 'vine', spikes: 0.05, tip: '덤불을 뜯다 보면 가끔 채찍이 된다. 멀리서 당겨 올 수 있다.' },
];
// 보스 층: 5의 배수 층마다 정해진 무대. boss는 MOBS의 이름, water는 바닥에 물이 깔리고 휴식터가 그만큼 떠 있는 높이(m)
const STAGES = {
  5: { id: 'hall', n: '어둠의 전당', wall: ['#6a6390', '#5c557e', '#7a72a2'], floor: ['#565078', '#4b4568'], trim: '#342c50', ceil: '#2a2342', fog: '#1d1732', torch: '#a78bff', sky: '#8f86c8', mobs: ['bat', 'zombie'], boss: 'dread', hurdle: 0.05, tip: '종 세 개를 울려야 사다리가 열린다. 어둠의 공포는 싸울 상대가 아니다.' },
  10: { id: 'sewer', n: '낡은 하수도', wall: ['#6f7f6a', '#61705d', '#7e8e78'], floor: ['#4c5a48', '#43503f'], trim: '#37432f', ceil: '#2a3328', fog: '#1f2c22', torch: '#c9e86a', sky: '#c4dcb0', mobs: ['bat', 'zombie', 'shroom'], boss: 'lurker', water: 0.3, hurdle: 0.05, tip: '종 세 개를 울려야 사다리가 열린다. 물이 일렁이면 비켜서자.' },
};
STAGES[15] = { id: 'gate', boss: 'rider', n: '왕의 성', wall: ['#a7adc9', '#959cbb', '#b8bdd6'], floor: ['#8a90ae', '#b5525a'], trim: '#5c6284', ceil: '#444a6a', fog: '#3d4266', torch: '#ffd67a', sky: '#fff3d0', mobs: ['bat', 'bomber', 'knight'], tip: '종 세 개를 울려야 사다리가 열린다. 유령기수가 돌아다닌다.' };
// 공허층(16~20층): 앞 구역의 몬스터가 구분 없이 섞여 나온다. shape: row 가로로 한 줄, col 세로로 한 열, 없으면 보통 미로. 20층은 셋 중 하나에 보스 셋 가운데 둘이 함께 나온다
const VOID = { tier: 3, void: 1, ceil: '#0d0a1c', mobs: [...new Set(THEMES.flatMap((q) => q.mobs))] };
const VOIDS = [
  { ...VOID, id: 'voidrow', shape: 'row', n: '공허층: 한 줄 길', wall: ['#7a63b8', '#6b55a6', '#8b74c8'], floor: ['#54458a', '#4a3c7c'], trim: '#352860', fog: '#20163e', torch: '#c08bff', sky: '#c8b8ff', spring: true, props: ['cap', 0.4], tip: '맵이 옆으로 딱 한 줄이다. 몬스터가 우글거린다. 빛버섯을 터뜨리고, 던지고, 뛰어넘자.' },
  { ...VOID, id: 'voidcol', shape: 'col', n: '공허층: 한 열 길', wall: ['#4c86a3', '#417893', '#5b97b3'], floor: ['#35607a', '#2e556d'], trim: '#1f4054', fog: '#12303f', torch: '#5ff0e0', sky: '#b0e4f4', hurdle: 0.12, spikes: 0.08, tip: '맵이 앞으로 딱 한 열이다. 몬스터가 우글거린다. 가시 칸으로 꾀어내자.' },
  { ...VOID, id: 'voidmaze', n: '공허층: 뒤엉킨 미로', wall: ['#a85a9b', '#974e8b', '#b96aab'], floor: ['#6b3f76', '#5f376a'], trim: '#472553', fog: '#32173e', torch: '#ff8fe0', sky: '#f0c4f6', spring: true, spikes: 0.04, hurdle: 0.05, tip: '길은 평범한데 사는 녀석들이 뒤죽박죽이다.' },
];
const BOSSES = ['dread', 'lurker', 'rider'];

const PARTS = ['skull', 'ribs', 'armL', 'armR', 'legL', 'legR'];
const PNAME = { skull: '두개골', ribs: '갈비뼈', armL: '왼팔', armR: '오른팔', legL: '왼다리', legR: '오른다리' };
const PMAX = { skull: 40, ribs: 80, armL: 30, armR: 30, legL: 35, legR: 35 }; // 뼈마다 최대 체력. 머리와 갈비뼈가 튼튼하다
const SLIMEHP = 0.8, HEAL = { milk: 25, glue: 30 }; // 슬라임 뼈의 체력 배율, 회복량
// 부적의 효과: [강화하지 않았을 때, 강화 한 단계마다 더해지는 몫, pct면 백분율로 보여 준다]. 설명의 {v}에 지금 값이 들어간다
const CHARM = { neck: [0.12, 0.03, 1], boots: [0.08, 0.015, 1], lid: [0.15, 0.03, 1], thorn: [4, 1], greave: [0.45, 0.035, 1], candle: [0.45, 0, 1] }; // 양초는 강화할 수 없다(isGear)
const FINE = { color: '#b46bff', spark: '#ffd9ff', trade: 0.5 }; // 고급 장비(ITEMS의 fine)의 빛깔, trade 두더지와 바꿀 때 나올 확률의 배율
const FIST = { dmg: 5, cd: 0.5, cut: 9 }, HEADBUTT = { dmg: 4, cd: 0.8, cut: 6 }; // 맨주먹, 팔이 없을 때의 박치기
const BROKEN = 0.65; // 부러져 떨어진 뼈를 다시 끼웠을 때 체력. 휴식터에서 저절로 낫지는 않는다
const PKIND = { skull: 'b_skull', ribs: 'b_ribs', armL: 'b_arm', armR: 'b_arm', legL: 'b_leg', legR: 'b_leg' };
const KSLOTS = { b_skull: ['skull'], b_ribs: ['ribs'], b_arm: ['armR', 'armL'], b_leg: ['legR', 'legL'] };

// use: 마시거나 바르는 데 걸리는 초(그동안 느려진다), rare: 아주 드물게 나오는 센 물건
const ITEMS = {
  knife: { n: '녹슨 칼', w: 1, h: 3, t: 'w', dmg: 24, cd: 0.56, cut: 60, d: '덩굴과 거미줄을 단숨에 자른다.' },
  pan: { n: '프라이팬', w: 2, h: 3, t: 'w', dmg: 20, cd: 0.82, cut: 14, kb: 3, d: '맞으면 멀리 날아간다. 요리는 못 한다.' },
  torch: { n: '횃불', w: 1, h: 3, t: 'w', dmg: 15, cd: 0.66, cut: 40, light: true, d: '들고 있으면 주변이 환하다. 거미줄도 잘 탄다.' },
  sword: { n: '굶주린 검', w: 1, h: 4, t: 'w', dmg: 20, cd: 0.58, cut: 40, grow: 'kill', max: 20, fine: 1, d: '몬스터를 잡을 때마다 공격력 +2. 죽으면 처음으로 돌아간다.' },
  spear: { n: '기사의 창', w: 1, h: 4, t: 'w', dmg: 19, cd: 0.74, cut: 16, len: 1.6, d: '길다. 다가오기 전에 찌른다.' },
  hammer: { n: '대왕 망치', w: 2, h: 4, t: 'w', dmg: 40, cd: 1.65, cut: 34, kb: 3.4, stun: 1.1, rare: 1, fine: 1, d: '느리지만 한 방이다. 맞은 녀석은 별을 본다.' },
  brand: { n: '용암검', w: 1, h: 4, t: 'w', dmg: 34, cd: 0.56, cut: 120, light: true, rare: 1, fine: 1, d: '용암을 굳혀 만든 검. 환하게 타오르고 덩굴도 한 번에 벤다.' },
  thorn: { n: '가시 조끼', w: 2, h: 2, t: 'c', d: '가방에 두면 나를 때린 몬스터가 {v} 피해를 입는다.' },
  greave: { n: '무쇠 장화', w: 2, h: 2, t: 'c', d: '가방에 두면 얕은 용암의 피해가 {v} 줄어든다. 깊은 용암은 못 막는다.' },
  cloak: { n: '유령 보자기', w: 1, h: 2, t: 'u', use: 0.4, d: '12초 동안 몬스터가 나를 못 본다.' },
  giant: { n: '거인 우유', w: 2, h: 2, t: 'u', use: 0.7, rare: 1, d: '15초 동안 두 배로 세게 때리고 절반만 다친다.' },
  bolt: { n: '번개 병', w: 1, h: 2, t: 'u', use: 0.4, rare: 1, d: '둘레 10m의 모든 몬스터에게 번개를 떨어뜨린다.' },
  clock: { n: '시간 태엽', w: 1, h: 1, t: 'u', use: 0.5, rare: 1, d: '용암을 20초 전으로 되감는다.' },
  neck: { n: '생존자의 목걸이', w: 1, h: 2, t: 'c', d: '가방에 두면 뼈 체력이 {v} 늘어난다.' },
  boots: { n: '뚜벅이 부적', w: 1, h: 1, t: 'c', d: '가방에 두면 이동 속도가 {v} 빨라진다.' },
  lid: { n: '냄비 뚜껑', w: 2, h: 2, t: 'c', d: '가방에 두면 받는 피해가 {v} 줄어든다.' },
  milk: { n: '뼈튼튼 우유', w: 1, h: 2, t: 'u', use: 0.8, d: '붙어 있는 뼈를 모두 25 회복한다.' },
  glue: { n: '아교 붕대', w: 1, h: 1, t: 'u', use: 0.6, d: '가장 많이 다친 뼈를 30 회복한다.' },
  wing: { n: '박쥐 날개 주스', w: 1, h: 2, t: 'u', use: 0.5, d: '15초 동안 40% 빨라지고 지치지 않는다.' },
  fly: { n: '반딧불 병', w: 1, h: 2, t: 'u', use: 0.4, d: '25초 동안 사다리까지 길을 밝혀 준다.' },
  ice: { n: '얼음 항아리', w: 2, h: 2, t: 'u', use: 0.4, d: '용암을 15초 동안 굳힌다.' },
  bomb: { n: '해골 폭탄', w: 2, h: 2, t: 'u', d: '2초 뒤 폭발해 옆 벽을 부순다. 용암도 그 길로 온다.' },
  whip: { n: '덩굴 채찍', w: 1, h: 3, t: 'w', dmg: 12, cd: 0.8, cut: 12, len: 2.1, lash: true, pull: 1.6, d: '덩굴을 뜯어 만든다. 멀리서 때리고 몬스터를 끌어온다. 끌려온 녀석은 잡기 쉽다.' },
  cob: { n: '거미줄 뭉치', w: 1, h: 1, t: 'u', d: '거미줄을 뜯어 만든다. 던지면 몬스터가 묶이고 바닥이 끈적해진다.' },
  candle: { n: '영혼 양초', w: 1, h: 2, t: 'c', d: '가방에 두면 쓰러질 때 한 번 그 자리에서 체력 {v}로 되살아난다.' },
  ore1: { n: '숫돌', w: 1, h: 1, t: 'm', up: 1, d: '가방에서 무기나 부적 위에 끌어다 놓으면 강화 +1.' },
  ore2: { n: '강철 조각', w: 1, h: 1, t: 'm', up: 2, d: '가방에서 무기나 부적 위에 끌어다 놓으면 강화 +2.' },
  ore3: { n: '별똥별 조각', w: 1, h: 1, t: 'm', up: 3, d: '가방에서 무기나 부적 위에 끌어다 놓으면 강화 +3. 높은 층에서만 나온다.' },
  tooth: { n: '금니', w: 1, h: 1, t: 't', gold: 1, d: '보물상 두더지가 좋아한다.' },
  cup: { n: '은잔', w: 1, h: 2, t: 't', gold: 2, d: '보물상에게 아이템과 바꿀 수 있다.' },
  crown: { n: '낡은 왕관', w: 2, h: 2, t: 't', gold: 4, d: '무겁지만 값지다. 보물상이 눈을 빛낸다.' },
  b_skull: { n: '두개골', w: 2, h: 2, t: 'b', dmg: 11, cd: 0.82, cut: 12, d: '푸른 불에서 다시 끼울 수 있다.' },
  b_ribs: { n: '갈비뼈', w: 2, h: 3, t: 'b', dmg: 10, cd: 0.95, cut: 10, d: '푸른 불에서 다시 끼울 수 있다.' },
  b_arm: { n: '팔뼈', w: 1, h: 3, t: 'b', dmg: 12, cd: 0.7, cut: 14, d: '손에 들면 몽둥이가 된다.' },
  b_leg: { n: '다리뼈', w: 1, h: 4, t: 'b', dmg: 14, cd: 0.8, cut: 16, d: '손에 들면 꽤 좋은 몽둥이가 된다.' },
};
// [아이템, 가중치(숫자나 층에 따른 식), 나오기 시작하는 층]. 귀한 것은 층마다 LUCK.rare만큼 더 잘 나오고, 장비는 층마다 LUCK.up 확률로 강화된 채 나온다
const LUCK = { rare: 0.1, up: 0.04 };
const LOOT = [['glue', 12, 1], ['milk', 10, 1], ['fly', 9, 1], ['wing', 10, 1], ['ice', 10, 1], ['bomb', 22, 1], ['torch', 6, 1], ['pan', 6, 1], ['knife', 5, 1], ['sword', 1.2, 1], ['neck', 5, 1], ['boots', 5, 1], ['lid', 5, 2], ['candle', 3, 4], ['tooth', 8, 1], ['cup', 5, 2], ['crown', 3, 5], ['spear', 5, 1], ['thorn', 4, 2], ['greave', 4, 3], ['cloak', 5, 3], ['hammer', 1.2, 3], ['giant', 1.6, 4], ['clock', 1.4, 4], ['bolt', 1.6, 5], ['brand', 1.2, 6], ['ore1', 10, 1], ['ore2', (f) => 1 + f * 0.7, 3], ['ore3', (f) => (f - 5) * 0.6, 6]];
const TRADE = ['sword', 'neck', 'boots', 'lid', 'candle', 'ice', 'bomb', 'milk', 'knife', 'spear', 'thorn', 'greave', 'cloak'], RARES = Object.keys(ITEMS).filter((k) => ITEMS[k].rare);

// 몬스터의 수치는 사용자가 정한 값이다. 행동은 mobs.js의 Brain, 모양은 beasts.js의 BEASTS에 있다
// 크기 단위: 플레이어가 150이고 1.62m다. 거리도 같은 단위로 정했다(200 = 2.16m)
const SZ = 0.0108, SPD = { low: 2.6, midlow: 3.3, mid: 4, midhigh: 4.8, high: 5.6 }; // 이동속도 하, 중하, 중, 중상, 상 (m/s). 플레이어는 걷기 4.3, 달리기 6.3
// size 크기, r 몸 둘레 반지름, lo~h 몸이 차지하는 높이, mid 몸통 가운데 높이, see 알아채는 거리(칸), grip 잡혔을 때 빠져나오는 초
// near 이만큼 다가오면 공격을 시작, wind 벼르는 초, reach 맞는 거리, arc 맞는 각도(코사인), cd 다음 공격까지, hit 맞은 결과, rush 돌진(v 빠르기, t 초)
// flinch 맞으면 움찔한다(공격은 끊기지 않는다), tough 기절이 듣는 정도, elite 엘리트, boss 보스
const MOBS = {
  bat: { n: '박쥐', hp: 30, dmg: 15, sp: 4.5, size: 90, r: 0.36, lo: 0.95, h: 1.75, mid: 1.35, fly: 1.35, see: 5, near: 1.9, wind: 0.65, reach: 1.25, cd: [0.8, 1.3], grip: 6, flinch: 1 },
  spider: { n: '벙커거미', hp: 80, dmg: 12, sp: SPD.mid, size: 205, r: 0.8, h: 1.19, mid: 0.6, see: 5, near: 1.65, reach: 1.45, cd: [0.9, 1.1], trap: 200 * SZ, land: 0.4, grip: 3.5 },
  ram: { n: '지옥염소', hp: 70, dmg: 3, sp: SPD.low, size: 140, r: 0.5, h: 1.45, mid: 0.8, see: 5, near: 5.5, wind: 0.8, cool: 3, rush: { v: 10.5, t: 0.8, fl: 12, up: 6.5, stun: 1.2, wall: 25 }, grip: 4 },
  shroom: { n: '깜짝버섯', hp: 105, dmg: 0, sp: SPD.midhigh, size: 120, r: 0.5, h: 1.3, mid: 0.65, see: 3, scare: 300 * SZ, cool: 7, grip: 4 },
  imp: { n: '꽁꽁드름', hp: 45, dmg: 10, sp: SPD.high, size: 75, r: 0.32, h: 0.85, mid: 0.42, see: 4, near: 2.8, wind: 0.42, cd: [1.1, 1.8], pack: [3, 6], alert: 8.5, rage: 5, rush: { v: 7.5, t: 0.42, kb: 4 }, grip: 5, flinch: 1 },
  mummy: { n: '분노미라', hp: 70, dmg: 20, sp: SPD.midlow, fast: SPD.midhigh, size: 160, r: 0.4, h: 1.73, mid: 0.9, see: 5, near: 1.5, wind: 0.5, reach: 1.45, cd: [0.7, 1.1], grip: 4 },
  knight: { n: '속 빈 갑옷', hp: 120, dmg: 45, sp: SPD.low, size: 175, r: 0.5, h: 1.89, mid: 0.95, see: 5, near: 2.4, wind: 1.5, reach: 2.8, arc: -0.1, cd: [1, 1.4], hit: { kb: 8 }, heavy: 1, grip: 3 },
  mimic: { n: '미믹', hp: 100, dmg: 22, sp: 4.4, size: 110, r: 0.5, h: 0.95, mid: 0.45, see: 6, near: 1.6, wind: 0.48, reach: 1.5, cd: [0.7, 1.2], grip: 3 },
  zombie: { n: '좀비', hp: 70, dmg: 14, sp: SPD.mid, size: 150, r: 0.38, h: 1.62, mid: 0.9, see: 5, near: 1.5, wind: 0.45, reach: 1.4, cd: [0.7, 1.1], grip: 4, flinch: 1 },
  scarab: { n: '집게 풍뎅이', hp: 65, dmg: 10, sp: SPD.mid, size: 110, r: 0.48, h: 0.75, mid: 0.4, see: 3, near: 1.5, nab: 10, stun: 0.6, grip: 4 },
  bomber: { n: '파이어봄', hp: 30, dmg: 60, sp: SPD.mid, size: 80, r: 0.4, h: 0.86, mid: 0.43, see: 4, near: 4.2, fuse: 1, blast: 3.2, stun: 1.5, grip: 6, flinch: 1 },
  rocker: { n: '락커', hp: 45, dmg: 12, sp: SPD.mid, size: 100, r: 0.42, h: 1.08, mid: 0.55, see: 5, near: 10, wind: 0.6, cd: [1.6, 2.4], grip: 5, flinch: 1 },

  // near 번쩍이기 시작하는 거리, reach 눈부신 거리, blind 앞이 안 보이는 초, pop 던져서 떨어졌을 때 둘레 몬스터가 기절하는 거리
  flash: { n: '번쩍버섯', hp: 40, dmg: 0, sp: SPD.midlow, size: 85, r: 0.36, h: 0.95, mid: 0.48, see: 5, near: 4.5, wind: 0.9, reach: 7, blind: 2.2, pop: 3, cd: [3.5, 5], grip: 5, flinch: 1 },
  // dmg 혀, bite 물기, reach 혀 길이, cool 혀를 다시 뻗기까지
  toad: { n: '낚시두꺼비', hp: 75, dmg: 8, bite: 16, sp: SPD.mid, size: 135, r: 0.5, h: 1, mid: 0.5, see: 5, near: 5, wind: 0.75, reach: 5.4, cool: 3.2, cd: [0.9, 1.4], grip: 4 },
  // stone 돌일 때 받는 피해의 배율. 기절시키는 무기, 폭발, 던지기는 그대로 들어간다
  gargoyle: { n: '가고일', hp: 110, dmg: 26, sp: SPD.high, size: 165, r: 0.45, h: 1.75, mid: 0.85, see: 6, near: 1.5, wind: 0.4, reach: 1.6, cd: [0.9, 1.3], hit: { kb: 6 }, stone: 0.2, crush: 0.4, shatter: 1, grip: 3 }, // 돌일 때 받는 피해 비율 stone, 망치는 crush. shatter: 폭탄에 바로 부서진다
  // wax 바닥에 남는 촛농: r 반지름, hot 뜨거운 초, dps 그동안의 초당 피해, last 굳어서 남는 초
  monk: { n: '촛농 수사', hp: 65, dmg: 10, sp: SPD.midlow, size: 155, r: 0.4, h: 1.75, mid: 0.85, see: 6, near: 9, wind: 0.8, cd: [2.2, 3.2], wax: { r: 1.25, hot: 1.6, dps: 12, last: 8 }, grip: 4, flinch: 1 },

  golem: { n: '얼음골렘', elite: 1, tough: 0.5, hp: 200, dmg: 30, sp: SPD.low, size: 220, r: 0.85, h: 2.38, mid: 1.2, see: 6, near: 2.7, wind: 1.7, reach: 3.3, arc: -0.2, cd: [1.2, 1.8], cold: 4.2, heavy: 1, hit: { fl: 16, up: 7.5 }, grip: 2.5 },
  screamer: { n: '스크리머', elite: 1, tough: 0.5, hp: 125, dmg: 35, sp: SPD.high, size: 170, r: 0.6, h: 1.08, mid: 0.6, see: 0, reach: 1.6, arc: 0.1, hit: { kb: 2 }, stun: 0.4, grip: 2.5 },
  eligan: { n: '엘리건', elite: 1, tough: 0.5, hp: 150, dmg: 25, sp: SPD.midhigh, size: 210, r: 0.52, lo: 0.25, h: 1.25, mid: 0.75, hover: 1, see: 8, near: 5, wind: 0.85, aim: 0.41, cd: [1.4, 2], rush: { v: 9.5, t: 0.9, kb: 9 }, grip: 2.5 },
  guardian: { n: '가디언', elite: 1, tough: 0.5, hp: 313, dmg: 60, sp: SPD.midlow, size: 280, r: 0.95, h: 3.02, mid: 1.5, see: 6, near: 3.1, wind: 1.7, reach: 3.9, arc: -0.3, cd: [1.2, 1.8], quake: 8, slow: 2, heavy: 1, hit: { fl: 18, up: 8, stun: 2 }, grip: 2 },
  mage: { n: '그랜드 메지션', elite: 1, tough: 0.5, hp: 113, dmg: 6, sp: SPD.mid, size: 175, r: 0.4, lo: 0.3, h: 2.2, mid: 1.3, hover: 1, see: 7, near: 12, cd: [2.5, 3.5], beam: { warm: 1.4, last: 3, rate: 5, w: 0.42 }, grip: 2.5 },

  dread: { n: '어둠의 공포', boss: 1, tough: 0.25, hp: 507, dmg: 15, sp: 3.6, size: 250, r: 0.85, h: 2.7, mid: 1.4, see: 9, near: 3, wind: 0.9, reach: 2.4, arc: 0.1, burst: 12, blind: 3, hit: { kb: 3, inv: 0.25 }, rush: { v: 10, t: 0.8, dmg: 15, kb: 9 }, grip: 2 },
  lurker: { n: '오염 이끼 잠복꾼', boss: 1, tough: 0.25, hp: 585, dmg: 20, sp: SPD.midlow, size: 270, r: 0.85, h: 0.9, mid: 0.35, see: 12, wind: 0.8, fist: { dmg: 20, stun: 0.8 }, drown: 50, rock: { dmg: 20, stun: 0.5 }, rush: { v: 8.5, t: 1.3 }, grip: 2 },
  rider: { n: '유령기수', boss: 1, tough: 0.25, hp: 650, dmg: 40, sp: 5, foot: SPD.low, size: 290, r: 0.85, h: 3, mid: 1.6, see: 12, wind: 1.1, spear: 30, flame: { dps: 20, last: 10, r: 1.25 }, rush: { v: 12.5, t: 1.5, dmg: 40, fl: 13, up: 6 }, walk: { v: 6.5, t: 1.1, dmg: 40, fl: 11, up: 5 }, grip: 2 },
  steed: { n: '유령기수의 말', tough: 0.5, hp: 120, dmg: 18, sp: 5, size: 230, r: 0.7, h: 2, mid: 1.1, see: 6, near: 8, wind: 0.7, cool: 2.5, rush: { v: 10, t: 0.9, fl: 11, up: 5.5 }, grip: 2.5 },
};
// 맵에 놓이는 소품. 몸과 던진 것이 부딪히고, 때리거나 들이받으면 부서진다. cap 빛버섯: 터지면 burst(m) 안의 몬스터가 stun초 기절. pew 긴 의자: h보다 높이 뛰면 넘어간다
const PROP = { cap: { hp: 28, r: 0.3, burst: 2.4, stun: 1.2 }, pew: { hp: 60, w: 0.55, d: 0.26, h: 0.5 }, ram: 45, toss: 40, body: 20 }; // ram 돌진한 몬스터, toss 던진 몬스터, body 날아간 해골이 소품에 주는 피해
const ELITES = Object.keys(MOBS).filter((k) => MOBS[k].elite);
// 엘리트가 나올 확률: early 1~5층, late 6층, step 그 뒤로 한 층마다, pity 안 나온 층마다 다음 층에 얹히는 몫(나오면 사라진다)
const ELITE = { early: 0.06, late: 0.24, step: 0.03, pity: 0.18 };
function eliteAt(seed, floor) { // 시드만으로 정해져 모두에게 같다. 보스 층에는 나오지 않고 얹힌 확률만 넘어간다
  const r = rngOf(seed ^ 0x3e17); let add = 0, hit = null;
  for (let f = 2; f <= floor; f++) { hit = null; if (isBoss(f)) continue; const p = (f > 5 ? ELITE.late + ELITE.step * (f - 6) : ELITE.early) + add, a = r(), k = pick(ELITES, r); if (a < p) { hit = k; add = 0; } else add += f > 5 ? ELITE.pity : ELITE.pity * 0.3; } return hit;
}
// 버섯 포자: r 퍼지는 반지름, life 머무는 초, after 벗어난 뒤에도 남는 둔화와 환각 초. SLOW 둔화된 빠르기, COLD 얼음골렘 곁의 빠르기
const SPORE = { r: 320 * SZ, life: 6, after: 2 }, SLOW = 0.5, COLD = 0.65;
// 몸의 물리: 서 있을 때의 눈높이. 다리가 없으면 torso, 머리만 남으면 skull까지 실제로 떨어진다. g 떨어지는 힘, up 다리를 붙였을 때 일어나는 빠르기
const HOLE = { x: 0.75, z: 0.75, reach: 3.0, wait: 0.35 }; // 사다리 위 구멍: 머리 꼭대기가 reach 높이에 닿으면 올라간다. wait: 모두 오른 뒤 다음 층까지 초
const BODY = { legs: 1.42, noribs: 1.06, torso: 1.0, skull: 0.5, g: 17, up: 2.6 };
// 날려 보내기: v 옆으로 나는 빠르기, up 위로 뜨는 빠르기, bounce 벽에 튕기는 정도, roll 땅에서 구르는 초
const FLING = { v: 11, up: 7, bounce: 0.55, roll: 0.45 };
// 업기: slow 업은 사람의 속도 배율, back 등 뒤 거리. 흔들기: shake 한 번으로 치는 손 움직임(m), every 최소 간격(초)
const CARRY = { slow: 0.82, back: 0.42, shake: 0.32, every: 0.35 };
// 몬스터 던지기: v 던지는 빠르기, land 처음 떨어질 때 피해, wall 벽에 부딪힐 때 피해, hit 맞은 몬스터가 받는 피해, stun 어질어질한 초, big 이 크기까지는 맞으면 같이 날아간다
const TOSS = { v: 12, land: 18, wall: 8, hit: 28, stun: 1.6, g: 15, bounce: 0.42, big: 170 };
// 부서진 조각: max 한 층에 남는 수, g 떨어지는 힘, wall 벽 하나가 쪼개지는 돌의 수, bit 뜯을 때마다 떨어지는 조각
const JUNK = { max: 220, g: 16, wall: 20, bit: 2, tear: 7 };
// 문: share 길목에 놓이는 비율(덩굴 층은 절반), lift 쇠창살을 한 손으로 드는 빠르기, rise 들어 올리는 손 높이(m), use E로 쇠창살을 드는 초
const GATE = { share: 0.07, lift: 0.9, rise: 0.75, use: 0.9 };
// 나무 문짝의 물리: L 폭, P 경첩 자리, max 벌어지는 각도(라디안), hand 손이 끄는 힘, damp 손에 쥔 동안의 버팀, drag 놓았을 때 잦아드는 정도, body 몸이 부딪힐 때 문이 비켜나는 몫, punch 주먹에 도는 빠르기, spin 가장 빠른 회전, use E를 누르는 초
// 팔: reach 눈에서 이만큼(m)까지 손이 닿는다, slack 잡은 뒤 거저 늘어나는 길이, pull 그 이상 늘어날 때 몸을 되당기는 힘(늘어날수록 세진다), safe 이만큼까지는 버틴다, rate 넘은 만큼 빨리 뜯어진다, snap 단번에 뜯어지는 길이
const STRETCH = { reach: 2.15, slack: 0.15, pull: 30, safe: 0.22, rate: 2.2, snap: 1.15 };
const LEAF = { L: 2.07, P: 2.09, max: 1.6, hand: 60, damp: 9, drag: 1.5, body: 0.85, punch: 3.2, spin: 6, use: 0.3 };
// 거미줄 뭉치: r 퍼지는 반지름, hold 묶이는 초, life 바닥에 남는 초, slow 그 위에서의 속도 배율
const COB = { r: 1.7, hold: 3.5, life: 12, slow: 0.3 };
// 닿아서 치기: v 손끝이 이 빠르기(m/s)일 때 제 피해, min 이보다 느린 접촉은 피해가 없다(배율), max 크게 휘둘렀을 때 피해 배율, shock 한 번에 이만큼 아프면 기절한다, stun 기절하는 초
// out, fist 무기와 주먹을 내미는 거리(눈에서 m), fat 맞았다고 치는 무기의 두께(m). 보이는 무기 끝이 실제로 닿아야 아프다
// jab 한 번 클릭에 손을 내미는 초(느린 무기는 cd에 lag을 곱한 만큼까지 길어진다), spin 이보다 빨리(라디안/초) 화면을 돌리면 잡지 않고 때린다
// 한 번 닿으면 떼기 전에는 다시 아프지 않다. gap 떨어졌다고 치는 초, cock 손을 이만큼(m) 안쪽으로 당겨야 뗀 것으로 친다, wind 이만큼까지 당겼다가 뻗는다, rec 맞힌 뒤 튕겨 돌아오는 초, stick 그 가운데 맞힌 자리에 멈춰 있는 초
const STRIKE = { v: 9, min: 0.35, max: 1.8, shock: 42, stun: 0.9, out: 1.35, fist: 1.45, fat: 0.14, jab: 0.28, lag: 0.28, spin: 2.2, gap: 0.12, cock: 0.78, wind: 0.36, rec: 0.3, stick: 0.07 };
const SHOUTS = ['여기야!', '내 뼈 좀 챙겨 줘!', '용암 온다! 뛰어!', '덜그럭 덜그럭', '이 길 아니야!', '사다리 찾았다!'];
const ARMOR_FALL = ['세상이... 빙글빙글...', '제 몸통 보신 분?', '눈알이 안 멈춰요오오.', '위층에서 또 봬요...'];
const SHAKEN = ['으어어어어', '뼈 빠진다!', '눈알 튀어나와!', '나도 흔들 거야!'], RIDER = ['이랴!', '와, 높다!', '등뼈가 배긴다.', '멀미 나...'];
const ARMOR_IDLE = ['팔이... 떨려요...', '천천히 쉬세요. 진짜 천천히는 말고요.', '아래에서 용암이 올라오려고 해요.', '저 속이 비어서 배고파요.', '밀지 마세요. 밀지 말라고 했어요.', '이 마법, 사실 어제 배웠어요.'];
const SLIME_IDLE = ['주물주물 해 줄래?', '난 뭐든 될 수 있어! 팔도 돼!', '말랑...', '살살 주물러 줘. 세게도 좋아.'];
const SLIME_FULL = ['다들 멀쩡하네! 뼈가 없어지면 와.', '빈자리가 있어야 만들어 주지!', '뼈 여섯 개 다 있잖아. 욕심쟁이!'];
const MOLE_IDLE = ['반짝이는 거 있수?', '금니 하나면 좋은 거 드리지.', '용암 세일 중이라우.', '여긴 시원해서 장사가 잘 되우.'];

function themeOrder(seed) { // 5층 구간마다 그 구간의 테마로만 채우되 같은 테마가 연달아 나오지 않게 섞는다
  const r = rngOf(seed ^ 0x51ed), out = []; // 구간의 마지막 층은 정해진 보스 무대다
  for (let t = 0; t < TIERS.length; t++) { const pool = [...THEMES, ...VOIDS].filter((q) => q.tier === t), end = (t + 1) * 5 - 1; while (out.length < end) { const s = shuffle(pool, r); if (out.length && s[0] === out[out.length - 1]) s.push(s.shift()); out.push(...s.slice(0, end - out.length)); } out.push(STAGES[end + 1] || blastOf(pick(pool.filter((q) => q !== out[out.length - 1]), r), shuffle([...BOSSES], r).slice(0, 2))); }
  return out;
}
const blastOf = (T, boss) => ({ ...T, n: '공허의 폭발', blast: 1, boss, tip: `종 세 개를 울려야 성문이 열린다. ${josa(MOBS[boss[0]].n, '과', '와')} ${josa(MOBS[boss[1]].n, '이', '가')} 함께 나온다!`, ...(boss.includes('lurker') ? { water: 0.3, wcol: '#5a3fa8' } : {}) }); // 20층. 잠복꾼이 나오면 바닥에 물이 깔린다
const pickFair = (l) => { const k = pick(l); return ITEMS[k].fine && Math.random() > FINE.trade ? pick(l.filter((q) => !ITEMS[q].fine)) : k; }; // 고급 장비는 덜 나오게 고른다
const worth = (it) => { const d = ITEMS[it.k]; return d.t === 't' ? d.gold : d.t === 'w' ? Math.min(4, (d.rare ? 4 : 1) + Math.floor((it.up || 0) / 2) + Math.floor((it.lv || 0) / 6)) : d.t === 'c' ? Math.min(4, 1 + Math.floor((it.up || 0) / 2)) : 0; }; // 강화 재료 좌판에서 쳐 주는 값: 보물, 무기(덩굴 채찍 포함), 부적
const isGear = (it) => !!it && (ITEMS[it.k].t === 'w' || (ITEMS[it.k].t === 'c' && it.k !== 'candle')); // 강화할 수 있는 것: 무기와 부적. 영혼 양초는 안 된다
const charmVal = (k, up = 0) => CHARM[k][0] + CHARM[k][1] * up, charmText = (k, up) => (CHARM[k][2] ? `${Math.round(charmVal(k, up) * 1000) / 10}%` : String(Math.round(charmVal(k, up) * 10) / 10));
const powerOf = (it, up = it.up || 0) => { const d = ITEMS[it.k]; return CHARM[it.k] ? charmText(it.k, up) : d.dmg ? String(Math.round((d.dmg + (it.k === 'sword' ? 2 * (it.lv || 0) : 0)) * (1 + UP.dmg * up))) : ''; }; // 화면에 보여 주는 지금 수치
const itemDesc = (it) => (ITEMS[it.k].fine ? '고급 장비. ' : '') + ITEMS[it.k].d.replace('{v}', powerOf(it)) + (isGear(it) && (it.up || 0) < UP.max ? ` 한 단계 더 강화하면 ${powerOf(it, (it.up || 0) + 1)}.` : '');
function rollLoot(r, floor) { // 높은 층일수록 귀한 것, 좋은 재료, 이미 강화된 장비가 잘 나온다
  const t = LOOT.filter((l) => l[2] <= floor).map((l) => [l[0], (typeof l[1] === 'function' ? l[1](floor) : l[1]) * (ITEMS[l[0]].rare || ITEMS[l[0]].fine ? 1 + floor * LUCK.rare : 1)]); let s = r() * t.reduce((a, l) => a + l[1], 0), k = 'glue';
  for (const l of t) if ((s -= l[1]) <= 0) { k = l[0]; break; } const it = { k, ...(ITEMS[k].grow ? { lv: 0 } : {}) }, a = r(), b = r(); if (isGear(it) && a < floor * LUCK.up) it.up = 1 + Math.floor(b * (1 + floor / 5)); return it;
}
function rollOre(floor, gold = 1) { const a = Math.random(), three = clamp((gold - 1) * 0.12 + (floor - 5) * 0.04, 0, 0.7), two = clamp(0.1 + gold * 0.12 + floor * 0.035, 0, 0.95); return { k: a < three ? 'ore3' : a < two ? 'ore2' : 'ore1' }; }
function itemName(it) { const d = ITEMS[it.k]; let n = d.n; if (it.s) n = '슬라임 ' + n; else if (it.on) n = `${it.on}의 ${n}`; if (d.grow) n += ` +${it.lv || 0}`; if (it.up) n += ` ★${it.up}`; return n; }

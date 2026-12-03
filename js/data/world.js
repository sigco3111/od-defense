/* 오드 디펜스: 파편 전쟁 — 세계 데이터
 * 국가: 아렌델 공화국(녹, 쉬움) / 발하임 제국(황, 보통) / 세이르 연합(청, 어려움) / 몬스터(중앙)
 * 좌표는 맵 이미지 기준 % (x,y). edges는 양방향 이동로. */
const NATIONS = {
  arendel: {ko:'아렌델 공화국', color:'#4a9e4a', diff:'쉬움'},
  valheim: {ko:'발하임 제국',   color:'#c9a227', diff:'보통'},
  seyr:    {ko:'세이르 연합',   color:'#4a7fc9', diff:'어려움'},
  monster: {ko:'파편 괴물',     color:'#8a4a9e', diff:''},
};
const MONSTER_SETS = {
  m1: ['e-goblin','e-goblin','e-hobgoblin','e-orc'],
  m2: ['e-orc','e-orc_chieftain','e-hobgoblin','e-skeleton','e-mage'],
  m3: ['e-dark_knight','e-skeleton','e-ghost','e-mage','e-golem'],
  m4: ['e-trex','e-golem','e-mage','e-ghost','e-dark_knight','e-spider'],

  m5: ['e-skeleton','e-skeleton','e-ghost','e-mage','e-dark_knight'],
  m6: ['e-spider','e-spider','e-orc','e-orc_chieftain','e-mage'],
  m7: ['e-hobgoblin','e-goblin','e-spider','e-ghost','e-mage'],
  m8: ['e-golem','e-dark_knight','e-trex','e-mage','e-ghost','e-orc_chieftain'],};
const CASTLES = [
  /* 아렌델 (남서) */
  {id:'a1', name:'아렌델리아', nation:'arendel', capital:true,  x:14, y:74},
  {id:'a2', name:'그린펠트',   nation:'arendel', x:26, y:64},
  {id:'a3', name:'미르항',     nation:'arendel', x:17, y:88},
  {id:'a4', name:'엘른 요새',  nation:'arendel', x:33, y:79},
  {id:'a5', name:'서풍성',     nation:'arendel', x:8,  y:58},

  {id:'a6', name:'돌틈성',     nation:'arendel', x:22, y:70},
  {id:'a7', name:'여울끝성',   nation:'arendel', x:30, y:56},
  {id:'a8', name:'남끝항',     nation:'arendel', x:12, y:95},
  {id:'a9', name:'풀무언덕',   nation:'arendel', x:34, y:86},
  {id:'a10', name:'들꽃 전초', nation:'arendel', x:40, y:74},
  {id:'a11', name:'잔디 관문', nation:'arendel', x:26, y:52},  /* 발하임 (동) */
  {id:'v1', name:'발하임',     nation:'valheim', capital:true, x:86, y:60},
  {id:'v2', name:'골든힐',     nation:'valheim', x:75, y:47},
  {id:'v3', name:'카르텍',     nation:'valheim', x:90, y:76},
  {id:'v4', name:'동문 요새',  nation:'valheim', x:70, y:71},
  {id:'v5', name:'황야성',     nation:'valheim', x:80, y:33},

  {id:'v6', name:'모래 관문',  nation:'valheim', x:68, y:58},
  {id:'v7', name:'붉은 능선',  nation:'valheim', x:84, y:42},
  {id:'v8', name:'동끝항',     nation:'valheim', x:94, y:70},
  {id:'v9', name:'황금 평원',  nation:'valheim', x:76, y:84},
  {id:'v10', name:'쇠뿔성',    nation:'valheim', x:88, y:22},
  {id:'v11', name:'석탑 전초', nation:'valheim', x:66, y:38},  /* 세이르 (북) */
  {id:'s1', name:'세이리온',   nation:'seyr', capital:true, x:46, y:13},
  {id:'s2', name:'프로스트번', nation:'seyr', x:30, y:24},
  {id:'s3', name:'아이스가드', nation:'seyr', x:62, y:21},
  {id:'s4', name:'북풍성',     nation:'seyr', x:44, y:31},
  {id:'s5', name:'설원 전초',  nation:'seyr', x:57, y:8},

  {id:'s6', name:'얼음 심장', nation:'seyr', x:38, y:10},
  {id:'s7', name:'흰눈 전초', nation:'seyr', x:52, y:26},
  {id:'s8', name:'서리 관문', nation:'seyr', x:24, y:16},
  {id:'s9', name:'빙하성',    nation:'seyr', x:68, y:12},
  {id:'s10', name:'눈보라 봉', nation:'seyr', x:34, y:32},
  {id:'s11', name:'얼음못',   nation:'seyr', x:58, y:32},  /* 몬스터 (중앙) */
  {id:'m1', name:'고블린 소굴', nation:'monster', x:50, y:50, monsters:'m1'},
  {id:'m2', name:'오크 전초기지', nation:'monster', x:37, y:50, monsters:'m2'},
  {id:'m3', name:'망령의 폐허',  nation:'monster', x:63, y:43, monsters:'m3'},
  {id:'m4', name:'파편 심연',   nation:'monster', x:50, y:38, monsters:'m4'},

  {id:'m5', name:'부서진 제단', nation:'monster', x:44, y:44, monsters:'m5'},
  {id:'m6', name:'울음 동굴',  nation:'monster', x:56, y:54, monsters:'m6'},
  {id:'m7', name:'가시 늪지',  nation:'monster', x:44, y:58, monsters:'m7'},
  {id:'m8', name:'파편 군락',  nation:'monster', x:58, y:42, monsters:'m8'},];
const EDGES = [
  ['a1','a2'],['a1','a3'],['a1','a5'],['a2','a4'],['a2','a5'],['a3','a4'],
  ['a2','m2'],['a4','m2'],['a5','s2'],
  ['v1','v2'],['v1','v3'],['v1','v4'],['v2','v5'],['v3','v4'],['v2','v4'],
  ['v4','m3'],['v2','m3'],['v5','s3'],
  ['s1','s2'],['s1','s3'],['s1','s5'],['s2','s4'],['s3','s4'],['s3','s5'],
  ['s2','m2'],['s4','m4'],['s3','m4'],
  ['m1','m2'],['m1','m3'],['m1','m4'],['m2','m4'],['m3','m4'],['a4','m1'],['v4','m1'],

  ['a1','a6'],['a6','a9'],['a4','a9'],['a3','a9'],['a3','a8'],['a2','a7'],['a5','a7'],['a7','a11'],['a5','a11'],
  ['a4','a10'],['a9','a10'],['a10','m2'],['a11','m2'],
  ['v4','v6'],['v2','v6'],['v5','v7'],['v2','v7'],['v3','v8'],['v3','v9'],['v4','v9'],['v5','v10'],['v7','v10'],
  ['v5','v11'],['v6','v11'],['v11','m3'],
  ['s1','s6'],['s2','s8'],['s6','s8'],['s1','s7'],['s4','s7'],['s3','s9'],['s5','s9'],['s2','s10'],['s4','s10'],
  ['s3','s11'],['s4','s11'],['s11','m4'],
  ['m2','m5'],['m4','m5'],['m1','m5'],['m1','m6'],['m3','m6'],['m1','m7'],['m2','m7'],['m4','m8'],['m3','m8'],['m8','v11'],];
const CASTLE_BY_ID = Object.fromEntries(CASTLES.map(c=>[c.id,c]));
/* 난이도별 시작 보너스 */
const START_BONUS = {
  arendel: {gold:700, aude:300, shards:8},
  valheim: {gold:500, aude:250, shards:5},
  seyr:    {gold:350, aude:200, shards:3},
};

/* 국가별 난이도 배율: raid=침공 빈도, ai=라이벌 AI 공격성 */
const DIFF_MOD = {
  arendel: {raid:0.8, ai:0.9, grow:1.0},
  valheim: {raid:1.0, ai:1.0, grow:1.4},
  seyr:    {raid:1.3, ai:1.2, grow:1.8},
};

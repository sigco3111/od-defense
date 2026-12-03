/* 오드 디펜스: 파편 전쟁 — 유닛 데이터 (25 클래스)
 * cost: 소환 오드, hp/atk: 기본 능력, range: 사거리(px), spd: 이동속도, cd: 공격 쿨다운(s)
 * role: melee/ranged/healer/mage, tier: 연구 단계 (0=기본)
 * skill: {name, desc, cd, power} */
const UNITS = [
 {id:'lm-mw3', ko:'솔져',    cost:30,  hp:120, atk:14, range:30,  spd:1.6, cd:1.0, role:'melee',  tier:0, skill:{name:'강타',   desc:'공격력 180% 피해', cd:6, power:1.8}},
 {id:'lm-hu2', ko:'아처',    cost:40,  hp:80,  atk:12, range:160, spd:1.5, cd:1.2, role:'ranged', tier:0, skill:{name:'연사',   desc:'3연속 화살', cd:7, power:1.6}},
 {id:'lm-wz',  ko:'힐러',    cost:50,  hp:70,  atk:6,  range:140, spd:1.4, cd:1.5, role:'healer', tier:0, skill:{name:'치유의 빛', desc:'아군 전체 소폭 회복', cd:9, power:1.0, heal:true}},
 {id:'lm-fw',  ko:'워리어',  cost:45,  hp:160, atk:18, range:32,  spd:1.5, cd:1.1, role:'melee',  tier:0, skill:{name:'광전사', desc:'5초간 공격속도 2배', cd:10, power:2.0, buff:true}},
 {id:'lm-hk',  ko:'나이트',  cost:60,  hp:220, atk:16, range:34,  spd:1.3, cd:1.2, role:'melee',  tier:0, skill:{name:'방패 돌진', desc:'전방 돌진 150% 피해', cd:8, power:1.5}},
 {id:'lm-hu',  ko:'스카우트', cost:35, hp:70,  atk:10, range:120, spd:2.2, cd:0.9, role:'ranged', tier:1, skill:{name:'급습', desc:'이동속도 2배 4초', cd:8, power:2.0, buff:true}},
 {id:'ng-boy', ko:'시프',    cost:55,  hp:85,  atk:16, range:34,  spd:2.0, cd:0.8, role:'melee',  tier:1, skill:{name:'암습', desc:'공격력 220% 피해', cd:7, power:2.2}},
 {id:'uf-archer', ko:'스나이퍼', cost:65, hp:85, atk:24, range:220, spd:1.3, cd:1.8, role:'ranged', tier:1, skill:{name:'저격', desc:'공격력 300% 피해', cd:10, power:3.0}},
 {id:'lm-ew',  ko:'소서러',  cost:70,  hp:75,  atk:26, range:150, spd:1.3, cd:1.6, role:'mage',   tier:1, skill:{name:'화염구', desc:'범위 200% 피해', cd:8, power:2.0, aoe:true}},
 {id:'ng-girl', ko:'닌자',   cost:75,  hp:95,  atk:20, range:36,  spd:2.3, cd:0.7, role:'melee',  tier:1, skill:{name:'표창 난무', desc:'범위 140% 피해', cd:7, power:1.4, aoe:true}},
 {id:'vx-mf',  ko:'알케미스트', cost:60, hp:90, atk:14, range:130, spd:1.4, cd:1.4, role:'mage', tier:1, skill:{name:'산성 플라스크', desc:'방어 무시 160% 피해', cd:8, power:1.6}},
 {id:'lm-hk2', ko:'템플나이트', cost:90, hp:300, atk:22, range:36, spd:1.2, cd:1.3, role:'melee', tier:2, skill:{name:'성스러운 심판', desc:'범위 180% 피해', cd:9, power:1.8, aoe:true}},
 {id:'uf-gunner', ko:'캐노니어', cost:85, hp:100, atk:34, range:240, spd:1.1, cd:2.4, role:'ranged', tier:2, skill:{name:'포격', desc:'범위 250% 피해', cd:11, power:2.5, aoe:true}},
 {id:'lm-ew2', ko:'네크로맨서', cost:95, hp:90, atk:28, range:160, spd:1.2, cd:1.7, role:'mage', tier:2, skill:{name:'어둠의 손아귀', desc:'범위 210% 피해', cd:9, power:2.1, aoe:true}},
 {id:'vx-dk',  ko:'나이트메어', cost:100, hp:280, atk:30, range:38, spd:1.7, cd:1.2, role:'melee', tier:2, skill:{name:'공포의 외침', desc:'주변 적 3초 공격불가', cd:12, power:0, cc:true}},
 {id:'lm-mh3', ko:'어새신',  cost:120, hp:110, atk:34, range:34,  spd:2.4, cd:0.7, role:'melee',  tier:2, skill:{name:'그림자 베기', desc:'공격력 320% 피해', cd:8, power:3.2}},
 {id:'lm-mh2', ko:'클레릭',  cost:75,  hp:110, atk:10, range:150, spd:1.4, cd:1.5, role:'healer', tier:2, skill:{name:'대치유', desc:'아군 전체 중폭 회복', cd:11, power:2.2, heal:true}},
 {id:'lm-mw',  ko:'팔라딘',  cost:95,  hp:260, atk:20, range:36,  spd:1.3, cd:1.2, role:'melee',  tier:2, skill:{name:'신성 보호막', desc:'주변 아군 4초 무적', cd:14, power:0, buff:true}},
 {id:'lm-mw2', ko:'마이스터', cost:90, hp:140, atk:26, range:36, spd:1.5, cd:1.0, role:'melee', tier:2, skill:{name:'대지 가르기', desc:'범위 190% 피해', cd:9, power:1.9, aoe:true}},
 {id:'lm-ew3', ko:'서머너',  cost:110, hp:95,  atk:24, range:170, spd:1.2, cd:1.8, role:'mage',  tier:3, skill:{name:'파편 폭발', desc:'범위 260% 피해', cd:10, power:2.6, aoe:true}},
 {id:'uf-knight', ko:'홀리나이트', cost:120, hp:340, atk:26, range:38, spd:1.3, cd:1.2, role:'melee', tier:3, skill:{name:'빛의 십자가', desc:'범위 200% + 자신 회복', cd:10, power:2.0, aoe:true}},
 {id:'uf-spearman', ko:'섀도나이트', cost:115, hp:300, atk:32, range:44, spd:1.4, cd:1.1, role:'melee', tier:3, skill:{name:'관통 일격', desc:'직선 범위 230% 피해', cd:9, power:2.3, aoe:true}},
 {id:'lm-mh',  ko:'프리스트', cost:90, hp:120, atk:14, range:160, spd:1.3, cd:1.5, role:'healer', tier:3, skill:{name:'부활의 기원', desc:'아군 전체 대폭 회복', cd:13, power:3.0, heal:true}},
 {id:'lm-kg',  ko:'로얄가드', cost:130, hp:400, atk:30, range:38, spd:1.2, cd:1.3, role:'melee', tier:3, skill:{name:'왕의 분노', desc:'범위 240% 피해', cd:10, power:2.4, aoe:true}},
 {id:'vx-mage', ko:'위자드', cost:140, hp:110, atk:40, range:180, spd:1.2, cd:1.8, role:'mage', tier:3, skill:{name:'메테오', desc:'광범위 300% 피해', cd:12, power:3.0, aoe:true}},
  /* 적 유닛 (고용 불가, 주둔/전투 전용) */
  {id:'e-goblin', ko:'고블린', enemy:true, cost:30, hp:90,  atk:12, range:30,  spd:1.7, cd:1.0, role:'melee',  tier:99, skill:null},
  {id:'e-hobgoblin', ko:'홉고블린', enemy:true, cost:45, hp:150, atk:16, range:32,  spd:1.5, cd:1.1, role:'melee',  tier:99, skill:null},
  {id:'e-orc', ko:'오크', enemy:true, cost:60, hp:220, atk:20, range:34,  spd:1.3, cd:1.2, role:'melee',  tier:99, skill:{name:'광격', desc:'공격력 170% 피해', cd:8, power:1.7}},
  {id:'e-orc_chieftain', ko:'오크 족장', enemy:true, cost:90, hp:320, atk:26, range:36,  spd:1.3, cd:1.2, role:'melee',  tier:99, skill:{name:'격노', desc:'공격력 220% 피해', cd:9, power:2.2}},
  {id:'e-skeleton', ko:'스켈레톤', enemy:true, cost:35, hp:100, atk:14, range:30,  spd:1.6, cd:0.9, role:'melee',  tier:99, skill:null},
  {id:'e-ghost', ko:'고스트', enemy:true, cost:55, hp:90,  atk:18, range:120, spd:1.6, cd:1.3, role:'mage',   tier:99, skill:{name:'영혼 흡수', desc:'공격력 160% 피해', cd:8, power:1.6}},
  {id:'e-mage', ko:'다크 메이지', enemy:true, cost:70, hp:80,  atk:26, range:160, spd:1.2, cd:1.7, role:'mage',   tier:99, skill:{name:'암흑구', desc:'범위 190% 피해', cd:9, power:1.9, aoe:true}},
  {id:'e-spider', ko:'자이언트 스파이더', enemy:true, cost:50, hp:130, atk:18, range:34,  spd:2.1, cd:0.9, role:'melee',  tier:99, skill:null},
  {id:'e-golem', ko:'골렘', enemy:true, cost:110, hp:420, atk:24, range:36,  spd:0.9, cd:1.6, role:'melee',  tier:99, skill:{name:'지반 강타', desc:'범위 180% 피해', cd:11, power:1.8, aoe:true}},
  {id:'e-dark_knight', ko:'다크 나이트', enemy:true, cost:100, hp:300, atk:30, range:36,  spd:1.4, cd:1.2, role:'melee',  tier:99, skill:{name:'암흑 베기', desc:'공격력 240% 피해', cd:9, power:2.4}},
  {id:'e-trex', ko:'티라노', enemy:true, cost:130, hp:480, atk:36, range:40,  spd:1.2, cd:1.4, role:'melee',  tier:99, skill:{name:'포효', desc:'범위 200% 피해', cd:10, power:2.0, aoe:true}},
];
const UNIT_BY_ID = Object.fromEntries(UNITS.map(u=>[u.id,u]));
const RESEARCH_COST = {1:{gold:300,shards:2}, 2:{gold:800,shards:5}, 3:{gold:1500,shards:10}};

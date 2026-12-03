/* 오드 디펜스: 파편 전쟁 — 영웅 데이터
 * 술집(시설) 건설 시 고용 가능. 고용된 영웅은 전투에 자동 출전하고,
 * 전투 중 "영웅 어빌리티" 버튼으로 카드 스킬을 1회씩 발동 (쿨다운). */
const HEROES = [
  {id:'hero-kairon', ko:'카이런', title:'파편 검성', sprite:'lm-hk2',
   hp:520, atk:38, range:38, spd:1.4, cd:1.0, role:'melee',
   ability:{ko:'공격력 상승!!', desc:'12초간 아군 전체 공격력 +50%', type:'atk_buff', power:1.5, dur:12, cd:40},
   cost:{gold:800, shards:5}},
  {id:'hero-mireu', ko:'미레유', title:'파편의 치유사', sprite:'lm-mh2',
   hp:380, atk:12, range:150, spd:1.4, cd:1.5, role:'healer',
   ability:{ko:'파편의 치유', desc:'아군 전체 최대 HP의 40% 회복', type:'heal_all', power:0.4, cd:45},
   cost:{gold:700, shards:4}},
  {id:'hero-vald', ko:'발드', title:'파편 연구자', sprite:'vx-mage',
   hp:340, atk:44, range:180, spd:1.2, cd:1.8, role:'mage',
   ability:{ko:'파편 폭우', desc:'적 전체 160 피해 + 성 120 피해', type:'nuke', power:160, cd:50},
   cost:{gold:900, shards:6}},
];
const HERO_BY_ID = Object.fromEntries(HEROES.map(h=>[h.id,h]));

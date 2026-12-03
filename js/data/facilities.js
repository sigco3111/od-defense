/* 오드 디펜스: 파편 전쟁 — 시설 데이터 */
const FACILITIES = {
  aude_mine: {ko:'오드 생산소', desc:'하루 오드 +40', max:5, cost:l=>({gold:150*l, aude:0}),   icon:'◆'},
  market:    {ko:'시장',        desc:'하루 골드 +60', max:5, cost:l=>({gold:120*l, aude:0}),   icon:'◈'},
  workshop:  {ko:'공방 연구소', desc:'유닛 연구 해금', max:3, cost:l=>({gold:200*l, aude:0}),   icon:'⚙'},
  barracks:  {ko:'훈련소',      desc:'주둔 유닛 공격력 +8%/Lv', max:5, cost:l=>({gold:180*l, aude:0}), icon:'⚔'},
  wall:      {ko:'성벽 강화',   desc:'성벽 최대 HP +200/Lv', max:5, cost:l=>({gold:250*l, aude:0}), icon:'▣'},
  pub:       {ko:'술집',        desc:'영웅 고용 가능', max:1, cost:l=>({gold:400, aude:0}), icon:'♞'},
};
const FACILITY_IDS = Object.keys(FACILITIES);

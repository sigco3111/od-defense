/* OD Defense - language toggle (ko/en).
 * Game text stays Korean in source; in English mode every user-visible string is translated at display time:
 * DOM text/attributes (MutationObserver) and canvas text (fillText wrapper). Switching language reloads the page. */
/* 게임 제목: 이 한 곳만 바꾸면 타이틀 화면/탭 제목/영문 번역에 모두 반영 */
window.GAME_TITLE = { ko:'컨퀘스트 오브 오드', koSub:'', en:'Conquest of Ode', enSub:'' };
window.GAME_TITLE.full = (l)=> l==='en' ? GAME_TITLE.en + (GAME_TITLE.enSub?': '+GAME_TITLE.enSub:'') : GAME_TITLE.ko + (GAME_TITLE.koSub?': '+GAME_TITLE.koSub:'');
(function () {
  const stored = (function () { try { return localStorage.getItem('od-lang'); } catch (e) { return null; } })();
  const lang = stored || ((navigator.language || 'ko').toLowerCase().startsWith('ko') ? 'ko' : 'en');
  const HAN = /[가-힣]/;

  /* names: longest first at runtime */
  const NM = {
    // nations
    '아렌델 공화국':'Arendel Republic','발하임 제국':'Valheim Empire','세이르 연합':'Seyr Union','세이르 공국':'Seyr Duchy','파편 괴물':'Fragment Monsters','아렌델':'Arendel','발하임':'Valheim','세이르':'Seyr',
    '쉬움':'Easy','보통':'Normal','어려움':'Hard',
    // castles
    '아렌델리아':'Arendelia','그린펠트':'Greenfeld','미르항':'Mir Harbor','엘른 요새':'Elln Fortress','서풍성':'Westwind Keep','돌틈성':'Stonegap Keep','여울끝성':'Fordend Keep','남끝항':'Southend Harbor','풀무언덕':'Bellows Hill','들꽃 전초':'Wildflower Outpost','잔디 관문':'Turf Gate','골든힐':'Goldenhill','카르텍':'Kartek','동문 요새':'Eastgate Fortress','황야성':'Wasteland Keep','모래 관문':'Sand Gate','붉은 능선':'Red Ridge','동끝항':'Eastend Harbor','황금 평원':'Golden Plain','쇠뿔성':'Ironhorn Keep','석탑 전초':'Stonetower Outpost','세이리온':'Seyrion','프로스트번':'Frostburn','아이스가드':'Iceguard','북풍성':'Northwind Keep','설원 전초':'Snowfield Outpost','얼음 심장':'Icy Heart','흰눈 전초':'Whitesnow Outpost','서리 관문':'Frost Gate','빙하성':'Glacier Keep','눈보라 봉':'Blizzard Peak','얼음못':'Ice Pond','고블린 소굴':'Goblin Den','오크 전초기지':'Orc Outpost','망령의 폐허':'Ruins of Wraiths','파편 심연':'Fragment Abyss','부서진 제단':'Broken Altar','울음 동굴':'Wailing Cave','가시 늪지':'Thorn Marsh','파편 군락':'Fragment Colony',
    '서풍 평원':'Westwind Plains','파편 산맥':'Fragment Mountains','북부 설원':'Northern Snowfield','동부 황야':'Eastern Wasteland',
    // heroes
    '카이런':'Kairon','파편 검성':'Fragment Swordsaint','미레유':'Mireille','파편의 치유사':'Fragment Healer','발드':'Vald','파편 연구자':'Fragment Researcher','세라피나':'Seraphina','빙결의 여주':'Lady of Frost','도란':'Doran','공성 대장':'Siege Captain','카엘':'Kael','그림자 사수':'Shadow Archer','엘두인':'Elduin','고대 소환사':'Ancient Summoner','브룬':'Brunn','수호성의 기사':'Knight of the Guardian Keep',
    '공격력 상승!!':'Attack Up!!','파편의 치유':'Fragment Healing','파편 폭우':'Fragment Rain','영원한 겨울':'Eternal Winter','성벽 부수기':'Wall Breaker','일제 사격':'Volley Fire','오드 병영':'Ode Barracks','불굴의 방진':'Unyielding Phalanx',
    // units
    '솔져':'Soldier','아처':'Archer','힐러':'Healer','워리어':'Warrior','나이트메어':'Nightmare','나이트':'Knight','스카우트':'Scout','시프':'Thief','스나이퍼':'Sniper','소서러':'Sorcerer','닌자':'Ninja','알케미스트':'Alchemist','템플나이트':'Temple Knight','캐노니어':'Cannoneer','네크로맨서':'Necromancer','어새신':'Assassin','클레릭':'Cleric','팔라딘':'Paladin','마이스터':'Meister','서머너':'Summoner','홀리나이트':'Holy Knight','섀도나이트':'Shadow Knight','프리스트':'Priest','로얄가드':'Royal Guard','위자드':'Wizard',
    '홉고블린':'Hobgoblin','고블린':'Goblin','오크 족장':'Orc Chieftain','오크':'Orc','스켈레톤':'Skeleton','고스트':'Ghost','다크 메이지':'Dark Mage','자이언트 스파이더':'Giant Spider','골렘':'Golem','다크 나이트':'Dark Knight','티라노':'Tyrant Rex',
    '강타':'Smash','연사':'Rapid Fire','치유의 빛':'Healing Light','광전사':'Berserk','방패 돌진':'Shield Charge','급습':'Raid Strike','암습':'Ambush','저격':'Snipe','화염구':'Fireball','표창 난무':'Shuriken Storm','산성 플라스크':'Acid Flask','성스러운 심판':'Holy Judgment','포격':'Bombard','어둠의 손아귀':'Grasp of Darkness','공포의 외침':'Terrifying Cry','그림자 베기':'Shadow Slash','대치유':'Greater Heal','신성 보호막':'Divine Shield','대지 가르기':'Earth Splitter','파편 폭발':'Fragment Burst','빛의 십자가':'Cross of Light','관통 일격':'Piercing Strike','부활의 기원':'Prayer of Revival','왕의 분노':'Royal Wrath','메테오':'Meteor','광격':'Frenzy Strike','격노':'Rage','영혼 흡수':'Soul Drain','암흑구':'Dark Orb','지반 강타':'Ground Slam','암흑 베기':'Dark Slash','포효':'Roar',
    // facilities
    '오드 생산소':'Ode Mine','공방 연구소':'Workshop','훈련소':'Barracks','성벽 강화':'Wall Upgrade','술집':'Tavern','시장':'Market',
    // roles & misc nouns
    '근접':'Melee','원거리':'Ranged','치유':'Healer','마법':'Magic','아우데':'Ode','오드':'Ode','골드':'Gold','파편':'Fragments','성벽':'Wall','영웅':'Hero',
  };
  /* regex rules applied in order on the whole string (sentences with numbers/names) */
  const RX = [
    [/연구 (?=◈)/g, 'Research '],
    [/(\d+)% 이하/g, '≤$1%'],
    [/공격력 (\d+)% 피해/g, 'ATK $1% damage'],
    [/광범위 (\d+)% 피해/g, 'Wide AoE $1% damage'],
    [/직선 범위 (\d+)% 피해/g, 'Line AoE $1% damage'],
    [/방어 무시 (\d+)% 피해/g, 'Ignores defense, $1% damage'],
    [/범위 (\d+)% \+ 자신 회복/g, 'AoE $1% + self heal'],
    [/범위 (\d+)% 피해/g, 'AoE $1% damage'],
    [/전방 돌진 (\d+)% 피해/g, 'Forward charge, $1% damage'],
    [/(\d+)초간 공격속도 (\d+)배/g, 'Attack speed x$2 for $1s'],
    [/이동속도 (\d+)배 (\d+)초/g, 'Move speed x$1 for $2s'],
    [/주변 적 (\d+)초 공격불가/g, 'Nearby enemies cannot attack for $1s'],
    [/주변 아군 (\d+)초 무적/g, 'Nearby allies invulnerable for $1s'],
    [/(\d+)연속 화살/g, '$1-hit arrow volley'],
    [/아군 전체 소폭 회복/g, 'Small heal to all allies'],
    [/아군 전체 중폭 회복/g, 'Medium heal to all allies'],
    [/아군 전체 대폭 회복/g, 'Large heal to all allies'],
    [/(\d+)초간 아군 전체 공격력 \+(\d+)%/g, 'Allies ATK +$2% for $1s'],
    [/아군 전체 최대 HP의 (\d+)% 회복/g, 'Heals all allies for $1% of max HP'],
    [/적 전체 (\d+) 피해 \+ 성 (\d+) 피해/g, '$1 damage to all enemies + $2 to the castle'],
    [/(\d+)초간 적 전체 이동·공격 속도 (\d+)% 둔화/g, 'Slows all enemies by $2% (move/attack) for $1s'],
    [/성벽 (\d+) 피해 \+ 적 전체 (\d+) 피해/g, '$1 wall damage + $2 to all enemies'],
    [/무작위 적 (\d+)회 연속 (\d+) 피해/g, '$1 hits of $2 damage on random enemies'],
    [/아군 솔저 (\d+)기 즉시 소환/g, 'Instantly summons $1 allied Soldiers'],
    [/(\d+)초간 아군 전체 무적/g, 'All allies invulnerable for $1s'],
    [/하루 오드 \+(\d+)/g, 'Ode +$1 per day'],
    [/하루 골드 \+(\d+)/g, 'Gold +$1 per day'],
    [/유닛 연구 해금/g, 'Unlocks unit research'],
    [/주둔 유닛 공격력 \+(\d+)%\/Lv/g, 'Garrison ATK +$1%/Lv'],
    [/성벽 최대 HP \+(\d+)\/Lv/g, 'Wall max HP +$1/Lv'],
    [/영웅 고용 가능/g, 'Heroes can be hired'],
    // numbers + units
    [/(\d+)일차/g, 'Day $1'],
    [/(\d+)일(?![가-힣])/g, 'Day $1'],
    [/(\d+)단계 유닛 해금/g, 'Unlock tier $1 units'],
    [/(\d+)단계 유닛 연구/g, 'Research tier $1 units'],
    [/(\d+)단계 유닛/g, 'Tier $1 units'],
    [/(\d+)기(?![가-힣])/g, '×$1'],
    [/(\d+)개 성/g, '$1 castles'],
    [/(\d+)배 이상/g, '$1x or more'],
    [/하루 (\d+)회까지 공격/g, 'up to $1 attacks per day'],
    // log / toast sentences
    [/^\[위임\] ?/, '[Auto] '],
    [/(.+?) 침공에 아우데 (\d+)로 증원/g, 'Reinforced $1 against the raid with $2 Ode'],
    [/(.+?) 침공 증원비 (\d+)가 과해 포기/g, 'Gave up defending $1 (reinforcement cost $2 too high)'],
    [/(.+?) (Market|Ode Mine|Wall Upgrade|Barracks|Workshop|Tavern|시장|오드 생산소|성벽 강화|훈련소|공방 연구소|술집) Lv\.(\d+) 건설/g, 'Built $2 Lv.$3 at $1'],
    [/(.+?) 1기 고용 후 편성/g, 'Hired 1 $1 and added to formation'],
    [/(.+?) 고용 후 편성/g, 'Hired $1 and added to formation'],
    [/(.+?) → (.+?) 교체 편성/g, 'Swapped $1 -> $2 in formation'],
    [/영웅 (.+?) 고용!/g, 'Hired hero $1!'],
    [/영웅 (.+?) 고용/g, 'Hired hero $1'],
    [/이번엔 조치 없음 \(자원 보존\)/g, 'No action this time (saving resources)'],
    [/아직 전력이 부족해 공격을 미룸/g, 'Not strong enough yet, postponing attack'],
    [/(.+?) 공격 개시 \(/g, 'Attack on $1 started ('],
    [/보급비가 부족합니다! 시장을 늘리세요\./g, 'Not enough upkeep gold! Build up your markets.'],
    [/대륙을 통일했습니다!?/g, 'The continent has been unified!'],
    [/(.+?)의 여정이 시작됩니다\./g, 'The journey of $1 begins.'],
    [/(.+?): (.+?)의 침공을 격퇴했습니다\./g, '$1: repelled the raid by $2.'],
    [/(.+?)이\(가\) (.+?)에게 함락되었습니다!?/g, '$1 fell to $2!'],
    [/(.+?) (.+?)에게 함락되었습니다!?/g, '$1 fell to $2!'],
    [/모든 성을 잃었습니다\./g, 'You have lost every castle.'],
    [/(.+?): 아우데 (\d+)로 증원해 (.+?)의 침공을 막아냈습니다\./g, '$1: reinforced with $2 Ode and repelled the raid by $3.'],
    [/(.+?): (.+?)의 침공을 방어전에서 막아냈습니다\./g, '$1: held the line against the raid by $2.'],
    [/(.+?) 점령! 전리품 /g, '$1 captured! Spoils '],
    [/(.+?) 공격 후퇴\./g, 'Attack on $1: retreated.'],
    [/(.+?) 공격 실패\./g, 'Attack on $1 failed.'],
    [/전투가 너무 길어져 철수 처리되었습니다\./g, 'The battle dragged on and was treated as a retreat.'],
    [/(.+?)이\(가\) (.+?)을\(를\) 점령했습니다\./g, '$1 captured $2.'],
    [/(.+?)(?:이|가) (.+?)(?:을|를) 점령했습니다\./g, '$1 captured $2.'],
    [/(.+?)이\(가\) 멸망했습니다!?/g, '$1 has been destroyed!'],
    [/(.+?)(?:이|가) 멸망했습니다!?/g, '$1 has been destroyed!'],
    [/연구 완료: (\d+)단계 유닛 해금/g, 'Research complete: tier $1 units unlocked'],
    [/떠돌이 상인이 들렀습니다\. 골드/g, 'A wandering merchant stopped by. Gold'],
    [/들판에서 파편 조각을 발견했습니다\. 파편/g, 'Found a shard in the fields. Fragments'],
    [/오드 광맥이 활발해졌습니다\. 아우데/g, 'The Ode vein grew active. Ode'],
    [/도적떼가 보급창고를 털었습니다\. 골드/g, 'Bandits raided the supply depot. Gold'],
    [/오드 누출 사고가 있었습니다\. 아우데/g, 'An Ode leak occurred. Ode'],
    [/사냥꾼들이 몬스터 전리품을 바쳤습니다\. 골드/g, 'Hunters brought monster spoils. Gold'],
    [/흉작으로 세금이 줄었습니다\. 골드/g, 'A bad harvest cut taxes. Gold'],
    [/순례자 행렬이 지나갔습니다\./g, 'A pilgrim procession passed by.'],
    [/(.+?)에 지원병이 합류했습니다\. 수비군 \+1/g, 'Volunteers joined $1. Garrison +1'],
    [/(.+?) 방어에 성공했습니다/g, '$1 was successfully defended'],
    [/^(.+?)에게 함락되었습니다/g, 'fell to $1'],
    [/(.+?)의 깃발이 41개 성 모두에 펼쳐졌습니다/g, 'The banner of $1 flies over all 41 castles'],
    [/모든 성을 잃고 (.+?)의 깃발이 꺾였습니다/g, 'Every castle is lost and the banner of $1 has fallen'],
    [/챌린지 모드: 파편 괴물이 다시 일어납니다!/g, 'Challenge mode: Fragment Monsters rise again!'],
    [/(.+?)의 침공/g, 'raid by $1'],
    [/전략 위임 ON: 다음 날로 넘길 때마다 AI가 증원·건설·고용을 대신합니다\. 공격과 점령은 직접 하세요\./g, 'Strategy delegation ON: each time you end the day, the AI handles reinforcements, building and hiring. Attack and capture yourself.'],
    [/위임 신중도 (.+?): 전력이 수비의 (.+?)배 이상일 때 하루 (\d+)회까지 공격/g, 'Delegation style $1: attacks up to $3 times a day when strength is $2x the defense or more'],
    [/오드가 부족합니다\. 출전에 최소 ◆(\d+) 필요 \(보유 ◆(\d+)\)\. 오드 생산소를 짓거나 하루를 넘겨 오드를 모으세요\./g, 'Not enough Ode. Deploying needs at least ◆$1 (you have ◆$2). Build an Ode Mine or end the day to gather Ode.'],
    [/모두 위임: 침공·시설·연구·영웅·고용·공격을 AI가 맡습니다/g, 'Delegate all: the AI handles raids, buildings, research, heroes, hiring and attacks'],
    [/([◈◆✦]\d+)로/g, '$1'],
    [/전쟁 \(행동력 (\d+)\)/g, 'Attack (AP $1)'],
    [/내구도: (\d+) \/ 보급: (\d+)/g, 'Durability: $1 / Upkeep: $2'],
    [/내구 (\d+)/g, 'Dur $1'],
    [/주둔: /g, 'Garrison: '],
    [/적 동향: /g, 'Enemy moves: '],
    [/위임: /g, 'Auto: '],
    [/^위임 신중도$/, 'Style'],
    [/^$/, '']
  ];
  /* exact strings */
  const EX = {
    '음향 꺼짐':'Sound off','음소거':'Mute','음소거 해제':'Unmute','음량':'Volume','음량 ':'Volume ',
    '위임 ON':'Auto ON','위임 OFF':'Auto OFF','위임 설정':'Auto settings','위임 신중도':'Style',
    '신중':'Cautious','공격':'Bold',
    '몬스터 거점':'Monster Stronghold','심연 몬스터 거점':'Abyss Monster Stronghold','잡동사니와 욕심이 쌓인 소굴':'A den piled with junk and greed','전쟁의 뿔피리가 울린다':'War horns sound','망자의 속삭임이 스민다':'Whispers of the dead seep in','심연의 주인이 모습을 드러낸다':'The lord of the abyss appears','꺼지지 않는 제불이 타오른다':'An unquenchable fire burns','울음소리가 메아리친다':'Wails echo','가시가 발목을 잡는다':'Thorns catch your ankles','파편이 대지를 잠식한다':'Fragments devour the land',
    '침공':'Raid','방어':'Defense','둔화':'Slow','소환':'Summon','무적':'Invincible','출전 완료':'Deployed','화이팅!!':'Go go!!','돌격!!':'Charge!!','오드를 위해!':'For Ode!','전사':'Fallen','함락':'Fallen','방어 성공':'Defended','승리':'Victory','후퇴':'Retreat','패배':'Defeat','점령':'Captured','부대를 철수했습니다':'The army withdrew','공격이 실패했습니다':'The attack failed','세계맵으로':'To World Map','후퇴 ':'Retreat',
    '이어하기':'Continue','새 게임':'New Game','타이틀로':'To Title','돌아가기':'Back','국가를 선택하세요':'Choose your nation','난이도: ':'Difficulty: ',
    '클래식 전략 디펜스 오마주 · 스프라이트: 운명의 파편 에셋(CC0 계열) · pixelfx(MIT)':'A tribute to classic strategy defense · Sprites: Fate Fragment assets (CC0-style) · pixelfx (MIT)',
    [GAME_TITLE.ko]:GAME_TITLE.en,
    '시작':'Start','다음':'Next','건너뛰기':'Skip','닫기':'Close','기록':'Log','기록 없음':'No records','현황':'Overview','지도로':'To Map','도움말':'Help','부대 편성':'Formation','다음 날로':'Next Day','내 세력':'Mine',
    '파편 대륙에 오신 것을':'Welcome to the Fragment Continent','성 관리':'Managing Castles','전투':'Battle','자원과 하루':'Resources and Days',
    '41개의 성을 모두 점령하면 대륙 통일입니다.\n내 성을 탭하면 관리, 인접한 적 성을 탭하면 공격할 수 있습니다.':'Capture all 41 castles to unify the continent.\nTap your castle to manage it, tap an adjacent enemy castle to attack.',
    '성 화면에서 수비군을 고용하고 성벽을 수리하세요.\n수비군이 약한 성은 적의 침공에 함락됩니다.':'Hire defenders and reinforce walls on the castle screen.\nCastles with weak garrisons fall to enemy raids.',
    '출전할 부대를 고르고 전투가 시작되면,\n유닛 카드를 탭해 배치하고 적진을 향해 드래그하면 포물선 공격을 던집니다.\n영웅은 강력한 어빌리티를 씁니다.':'Pick a squad to deploy. Once battle starts,\ntap unit cards to place them, and drag toward the enemy to throw an arcing attack.\nHeroes use powerful abilities.',
    '◈골드는 매일 수입, ◆아우데는 상급 유닛·영웅 고용, ✦파편은 유닛 연구와 영웅 고용에 씁니다 (성을 점령하면 +2, 몬스터 성은 +4).\n"다음 날로"를 누르면 수입이 들어오고 적들도 움직입니다.':'◈Gold is daily income, ◆Ode hires advanced units and heroes, ✦Fragments pay for unit research and hero hiring (+2 per captured castle, +4 for monster castles).\nPress "Next Day" to collect income and let the enemies move.',
    '증원 없이 방어':'Defend without reinforcements','포기':'Give up','침공 경보':'Raid Alert','대륙 통일':'Continent Unified','멸망':'Destroyed','계속 플레이 (챌린지)':'Keep Playing (Challenge)','챌린지: 파편 괴물 봉기가 계속 일어나고 침공이 강해집니다':'Challenge: monster uprisings continue and raids grow stronger',
    '소요 일수':'Days Taken','전투 승리':'Battles Won','공격 실패':'Attacks Failed','침공 격퇴':'Raids Repelled','현재 맵':'Current Map','양피지':'Parchment','부대 이동':'Move Army','내구':'Dur ','없음':'None','행동력 부족':'Not enough AP','부대가 인접 성에 있어야 합니다':'Your army must be at an adjacent castle',
    '침공 증원':'Raid reinforcement','시설 건설':'Construction','연구':'Research','영웅 고용':'Hero hiring','유닛 고용':'Unit hiring','공격·점령':'Attack/Capture','균형':'Balanced','시설 우선':'Build first','연구 우선':'Research first','고용 우선':'Hire first',
    '전략 위임 설정':'Strategy Delegation Settings','우선순위':'Priority','위임할 항목 (끄면 직접 관리)':'Delegated items (off = manage yourself)','모두 위임':'Delegate All',
    '방어전 보기 (침공 시 전투 화면으로 관전)':'Watch defense battles (spectate raids on the battle screen)',
    '전략 위임 OFF':'Strategy delegation OFF',
    '건설':'Build','연구 완료':'Researched','고용됨':'Hired','고용':'Hire','빈 슬롯':'Empty slot','모든 유닛이 편성되었습니다':'All units are in formation',
    '가장 가까운 적':'Nearest enemy','가장 먼 적':'Farthest enemy','체력이 낮은 적':'Lowest HP enemy','체력 50% 이하 아군':'Ally at 50% HP or less','기본 공격':'Basic attack','스킬 사용':'Use skill','대기':'Wait','규칙 없음 (기본: 가장 가까운 적 공격)':'No rules (default: attack nearest enemy)',
    '공방 연구소 Lv.1/2/3 필요 (어느 성이든)':'Requires Workshop Lv.1/2/3 (any castle)',
    '술집을 건설하면 영웅을 고용할 수 있습니다. 고용한 영웅은 전투에 자동 출전하고 어빌리티 카드를 쓸 수 있습니다.':'Build a Tavern to hire heroes. Hired heroes join battles automatically and can use ability cards.',
    '로스터 유닛을 이 성에 주둔시킵니다 (로스터에서 이동).':'Station roster units in this castle (moved from the roster).',
    '세력별 성 점유':'Castles by faction','영웅 어빌리티':'Hero Ability'
  };

  Object.assign(EX, {
    '파편 대륙':'Fragment Continent','행동력':'AP','드래그 이동 · 핀치/휠 확대 · 더블탭 전체 보기':'Drag to move · Pinch/wheel to zoom · Double-tap to fit all',
    '⚑ 부대 위치 · ⚔ 공격 가능 · → 이동 가능 · 파란 숫자 = 주둔 병력':'⚑ Army · ⚔ Can attack · → Can move · Blue number = garrison',
    '수비군만으로는 막을 수 없습니다.':'The garrison alone cannot hold.','수비':'Defense','증원':'Reinforce',
    '시설 우선: 예비비를 줄이고 건설을 늘림 · 연구 우선: 공방·연구를 먼저, 파편을 영웅 몫으로 남기지 않음 · 고용 우선: 하루 고용 수 +2':'Build first: smaller reserve, more construction · Research first: workshop and research first, fragments are not saved for heroes · Hire first: +2 hires per day',
    '← 세계맵':'← World Map','배틀 매크로':'Battle Macro','자동 편성':'Auto Formation','자동 설정':'Auto Setup','보유 유닛 (로스터)':'Owned Units (Roster)',
    '전투에서 Entry 카드로 분대 단위 출전합니다. 슬롯을 탭하면 제외됩니다.':'Squads deploy from Entry cards in battle. Tap a slot to remove it.',
    '← 부대':'← Army','규칙 추가':'Add Rule','삭제':'Delete','추가':'Add','우선순위 규칙 (최대 6개, 위부터 적용)':'Priority rules (max 6, applied top-down)',
    '모든 유닛이 이 규칙을 따릅니다. 규칙이 없으면 가장 가까운 적을 기본 공격합니다.':'All units follow these rules. With no rules, they attack the nearest enemy.',
    '내 경제':'My Economy','병력':'Strength','보유':'Stock','성':'Castles','순 골드':'Net Gold','일 수입 골드':'Daily Gold','일 수입 오드':'Daily Ode','일 수입':'Daily income','유지비':'Upkeep','시설':'Facilities','유닛':'Units','영웅':'Heroes','승률':'Win Rate','전투 기록':'Battle Record','최근 동향':'Recent Events','파편':'Fragments',
    '주둔 편성':'Garrison','유닛 고용 (오드 소모)':'Hire Units (costs Ode)','영웅 (술집)':'Heroes (Tavern)','회수':'Recall','주둔':'Station','한국어':'한국어'
  });
  for (const k of Object.keys(EX)) if (k.includes('\n')) { const a = k.split('\n'), b = EX[k].split('\n'); if (a.length === b.length) a.forEach((x, i) => { EX[x] = b[i]; }); }
  RX.unshift(
    [/^(.+?)의 깃발이 41개 성 모두에 펼쳐졌습니다$/, (m, a) => 'The banner of ' + tr(a) + ' flies over all 41 castles'],
    [/^(.+?)의 군대가 '(.+?)' 성을 공격했습니다\.$/, (m, a, b) => tr(a) + ' attacked ' + tr(b) + '.'],
    [/^아우데 (◆\d+)로 증원하면 막아낼 수 있습니다\.$/, 'Reinforcing with $1 Ode will hold them off.'],
    [/^증원 \((.+?)\)$/, 'Reinforce ($1)'],
    [/^음량 ?(\d+)$/, 'Volume $1'],
    [/^난이도: (.+)$/, (m, a) => 'Difficulty: ' + tr(a)],
    [/^행동력 (\d+\/\d+)$/, 'AP $1'],
    [/^성 (\d+\/\d+)$/, 'Castles $1'],
    [/^건설 (◈\d+)$/, 'Build $1'],
    [/^보유 (\d+)$/, 'Owned $1'],
    [/^HP (\d+) \/ 공 (\d+)$/, 'HP $1 / ATK $2'],
    [/\(로스터 (\d+)\)/, '(roster $1)'],
    [/^출전 분대 \((\d+)\/(\d+)\)$/, 'Squads ($1/$2)'],
    [/^(\d+)\. (.+?) → (.+)$/, (m, n, a, b) => n + '. ' + tr(a) + ' → ' + tr(b)],
    [/^파편 대륙$/, 'Fragment Continent']
  );
  RX.push([/^(.+?) 점령$/, '$1 captured'], [/(?<![가-힣]) 점령했습니다\./g, ' captured.'], [/^(.+?) ?\+ ?점령$/, '$1 captured'], [/이\(가\)|을\(를\)|은\(는\)|와\(과\)|로\(으로\)/g, ''], [/예상 전력: /g, 'Estimated strength: ']);
  Object.assign(EX, {'개발':'Develop'});
  const nmKeys = Object.keys(NM).sort((a, b) => b.length - a.length);
  const cache = new Map();
  function tr(s) {
    if (lang === 'ko' || typeof s !== 'string' || !HAN.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0], core = s.trim();
    let r;
    if (core.includes(' | ') && !EX[core]) { r = core.split(' | ').map(tr).join(' | '); }
    else if (EX[core] !== undefined) r = EX[core];
    else {
      r = core;
      for (const [re, rep] of RX) r = r.replace(re, rep);
      for (const k of nmKeys) if (r.includes(k)) r = r.split(k).join(NM[k]);
      // leftover particles right after translated names (의, 에게, 를/을, 은/는, 이/가)
      r = r.replace(/([A-Za-z\.\)]) ?(?:의|에게|에서|으로|에)(?= |$|[,.:|])/g, '$1').replace(/([A-Za-z\)])(?:을|를|은|는|이|가|도|와|과)(?= |$|[,.:|])/g, '$1');
      if (HAN.test(r) && EX[r] !== undefined) r = EX[r];
    }
    r = lead + r + trail;
    cache.set(s, r);
    if (HAN.test(r)) (window.__i18nMiss = window.__i18nMiss || new Set()).add(core);
    return r;
  }
  window.I18N = { lang, tr, EX, NM, RX };
  window.TR = tr;

  if (lang === 'ko') {
    document.title = GAME_TITLE.full('ko');
    const setup = () => {
      const b = document.createElement('button'); b.id = 'btn-lang'; b.textContent = 'EN';
      b.onclick = () => { try { localStorage.setItem('od-lang', 'en'); } catch (e) {} location.reload(); };
      document.body.appendChild(b);
    };
    if (document.body) setup(); else window.addEventListener('DOMContentLoaded', setup);
    return;
  }
  document.documentElement.lang = 'en';
  document.title = GAME_TITLE.full('en');
  /* canvas text */
  const P = CanvasRenderingContext2D.prototype;
  for (const fn of ['fillText', 'strokeText']) {
    const o = P[fn];
    P[fn] = function (t, ...a) { return o.call(this, typeof t === 'string' ? tr(t) : t, ...a); };
  }
  const om = P.measureText;
  P.measureText = function (t) { return om.call(this, typeof t === 'string' ? tr(t) : t); };
  /* DOM text + attributes */
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  function fix(node) {
    if (node.nodeType === 3) { const v = node.nodeValue; const pc = node.parentElement && node.parentElement.classList; if (pc && pc.contains('hud-label')) { const o = {'공격':'Attack','수비':'Defense','침공':'Raid','방어':'Defense'}[v.trim()]; if (o) { node.nodeValue = o; return; } } if (HAN.test(v)) { const t = tr(v); if (t !== v) node.nodeValue = t; } return; }
    if (node.nodeType !== 1) return;
    if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
    for (const a of ATTRS) if (node.hasAttribute(a)) { const v = node.getAttribute(a); if (HAN.test(v)) node.setAttribute(a, tr(v)); }
    for (const c of node.childNodes) fix(c);
  }
  function start() {
    fix(document.body);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'childList') m.addedNodes.forEach(fix);
        else if (m.type === 'characterData') fix(m.target);
        else if (m.type === 'attributes') fix(m.target);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    const b = document.createElement('button'); b.id = 'btn-lang'; b.textContent = '한국어';
    b.onclick = () => { try { localStorage.setItem('od-lang', 'ko'); } catch (e) {} location.reload(); };
    document.body.appendChild(b);
  }
  if (document.body) start(); else window.addEventListener('DOMContentLoaded', start);
})();

/* 언어 버튼은 사운드 버튼 옆에 실제 위치를 재서 붙인다 (라벨 길이/화면 모드와 무관하게 겹치지 않음) */
(function () {
  function place() {
    const l = document.getElementById('btn-lang'), s = document.getElementById('btn-sound');
    if (!l || !s) return;
    const r = s.getBoundingClientRect();
    if (!r.width) return;
    const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
    const lw = l.getBoundingClientRect().width || 60;
    if (r.left < W / 2) {                 // 왼쪽 위(모바일 맵): 사운드 버튼 오른쪽
      l.style.setProperty('left', Math.round(r.right + 6) + 'px', 'important');
      l.style.setProperty('right', 'auto', 'important');
      l.style.setProperty('top', Math.round(r.top) + 'px', 'important');
      l.style.setProperty('bottom', 'auto', 'important');
    } else {                              // 오른쪽 아래: 사운드 버튼 왼쪽
      l.style.setProperty('right', Math.round(W - r.left + 6) + 'px', 'important');
      l.style.setProperty('left', 'auto', 'important');
      l.style.setProperty('bottom', Math.round(H - r.bottom) + 'px', 'important');
      l.style.setProperty('top', 'auto', 'important');
    }
  }
  setInterval(place, 300);
  window.addEventListener('resize', place);
  document.addEventListener('DOMContentLoaded', place);
})();

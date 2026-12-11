# 컨퀘스트 오브 오드 (Conquest of Ode)

![컨퀘스트 오브 오드 타이틀](docs/title.jpg)

클래식 전략 디펜스에서 영감을 받은 웹 전략 게임입니다. 같은 대륙을 공유하는 [운명의 파편](https://github.com/sigco3111/fate-shards) 세계관과 연결됩니다. 시설을 짓고, 유닛과 영웅을 키워 41개 성을 점령하고 대륙을 통일하세요.

- **플레이:** https://sigco3111.github.io/od-defense/
- **Patch:** https://patch.gg/play/sigco3111/conquest-of-ode
- 한국어 / English 전환 지원 (오른쪽 아래 버튼)

## 목차

- [주요 기능](#주요-기능)
- [게임 시스템](#게임-시스템)
  - [경제: 하루 수입과 유지비](#경제-하루-수입과-유지비)
  - [전투와 성벽](#전투와-성벽)
  - [적 국가 AI와 전략 위임](#적-국가-ai와-전략-위임)
- [기술 노트](#기술-노트)
- [설치와 실행](#설치와-실행)
- [검증과 한계](#검증과-한계)
- [라이선스](#라이선스)
- [에셋 출처](#에셋-출처)

## 주요 기능

- 세계맵 41개 성: 아렌델 공화국 / 발하임 제국 / 세이르 연합 / 파편 괴물
- 점령, 시설 건설(오드 생산소, 시장, 공방 연구소, 훈련소, 성벽, 술집), 유닛 고용과 연구
- 3D 복셀 전장의 자동 전투. 오드를 써서 분대 단위로 출전, 성벽 파괴 + 수비군 전멸 시 점령
- 배틀 매크로(조건 + 행동 우선순위 최대 3개), 자동 편성, 위임 설정
- 영웅 영입과 영웅 스킬 컷인, 적국의 반격과 방어전(선택)
- 25개 유닛 클래스, 하루 단위 수입/유지비, 적 국가 AI(플레이어와 같은 구조)
- 한국어 / English, 폰과 PC 모두 지원. 저장은 브라우저 localStorage

## 스크린샷

| 세계맵 | 성 관리 |
| --- | --- |
| ![세계맵](docs/map.jpg) | ![성 관리](docs/castle.jpg) |

![3D 전투](docs/battle.jpg)

## 게임 시스템

아래 내용은 `js/state.js`, `js/battle.js`, `js/ai.js` 등의 실제 코드를 근거로 합니다.

### 경제: 하루 수입과 유지비

하루가 지날 때의 수입은 `State.dailyIncome`의 고정 공식입니다.

- 골드: 성마다 `30 + 시장 Lv × 60`
- 오드(◆): 성마다 `20 + 오드 생산소 Lv × 40`
- 유지비: 주둔 유닛 1기당 하루 2골드(위임 로직의 `upkeep` 계산에 사용).

성벽의 최대 내구도는 `300 + 성벽 Lv × 200`입니다(`wallMax`).

### 전투와 성벽

- 전투는 3D 복셀 전장의 자동 전투로, 유닛은 전장 진행 위치 `p`(0에서 1 사이)를 따라 전진하며 사거리 안의 적을 자동 공격합니다.
- 피해 함수 `hit`에 넘긴 값에 0.9 이상 1.1 미만의 무작위 배율과 `DMG_SCALE = 0.45`를 곱한 뒤 반올림하며, 피해 적용 시 최소 1입니다. 입력 피해 100, 무작위 배율 1이라면 45입니다. 수비군이 없는 성벽을 맞히면 이 값에 다시 2.5를 곱해 반올림하므로 113이 됩니다.
- 성벽(내구도 `dur`)은 수비군이 전멸한 동안에는 받는 피해가 ×2.5가 됩니다. 성벽 파괴와 수비군 전멸이 점령 조건입니다.
- 영웅 스킬(컷인 연출 포함)은 피해, 적군 감속, 아군 무적 같은 효과로 처리됩니다(`js/battle.js`의 영웅 스킬 분기).

### 적 국가 AI와 전략 위임

- 적 국가는 수입·유지비·시설 등 플레이어와 비슷한 운영 단계를 따르며 난이도에 따라 수입 보정이 붙습니다(`js/ai.js`): 국경성 판별(인접 성에 타국가가 있으면 국경), 공방 레벨에 따른 유닛 연구, 술집이 있으면 영웅 영입(보유 성 4개당 영웅 1명 한도, 치유 영웅 우선), 주둔·반격 편성.
- 플레이어의 전략 위임은 정책 성향(신중/보통/공격)에 따라 다릅니다(`delegateBasic`/`delegate` 계열): 침공 대응을 켰고 증원비가 오드의 60% 이하면 증원합니다. 시설 건설 전에는 `유지비 × 2 + 60`에 정책 배율을 곱한 금액을 남깁니다. 자동 고용은 편성 12기를 목표로 부족한 역할을 보충합니다. 공격은 별도 위임 설정을 켰을 때만 시도합니다.

## 기술 노트

- 순수 JavaScript + Canvas 2D(세계맵, 성 관리) + Three.js(3D 전투). 빌드 도구 없음.
- `js/i18n.js`: 한/영 전환과 게임 제목(`GAME_TITLE`)을 한곳에서 관리.
- `js/state.js`: 게임 상태와 하루 진행·경제, `js/battle.js` + `js/battle3d.js`: 전투 규칙과 3D 표현, `js/ai.js`: 적 국가 AI, `js/map.js`: 세계맵.
- 3D 전장은 od-lore의 디오라마 방식을 이어받은 복셀 구성이며, 대형 복셀 성은 코드로 메시를 생성합니다(자산 카탈로그에 복셀 3D 자산이 거의 없었기 때문).
- 저장은 localStorage(`State.save/load`)이며 로그는 최근 50건만 유지합니다.

## 설치와 실행

설치가 필요 없습니다. 위 플레이 링크에서 바로 실행됩니다. 로컬에서 보려면:

```bash
git clone https://github.com/sigco3111/od-defense.git
cd od-defense
python3 -m http.server 8080   # 아무 정적 서버면 됩니다
# 브라우저에서 http://localhost:8080 접속
```

보조 페이지: `candidates.html`(에셋 후보 선택 도구), `fieldsweep.html`, `thumbgen.html`은 개발용 도구입니다.

## 검증과 한계

- **문서에서 확인한 것**: 코드에서 확인한 전투·경제 규칙을 아래 실행 캡처와 구분해 설명합니다. 스크린샷은 세계맵·성 관리·3D 전투의 실제 화면입니다.
- **이번에 재검증하지 않은 것**: 실제 휴대폰 조작과 성능, Patch 배포 동작, 대륙 통일까지의 전체 플레이와 장기 밸런스. 스크린샷은 이 항목들을 통과했다는 증거가 아닙니다.

## 라이선스

소스 코드는 MIT 라이선스입니다 ([LICENSE](LICENSE)). 에셋은 각자의 라이선스를 따릅니다.

## 에셋 출처

- 스프라이트/배경/UI: 운명의 파편(fate-shards) 에셋 활용 (CC0 계열, CREDITS.md 참조)
- 추가 이펙트: pixelfx (MIT, patch-gg/pixelfx)

### 3D 전투 뷰 에셋 출처

- Three.js (MIT) — vendor/three
- 지형 PBR 텍스처(잔디/흙/자갈/돌): Poly Haven "Wild Fields 1648" (CC0, 경량화 0xInsiderhq) — assets3d/tex/pbr
- 테마 텍스처(설원/사막/용암/던전): rubberduck "50 free textures" (CC0) — assets3d/tex/themes
- 나무/풀/바위 모델: Kay Lousberg "KayKit Forest Nature Pack 1.0" (CC0) — assets3d/models/nature
- 결정/소품 OBJ: Quaternius "Cube World" (CC0) — assets3d/cubeworld
- 복셀 스프라이트시트: Kenney "Voxel Pack" (CC0) — assets3d/kenney-voxel
- 중세 소품 GLB: "Medieval Theme Voxels Asset Pack" (CC0) — assets3d/medieval
- 던전/거점 소품 GLB: zaddyfi "Voxel Dungeon Kit" Free Core (CC0) — assets3d/dungeon
- 라이선스 원문: assets3d/licenses/

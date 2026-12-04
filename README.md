# 컨퀘스트 오브 오드 (Conquest of Ode)

![컨퀘스트 오브 오드 타이틀](docs/title.jpg)

클래식 전략 디펜스에서 영감을 받은 웹 전략 게임입니다. 같은 대륙을 공유하는 '운명의 파편' 세계관과 연결됩니다. 시설을 짓고, 유닛과 영웅을 키워 41개 성을 점령하고 대륙을 통일하세요.

- **플레이:** https://sigco3111.github.io/od-defense/
- **Patch:** https://patch.gg/play/sigco3111/conquest-of-ode
- **저장소:** https://github.com/sigco3111/od-defense
- 한국어 / English 전환 지원 (오른쪽 아래 버튼)

## 스크린샷
| 세계맵 | 성 관리 |
| --- | --- |
| ![세계맵](docs/map.jpg) | ![성 관리](docs/castle.jpg) |

![3D 전투](docs/battle.jpg)

## 주요 기능
- 세계맵 41개 성: 아렌델 공화국 / 발하임 제국 / 세이르 연합 / 파편 괴물
- 점령, 시설 건설(오드 생산소, 시장, 공방 연구소, 훈련소, 성벽, 술집), 유닛 고용과 연구
- 3D 복셀 전장의 자동 전투. 오드를 써서 분대 단위로 출전, 성벽 파괴 + 수비군 전멸 시 점령
- 배틀 매크로(조건 + 행동 우선순위 최대 3개), 자동 편성, 위임 설정
- 영웅 영입과 영웅 스킬 컷인, 적국의 반격과 방어전(선택)
- 25개 유닛 클래스, 하루 단위 수입/유지비, 적 국가 AI(플레이어와 같은 구조)
- 한국어 / English, 폰과 PC 모두 지원. 저장은 브라우저 localStorage

## 설치와 실행
설치가 필요 없습니다. 위 플레이 링크에서 바로 실행됩니다. 로컬에서 보려면:

```bash
git clone https://github.com/sigco3111/od-defense.git
cd od-defense
python3 -m http.server 8080   # 아무 정적 서버면 됩니다
# 브라우저에서 http://localhost:8080 접속
```

## 기술 메모
- 순수 JavaScript + Canvas 2D(세계맵, 성 관리) + Three.js(3D 전투). 빌드 도구 없음
- `js/i18n.js`: 한/영 전환과 게임 제목(`GAME_TITLE`)을 한곳에서 관리
- `js/state.js`: 게임 상태와 하루 진행, `js/battle.js`: 전투, `js/ai.js`: 적 국가 AI
- 장기 밸런스는 아직 충분히 검증되지 않았습니다

## 라이선스
소스 코드는 MIT 라이선스입니다 (LICENSE).

## 에셋 출처
- 스프라이트/배경/UI: 운명의 파편(fate-shards) 에셋 활용 (CC0 계열, CREDITS.md 참조)
- 추가 이팩트: pixelfx (MIT, patch-gg/pixelfx)

## 3D 전투 뷰 에셋 출처
- Three.js (MIT) — vendor/three
- 지형 PBR 텍스처(잔디/흙/자갈/돌): Poly Haven "Wild Fields 1648" (CC0, 경량화 0xInsiderhq) — assets3d/tex/pbr
- 테마 텍스처(설원/사막/용암/던전): rubberduck "50 free textures" (CC0) — assets3d/tex/themes
- 나무/풀/바위 모델: Kay Lousberg "KayKit Forest Nature Pack 1.0" (CC0) — assets3d/models/nature
- 결정/소품 OBJ: Quaternius "Cube World" (CC0) — assets3d/cubeworld
- 복셀 스프라이트시트: Kenney "Voxel Pack" (CC0) — assets3d/kenney-voxel
- 중세 소품 GLB: "Medieval Theme Voxels Asset Pack" (CC0) — assets3d/medieval
- 던전/거점 소품 GLB: zaddyfi "Voxel Dungeon Kit" Free Core (CC0) — assets3d/dungeon
- 라이선스 원문: assets3d/licenses/

전체 목록은 [CREDITS.md](CREDITS.md) 참조.

# 오드 디펜스: 파편 전쟁

Defense of Fortune 2 오마주 웹 전략 게임. 같은 대륙을 공유하는 '운명의 파편' 세계관과 연결됩니다.

**플레이:** https://sigco3111.github.io/od-defense/

## 현재 상태 (v1)
- 세계맵 41개 성 (아렌델 공화국 / 발하임 제국 / 세이르 연합 / 파편 괴물), 성 데이터로 확장 예정 (달성 41개)
- 핵심 루프: 점령 → 시설 건설(오드 생산소/시장/공방 연구소/훈련소/성벽) → 유닛 고용 → 공성전
- 횡스크롤 자동 전투: 오드 소모 소환, 성벽 파괴 + 수비군 전멸 시 점령
- 배틀 매크로: 조건(가장 가까운/가장 먼/체력 낮은 적, 성벽, 아군 HP)+행동(기본 공격/스킬/대기) 우선순위 규칙 최대 3개 + 자동 설정, 자동 편성
- 25개 유닛 클래스 (연구로 단계 해금), 하루 종료 시 수입/보급/적 반격
- 저장: localStorage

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

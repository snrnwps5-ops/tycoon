# 외부에서 가져온 스킬·에이전트 (2026-12-02)

| 이름 | 출처 | 라이선스 | 이 게임에서 쓰는 곳 |
|---|---|---|---|
| skills/impeccable | github.com/pbakaus/impeccable (plugin/skills/impeccable, v4.13.0) | Apache-2.0 | 허브·상점·채용 카드 등 HTML UI 점검(audit/critique/polish). `scripts/`(바이너리 자동 다운로드 런처)는 뺐다 → SKILL.md의 "Launcher unavailable" 절차로 동작 |
| skills/click-path-audit | github.com/affaan-m/ECC | MIT | 버튼마다 상태 변화 끝까지 추적(영업 시작·채용·층 공사·무료 상자 등 서로 상태를 덮어쓰는 버그) |
| skills/make-interfaces-feel-better | github.com/affaan-m/ECC | MIT | 여백·글자·그림자·터치 영역 등 UI 마감 체크리스트 |
| skills/browser-qa | github.com/affaan-m/ECC | MIT | 배포 후 실주소 스모크 점검(콘솔 오류·화면 캡처) |
| agents/silent-failure-hunter.md | github.com/affaan-m/ECC | MIT | `try{}catch(_){}`로 삼켜지는 오류 찾기 |

규칙: 이 파일들은 CLAUDE.md의 작업 규칙(tech.html만 수정, r128 고정, 375×667 캡처, 배포는 사용자 승인)보다 우선하지 않는다.

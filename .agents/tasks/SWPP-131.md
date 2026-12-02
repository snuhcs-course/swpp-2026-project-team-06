## SWPP-131 AGENTS.md: PR 텍스트에 다른 이슈 키를 쓰지 않기(Linear가 머지 때 닫음)

- 이슈: [SWPP-131](https://linear.app/sswp6/issue/SWPP-131)
- 브랜치: `zahra/swpp-131-pr-other-issue-keys`
- 상태: 완료 (12/02 작성자 본인 리뷰 뒤 머지 큐)

### 목표
PR 텍스트에 적은 다른 이슈가 머지 때 Linear에서 몰래 닫히는 일을 막는다.

### 범위 (수정 허용 경로)
- `AGENTS.md`(‘브랜치·커밋·PR’ 한 줄), `.agents/skills/pr-context/SKILL.md`(규칙 한 줄), `.agents/tasks/SWPP-131.md`

### 비범위 (건드리지 않음)
- CI 검사(figma-line·spec-check)·Linear 설정

### 결정 사항
- 12/02 규칙: PR 제목·브랜치·본문·커밋에는 그 PR의 이슈 키만. 다른 이슈는 키 없이 제목·링크 또는 Linear Related. 머지 뒤 언급한 이슈 상태 확인
- 12/02 예외: CI figma-line이 `Figma: 후속 — <키>`를 요구하므로 이 줄만 키를 쓴다(같은 날 Backlog 상태 후속 이슈는 다섯 PR에 적혔어도 닫히지 않았지만, 상태에 기대지 않고 머지 뒤 확인)
- 12/02 규칙은 한 줄씩만(팀 규칙은 짧게)

### 작업
- [x] AGENTS.md 한 줄, pr-context 한 줄
- [x] check-collaboration OK, make test-ci 통과(22 + 28)
- [x] 사람 리뷰(고위험 경로)

### 완료 조건
- [x] 이슈 SWPP-131의 완료 조건
- [x] 리뷰 후 main 머지

### 기록
- 12/02 같은 날 머지된 PR 6개가 언급한 다른 이슈를 점검: 잘못 닫힌 것은 1개(Todo 상태였음), Backlog 후속 이슈 1개는 열린 채, 나머지는 자기 PR로 닫혔거나 예전에 닫힌 것
- 12/02 작성자 본인이 바뀐 줄을 읽고 승인(Human 0.5h)


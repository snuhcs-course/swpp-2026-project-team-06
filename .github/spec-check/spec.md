# Spec-to-code check

## 기준과 범위

- 요구사항: [DEV-40](https://linear.app/sswp6/issue/DEV-40), 설계: [SWPP-90](https://linear.app/sswp6/issue/SWPP-90).
- 기존 `.github/pull_request_template.md`의 Spec ↔ Code 표와 사람 확인란을 사용한다. 제품 FEAT/AC를 새로 정의하지 않는다.
- 제품 AI 어댑터와 분리한 CI 전용 읽기·보고 클라이언트다. 제품 코드, 키, 기존 CI를 변경하지 않는다.
- 2026-10-16 사용자 승인: DEV-40은 기본 비활성 기반 구현을 먼저 머지한다. API 소유권/설정·genuine 모델 증거·finding resolution은 [DEV-55](https://linear.app/sswp6/issue/DEV-55)의 완료 조건이다. 기본 비활성 및 사람의 core PR 승인을 유지한다.

## 구현 결정

| 항목 | 결정 |
| --- | --- |
| 실행 | main 대상 pull_request. fork/봇·draft 제외. 실제 모델 job은 ready PR에서 자동 실행(2026-11-03 DEV-196; 2026-10-18~11-03은 DEV-55로 환경 승인자 필수였음). 같은 PR의 이전 실행은 취소 |
| 활성화 | repository variable SPEC_CHECK_ENABLED=true일 때만 live job 실행. 기본은 SKIPPED이며 PASS를 뜻하지 않음 |
| 실행/검토 revision | checker는 고정 GitHub test-merge SHA에서 실행하여 오래된 feature branch도 지원. 검토 파일은 captured PR head/base에서 읽고 runner SHA를 따로 보고 |
| 권한 | contents/pull-requests read. 자동 코멘트·수정·승인·머지 없음 |
| 입력 | 고정한 base/head/merge-base, PR 본문 digest. 2026-10-23(DEV-81) 파일 전문 대신 diff(lock·스냅샷·바이너리·`docs/wiki` 제외) + 작업 기록(2026-11-04 DEV-219부터 이슈 파일 `<폴더>/tasks/DEV-xx.md` 전체, 옛 형식은 tasks.md 이슈 섹션이며 같은 폴더에 이슈 파일이 있으면 그 파일) + FEAT·rules의 PR이 적은 AC·R·M ID 항목 + 폴더 spec.md 결정 행 + 표 앵커 절. `files`·`previous_files`·`target_changes`는 보내지 않고 `changed_files` 메타만 |
| 범위 | PR 표의 명시적 repo 경로. 빠진 변경·문맥·상충 기준은 INCOMPLETE. 필요하면 표의 기존 셀에 backtick 경로(와 `#앵커`)·AC/R/M ID를 추가. 결정론 검사(표 매핑, 안 적힌 변경 파일, 비밀값, 민감 경로)는 DEV-81 뒤에도 그대로 |
| 호출 | Python 표준 라이브러리의 Claude Messages API. 전용 SPEC_CHECK_API_KEY와 명시적 SPEC_CHECK_MODEL. fallback 없음 |
| 출력 형식 (DEV-253) | provider `output_config.format`의 `json_schema`로 기존 다섯 report 필드와 모든 nested object를 엄격히 제한한다. [공식 문서](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) 기준 모델 지원·형식만 사용한다. 스키마는 구문 제약이며 기존 독립 validate의 인용/줄/범위/coverage/의미 검사를 대체하지 않는다. malformed JSON·refusal·truncation·HTTP 오류는 INCOMPLETE이고 JSON repair·모델 fallback 없음 |
| 결과 | PASS/NO_FINDINGS/MISMATCH/INCOMPLETE/SKIPPED. NO_FINDINGS(2026-11-03 DEV-197)는 모델이 INCOMPLETE를 냈지만 finding이 0건인 경우로 exit 0(초록). 오류 경로의 INCOMPLETE는 그대로 exit 2. 인용·줄 번호를 확인할 수 없는 finding은 리뷰 실패가 아니라 버리고 summary에 적는다(2026-11-04 DEV-211): 검증된 finding이 없으면 INCOMPLETE→NO_FINDINGS, 남으면 MISMATCH 유지, PASS에 붙은 finding은 INCOMPLETE. 근거 위치·인용·변경 파일 coverage 검증(DEV-81: requirement는 보낸 발췌 segment의 원본 줄, code는 diff 새 쪽 줄 번호, `reviewed_files`는 documents ∪ diff 경로. 2026-12-02 DEV-554: 내용 없이 목록만 보낸 `excluded_paths`(docs/wiki 등)·`reference_paths`를 적어도 범위 밖으로 보지 않지만 coverage로 치지 않고, 그 밖의 경로는 INCOMPLETE 메시지에 이름을 적는다(앞 5개, 경로당 120자)). 오류를 PASS로 바꾸지 않음. 모델이 보이지 않는 문맥은 `missing_context`에 `UNVERIFIED:`로 적어 PASS를 막는다(prompt `dev81-v2`). 2026-10-18(DEV-79) 응답의 thinking/redacted_thinking 블록은 무시하고 text만 사용, 그 외 블록 타입은 INCOMPLETE |
| 제한 | 입력 1024 KiB(2026-11-03 DEV-197, 그 전 256 KiB), 출력 16000 tokens(thinking 포함), 요청 90초(GitHub API 20초), transient 오류 retry 1회, job 5분. 2026-10-18(DEV-79) 60 KiB·4096에서 상향, retry와 API 호출을 합쳐 job 5분 안 |
| 보고 | Markdown job summary + JSON/Markdown artifact 7일. 보고서와 사람 판단을 PR에 남김 |
| 증거 | mock 기반 계약 검증과 genuine API 데모를 구분. 모델 접근·사람 검토가 없으면 완료 처리하지 않음 |

변경된 스펙의 이전 내용은 diff의 지운 줄로 보인다(이전 버전 전문·base 변경본은 DEV-81부터 보내지 않음). 기준 충돌은 사람이 해소한다. head SHA나 PR 본문이 바뀌면 기존 결과를 최신 증거로 쓰지 않는다.

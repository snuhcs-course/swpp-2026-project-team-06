# source_analysis

## I3 오프라인 평가 구현 (DEV-172)

FEAT-03/04/07 · AC-SRC-1/2/3/5/6/8. 평가 계약은 `docs/spec/validation/source-corpus-i3-v1.md`, 입력/gold 해시 잠금은 같은 이름 JSON을 따른다. 작업 기록은 이 폴더 `tasks.md`다.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-10-31 | `corpus_score.py`는 제공자/DB 없이 저장된 run만 채점하고 manifest 바이트 SHA를 CLI에서 강제한다 | 무단 실호출/결과에 맞춘 gold 변경 방지 | AC-SRC-2/6 |
| 2026-10-31 | 원래 gold는 값·구절 해시/위치로 고정하고 미연결 위치는 BLOCKED로 남긴다 | 비공개 원문을 git에 복사하지 않으면서 기준 보존 | AC-SRC-2/6 |
| 2026-10-31 | split 전체·Counter 일대일 TP·필드×형식 집계·exact 주 점수/normalized 진단 | 실패/거절/누락/중복과 대상 혼동을 숨기지 않음 | AC-SRC-1/3/5/8 |
| 2026-10-31 | 후보별 원본 대조 중요 사실 감사는 별도 입력, 누락은 BLOCKED·무근거는 FAIL | 자동 금지 필드0건을 사실 정확성으로 오인하지 않음 | AC-SRC-3 |
| 2026-10-31 | I2 split은 이력으로 보존, 현재 split은 development, 독립 holdout=[]/BLOCKED | 전체 사례의 개발 노출 확인; 신규 승인 자료 없음 | AC-SRC-2 |
| 2026-11-01 | DEV-152 95%는 text·image(image+long_image)·PDF 3그룹, 개별 이미지/PDF origin은 진단 | 공용 I3 프로토콜과 동일한 분모 유지 | AC-SRC-2/6 |
| 2026-11-01 | gold span만 감사에서 참조, 적용 페이지 감사는 오프라인 BLOCKED | gold 누락을 PASS로 해석하지 않고 적용 증거 없는 readiness 주장 방지 | AC-SRC-3/6 |
| 2026-11-01 | 모든 actual 후보의 근거율을 전체·text/image/PDF별 집계, categories=[]도 gold 근거 필수 | DEV-152 승인 사실 근거100%를 측정; 누락은 BLOCKED, 확인된 무근거는 FAIL | AC-SRC-2/3 |
| 2026-11-01 | 분모0 지표는 null/N/A와 이유를 보고, 정의된 실패 없이 판정 불가하면 BLOCKED | 미정의를0% 실패로 오인하지 않음 | AC-SRC-2/5 |
| 2026-11-01 | 범위의 단위 공백은 동일하게 정규화하되 -/~와 숫자 쉼표 공백은 보존 | 서로 다른 사실을 정규화로 합치지 않음 | AC-SRC-3 |

## I3 최종 문장 평가 구현 (DEV-187)

FEAT-03/04/07 · AC-SRC-1/2/3/5/6/8, AC-03-2. 제품 평가 계약은 `docs/spec/validation/source-final-gold-format.md`다.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-01 | `final_score.py`는 Gold/Run의 엄격한 구조 검증과 DB/제공자 없는 CLI·import API를 제공한다 | stage-1 필드 scorer와 stage-2 문장 평가 분리 | AC-SRC-2/3 |
| 2026-11-01 | normalize를 재사용한 section별 mustContain recall·critical recall·오배치, regex 금지·안전 원문 토큰 차집합 | 정돈된 문장과 중요 사실 보존을 결정적으로 비교 | AC-SRC-3/6 |
| 2026-11-01 | 출력에는 ID·형식·해시·카운트만, 오류도 상세를 가린다 | 로컬 holdout 문장·PII·경로 유출 방지 | AC-SRC-6 |
| 2026-11-01 | 평가에서만 name→intro/historicalSales→farm 추가, 사진 전용 모듈 제외 | 제품 SECTION_MODULES 변경 없이 final-text 표 적용 | AC-SRC-1/3 |
| 2026-11-01 | 실패 run은 recall all-miss, 남은 출력은 안전성 감사; precision은 토큰/원문/해시 결합 사람 판단의 proxy | 분모와 진단 한계를 숨기지 않음 | AC-SRC-2/5 |
| 2026-11-01 | final 전용 normalize_final은 count+조사/어미·천 단위 쉼표를 양쪽 입력에 적용, NUMBER_RE는 단위 뒤 영문 경계 검사 | stage-1 동결을 유지하며 recall/unsupported 불일치 방지 | AC-SRC-2/3 |
| 2026-11-01 | gold는 raw verbatim과 contains 모두 검증, where 선택; platform/health는 FORBIDDEN_WORDS 한 상수로 검출 | gold 자기 불일치 거절 및 DEV-186 규칙9~12 동기화 | AC-SRC-2/6 |
| 2026-11-01 | local run gold 리스트는 고정 파일 SHA와 holdout lock 대조 뒤 검증, format은 source 봉투에서 주입하되 레포 holdout lock·dev manifest의 `{id, format}`과 같아야 한다 | private gold를 repo에 저장하지 않고 변경 감지 | AC-SRC-2/6 |
| 2026-11-01 | gold 문장에 health·platform 금지어나 같은 source 금지 구절이 있으면 거절 | 채점기 판정과 gold 검증을 일치 | AC-SRC-6 |
| 2026-11-01 | caseType=contract/extraction·byCaseType 및 개수 제공, 전체 gate/분모 유지 | 빈 gold 계약 사례와 추출 점수 구분 | AC-SRC-2/5 |

## 현재 배포·구현 계약 (DEV-90, 2026-10-19)

운영 API와 독립 `farmclub-source-worker`가 활성화되어 있다. `docs/spec/source-integration.md`의 현재 운영 상태와 `server/README.md`를 따른다. 기존 배포 보류는 과거 이력이다. 이미지·긴 이미지·PDF 운영 분석/비공개 반영3/3, 생산자 UI 저장·재접속·반영 및 격리 DB 브라우저17개를 검증했다. 일반 정확도·실제 농가 인수는 미완료이며 DEV-58은 In Progress다. 기본 정보 저장 직후 업로드 경합은 DEV-92에 남아 있다.

API 이미지에는 OCR 의존성을 추가하지 않는다. `Dockerfile.worker`는 고정 RapidOCR/ONNX와 checksum 모델을 빌드 시 설치하고 시작 시 migration head·모델 무결성을 검사한다. 같은 private R2/DB를 참조하며 Run/비용 원장/기존 $5 한도는 유지한다. parser/prompt는 source-parser-v3/source-v6-candidate-validation이다.

현재 제품 동작은 `docs/spec/source-editor.md`가 아래 구현 이력의 개인정보 검토·카드 스위치 설명보다 우선한다. 새 자료는 업로드 전 개인정보 제거 안내 후 승인 대기 없이 분석하며, 명시적 적용으로 상품 상세를 갱신한다. 아래 날짜별 기록은 당시 결정과 검증 이력이다.

FEAT-03/04/07 · M-10~13/M-18 · AC-SRC-1~8. 제품 기준: docs/spec/source-analysis.md.

비공개 원본·분석 작업·출처 후보·생산자 검토·18개 요소 상세 초안을 소유한다. 명시적 반영에서 Product.moduleDetail/대표사진을 갱신하며 가격·재고·공개 상태·주문은 변경하지 않는다. 외부 모델 호출은 app/ai/source_analysis.py·source_ocr.py 어댑터를 사용한다.

PostgreSQL 작업 테이블과 독립 worker를 사용한다. 농가 소유권·revision·멱등 키를 검사하며 재분석은 확인한 값을 덮어쓰지 않는다. Mock은 명시적 fixture만 처리하고 실제 API 실패를 대체하지 않는다. 새 자료는 업로더가 개인정보를 제거한 뒤 분석에 전송하며 이전 가림본·버전 보호는 유지한다.

## DEV-56/57/58 integration

Current contract: docs/spec/source-integration.md, AC-SRC-1~10. SourceWorkspace uses the sourceAnalysis client and shared ModuleStory renderer. Product moduleDetail is separate from legacy detailContent. OpenRouter Gemini and persistent budget accounting are source-analysis-only.


## DEV-58 전처리·근거 구현 결정

- RapidOCR3.10.0/ONNX Runtime1.31.0 + PP-OCRv5 mobile 한국어. `ocr-manifest.json`의 URL·SHA를 명시적 설치 명령으로 배치한다. 런타임은 manifest 및 모든 파일을 검증하고 다운로드하지 않는다. 설치 명령은 GitHub Release `ocr-models-v3.10.0`의 무수정 Apache-2.0 사본을 먼저 받고, 실패하거나 해시가 다르면 manifest의 ModelScope URL로 넘어간다. manifest 파일과 그 해시(`SOURCE_OCR_MODEL_SHA256`)는 바꾸지 않는다(DEV-189). Paddle 런타임이나 옛 모델 형식으로의 자동 fallback은 없다.
- 방향 감지 후 두 방향의 텍스트 점수를 비교한다. 긴 이미지는 최대 너비2800, 높이960/겹침128 스트립으로 인식하고 동일 위치의 중복을 제거한다. PDF 원문은 crop/회전을 반영한 문자 좌표를 사용하며 원문과 겹치는 OCR을 버린다. 낮은 신뢰도 영역은 가리고 실제 전송 전 생산자 검토를 유지한다.
- `source-parser-v2`와 Asset.preprocess_version(migration0010; main 0008 뒤 0009 통합 스키마)으로 재사용을 통제한다. 이전 전처리 결과의 재분석은 revision·후보·가림 승인을 무효화한다. 이미 큐에 들어간 구버전 자료도 PARSER_CHANGED로 차단한다. 엔진/좌표/모델 변경 시 이 버전을 갱신한다.
- source-v4 프롬프트는 구성/농장 소개와 불확실한 조건을 보존하고, 의미 문장·라벨 목록 단위 묶음과 구체 필드 우선순위·응답 전 누락 검사를 적용한다. 인용은 공백 배치만 정규화해 원문 오프셋으로 복원하며 숫자·문자·구두점 변경은 허용하지 않는다. 진단 사유는 비공개 평가에만 저장한다.
- 평가 도구는 고정 SHA 원문 manifest와 정답을 받는다. 실패·빈 결과를 분모에서 빼지 않으며 이미지/PDF도 형식별95% 게이트에 포함한다. 실제 공개자료 평가와 실제 농가 인수는 별개다. 현재 실제 시각 자료 정확도는 기준 미달이며 상세 결과는 docs/spec/validation/source-visual-2026-10-16.json을 따른다.

## DEV-58 모델 상향 (2026-10-17)

- 기본 모델은 `google/gemini-3-flash-preview`, 추론 수준은 `minimal`이며 반환에서 추론 텍스트는 제외한다. 출력 상한4096토큰에 추론 토큰도 포함한다.
- `core.config.SOURCE_OPENROUTER_PRICES`를 설정 허용목록·제공자 단가 상한·비용 예약에 공유한다. Flash 입력/출력은100만토큰당 $0.50/$3.00, Lite는 $0.25/$1.50이다. Lite는 명시적 비교용 선택이며 자동 fallback은 없다.
- 예약은 Run에 저장한 모델로 계산하며 평가 CLI도 설정 모델로 호출하고 같은 모델명을 보고서에 기록한다. $1/$5 한도와 미정산 예약은 유지한다. OCR/프롬프트/정답은 모델 비교 중 바꾸지 않는다.


### Sol comparison (2026-10-17)

Sol은 명시적 비교 선택(`openai/gpt-6.1-sol`, low 추론)으로 허용한다. 기본 Flash 및 자동 fallback 비활성은 유지한다. 동일 가격표에서 $2/$10 상한과 예약을 적용하며 평가 진단에 usage/requestId를 비공개 저장한다.

### 추출 묶음·분류·누락 점검 (2026-10-17)

- 라벨 목록의 줄바꿈은 한 composition으로, 독립 보관 문장은 각각 storage로 유지한다. 선별/검사 절차는 productionProcess, 명시 인증은 qualityEvidence이며 맛·사용 제안의 필드 우선순위를 정의한다. 값은 원문 사실·조건을 유지하고 근거 span은 그대로 검증한다.
- Run의 기본 prompt_version과 전송 전 worker 검증은 어댑터 PROMPT_VERSION을 공유한다. 이전 프롬프트 성공 결과는 재사용하지 않고 구버전 대기 작업은 PROMPT_CHANGED로 실패한다. 기존 검토 값은 덮어쓰지 않으며 새 분석/명시적 재시도로 갱신한다. DB 스키마는 변경하지 않는다.
- coverage.audit_coverage는 비공개 평가용 진단이다. 실제 candidate value를 해당 후보가 인용한 span과 비교해 미반영 문구를 표시한다. 긴 인용 자체를 완전성으로 인정하지 않으며 가림 span은 제외한다. 제목/중복/표현 차이는 오탐 가능하므로 자동 보완·모델 재호출·완료 판정에 사용하지 않는다.
- 저장된 Gemini OCR6건으로 추출만 비교한 결과는 docs/spec/validation/source-extraction-v4-2026-10-17.json에 기록한다. 운영 OCR은 아직 RapidOCR이며 OCR 실험 결과를 운영 반영으로 간주하지 않는다.

## DEV-58 채택 버전의 실제 OCR 연결 (2026-10-17)

사용자가 동일 Gemini OCR6건+source-v4의 정확일치 P/R85.71%를 채택했다. 과거95% 기준은 개선 목표이며 이번 PR의 강제 머지 조건에서 제외한다. 이는 OCR 문자 정확도나 독립 자료 성능이 아니며 독립 검증/실제 농가 인수를 완료로 간주하지 않는다.

- OpenRouter 이미지/PDF는 로컬 RapidOCR로 방향·가림 위치를 준비하고 생산자 승인 후 가림 이미지 전체를 Gemini 3 Flash Preview OCR(minimal/2048 tokens)로 읽는다. JPEG85/비중첩 최대960px 조각과 조용한 행 경계를 사용하며, 원래 실험의 수동 분할 위치와는 다르다. 이후 source-v4 추출 문구를 그대로 사용한다. 텍스트/mock/OpenAI는 기존 경로이며 원본 상품 사진은 분석하지 않는다.
- 파이프라인 버전 source-v5-gemini-ocr로 기존 결과 재사용을 차단한다. OCR과 추출 각각 영속 예약/정산하고 실패·취소 뒤에도 비용을 보존한다. 요청 사이마다 가림 승인/revision/lease를 확인한다. 불확실한 호출 및 부분 OCR 뒤 자동 재시도는 없고 생산자의 명시적 재시도만 허용한다. 자동 고가 fallback 없음.
- 정확한 OCR 근거는 비공개 Item.pages.ocrSpans에 저장한다. 기존 개인정보 검토 좌표는 덮어쓰지 않으며 OCR 결과의 개인정보/판독불가 줄은 제외한다. 근거 인용/수치 검증과 생산자 승인 후 저장·적용은 유지한다. OCR transcript는 읽힌 후보 근거이지 원본 사실을 인증하지 않는다.
- 제품 연결은 실제 DB+고정 제공자 응답 회귀267개와 로컬 실호출 UI 흐름1건으로 검증했다. 긴 이미지의 OCR6회+추출1회는28.364초/$0.011443이며 가림 준비3.578초와 사람 검토 시간은 별도다. 업로드→가림→검토/설정→저장→명시적 적용→공개 본문 일치를 확인했다. 기존 승인·공개 상품의 상세 수정이며 신규 상품 승인 검증이나 새로운 정확도 평가가 아니다. 상세 메타데이터는 docs/spec/validation/source-gemini-production-2026-10-17.json에 기록한다. PR 머지 전 사용자가 업로드→가림→검토/설정→미리보기→저장→공개 흐름을 직접 확인한다.

### 상품별 판매페이지 수정 (DEV-58, 2026-10-17)
- (DEV-346부터 `판매페이지 수정`은 composer로 연다. 이 절의 비공개 수정본 편집기는 composer로 옮기지 못한 페이지·예전 앱·자료 분석이 꺼진 서버의 대체 경로다. 동작은 `docs/spec/source-integration.md` 'DEV-346' 절.)
- 상품 목록의 `판매페이지 수정`은 해당 상품의 비공개 수정본을 연다. 없으면 현재 `moduleDetail` 또는 `detailContent`를 사진 URI/문구 그대로 보존하여 시작한다. 원본 자료가 없어도 수정할 수 있다.
- `수정본 저장`은 공개 내용을 변경하지 않는다. `상품에 반영` 확인 후에만 상품 상세가 변경된다. 판매 중인 상품은 구매자 페이지에 즉시 반영되며, 초안/심사 상태는 바꾸지 않는다.
- 상품 버전이 바뀌면 적용을 거절한다. 수정본을 자동 폐기하지 않고, 사용자가 명시적으로 현재 상품 불러오기를 선택해야 폐기한다. 저장하지 않은 입력에는 이탈 확인을 표시한다.
- 새 상품은 상품+연결 자료 작업을 한 트랜잭션으로 생성한다. 멱등 키 재시도로 응답 유실 시 중복 생성하지 않는다.
- API: POST `/api/source-analysis/product-workspaces` (선택 productId), PUT `/{productId}` (version/snapshot), POST `/{productId}/apply` (version). 초기화는 POST의 discardChanges/version으로 명시한다. 승인 농가 소유권·상품/수정본 버전·사진 소유 참조를 검증한다.
- 생산자 4탭은 유지한다. 공통 좌우20px/카드16px/카드반경16px/터치48px 규격을 사용한다. AI 채팅 기능은 이번 변경 범위에서 제외한다.


### 판매페이지 수정 = composer (DEV-346, 구현 결정)
| 결정 | 내용 |
| -- | -- |
| 열기 | `POST /product-workspaces {productId, composer: true}`만 옮기기를 한다(`workspace.composer_view`). 응답 `composer`(열 수 있음), `composerBlocked: "LEGACY_REVISION"`(기존 편집기 수정본이 composer 작업과 겹침), `composerNotice: "PAGE_REPLACED"`·`"PAGE_AND_AI_REPLACED"`. `composer` 없는 호출은 예전 응답 그대로. |
| 참조 사진 | 예전 페이지 사진은 복사하지 않고 `source_assets` 행(`original_photo`, `PREPARED`, `storage_key=""`, 쪽 없음, `product_photo={uri, alt}`)으로 가리킨다. 분석·연결 바꾸기에서 빠지고 바이트·쪽 API는 404, worker 정리는 저장소 삭제를 건너뛴다. 반영은 주소 그대로(`/api/source-media/`는 그 상품 `PublicPhoto`만). |
| 지문 | `source_product_workspaces.page_source`(이야기 모듈→블록→설명 sha256)·`page_draft_id`(맞춘 초안)를 옮길 때·workspace 자기 batch 반영 때 기록한다. 다르면 다시 옮기고(진행 중 분석은 페이지가 칸에 들어갈 때만 취소), 판매 중 등 상품의 자기 batch 반영은 409 `PAGE_CHANGED`. composer 작업 = 맞춘 초안보다 새고 내용이 다른 초안. |
| 옮기기 | `save_drafts(migrated=True)`는 금액·효능 검사를 건너뛴다(공개된 문구 보존). 칸 3,000자·사진 30장·batch 자료 30개를 넘으면 옮기지 않는다(`composer:false`). |
| 판매 중 등 상품 | composer는 상세만 고친다: 기본 정보(품종·예상 당도)는 열 때 상품 값으로 맞추고, 자기 batch 반영은 `product.photos`를 바꾸지 않는다. 판매 전·2탭 자료 작업 반영은 예전대로. |
| 마이그레이션 | 0033: 위 컬럼 세 개. downgrade는 참조 행을 `DELETED`로 먼저 바꾼다. |

### DEV-58 통합 편집
AC-SRC-11: review.editorFields 자동 채움 제안, PUT /batches/:bid/editor 원자 저장. 자동 제안은 UNREVIEWED/EXTRACTED로 보존하며 개별 확정 없이 유효한 ON 항목만 previewModules에 포함한다. 기존 API와 저장 데이터는 유지한다. OFF 내용은 복원 가능하며 오래된 OFF 근거는 공개 검증에서 제외한다. UI는 자료/상세 편집 2탭, 카드별 스위치/직접 편집/접히는 원문.

## DEV-58 공개자료 후속 안정화
- 승인 계획: 후보별 엄격 검증, 유효 후보 보존, PARTIAL 상태와 공개 개수/비공개 진단 분리. 전부 거절은 실패이며 자동 재호출하지 않는다.
- 단어 자체가 아닌 개인정보 항목 문맥을 기준으로 가림 처리한다. 자료 연락처는 상품 문의에 자동 반영하지 않으며 직접 편집과 분리한다.
- 처리 버전 변경 시 이전 결과 재사용을 차단한다. 명시적 재시도 결과가 이전 자동 후보를 대체해도 확정된 생산자 편집은 보존한다.

### DEV-84 사용 여부 조회
`SOURCE_ANALYSIS_ENABLED`가 꺼지면 `/api/source-analysis/**`는 모두 404다(`enabled()` 게이트). 앱이 이것을 "상품 없음" 404와 구분하도록 게이트 밖 `config_router`의 `GET /api/source-analysis/config`가 `{ enabled }`를 200으로 돌려준다(인증 불필요, 카카오 config 선례). 운영은 배포 보류로 꺼져 있고 생산자 앱은 이때 기존 문구/직접 입력·상세 편집을 쓴다.

## DEV-186 대상별 두 단계 상세 문구

FEAT-03/04/07 · AC-SRC-1/2/3/5/6/7/10/11. 제품 계약은 `docs/spec/source-analysis.md` DEV-186 절이다.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-01 | `refresh_runs`는 전처리·추출 성공(검증 거절로 유효 후보가 남은 EXTRACT PARTIAL 포함) 및 후보 집합 변경 후 대상별 REFINE Item을 생성하고 worker가 lease 기반 처리 | 완료·재접속·중복/불확실 전송을 기존 작업 경로로 통제 | AC-SRC-5/10 |
| 2026-11-01 | migration0023의 Item.refinement JSON에 입력 후보 ID·prompt 버전·모듈/문구/인용 저장 | 후보 불변·검토 추적·개인정보 삭제 수명을 기존 Item과 공유 | AC-SRC-2/6 |
| 2026-11-01 | `app/ai/source_refine.py`만 모델 호출, 기존 paid_vision_call 예약/정산 wrapper 재사용 | 원장·한도·공급자 설정을 공유하고 자동 고가 전환을 막음 | AC-SRC-10 |
| 2026-11-01 | text_safety의 공유 금액 regex·단위 수치 검사와 preprocess.scrub로 문구별 거절/진단 | 금액·개인정보·근거 없는 수치 차단, 무관한 유효 문구 보존 | AC-SRC-3/6 |
| 2026-11-01 | 정리 성공은 REFINED, 실패는 기존 EXTRACTED 제안; 저장은 어느 경로든 금액 차단 | 실패 복구와 생산자 검토를 유지, 성공 시 제외 문구가 되살아나지 않음 | AC-SRC-3/5/11 |
| 2026-11-01 | 현재 대상 후보 집합·저장된 값/인용을 대조하고 모듈 간 인용 허용 | 과거→농가 이야기·시기→생산 과정 이동을 안전하게 검토 | AC-SRC-1/2/3 |
| 2026-11-01 | 확인/수정/제외 값 우선; 미확인 자동 값만 새 정리로 교체 | 재분석에서 생산자 편집을 보존 | AC-SRC-5/11 |

저장된 비활성 REFINED 값은 과거 정리 기록과 일치하는 경우 오래된 근거와 함께 비공개로 보존한다. 재활성화/공개에는 현재 근거 검사를 다시 적용한다. 미확인 REFINED의 다중 인용은 조각 병합의 결과이므로 원문 후보 수만으로 충돌 처리하지 않는다.

DEV-186 결정4~7: `source-refine-v4`·단일 JSON detector·운영 문구 축약/제거·summary/taste 분리를 적용한다. `Item.refinement`에 excluded와 modules/excluded canonical JSON의 SHA-256 refinementVersion을 저장한다. 검토는 대상별 refinementResults로 현재 근거의 결과만 공개한다. 서버 validate는 거절 사유와 unused를 채워 현재 후보 전부를 설명한다. 같은 현재 후보 집합·프롬프트 버전·안전 목록 SHA256은 저장된 성공 정리를 재사용하며 일반 reviewVersion 변경은 정리 버전에 영향을 주지 않는다. 생산자 플랫폼 문구는 저장 허용, 효능/금액은 거절한다. 대상/숫자/개인정보/기존 생산자 편집 검증은 유지한다.

DEV-186 리뷰 보완: usable 대상별 후보가 없을 때만 target=None 근거를 unassigned로 표시한다. fallback의 대상별 단일/충돌 후보가 우선이며 성공 정리가 생략한 필드를 원문으로 되살리지 않는다. 실패 fallback은 금액/효능/플랫폼/기간 자동 채움을 막는다. editor는 활성·비제외 필드만, 비편집 save_drafts는 비활성 필드까지 모든 CONFIRMED 필드의 금액/효능을 검사하고 오류의 fields는 fieldKey를 쓴다. historicalSales 확정은 계속 금지한다. 안전 목록과 moneyPattern의 단일 원천은 서버 JSON이며 TS가 상대 경로로 직접 import한다. mock tsc는 레포 rootDir로 JSON·API의 상대 디렉터리를 유지한다(심링크 불필요). 숫자 단위는 긴 단위부터 일치시킨다. SUCCEEDED REFINE은 항상 modules를 저장하므로 미커밋 중간 구조용 get/존재 guard는 두지 않는다.

DEV-186 추가 리뷰: 성공 REFINE의 일부 거절은 diagnostics/refinement.excluded로만 기록하고 error는 null로 유지한다. 응답 후 입력 변경으로 실패하면 RefineError가 usage/request_id를 전달하여 fail()도 보존한다. 클라이언트는 실패 REFINE에 파일명을 붙이지 않고 정리 전용 오류를 표시하며, 선택 버튼의 금액/효능을 공유 detector로 숨긴다. hint는 새 상품 PageCanvas story 입력 opt-in에만 적용하고 기본 정보에는 표시하지 않는다.

### DEV-186 후속 리뷰 구현 결정 (2026-11-01)
- 저장 정리는 `source-refine-v4`·`safetyListsHash`(안전 JSON SHA256)·현재 후보 집합이 모두 일치해야 재사용한다. 조회 때 금액/효능을 재검사하고 제외 사유를 제공한다(AC-SRC-2/3).
- 취소/삭제/버전 변경으로 오래된 비활성 정리는 대상 키를 생략해 fallback하며 실제 현재 REFINE 대기만 None으로 막는다. 유효한 정리가 의도적으로 생략한 필드는 빈 값으로 둔다(AC-SRC-5/11).
- 내부 modules는 editor 계산에만 전달하며 외부 review에는 excluded/refinementVersion만 공개한다. 앱은 refinementResults 생략을 허용한다(AC-SRC-2/11).

### DEV-186 배송 방법 보존 (2026-11-01 owner 결정)
- R-19의 판매자 출하에 따라 택배사·포장/완충·농장 직배송·수확 직후 포장/발송·도서산간 가능 여부를 delivery에 보존한다. 기간(period), 금액(price), 공통 정책(platform)은 정리 모델에서 제외한다. 받는 시기/배송비는 ②에서 생산자가 정한다(R-20).
- source-refine-v4와 공유 JSON 해시로 재사용 키를 갱신한다. 기간 키워드/정규식도 같은 JSON에서 Python·TS가 읽는다. 정제 출력의 PLATFORM_TEXT/PERIOD_TEXT는 diagnostics warning이며 거절하지 않는다. 금액/효능 hard reject·근거 검증은 유지한다. 판단 없는 fallback과 오래된 자동 저장값은 기간도 걸러낸다.
- scorer 금지 검사는 money/health/platform/gold-forbidden 유지. 합성06 delivery 복원·09 문의/20 배송일 제외를 검증하고 합성 manifest 해시만 갱신한다. holdout lock·LOCAL_GOLD_SHA256은 2026-11-01 v1.1로 재잠금 완료(146문장·261사실).

## I3 최종 문장 실행·감사 (DEV-170)

FEAT-03/04/07 · AC-SRC-2/3/5/6 · M-11/13/18. 평가 계약은 DEV-187 final-text gold 형식을 따른다.

- `final_eval.py`는 승인된 고정 입력에 제품 `parse`·stage-1 `extract`·`validate_candidates`·stage-2 `refine`·`refinement.validate`를 in-process 호출한다. OpenRouter의 crop/OCR orchestration은 worker와 공유하며 프롬프트를 복제하지 않는다. 검증 모듈을 로컬 저장한 뒤 scorer 봉투로 변환한다. 상품/공개 페이지는 쓰지 않는다.
- 기본 mock은 등록 fixture를 유지하고 평가 CLI의 명시적 `mock_empty` 옵션만 미등록 입력을 빈 후보로 처리한다. mock 수치는 품질 결과가 아니며 최종 acceptance는 BLOCKED다.
- runner는 저장소 밖 새 비공개 폴더만 사용한다. 입력 snapshot·원문·검증 후보/모듈·usage·request id·감사 문장은 로컬 전용이다. 커밋할 보고서는 scorer의 ID·format·hash·count·집계와 고정 설정만 포함한다.
- stage별/전체 latency의 p50은 median, p95는 nearest rank다. 미관측 단계는 null, 빈 형식은 N/A다. 비용 불명확 응답은 실제 비용으로 부르지 않고 기존 예약 상한을 유지한다. per-run 한도와 기존 전역/평가 Spend 한도를 모두 적용하며 초과 직전 이후 source는 NOT_RUN으로 보존한다.
- holdout은 mock을 거절하고 고정 SHA·로컬 lock·repo 형식을 검증한 뒤 최초 호출 전 gold 옆 marker를 독점 생성한다. 실패에도 지우지 않는다. `--force-rerun`에는 비어 있지 않은 `--rerun-reason`이 필수이며 기존 marker 수+1을 시도 번호로 사유와 함께 marker·metadata에 기록한다. offline `--rescore`는 추가 모델 호출이나 holdout 시도를 만들지 않는다.
- 예상 밖 source 예외는 메시지 없이 `SOURCE_FAILED`로 기록하고 다음 자료를 처리한다. 실행이 중단되어도 finally에서 완료한 source의 부분 metadata·runs와 누적 비용을 저장한다.
- `audit.csv`는 모든 출력 문장, `critical-audit.csv`는 숫자/날짜·품종·인증 lexicon에 걸린 문장이다. source별 누락/충돌·accepted evidence·적용 페이지 검증은 `source-audit.csv`로 받는다. 문장 index/SHA를 검증한 supportJudgments만 scorer로 보낸다. false 판단은 scorer proxy와 별개로 evaluator gate를 실패시킨다. 사람 검토 미완료는 BLOCKED이며 regex proxy를 실제 precision으로 주장하지 않는다.
- 로컬 `inputs.json` snapshot으로 mock과 live의 합성 PDF 생성 메타데이터까지 고정할 수 있다. 공개 safe 파일 변경도 hash로 거절한다. holdout을 개발 튜닝에 쓰지 않는다.

## DEV-170 R2 개발 후속

- 개발 중간 버전 stage-1 `source-v7-fact-coverage`, stage-2 `source-refine-v5-fact-routing`은 배포된 호환 대상이 아니다. 출처/상품 구분·후보 전체 사실 보존, 생산 계절과 판매/배송 기간 분리, 농가/생산/맛 모듈 분할 지시는 최종 v8/v6에 유지한다. OCR 프롬프트와 금액/건강·근거 검증은 유지한다. FEAT-03/04/07 · AC-SRC-2/3/6.
- metadata `errorCode`는 고정 코드만 기록하며 401/403은 `PROVIDER_AUTH`로 즉시 전체 실행을 중단한다. 나머지 자료는 `NOT_RUN`으로 채점 분모에 남긴다. 제공자 오류 본문은 기록하지 않는다.
- `costUsd`/`settledUsd`는 제공자 정산액만 보고한다. `reservedUsd`는 누적 총 예약액, `unsettledReservedUsd`는 정산 미확인 예약액이며 한도에는 계속 포함한다. gross 예약액과 정산액은 더해서 지출로 해석하지 않는다.
- 대상 이름/생산자 선택 정보가 없는 혼합 자료의 한계는 private 분석에 기록한다. gold product를 모델 입력으로 복사하지 않는다(2026-11-17 DEV-264로 대체: 평가에서는 gold `product`만 생산자가 입력한 상품 이름 대신 보낸다). 개발 실패 상세는 저장소 밖에만 남기고 holdout은 튜닝에 사용하지 않는다.

## DEV-170 최종 개발 튜닝2/2

- `source-v8-exact-numbers` / `source-refine-v6-exact-numbers`는 기존 식별 라벨·계절·절별 배치를 유지하고 숫자·단위·범위 전체를 인용 근거 표기로 보존한다. 문의 경로는 platform 제외를 명확히 한다. 기존 platform/period 서버 warning은 유지한다. FEAT-03/04/07 · AC-SRC-2/3/6 · M-11.
- stage-1 숫자 검증은 공유 `text_safety.numbers`로 단위까지 비교한다. stage-2 수치 근거는 현재 인용 quote만 사용하여 후보 value의 단위 변조/발명을 상속하지 않는다. 후보별/문장별 거절로 무관한 정상 사실을 보존한다.
- R3 unsupported4개는 근거 있는 월 범위의 scorer 토큰 차이다. scorer/gold/원점수를 바꾸지 않고 집계 보고서에 한계로 기록한다. 개별 문장·토큰·원문 근거는 private 분석에만 보존한다. R4 live와 사람 감사를 실행하기 전 unsupported0/recall 유지 달성을 주장하지 않는다.


## DEV-182 일반 추출 안정화

FEAT-03/04/07 · AC-SRC-2/3/5/6/8/10/11. 제품 계약은 `docs/spec/source-analysis.md` DEV-182 절이다.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-02 | 일부 거절 EXTRACT=PARTIAL/CANDIDATES_REJECTED 유지; enqueue는 SUCCEEDED 또는 검증 거절로 acceptedCount/rejectedCount>0인 EXTRACT PARTIAL만 허용 | main의 명시적 retry·Run PARTIAL 계약 보존; 실패/불확실 자동 재생 금지 | AC-SRC-2/3/5/10 |
| 2026-11-02 | parser v4가 PDF 첫20쪽과 첫 raw page의 pagesAnalysed/pagesSkipped 메타데이터 반환; PREPARE JSON에 영속 저장·재사용 | DB migration 없이 batch60쪽 cap과 공개 생략 안내 연결 | AC-SRC-5/8 |
| 2026-11-02 | worker/runner가 preprocess.text_chunks의4000자 원문 span 묶음을 공유 | OpenRouter 일반 텍스트까지 같은 분할 적용 | AC-SRC-2/5 |
| 2026-11-02 | refine의 원문순40후보/JSON16000자 prefix 제한·생략 진단, 전체 후보 freshness와 생략 unused 보존 | 요청/출력 한도와 stale/fallback 보호 | AC-SRC-2/3/5 |
| 2026-11-02 | stage1/2 emptyReason 고정 코드와 API 카운트만 공개; run_view는 EXTRACT 전체가 성공·빈 후보인 파일에만 한 번 사유 공개, 후보 없는 REFINE은 사유 없음, 정리 사유3종만 사용(평가 source 전체의 stage1 진단은 보존); UI는 error와 emptyReason 중복 제거·거절 개수를 오류 한 줄에 통합 | 빈 결과 설명과 개인정보 보호 | AC-SRC-5/6/8 |
| 2026-11-02 | final scorer만 실제 범위 표현을 단일 토큰으로 정규화; 에서/부터는 동일 단위+까지/사이일 때만 범위, 그 외 독립 수치로 분리; 범위↔단일 끝점 지원 금지, 기존 T11 보고 점수 보존 | 월 범위 오탐의 측정 수정과 모델 변경 구분 | AC-SRC-2/3 |

평가 runner의 text chunk 계획 추정은 파서와 같은 UTF-8-sig 디코딩 문자 수를4000자로 나누며, 실제 예약은 기존 byte/image 상한을 유지한다.

합성 manifest 해시 정의는 [제품 spec](../../../docs/spec/source-analysis.md#synthetic-input-definition)을 따른다.

DEV-182 리뷰 보완: PARTIAL retry는 기존 service.retry로 새 Run을 생성한다. 후보 집합 변경 시 기존 정리는 is_current/matching_refinement에서 제외하고 새 REFINE을 큐에 넣으며, 동일 집합 성공 정리는 재사용한다. 실패/불확실 요청은 명시적 재시도 규칙을 유지한다. limit_candidates가 첫 후보부터 상한으로 제외하면 REFINE_INPUT_LIMIT를 worker/평가 runner 모두 기록한다. 부분 빈 chunk와 전체 빈 파일, 오류 중복 안내, PARTIAL 안내는 DB API 회귀와 두 화면 stubbed Playwright로 검증한다.

## DEV-182 단일 상품 농가 공통 후보 (2026-11-02)

FEAT-03/04/07 · AC-SRC-1/2/3/5/8/11. 제품 결정은 `docs/spec/source-analysis.md`의 단일 상품 공통 근거 절을 따른다.

- `refinement.includes_target`을 worker 조회·검증·empty_reason, final_eval 선택·검증, editor fallback과 REFINED 저장 검증에서 공유한다. worker는 run 대상 수, 검토·저장은 batch 대상 수를 사용한다. null 후보를 상품 ID로 다시 쓰지 않는다.
- `source_refine.FARM_COMMON_MODULE_FIELDS`에 공통 인용의 필드/모듈 경계를 모은다. mock과 서버 검증·fallback·저장 검증이 같은 규칙을 사용한다. stage-2는 `source-refine-v7-farm-common`으로 올리고 stage-1 prompt는 유지한다.
- `current_candidates`는 공통/상품 후보를 한 번에 기존 source_order로 정렬한다. 전체 payload SHA-256을 REFINE JSON의 `inputCandidatesHash`에 저장하고 `inputCandidateIds`와 함께 최신성을 확인한다. cap 적용 전 해시이므로 생략된 공통 후보의 같은 ID 내용 수정도 SOURCE_CHANGED/outdated로 처리한다. 버전이 다른 저장 정리는 다음 분석에서 다시 계산한다.
- 공통 ID를 가진 REFINED 필드를 기존 stored_fields/current_ids 검사와 함께 검증해 editor → draft 저장을 지원한다. 실패/outdated 원문 제안에도 같은 공통 필드 경계를 사용하고 정상 정리의 누락/제외를 복원하지 않는다.
- 기존 `13-common-farm`을 stage-1 mock 전용 고정 SHA allowlist로 연결하고 실제 추출→정리→검증을 사용한다. 원천 fixture·gold·manifest·scorer는 변경하지 않는다. 원문순 cap·생략 후보 최신성·단일/다중 대상·저장·fallback·empty_reason을 AC ID 합성 테스트로 확인한다.

## DEV-182 holdout v1.1 개발 전환 (2026-11-02)

FEAT-03/04/07 · AC-SRC-2/3/5/6. [제품 spec](../../../docs/spec/source-analysis.md)의 폐기 정책과 [보고서](../../../docs/spec/validation/source-final-eval-i3-2026-11-01.md)의 부분 오염 재실행 절을 따른다.

- owner의 T23 재실행은 최초 측정과 분리해 집계만 보존한다. stage-1 `source-v8-exact-numbers` / stage-2 `source-refine-v7-farm-common`을 private metadata로 확인했다. 최초 결과와 FAIL 판정을 유지한다.
- manifest의 holdout 상태는 `RETIRED_TO_DEV`, retiredAt=`2026-11-02`다. 역사 lock/holdout 고정 SHA는 그대로 둔다. 이제 기존12건도 LOCAL_PRIVATE 개발 사례이며 전체47건(공개개발24+합성23)이다. 과거의 v1.1 튜닝 금지 문구는 당시 정책 이력이다.
- runner의 개발 public gold는 private `final-gold-dev-public-v2.json`이다. 기존 top-level source-list 계약을 유지하고 ID/format은 manifest와 정확히 대조하며 split=development의 Gold로 검증한다. 모든 LOCAL_PRIVATE goldSha256과 LOCAL_GOLD_SHA256.development는 병합 파일 바이트 SHA다. 원래 개발 gold와 holdout safe/gold는 보존한다.
- repo guard는 신규 manifest case에 한해 잠긴12개 ID/format과 metadata 키만 허용한다. 그 밖의 holdout payload 차단과 역사 lock의 정확한 구조 검증은 유지한다. 미래 독립 측정은 튜닝하지 않는 사람들의 독립3인 검토 holdout v2가 필요하다.

- 입력 해시: 기존 공개개발12건 safeInputSha256은 corpus의 canonical-json-utf8 해시를 보존한다. 편입12건은 safe 파일 바이트 SHA로 기록하고 safeInputEncoding=file-bytes로 구분한다. gold 파일 SHA는 전부 같은 병합 v2 파일 바이트 SHA다.


## DEV-190 페이지별 OCR 복구와 추출 분할

FEAT-03/04/07 · AC-SRC-2/3/5/6/8/10/11. 동작 계약은 [제품 spec](../../../docs/spec/source-analysis.md)의 DEV-190 절을 따른다.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-02 | OpenRouter 이미지/PDF의 EXTRACT는 파일별 페이지 목록 하나, 실제 OCR은 쪽/crop별 호출 | 전체 빈 문서 판단과 명시적 파일 재시도 범위 일치 | AC-SRC-5/10 |
| 2026-11-02 | transcribe_pages가 빈/실패 쪽 진단을 반환하고 실패 쪽 span을 비움; hard failure는 전파 | 안전한 나머지 쪽 보존, 불확실 호출 자동 재생 금지 | AC-SRC-2/3/5/6 |
| 2026-11-02 | worker와 final_eval이 extraction_chunks → text_chunks를 공유하고 각 그룹 검증 후 병합 | 긴 OCR 출력 제한, 원래 쪽/span 근거 유지 | AC-SRC-2/3/5 |
| 2026-11-02 | stage-1 Spend stage에 쪽번호·묶음순번을 포함 | 항목 내 여러 호출의 원장 키 충돌 방지 | AC-SRC-10 |
| 2026-11-02 | accepted 후보가 있는 OCR PARTIAL만 REFINE 허용; retry는 원래 pages 목록으로 새 Run | 기존 후보·생산자 편집 보존 및 비용 확인 유지 | AC-SRC-5/11 |
| 2026-11-02 | API/평가 metadata는 빈/OCR 실패 쪽·추출 실패 청크 개수만 공개; 두 UI의 sourceNotices에서 PARTIAL OCR 페이지 안내 우선, 청크만 실패하면 일부 내용 안내 | 파일당 한 줄, 성공 청크가 있는 쪽의 전체 실패 오해·오류 중복 방지 | AC-SRC-6/8 |

### DEV-190 후속 리뷰 결정

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-02 | `extract_vision_chunks`를 worker/final_eval이 공유; stage-1 오류는 chunksFailed에만 기록하고 pagesFailed는 OCR 실패 쪽만 유지. worker는 REQUEST_UNCERTAIN 우선, 그 외 OCR_PAGES_FAILED/EXTRACT_CHUNKS_FAILED 구분; accepted PARTIAL은 두 진단 모두 REFINE 허용. 전 청크 호출 실패/hard는 원래 예외 전파 | 다른 청크의 유효 후보·호출별 비용 보존, 쪽/청크 안내 및 평가 PARTIAL 정합 | AC-SRC-2/5/10 |
| 2026-11-02 | vision은 전체 병합 후 accepted0·rejected>0일 때 CANDIDATES_REJECTED/FAILED; 비-vision은 빈 쪽 포함 text_chunks 호출과 청크별 거절 실패 유지 | 파일/청크 항목 경계와 평가 정합 | AC-SRC-3/5 |
| 2026-11-02 | 청크별 validate_candidates 통과 후보만 targetId/fieldKey/value/historical/evidence로 중복 제거 후 원문순 prefix100, candidatesSkipped 진단; 사진 요청 prefix30. 중복된 병합 후 검증 대신 acceptedCount/emptyReason 직접 계산, 거절 목록·개수는 청크 합산 | 거절 후보 저장 차단, 검증 결과 덮어쓰기 제거와 acceptedCount 정합 | AC-SRC-2/3 |
| 2026-11-02 | page_scope는 빈 쪽 표식과 (쪽, span ID) 집합; 저장은 pagesFailed/chunksFailed 쪽을 제외한 성공 scope의 기존 부분집합만 supersede. enqueue_extraction의 previous 쿼리는 outdated 후보가 하나라도 있는 Item을 NOT EXISTS로 제외(vision/text 공통); 후보 없는 성공은 허용, 나머지 SUCCEEDED 부분 scope 합집합이 전체 요청을 덮을 때 재사용 | PARTIAL의 실패 쪽 기존 후보 보존, 설정 복귀 시 대체된 후보로 coverage가 충족되는 오류 차단, 확정 편집/동일 ID 보존 | AC-SRC-2/5/10 |
| 2026-11-02 | 실패 경로의 OCR/청크 진단 저장은 best effort로 원래 ExtractionError 보존; 비-vision 검증은 settle 뒤 | fencing으로 원래 코드·usage·요청 ID를 잃거나 비용 정산을 건너뛰지 않음 | AC-SRC-5/10 |


## DEV-179 구현 결정 (2026-11-02)
- AC-SRC-9/11: start_run의 대표사진 검사만 제거하고 publish/workspace.apply 검사는 유지한다. 품종·권한·버전·자료·활성 run 검사는 유지한다.
- AC-SRC-2/3/11: editorFields는 규격·구성·개수·당도(qualityEvidence)의 같은 사실 슬롯에 정규화 값이 다른 후보가 있으면 conflict를 적용한다. 현재 정리 결과가 없거나 pending(None)이면 사실/서술의 복수 안전 원문 후보도 conflict로 선택 가능하게 유지한다. 사실 필드는 정규화한 값별로 candidateId가 가장 작은 원문을 대표로 사용하며(조회 순서와 무관), 한 값이면 정리 결과가 아예 없을 때만 해당 원문·candidateIds를 ready/EXTRACTED/UNREVIEWED로 제안하고 pending이면 missing으로 둔다. 성공 정리에서 생략된 필드는 복원하지 않는다. 정리 결과의 규격에 함께 담긴 품종/사이즈 등 상호 보완 값은 충돌이 아니며 kg/g·소수 당도·유니코드/공백 차이는 정규화한다. summary/farmStory 등 정리된 병합 서술은 ready이며 UNREVIEWED 자동 저장을 유지한다. outdated와 생산자 CONFIRMED/EXCLUDED는 conflict로 덮지 않는다. 선택기에는 현재 refined/basicInfo 값도 포함한다.
- AC-SRC-5/8: run_view는 ocrFailedPageNumbers(pagesFailed.number)와 chunkFailedPageNumbers(chunksFailed.pages)를 각각 정렬/중복 제거하여 노출한다. 각 안내는 자기 목록을 쓴다. 기존 개수는 보존하고 코드·진단 본문은 반환하지 않는다.
## DEV-191 OCR 병렬 실행 구현 결정

FEAT-03/04/07 · AC-SRC-2/3/5/6/8/10/11.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-02 | `SOURCE_OCR_CONCURRENCY` 기본4/최소1. 공용 `transcribe_pages`의 stdlib ThreadPoolExecutor에 최대 N개 crop 작업만 제출; 1은 호출자에서 speculative 작업 없이 실행 | 쪽/긴 이미지 병렬화, 대기열·비용 폭주 방지 및 순차 비교 | AC-SRC-2/5/10 |
| 2026-11-02 | 순서 있는 결과 소비와 쪽 끝 표식으로 span ID·진단을 병합하고 실패 쪽 전사를 폐기; 추출은 기존 순차 경로 | 완료 순서가 근거·후보 순서를 바꾸지 않음 | AC-SRC-2/3/5 |
| 2026-11-02 | hard 예외는 실행 스레드에서 stop Event 설정, 전송 전 검사; executor 종료는 모든 진행 중 요청의 정산을 기다림 | 인증/한도/취소 뒤 신규 전송 차단, 비용 누락·자동 재생 방지 | AC-SRC-5/10 |
| 2026-11-02 | OpenRouter 클라이언트는 기존처럼 요청별 생성/close; 예약/정산 세션도 요청마다 별도 생성. 기존 PostgreSQL advisory lock 유지, eval Calls의 실행 한도·차액·entries는 Lock으로 보호 | 클라이언트/SQLAlchemy Session을 스레드 사이 공유하지 않고 비용 경쟁 방지 | AC-SRC-6/10 |
| 2026-11-02 | 기존 run_once heartbeat가 executor 수명 전체를 감싸고 paid_vision_call의 전송 전 lock_context/승인 검사를 유지. eval metadata에 ocrConcurrency 기록 | 호출 중 lease 갱신·취소 fencing 및 개발 성능 비교 재현 | AC-SRC-5/10 |

## DEV-191 후속 · 페이지 묶기와 stage-1 동시성 (2026-11-02)

FEAT-03/04/07 · AC-SRC-2/3/5/6/8/10/11. 위 OCR 전용 동시성/추출 순차 결정은 아래 후속 결정으로 갱신한다.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-02 | vision의 `extraction_chunks(skip_empty=True)`는 쪽 경계를 넘어 span 순서로4000자·최대4쪽까지 채우고 큰 쪽은 기존 span 경계로 분할한다. 기본 text 모드는 기존 쪽별 `text_chunks` 유지 | 작은 PDF 쪽마다 stage-1을 호출하는 지연 제거, 쪽/span ID·인용 보존 | AC-SRC-2/3 |
| 2026-11-02 | OCR과 stage-1은 공용 `_ordered_results`로 제출 수를 제한하고 `SOURCE_OCR_CONCURRENCY`를 각 단계 상한으로 공유한다. concurrency1은 caller에서 순차 실행하며 병합은 입력 순서 | 무제한 대기열 없이 결정적 후보/진단/상한을 유지 | AC-SRC-2/5/10 |
| 2026-11-02 | stage-1은 호출 wrapper와 제공자 전송 양쪽에서 stop을 확인하고 제공자 hard 오류 즉시 latch한다. 미전송 예약은0으로 정산, 이미 보낸 호출은 executor 종료 전에 정산 | 정산 지연/예약 대기 중 신규 전송 방지 및 기존 비용·취소 fencing 재사용 | AC-SRC-5/6/10 |
| 2026-11-02 | 청크별 검증에 다쪽 payload 그대로 전달, 실패 진단에 모든 청크 쪽을 기록한다. eval은 기존 공용 `extract_vision_chunks`를 사용 | 근거 검증 및 DEV-190 PARTIAL/FAILED/성공 범위 의미 보존 | AC-SRC-2/3/5/8 |

## DEV-193 출력 예산·숫자 채점·후보별 교체

FEAT-03/04/07 · AC-SRC-2/3/5/6/10. 동작 계약은 [제품 spec](../../../docs/spec/source-analysis.md)의 DEV-193 절을 따른다.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-02 | `SOURCE_MAX_OUTPUT_TOKENS` 기본8000, 기존256–8000 설정 범위·4000자 입력·값/인용 스키마 유지. 공용 budget.estimate_micros는 제공자와 같은 설정값을 예약하고 final_eval.estimate도 같은 출력 최대치로 계획 | 문장 값+인용+후보 JSON의 출력 확대, 한도/예약 정합 | AC-SRC-2/10 |
| 2026-11-02 | 잘린 청크의 재분할·재전송도 자동 재시도로 간주해 배제. prompt·후보 수·인용 원문 변경 없음 | 실패/불확실 호출 재생 금지 | AC-SRC-3/5/10 |
| 2026-11-02 | final_score는 중간 줄을 건너뛰지 않고 같은 줄 마침표+space/tab 뒤 숫자만 분리. `2011\n년부터`는 이미 작동하던 정규화의 회귀 보장, `3.\n5kg`는 기존 소수3.5kg 유지 | 소수·단위·범위 판정 보존 | AC-SRC-2/3 |
| 2026-11-02 | final_eval은 OCR 전 로컬 safe text를 보존하고 정상/예외 반환 모두 OCR 실패 및 `chunksFailed[*].pages` 전체를 제외한 OCR 전사와 합집합. 일부 청크만 실패한 쪽도 OCR 전체 제외, 로컬 근거는 유지. 계층 사이 세미콜론으로 숫자 연결 방지. 새 metadata는 최초 `measurementVersion=dev193-number-evidence-v1`과 출력 설정 기록, 보고서에 직접 비교 불가 명시 | 제품에서 사용한 근거 전체로 측정, 과거 점수 해석 구분 | AC-SRC-2/3/6 |
| 2026-11-02 | store_candidates는 이전 동일 source/revision/sanitization/targets 후보의 evidence source/revision과 모든 page가 새 성공 쪽인지 검사. 근거 없는 legacy만 기존 item scope 조건 적용. confirmed/동일 ID 유지와 enqueue_extraction의 outdated NOT EXISTS 보존 | F1 전체 범위와 F2 PARTIAL 성공 범위의 불일치 해소 | AC-SRC-2/5 |

DEV-193 교체 범위 보완: 전체 페이지를 읽는 OpenRouter OCR 항목은 근거 페이지 기준을 사용한다. 일반 텍스트 및 비-vision 항목은 같은 페이지에 서로 다른4000자 span 청크가 있으므로 후보의 모든 근거 span도 새 성공 scope 안에 있어야 교체한다. 같은 실행의 앞 청크 후보를 뒤 청크가 지우지 않는다.

## DEV-228 예상 당도 미리 채우기 (2026-11-05)

FEAT-03 AC-03-5 · M-11 · AC-SRC-3/11. 작업 기록은 `server/tasks/DEV-228.md`.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-05 | `refresh_runs`가 run을 SUCCEEDED·PARTIAL로 바꿀 때 `prefill_expected_brix`가 비어 있는 `basicInfo.expectedBrix`만 채운다. 원문은 현재 revision의 `Page.redacted_spans`(글·OCR·PDF)이고 원본 상품사진은 뺀다. 모델을 부르지 않는다 | 지금 새 상품 흐름에는 자료 속 당도를 기본 정보로 옮기는 길이 없었다(P7). 결정적 규칙이라 키 없이 검증 | AC-03-5 |
| 2026-11-05 | 값은 `grounding.single_brix`: 하나로 정해질 때만, 범위는 하한, 값이 갈리면 비움. 이미 있는 값은 덮지 않는다 | 예상 칸 과장 방지·생산자 입력 우선 | AC-03-5, AC-SRC-11 |
| 2026-11-05 | 상품별 자료는 그 상품에, 공통 자료는 상품이 하나일 때만 쓴다(`includes_target`과 같은 기준). 채우면 batch `version`·`reviewVersion`을 올린다 | 다른 상품 당도가 섞이지 않게; 기본 정보 변경과 같은 동시성 규칙 | AC-SRC-1/11 |


DEV-287: 기본 정보의 당도는 화면에서 측정 당도로 표시하며 품질 확인 텍스트도 같은 문구를 쓴다. expectedBrix 저장/API 이름과 근거·직접 편집 우선순위는 유지한다.

## DEV-328 공개 상품사진 크기·캐시 (2026-11-15)

FEAT-03/04 · AC-SRC-6/9/11. 작업 기록은 `server/tasks/DEV-328.md`.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-15 | 공개 사진(`publish.copy_photo`, 작업 공간 업로드)은 `photos.public_photo`: EXIF 방향 적용 → 긴 변 1600px 이하(키우지 않음) → JPEG q82 progressive, EXIF·XMP·ICC 없음. 분석용 `prepare_photo`는 무손실 PNG 유지 | 앱 본문 최대 480 CSS px × 3x = 1440px. 780px 사진에서 PNG가 JPEG의 6~9배, 휴대폰 크기는 수십 배 | AC-SRC-6 |
| 2026-11-15 | Content-Type은 저장 바이트로 판별(`core.images.sniff`), 마이그레이션 없음. 이전 PNG는 `image/png` 그대로 | 옛 사진과 새 사진이 함께 있어 고정값을 쓸 수 없음 | AC-SRC-6 |
| 2026-11-15 | `/api/source-media/{id}`는 `private, max-age=300` + ETag(저장 키 해시, 키가 바뀌면 바뀜). 304도 접근 검사 뒤에만, 304에서는 저장소를 읽지 않는다. 생산자 미리보기는 `no-store` 유지 | 접근은 상품 공개 상태에 달려 있어 긴 캐시는 공개 취소 뒤 노출이 길어짐. API 앞에 CDN이 없어 `private`로 공유 프록시 보관을 막음(scan-before-merge 반영) | AC-SRC-9 |
| 2026-11-15 | 이전 PNG는 사람이 `python -m app.source_analysis.recompress_photos [--backup-done --commit]`로 바꾼다(id 유지, 새 키 쓰고 커밋, 옛 키는 worker cleanup이 지움, R2 백업 확인 필수) | URL·상품 데이터를 바꾸지 않고 운영 실행은 사람이 함 | AC-SRC-6 |
| 2026-11-17 | refine 입력 상한을 원문순 80후보 / JSON 32,000자로 올린다(11-02의 40/16,000 대체, 생략 진단·freshness 규칙은 그대로). stage-2 `source-refine-v8-cite-all-numbers`: 여러 후보의 숫자를 합친 문장은 그 후보를 모두 인용하고(검증기는 그대로), 농가의 다른 품목 목록은 hero·summary·composition에 넣지 않는다(farmStory 또는 other_product) | 공개 개발 24건 분석(DEV-264): 상한에서 17사실, 단일 인용 숫자 탈락 14사실을 잃었다. 40후보에서 stage-2 출력 최대 약 1.3k토큰 | AC-SRC-2/3/5 |
| 2026-11-17 | stage 1·2에 대상 상품 이름을 보낸다: `{"id", "name": scrub(name)}`(연락처 등은 M-18대로 가림, basicInfo는 보내지 않음). DEV-54의 "이름은 개인정보일 수 있어 보내지 않는다"를 대체. 평가(`final_eval`)는 같은 모양으로 gold `product`만 이름 대신 보낸다(다른 gold 필드는 모델에 가지 않음). stage-2 `source-refine-v9-target-name`: 다른 품목 목록·다른 상품의 포장·중량은 어느 모듈에도 넣지 않고 other_product로 뺀다 | 혼합 자료(한 파일에 두 상품)에서 대상이 없어 사실이 모두 빠지거나(h3-text-02) 다른 상품 포장이 섞였다(h3-text-03). 앱은 이름을 이미 필수로 받는다(`service.targets`). 사람 이름은 scrub이 가리지 않는다 — 원문 자료와 같은 수준 | AC-SRC-2/3, M-18 |
| 2026-11-18 | 정제 검증에 거절 3종 추가: `EXAGGERATION`(최상급·다른 상품과 비교·구매 유도, 공용 목록 `exaggeration`), `POLICY_TEXT`(환불·보상·반품·판매 종료·배송일·"선택 시/요청이 없을 시 … 발송", 목록 `policy`), `UNSUPPORTED_RANGE`(인용에 범위가 없는데 따로 쓴 두 값을 a~b로 합침). "건강함을 담"은 건강 주장. 약한 platform/period 단어는 여전히 경고만. 목록 해시가 바뀌어 기존 정제는 다시 돈다 | 공개 개발 24건 forbidden이 모두 이 종류였다(DEV-264, 사람 결정) | AC-SRC-3, M-11 |
| 2026-11-18 | stage-2 `source-refine-v11-routing`: 태그라인 → hero, 교배·원산지 → summary, 포장 종류 → composition, 후숙·보관 기간 → storage, 재배 조건·수확 시기 → productionProcess, 먹는 때 → taste. stage-1 `source-v9-coverage`: 포장·배송, 크기 등급, 맛 단서, 재배 방식, 외관·농가 사실 점검 목록. "원문 표현 그대로" 규칙(v12)은 critical이 줄고 다른 절 배치가 늘어 되돌림 | 다른 절 배치·stage-1 놓침 분석(DEV-264) | AC-SRC-2 |
| 2026-11-18 | OCR 조각이 출력 한도(`INCOMPLETE_OCR`)나 줄 한도(`INVALID_OCR`)에 걸리면 한 번만 두 배 한도(4,096토큰·300줄)로 다시 읽는다. 시간 초과·연결 오류(`REQUEST_UNCERTAIN`)는 이미 과금됐을 수 있어 재시도하지 않는다(11-02 "자동 재시도 없음"의 좁은 예외) | 같은 PDF 쪽이 세 번 연속 같은 한도로 실패 — 일시 오류가 아님 | AC-SRC-5 |
| 2026-11-18 | 평가 전용: 채점기 `dev264-number-evidence-v2`(숫자 쉼표는 천 단위만), 의미 재현율 `semantic_recall` + `app/ai/fact_judge.py` `fact-judge-v1`(엄격 실패 사실만 판정, unknown은 놓침, holdout은 `--allow-holdout`). 평가는 지출 장부가 깨끗한 로컬 DB에서 돌린다(`farmclub_i3` 장부가 $5 한도에 차 있었음) | 측정 정확도·holdout 시도 보호 | AC-SRC-2 |

## DEV-355 결정적 초안 안전 검사·평가 모델 분리 (2026-11-18)

FEAT-03 · AC-SRC-2/3. 작업 기록은 `server/tasks/DEV-355.md`.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-18 | `text_safety`가 한국어 `에서/부터 … 사이/까지` 범위를 검출하고, 농가 품목 목록(목록 표지 바로 뒤의 항목 목록, 또는 자기 품종을 뺀 품종 이름 3개 이상)을 stage-2 검증에서 거절한다. 다른 상품의 정체성/포장 문구는 코드로 판정하지 않고 prompt 지침에만 둔다(알려진 빈틈, 아래 PM 리뷰 행). prompt는 그대로 둔다 | holdout v2에서 불안정한 금지·무근거 출력을 결정적 코드로 막기 | AC-SRC-3 |
| 2026-11-18 | 품목 목록의 ‘품종 3개 이상’에서 대상 상품 이름의 품종은 세지 않는다. ‘건강한 … 먹거리’ 패턴은 페이지 문장에만 적용하고, 인용 후보 검사는 기존 건강 낱말 목록(`has_health_words`)만 쓴다 | 저장된 개발 run 6개 오프라인 재생: GAP·저농약·EM농법 문장과 품종 설명이 버려져 사실 6–11개를 잃었다. 고친 뒤 forbidden 0을 유지하며 대부분 회복 | AC-SRC-3 |
| 2026-11-18 | PM 리뷰 뒤 품종 이름 기반 `OTHER_PRODUCT` validator 제거; clear list marker와 3+ other-variety `PRODUCT_LINEUP` check는 유지. broad `생산 품목` marker는 single-product false positive를 피해 제거 | replay에서 line-up check 제거가 confirmation g2에 forbidden 1건을 복원했다. product identity/package attribution은 prompt-only known gap으로 둔다 | AC-SRC-3 |
| 2026-11-18 | `final_eval --stage2-model`은 stage 1의 `--model`을 유지하고 stage 2만 덮어쓴다. 추정 비용과 metadata는 두 모델을 분리해 기록한다 | 더 강한 stage-2 모델 비교가 stage-1 변화를 섞지 않도록 | AC-SRC-2 |

## DEV-341 생산자 사진 미리보기·업로드 가볍게 (2026-11-17)

FEAT-03/04 · AC-SRC-5/6/11. 작업 기록은 `server/tasks/DEV-341.md`.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-11-17 | `GET .../pages/{n}/image`에 `variant=display`(긴 변 1600px JPEG, `public_photo`와 같은 변환)·`thumb`(짧은 변 480px·긴 변 1600px 이하 JPEG)를 더한다. 둘 다 정사각형 `thumbnail((L, L))`라 DEV-328 크기와 같다(4000×3001 → 1600×1200). 기본(`original`)은 무손실 PNG·`no-store` 그대로. `sanitized=false`의 미리보기는 400 | 12MP 사진의 PNG가 16~30MB라 10Mbps에서 대표사진이 50초 뒤 보임. 분석·공개 반영은 PNG를 계속 원천으로 씀 | AC-SRC-6 |
| 2026-11-17 | 미리보기는 마이그레이션 없이 원본 키에서 정해지는 키(`photos.variant_key`: 같은 prefix + sha256(key:variant:버전) 32자)에 둔다. 상품사진은 업로드 때 한 번 디코딩해 PNG·display·thumb를 함께 쓰고, 없으면(이전 업로드·문서 페이지) 첫 요청 때 PNG에서 만들어 저장한다 | 모델·마이그레이션(고위험) 없이 저장. 가림이 바뀌면 `sanitized_key`가 바뀌어 미리보기 키도 바뀜 | AC-SRC-6 |
| 2026-11-17 | worker cleanup은 살아 있는 페이지의 미리보기 키를 `used`로 보고, 자료를 지울 때 함께 지운다. 고아가 된 미리보기는 기존 24시간 고아 정리가 지운다. `purge_except`(admin)는 바꾸지 않는다(남은 미리보기는 worker 고아 정리로 지워짐) | 매일 지워졌다 다시 만드는 일을 막음. 고위험 경로를 건드리지 않음 | AC-SRC-5 |
| 2026-11-17 | 미리보기 캐시: `v=<revision>.<sanitizationVersion>`이 현재와 같으면 `private, max-age=86400`, 다르거나 없으면 `private, no-cache`. 둘 다 ETag(미리보기 키 해시)·`Vary: Authorization`, 304는 소유 검사 뒤에만. `SourceRequestMiddleware`는 라우트가 정한 Cache-Control이 `caching.PREVIEW_CACHE_VALUES`의 두 값과 정확히 같을 때만 그대로 두고 나머지는 계속 `no-store`. ETag·If-None-Match 처리는 `caching.tag_for`·`not_modified` 하나로 공개 사진(`publish`)과 함께 쓴다 | 같은 revision의 바이트는 바뀌지 않음. 같은 브라우저의 다른 로그인은 다시 검증 | AC-SRC-5/6 |
| 2026-11-17 | 판매페이지 작업 사진 미리보기(`GET product-workspaces/{pid}/photos/{id}`)는 DEV-328의 `no-store` 대신 `private, max-age=86400` + ETag(저장 키 해시) + `Vary: Authorization`. 사진 id 하나는 저장본 하나(변환 명령은 키를 새로 써 ETag가 바뀜) | 편집 화면을 다시 열 때마다 사진을 다시 받던 비용 제거. 소유자 본인 브라우저만 | AC-SRC-11 |
| 2026-11-17 | 작업 사진 업로드는 잠금 없이 소유·작업 공간을 먼저 확인하고 읽기 트랜잭션을 닫은 뒤(`db.rollback()`, 변환 동안 idle in transaction 방지) JPEG 변환·저장을 하고, `workspace.owned`(advisory lock + FOR UPDATE)로 다시 확인하고 행만 넣는다. 잠금 확인이 실패하면 저장한 파일은 고아 정리가 지운다 | 큰 사진 변환 동안 같은 상품의 저장·반영·다른 업로드가 기다리지 않게 | AC-SRC-11 |
| 2026-11-17 | 공개 반영(`copy_photo`)은 `page_variant(display)`를 써서 이미 만든 미리보기 바이트를 새 키로 복사한다(같은 변환이라 결과 동일) | 반영 때 12MP PNG를 다시 디코딩하지 않음 | AC-SRC-9 |
| 2026-11-17 | 감수한 점: 미리보기는 그 브라우저에 최대 하루 남는다(자료를 지우거나 상품 연결을 바꿔도 이미 받은 사본은 `max-age` 동안 그 생산자 브라우저에만 남음, 다른 로그인은 `Vary: Authorization`으로 재검증). 앱 메모리 공유본은 로그인이 바뀌거나 로그아웃하면 지운다. 상품사진 업로드는 미리보기 두 장을 더 만들어 12MP 기준 서버 처리 0.64초→0.79초(로컬 측정) | 여는 시간 49.6초→2.1초(10Mbps)에 비해 작은 비용. 원본·가림 전 이미지는 계속 `no-store` | AC-SRC-5/6 |


## DEV-452 원문 보존 초안 통합 (2026-11-25)
FEAT-03/04/07 · AC-SRC-2/3/5/6/7/10/11 · M-11/13/18. 원문 보존은 명시적 batch 정책이며 기존 자동 정리와 분리한다. 전체 현재 검증 후보 근거를 입력으로 하고 생산자가 고친 칸을 보존한다. 원문 위치/revision/가림 version/인용/대상/규칙 version에 묶인 항목별 확인은 전용 테이블에 저장한다. API 저장은 현재 계획 및 검토 버전을 검사하며 공개는 기존 명시 적용 경로만 따른다. 상세 범위/소유권은 server/tasks/DEV-452.md.

2026-11-25 DEV-452: 사용자 지시로 검토 대기 문구도 비공개 초안에 보존한다. 포함 상태와 확인 상태를 분리하고 설명을 표시하며 공개 반영 전에 확인한다. source-preserving-drafts.md와 DEV-452 최신 결정이 종전 보류 정책을 대체한다.

2026-11-25 DEV-452/453: source-preserving-v4-source-blocks는 과도한 홍보만 경고하고 순서 검증 인접 문장/동일 제목 span 옵션을 조립한다. 원래 passage/ID/문구·owner 배치를 보존하며 다른 추출 항목 간 연결은 문맥 확인을 유지한다. historical non-story TEXT 허용은 trusted sourcecopy batch에 한정하고 모든 다른 검증과 policy-sensitive cache/write fence를 유지한다. 기존 run 자동 backfill 없음.

- DEV-452 prose layout: source_reflow applies whitespace-only narrative wrapping at module assembly, preserving exact evidence and owner formatting. Separate layout version affects planHash, not per-passage review binding. Publication wording checks normalize declared layout transforms and scope option properties to their exact heading.

- DEV-453 block-first experiment: source_blocks defines strict reference-only block schema and full private coverage/exclusion ledger; source_analysis optional output_model/reasoning_effort preserves legacy defaults. block_experiment compares fixed saved OCR through common materialization, validation and source-preserving builder, using serialized existing local spend ledger and explicit$30cumulative cap. Unknown routing stays ledger-only; synthetic transcript positions are never original PDF page provenance. No default worker adoption.

- DEV-451 same-facts experiment: source_assembly is reference-bound minimal page editing/organization over exact frozen moduletexts, not a new extractor. assembly_experiment whitelists modelwire inputs, uses the existing isolated cumulative budget ledger, and preserves every raw output and advisory source/number/flag diagnostic. No default worker adoption; original gold/scorer fixed.


- DEV-452 optional presentation: source_presentation.py persists one ASSEMBLE Item in existing refinement JSON, default-disabled config. Source/decision/editor/media snapshots fence late writes; central plan resolver preserves owner flags and explicit edits across review/editor/publication. presentation_plan.py v2 admits full ID accounting and bounded verifiable edits; any field over 100 candidate IDs or structural limit falls back without truncation. KEEP-only acknowledgement preserves applied placement, actual edits invalidate it. No automatic paid retry; provider accounting follows actual OpenRouter reservation. No new schema migration.
- DEV-451 broad regression: pipeline_compare.py freezes accepted candidates and exact code/prompt/input hashes for A legacy v11 / B deterministic preservation / C admitted Astra, two trials. Empty inputs stay explicit skips; raw and effective outputs remain separate. No extraction/OCR rerun, gold sent to model, holdout access or automatic adoption.

- DEV-453 OCR recovery: sanitized crop-level Item.diagnostics checkpoints and three-total-attempt transient recovery through existing budgeted paid_vision_call. Unknown uncertainty/crash is not automatically resent. Successful checkpoints can cross explicit retry only with exact source/revision/sanitization/image/prompt/model binding. Every retry has its own reservation; unknown charges remain reserved. No UI/publication/schema changes.

- DEV-452 processing.issues tracks latest source/revision/sanitization/work-scope attempts. Private review exposes additive processingIssues; all publish/apply-all paths call require_complete under existing locks. Explicit whole-source removal resolves that source only. No synthetic success or review-checkbox bypass. Evaluation_outcomes separately reports operational delivery failures, partial-processing uncertainty and content/scoring misses without changing frozen scores.

- DEV-451 evaluation_replacements: processing-only eligibility and chronological first-success selection, max2 replacements; no score/gold input to selection. evaluation_outcomes exposes diagnostic content denominators/unmeasured counts alongside unchanged end-to-end delivery. Configured caps are disclosed scope limits; partial runtime read failures are not diagnostic. Valid empty and all-candidate rejection remain diagnostic poor content outcomes. Private targeted runner reconstructs original frozen commit and shares existing budget; user executes paid stage.

DEV-484: source-proven candidate paragraphs and full continuation chains preserve source words/evidence before module display. Plain-text s0 span IDs share the numeric adjacency contract. Mixed appearance/taste sentences route as a single general product description, retaining context review. Existing owner flags must be visible in owner preview; do not treat flagged content as undetected or mutate frozen benchmarks.

## DEV-485 사유별 생산자 확인
FEAT-03/04/07 및 AC-SRC-2/3/5/9/10/11: reviewPrompts는 사유별 질문·설명·심각도·확인 기록 문구를 제공한다. 기존 reviewExplanations 호환을 유지한다. 확인 버튼은 기존 검토 저장 경로를 사용하고 성공 뒤 완료 표시하며, 연결 문단의 모든 KEEP 결정이 같은 배치를 승인하면 연결을 유지한다. 사용 제한은 단순 확인으로 통과시키지 않는다. UI는 일반 황색/중요 산호색과 기호·문구를 함께 사용한다.

### DEV-464 saved source layout integration (local r006 recovery)
Preserve the validated source-guided renderer as an optional page design. Store its bounded sections, source media and caption/text links with the existing private page snapshot JSON (no migration). Workspace validation rejects dangling text/photo references and media outside the product's allowed photos. Publication retains design metadata and resolves only publicly referenced photos; authenticated private previews resolve the same owned media. Legacy pages without design keep the existing rendering. A saved-layout page uses a versioned workspace reference at final initial-sale submission; rebase sales-term version changes only when the underlying page still exactly matches its published baseline. Source-copy workspaces retain their existing source-completeness and owner-review gates.

Local recovery editor uses the actual private workspace endpoints and inline editing in the same source-guided layout, with photo replace/remove and explicit private save; it is not an arbitrary-upload generation implementation. User-confirmed r006 fixture and source bytes remain local/ignored. No static fixture is presented as a fresh generation result.

### DEV-452 combined setup and source-bound decisions
Setup/generate lock batch→product through workspace ownership, fence workspace and source versions, preserve partial private inputs in server-owned setupInputs, and freeze canonical producerInputs with run.targets. Existing product validators apply complete sale settings; partial inputs cannot borrow older sale values to pass final submission. Review decisions are server-owned passage/context hashes, saved atomically with pending edits. Changed passages reopen review; caption omission retains owned media. sourceProcessingIncomplete is independent of sourceReviewRequired and cannot be cleared by ordinary PUT or confirmation. Saved r006 recovery remains a partial example, not arbitrary-upload generation acceptance.

## DEV-591 휴대폰 사진을 IMAGE_LIMIT로 거절하지 않기 (2026-12-08)

FEAT-03 · AC-SRC-8/9. 작업 기록은 `tasks/DEV-591.md`.

| 날짜 | 구현 결정 | 이유 | 관련 AC |
| --- | --- | --- | --- |
| 2026-12-08 | 분석 자료(`preprocess.parse`)와 상품사진(`photos._open`)은 `preprocess.open_image` 하나로 연다 | 두 경로의 거절 조건이 따로 놀아 한쪽만 고쳐지는 일을 막음 | AC-SRC-8/9 |
| 2026-12-08 | 여러 장이 든 파일(HDR JPEG의 MPF 보조 이미지, 움직이는 WebP, HEIC 묶음)은 첫 장·대표 이미지만 쓴다. HEIC 묶음 brand(heim/heis/hevm/hevs)도 받는다 | 요즘 휴대폰 기본 사진이 `n_frames != 1`로 거절되던 원인 | AC-SRC-8 |
| 2026-12-08 | 4천만 화소 초과는 줄인다: JPEG는 `draft`로 40MP 이하가 되는 가장 작은 축소(1/2·1/4·1/8)로 디코딩하고, JPEG가 아닌 파일은 5천만 화소까지 통째로 디코딩해 줄인다. Pillow 헤더 상한은 2.6억 화소(`MAX_IMAGE_PIXELS` 1.3억)로 올린다 | 50~200MP 사진 지원과 디코딩 메모리 상한을 함께 지킴 | AC-SRC-8 |
| 2026-12-08 | 쪽마다 `_upright` 뒤 `fit_for_ocr`로 OCR 줄 수(40)를 넘지 않게 줄인다. `_tiled_ocr`의 `IMAGE_LIMIT`는 직접 호출 보호용으로만 남긴다 | 긴 세로 캡처가 거절되지 않고 읽히게 함. 저장 이미지도 같은 크기라 vision OCR crop 수(60)도 넘지 않음 | AC-SRC-8 |

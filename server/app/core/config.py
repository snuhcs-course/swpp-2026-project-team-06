"""환경 변수 설정. 이름은 server/.env.example이 원본이다."""

from functools import lru_cache
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# local에서만 쓰는 JWT 비밀값. local이 아니면 JWT_SECRET이 반드시 있어야 한다(이슈 #5).
LOCAL_JWT_SECRET = "local-dev-only-secret-do-not-use-in-production"

# USD per million tokens; shared by provider caps and pre-request reservations.
SOURCE_OPENROUTER_PRICES = {
    "anthropic/claude-haiku-4.5": (1.0, 5.0),
    "google/gemini-3.1-flash-lite": (0.25, 1.5),
    "google/gemini-3-flash-preview": (0.5, 3.0),
    "openai/gpt-6.1-sol": (2.0, 10.0),
    "openai/gpt-6.2-astra": (8.0, 40.0),
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_ignore_empty=True, extra="ignore", hide_input_in_errors=True
    )

    app_env: str = "local"

    # 로컬 기본값은 docker-compose.yml의 PostgreSQL과 같다.
    database_url: str = "postgresql+psycopg://farmclub:farmclub@localhost:5432/farmclub"

    @field_validator("database_url")
    @classmethod
    def _psycopg_driver(cls, value: str) -> str:
        """Railway 등은 `postgresql://`·`postgres://`를 준다. 드라이버를 psycopg 3으로 고정한다."""
        for scheme in ("postgresql://", "postgres://"):
            if value.startswith(scheme):
                return "postgresql+psycopg://" + value[len(scheme) :]
        return value

    # 인증 (ADR 0009 Mock 로그인, ADR 0003 카카오는 I2)
    jwt_secret: str = ""
    jwt_ttl_minutes: int = 60 * 24 * 7
    # 운영 기본값은 꺼짐. 켜려면 환경 변수로 명시한다(ADR 0009).
    mock_login_enabled: bool = False
    kakao_rest_api_key: str = ""
    kakao_client_secret: str = ""

    # 앱 주소: CORS, 공유 링크 이동(ADR 0006)
    consumer_app_url: str = "http://localhost:8081"
    producer_app_url: str = "http://localhost:8082"
    # 같은 앱을 여는 다른 주소(쉼표 구분, DEV-236). 운영은 Vercel 기본 주소(테스트용, PostHog 꺼짐).
    # CORS·카카오 복귀 주소 검증만 받고, 공유 링크 등 대표 주소는 위 두 값만 쓴다. 비면 기존과 같다.
    consumer_app_alt_urls: str = ""
    producer_app_alt_urls: str = ""
    # 공유 링크 /s/farms/<id>의 앞부분(ADR 0012). 운영은 https://farmclub.kr
    # (소비자 앱이 /s/를 서버로 프록시). 비우면 요청이 들어온 서버 주소를 쓴다.
    share_base_url: str = ""

    # 서버 오류 보고(DEV-498). 공개 프로젝트 키(phc_...). 비면 보내지 않는다.
    # 수집 주소(us.i.posthog.com)라 DEV-307의 조회 주소 posthog_host(us.posthog.com)와 따로 둔다.
    posthog_project_api_key: SecretStr = SecretStr("")
    posthog_capture_host: str = "https://us.i.posthog.com"

    # AI (ADR 0004). 키가 없으면 AI 초안은 실패로 처리한다(AC-03-3).
    anthropic_api_key: str = ""
    # spec-check(CI)가 실행 비용을 보고할 때 쓰는 공유 토큰(DEV-144). 비우면 보고 API가 503.
    spec_check_usage_token: str = ""
    ai_model: str = "claude-haiku-4-5"
    ai_draft_timeout_seconds: float = 20.0
    # FEAT-13 E1의 8초는 응답 전체 기준이다. 모델 호출만 8초를 다 쓰면 응답이 8초를 넘으므로
    # 저장·전달 처리 여유를 두고 7.5초로 끊는다(DEV-180, I3-AIGUARD-03에서 8.02초 관측).
    ai_answer_timeout_seconds: float = 7.5

    source_presentation_enabled: bool = False
    source_analysis_enabled: bool = False
    source_analysis_provider: str = "mock"
    source_analysis_model: str = "google/gemini-3-flash-preview"
    openrouter_api_key: str = ""
    source_visual_model: str = ""
    source_openai_fallback_model: str = ""
    source_budget_usd: float = 5.0
    source_evaluation_budget_usd: float = 1.0
    source_evaluation: bool = False
    source_max_output_tokens: int = 8000
    openai_api_key: str = ""
    source_storage: str = "local"
    source_storage_dir: str = ".artifacts/private-sources"
    source_r2_endpoint: str = ""
    source_r2_bucket: str = ""
    source_r2_access_key: str = ""
    source_r2_secret_key: str = ""
    source_ocr_concurrency: int = Field(default=4, ge=1, le=8)
    source_ocr_model_dir: str = ""
    source_ocr_model_sha256: str = ""
    source_parser_timeout: int = 120
    source_parser_memory_mb: int = 1024

    @model_validator(mode="after")
    def _source_settings(self) -> "Settings":
        if self.source_analysis_enabled:
            if (
                self.source_presentation_enabled
                and self.source_analysis_provider != "mock"
                and not self.openrouter_api_key
            ):
                raise ValueError("OPENROUTER_API_KEY is required for source presentation")
            if self.source_analysis_provider not in ("mock", "openai", "openrouter"):
                raise ValueError("Invalid source analysis provider")
            if not (
                0 < self.source_budget_usd <= 100
                and 0 < self.source_evaluation_budget_usd <= self.source_budget_usd
            ):
                raise ValueError("Invalid source budget limits")
            if not 256 <= self.source_max_output_tokens <= 8000:
                raise ValueError("Invalid source output token limit")
            if self.source_analysis_provider == "openrouter" and (
                not self.openrouter_api_key
                or self.source_analysis_model not in SOURCE_OPENROUTER_PRICES
                or self.source_analysis_model
                in {"openai/gpt-6.2-astra", "anthropic/claude-haiku-4.5"}
            ):
                raise ValueError("OpenRouter key and budget-qualified model are required")
            if self.source_analysis_provider == "openai" and not self.openai_api_key:
                raise ValueError("OPENAI_API_KEY is required for source analysis")
            if self.app_env != "local" and self.source_analysis_provider == "mock":
                raise ValueError("Mock source analysis is local-only")
        # 공개 미디어(DEV-102)도 같은 저장소를 쓰므로 자료 분석을 꺼도 검사한다.
        if self.source_storage not in ("local", "r2"):
            raise ValueError("Invalid source storage")
        if self.app_env != "local" and self.source_storage != "r2":
            raise ValueError("Private R2 storage is required outside local")
        if self.source_storage == "r2" and not all(
            (
                self.source_r2_endpoint,
                self.source_r2_bucket,
                self.source_r2_access_key,
                self.source_r2_secret_key,
            )
        ):
            raise ValueError("Private R2 source storage is not configured")
        return self

    # 홈 (FEAT-06). 시즌 히어로는 설정 값, 운영자 관리는 I2.
    home_recommend_limit: int = 6
    home_hero_product_id: str = "p-house"

    # 관리자 활동 로그의 PostHog 이벤트(DEV-307). 읽기 전용 개인 API 키와 프로젝트 ID가 모두 있을
    # 때만 조회한다. 키는 로그·응답에 남기지 않는다. 호스트는 조회 API 주소(앱 수집 주소
    # us.i.posthog.com을 넣어도 us.posthog.com으로 바꿔 쓴다).
    posthog_personal_api_key: SecretStr = SecretStr("")
    posthog_project_id: str = ""
    posthog_host: str = "https://us.posthog.com"

    # 무통장 입금 기한(시간). 입금 안내 시각부터 세고, 지나면 자동 취소·물량 해제(R-28).
    deposit_deadline_hours: int = 24

    # 데모·테스트용 고정 시각(ISO 8601). 비면 실제 시각을 쓴다.
    fixed_now: str = ""

    # 농가 주문 알림(DEV-495, FEAT-18). none이면 보내지 않고 알림 행을 SKIPPED로 남긴다(기본).
    # sens(네이버 클라우드 SENS 알림톡)일 때만 아래 값을 쓴다. 키·서명은 로그·응답에 남기지 않는다.
    # 값은 사람이 Railway에만 넣는다
    notify_provider: str = "none"
    # 네이버 클라우드 API 인증키(콘솔 My Account > 계정 및 보안 관리 > 접근 관리, 서브 계정 권장)
    ncp_access_key: SecretStr = SecretStr("")
    ncp_secret_key: SecretStr = SecretStr("")
    # SENS 프로젝트의 Biz Message 서비스 아이디(ncp:kkobizmsg:kr:...:sens),
    # 카카오톡 채널 아이디(@...)
    sens_alimtalk_service_id: str = ""
    sens_plus_friend_id: str = ""
    # 대체 문자 발신번호(SENS 콘솔에 등록한 번호)
    sens_sender_number: str = ""
    # 검수 승인된 알림톡 템플릿 코드. 문구를 바꾸면 새 템플릿을 검수받고
    # notifications/templates.py와 이 값을 함께 바꾼다
    sens_template_order_awaiting_deposit: str = ""
    sens_template_deposit_reported: str = ""
    # 남용·비용 막기: 농가당 1시간, 서버 전체 하루(KST 0시 기준) 보낸 건수 한도
    notify_farm_hourly_limit: int = Field(default=30, ge=1)
    notify_daily_limit: int = Field(default=1000, ge=1)

    @model_validator(mode="after")
    def _notify_settings(self) -> "Settings":
        if self.notify_provider not in ("none", "sens"):
            raise ValueError("NOTIFY_PROVIDER는 none 또는 sens예요.")
        if self.notify_provider == "sens" and self.app_env != "local" and not all(
            (
                self.ncp_access_key.get_secret_value(),
                self.ncp_secret_key.get_secret_value(),
                self.sens_alimtalk_service_id,
                self.sens_plus_friend_id,
                self.sens_sender_number,
                self.sens_template_order_awaiting_deposit,
                self.sens_template_deposit_reported,
            )
        ):
            # 어느 값이 비었는지만 알 수 있게 이름만 적는다(값은 적지 않는다)
            raise ValueError("NOTIFY_PROVIDER=sens인데 NCP_*·SENS_* 설정이 비어 있어요.")
        return self

    @field_validator("consumer_app_alt_urls", "producer_app_alt_urls")
    @classmethod
    def _alt_urls_are_origins(cls, value: str) -> str:
        """보조 주소는 출처(scheme://호스트[:포트])만 받는다.

        `*`가 섞이면 CORS가 모든 출처를 연다.
        """
        for url in _split_urls(value):
            parts = urlsplit(url)
            if (
                parts.scheme not in {"http", "https"}
                or not parts.netloc
                or "*" in url
                or parts.path
                or parts.query
                or parts.fragment
            ):
                raise ValueError(f"앱 보조 주소는 http(s)://호스트[:포트]만 적어요: {url}")
        return value

    def app_urls(self, app: str) -> list[str]:
        """그 앱(consumer·producer)을 여는 주소. 첫째가 대표 주소, 뒤는 보조 주소(DEV-236)."""
        if app == "consumer":
            main, alt = self.consumer_app_url, self.consumer_app_alt_urls
        elif app == "producer":
            main, alt = self.producer_app_url, self.producer_app_alt_urls
        else:
            raise ValueError(f"알 수 없는 앱: {app}")
        urls: list[str] = []
        for url in [main.rstrip("/"), *_split_urls(alt)]:
            if url and url not in urls:
                urls.append(url)
        return urls

    def app_origins(self) -> list[str]:
        """CORS 허용 출처: 두 앱의 대표 주소와 보조 주소."""
        return [*self.app_urls("consumer"), *self.app_urls("producer")]

    @model_validator(mode="after")
    def _require_jwt_secret(self) -> "Settings":
        if not self.jwt_secret:
            if self.app_env != "local":
                raise ValueError("JWT_SECRET이 비어 있어요. local이 아니면 꼭 설정해야 해요.")
            self.jwt_secret = LOCAL_JWT_SECRET
        return self


def _split_urls(value: str) -> list[str]:
    """쉼표로 나눈 주소 목록. 공백·빈 칸은 버리고 끝의 /는 뗀다."""
    return [u.strip().rstrip("/") for u in value.split(",") if u.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

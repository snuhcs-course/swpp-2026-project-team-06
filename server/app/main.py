from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

from app.accounts import passwords
from app.accounts.router import admin_router as accounts_admin_router
from app.accounts.router import router as accounts_router
from app.admin.activity import router as admin_activity_router
from app.admin.ai_usage import report_router as spec_check_report_router
from app.admin.ai_usage import router as admin_ai_usage_router
from app.admin.broadcasts import router as admin_broadcasts_router
from app.admin.farm_overview import router as admin_farm_overview_router
from app.admin.farm_status import producers_router as admin_producer_status_router
from app.admin.farm_status import router as admin_farm_status_router
from app.admin.farms import router as admin_farms_router
from app.admin.home import router as admin_home_router
from app.admin.id_accounts import router as admin_id_accounts_router
from app.admin.router import router as admin_exceptions_router
from app.admin.support import router as admin_support_router
from app.admin.user_detail import router as admin_user_detail_router
from app.admin.users import router as admin_users_router
from app.ai.router import router as ai_router
from app.analytics.router import router as analytics_router
from app.catalog.router import admin_router as catalog_admin_router
from app.catalog.router import capacity_admin_router as catalog_capacity_admin_router
from app.catalog.router import router as catalog_router
from app.core.config import Settings, get_settings
from app.core.errors import install_error_handlers
from app.core.server_time import HEADER as SERVER_TIME_HEADER
from app.core.server_time import ServerTimeMiddleware
from app.engagement.router import public_router as engagement_public_router
from app.engagement.router import router as engagement_router
from app.farms.router import home_router
from app.farms.router import router as farms_router
from app.farms.share import router as farm_share_router
from app.media.router import router as media_router
from app.messaging.router import router as messaging_router
from app.notifications import worker as notification_worker
from app.notifications.router import router as admin_notifications_router
from app.orders.router import admin_router as orders_admin_router
from app.orders.router import router as orders_router
from app.source_analysis.middleware import SourceRequestMiddleware
from app.source_analysis.publish import public_router as source_public_router
from app.source_analysis.router import config_router as source_config_router
from app.source_analysis.router import router as source_analysis_router


# 두 앱(웹)과 API는 다른 주소다. 앱 주소(대표 + 보조, DEV-236)만 허용한다.
def install_cors(target: FastAPI, settings: Settings) -> None:
    target.add_middleware(
        CORSMiddleware,
        allow_origins=settings.app_origins(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        # 다른 주소의 웹 앱이 읽을 수 있게 노출한다(DEV-229)
        expose_headers=[SERVER_TIME_HEADER],
        # 사전 확인(OPTIONS) 답을 브라우저가 2시간 기억한다(DEV-578, 크롬 상한).
        # Authorization 헤더 때문에 주소마다 사전 확인이 따로 나가고 운영 왕복이 약 0.45초다.
        # 기본값 600초면 10분마다 같은 사전 확인을 다시 보냈다.
        max_age=7200,
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    # 아이디 로그인 더미 해시를 미리 만든다(DEV-363). 첫 요청이 해시 비용을 더 내지 않게
    await run_in_threadpool(passwords.warm_up)
    # 농가 주문 알림 발송 루프(DEV-495). NOTIFY_PROVIDER=sens일 때만 돈다
    stop_notifications = notification_worker.start()
    try:
        yield
    finally:
        if stop_notifications is not None:
            await run_in_threadpool(stop_notifications)


app = FastAPI(title="Farmclub API", lifespan=lifespan)
app.add_middleware(SourceRequestMiddleware)
# 앱이 기한·날짜를 서버 시각으로 판단하게 모든 응답에 붙인다(DEV-229)
app.add_middleware(ServerTimeMiddleware)
install_error_handlers(app)
install_cors(app, get_settings())


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


for module_router in (
    accounts_router,
    home_router,
    engagement_router,
    engagement_public_router,
    farms_router,
    catalog_router,
    orders_router,
    messaging_router,
    media_router,
    ai_router,
    analytics_router,
    source_config_router,
    source_analysis_router,
    source_public_router,
):
    app.include_router(module_router, prefix="/api")

app.include_router(farm_share_router)
# CI(spec-check)가 실행 비용을 보고한다. 운영자 JWT가 아니라 공유 토큰으로 받는다(DEV-144).
app.include_router(spec_check_report_router)

# 운영자 관리 API는 /admin 아래(ADR 0008). 모든 경로가 ADMIN 역할을 검사한다.
for admin_router in (
    accounts_admin_router,
    catalog_admin_router,
    catalog_capacity_admin_router,
    orders_admin_router,
    admin_exceptions_router,
    admin_farms_router,
    admin_users_router,
    admin_user_detail_router,
    admin_support_router,
    admin_ai_usage_router,
    # DEV-307: 농가 정지·풀기·되돌리기·이력, 사용자 활동 로그, 홈 건수
    admin_farm_status_router,
    admin_farm_overview_router,
    admin_broadcasts_router,
    admin_producer_status_router,
    admin_activity_router,
    admin_home_router,
    # DEV-363: 운영자가 만드는 아이디 계정(공개 가입 없음)
    admin_id_accounts_router,
    # DEV-495: 농가 주문 알림 조회·FAILED 재시도
    admin_notifications_router,
):
    app.include_router(admin_router)

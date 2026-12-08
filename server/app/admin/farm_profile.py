"""운영자 농가 프로필 수정(AC-23-21, DEV-593).

생산자 동의를 받은 뒤 농가 이름·지역·소개·대표 사진·농가 페이지를 고친다. 검증은 생산자의
농가 수정(FarmPatch)과 같다. 입금 계좌·연락처·승인 상태는 받지 않는다.
"""

from pydantic import Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.admin.service import run_manager_action
from app.core.detail import DetailContent, MediaUri
from app.core.errors import not_found
from app.core.schemas import CamelModel
from app.farms.models import Farm

NOTICE = (
    "farmclub 운영팀이 농가 프로필을 다듬었어요. 바뀐 내용은 소비자 앱의 농가 페이지에서 확인할 수 "
    "있어요. 고치고 싶은 곳이 있으면 이 대화방으로 알려 주세요."
)


class FarmProfileInput(CamelModel):
    reason: str = Field(min_length=1, max_length=500)
    name: str | None = Field(default=None, max_length=100)
    region: str | None = Field(default=None, max_length=100)
    intro: str | None = Field(default=None, max_length=3000)
    photo: MediaUri | None = None
    detail_content: DetailContent | None = None

    @field_validator("reason")
    @classmethod
    def meaningful_reason(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("변경 사유를 적어 주세요.")
        return value.strip()

    @field_validator("name", "region")
    @classmethod
    def not_blank(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("비워 둘 수 없어요")
        return value.strip() if value is not None else None


class FarmProfileResult(CamelModel):
    farm_id: str
    changed: list[str]
    notified: bool


def edit_profile(db: Session, admin_id: str, farm_id: str, body: FarmProfileInput, key):
    def run(_: str) -> FarmProfileResult:
        from app.messaging import support

        farm = db.scalar(
            select(Farm)
            .where(Farm.id == farm_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if farm is None:
            raise not_found("농가를 찾을 수 없어요.")
        sent = body.model_fields_set
        after = {
            field: getattr(body, field)
            for field in ("name", "region", "intro")
            if field in sent and getattr(body, field) is not None
        }
        if "photo" in sent:  # null이면 대표 사진을 지운다(생산자 수정과 같음)
            after["photo"] = body.photo
        if "detail_content" in sent and body.detail_content is not None:
            after["detail_content"] = body.detail_content.model_dump(by_alias=True)
        changed = [f for f, v in after.items() if getattr(farm, f) != v]
        for field in changed:
            setattr(farm, field, after[field])
        notified = False
        if changed:
            db.flush()
            if farm.approval_status in support.SUPPORT_STATUSES:
                support.farm_support_thread(db, farm, lock=True)
                support.operator_send(db, farm.id, NOTICE)
                notified = True
        return FarmProfileResult(farm_id=farm.id, changed=changed, notified=notified)

    return run_manager_action(
        db,
        actor_id=admin_id,
        action="farm.profile_edit",
        target_type="farm",
        target_id=farm_id,
        scope=f"farm-profile:{farm_id}",
        key=key,
        body=body.model_dump(by_alias=True, exclude_unset=True),
        run=run,
    )

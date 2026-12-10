"""운영자 대리 로그인(AC-23-22·23, DEV-597).

상품 등록을 어려워하는 농가를 대신해 운영자가 생산자 앱에서 옵션·가격·물량·계좌·초안을 다룰 수
있게, 카카오로 가입한 생산자 계정에 임시 아이디 로그인을 붙였다가 끝나면 뗀다. 생산자 앱의 검사를
그대로 거친다. 생산자의 카카오 로그인은 붙일 때 끊지 않는다.

평문 비밀번호는 응답에 한 번만 나가고 멱등 저장소·감사에 남지 않는다(DEV-439 id-credentials와 같음).
"""

import logging

from pydantic import Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.accounts import passwords
from app.accounts import service as accounts
from app.accounts.models import User
from app.accounts.schemas import TemporaryPasswordView
from app.admin.models import ManagerEvent
from app.core.clock import now
from app.core.errors import conflict, invalid, not_found
from app.core.ids import new_id
from app.core.schemas import CamelModel
from app.farms.models import Farm

logger = logging.getLogger(__name__)

GRANTED = "user.operator_login_granted"
REVOKED = "user.operator_login_revoked"
GRANT_NOTICE = (
    "farmclub 운영팀이 상품 등록을 돕기 위해 잠시 농가 계정으로 들어가요. 작업이 끝나면 알려 "
    "드릴게요. 카카오 로그인은 그대로 쓰실 수 있어요."
)
REVOKE_NOTICE = (
    "farmclub 운영팀의 상품 등록 도움이 끝났어요. 앱에서 로그인이 풀렸다면 카카오로 다시 "
    "로그인해 주세요."
)


def _meaningful(value: str) -> str:
    if not value.strip():
        raise ValueError("사유를 적어 주세요.")
    return value.strip()


class OperatorLoginInput(CamelModel):
    username: str = Field(max_length=64)
    reason: str = Field(min_length=1, max_length=500)

    _reason = field_validator("reason")(_meaningful)


class OperatorLoginRevokeInput(CamelModel):
    reason: str = Field(min_length=1, max_length=500)

    _reason = field_validator("reason")(_meaningful)


class OperatorLoginRevoked(CamelModel):
    user_id: str
    revoked: bool


def _locked_producer(db: Session, user_id: str) -> tuple[User, Farm]:
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None:
        raise not_found("사용자를 찾을 수 없어요.")
    farm = db.scalar(select(Farm).where(Farm.producer_id == user.id))
    if (
        farm is None
        or user.role != "PRODUCER"
        or user.deleted_at is not None
        or user.uat_closed_at is not None
        or user.kakao_id is None
    ):
        raise conflict(
            "NOT_ELIGIBLE_PRODUCER",
            "농가가 있는 카카오 가입 생산자 계정만 대리 로그인을 붙일 수 있어요.",
        )
    return user, farm


def last_event(db: Session, user_id: str) -> ManagerEvent | None:
    """이 계정의 마지막 붙이기·떼기 감사. 관리자 농가 상세(DEV-601)도 이것으로 붙은 때를 읽는다."""
    return db.scalar(
        select(ManagerEvent)
        .where(
            ManagerEvent.target_type == "user",
            ManagerEvent.target_id == user_id,
            ManagerEvent.event_type.in_((GRANTED, REVOKED)),
        )
        .order_by(ManagerEvent.created_at.desc(), ManagerEvent.id.desc())
        .limit(1)
    )


def _granted(db: Session, user_id: str) -> bool:
    """이 계정의 아이디 로그인이 이 기능으로 붙인 것인지(마지막 기록이 붙이기인지)."""
    last = last_event(db, user_id)
    return last is not None and last.event_type == GRANTED


def _audit(db: Session, admin_id: str, user_id: str, event_type: str, summary: dict) -> None:
    event_id = new_id("manager-event")
    at = now()
    db.add(
        ManagerEvent(
            id=event_id,
            event_type=event_type,
            actor_id=admin_id,
            target_type="user",
            target_id=user_id,
            scope=f"operator-login:{user_id}",
            idempotency_key=f"issued:{event_id}",
            original_body={},
            request_summary=summary,
            status="SUCCEEDED",
            retryable=False,
            attempts=1,
            result={"status": "ISSUED" if event_type == GRANTED else "REVOKED"},
            created_at=at,
            updated_at=at,
        )
    )


def _notify(db: Session, farm: Farm, text: str) -> None:
    from app.messaging import support

    if farm.approval_status in support.SUPPORT_STATUSES:
        support.farm_support_thread(db, farm, lock=True)
        support.operator_send(db, farm.id, text)


def grant(db: Session, admin_id: str, user_id: str, body: OperatorLoginInput):
    user, farm = _locked_producer(db, user_id)
    if user.username is not None or user.password_hash is not None:
        raise conflict(
            "ID_CREDENTIALS_ALREADY_PROVISIONED", "이미 아이디 로그인이 있는 계정이에요."
        )
    username = passwords.normalize_username(body.username)
    if error := passwords.username_error(username):
        raise invalid({"username": error})
    taken = db.scalar(
        select(User.id).where(
            User.username == username, User.role == user.role, User.deleted_at.is_(None)
        )
    )
    if taken is not None:
        raise invalid({"username": "이미 쓰는 아이디예요"})
    value = passwords.temporary_password()
    user.username = username
    user.password_hash = passwords.hash_password(value)
    # 생산자의 카카오 세션이 막히거나 끊기지 않게 비밀번호 변경 강제·토큰 버전 올리기를 하지 않는다
    user.must_change_password = False
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise invalid({"username": "이미 쓰는 아이디예요"}) from None
    _audit(db, admin_id, user.id, GRANTED, {"reason": body.reason, "username": username})
    _notify(db, farm, GRANT_NOTICE)
    db.commit()
    try:
        accounts.unlock_login(user.role, username)
    except Exception:  # noqa: BLE001 - 커밋된 자격 증명 응답을 잃지 않게
        logger.warning("operator login granted but unlock failed for %s", user_id)
    return TemporaryPasswordView(
        user_id=user.id, username=username, temporary_password=value, must_change_password=False
    )


def revoke(db: Session, admin_id: str, user_id: str, body: OperatorLoginRevokeInput):
    user, farm = _locked_producer(db, user_id)
    if user.username is None or not _granted(db, user.id):
        raise conflict("OPERATOR_LOGIN_NOT_GRANTED", "대리 로그인을 붙인 계정이 아니에요.")
    username = user.username
    user.username = None
    user.password_hash = None
    user.must_change_password = False
    # 운영자 세션을 끝낸다. 같은 계정이라 생산자도 카카오로 다시 로그인해야 한다
    user.token_version += 1
    db.flush()
    _audit(db, admin_id, user.id, REVOKED, {"reason": body.reason, "username": username})
    _notify(db, farm, REVOKE_NOTICE)
    db.commit()
    try:
        accounts.unlock_login(user.role, username)
    except Exception:  # noqa: BLE001
        logger.warning("operator login revoked but unlock failed for %s", user_id)
    return OperatorLoginRevoked(user_id=user.id, revoked=True)

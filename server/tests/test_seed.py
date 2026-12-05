"""DEV-171: seed truth must survive failed T12 tests and worker restarts."""

from sqlalchemy import select

from app.catalog.models import Product
from app.core.db import Base, get_sessionmaker
from app.core.seed import seed_product


def database_state():
    with get_sessionmaker()() as db:
        return {
            table.name: list(db.execute(select(table).order_by(*table.primary_key)).mappings())
            for table in Base.metadata.sorted_tables
        }


def pollute_product(db):
    product = db.get(Product, "p-house")
    product.name = "테스트 감귤"
    product.description = "T12 소개"
    product.photos = ["/api/source-media/t12"]
    product.info = {"origin": "T12"}
    product.detail_content = {"blocks": [{"type": "text", "text": "T12"}]}
    product.module_detail = {"schemaVersion": 1, "modules": [{"id": "hero", "texts": []}]}
    product.version += 10
    product.sales_paused = True
    product.reject_reason = "T12"
    product.shipping_fee = 1234
    product.measured_brix = None


def test_AC_SRC_9_seed_product_restores_all_columns_and_preserves_related_seed_rows():
    expected = database_state()
    with get_sessionmaker()() as db, db.begin():
        pollute_product(db)
        db.flush()
        restored = seed_product(db, "p-house")
        assert restored.module_detail is None
        assert restored.detail_content is None
        assert restored.version == 1
    assert database_state() == expected

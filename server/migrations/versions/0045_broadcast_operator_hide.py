"""Operator hiding on broadcasts (DEV-602, FEAT-23 AC-23-31).

Three nullable columns, no default and no backfill: adding them is a catalog-only change and
does not rewrite broadcasts. operator_hidden_at NULL means the broadcast is not hidden.
"""

import sqlalchemy as sa
from alembic import op

revision = "0045"
down_revision = "0044"
branch_labels = depends_on = None


def upgrade():
    op.add_column(
        "broadcasts", sa.Column("operator_hidden_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("broadcasts", sa.Column("operator_hidden_by", sa.String(64), nullable=True))
    op.add_column("broadcasts", sa.Column("operator_hidden_reason", sa.Text(), nullable=True))


def downgrade():
    op.drop_column("broadcasts", "operator_hidden_reason")
    op.drop_column("broadcasts", "operator_hidden_by")
    op.drop_column("broadcasts", "operator_hidden_at")

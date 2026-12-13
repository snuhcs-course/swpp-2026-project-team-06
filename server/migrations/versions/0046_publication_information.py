"""Product information v1; old rows stay unclassified legacy, no invented facts."""

import sqlalchemy as sa
from alembic import op

revision = "0046"
down_revision = "0045"
branch_labels = depends_on = None


def upgrade():
    op.add_column(
        "products",
        sa.Column(
            "publication_information",
            sa.JSON(),
            nullable=False,
            server_default='{"policyVersion":0}',
        ),
    )
    # Future SQL inserts follow v1; existing rows retain legacy metadata only.
    op.alter_column(
        "products", "publication_information", server_default='{"policyVersion":1}'
    )


def downgrade():
    op.drop_column("products", "publication_information")

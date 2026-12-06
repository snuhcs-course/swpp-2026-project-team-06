"""Composite index (thread_id, seq) on thread_messages for per-thread latest messages (DEV-581).

Plain CREATE INDEX (no CONCURRENTLY, no earlier migration uses it): it holds a SHARE lock on
thread_messages while it builds, so message inserts/edits wait; reads keep working.
"""

from alembic import op

revision = "0044"
down_revision = "0043"
branch_labels = depends_on = None


def upgrade():
    op.create_index("ix_thread_messages_thread_id_seq", "thread_messages", ["thread_id", "seq"])


def downgrade():
    op.drop_index("ix_thread_messages_thread_id_seq", table_name="thread_messages")

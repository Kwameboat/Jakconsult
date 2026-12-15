"""Add CPD attendance register and programme evaluations

``cpd_attendance``: one row per participant per programme day present.
``cpd_evaluation``: one evaluation per participant per programme.

Revision ID: c7p1d2a3t4e5
Revises: r3p0b1k5m8c2
Create Date: 2026-12-15

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel  # noqa: F401


revision: str = 'c7p1d2a3t4e5'
down_revision: Union[str, None] = 'r3p0b1k5m8c2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    tables = set(sa.inspect(op.get_bind()).get_table_names())

    if 'cpd_attendance' not in tables:
        op.create_table(
            'cpd_attendance',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('org_id', sa.Integer(), sa.ForeignKey('organization.id', ondelete='CASCADE'), nullable=False),
            sa.Column('course_id', sa.Integer(), sa.ForeignKey('course.id', ondelete='CASCADE'), nullable=False),
            sa.Column('user_id', sa.Integer(), sa.ForeignKey('user.id', ondelete='CASCADE'), nullable=False),
            sa.Column('session_date', sa.String(10), nullable=False),
            sa.Column('marked_by_user_id', sa.Integer(), sa.ForeignKey('user.id', ondelete='SET NULL'), nullable=True),
            sa.Column('creation_date', sa.String(), nullable=False, server_default=''),
            sa.UniqueConstraint('course_id', 'user_id', 'session_date', name='uq_cpd_attendance_day'),
        )
        op.create_index('ix_cpd_attendance_course', 'cpd_attendance', ['course_id'])

    if 'cpd_evaluation' not in tables:
        op.create_table(
            'cpd_evaluation',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('org_id', sa.Integer(), sa.ForeignKey('organization.id', ondelete='CASCADE'), nullable=False),
            sa.Column('course_id', sa.Integer(), sa.ForeignKey('course.id', ondelete='CASCADE'), nullable=False),
            sa.Column('user_id', sa.Integer(), sa.ForeignKey('user.id', ondelete='CASCADE'), nullable=False),
            sa.Column('relevance', sa.Integer(), nullable=False),
            sa.Column('facilitation', sa.Integer(), nullable=False),
            sa.Column('organisation', sa.Integer(), nullable=False),
            sa.Column('overall', sa.Integer(), nullable=False),
            sa.Column('would_recommend', sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column('comments', sa.Text(), nullable=False, server_default=''),
            sa.Column('creation_date', sa.String(), nullable=False, server_default=''),
            sa.Column('update_date', sa.String(), nullable=False, server_default=''),
            sa.UniqueConstraint('course_id', 'user_id', name='uq_cpd_evaluation_user'),
        )
        op.create_index('ix_cpd_evaluation_course', 'cpd_evaluation', ['course_id'])


def downgrade() -> None:
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    for name in ('cpd_evaluation', 'cpd_attendance'):
        if name in tables:
            op.drop_table(name)

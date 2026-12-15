"""CPD records that are not derivable from certificates.

* ``CpdAttendance``: one row per participant per day present at an in-person
  or live CPD programme, marked by staff on the attendance register.
* ``CpdEvaluation``: a participant's evaluation of a programme they completed
  (the feedback a CPD provider reports to the Nursing and Midwifery Council).
"""

from typing import Optional

from sqlalchemy import Boolean, Column, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlmodel import Field, SQLModel


class CpdAttendance(SQLModel, table=True):
    __tablename__ = "cpd_attendance"
    __table_args__ = (
        UniqueConstraint("course_id", "user_id", "session_date", name="uq_cpd_attendance_day"),
        Index("ix_cpd_attendance_course", "course_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    org_id: int = Field(sa_column=Column(Integer, ForeignKey("organization.id", ondelete="CASCADE"), nullable=False))
    course_id: int = Field(sa_column=Column(Integer, ForeignKey("course.id", ondelete="CASCADE"), nullable=False))
    user_id: int = Field(sa_column=Column(Integer, ForeignKey("user.id", ondelete="CASCADE"), nullable=False))
    # ISO date (YYYY-MM-DD) of the programme day attended.
    session_date: str = Field(sa_column=Column(String(10), nullable=False))
    marked_by_user_id: Optional[int] = Field(
        default=None, sa_column=Column(Integer, ForeignKey("user.id", ondelete="SET NULL"), nullable=True)
    )
    creation_date: str = Field(default="", sa_column=Column(String, nullable=False, server_default=""))


class CpdEvaluation(SQLModel, table=True):
    __tablename__ = "cpd_evaluation"
    __table_args__ = (
        UniqueConstraint("course_id", "user_id", name="uq_cpd_evaluation_user"),
        Index("ix_cpd_evaluation_course", "course_id"),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    org_id: int = Field(sa_column=Column(Integer, ForeignKey("organization.id", ondelete="CASCADE"), nullable=False))
    course_id: int = Field(sa_column=Column(Integer, ForeignKey("course.id", ondelete="CASCADE"), nullable=False))
    user_id: int = Field(sa_column=Column(Integer, ForeignKey("user.id", ondelete="CASCADE"), nullable=False))
    # Ratings 1 (poor) to 5 (excellent).
    relevance: int = Field(sa_column=Column(Integer, nullable=False))
    facilitation: int = Field(sa_column=Column(Integer, nullable=False))
    organisation: int = Field(sa_column=Column(Integer, nullable=False))
    overall: int = Field(sa_column=Column(Integer, nullable=False))
    would_recommend: bool = Field(default=True, sa_column=Column(Boolean, nullable=False, server_default="true"))
    comments: str = Field(default="", sa_column=Column(Text, nullable=False, server_default=""))
    creation_date: str = Field(default="", sa_column=Column(String, nullable=False, server_default=""))
    update_date: str = Field(default="", sa_column=Column(String, nullable=False, server_default=""))

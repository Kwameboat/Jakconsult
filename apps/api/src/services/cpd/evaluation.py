"""Programme evaluations: participants rate a CPD programme they completed.

A learner can evaluate a programme once they hold its certificate (they can
update their answers later). Staff see averages and anonymous comments, and can
export them for the provider's report to the Nursing and Midwifery Council.
"""

from __future__ import annotations

import csv
import io
from datetime import datetime

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from src.db.courses.certifications import CertificateUser, Certifications
from src.db.courses.courses import Course
from src.db.cpd import CpdEvaluation
from src.db.users import PublicUser
from src.services.cpd.register import _editable_course

RATING_FIELDS = ("relevance", "facilitation", "organisation", "overall")


class EvaluationIn(BaseModel):
    relevance: int = Field(..., ge=1, le=5)
    facilitation: int = Field(..., ge=1, le=5)
    organisation: int = Field(..., ge=1, le=5)
    overall: int = Field(..., ge=1, le=5)
    would_recommend: bool = True
    comments: str = Field("", max_length=2000)


async def _course(db: AsyncSession, course_uuid: str) -> Course:
    course = (await db.execute(select(Course).where(Course.course_uuid == course_uuid))).scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return course


async def _holds_certificate(db: AsyncSession, course: Course, user_id: int) -> bool:
    row = (
        await db.execute(
            select(CertificateUser.id)
            .join(Certifications, Certifications.id == CertificateUser.certification_id)
            .where(Certifications.course_id == course.id, CertificateUser.user_id == user_id)
        )
    ).first()
    return row is not None


def _read(ev: CpdEvaluation) -> dict:
    return {
        **{f: getattr(ev, f) for f in RATING_FIELDS},
        "would_recommend": ev.would_recommend,
        "comments": ev.comments,
        "update_date": ev.update_date,
    }


async def get_my_evaluation(course_uuid: str, current_user: PublicUser, db: AsyncSession) -> dict | None:
    course = await _course(db, course_uuid)
    ev = (
        await db.execute(
            select(CpdEvaluation).where(CpdEvaluation.course_id == course.id, CpdEvaluation.user_id == current_user.id)
        )
    ).scalars().first()
    return _read(ev) if ev else None


async def submit_evaluation(course_uuid: str, body: EvaluationIn, current_user: PublicUser, db: AsyncSession) -> dict:
    course = await _course(db, course_uuid)
    if not await _holds_certificate(db, course, current_user.id):
        raise HTTPException(status_code=403, detail="You can evaluate a programme once you have completed it.")
    ev = (
        await db.execute(
            select(CpdEvaluation).where(CpdEvaluation.course_id == course.id, CpdEvaluation.user_id == current_user.id)
        )
    ).scalars().first()
    now = str(datetime.now())
    if ev is None:
        ev = CpdEvaluation(org_id=course.org_id, course_id=course.id, user_id=current_user.id, creation_date=now)
    for f in RATING_FIELDS:
        setattr(ev, f, getattr(body, f))
    ev.would_recommend = body.would_recommend
    ev.comments = body.comments.strip()
    ev.update_date = now
    db.add(ev)
    await db.commit()
    await db.refresh(ev)
    return _read(ev)


async def _evaluations(request: Request, course_uuid: str, current_user: PublicUser, db: AsyncSession):
    course = await _editable_course(request, course_uuid, current_user, db)
    rows = (
        await db.execute(
            select(CpdEvaluation).where(CpdEvaluation.course_id == course.id).order_by(CpdEvaluation.update_date.desc())  # type: ignore[attr-defined]
        )
    ).scalars().all()
    return course, list(rows)


async def evaluation_summary(request: Request, course_uuid: str, current_user: PublicUser, db: AsyncSession) -> dict:
    """Averages and anonymous comments for staff."""
    course, rows = await _evaluations(request, course_uuid, current_user, db)
    n = len(rows)
    averages = {f: (round(sum(getattr(r, f) for r in rows) / n, 2) if n else None) for f in RATING_FIELDS}
    return {
        "course": {"course_uuid": course.course_uuid, "name": course.name},
        "responses": n,
        "averages": averages,
        "recommend_rate": round(sum(1 for r in rows if r.would_recommend) / n, 3) if n else None,
        "comments": [{"text": r.comments, "overall": r.overall, "date": r.update_date[:10]} for r in rows if r.comments],
    }


async def evaluations_csv(request: Request, course_uuid: str, current_user: PublicUser, db: AsyncSession) -> str:
    """Anonymous responses, one row each: participants answer more honestly."""
    course, rows = await _evaluations(request, course_uuid, current_user, db)
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["Programme", "Submitted", "Relevance", "Facilitation", "Organisation", "Overall", "Would recommend", "Comments"])
    for r in rows:
        comment = r.comments or ""
        if comment[:1] in ("=", "+", "-", "@"):
            comment = "'" + comment
        w.writerow([course.name, r.update_date[:10], r.relevance, r.facilitation, r.organisation, r.overall,
                    "Yes" if r.would_recommend else "No", comment])
    return out.getvalue()

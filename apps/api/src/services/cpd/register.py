"""Attendance register and certificate issuing for in-person CPD programmes.

JAK Consult issues a certificate when a learner finishes every online activity.
A CPD workshop happens in a room instead, so staff need to see who registered,
mark who attended each day, and issue the certificates (and with them the CPD
points) themselves. Course editors only (``AccessAction.UPDATE`` on the course).

Participants are the learners enrolled on the course (a ``TrailRun``), plus
anyone already holding its certificate.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from src.db.courses.certifications import CertificateUser, Certifications
from src.db.courses.courses import Course
from src.db.cpd import CpdAttendance, CpdEvaluation
from src.db.trail_runs import StatusEnum, TrailRun
from src.db.user_organizations import UserOrganization
from src.db.users import PublicUser, User
from src.security.rbac import AccessAction, check_resource_access
from src.services.cpd.cpd import course_cpd, user_profile

# A programme longer than this is not a workshop: no day-by-day register.
MAX_SESSION_DAYS = 31
MAX_BATCH = 500


class AttendanceUpdate(BaseModel):
    user_ids: list[int] = Field(..., min_length=1, max_length=MAX_BATCH)
    session_date: date
    present: bool = True


class IssueCertificates(BaseModel):
    user_ids: list[int] = Field(..., min_length=1, max_length=MAX_BATCH)


class AddParticipant(BaseModel):
    email: str = Field(..., min_length=3, max_length=320)


async def _editable_course(request: Request, course_uuid: str, current_user: PublicUser, db: AsyncSession) -> Course:
    course = (await db.execute(select(Course).where(Course.course_uuid == course_uuid))).scalars().first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    await check_resource_access(request, db, current_user, course.course_uuid, AccessAction.UPDATE)
    return course


def session_dates(cpd: Optional[dict]) -> list[str]:
    """The programme's days from its CPD start and end dates."""
    if not cpd or not cpd.get("start_date"):
        return []
    start = date.fromisoformat(cpd["start_date"])
    end = date.fromisoformat(cpd.get("end_date") or cpd["start_date"])
    days = (end - start).days + 1
    if days < 1 or days > MAX_SESSION_DAYS:
        return [start.isoformat()]
    return [(start + timedelta(days=i)).isoformat() for i in range(days)]


async def _certification(db: AsyncSession, course: Course) -> Optional[Certifications]:
    return (await db.execute(select(Certifications).where(Certifications.course_id == course.id))).scalars().first()


async def _participant_ids(db: AsyncSession, course: Course, certification: Optional[Certifications]) -> dict[int, dict]:
    """user_id -> {enrolled_on, completed}, for enrolled learners and certificate holders."""
    out: dict[int, dict] = {}
    runs = (await db.execute(select(TrailRun).where(TrailRun.course_id == course.id))).scalars().all()
    for run in runs:
        out[run.user_id] = {
            "enrolled_on": (getattr(run, "creation_date", "") or "")[:10],
            "completed_online": run.status == StatusEnum.STATUS_COMPLETED,
        }
    if certification:
        holders = (
            await db.execute(select(CertificateUser.user_id).where(CertificateUser.certification_id == certification.id))
        ).scalars().all()
        for uid in holders:
            out.setdefault(uid, {"enrolled_on": "", "completed_online": False})
    return out


async def get_register(request: Request, course_uuid: str, current_user: PublicUser, db: AsyncSession) -> dict:
    course = await _editable_course(request, course_uuid, current_user, db)
    cpd = course_cpd(course)
    certification = await _certification(db, course)
    people = await _participant_ids(db, course, certification)

    users: dict[int, User] = {}
    if people:
        rows = (await db.execute(select(User).where(User.id.in_(list(people))))).scalars().all()  # type: ignore[attr-defined]
        users = {u.id: u for u in rows}

    attendance: dict[int, list[str]] = {}
    for row in (await db.execute(select(CpdAttendance).where(CpdAttendance.course_id == course.id))).scalars().all():
        attendance.setdefault(row.user_id, []).append(row.session_date)

    certificates: dict[int, str] = {}
    if certification:
        for cu in (
            await db.execute(select(CertificateUser).where(CertificateUser.certification_id == certification.id))
        ).scalars().all():
            certificates[cu.user_id] = cu.user_certification_uuid

    evaluated = set(
        (await db.execute(select(CpdEvaluation.user_id).where(CpdEvaluation.course_id == course.id))).scalars().all()
    )

    days = session_dates(cpd)
    # Keep days marked before the dates were changed visible.
    extra = sorted({d for ds in attendance.values() for d in ds} - set(days))
    all_days = sorted(set(days) | set(extra))

    participants = []
    for uid, info in people.items():
        user = users.get(uid)
        if not user:
            continue
        attended = sorted(attendance.get(uid, []))
        participants.append({
            "user_id": uid,
            "user_uuid": user.user_uuid,
            "first_name": user.first_name or "",
            "last_name": user.last_name or "",
            "email": user.email,
            **user_profile(user),
            "enrolled_on": info["enrolled_on"],
            "completed_online": info["completed_online"],
            "attended": attended,
            "full_attendance": bool(days) and set(days) <= set(attended),
            "certificate_uuid": certificates.get(uid),
            "evaluated": uid in evaluated,
        })
    participants.sort(key=lambda p: ((p["last_name"] or "").lower(), (p["first_name"] or "").lower(), p["email"]))

    return {
        "course": {"course_uuid": course.course_uuid, "name": course.name, "org_id": course.org_id},
        "cpd": cpd,
        "session_dates": all_days,
        "certification_available": certification is not None,
        "participants": participants,
    }


async def set_attendance(
    request: Request, course_uuid: str, body: AttendanceUpdate, current_user: PublicUser, db: AsyncSession
) -> dict:
    course = await _editable_course(request, course_uuid, current_user, db)
    day = body.session_date.isoformat()
    allowed = session_dates(course_cpd(course))
    if not allowed:
        raise HTTPException(status_code=400, detail="Set the programme's start date in the CPD tab before taking attendance.")
    if day not in allowed:
        raise HTTPException(status_code=400, detail="That date is not one of the programme's days.")

    people = await _participant_ids(db, course, await _certification(db, course))
    unknown = [u for u in body.user_ids if u not in people]
    if unknown:
        raise HTTPException(status_code=400, detail=f"Not participants of this programme: {unknown[:10]}")

    existing = {
        row.user_id: row
        for row in (
            await db.execute(
                select(CpdAttendance).where(
                    CpdAttendance.course_id == course.id,
                    CpdAttendance.session_date == day,
                    CpdAttendance.user_id.in_(body.user_ids),  # type: ignore[attr-defined]
                )
            )
        ).scalars().all()
    }
    changed = 0
    for uid in set(body.user_ids):
        row = existing.get(uid)
        if body.present and row is None:
            db.add(CpdAttendance(
                org_id=course.org_id, course_id=course.id, user_id=uid, session_date=day,
                marked_by_user_id=current_user.id, creation_date=str(datetime.now()),
            ))
            changed += 1
        elif not body.present and row is not None:
            await db.delete(row)
            changed += 1
    try:
        await db.commit()
    except IntegrityError:
        # Another staff member marked the same person at the same moment.
        await db.rollback()
    return {"session_date": day, "present": body.present, "changed": changed}


async def issue_certificates(
    request: Request, course_uuid: str, body: IssueCertificates, current_user: PublicUser, db: AsyncSession
) -> dict:
    from src.services.courses.certifications import create_certificate_user

    course = await _editable_course(request, course_uuid, current_user, db)
    certification = await _certification(db, course)
    if not certification:
        raise HTTPException(
            status_code=400,
            detail="This course has no certificate yet. Set it up in the course's Certification tab first.",
        )
    people = await _participant_ids(db, course, certification)
    held = set(
        (await db.execute(select(CertificateUser.user_id).where(CertificateUser.certification_id == certification.id)))
        .scalars().all()
    )

    issued, skipped = [], []
    for uid in dict.fromkeys(body.user_ids):
        if uid not in people:
            skipped.append({"user_id": uid, "reason": "not_a_participant"})
        elif uid in held:
            skipped.append({"user_id": uid, "reason": "already_issued"})
        else:
            cert = await create_certificate_user(request, uid, certification.id, db, current_user)
            issued.append({"user_id": uid, "certificate_uuid": cert.user_certification_uuid})
    return {"issued": issued, "skipped": skipped}


async def add_participant(
    request: Request, course_uuid: str, body: AddParticipant, current_user: PublicUser, db: AsyncSession
) -> dict:
    """Enrol an academy member who registered in person (walk-in or by phone)."""
    from src.services.trail.trail import get_or_create_trail

    course = await _editable_course(request, course_uuid, current_user, db)
    email = body.email.strip().lower()
    user = (
        await db.execute(
            select(User)
            .join(UserOrganization, UserOrganization.user_id == User.id)
            .where(UserOrganization.org_id == course.org_id)
            .where(User.email.ilike(email))  # type: ignore[attr-defined]
        )
    ).scalars().first()
    if not user:
        raise HTTPException(
            status_code=404,
            detail="No academy account uses this email. Ask the participant to sign up first, then add them.",
        )
    existing = (
        await db.execute(select(TrailRun).where(TrailRun.course_id == course.id, TrailRun.user_id == user.id))
    ).scalars().first()
    if existing:
        return {"user_id": user.id, "already_enrolled": True}

    trail = await get_or_create_trail(db, course.org_id, user.id)
    now = str(datetime.now())
    db.add(TrailRun(
        trail_id=trail.id, course_id=course.id, org_id=course.org_id, user_id=user.id,
        creation_date=now, update_date=now,
    ))
    await db.commit()
    return {"user_id": user.id, "already_enrolled": False}

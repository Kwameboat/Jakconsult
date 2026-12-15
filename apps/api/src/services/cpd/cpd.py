"""Continuing Professional Development (CPD) for nurses and midwives.

A course becomes a CPD programme when its ``extra_metadata["cpd"]`` holds a
``CpdDetails``: the confirmed CPD points, delivery format, venue, dates, fee and
eligibility the Nursing and Midwifery Council expects a programme announcement
to state. Points are awarded when the learner earns the course certificate, so
the CPD ledger is read straight from the certificates: no second source of truth.

Learner profile answers (profession, NMC PIN, phone, facility, region) come from
the organization's signup fields, stored on ``user.extra_metadata``.
"""

from __future__ import annotations

import csv
import io
import os
from datetime import date
from typing import Literal, Optional

from fastapi import HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from src.db.courses.certifications import CertificateUser, Certifications
from src.db.courses.courses import Course
from src.db.organizations import Organization
from src.db.users import PublicUser, User

# Signup-field keys the CPD features read from ``user.extra_metadata``.
PROFILE_KEYS = ("profession", "nmc_pin", "phone", "facility", "region")

DeliveryMode = Literal["", "in_person", "online", "blended"]
DELIVERY_LABELS = {"in_person": "In person", "online": "Online", "blended": "Blended"}


class CpdDetails(BaseModel):
    """CPD facts for one programme, as published to learners."""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    points: float = Field(0, ge=0, le=100, description="Confirmed CPD points awarded on completion.")
    delivery_mode: DeliveryMode = ""
    venue: str = Field("", max_length=200)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    fee_ghs: Optional[float] = Field(None, ge=0, le=1_000_000)
    eligibility: str = Field("", max_length=600)
    programme_code: str = Field("", max_length=60, description="NMC programme approval code, if any.")
    registration_open: bool = True

    @model_validator(mode="after")
    def _dates_in_order(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


def validate_cpd_metadata(value: Optional[dict]) -> Optional[dict]:
    """Clean ``extra_metadata["cpd"]`` on course save (400 on bad input).

    ``None`` passes through: it clears the key on update.
    """
    if value is None:
        return None
    try:
        return CpdDetails.model_validate(value).model_dump(mode="json")
    except ValidationError as exc:
        err = exc.errors()[0]
        where = ".".join(str(p) for p in err.get("loc", ())) or "cpd"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid CPD details ({where}): {err['msg']}",
        )


def course_cpd(course: Course) -> Optional[dict]:
    """The course's CPD details, or ``None`` when it is not a CPD programme."""
    raw = (course.extra_metadata or {}).get("cpd")
    if not isinstance(raw, dict):
        return None
    try:
        return CpdDetails.model_validate(raw).model_dump(mode="json")
    except ValidationError:
        return None


def user_profile(user: Optional[User]) -> dict:
    meta = (user.extra_metadata if user else None) or {}
    return {k: str(meta.get(k) or "") for k in PROFILE_KEYS}


def annual_target() -> Optional[float]:
    """Optional yearly CPD points goal shown on My CPD (LEARNHOUSE_CPD_ANNUAL_TARGET)."""
    raw = os.environ.get("LEARNHOUSE_CPD_ANNUAL_TARGET", "").strip()
    try:
        value = float(raw)
    except ValueError:
        return None
    return value if value > 0 else None


def _issued_on(cert_user: CertificateUser) -> str:
    """``created_at`` is ``str(datetime.now())``; keep the date part."""
    return (cert_user.created_at or "")[:10]


async def _certificate_rows(db_session: AsyncSession, *where) -> list[tuple[CertificateUser, Course]]:
    statement = (
        select(CertificateUser, Course)
        .join(Certifications, Certifications.id == CertificateUser.certification_id)
        .join(Course, Course.id == Certifications.course_id)
        .where(*where)
    )
    return list((await db_session.execute(statement)).all())


async def get_my_cpd(org_id: int, current_user: PublicUser, db_session: AsyncSession) -> dict:
    """The signed-in learner's CPD ledger in one organization, grouped by year."""
    from src.security.session_context import held_org_id

    held = held_org_id()
    if held is not None and held != org_id:
        raise HTTPException(status_code=403, detail="This session is limited to another organization")

    rows = await _certificate_rows(
        db_session, CertificateUser.user_id == current_user.id, Course.org_id == org_id
    )
    from src.db.cpd import CpdEvaluation

    evaluated = set(
        (await db_session.execute(
            select(CpdEvaluation.course_id).where(CpdEvaluation.user_id == current_user.id)
        )).scalars().all()
    )
    entries = []
    for cert_user, course in rows:
        cpd = course_cpd(course)
        entries.append({
            "course_uuid": course.course_uuid,
            "course_name": course.name,
            "thumbnail_image": course.thumbnail_image,
            "user_certification_uuid": cert_user.user_certification_uuid,
            "issued_on": _issued_on(cert_user),
            "points": (cpd or {}).get("points", 0) or 0,
            "is_cpd": cpd is not None,
            "cpd": cpd,
            "evaluated": course.id in evaluated,
        })
    entries.sort(key=lambda e: e["issued_on"], reverse=True)

    years: dict[str, dict] = {}
    for e in entries:
        y = e["issued_on"][:4] or "Unknown"
        bucket = years.setdefault(y, {"year": y, "points": 0.0, "programmes": 0})
        bucket["points"] += e["points"]
        bucket["programmes"] += 1 if e["is_cpd"] else 0

    user = (await db_session.execute(select(User).where(User.id == current_user.id))).scalars().first()
    return {
        "profile": user_profile(user),
        "annual_target": annual_target(),
        "total_points": sum(e["points"] for e in entries),
        "years": sorted(years.values(), key=lambda b: b["year"], reverse=True),
        "entries": entries,
    }


REPORT_COLUMNS = [
    "Issued on", "Programme", "Programme code", "CPD points", "Delivery", "Venue",
    "First name", "Last name", "Email", "NMC PIN", "Profession", "Phone", "Facility", "Region",
    "Certificate ID",
]


async def org_cpd_report_csv(
    request: Request,
    org_id: int,
    current_user: PublicUser,
    db_session: AsyncSession,
    *,
    course_uuid: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
) -> str:
    """Every certificate issued in the org, one row per participant, as CSV.

    The participant list a CPD provider keeps for the NMC: who completed which
    programme, with their PIN and the points awarded. Org admins only.
    """
    from src.services.orgs.orgs import rbac_check

    org = (await db_session.execute(select(Organization).where(Organization.id == org_id))).scalars().first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    await rbac_check(request, org.org_uuid, current_user, "update", db_session)

    where = [Course.org_id == org_id]
    if course_uuid:
        where.append(Course.course_uuid == course_uuid)
    rows = await _certificate_rows(db_session, *where)

    user_ids = {cu.user_id for cu, _ in rows}
    users = {}
    if user_ids:
        result = await db_session.execute(select(User).where(User.id.in_(user_ids)))  # type: ignore[attr-defined]
        users = {u.id: u for u in result.scalars().all()}

    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(REPORT_COLUMNS)
    records = []
    for cert_user, course in rows:
        issued = _issued_on(cert_user)
        if date_from and issued and issued < date_from.isoformat():
            continue
        if date_to and issued and issued > date_to.isoformat():
            continue
        cpd = course_cpd(course) or {}
        user = users.get(cert_user.user_id)
        profile = user_profile(user)
        records.append([
            issued, course.name, cpd.get("programme_code", ""), cpd.get("points", ""),
            DELIVERY_LABELS.get(cpd.get("delivery_mode", ""), ""), cpd.get("venue", ""),
            getattr(user, "first_name", "") or "", getattr(user, "last_name", "") or "",
            getattr(user, "email", "") or "", profile["nmc_pin"], profile["profession"],
            profile["phone"], profile["facility"], profile["region"],
            cert_user.user_certification_uuid,
        ])
    records.sort(key=lambda r: (r[0], r[1], r[7]))
    for r in records:
        # Spreadsheet apps run cells that start with = + - @ as formulas.
        # (Phone numbers like +233... are escaped too: Excel would read them as formulas.)
        writer.writerow([("'" + c) if isinstance(c, str) and c and c[0] in "=+-@" else c for c in r])
    return out.getvalue()

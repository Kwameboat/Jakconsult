"""Tests for `src.services.cpd.cpd` (CPD points, ledger and NMC report)."""

import csv
import io
from datetime import date, datetime

import pytest
from fastapi import HTTPException
from sqlmodel import select

from src.db.courses.certifications import CertificateUser, Certifications
from src.db.courses.courses import Course
from src.db.users import User
from src.services.courses.courses import _validate_course_extra_metadata
from src.services.courses.certifications import get_certificate_by_user_certification_uuid
from src.services.cpd.cpd import (
    course_cpd,
    get_my_cpd,
    org_cpd_report_csv,
    validate_cpd_metadata,
)

CPD = {
    "points": 5,
    "delivery_mode": "in_person",
    "venue": "JAK Consult, Sunyani",
    "start_date": "2026-11-02",
    "end_date": "2026-11-03",
    "fee_ghs": 350,
    "eligibility": "Registered nurses and midwives",
    "programme_code": "NMC-P-001",
}


async def _course(db, org, cid: int, name: str, cpd: dict | None) -> Course:
    c = Course(
        id=cid, name=name, description="", public=True, published=True,
        open_to_contributors=False, org_id=org.id, course_uuid=f"course_{cid}",
        extra_metadata={"cpd": cpd} if cpd is not None else None,
        creation_date=str(datetime.now()), update_date=str(datetime.now()),
    )
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return c


async def _certify(db, course: Course, user_id: int, uuid: str, issued: str) -> None:
    cert = Certifications(
        course_id=course.id, config={}, certification_uuid=f"certification_{course.id}",
        creation_date=issued, update_date=issued,
    )
    db.add(cert)
    await db.commit()
    await db.refresh(cert)
    db.add(CertificateUser(
        user_id=user_id, certification_id=cert.id, user_certification_uuid=uuid,
        created_at=issued, updated_at=issued,
    ))
    await db.commit()


async def _set_profile(db, user_id: int, **values) -> None:
    user = (await db.execute(select(User).where(User.id == user_id))).scalars().first()
    user.extra_metadata = values
    db.add(user)
    await db.commit()


# ── validation ────────────────────────────────────────────────────────────────


def test_validate_cleans_and_keeps_known_fields():
    out = validate_cpd_metadata({**CPD, "venue": "  Sunyani  ", "unknown": "dropped"})
    assert out["points"] == 5
    assert out["venue"] == "Sunyani"
    assert out["start_date"] == "2026-11-02"
    assert "unknown" not in out
    assert out["registration_open"] is True


def test_validate_none_clears_the_key():
    assert validate_cpd_metadata(None) is None


@pytest.mark.parametrize("bad", [
    {"points": -1},
    {"points": 1000},
    {"delivery_mode": "carrier pigeon"},
    {"start_date": "2026-11-03", "end_date": "2026-11-02"},
])
def test_validate_rejects_bad_input(bad):
    with pytest.raises(HTTPException) as exc:
        validate_cpd_metadata(bad)
    assert exc.value.status_code == 400


def test_course_save_validates_cpd_and_keeps_other_keys():
    meta = _validate_course_extra_metadata({"cpd": {"points": "2.5"}, "other": 1})
    assert meta["cpd"]["points"] == 2.5
    assert meta["other"] == 1
    with pytest.raises(HTTPException):
        _validate_course_extra_metadata({"cpd": {"points": -3}})


def test_course_cpd_ignores_missing_or_corrupt_data():
    assert course_cpd(Course(name="x", public=True, open_to_contributors=False, org_id=1)) is None
    corrupt = Course(name="x", public=True, open_to_contributors=False, org_id=1,
                     extra_metadata={"cpd": {"points": -9}})
    assert course_cpd(corrupt) is None


# ── learner ledger ────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_my_cpd_groups_points_by_year(db, org, regular_user):
    infection = await _course(db, org, 11, "Infection Prevention", CPD)
    leadership = await _course(db, org, 12, "Leadership", {**CPD, "points": 3})
    plain = await _course(db, org, 13, "Not CPD", None)
    await _certify(db, infection, regular_user.id, "C-1", "2026-11-03 10:00:00")
    await _certify(db, leadership, regular_user.id, "C-2", "2025-06-01 09:00:00")
    await _certify(db, plain, regular_user.id, "C-3", "2026-01-15 09:00:00")
    await _set_profile(db, regular_user.id, nmc_pin="RGN12345", profession="Registered Midwife (RM)")

    data = await get_my_cpd(org.id, regular_user, db)

    assert data["total_points"] == 8
    assert [e["user_certification_uuid"] for e in data["entries"]] == ["C-1", "C-3", "C-2"]
    years = {y["year"]: y for y in data["years"]}
    assert years["2026"]["points"] == 5 and years["2026"]["programmes"] == 1
    assert years["2025"]["points"] == 3
    assert data["profile"]["nmc_pin"] == "RGN12345"
    plain_entry = next(e for e in data["entries"] if e["user_certification_uuid"] == "C-3")
    assert plain_entry["is_cpd"] is False and plain_entry["points"] == 0


@pytest.mark.asyncio
async def test_my_cpd_only_counts_this_org_and_this_user(db, org, other_org, regular_user, admin_user):
    mine = await _course(db, org, 21, "Mine", CPD)
    elsewhere = await _course(db, other_org, 22, "Elsewhere", CPD)
    await _certify(db, mine, admin_user.id, "A-1", "2026-02-01 00:00:00")
    await _certify(db, elsewhere, regular_user.id, "R-1", "2026-02-01 00:00:00")

    data = await get_my_cpd(org.id, regular_user, db)
    assert data["entries"] == [] and data["total_points"] == 0


@pytest.mark.asyncio
async def test_annual_target_from_env(db, org, regular_user, monkeypatch):
    monkeypatch.setenv("LEARNHOUSE_CPD_ANNUAL_TARGET", "20")
    assert (await get_my_cpd(org.id, regular_user, db))["annual_target"] == 20
    monkeypatch.setenv("LEARNHOUSE_CPD_ANNUAL_TARGET", "nope")
    assert (await get_my_cpd(org.id, regular_user, db))["annual_target"] is None


# ── certificate payload ───────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_course_certificate_list_carries_cpd_and_pin(db, org, regular_user, mock_request):
    from src.services.courses.certifications import get_user_certificates_for_course

    course = await _course(db, org, 32, "Leadership", CPD)
    await _certify(db, course, regular_user.id, "CERT-32", "2026-11-03 10:00:00")
    await _set_profile(db, regular_user.id, nmc_pin="RGN-1")

    rows = await get_user_certificates_for_course(mock_request, course.course_uuid, regular_user, db)
    assert rows[0]["cpd"]["points"] == 5
    assert rows[0]["user"]["nmc_pin"] == "RGN-1"


@pytest.mark.asyncio
async def test_certificate_carries_points_and_nmc_pin(db, org, regular_user, mock_request, anonymous_user):
    course = await _course(db, org, 31, "Midwifery Update", CPD)
    await _certify(db, course, regular_user.id, "CERT-31", "2026-11-03 10:00:00")
    await _set_profile(db, regular_user.id, nmc_pin="RM-998877")

    payload = await get_certificate_by_user_certification_uuid(mock_request, "CERT-31", anonymous_user, db)
    assert payload["course"]["cpd"]["points"] == 5
    assert payload["user"]["nmc_pin"] == "RM-998877"


# ── NMC participant report ────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_report_lists_participants_with_pin(db, org, regular_user, admin_user, mock_request, bypass_rbac):
    course = await _course(db, org, 41, "Infection Prevention", CPD)
    other = await _course(db, org, 42, "Other", {**CPD, "points": 2})
    await _certify(db, course, regular_user.id, "R-41", "2026-11-03 10:00:00")
    await _certify(db, other, regular_user.id, "R-42", "2025-01-03 10:00:00")
    await _set_profile(db, regular_user.id, nmc_pin="=HYPERLINK(1)", profession="Registered General Nurse (RGN)",
                       phone="+233 24 000 0000", region="Bono")

    body = await org_cpd_report_csv(mock_request, org.id, admin_user, db)
    rows = list(csv.reader(io.StringIO(body)))
    assert rows[0][:4] == ["Issued on", "Programme", "Programme code", "CPD points"]
    assert len(rows) == 3
    first = dict(zip(rows[0], rows[1]))
    assert first["Programme"] == "Other"
    latest = dict(zip(rows[0], rows[2]))
    assert latest["CPD points"] == "5.0" and latest["Region"] == "Bono"
    assert latest["Delivery"] == "In person"
    # Empty cells stay empty; a leading + (phone) is escaped for spreadsheets.
    assert first["Facility"] == "" and latest["Phone"] == "'+233 24 000 0000"
    # Formula injection is neutralised.
    assert latest["NMC PIN"] == "'=HYPERLINK(1)"

    filtered = await org_cpd_report_csv(mock_request, org.id, admin_user, db,
                                        course_uuid="course_41", date_from=date(2026, 1, 1))
    assert len(list(csv.reader(io.StringIO(filtered)))) == 2


@pytest.mark.asyncio
async def test_report_requires_org_admin(db, org, regular_user, mock_request):
    with pytest.raises(HTTPException) as exc:
        await org_cpd_report_csv(mock_request, org.id, regular_user, db)
    assert exc.value.status_code in (401, 403)


@pytest.mark.asyncio
async def test_report_unknown_org(db, admin_user, mock_request):
    with pytest.raises(HTTPException) as exc:
        await org_cpd_report_csv(mock_request, 9999, admin_user, db)
    assert exc.value.status_code == 404

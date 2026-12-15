"""Tests for the CPD attendance register and programme evaluations."""

import csv
import io
from datetime import date, datetime
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from sqlmodel import select

from src.db.courses.certifications import CertificateUser, Certifications
from src.db.courses.courses import Course
from src.db.cpd import CpdAttendance
from src.db.trail_runs import StatusEnum, TrailRun
from src.db.trails import Trail
from src.db.users import User
from src.services.cpd import register as reg
from src.services.cpd.cpd import get_my_cpd
from src.services.cpd.evaluation import (
    EvaluationIn,
    evaluation_summary,
    evaluations_csv,
    get_my_evaluation,
    submit_evaluation,
)

CPD = {"points": 4, "delivery_mode": "in_person", "start_date": "2027-02-01", "end_date": "2027-02-02"}


@pytest.fixture
def allow(monkeypatch):
    """Course-editor checks pass; analytics and webhooks are no-ops."""
    access = AsyncMock()
    monkeypatch.setattr(reg, "check_resource_access", access)
    import src.services.courses.certifications as certs

    monkeypatch.setattr(certs, "_check_certification_access", AsyncMock())
    monkeypatch.setattr(certs, "track", AsyncMock())
    monkeypatch.setattr(certs, "dispatch_webhooks", AsyncMock(), raising=False)
    return access


async def _programme(db, org, cpd=CPD, cid=51, with_cert=True) -> Course:
    c = Course(
        id=cid, name="Emergency Obstetric Care", description="", public=True, published=True,
        open_to_contributors=False, org_id=org.id, course_uuid=f"course_reg{cid}",
        extra_metadata={"cpd": cpd} if cpd else None,
        creation_date=str(datetime.now()), update_date=str(datetime.now()),
    )
    db.add(c)
    await db.commit()
    if with_cert:
        db.add(Certifications(course_id=cid, config={}, certification_uuid=f"certification_reg{cid}",
                              creation_date="x", update_date="x"))
        await db.commit()
    await db.refresh(c)
    return c


async def _enrol(db, org, course, user_id, status=StatusEnum.STATUS_IN_PROGRESS):
    trail = (await db.execute(select(Trail).where(Trail.user_id == user_id, Trail.org_id == org.id))).scalars().first()
    if not trail:
        trail = Trail(org_id=org.id, user_id=user_id, trail_uuid=f"trail_{user_id}",
                      creation_date="2027-01-01", update_date="2027-01-01")
        db.add(trail)
        await db.commit()
        await db.refresh(trail)
    db.add(TrailRun(trail_id=trail.id, course_id=course.id, org_id=org.id, user_id=user_id, status=status,
                    creation_date="2027-01-10 09:00:00", update_date="2027-01-10 09:00:00"))
    await db.commit()


# ── register ──────────────────────────────────────────────────────────────────


def test_session_dates():
    assert reg.session_dates(CPD) == ["2027-02-01", "2027-02-02"]
    assert reg.session_dates({"start_date": "2027-02-01"}) == ["2027-02-01"]
    assert reg.session_dates(None) == []
    # Long courses get no day-by-day register beyond the first day.
    assert reg.session_dates({"start_date": "2027-01-01", "end_date": "2027-06-01"}) == ["2027-01-01"]


@pytest.mark.asyncio
async def test_register_lists_participants_with_attendance(db, org, admin_user, regular_user, mock_request, allow):
    course = await _programme(db, org)
    await _enrol(db, org, course, regular_user.id)
    user = (await db.execute(select(User).where(User.id == regular_user.id))).scalars().first()
    user.extra_metadata = {"nmc_pin": "RM-77", "profession": "Registered Midwife (RM)"}
    db.add(user)
    await db.commit()

    await reg.set_attendance(mock_request, course.course_uuid,
                             reg.AttendanceUpdate(user_ids=[regular_user.id], session_date=date(2027, 2, 1)), admin_user, db)
    data = await reg.get_register(mock_request, course.course_uuid, admin_user, db)

    assert data["session_dates"] == ["2027-02-01", "2027-02-02"]
    assert data["certification_available"] is True
    [p] = data["participants"]
    assert p["nmc_pin"] == "RM-77" and p["attended"] == ["2027-02-01"]
    assert p["full_attendance"] is False and p["certificate_uuid"] is None
    allow.assert_awaited()  # the course-editor check ran


@pytest.mark.asyncio
async def test_attendance_toggle_is_idempotent(db, org, admin_user, regular_user, mock_request, allow):
    course = await _programme(db, org)
    await _enrol(db, org, course, regular_user.id)
    body = reg.AttendanceUpdate(user_ids=[regular_user.id, regular_user.id], session_date=date(2027, 2, 2))
    assert (await reg.set_attendance(mock_request, course.course_uuid, body, admin_user, db))["changed"] == 1
    assert (await reg.set_attendance(mock_request, course.course_uuid, body, admin_user, db))["changed"] == 0
    absent = reg.AttendanceUpdate(user_ids=[regular_user.id], session_date=date(2027, 2, 2), present=False)
    assert (await reg.set_attendance(mock_request, course.course_uuid, absent, admin_user, db))["changed"] == 1
    rows = (await db.execute(select(CpdAttendance))).scalars().all()
    assert rows == []


@pytest.mark.asyncio
async def test_attendance_rejects_other_days_and_strangers(db, org, admin_user, regular_user, mock_request, allow):
    course = await _programme(db, org)
    with pytest.raises(HTTPException) as exc:
        await reg.set_attendance(mock_request, course.course_uuid,
                                 reg.AttendanceUpdate(user_ids=[regular_user.id], session_date=date(2027, 2, 1)), admin_user, db)
    assert exc.value.status_code == 400  # not enrolled
    await _enrol(db, org, course, regular_user.id)
    with pytest.raises(HTTPException):
        await reg.set_attendance(mock_request, course.course_uuid,
                                 reg.AttendanceUpdate(user_ids=[regular_user.id], session_date=date(2027, 3, 1)), admin_user, db)
    undated = await _programme(db, org, cpd={"points": 1}, cid=52)
    await _enrol(db, org, undated, regular_user.id)
    with pytest.raises(HTTPException) as exc:
        await reg.set_attendance(mock_request, undated.course_uuid,
                                 reg.AttendanceUpdate(user_ids=[regular_user.id], session_date=date(2027, 2, 1)), admin_user, db)
    assert "start date" in exc.value.detail


@pytest.mark.asyncio
async def test_issue_certificates_awards_points(db, org, admin_user, regular_user, mock_request, allow):
    course = await _programme(db, org)
    await _enrol(db, org, course, regular_user.id)
    res = await reg.issue_certificates(mock_request, course.course_uuid,
                                       reg.IssueCertificates(user_ids=[regular_user.id, 999]), admin_user, db)
    assert [i["user_id"] for i in res["issued"]] == [regular_user.id]
    assert res["skipped"] == [{"user_id": 999, "reason": "not_a_participant"}]

    again = await reg.issue_certificates(mock_request, course.course_uuid,
                                         reg.IssueCertificates(user_ids=[regular_user.id]), admin_user, db)
    assert again["skipped"][0]["reason"] == "already_issued"

    ledger = await get_my_cpd(org.id, regular_user, db)
    assert ledger["total_points"] == 4


@pytest.mark.asyncio
async def test_issue_needs_a_certificate(db, org, admin_user, regular_user, mock_request, allow):
    course = await _programme(db, org, with_cert=False)
    await _enrol(db, org, course, regular_user.id)
    with pytest.raises(HTTPException) as exc:
        await reg.issue_certificates(mock_request, course.course_uuid,
                                     reg.IssueCertificates(user_ids=[regular_user.id]), admin_user, db)
    assert "Certification tab" in exc.value.detail


@pytest.mark.asyncio
async def test_add_participant_by_email(db, org, admin_user, regular_user, mock_request, allow):
    course = await _programme(db, org)
    first = await reg.add_participant(mock_request, course.course_uuid, reg.AddParticipant(email=" REGULAR@test.com "), admin_user, db)
    assert first == {"user_id": regular_user.id, "already_enrolled": False}
    second = await reg.add_participant(mock_request, course.course_uuid, reg.AddParticipant(email="regular@test.com"), admin_user, db)
    assert second["already_enrolled"] is True
    with pytest.raises(HTTPException) as exc:
        await reg.add_participant(mock_request, course.course_uuid, reg.AddParticipant(email="nobody@test.com"), admin_user, db)
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_register_requires_course_editor(db, org, regular_user, mock_request, monkeypatch):
    course = await _programme(db, org)
    monkeypatch.setattr(reg, "check_resource_access", AsyncMock(side_effect=HTTPException(status_code=403)))
    with pytest.raises(HTTPException) as exc:
        await reg.get_register(mock_request, course.course_uuid, regular_user, db)
    assert exc.value.status_code == 403


# ── evaluation ────────────────────────────────────────────────────────────────

GOOD = EvaluationIn(relevance=5, facilitation=4, organisation=3, overall=5, comments="=Very practical")


@pytest.mark.asyncio
async def test_evaluation_needs_completion(db, org, regular_user):
    course = await _programme(db, org)
    with pytest.raises(HTTPException) as exc:
        await submit_evaluation(course.course_uuid, GOOD, regular_user, db)
    assert exc.value.status_code == 403


@pytest.mark.asyncio
async def test_evaluation_submit_update_and_summary(db, org, admin_user, regular_user, mock_request, allow):
    course = await _programme(db, org)
    cert = (await db.execute(select(Certifications).where(Certifications.course_id == course.id))).scalars().first()
    db.add(CertificateUser(user_id=regular_user.id, certification_id=cert.id, user_certification_uuid="E-1",
                           created_at="2027-02-02 17:00:00", updated_at="2027-02-02 17:00:00"))
    await db.commit()

    assert await get_my_evaluation(course.course_uuid, regular_user, db) is None
    await submit_evaluation(course.course_uuid, GOOD, regular_user, db)
    updated = await submit_evaluation(course.course_uuid, GOOD.model_copy(update={"overall": 4, "would_recommend": False}), regular_user, db)
    assert updated["overall"] == 4

    ledger = await get_my_cpd(org.id, regular_user, db)
    assert ledger["entries"][0]["evaluated"] is True

    summary = await evaluation_summary(mock_request, course.course_uuid, admin_user, db)
    assert summary["responses"] == 1
    assert summary["averages"]["relevance"] == 5 and summary["averages"]["overall"] == 4
    assert summary["recommend_rate"] == 0
    assert summary["comments"][0]["text"] == "=Very practical"

    rows = list(csv.reader(io.StringIO(await evaluations_csv(mock_request, course.course_uuid, admin_user, db))))
    assert rows[1][-1] == "'=Very practical"  # no formula injection, no names
    assert "regular" not in "".join(rows[1])


def test_evaluation_ratings_are_bounded():
    with pytest.raises(Exception):
        EvaluationIn(relevance=6, facilitation=1, organisation=1, overall=1)

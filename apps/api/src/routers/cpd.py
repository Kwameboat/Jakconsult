"""CPD (Continuing Professional Development): ``/api/v1/cpd``.

* ``GET /me``: the signed-in learner's CPD ledger (certificates and points by year).
* ``GET /org/{org_id}/report.csv``: participant report for the NMC, org admins only.
* ``/courses/{course_uuid}/register``: attendance register, walk-in enrolment and
  certificate issuing for in-person programmes (course editors).
* ``/courses/{course_uuid}/evaluation``: a participant's programme evaluation;
  ``/evaluations`` and ``/evaluations.csv``: the summary for course editors.

A course's CPD details are saved with the course itself
(``extra_metadata.cpd``, validated in ``src.services.cpd.cpd``).
"""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Path, Query, Request
from fastapi.responses import Response
from sqlmodel.ext.asyncio.session import AsyncSession

from src.core.events.database import get_db_session
from src.db.users import PublicUser
from src.security.api_token_utils import get_authenticated_non_api_token_user
from src.services.cpd.cpd import get_my_cpd, org_cpd_report_csv
from src.services.cpd.evaluation import (
    EvaluationIn,
    evaluation_summary,
    evaluations_csv,
    get_my_evaluation,
    submit_evaluation,
)
from src.services.cpd.register import (
    AddParticipant,
    AttendanceUpdate,
    IssueCertificates,
    add_participant,
    get_register,
    issue_certificates,
    set_attendance,
)

router = APIRouter()


@router.get("/me", summary="My CPD points and certificates in an organization")
async def api_my_cpd(
    org_id: int = Query(...),
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await get_my_cpd(org_id, current_user, db_session)


@router.get("/org/{org_id}/report.csv", summary="CPD participant report (CSV, admins)")
async def api_org_cpd_report(
    request: Request,
    org_id: int,
    course_uuid: Optional[str] = Query(default=None, max_length=100),
    date_from: Optional[date] = Query(default=None, alias="from"),
    date_to: Optional[date] = Query(default=None, alias="to"),
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    body = await org_cpd_report_csv(
        request, org_id, current_user, db_session,
        course_uuid=course_uuid, date_from=date_from, date_to=date_to,
    )
    return Response(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="cpd-report-org{org_id}.csv"'},
    )


# ── attendance register (course editors) ──────────────────────────────────────

CourseUuid = Path(..., max_length=100)


@router.get("/courses/{course_uuid}/register", summary="Participants, attendance and certificates of a programme")
async def api_get_register(
    request: Request,
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await get_register(request, course_uuid, current_user, db_session)


@router.put("/courses/{course_uuid}/register/attendance", summary="Mark participants present or absent for a day")
async def api_set_attendance(
    request: Request,
    body: AttendanceUpdate,
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await set_attendance(request, course_uuid, body, current_user, db_session)


@router.post("/courses/{course_uuid}/register/participants", summary="Enrol an academy member on the programme")
async def api_add_participant(
    request: Request,
    body: AddParticipant,
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await add_participant(request, course_uuid, body, current_user, db_session)


@router.post("/courses/{course_uuid}/register/certificates", summary="Issue the programme certificate to participants")
async def api_issue_certificates(
    request: Request,
    body: IssueCertificates,
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await issue_certificates(request, course_uuid, body, current_user, db_session)


# ── programme evaluation ──────────────────────────────────────────────────────


@router.get("/courses/{course_uuid}/evaluation", summary="My evaluation of a programme (null if none)")
async def api_get_my_evaluation(
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await get_my_evaluation(course_uuid, current_user, db_session)


@router.put("/courses/{course_uuid}/evaluation", summary="Submit or update my evaluation of a completed programme")
async def api_submit_evaluation(
    body: EvaluationIn,
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await submit_evaluation(course_uuid, body, current_user, db_session)


@router.get("/courses/{course_uuid}/evaluations", summary="Evaluation averages and anonymous comments (course editors)")
async def api_evaluation_summary(
    request: Request,
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    return await evaluation_summary(request, course_uuid, current_user, db_session)


@router.get("/courses/{course_uuid}/evaluations.csv", summary="Anonymous evaluation responses (CSV, course editors)")
async def api_evaluations_csv(
    request: Request,
    course_uuid: str = CourseUuid,
    current_user: PublicUser = Depends(get_authenticated_non_api_token_user),
    db_session: AsyncSession = Depends(get_db_session),
):
    body = await evaluations_csv(request, course_uuid, current_user, db_session)
    return Response(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="cpd-evaluations.csv"'},
    )

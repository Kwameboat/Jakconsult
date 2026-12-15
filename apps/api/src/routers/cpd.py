"""CPD (Continuing Professional Development): ``/api/v1/cpd``.

* ``GET /me``: the signed-in learner's CPD ledger (certificates and points by year).
* ``GET /org/{org_id}/report.csv``: participant report for the NMC, org admins only.

A course's CPD details are saved with the course itself
(``extra_metadata.cpd``, validated in ``src.services.cpd.cpd``).
"""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response
from sqlmodel.ext.asyncio.session import AsyncSession

from src.core.events.database import get_db_session
from src.db.users import PublicUser
from src.security.api_token_utils import get_authenticated_non_api_token_user
from src.services.cpd.cpd import get_my_cpd, org_cpd_report_csv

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

# JAK Consult CPD Academy

This branch customises LearnHouse for JAK Consult's CPD programmes for nurses and
midwives (NMC Ghana provider Reg. No. NMC/CPD-26/030). The academy runs on a
subdomain of the main website, for example `cpd.jakconsultant.com`. The main
website keeps the public CPD page and the "Register your interest" enquiries.

## What was added

| Feature | Where |
| --- | --- |
| Login-first home: `/` opens the login page; signed-in learners go to the courses | `apps/web/app/orgs/[orgslug]/(withmenu)/page.tsx` |
| AI on OpenRouter: chat, course planner, tutor and RAG embeddings | `apps/api/src/services/ai/llm/embeddings.py` + env below |
| CPD details per course (points, format, venue, dates, fee in GH₵, eligibility, programme code, registration open) | Course editor → **CPD** tab; stored in `course.extra_metadata.cpd` |
| CPD panel on the course page | `components/Objects/Courses/CourseCpd/CourseCpdCard.tsx` |
| CPD points, NMC PIN and provider number on certificates | `components/Objects/Certificates/CertificateArtwork.tsx` |
| **My CPD** page: points by year, certificates, printable transcript | `/cpd/me` |
| **CPD records** (admins): CPD programmes + participant CSV for the NMC (name, email, NMC PIN, profession, phone, facility, region, points) | Dashboard → CPD records (`/dash/cpd`) |
| **Programme register** (in-person days): tick attendance per day, add walk-ins by email, print a sign-in sheet, issue certificates to everyone with full attendance | Dashboard → CPD records → click a programme (`/dash/cpd/<course>`) |
| **Programme evaluations**: learners rate relevance, facilitation, organisation and overall (1–5), recommend yes/no, comments; staff see averages and anonymous comments, CSV for the NMC programme report | Learners: banner on My CPD after their certificate. Staff: bottom of the programme register |
| Signup asks for profession, NMC PIN, phone, facility, region | `apps/api/scripts/jak_cpd_setup.py` |
| JAK branding: name, logos, navy `#0d0e4f` / red `#ef0000`, login text, footer | `apps/api/scripts/jak_cpd_setup.py` |

API: `GET /api/v1/cpd/me?org_id=` and `GET /api/v1/cpd/org/{org_id}/report.csv?from=&to=&course_uuid=`.
Tests: `apps/api/src/tests/services/test_cpd_service.py`.

## Configuration

API (`apps/api/.env` or the API container's environment):

```env
LEARNHOUSE_IS_AI_ENABLED=true
LEARNHOUSE_AI_PROVIDER=openrouter
LEARNHOUSE_AI_API_KEY=sk-or-v1-...            # https://openrouter.ai/keys
LEARNHOUSE_AI_MODEL_FAST=anthropic/claude-haiku-5.5
LEARNHOUSE_AI_MODEL_STANDARD=anthropic/claude-sonnet-5.5
LEARNHOUSE_AI_MODEL_PRO=anthropic/claude-opus-5.5
LEARNHOUSE_AI_EMBEDDING_MODEL=openai/text-embedding-3-small
# Optional: yearly CPD points goal shown as a progress bar on My CPD
# LEARNHOUSE_CPD_ANNUAL_TARGET=20
```

Web (`apps/web/.env.local` or the web container's environment):

```env
NEXT_PUBLIC_LEARNHOUSE_LOGIN_HOME=true
NEXT_PUBLIC_CPD_PROVIDER_REG=NMC/CPD-26/030
```

Update `NEXT_PUBLIC_CPD_PROVIDER_REG` when the NMC recognition is renewed (the
current certificate is valid August 2026 to July 2027).

## Branding and signup fields

After the first start, run once with the admin account (and again after any change):

```bash
cd apps/api
uv run python scripts/jak_cpd_setup.py --api https://cpd.jakconsultant.com --email <admin email> --password '<admin password>'
```

`--with-landing` also publishes an optional CPD landing page with an interest
form; it is off because the main website already has that page.

## Running a programme

1. Dashboard → Courses → create the course and its lessons.
2. **CPD** tab: turn on "This course is a CPD programme", enter the confirmed points and details, Save.
3. **Certification** tab: enable the certificate. Learners who finish get it with the CPD points and their NMC PIN printed on it.
4. **Access** tab: choose "Users only" to hide the course from anyone not signed in.
5. On the day: Dashboard → **CPD records** → the programme. Print the sign-in sheet, tick attendance for each day, and add walk-ins by email (they sign up first).
6. After the last day: **Select full attendance** → **Issue certificates**. Points appear in each participant's My CPD at once.
7. Participants get a "How did it go?" prompt in My CPD. Read the averages and comments on the register page; download the anonymous CSV.
8. Dashboard → **CPD records**: download the participant CSV for the NMC.

Link to the academy from the main website, for example a "Learner login" button pointing at `https://cpd.jakconsultant.com`.

# JAK Consult CPD Academy

The online learning platform of **JAK Consult**, Sunyani, Ghana, a Continuing Professional
Development (CPD) provider recognised by the Nursing and Midwifery Council of Ghana
(Provider Reg. No. NMC/CPD-26/030). Nurses and midwives sign in, take CPD programmes,
earn CPD points and keep their certificates in one place.

Main website: <https://jakconsultant.com> · Contact: info@jakconsultant.com · +233 24 972 7900

## What it does

- **Login-first academy** on its own subdomain (for example `cpd.jakconsultant.com`): the home page is the sign-in page, and learners land on their courses.
- **CPD programmes**: points, format (in person, online, blended), venue, dates, fee in GH₵, eligibility and programme code on every course.
- **My CPD**: each learner's points by year, certificates and a printable transcript for licence renewal.
- **Certificates** that show the CPD points, the participant's NMC PIN and the provider number, each verifiable online.
- **Programme register** for in-person sessions: daily attendance, walk-ins, printable sign-in sheet, and certificate issuing to everyone who attended.
- **Evaluations**: participants rate each programme; staff see averages, anonymous comments and a CSV.
- **NMC reports**: participant CSV with names, NMC PINs, professions, facilities, regions and points.
- **AI tutor and course assistant** powered by OpenRouter.

See [JAK_CPD.md](JAK_CPD.md) for configuration, setup and how to run a programme.

## Running it

| Part | Folder | Stack |
| --- | --- | --- |
| API | `apps/api` | Python 3.14, FastAPI, PostgreSQL (pgvector), Redis |
| Web | `apps/web` | Next.js |
| Live editing | `apps/collab` | Node.js (Hocuspocus) |

**On your own computer:** see [local/README.md](local/README.md). One command starts the whole
academy with Docker Desktop at http://localhost.

**On a server:** `docker build -t jakconsult-academy .` from the repository root builds one image with
the web app, API and live-editing server behind nginx on port 80. Run it next to PostgreSQL (with
the pgvector extension) and Redis, configured with the `LEARNHOUSE_*` environment variables listed
in `docs/content/self-hosting/configuration/environment-variables.mdx` and [JAK_CPD.md](JAK_CPD.md).
Build from this repository rather than using the stock LearnHouse image, which lacks the JAK features.
Then run `apps/api/scripts/jak_cpd_setup.py` once to apply the JAK Consult branding and signup fields.

## Licence and credits

This platform is a modified version of [LearnHouse](https://github.com/learnhouse/learnhouse),
open-source software released under the GNU Affero General Public License v3.0. It remains under
the same licence: see [LICENSE](LICENSE). Because the AGPL covers software offered over a network,
the source code of this modified version, including JAK Consult's changes, must stay available to
the academy's users (this repository fulfils that if it is public, or link to it from the academy).

Internal names such as `LEARNHOUSE_*` environment variables and `@learnhouse/*` packages are kept
from the original project so that its configuration, tooling and updates keep working.

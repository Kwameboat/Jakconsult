"""Apply JAK Consult CPD Academy branding and NMC signup fields to an organization.

Idempotent: run it again after changing anything below and it overwrites the
same settings. It talks to the JAK Consult HTTP API with an admin account, so it
works against a local dev instance or a production install alike.

    uv run python scripts/jak_cpd_setup.py \
        --api http://localhost:1338 --email admin@school.dev --password '...'

Options: --org-slug (default "default"), --skip-logos, --with-landing.

The academy is meant to run on a subdomain of the main JAK Consult website with
NEXT_PUBLIC_LEARNHOUSE_LOGIN_HOME=true on the web app, so "/" is the login page
and there is no landing page. --with-landing publishes the optional CPD landing
page (with a "Register your interest" form) for an install that wants one.
"""

from __future__ import annotations

import argparse
import sys

import io

import httpx

BRAND_NAVY = "#0d0e4f"
BRAND_RED = "#ef0000"

LOGO_URL = "https://jakconsultant.com/wp-content/uploads/2019/10/jak-logo.png"
SQUARE_LOGO_URL = "https://jakconsultant.com/wp-content/uploads/2020/06/cropped-jak-favicon-270x270.png"
FAVICON_URL = "https://jakconsultant.com/wp-content/uploads/2020/06/cropped-jak-favicon-192x192.png"

ORG = {
    "name": "JAK Consult CPD Academy",
    "label": "CPD for Nurses & Midwives",
    "description": (
        "Continuing Professional Development for nurses and midwives in Ghana, "
        "run by JAK Consult, a CPD consultancy recognised by the Nursing and "
        "Midwifery Council of Ghana (Reg. No. NMC/CPD-26/030)."
    ),
    "about": (
        "JAK Consult holds a Certificate of Recognition as a Continuing Professional "
        "Development Consultancy from the Nursing and Midwifery Council of Ghana "
        "(Registration No. NMC/CPD-26/030, valid August 2026 to July 2027). "
        "Each programme states its topic, learning outcomes, fees, delivery format "
        "and confirmed CPD points before registration.\n\n"
        "Opp. GCB Bank, Market Branch, Sunyani, Ghana. "
        "Tel: +233 24 972 7900 / +233 24 619 6903. "
        "Monday to Friday, 8am to 5pm."
    ),
    "email": "info@jakconsultant.com",
    "links": {"Website": "https://jakconsultant.com", "CPD Training": "https://jakconsultant.com/cpd-training/"},
}

PROFESSIONS = [
    "Registered General Nurse (RGN)",
    "Registered Midwife (RM)",
    "Registered Mental Health Nurse (RMN)",
    "Registered Community Health Nurse (RCHN)",
    "Public Health Nurse",
    "Nurse Assistant Clinical (NAC)",
    "Nurse Assistant Preventive (NAP)",
    "Nurse / Midwife Educator",
    "Nurse / Midwife Manager",
    "Other",
]

GHANA_REGIONS = [
    "Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra",
    "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West",
    "Volta", "Western", "Western North",
]

SIGNUP_FIELDS = [
    {"key": "profession", "label": "Profession", "type": "select", "required": True,
     "order": 0, "options": PROFESSIONS},
    {"key": "nmc_pin", "label": "NMC PIN / Registration number", "type": "text",
     "required": True, "order": 1, "max_length": 40,
     "placeholder": "As printed on your NMC licence",
     "help_text": "Shown on your CPD certificates so the points can be credited to you."},
    {"key": "phone", "label": "Phone number", "type": "text", "required": True,
     "order": 2, "max_length": 20, "placeholder": "+233 ..."},
    {"key": "facility", "label": "Facility / Workplace", "type": "text",
     "required": False, "order": 3, "max_length": 160},
    {"key": "region", "label": "Region", "type": "select", "required": False,
     "order": 4, "options": GHANA_REGIONS},
]

THEME = {
    "color": BRAND_NAVY,
    "font": "",
    "theme": {
        "accent_mode": "brand",
        "header_style": "brand",
        "secondary_color": BRAND_RED,
        "radius": "soft",
        "button_style": "solid",
        "card_style": "shadow",
        "background": "tint",
    },
}

AUTH_BRANDING = {
    "welcome_message": "CPD for nurses and midwives in Ghana. Recognised by the NMC (NMC/CPD-26/030).",
    "background_type": "gradient",
    "text_color": "light",
}

COURSE_END = {
    "message": "Well done! Your CPD certificate and points are now on your My CPD page.",
    "button_text": "View My CPD",
    "button_link": "/cpd/me",
}

FOOTER = "© JAK Consult · NMC-recognised CPD Consultancy, Reg. No. NMC/CPD-26/030 · Sunyani, Ghana"


def logo_for_dark_header(png: bytes) -> bytes:
    """The header is painted navy, so the navy parts of the logo would vanish:
    recolor dark-blue pixels to white and keep the red swoosh and lettering."""
    from PIL import Image

    im = Image.open(io.BytesIO(png)).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a and b > r and b > 40 and r < 120:  # navy / dark blue family
                px[x, y] = (255, 255, 255, a)
    out = io.BytesIO()
    im.save(out, format="PNG")
    return out.getvalue()


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--api", default="http://localhost:1338")
    ap.add_argument("--email", required=True)
    ap.add_argument("--password", required=True)
    ap.add_argument("--org-slug", default="default")
    ap.add_argument("--skip-logos", action="store_true")
    ap.add_argument("--with-landing", action="store_true",
                    help="Also publish the CPD landing page (off: the subdomain opens on the login page).")
    args = ap.parse_args()

    base = args.api.rstrip("/") + "/api/v1"
    with httpx.Client(timeout=60) as c:
        r = c.post(f"{base}/auth/login", data={"username": args.email, "password": args.password})
        r.raise_for_status()
        c.headers["Authorization"] = f"Bearer {r.json()['tokens']['access_token']}"

        r = c.get(f"{base}/orgs/slug/{args.org_slug}")
        r.raise_for_status()
        org_id = r.json()["id"]

        def step(label: str, resp: httpx.Response) -> None:
            ok = resp.status_code < 300
            print(f"{'ok ' if ok else 'ERR'} {label}" + ("" if ok else f": {resp.status_code} {resp.text[:300]}"))
            if not ok:
                raise SystemExit(1)

        step("organization details", c.put(f"{base}/orgs/{org_id}", json=ORG))
        step("theme (navy + red)", c.put(f"{base}/orgs/{org_id}/config/theme", json=THEME))
        step("signup fields", c.put(f"{base}/orgs/{org_id}/config/signup-fields", json={"fields": SIGNUP_FIELDS}))
        step("login page branding", c.put(f"{base}/orgs/{org_id}/config/auth_branding", json=AUTH_BRANDING))
        step("course completion message", c.put(f"{base}/orgs/{org_id}/config/course-end", json=COURSE_END))
        step("footer", c.put(f"{base}/orgs/{org_id}/config/footer_text", params={"footer_text": FOOTER}))
        step("email sender name", c.put(f"{base}/orgs/{org_id}/config/email_sender_name",
                                        params={"email_sender_name": "JAK Consult CPD"}))

        if not args.skip_logos:
            for label, url, path, field in [
                ("logo", LOGO_URL, "logo", "logo_file"),
                ("square logo", SQUARE_LOGO_URL, "square_logo", "square_logo_file"),
                ("favicon", FAVICON_URL, "favicon", "favicon_file"),
            ]:
                img = httpx.get(url, timeout=60, follow_redirects=True)
                img.raise_for_status()
                content = logo_for_dark_header(img.content) if path == "logo" else img.content
                step(label, c.put(f"{base}/orgs/{org_id}/{path}",
                                  files={field: (url.rsplit("/", 1)[-1], content, "image/png")}))

        if args.with_landing:
            # Imported here: it needs the API source tree (run from apps/api).
            sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[1]))
            from scripts.jak_cpd_landing import build_home_doc

            pages = c.get(f"{base}/landing/org/{org_id}")
            step("landing pages", pages)
            home = next(p for p in pages.json()["pages"] if p["is_home"])
            page = c.get(f"{base}/landing/pages/{home['page_uuid']}").json()
            step("home page draft", c.put(
                f"{base}/landing/pages/{home['page_uuid']}/draft",
                json={"doc": build_home_doc(ORG["name"]), "base_revision": page["draft_revision"]},
            ))
            step("publish home page", c.post(f"{base}/landing/pages/{home['page_uuid']}/publish", json={"label": "JAK Consult CPD home"}))

    print(f"Done: organization '{args.org_slug}' is now {ORG['name']}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

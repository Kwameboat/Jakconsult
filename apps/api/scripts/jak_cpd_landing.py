"""The JAK Consult CPD home page, built from JAK Consult's landing-page recipes.

Used by ``jak_cpd_setup.py``. The "Register your interest" form is a landing
page form block: its messages show up in the dashboard under the landing page
editor's form submissions, with every field below.
"""

from __future__ import annotations

from src.services.landing.recipes import build_section, el
from src.services.landing.schema import empty_doc

NAVY = "#0d0e4f"
RED = "#ef0000"

PROFESSIONS = [
    "Registered General Nurse (RGN)", "Registered Midwife (RM)", "Registered Mental Health Nurse (RMN)",
    "Registered Community Health Nurse (RCHN)", "Public Health Nurse", "Nurse Assistant Clinical (NAC)",
    "Nurse Assistant Preventive (NAP)", "Nurse / Midwife Educator", "Nurse / Midwife Manager", "Other",
]
REGIONS = [
    "Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East",
    "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North",
]

INTEREST_FORM_FIELDS = [
    {"key": "name", "label": "Full name", "type": "text", "required": True},
    {"key": "email", "label": "Email", "type": "email", "required": True},
    {"key": "phone", "label": "Phone / WhatsApp", "type": "tel", "required": True, "placeholder": "+233 ..."},
    {"key": "profession", "label": "Profession", "type": "select", "required": True, "options": PROFESSIONS},
    {"key": "nmc_pin", "label": "NMC PIN (optional)", "type": "text"},
    {"key": "facility", "label": "Facility / Workplace", "type": "text"},
    {"key": "region", "label": "Region", "type": "select", "options": REGIONS},
    {"key": "format", "label": "Preferred format", "type": "select",
     "options": ["In person (Sunyani)", "Online", "Either"]},
    {"key": "topics", "label": "Training topics you are interested in", "type": "textarea", "required": True,
     "placeholder": "e.g. infection prevention, emergency obstetric care, leadership for nurse managers"},
    {"key": "acknowledge", "label": "I understand that sending an enquiry does not reserve a place on a programme.",
     "type": "checkbox", "required": True},
]


def _interest_section() -> dict:
    node = build_section({
        "kind": "contact",
        "eyebrow": "Get in touch",
        "heading": "Register your interest",
        "subheading": (
            "Tell us your profession and the training topics you are interested in. Our team will "
            "share programme availability, dates, fees and registration details. "
            "You can also call +233 24 972 7900 or email info@jakconsultant.com."
        ),
        "anchor": "cpd-interest",
        "background": "surface",
    })

    def patch(n: dict) -> None:
        if n.get("type") == "form":
            n["props"] = {
                "fields": INTEREST_FORM_FIELDS,
                "submitLabel": "Register my interest",
                "successText": "Thank you! The JAK Consult team will contact you about upcoming CPD programmes.",
            }
        for c in n.get("children") or []:
            patch(c)

    patch(node)
    return node


def build_home_doc(org_name: str) -> dict:
    ctx = {"org_name": org_name}
    sections = [
        build_section({
            "kind": "hero",
            "eyebrow": "NMC-recognised CPD Consultancy · Reg. No. NMC/CPD-26/030",
            "heading": "Continuing Professional Development for Nurses and Midwives",
            "subheading": (
                "Take the next step in your professional development with JAK Consult. "
                "Recognised by the Nursing and Midwifery Council of Ghana to run CPD programmes "
                "for nurses and midwives in Ghana."
            ),
            "buttons": [
                {"label": "Register your interest", "href": "#cpd-interest"},
                {"label": "Browse CPD programmes", "href": "/courses"},
            ],
            "background": "primary",
        }, ctx),
        build_section({
            "kind": "stats",
            "items": [
                {"value": "NMC", "label": "Recognised CPD Consultancy"},
                {"value": "NMC/CPD-26/030", "label": "Registration number"},
                {"value": "2026–27", "label": "Valid Aug 2026 – Jul 2027"},
            ],
        }, ctx),
        build_section({
            "kind": "features",
            "eyebrow": "Professional growth",
            "heading": "Keep learning. Build your practice.",
            "subheading": "Continuing professional development opportunities designed for nurses and midwives.",
            "items": [
                {"icon": "HandHeart", "title": "For Nurses and Midwives",
                 "text": "Programme-specific eligibility is included in each training announcement."},
                {"icon": "ListChecks", "title": "Clear Programme Information",
                 "text": "Review the topic, learning outcomes, fees, delivery format and confirmed CPD points before registering."},
                {"icon": "Certificate", "title": "Certificates and CPD Points",
                 "text": "Complete a programme to receive your certificate, with its CPD points recorded on your My CPD page."},
            ],
        }, ctx),
        build_section({
            "kind": "courses",
            "eyebrow": "Training calendar",
            "heading": "Upcoming CPD Programmes",
            "subheading": "Confirmed CPD points and participation requirements are shown with each programme.",
            "limit": 6,
        }, ctx),
        build_section({
            "kind": "steps",
            "eyebrow": "How it works",
            "heading": "From enquiry to CPD points",
            "items": [
                {"title": "Register your interest", "text": "Tell us your profession and the topics you need."},
                {"title": "Join a programme", "text": "Create your account with your NMC PIN and enrol when registration opens."},
                {"title": "Learn and complete", "text": "Attend in person or online, complete the lessons and assessments."},
                {"title": "Get your certificate", "text": "Download your CPD certificate and track your points on My CPD."},
            ],
        }, ctx),
        build_section({
            "kind": "faq",
            "eyebrow": "Your questions",
            "heading": "Frequently Asked Questions",
            "items": [
                {"question": "Who are the CPD programmes for?",
                 "answer": "The consultancy recognition covers CPD programmes for nurses and midwives in Ghana. Check each programme's announcement for specific eligibility."},
                {"question": "How many CPD points will I receive?",
                 "answer": "Points vary by programme. Confirmed CPD points are stated in the programme details before registration."},
                {"question": "Will training be online or in person?",
                 "answer": "The delivery format and venue or online access details are provided for each programme."},
                {"question": "How do I register?",
                 "answer": "Create an account, then enrol on a programme when it opens for registration. Not sure yet? Register your interest below and our team will contact you."},
                {"question": "Where can I see my CPD points?",
                 "answer": "Sign in and open My CPD to see every certificate you have earned, its CPD points and your yearly total."},
            ],
        }, ctx),
        _interest_section(),
    ]

    doc = empty_doc()
    doc["theme"]["colors"].update({"primary": "brand", "secondary": NAVY, "accent": RED})
    doc["root"] = sections
    return doc

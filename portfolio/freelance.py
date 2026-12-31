"""
Content for the Freelancing page (/freelancing/).

Everything here is drawn from verified sources: the project case studies in seed.py, public GitHub
READMEs and the skills list. Nothing is a paid client project unless it says so, and there are no
invented clients, results or progress figures.

The services and projects below are the *defaults*. The live dashboard (/freelancing/admin/) can
override them; its edits are stored in Cloudflare KV and rendered by functions/freelancing/index.js.
The option lists (project types, budgets, timelines) must match functions-lib/freelance.js.
"""

from django.templatetags.static import static

from . import seed

HERO = {
    "label": "Available for freelance projects",
    "lede": ("Websites, Django applications and machine learning tools that solve real problems, "
             "explained in plain language."),
    "identities": ["Python & Django Developer", "Software Developer", "Machine Learning Engineer",
                   "Digital Marketing Specialist"],
}

SERVICES = [
    {
        "slug": "website",
        "title": "Website Development",
        "summary": "Fast, responsive sites for businesses and personal brands, ready for search engines.",
        "offers": ["Business websites", "Personal portfolios", "Landing pages", "Corporate websites",
                   "Responsive web applications", "SEO-friendly website development"],
        "delivers": ["A responsive site checked on phone, tablet and desktop",
                     "On-page SEO basics: titles, descriptions, sitemap and structured data",
                     "Deployment to your hosting, or a free static host where it fits",
                     "The source code and plain handover notes"],
        "tech": ["HTML", "CSS", "JavaScript", "React"],
        "cta": "Discuss Project",
    },
    {
        "slug": "django",
        "title": "Python & Django Development",
        "summary": "Custom web applications with solid data models, permissions and automated tests.",
        "offers": ["Custom Django applications", "Backend development", "REST API development",
                   "Database architecture", "Authentication systems", "Admin dashboards",
                   "Business management software", "Booking and reservation systems"],
        "delivers": ["A Django codebase with automated tests",
                     "Role-based access, so each user sees only what they should",
                     "A REST API (Django REST Framework) where your front end or app needs one",
                     "Setup and deployment documentation"],
        "tech": ["Python", "Django", "REST Framework", "MySQL"],
        "cta": "Discuss Project",
    },
    {
        "slug": "business-software",
        "title": "Custom Business Software",
        "summary": "POS, inventory, booking and reporting systems shaped around how you work.",
        "offers": ["Management systems", "Inventory management", "POS systems", "Booking management",
                   "Financial tracking", "Customer management", "Reporting dashboards", "Workflow automation"],
        "delivers": ["Your requirements written down and mapped to features",
                     "Roles and permissions for owners, managers and staff",
                     "Reports and exports (for example Excel) your team can use",
                     "An audit trail for money and stock changes where it matters"],
        "tech": ["Django", "MySQL", "Excel reports"],
        "cta": "Discuss Project",
    },
    {
        "slug": "ml",
        "title": "Machine Learning & AI Solutions",
        "summary": "Models trained on your data, measured honestly and delivered ready to use.",
        "offers": ["Predictive machine learning systems", "Data analysis", "Classification and regression models",
                   "Recommendation systems", "AI-powered business features", "Computer vision applications"],
        "delivers": ["Data cleaning and a documented dataset",
                     "A trained model with an honest evaluation on held-out data",
                     "An API or integration so the model is usable in your product",
                     "Notes on limits and how to improve it with more data"],
        "tech": ["Scikit-learn", "PyTorch", "YOLO", "FastAPI"],
        "cta": "Discuss Project",
    },
    {
        "slug": "integration",
        "title": "API & System Integration",
        "summary": "Payments, email, messaging and other services connected securely.",
        "offers": ["Third-party API integration", "Payment gateway integration", "Email automation",
                   "SMS and notification services through the provider's API", "External service integration",
                   "Backend automation"],
        "delivers": ["Integration code with errors, retries and duplicates handled",
                     "Secrets kept on the server, never in the browser",
                     "Tests for the integration's success and failure paths",
                     "A short guide to the settings you control"],
        "tech": ["REST APIs", "Python", "Cloudflare Workers"],
        "cta": "Discuss Project",
    },
    {
        "slug": "maintenance",
        "title": "Website Maintenance & Support",
        "summary": "Bug fixes, speed, security and new features for a site you already have.",
        "offers": ["Bug fixing", "Performance optimisation", "Security improvements", "Feature updates",
                   "Backend improvements", "Ongoing technical support"],
        "delivers": ["A written list of what I found, by priority",
                     "Fixes with before-and-after checks",
                     "Speed and accessibility measured with Lighthouse",
                     "Support continued as agreed, in scope and in writing"],
        "tech": ["Django", "JavaScript", "Lighthouse"],
        "cta": "Discuss Project",
    },
]

PROCESS = [
    ("Discovery", "We define the goal, the users and the scope."),
    ("Planning", "You get milestones, a timeline and a cost in writing."),
    ("Design & Development", "I build in stages you can see and comment on."),
    ("Testing", "Function, speed, security and every screen size."),
    ("Launch & Support", "Deployment, handover and help afterwards."),
]

WHY = [
    ("Tailored Solutions", "Built around your process, not adapted from a template."),
    ("Clean & Secure Development", "Readable, tested code with role-based access as standard."),
    ("Transparent Communication", "Plain updates, honest estimates and limits stated early."),
    ("Long-Term Support", "Fixes and improvements after launch, agreed in writing."),
]

STACK = [
    ("Backend", ["Python", "Django", "Django REST Framework", "FastAPI", "Flask", "Node.js / Express"]),
    ("Frontend", ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Tailwind CSS"]),
    ("AI & Machine Learning", ["PyTorch", "TensorFlow", "Scikit-learn", "YOLO", "NumPy", "Pandas"]),
    ("Database & Tools", ["MySQL", "SQLite", "MongoDB", "Redis", "Docker", "Git & GitHub"]),
]

# Keep keys and labels in step with functions-lib/freelance.js.
PROJECT_TYPES = [
    ("website", "Custom website"),
    ("django", "Python & Django application"),
    ("business-software", "Custom business software"),
    ("ml", "Machine learning solution"),
    ("integration", "API & system integration"),
    ("maintenance", "Website maintenance & improvement"),
    ("other", "Something else"),
]
BUDGETS = [
    ("under-300", "Under US$300"),
    ("300-1000", "US$300 – 1,000"),
    ("1000-3000", "US$1,000 – 3,000"),
    ("3000-plus", "Over US$3,000"),
    ("discuss", "Not sure yet — let's discuss"),
]
TIMELINES = [
    ("asap", "As soon as possible"),
    ("1-month", "Within a month"),
    ("1-3-months", "1 – 3 months"),
    ("3-plus-months", "More than 3 months"),
    ("flexible", "Flexible"),
]

STATUS_LABELS = {"completed": "Completed", "active": "Active", "in-development": "In development",
                 "maintenance": "Maintenance"}

# "badge" is the label on each project card; "label" names the category in the dashboard.
GROUPS = [
    {"id": "completed", "label": "Completed work", "badge": "Completed", "filter": "Completed"},
    {"id": "ongoing", "label": "Ongoing products", "badge": "Ongoing", "filter": "Ongoing"},
    {"id": "personal", "label": "Personal projects", "badge": "Personal project", "filter": "Personal Projects"},
]

# Icon per service slug (templates/partials/icons.html). Mirrored in functions-lib/render.js.
SERVICE_ICONS = {"website": "layout", "django": "server", "business-software": "briefcase", "ml": "cpu",
                 "integration": "plug", "maintenance": "wrench"}


def _images(slug: str, limit: int = 4) -> list[dict]:
    project = next((p for p in seed.PROJECTS if p["slug"] == slug), {})
    out = []
    for item in (project.get("gallery") or [])[:limit]:
        width = item["widths"][0]
        out.append({"src": static(f"{item['src']}-{width}.webp"), "alt": item["alt"],
                    "w": width, "h": round(item["h"] * width / item["w"])})
    return out


def _shots(slug: str, alt: str) -> list[dict]:
    """A capture of the running app in static/img/projects/<slug>/, for projects without a seed gallery."""
    return [{"src": static(f"img/projects/{slug}/home-960.webp"), "alt": alt, "w": 960, "h": 600}]


def _seed(slug: str) -> dict:
    return next(p for p in seed.PROJECTS if p["slug"] == slug)


def _stack(slug: str) -> list[str]:
    return [s.strip() for s in _seed(slug)["stack"].split(",") if s.strip()]


def projects() -> list[dict]:
    """Default project list. GitHub links only where the repository is public."""
    return [
        {
            "slug": "pos-odelltech", "name": "O'dell Tech POS System", "group": "completed", "status": "completed",
            "kind": "Internship project · O'dell Tech Ltd.", "client": "", "year": "2026",
            "brief": "A retail counter system covering sales, stock, purchases and reports, with role-based access and 281 automated tests.",
            "overview": _seed("pos-odelltech")["description"],
            "objectives": ["Implement O'dell Tech Shopping's Business Requirement Specification: 36 requirements and 12 business rules",
                           "Keep money and stock correct under concurrent use",
                           "Stop each role from doing more than its job allows"],
            "problems": ["Two tills selling the same last unit — sales run in atomic transactions with row locks",
                         "Stock changing without a trace — every change writes a stock-movement record",
                         "Discounts tampered with in the browser — eligibility is re-derived on the server"],
            "features": ["Counter workflow: search, cart, discount, tax, payment, invoice and stock update",
                         "Products, inventory, suppliers, purchases, customers, employees and returns",
                         "Four roles: Administrator, Manager, Cashier and Inventory Staff",
                         "Bulk product import from CSV or Excel with a preview before anything is saved",
                         "Sales are voided, never deleted; invoices and sales reports",
                         "281 automated tests, passing on SQLite and MySQL"],
            "building": [], "stack": _stack("pos-odelltech"),
            "timeline": "16 August – 19 September 2026 (internship)", "progress": "", "expected": "",
            "live": "https://pos.odelltech.com", "live_label": "Staff login",
            "github": "", "case_study": "/work/pos-odelltech/", "images": _images("pos-odelltech"),
            "featured": True, "visible": True,
        },
        {
            "slug": "pothpradarshak", "name": "PothPradarshak", "group": "completed", "status": "completed",
            "kind": "Academic thesis", "client": "", "year": "2026",
            "brief": "A real-time vision assistant that spots footpath hazards and speaks guidance in Bengali or English.",
            "overview": ("My undergraduate thesis: a real-time system that detects people, vehicles and footpath hazards "
                         "in a camera feed and speaks short navigation guidance in Bengali or English. A research "
                         "prototype, not a certified mobility aid."),
            "objectives": ["Detect the obstacles that matter on Dhaka footpaths",
                           "Decide which object matters most right now",
                           "Speak brief guidance without talking over itself"],
            "problems": ["Off-the-shelf datasets barely represent Dhaka footpaths — built a 2,782-image dataset",
                         "Raw detections aren't actionable — added priority scoring by danger, position and distance",
                         "Constant speech is unusable — speech triggers only on new or worsening hazards, with cooldowns"],
            "features": ["YOLO11n detector trained on the custom dataset",
                         "Live camera, image upload and video upload modes",
                         "Bengali and English voice guidance at about 25 FPS on a laptop GPU",
                         "Held-out evaluation: mAP@50 0.837 on people and 0.781 on parked vehicles; weaker on rare classes"],
            "building": [], "stack": _stack("pothpradarshak"),
            "timeline": "2026", "progress": "", "expected": "",
            "live": "", "live_label": "", "github": "", "case_study": "/work/pothpradarshak/",
            "images": _images("pothpradarshak", 3), "featured": True, "visible": True,
        },
        {
            "slug": "turfbari", "name": "TurfBari", "group": "ongoing", "status": "active",
            "kind": "My own startup · Founder & main developer", "client": "", "year": "2026",
            "brief": "A live booking platform for football turfs in Bangladesh, with tools for venue owners and managers.",
            "overview": _seed("turfbari")["description"],
            "objectives": ["Bring turf discovery and booking requests into one place for Bangladesh",
                           "Give venue owners and managers tools for daily operations"],
            "problems": ["Scattered listings and manual coordination for venue bookings",
                         "Overlapping reservations — booking operations use database row locking"],
            "features": ["Separate public, venue-owner, manager and platform-admin workflows",
                         "Tenant-scoped venue data with role-based API checks",
                         "Venue listings and details, slot and price views, booking requests and QR links",
                         "Operational tools including Excel reports and payment tracking",
                         "Documented SSLCommerz online payment validation and manual transaction-reference payments"],
            "building": [], "stack": _stack("turfbari"),
            "timeline": "2026 — live and actively developed", "progress": "", "expected": "",
            "live": "https://turfbari.onrender.com/", "live_label": "turfbari.onrender.com",
            "github": "", "case_study": "/work/turfbari/", "images": _images("turfbari", 1),
            "featured": True, "visible": True,
        },
        {
            "slug": "addaplay", "name": "AddaPlay", "group": "ongoing", "status": "in-development",
            "kind": "Personal product · In development", "client": "", "year": "2026",
            "brief": "Party games for friends in the same room. Share a code and every phone becomes a private controller.",
            "overview": ("A mobile-first, real-time multiplayer party-games platform for families and friends in the same "
                         "room. No accounts: create a room, share a 6-character code or QR code, and every phone becomes "
                         "a private controller."),
            "objectives": ["Make group games easy to start on any phone, with no sign-up",
                           "Keep each player's secret information private"],
            "problems": ["Hidden words and votes leaking to other players — the server holds secret state and sends each player only their own view",
                         "Dropped connections mid-game — reconnection restores state, and the host role transfers if the host leaves"],
            "features": ["Four playable games: Guess the Spy, Imposter Word, Truth or Dare and Who Is Most Likely To?",
                         "Room codes, QR invites, an in-app QR scanner and shareable join links",
                         "English and Bangla interface with bilingual question packs",
                         "A custom pack studio for your own questions",
                         "Dark and light themes, sound effects and an installable web app"],
            "building": ["Six further games listed in the library for a later phase"],
            "stack": ["Python", "FastAPI", "WebSockets", "SQLAlchemy", "React", "TypeScript", "Vite", "Tailwind CSS"],
            "timeline": "Started December 2026", "progress": "", "expected": "",
            "live": "", "live_label": "", "github": "https://github.com/NahiduzzamanDipu/addaplay", "case_study": "",
            "images": _shots("addaplay", "The AddaPlay home screen with its library of party games"), "featured": False, "visible": True,
        },
        {
            "slug": "citizencare", "name": "CitizenCare", "group": "personal", "status": "completed",
            "kind": "Full-stack web platform", "client": "", "year": "2026",
            "brief": "A public-safety platform for incident reports, SOS alerts and camera-based detection.",
            "overview": _seed("citizencare")["description"],
            "objectives": ["Let citizens, police and administrators share one system safely"],
            "problems": ["Each role must see and do only what it should — admin-issued police registration codes, roles never taken from the request"],
            "features": ["Incident reports with photos, video and a map pin; SOS alerts",
                         "Live police command view with verify, false and resolved actions",
                         "Separate YOLOv8 service raising alerts from camera feeds",
                         "Rate limiting, bcrypt passwords and an append-only audit log"],
            "building": [], "stack": _stack("citizencare"),
            "timeline": "2026", "progress": "", "expected": "",
            "live": "", "live_label": "", "github": "", "case_study": "/work/citizencare/",
            "images": _images("citizencare", 3), "featured": True, "visible": True,
        },
        {
            "slug": "meal-management", "name": "Bachelor Meal Management", "group": "personal", "status": "completed",
            "kind": "Personal project", "client": "", "year": "2026",
            "brief": "Shared meal tracking, shopping costs and automatic month-end balances for bachelor housing.",
            "overview": _seed("meal-management")["description"],
            "objectives": ["Replace notebook and chat-thread meal records with one shared system"],
            "problems": ["Disputed meal and expense records that are painful to settle at month end"],
            "features": ["Meal tracking and shopping costs", "Automatic meal-rate calculation and per-resident balances",
                         "Group administration, reports and notifications"],
            "building": [], "stack": _stack("meal-management"),
            "timeline": "2026", "progress": "", "expected": "",
            "live": "", "live_label": "", "github": "https://github.com/NahiduzzamanDipu/bachelor-meal-management-system",
            "case_study": "/work/meal-management/", "images": _shots("meal-management", "The sign-in screen of the Bachelor Meal Management app"), "featured": False, "visible": True,
        },
        {
            "slug": "jersportss", "name": "Jersportss storefront", "group": "personal", "status": "completed",
            "kind": "Personal project · no longer live", "client": "", "year": "2025",
            "brief": "A sportswear storefront with product pages, photography and a responsive layout.",
            "overview": _seed("jersportss")["description"],
            "objectives": ["Give a sportswear seller a real web presence instead of social posts that scroll away"],
            "problems": [],
            "features": ["Product pages for individual kits", "Photography, promo video and a responsive layout",
                         "Published on GitHub Pages"],
            "building": [], "stack": _stack("jersportss"),
            "timeline": "2025", "progress": "", "expected": "",
            "live": "", "live_label": "", "github": "https://github.com/NahiduzzamanDipu/jersport.github.io",
            "case_study": "/work/jersportss/", "images": _shots("jersportss", "The Jersportss storefront home page"), "featured": False, "visible": True,
        },
    ]


def services() -> list[dict]:
    return [dict(s, visible=True) for s in SERVICES]


# The "Your project could be next" card shows three real screenshots of shipped work (no mock-ups).
YOURS_ART = [
    {"path": "img/projects/pos-odelltech/dashboard-1080.webp", "w": 1080, "h": 511,
     "alt": "O'dell Tech POS dashboard with today's sales, stock alerts and best sellers"},
    {"path": "img/projects/turfbari/homepage-800.webp", "w": 800, "h": 450,
     "alt": "TurfBari home page for finding and booking football turfs"},
    {"path": "img/projects/citizencare/police-reports-800.webp", "w": 800, "h": 450,
     "alt": "CitizenCare police view listing incident reports"},
]


def yours_art() -> list[dict]:
    return [{"src": static(a["path"]), "alt": a["alt"], "w": a["w"], "h": a["h"]} for a in YOURS_ART]


def catalog() -> dict:
    # "yours" is read by functions/freelancing/index.js when it renders the project grid at the edge.
    return {"version": 1, "updated": "", "services": services(), "projects": projects(), "yours": yours_art()}


def cards(items: list[dict]) -> list[dict]:
    """Visible projects in display order, each with its badge."""
    badges = {g["id"]: g["badge"] for g in GROUPS}
    return [dict(p, badge=badges.get(p["group"], "")) for p in items if p.get("visible", True)]


def service_cards(items: list[dict]) -> list[dict]:
    return [dict(x, icon=x.get("icon") or SERVICE_ICONS.get(x["slug"], "code")) for x in items if x.get("visible", True)]


def review_services() -> list[str]:
    """Choices for 'What did I work on for you?' — services, then the products people can use."""
    return [s["title"] for s in SERVICES] + ["TurfBari", "Other"]

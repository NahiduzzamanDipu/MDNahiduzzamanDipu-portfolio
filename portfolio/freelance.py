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
    "eyebrow": "Freelancing · Software development",
    "headline": "Turning Ideas Into Powerful Digital Products.",
    "lede": ("I design and develop modern websites, intelligent software solutions and scalable digital products "
             "that help businesses solve real problems and grow."),
    "identities": ["Python & Django Developer", "Software Developer", "Machine Learning Engineer",
                   "Digital Solutions Developer"],
}

SERVICES = [
    {
        "slug": "website",
        "title": "Custom Website Development",
        "summary": ("Fast, responsive websites built for what your business actually needs — designed phone-first "
                    "and set up so search engines can understand them."),
        "offers": ["Business websites", "Personal portfolios", "Landing pages", "Corporate websites",
                   "Responsive web applications", "SEO-friendly website development"],
        "delivers": ["A responsive site checked on phone, tablet and desktop",
                     "On-page SEO basics: titles, descriptions, sitemap and structured data",
                     "Deployment to your hosting, or a free static host where it fits",
                     "The source code and plain handover notes"],
        "tech": ["HTML", "CSS", "JavaScript", "Django", "React"],
        "cta": "Discuss a website",
    },
    {
        "slug": "django",
        "title": "Python & Django Development",
        "summary": ("Custom Django applications and APIs with the parts that are easy to get wrong done properly: "
                    "permissions, transactions, data models and tests."),
        "offers": ["Custom Django applications", "Backend development", "REST API development",
                   "Database architecture", "Authentication systems", "Admin dashboards",
                   "Business management software", "Booking and reservation systems"],
        "delivers": ["A Django codebase with automated tests",
                     "Role-based access, so each user sees only what they should",
                     "A REST API (Django REST Framework) where your front end or app needs one",
                     "Setup and deployment documentation"],
        "tech": ["Python", "Django", "Django REST Framework", "MySQL", "SQLite", "Celery", "Redis"],
        "cta": "Discuss a Django project",
    },
    {
        "slug": "business-software",
        "title": "Custom Business Software",
        "summary": ("Software shaped around how your business already works — the way the O'dell Tech POS was built "
                    "against a written requirements specification, rule by rule."),
        "offers": ["Management systems", "Inventory management", "POS systems", "Booking management",
                   "Financial tracking", "Customer management", "Reporting dashboards", "Workflow automation"],
        "delivers": ["Your requirements written down and mapped to features",
                     "Roles and permissions for owners, managers and staff",
                     "Reports and exports (for example Excel) your team can use",
                     "An audit trail for money and stock changes where it matters"],
        "tech": ["Python", "Django", "MySQL", "JavaScript", "openpyxl"],
        "cta": "Discuss business software",
    },
    {
        "slug": "ml",
        "title": "Machine Learning Solutions",
        "summary": ("Custom machine learning built for your data and your question — not an off-the-shelf product. "
                    "Results are measured on held-out data and reported honestly, weak spots included."),
        "offers": ["Predictive machine learning systems", "Data analysis", "Classification and regression models",
                   "Recommendation systems", "AI-powered business features", "Computer vision applications"],
        "delivers": ["Data cleaning and a documented dataset",
                     "A trained model with an honest evaluation on held-out data",
                     "An API or integration so the model is usable in your product",
                     "Notes on limits and how to improve it with more data"],
        "tech": ["Python", "Scikit-learn", "PyTorch", "NumPy", "Pandas", "YOLO", "FastAPI"],
        "cta": "Discuss an ML idea",
    },
    {
        "slug": "integration",
        "title": "API & System Integration",
        "summary": ("Connecting your system to the services it depends on — payments, email, messaging and other "
                    "APIs — with failures handled instead of ignored."),
        "offers": ["Third-party API integration", "Payment gateway integration", "Email automation",
                   "SMS and notification services through the provider's API", "External service integration",
                   "Backend automation"],
        "delivers": ["Integration code with errors, retries and duplicates handled",
                     "Secrets kept on the server, never in the browser",
                     "Tests for the integration's success and failure paths",
                     "A short guide to the settings you control"],
        "tech": ["Python", "Django", "REST APIs", "JavaScript", "Cloudflare Workers"],
        "cta": "Discuss an integration",
    },
    {
        "slug": "maintenance",
        "title": "Website Maintenance & Improvement",
        "summary": ("Fixing, speeding up and extending a site or app you already have — starting with an honest look "
                    "at what's there."),
        "offers": ["Bug fixing", "Performance optimisation", "Security improvements", "Feature updates",
                   "Backend improvements", "Ongoing technical support"],
        "delivers": ["A written list of what I found, by priority",
                     "Fixes with before-and-after checks",
                     "Speed and accessibility measured with Lighthouse",
                     "Support continued as agreed, in scope and in writing"],
        "tech": ["Python", "Django", "JavaScript", "HTML", "CSS", "Lighthouse"],
        "cta": "Discuss maintenance",
    },
]

PROCESS = [
    ("Discovery & Requirements", "Understand your business, your objectives and what the software must do — written down so we agree on it."),
    ("Planning & Architecture", "Define the solution, the technology stack and a development roadmap with clear milestones."),
    ("UI/UX & Development", "Design and build the product in steps you can see and comment on as it grows."),
    ("Testing & Quality Assurance", "Test functionality, responsiveness, security and performance before anything goes live."),
    ("Deployment & Delivery", "Deploy the solution and hand over the completed project, its code and its documentation."),
    ("Maintenance & Support", "Ongoing improvements and technical support according to the agreed scope."),
]

WHY = [
    ("Custom solutions, not templates", "Built around your process. The POS system was mapped to 36 written business requirements.", "/work/pos-odelltech/"),
    ("Clean, maintainable code", "Readable code with tests — the POS project has 281 automated tests, passing on SQLite and MySQL.", "/work/pos-odelltech/"),
    ("Responsive design", "Phone-first layouts, checked across phone, tablet and desktop widths — like this site.", ""),
    ("Security-conscious development", "Role-based access, row-level locking, rate limits and server-side validation as standard.", "/work/citizencare/"),
    ("Business-focused problem solving", "I founded TurfBari to solve a real booking problem, and build with the business outcome in mind.", "/work/turfbari/"),
    ("Transparent communication", "Plain-language updates, honest estimates, and limits stated up front.", ""),
    ("A structured process", "Six clear stages from requirements to support, so you always know what happens next.", "#process"),
    ("Long-term technical support", "Maintenance and improvements after launch, as agreed in writing.", ""),
]

STACK = [
    ("Backend", ["Python", "Django", "Django REST Framework", "FastAPI", "Flask", "REST APIs", "Node.js / Express"]),
    ("Frontend", ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Tailwind CSS"]),
    ("Machine learning & data", ["Machine Learning", "Scikit-learn", "NumPy", "Pandas", "PyTorch", "TensorFlow", "Computer Vision (YOLO)"]),
    ("Databases & tools", ["MySQL", "SQLite", "MongoDB", "Redis", "Celery", "Docker", "Git & GitHub"]),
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

GROUPS = [
    {"id": "completed", "label": "Completed work", "num": "A",
     "blurb": "Finished, working systems. Each is labelled with where the work came from."},
    {"id": "ongoing", "label": "Ongoing products", "num": "B",
     "blurb": "Live or in active development. Progress is described in words; no invented percentages."},
    {"id": "personal", "label": "Personal & experimental", "num": "C",
     "blurb": "Self-initiated builds and experiments — not paid client work."},
]


def _images(slug: str, limit: int = 4) -> list[dict]:
    project = next((p for p in seed.PROJECTS if p["slug"] == slug), {})
    out = []
    for item in (project.get("gallery") or [])[:limit]:
        width = item["widths"][0]
        out.append({"src": static(f"{item['src']}-{width}.webp"), "alt": item["alt"],
                    "w": width, "h": round(item["h"] * width / item["w"])})
    return out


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
            "live": "https://pos.odelltech.com", "live_label": "pos.odelltech.com (staff login)",
            "github": "", "case_study": "/work/pos-odelltech/", "images": _images("pos-odelltech"),
            "featured": True, "visible": True,
        },
        {
            "slug": "pothpradarshak", "name": "PothPradarshak", "group": "completed", "status": "completed",
            "kind": "Academic thesis", "client": "", "year": "2026",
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
            "slug": "addaplay", "name": "AddaPlay (আড্ডাপ্লে)", "group": "ongoing", "status": "in-development",
            "kind": "Personal product", "client": "", "year": "2026",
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
            "images": [], "featured": False, "visible": True,
        },
        {
            "slug": "citizencare", "name": "CitizenCare", "group": "personal", "status": "completed",
            "kind": "Project", "client": "", "year": "2026",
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
            "images": _images("citizencare", 3), "featured": False, "visible": True,
        },
        {
            "slug": "meal-management", "name": "Bachelor Meal Management", "group": "personal", "status": "completed",
            "kind": "Personal project", "client": "", "year": "2026",
            "overview": _seed("meal-management")["description"],
            "objectives": ["Replace notebook and chat-thread meal records with one shared system"],
            "problems": ["Disputed meal and expense records that are painful to settle at month end"],
            "features": ["Meal tracking and shopping costs", "Automatic meal-rate calculation and per-resident balances",
                         "Group administration, reports and notifications"],
            "building": [], "stack": _stack("meal-management"),
            "timeline": "2026", "progress": "", "expected": "",
            "live": "", "live_label": "", "github": "https://github.com/NahiduzzamanDipu/bachelor-meal-management-system",
            "case_study": "", "images": [], "featured": False, "visible": True,
        },
        {
            "slug": "jersportss", "name": "Jersportss storefront", "group": "personal", "status": "completed",
            "kind": "Personal project · no longer live", "client": "", "year": "2025",
            "overview": _seed("jersportss")["description"],
            "objectives": ["Give a sportswear seller a real web presence instead of social posts that scroll away"],
            "problems": [],
            "features": ["Product pages for individual kits", "Photography, promo video and a responsive layout",
                         "Published on GitHub Pages"],
            "building": [], "stack": _stack("jersportss"),
            "timeline": "2025", "progress": "", "expected": "",
            "live": "", "live_label": "", "github": "https://github.com/NahiduzzamanDipu/jersport.github.io",
            "case_study": "", "images": [], "featured": False, "visible": True,
        },
    ]


def services() -> list[dict]:
    return [dict(s, visible=True) for s in SERVICES]


def catalog() -> dict:
    return {"version": 1, "updated": "", "services": services(), "projects": projects()}


def grouped(items: list[dict]) -> list[dict]:
    visible = [p for p in items if p.get("visible", True)]
    out = []
    for g in GROUPS:
        members = [p for p in visible if p["group"] == g["id"]]
        if members:
            out.append(dict(g, items=members))
    return out


def review_services() -> list[str]:
    """Choices for 'What did I work on for you?' — services, then the products people can use."""
    return [s["title"] for s in SERVICES] + ["TurfBari", "Other"]

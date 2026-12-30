"""
Portfolio content — the single structured source for projects, skills,
education, certifications and the timeline.

Everything here is loaded into the database by migration 0004 (and can be
re-applied any time with `python manage.py seed_content`). After that the
admin at /studio/ is the place to edit it.

House rule: every figure below is copied from the project's own README or
test output. Nothing is estimated. If a number isn't measured, it isn't here.
"""

GITHUB = "https://github.com/NahiduzzamanDipu"

PROJECTS = [
    # ------------------------------------------------------------------ #
    {
        "slug": "pothpradarshak",
        "title": "A Real-Time Vision-Based Framework for Object Detection and Navigation Assistance for Visually Impaired Individuals",
        "short_title": "PothPradarshak",
        "category": "ai-ml",
        "kind": "thesis",
        "role": "Thesis author — dataset, training, evaluation and the real-time application",
        "tagline": "A YOLO-based vision assistant that turns Dhaka footpath scenes into spoken Bengali guidance",
        "description": (
            "PothPradarshak (পথপ্রদর্শক, “the one who shows the way”) is my undergraduate thesis prototype: a "
            "real-time system that watches a camera feed, detects people, vehicles and footpath hazards, works out "
            "where they are relative to the walker, and speaks short guidance in Bengali or English. It is a "
            "research prototype, not a certified mobility aid."
        ),
        "problem": (
            "Off-the-shelf detectors are trained on datasets that barely represent a Dhaka footpath — parked "
            "vehicles on the pavement, broken curbs, street obstacles — and their output is a list of boxes, not "
            "something a person can act on while walking. A useful assistant has to detect the right things, "
            "decide which one matters most right now, and say it briefly without talking over itself."
        ),
        "approach": (
            "I built both halves: a data pipeline that turns an unlabelled image folder into a verified, trainable "
            "dataset, and a runtime that goes from camera frame to spoken instruction. A YOLO11n detector is "
            "trained on footpath classes; a spatial layer converts each box into LEFT / CENTER / RIGHT and "
            "NEAR / MEDIUM / FAR; a navigation engine scores every detection and only speaks when something new "
            "or more urgent happens."
        ),
        "architecture": (
            "Runtime: camera → frame → YOLO detector → spatial analysis → navigation engine → voice engine → web UI. "
            "Three threads keep it responsive — camera capture (newest frame wins, auto-reconnect), the vision "
            "pipeline, and text-to-speech synthesis — so a slow voice call never stalls detection.\n"
            "The detector is isolated in a single module, the only one that imports Ultralytics, so the model can "
            "be swapped without touching the rest. A FastAPI backend serves the annotated video as an MJPEG stream "
            "and exposes detections and uploads (image or video analysis) over a JSON API.\n"
            "Training side: build annotation set → auto-label → human review → prepare dataset (70/20/10 split) → "
            "train → validate. Each step is its own script so a stage can be re-run without redoing the others."
        ),
        "pipeline": [
            {"title": "Camera", "detail": "Threaded capture, newest frame wins"},
            {"title": "Detection", "detail": "YOLO11n, footpath classes"},
            {"title": "Spatial analysis", "detail": "Left / centre / right · near / medium / far"},
            {"title": "Navigation engine", "detail": "Priority score, events, cooldown"},
            {"title": "Voice", "detail": "Bengali (edge-tts) · English (pyttsx3)"},
            {"title": "Web UI", "detail": "FastAPI · MJPEG stream · JSON API"},
        ],
        "implementation": (
            "Dataset: started from 21,359 raw, unannotated images; selected the Dhaka footpath group and removed "
            "near-duplicates with perceptual hashing, leaving 2,787 images.\n"
            "Labelling: YOLO-World (open-vocabulary) proposed 24,010 candidate boxes in 5.6 minutes; 3,454 "
            "mechanical errors were filtered automatically (cross-prompt duplicates, whole-image boxes, specks) "
            "and the rest were verified by hand — 2,782 images exported.\n"
            "Training: YOLO11n, 100 epochs, 640 px, batch 8 on a laptop RTX 3050 Ti with the CUDA build of PyTorch "
            "(about 11× faster than CPU on the same machine).\n"
            "Priority scoring: danger class +100, centre of path +50, near +30, medium +12, with confidence as the "
            "tie-break — so a nearby hazard in the walker's path always outranks a distant person off to the side.\n"
            "Speech control: the system speaks on a new object, worsening proximity, or movement into the path, "
            "with a per-object cooldown (3 s) and a global minimum gap (1.2 s) so it never chatters.\n"
            "Voice: Bengali through edge-tts (bn-BD-NabanitaNeural), English offline through pyttsx3, with the "
            "browser's Web Speech API as a fallback.\n"
            "A second, COCO-pretrained model covers twelve indoor classes (chair, bed, sink…). Those are reported "
            "separately and carry no thesis-measured accuracy."
        ),
        "challenges": (
            "No labels at all. The image folder came with no annotations, so the labelling pipeline had to be "
            "built before any training could happen.\n"
            "Severe class imbalance. Parked vehicles and people make up over 92% of the candidate boxes; the "
            "rarest classes are well under 1% each. The model learned what it was shown.\n"
            "Being honest about tiny test sets. `stairs` scores mAP@50 0.995 — on two test boxes. That is noise, "
            "not a result, and the write-up says so.\n"
            "Speech that helps rather than distracts. Announcing every detection is useless; the priority and "
            "cooldown logic took more iteration than the detector did.\n"
            "Fitting training on a 4 GB laptop GPU, which constrained model size and batch."
        ),
        "outcome": (
            "The full pipeline works end to end: live camera, uploaded image and uploaded video all run through "
            "detection, spatial reasoning and Bengali/English voice guidance at about 25 FPS on a laptop RTX 3050 "
            "Ti. On the held-out test split the trained model reaches precision 0.645, recall 0.404, mAP@50 0.419 "
            "and mAP@50-95 0.297 overall. It is genuinely good at the two well-represented classes — person "
            "(mAP@50 0.837) and parked vehicle (0.781) — and weaker on the rare classes, which have few examples."
        ),
        "metrics": [
            {"label": "mAP@50", "value": "0.419", "note": "overall, held-out test split"},
            {"label": "mAP@50 · person", "value": "0.837", "note": "878 test boxes"},
            {"label": "mAP@50 · parked vehicle", "value": "0.781", "note": "1,360 test boxes"},
            {"label": "Throughput", "value": "~25 FPS", "note": "laptop RTX 3050 Ti"},
            {"label": "Verified images", "value": "2,782", "note": "hand-checked labels"},
        ],
        "results_table": {
            "caption": "Results for seven classes on the held-out test split — YOLO11n, 100 epochs, 640 px.",
            "columns": ["Class", "Precision", "Recall", "mAP@50", "mAP@50-95", "Test boxes"],
            "rows": [
                ["person", 0.811, 0.749, 0.837, 0.600, 878],
                ["parked_vehicle", 0.758, 0.688, 0.781, 0.528, 1360],
                ["curb", 0.413, 0.450, 0.359, 0.292, 20],
                ["street_obstacle", 0.404, 0.267, 0.295, 0.197, 99],
                ["pole", 0.263, 0.222, 0.268, 0.221, 9],
                ["tree", 0.372, 0.262, 0.237, 0.138, 65],
                ["stairs", 0.785, 1.000, 0.995, 0.697, 2],
            ],
            "bar_column": 3,
            "support_column": 5,
            "support_min": 10,
            "footnote": (
                "Stairs (two test boxes) and pole (nine) are too small a sample to read as evidence — a high "
                "score there is noise, not a result."
            ),
        },
        "limitations": (
            "Rare classes are weak. Accuracy drops sharply for classes with few training examples; fixing that "
            "needs more verified data per class, not more epochs.\n"
            "Proximity is estimated from bounding-box area, not measured distance.\n"
            "No object tracking between frames.\n"
            "Single camera and viewpoint — no stereo, IMU or GPS.\n"
            "Daylight data only; night performance is untested.\n"
            "Bengali speech currently needs an internet connection.\n"
            "Runs on a laptop GPU. A real aid needs an embedded target and an end-to-end latency budget.\n"
            "Research prototype: it must not be relied on as someone's only navigation aid."
        ),
        "stack": "Python, PyTorch, Ultralytics YOLO11, YOLO-World, FastAPI, edge-tts, pyttsx3, CUDA",
        "year": "2026",
        "status": "built",
        "featured": True,
        "is_research": True,
        "highlights": [
            "YOLO11n detector trained on 2,782 hand-verified Dhaka footpath images",
            "Turns each detection into left / centre / right and near / far, then ranks by risk",
            "Spoken guidance in Bengali and English, with cooldowns so it never chatters",
            "Live camera, image upload and video modes served through FastAPI",
        ],
        "gallery": [
            {"src": "img/projects/pothpradarshak/video-mode", "widths": [800, 1600], "w": 1900, "h": 1450,
             "alt": "PothPradarshak web interface analysing a Dhaka footpath video, with detections and guidance panels",
             "caption": "Video mode: detections on a footpath clip, with the navigation and voice panels alongside."},
            {"src": "img/projects/pothpradarshak/image-mode", "widths": [800, 1600], "w": 1900, "h": 1726,
             "alt": "PothPradarshak web interface in image-upload mode, analysing an indoor photo",
             "caption": "Image mode: an uploaded photo run through the indoor (COCO) model."},
            {"src": "img/projects/pothpradarshak/per-class-map", "widths": [800, 1050], "w": 1050, "h": 750,
             "alt": "Bar chart of mAP@50 and mAP@50-95 for each PothPradarshak class on the held-out test split",
             "caption": "Per-class mAP on the held-out test split, generated by the evaluation script."},
        ],
        "links": [("GitHub", f"{GITHUB}/PothPradarshak")],
    },
    # ------------------------------------------------------------------ #
    {
        "slug": "citizencare",
        "title": "CitizenCare",
        "short_title": "CitizenCare",
        "category": "ai-ml",
        "kind": "project",
        "role": "Developer — published and documented in my GitHub repository",
        "tagline": "A public-safety platform: citizen crime reports, real-time SOS, and YOLOv8 CCTV analysis",
        "description": (
            "CitizenCare is a full-stack public safety platform. Citizens report incidents with photos, video and "
            "a map pin and can send an SOS; police verify reports and respond from a live command view; and a "
            "separate YOLOv8 service analyses connected camera feeds and raises alerts in real time."
        ),
        "problem": (
            "Incident reporting is usually slow, unverified and disconnected from the people who respond. The "
            "platform needed three very different users — citizens, police and administrators — to share one "
            "system without any of them being able to see or do more than they should."
        ),
        "approach": (
            "Three services with clear jobs: a React single-page app, an Express API that owns all data and "
            "permissions, and a Python detection service that only ever sees frames. Real-time events (SOS alerts, "
            "detections, report updates) travel over Socket.IO; everything else is REST."
        ),
        "architecture": (
            "The React SPA (Vite, Tailwind) talks to the Express API over REST and Socket.IO. The API stores users, "
            "police stations, crime reports, emergency alerts, CCTV events, notifications and an audit log in "
            "MongoDB through Mongoose.\n"
            "For CCTV, the API forwards roughly one frame per second to a Flask service running Ultralytics YOLOv8 "
            "and broadcasts any detections to police dashboards. If the AI service is down, cameras keep streaming "
            "and the UI says clearly that frames are not being analysed.\n"
            "Role-specific areas — citizen app, police command view, admin portal — plus a public map that shows "
            "verified reports only, with no reporter identity."
        ),
        "pipeline": [
            {"title": "React SPA", "detail": "Citizen · police · admin · public map"},
            {"title": "Express API", "detail": "REST + Socket.IO, JWT, role checks"},
            {"title": "MongoDB", "detail": "Reports, alerts, CCTV events, audit log"},
            {"title": "YOLOv8 service", "detail": "Flask, ~1 frame/sec from the API"},
            {"title": "Live alerts", "detail": "Pushed to police dashboards"},
        ],
        "implementation": (
            "Police accounts are not self-service: an admin creates a station, which generates a registration "
            "code that can be revealed, copied and rotated. The registration endpoint ignores any role sent in the "
            "request body.\n"
            "Every request reloads the account from the database, so a demoted or disabled user loses access "
            "immediately rather than when their token expires. Socket.IO handshakes verify the JWT and re-check "
            "the account too.\n"
            "Passwords are hashed with bcrypt (cost factor 12); login, registration and password changes are "
            "rate-limited; Helmet sets security headers.\n"
            "Uploads are limited by a MIME allow-list, a 25 MB cap and five files per report, stored on local disk "
            "or Cloudinary.\n"
            "Unverified reports are visible only to their author and staff; privileged actions are written to an "
            "append-only audit log; the last active admin cannot be demoted, disabled or deleted.\n"
            "Without a Google Maps key the app degrades gracefully: pickers fall back to coordinate inputs and "
            "maps render as tables."
        ),
        "challenges": (
            "Preventing role escalation in a system where the most privileged role (police) signs up over the "
            "public internet.\n"
            "Keeping real-time channels as strictly authorised as the REST API.\n"
            "Making the AI service optional, so the rest of the platform still works — and says so honestly — "
            "when it is not running.\n"
            "Weapon detection: the standard COCO-trained YOLOv8 model has no gun class, so real weapon alerts "
            "need a custom-trained model."
        ),
        "outcome": (
            "A working three-role platform with documented API, test cases, ER diagram and a deployment "
            "checklist, released under the MIT licence. It runs locally from a seed script; it is not deployed "
            "publicly."
        ),
        "metrics": [],
        "results_table": {},
        "limitations": (
            "Weapons are not detected out of the box — the bundled yolov8n.pt has no gun class; a custom model "
            "must be trained first. No detection accuracy has been measured.\n"
            "CCTV analysis samples about one frame per second, so it is not frame-accurate.\n"
            "Maps and address search need a billed Google Maps key.\n"
            "Not deployed publicly; no real-world usage data."
        ),
        "stack": "React, Vite, Tailwind CSS, Node.js, Express, MongoDB, Socket.IO, JWT, Python, Flask, YOLOv8, NumPy, Recharts",
        "year": "2026",
        "status": "built",
        "featured": True,
        "highlights": [
            "Citizens report incidents with photos, video and a map pin, and can send an SOS",
            "Police verify reports, answer SOS alerts and watch camera feeds from one command view",
            "A Flask + YOLOv8 service analyses about one CCTV frame per second",
            "JWT auth, bcrypt, rate limits, an audit log and role-checked Socket.IO channels",
        ],
        "gallery": [
            {"src": "img/projects/citizencare/landing", "widths": [800, 1600], "w": 3360, "h": 1890,
             "alt": "CitizenCare landing page with entry points for the police command view and the citizen app",
             "caption": "Landing page: separate entry points for police and citizens."},
            {"src": "img/projects/citizencare/police-reports", "widths": [800, 1600], "w": 3360, "h": 1890,
             "alt": "CitizenCare police view listing incident reports with verify, false and resolved actions",
             "caption": "Police view: each report can be verified, marked false or resolved."},
            {"src": "img/projects/citizencare/report-form", "widths": [800, 1600], "w": 3360, "h": 1890,
             "alt": "CitizenCare citizen app on mobile showing the report-a-crime form and SOS button",
             "caption": "Citizen app on mobile: the report form and the SOS button."},
        ],
        "links": [("GitHub", f"{GITHUB}/CitizenCare")],
    },
    # ------------------------------------------------------------------ #
    {
        "slug": "pos-odelltech",
        "title": "O'dell Tech Shopping — Point of Sale System",
        "short_title": "POS System — O'dell Tech",
        "category": "full-stack",
        "kind": "internship",
        "role": "Python/Django Developer Intern at O'dell Tech Ltd. (16 Aug – 19 Sep 2026)",
        "tagline": "A Django point-of-sale system from an internship at O'dell Tech, built to a written business specification",
        "description": (
            "A complete retail point-of-sale system in Python and Django that I worked on as a Python/Django "
            "developer intern at O'dell Tech Ltd., built to O'dell Tech Shopping's Business "
            "Requirement Specification: the counter workflow (search, cart, discount, tax, payment, invoice, stock "
            "update) plus products, inventory, suppliers, purchases, customers, employees, returns and reporting — "
            "all behind role-based access control."
        ),
        "problem": (
            "A shop till has to be right about money and stock every time, under concurrent use, and it has to "
            "stop a cashier from doing a manager's job. The specification set out 36 business requirements and "
            "twelve business rules to meet."
        ),
        "approach": (
            "Server-rendered Django with one deliberate rule: all money and stock logic lives in a single services "
            "layer, never in views. Views declare the capability they need; the services enforce the business "
            "rules; the tests pin both down."
        ),
        "architecture": (
            "One Django app rather than eight — chosen to avoid circular imports — with modularity coming from a "
            "views package (auth, dashboard, terminal, catalog, inventory, sales, people, reports) and a services "
            "layer for stock, sales, returns and purchases. Sixteen model entities follow the specification.\n"
            "Permissions are named capabilities checked by a decorator on every view; the sidebar is generated "
            "from the same capability map, so what a role can see and what it can do never drift apart.\n"
            "Server-rendered templates with hand-written CSS and vanilla JavaScript — no CDN, no build step, no "
            "front-end framework — so the till works offline on a shop network. Charts are inline SVG rendered on "
            "the server. MySQL in production, SQLite for development, selected by one environment variable."
        ),
        "pipeline": [
            {"title": "Till", "detail": "Search, barcode scan, cart"},
            {"title": "Pricing", "detail": "Product discount → subtotal → customer discount → tax"},
            {"title": "Checkout", "detail": "Atomic transaction, row locks"},
            {"title": "Stock ledger", "detail": "Every change is a movement row"},
            {"title": "Invoice & reports", "detail": "Printable receipt, CSV, SVG charts"},
        ],
        "implementation": (
            "Sales run inside transaction.atomic() with select_for_update() row locks, so two tills cannot sell "
            "the same last unit.\n"
            "Stock changes only through one function that also writes a stock-movement row — an auditable ledger "
            "rather than a number that silently changes.\n"
            "Pricing is a documented, ordered calculation; loyalty discount eligibility is re-derived on the "
            "server at checkout, and extra discount parameters posted by a client are ignored (and tested).\n"
            "Four roles — Administrator, Manager, Cashier, Inventory Staff — mapped to capabilities; unauthorised "
            "access returns a styled 403.\n"
            "Bulk product import from CSV or Excel with a preview step: every row is marked New, Update, Warning "
            "or Error before anything is written, then valid rows commit in one transaction.\n"
            "Sales are voided, never deleted, and line items snapshot the product name and price at the time of "
            "sale.\n"
            "Security: login lockout after repeated failures, PBKDF2 password hashing, secure session cookies, "
            "and staff screens that show customer numbers only — never name, email or address.\n"
            "Deployment is scripted for cPanel shared hosting (Passenger WSGI, WhiteNoise for static files)."
        ),
        "challenges": (
            "Concurrency: unique employee IDs and correct stock under parallel requests — verified with a test "
            "that runs eight threads at once.\n"
            "Running the same test suite against both SQLite and MySQL, including a MySQL time-zone pitfall that "
            "made date filters return nothing.\n"
            "A pinned legacy stack (Python 3.9.2, Django 4.0.3) dictated by the target host.\n"
            "Keeping customer personal data off staff screens while still recognising returning customers."
        ),
        "outcome": (
            "The specification's requirements (BR-001 to BR-036) are mapped module by module in the README, and "
            "the twelve business rules are enforced in the services layer and covered by tests. The suite is 281 "
            "tests, passing on both SQLite and MySQL."
        ),
        "metrics": [
            {"label": "Automated tests", "value": "281", "note": "passing on SQLite and MySQL"},
            {"label": "Business requirements", "value": "36", "note": "BR-001 to BR-036"},
            {"label": "Business rules", "value": "12", "note": "enforced in one services layer"},
            {"label": "Roles", "value": "4", "note": "capability-based access"},
        ],
        "results_table": {},
        "limitations": (
            "Exports are CSV only; invoices print through a print stylesheet rather than generated PDFs.\n"
            "Product photos are a URL field, not uploaded files.\n"
            "No public sign-up by design — accounts are created by an administrator or manager.\n"
            "Pinned to Python 3.9 / Django 4.0 to match the hosting environment."
        ),
        "stack": "Python, Django, MySQL, SQLite, JavaScript, HTML, CSS, WhiteNoise, openpyxl",
        "year": "2026",
        "status": "built",
        "featured": True,
        "highlights": [
            "Till workflow: product search, barcode scan, cart, discounts, tax and invoice",
            "Sales run in atomic transactions with row locks, so two tills can't sell the last unit",
            "Four roles mapped to named capabilities, checked on every view",
            "281 automated tests passing on both SQLite and MySQL",
        ],
        "gallery": [
            {"src": "img/projects/pos-odelltech/new-sale", "widths": [1080], "w": 1080, "h": 511,
             "alt": "O'dell Tech POS new-sale screen with product search results and the shopping cart",
             "caption": "New sale: product search on the left, the cart with discounts and tax on the right."},
            {"src": "img/projects/pos-odelltech/dashboard", "widths": [1080], "w": 1080, "h": 511,
             "alt": "O'dell Tech POS dashboard with today's sales, transactions, stock alerts and best sellers",
             "caption": "Dashboard: today's sales, stock alerts and best-selling products."},
            {"src": "img/projects/pos-odelltech/invoice", "widths": [1080], "w": 1080, "h": 511,
             "alt": "O'dell Tech POS printable invoice for a completed sale",
             "caption": "Printable invoice generated for a completed sale."},
            {"src": "img/projects/pos-odelltech/sales-report", "widths": [1080], "w": 1080, "h": 511,
             "alt": "O'dell Tech POS sales report with totals, discounts, refunds and net revenue for a date range",
             "caption": "Sales report filtered by date range, with CSV export."},
        ],
        "links": [
            ("GitHub", f"{GITHUB}/pos_system_odelltech"),
            ("pos.odelltech.com (staff login)", "https://pos.odelltech.com"),
        ],
    },
    # ------------------------------------------------------------------ #
    {
        "slug": "turfbari",
        "title": "TurfBari — Turf Discovery & Management Platform",
        "short_title": "TurfBari",
        "category": "full-stack",
        "kind": "personal",
        "role": "Founder & Main Developer",
        "tagline": "Discover a turf, check available slots and request a booking — with management tools for venue teams",
        "description": (
            "TurfBari is a live, multi-tenant turf-management platform and public discovery service for Bangladesh. "
            "Players can find venues, review prices and availability, and request a booking. Turf owners and managers "
            "get separate workspaces for daily operations, bookings, customers, payments and reporting."
        ),
        "problem": (
            "Turf discovery and venue operations often depend on scattered listings and manual coordination. TurfBari "
            "brings public venue information and booking requests together with tools for the people managing each venue."
        ),
        "approach": (
            "I built a public discovery and booking-request flow alongside tenant-scoped owner and manager workspaces. "
            "The application separates platform administration, venue ownership and day-to-day management permissions."
        ),
        "architecture": (
            "A Django and Django REST Framework backend owns authentication, business rules, tenant boundaries and "
            "the API. The React, TypeScript and Vite frontend provides the public site and role-specific dashboards. "
            "MySQL/MariaDB stores application data; the repository documents Celery and Redis for scheduled email work.\n"
            "Public visitors can browse and filter venues, check slot availability and prices, and submit a booking "
            "request without creating an account. Venue teams manage bookings, fields, customers, payments, expenses "
            "and reports from their workspace."
        ),
        "pipeline": [
            {"title": "Public discovery", "detail": "Search, filters, venue pages and maps"},
            {"title": "Booking request", "detail": "Live slots, prices and status lookup"},
            {"title": "Django REST API", "detail": "Authentication, tenancy and business rules"},
            {"title": "Venue workspace", "detail": "Bookings, fields, customers and reports"},
        ],
        "implementation": (
            "Built separate public, venue-owner, manager and platform-admin workflows.\n"
            "Kept venue data tenant-scoped and protected privileged actions with role-based API checks.\n"
            "Used database row locking around booking operations to guard against overlapping reservations.\n"
            "Added venue listing and detail pages, slot and price views, booking requests, QR links, and operational "
            "tools including Excel reports and payment tracking.\n"
            "Documented online SSLCommerz payment validation and manual transaction-reference payment flows."
        ),
        "challenges": (
            "Coordinating slot availability and booking updates safely under concurrent requests.\n"
            "Maintaining tenant boundaries while giving owners, managers and platform administrators different capabilities.\n"
            "Supporting both public venue discovery and detailed business operations within one product."
        ),
        "outcome": (
            "TurfBari is publicly available at turfbari.onrender.com and its source is published on GitHub. "
            "I founded the project and serve as its main developer."
        ),
        "limitations": (
            "The repository documents email reminders; SMS and WhatsApp reminders are not implemented.\n"
            "The live service depends on its configured third-party hosting and payment-provider accounts."
        ),
        "stack": "Python, Django, Django REST Framework, React, TypeScript, Vite, Tailwind CSS, MySQL/MariaDB, Celery, Redis",
        "year": "2026",
        "status": "live",
        "featured": True,
        "highlights": [
            "Public venue discovery with search, filters, location and map links",
            "Live slot and price information with account-free booking requests",
            "Tenant-scoped owner and manager workspaces with role-based access",
            "Booking, customer, payment, expense and Excel-report workflows",
            "Row-locked booking operations to help prevent conflicting reservations",
        ],
        "gallery": [
            {"src": "img/projects/turfbari/homepage", "widths": [800, 1600], "w": 1600, "h": 900,
             "alt": "TurfBari public homepage for searching and discovering football turfs in Bangladesh",
             "caption": "Public discovery page: browse venues and begin a booking request."},
        ],
        "links": [
            ("Live site", "https://turfbari.onrender.com/"),
            ("GitHub", f"{GITHUB}/turfbari"),
        ],
    },
    # ------------------------------------------------------------------ #
    {
        "slug": "meal-management",
        "title": "Bachelor Meal Management System",
        "short_title": "Meal Management System",
        "category": "full-stack",
        "kind": "personal",
        "tagline": "Shared-housing meal and expense tracking, built end to end",
        "description": (
            "A full-stack application for shared bachelor housing: meal tracking, shopping costs, automatic "
            "meal-rate calculation, per-resident balances, group administration, reporting and notifications."
        ),
        "problem": (
            "Shared housing runs on informal meal and expense records kept in notebooks and chat threads — easy "
            "to dispute and painful to settle at the end of the month."
        ),
        "approach": (
            "A MERN application: React with Vite and Tailwind on the front end, an Express API behind JWT "
            "authentication with bcrypt-hashed passwords, and MongoDB through Mongoose. Local development runs "
            "against MongoDB in Docker Compose."
        ),
        "outcome": "Working application with a documented setup. Not yet deployed publicly.",
        "stack": "React, Vite, Tailwind CSS, Node.js, Express, MongoDB, JWT, Docker",
        "year": "2026",
        "status": "built",
        "links": [("GitHub", f"{GITHUB}/bachelor-meal-management-system")],
    },
    {
        "slug": "jersportss",
        "title": "Jersportss",
        "short_title": "Jersportss",
        "category": "web",
        "kind": "personal",
        "tagline": "A storefront for sportswear, designed and built end to end",
        "description": (
            "A sportswear storefront built and launched end to end — product pages for individual kits, "
            "photography, promo video and a responsive layout, originally served from GitHub Pages."
        ),
        "problem": "A sportswear seller needed a real web presence to show kits properly, rather than social-media posts that scroll away.",
        "approach": "Designed and built the whole site — page structure, styling, product photography and video — then deployed it.",
        "outcome": "Built and launched; the site is no longer live. The code remains in the repository.",
        "stack": "HTML, CSS, JavaScript, GitHub Pages",
        "year": "2025",
        "status": "archived",
        "links": [
            ("GitHub", f"{GITHUB}/jersport.github.io"),
        ],
    },
    {
        "slug": "design-marketing",
        "title": "Design & Digital Marketing Work",
        "short_title": "Design & Marketing",
        "category": "design",
        "kind": "training",
        "tagline": "Visual identity and campaign work from before the move into ML",
        "description": (
            "Graphics design and digital marketing work carried out after training at SR Dream IT — visual "
            "content produced in Photoshop and Illustrator, plus SEO and social media campaign work."
        ),
        "stack": "Photoshop, Illustrator, SEO, Meta Ads",
        "year": "2023",
        "status": "archived",
        "links": [],
    },
]

# Slugs that used to exist and what replaced them. Old URLs keep working (see views.LEGACY_SLUGS).
RENAMED = {"thesis-vision": "pothpradarshak"}
# Starter placeholders that should disappear once real projects exist.
RETIRED_PLACEHOLDERS = ["ml-project"]

# (slug, label, blurb, [(skill, "alias, alias")])
# Aliases are the names a skill goes by in a project's stack. They are how the
# site links each skill to the projects that actually use it — evidence instead
# of percentages or progress bars.
SKILL_GROUPS = [
    ("backend", "Backend",
     "Python first — Django for complete applications, FastAPI and Flask for model services.",
     [("Python", ""), ("Django", ""), ("Django REST Framework", "DRF"), ("REST APIs", "FastAPI, Flask, Express, Django"), ("FastAPI", ""),
      ("Flask", ""), ("Authentication & RBAC", "JWT, Django"), ("Node.js / Express", "Node.js, Express")]),
    ("ml", "Machine Learning",
     "Training, evaluating and serving models — computer vision most of all.",
     [("Machine Learning", "PyTorch, Ultralytics YOLO11, YOLOv8"), ("Deep Learning", "PyTorch, Ultralytics YOLO11, YOLOv8"),
      ("Computer Vision", "Ultralytics YOLO11, YOLOv8, YOLO-World"), ("PyTorch", ""), ("TensorFlow", ""),
      ("Scikit-learn", ""), ("YOLO object detection", "Ultralytics YOLO11, YOLOv8, YOLO-World"),
      ("NumPy", ""), ("Pandas", ""), ("GPU training (CUDA)", "CUDA")]),
    ("marketing", "Digital Marketing",
     "Getting the right people to a product: search, social and the visuals that carry it.",
     [("SEO", ""), ("Social media marketing", ""), ("Meta Ads", ""), ("Adobe Photoshop", "Photoshop"),
      ("Adobe Illustrator", "Illustrator")]),
    ("frontend", "Frontend",
     "Enough front end to ship a complete product, not just an API.",
     [("HTML", ""), ("CSS", "Tailwind CSS"), ("JavaScript", "Node.js, React"), ("React", ""), ("TypeScript", "")]),
    ("tools", "Tools & Databases",
     "The workflow and storage around the code.",
     [("Git", ""), ("GitHub", "GitHub Pages"), ("SQL", "MySQL, SQLite"), ("MySQL", ""), ("SQLite", ""),
      ("MongoDB", ""), ("Docker", ""), ("Jupyter Notebook", ""), ("Celery", ""), ("Redis", "")]),
]

# Skills with no public project behind them yet, and where they come from instead.
SKILL_SOURCES = {
    "Scikit-learn": "Machine Learning and Deep Learning training, Creative IT Institute",
    "TensorFlow": "Machine Learning and Deep Learning training, Creative IT Institute",
    "Pandas": "Machine Learning and Deep Learning training, Creative IT Institute",
    "Jupyter Notebook": "ML training and Kaggle notebooks",
    "Git": "Used across every repository",
    "Social media marketing": "Digital Marketing and Graphics Design training, SR Dream IT (2023)",
}

EDUCATION = [
    {"institution": "Green University of Bangladesh", "credential": "B.Sc. in Computer Science and Engineering",
     "field": "Computer Science and Engineering", "start": "2022", "end": "2026", "ongoing": False,
     "summary": "Completed. Coursework and independent work in software engineering, machine learning and computer vision, with a thesis in assistive computer vision (PothPradarshak)."},
    {"institution": "Maijdee City College, Noakhali", "credential": "Higher Secondary Certificate", "field": "Science",
     "start": "2019", "end": "2021",
     "summary": "Science group. First exposure to programming and to the web fundamentals that led into a CSE degree."},
    {"institution": "Harinarayanpur Union High School, Noakhali", "credential": "Secondary School Certificate",
     "field": "Science", "start": "2018", "end": "2019", "summary": "Science group."},
]

CERTIFICATIONS = [
    {"provider": "Creative IT Institute", "title": "Machine Learning and Deep Learning", "start": "2025", "end": "2026", "ongoing": False,
     "credential_url": "https://drive.google.com/file/d/1ksMgNZJDvxM_kG0_k0znViW_bfR3eOrB/view?usp=sharing",
     "summary": "Training in machine learning and deep learning with Python: data preparation, feature engineering, model training and evaluation, and neural networks."},
    {"provider": "SR Dream IT", "title": "Digital Marketing & Graphics Design", "start": "2023", "end": "2023",
     "summary": "Hands-on training in SEO, social media marketing, and visual content production with Adobe Photoshop and Illustrator."},
]
# Certifications whose title changed: (provider, old title) -> new title. Renamed in place so attached scans survive.
CERT_RENAMES = {("Creative IT Institute", "Python Machine Learning"): "Machine Learning and Deep Learning"}

# The internship, shown as its own entry at the top of the Experience section.
INTERNSHIP = {
    "company": "O'dell Tech Ltd.",
    "role": "Python/Django Developer Intern",
    "start": "16 August 2026",
    "end": "19 September 2026",
    "start_iso": "2026-08-16",
    "end_iso": "2026-09-19",
    "project_slug": "pos-odelltech",
    "repo": f"{GITHUB}/pos_system_odelltech",
    "summary": (
        "Worked on the company's point-of-sale system for O'dell Tech Shopping in Python and Django, built to a "
        "written Business Requirement Specification."
    ),
    "points": [
        "Worked in a Django codebase organised around a services layer, where all money and stock logic lives — never in views.",
        "Sales run inside atomic database transactions with row locks; every stock change is written to a movement ledger.",
        "Role-based access for four roles (Administrator, Manager, Cashier, Inventory Staff) through named capabilities checked on every view.",
        "Bulk product import from CSV / Excel with a preview step before anything is written.",
        "An automated suite of 281 tests, run against both SQLite and MySQL.",
    ],
    "stack": ["Python", "Django", "MySQL", "SQLite", "JavaScript", "HTML", "CSS"],
}

JOURNEY = [
    ("2022", "Started a B.Sc. in CSE", "Began Computer Science and Engineering at Green University of Bangladesh, after a science background at HSC level.", "Education"),
    ("2023", "Design and digital marketing", "Trained at SR Dream IT in graphics design and digital marketing — it taught me to think about the person on the other side of the screen.", "Training"),
    ("2023 – 2025", "Building for the web", "Moved into web development, including Jersportss — a storefront designed, built and launched end to end.", "Personal projects"),
    ("2025 – 2026", "Machine Learning and Deep Learning training", "Trained at Creative IT Institute and started building models with real evaluation discipline rather than tutorials.", "Training"),
    ("2026", "Computer vision thesis", "PothPradarshak: built the dataset, trained and evaluated a YOLO11 detector, and shipped a real-time app that speaks Bengali navigation guidance.", "Academic research"),
    ("2026", "CitizenCare", "A public-safety platform with citizen reporting, real-time SOS and a YOLOv8 CCTV analysis service.", "Project"),
    ("2026", "Graduated in CSE", "Completed the B.Sc. in Computer Science and Engineering at Green University of Bangladesh.", "Education"),
    ("Aug – Sep 2026", "Python/Django Developer Intern, O'dell Tech Ltd.", "Worked on the company's Django point-of-sale system: role-based access, atomic sales with row locking, and a 281-test suite.", "Internship"),
]


def sync(apps=None, reset=False):
    """
    Bring the database in line with the content above.

    Projects are matched by slug and updated in place, so admin-uploaded cover
    images survive. Certifications and education are only created when missing,
    so uploaded certificate scans are never deleted. Use reset=True to wipe and
    reload everything.
    """
    if apps is None:
        from django.apps import apps as global_apps
        apps = global_apps
    get = lambda name: apps.get_model("portfolio", name)  # noqa: E731
    Project, ProjectLink = get("Project"), get("ProjectLink")
    SkillGroup, Skill = get("SkillGroup"), get("Skill")
    Education, Certification, JourneyEntry = get("Education"), get("Certification"), get("JourneyEntry")

    if reset:
        for model in (ProjectLink, Project, Skill, SkillGroup, Education, Certification, JourneyEntry):
            model.objects.all().delete()

    # Projects ------------------------------------------------------------
    for old, new in RENAMED.items():
        if not Project.objects.filter(slug=new).exists():
            Project.objects.filter(slug=old).update(slug=new)
        else:
            Project.objects.filter(slug=old).delete()
    Project.objects.filter(slug__in=RETIRED_PLACEHOLDERS, placeholder=True).delete()

    project_fields = {f.name for f in Project._meta.get_fields()}
    for i, data in enumerate(PROJECTS):
        data = dict(data)
        links = data.pop("links")
        # Older migration states lack newer fields (e.g. gallery): skip what the model doesn't have.
        data = {k: v for k, v in data.items() if k in project_fields or k == "slug"}
        for flag in ("placeholder", "featured", "is_research"):
            data.setdefault(flag, False)
        project, _ = Project.objects.update_or_create(slug=data.pop("slug"), defaults={"order": i, **data})
        project.links.all().delete()
        for j, (label, url) in enumerate(links):
            ProjectLink.objects.create(project=project, label=label, url=url, order=j)

    # Skills (owned by this file — replaced wholesale) ---------------------
    Skill.objects.all().delete()
    SkillGroup.objects.all().delete()
    for i, (slug, label, blurb, skills) in enumerate(SKILL_GROUPS):
        group = SkillGroup.objects.create(slug=slug, label=label, blurb=blurb, order=i)
        for j, (name, aliases) in enumerate(skills):
            Skill.objects.create(group=group, name=name, aliases=aliases, order=j)

    # Education & certifications (never delete — scans may be attached) ----
    Education.objects.filter(credential="B.Sc. in Computer Science & Engineering").update(
        credential="B.Sc. in Computer Science and Engineering")
    for i, data in enumerate(EDUCATION):
        Education.objects.update_or_create(
            institution=data["institution"], credential=data["credential"], defaults={"order": i, **data})
    for (provider, old), new in CERT_RENAMES.items():
        if not Certification.objects.filter(provider=provider, title=new).exists():
            Certification.objects.filter(provider=provider, title=old).update(title=new)
        else:
            Certification.objects.filter(provider=provider, title=old).delete()
    for i, data in enumerate(CERTIFICATIONS):
        Certification.objects.update_or_create(
            provider=data["provider"], title=data["title"], defaults={"order": i, **data})

    # Timeline (text only — replaced wholesale) ----------------------------
    JourneyEntry.objects.all().delete()
    for i, (period, title, body, tag) in enumerate(JOURNEY):
        JourneyEntry.objects.create(order=i, period=period, title=title, body=body, tag=tag)


# Kept for the original migration 0002, which now defers to 0004.
def load(apps=None, reset=False):
    sync(apps, reset=reset)

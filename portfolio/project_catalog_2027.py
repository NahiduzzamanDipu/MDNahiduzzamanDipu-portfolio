"""
The 32-project catalogue (January 2027): a cover image for every project and 25 new projects.

Everything here comes from each project's own README and code, checked on 2 January 2027:
no users, clients, metrics, results or dates beyond what the source shows. Unknown fields stay blank.

`sync(Project, ProjectLink)` is idempotent and never overwrites edits:
  * every project gets its cover as gallery[0], only if that cover is not in its gallery yet;
  * a new project is created only if its slug does not exist, and gets its links only then.
It is used by migration 0024 (local and fresh databases) and by
`manage.py sync_project_catalog --sql` (SQL for the live Cloudflare D1 database).
"""

COVER = lambda slug, alt: {  # noqa: E731
    "src": f"img/projects/{slug}/cover", "widths": [800, 1600], "w": 1600, "h": 1000, "alt": alt, "caption": "Project cover.",
}

# slug -> alt text of its cover (what the cover actually shows)
COVERS = {
    "pothpradarshak": "PothPradarshak cover: 'Spoken Bengali guidance from a live camera', above a screenshot of the detection interface on a Dhaka footpath",
    "citizencare": "CitizenCare cover: 'Crime reports, SOS and CCTV alerts in one platform', above the landing page with police and citizen entry points",
    "pos-odelltech": "O'dell Tech POS cover: 'Point of sale for a retail shop', above the sales dashboard",
    "turfbari": "TurfBari cover: 'Find a turf, book a slot, run the venue', above the venue search page",
    "meal-management": "Bachelor Meal cover: 'Shared meals and costs, settled fairly', with a pattern of meal tokens",
    "jersportss": "Jersportss cover: 'A storefront for football jerseys', above three jersey product cards",
    "design-marketing": "Design & Marketing cover: 'Visual identity and campaign work', with a vector curve and colour swatches",
    "addaplay": "AddaPlay cover: 'Party games for everyone in the room', above the Bangla home screen with game cards",
    "careerflow": "CareerFlow cover: 'Every job application on one board', above the dashboard on desktop and mobile with demo data",
    "finora": "Finora cover: 'Know where your money goes', above the dashboard on desktop and mobile with demo data",
    "insaaf-sports-zone": "Insaaf Sports Zone cover: 'Hourly booking for a football turf', above the home page with the club logo",
    "tablefy": "Tablefy cover: 'QR ordering to kitchen to cashier', with a table plan and a table QR code",
    "doctorvibe": "DoctorVibe cover: 'Prescriptions and patients in one place', above the landing page with a sample prescription",
    "doxivra": "Doxivra cover: 'Day-to-day clinic workflow for doctors', above the sign-in screen",
    "onehelp": "OneHelp cover: 'Find a trusted local professional', above the Bangla service search page",
    "sonali-swapna": "Sonali Swapna cover: 'Savings and accounts for a cooperative', above the Bangla member sign-in screen",
    "dipu-turf-champion": "Dipu Turf Champion cover: 'Booking and operations for one turf', with a pitch and evening time slots",
    "turf-gaming-zone": "Turf & Gaming Zone cover: 'Book the pitch or a gaming station', with a pitch outline and a game controller",
    "message-analytics": "Message Analytics cover: 'Your own chats, counted privately', with an illustrated bar chart of message bubbles",
    "careerbridge": "CareerBridge cover: 'Job portal and applicant tracking', with a bridge between candidates and recruiters and hiring stages",
    "gesture-vision-controller": "Gesture Controller cover: 'Your hand is the mouse', with hand landmarks steering a pointer",
    "airos": "AirOS cover: 'Touchless control for Windows', with a tracked hand and radiating rings",
    "upid": "UPID cover: 'A desktop assistant that does the work', with a voice waveform around an orb",
    "cineplex-ticket-hunter": "Cineplex Ticket Hunter cover: 'Watches for the seats you want', with a cinema seat map",
    "vibesoft": "VibeSoft cover: 'Reviewed skills for six coding agents', linking skills to agents",
    "universal-agent-skills": "Universal Agent Skills cover: 'Review first, then install', with installer commands in a terminal",
    "render-keep-alive-bot": "Keep-Alive Bot cover: 'A wake-up call every ten minutes', with a heartbeat line on a timeline",
    "agrismart": "AgriSmart cover: 'Farm conditions at a glance', above the farm dashboard",
    "connecthub": "ConnectHub cover: 'One dashboard for every social page', above the landing page",
    "meal-calculator": "Meal Calculator cover: 'Split household meals and bills', above the calculator screen",
    "supporthub": "SupportHub cover: 'Every customer channel in one inbox', with chat bubbles flowing into an inbox",
    "developer-portfolio": "Developer Portfolio cover: 'Case studies with a built-in CMS', above this site's home page",
}

GH = "https://github.com/NahiduzzamanDipu/"
AI_ROLE = "Developer, working with an AI coding assistant"

# Strongest first. Public repositories get a GitHub link; private ones do not.
NEW_PROJECTS = [
    {
        "slug": "insaaf-sports-zone", "title": "Insaaf Sports Zone: football turf booking and management",
        "short_title": "Insaaf Sports Zone", "category": "full-stack", "kind": "client", "status": "live", "year": "2026",
        "tagline": "Hourly booking, pricing, payments and QR check-in for one football turf",
        "description": "A custom booking and management system built for INSAAF SPORTS ZONE, a football turf. Players book by the hour; staff run bookings, prices, payments, check-in, invoices and reports from their own dashboards. It is built for this one business and is not a multi-tenant SaaS.",
        "problem": "A single turf needs online hourly booking and day-to-day operations in one place, in Bengali and English, with Bangladesh time and taka.",
        "approach": "A Django 5.2 application on PostgreSQL with server-rendered pages and its own design system, built phase by phase: authentication and security, public site, booking engine, dynamic pricing, payments, QR check-in and invoices, then admin and staff dashboards.",
        "outcome": "All planned phases are marked done in the README. A test version runs on Render's free plan.",
        "limitations": "Camera footage was tested with a test recorder, not a real NVR.\nReal SMS and email delivery are not tested.",
        "stack": "Python, Django, PostgreSQL, HTML, CSS, JavaScript, Argon2, pyotp, openpyxl, fpdf2",
        "highlights": ["Booking engine with dynamic pricing", "QR check-in and invoices", "Admin and staff dashboards"],
        "links": [("Live site", "https://insaaf-sports-zone.onrender.com/")],
    },
    {
        "slug": "sonali-swapna", "title": "Sonali Swapna Cooperative Society management system",
        "short_title": "Sonali Swapna", "category": "full-stack", "kind": "client", "status": "live", "year": "2026",
        "tagline": "Membership, deposits, reports, notices and chat for one cooperative society",
        "description": "A management system for SONALI SWAPNA COOPERATIVE SOCIETY: membership, deposits and withdrawals, reports, notices, chat, files, and an installable app with push notifications. One Admin runs the society; approved members see their own account.",
        "problem": "A cooperative society's money records have to be correct, auditable and private, while members still see their own accounts.",
        "approach": "Django with Django REST Framework and Channels on PostgreSQL. The ledger rules live in the code and in database triggers: completed transactions cannot be edited or deleted (corrections are reversal entries), no balance is stored, and contribution allocations are append-only.",
        "outcome": "Deployed on Render's free plan; the sign-in page is public. The test suite covers the ledger, contribution schedules and allocations, permissions, NID privacy, registration, chat and notices.",
        "limitations": "",
        "stack": "Python, Django, Django REST Framework, Channels, PostgreSQL, Redis, Web Push, Argon2",
        "highlights": ["Append-only ledger enforced by database triggers", "NID numbers and images encrypted, with audited access", "Installable app with push notifications"],
        "links": [("Live site (member sign-in)", "https://shonali-shopno.onrender.com/")],
    },
    {
        "slug": "addaplay", "title": "AddaPlay: real-time party games for families and friends",
        "short_title": "AddaPlay", "category": "full-stack", "kind": "personal", "status": "live", "year": "2026",
        "tagline": "Party games in the same room, with every player's mobile as a private controller",
        "description": "A mobile-first, real-time multiplayer party-games platform for Bangladeshi families, cousins and friends. No accounts: create a room, share a 6-character code or QR code, and every player's mobile becomes a private controller.",
        "problem": "Group games need secret roles and hidden votes, which must never leak to other players, and must survive dropped connections.",
        "approach": "A FastAPI backend with native async WebSockets keeps all secret state on the server and sends each player only their own view, with a per-room lock, reconnect recovery and host transfer. The React 19 + TypeScript frontend is an installable PWA with English and Bangla.",
        "outcome": "Four playable games (Guess the Spy, Imposter Word, Truth or Dare, Who Is Most Likely To?) and six more listed in the library. Deployed on Render.",
        "limitations": "",
        "stack": "Python, FastAPI, WebSockets, SQLAlchemy, React, TypeScript, Vite, Tailwind CSS, Zustand",
        "highlights": ["Server-authoritative privacy for secret words and votes", "Room codes, QR invites and reconnect recovery", "English and Bangla interface"],
        "links": [("Live site", "https://eksatheaddaplay.onrender.com/"), ("GitHub", GH + "addaplay")],
    },
    {
        "slug": "tablefy", "title": "Tablefy: multi-tenant restaurant SaaS",
        "short_title": "Tablefy", "category": "full-stack", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "QR table ordering, kitchen display and POS for many restaurants on one platform",
        "description": "A restaurant operating system: QR table ordering, live order tracking with item-level editing, kitchen display, POS and cashier, waiter app, floor plan, inventory and recipes, purchasing, reservations, loyalty, reports, a public website per restaurant, SaaS subscriptions and a super-admin platform.",
        "problem": "Many restaurants share one platform, so every record must stay inside its own restaurant while orders move live between table, kitchen and cashier.",
        "approach": "Django 5.2 with tenant-scoped base models and middleware, Django Channels for live order events, Celery and Redis for background work, and server-rendered pages with HTMX and Alpine.js. Role-based access maps staff to branches.",
        "outcome": "Runs with Docker Compose (MySQL, Redis, Celery, Nginx). No public deployment.",
        "limitations": "Online payment checkout (bKash, Nagad, SSLCommerz) waits for merchant credentials.\nPrinters, cash drawer and scanners use browser print and keyboard input; direct drivers need real hardware.\nTailwind runs from the CDN build; production should compile it.",
        "stack": "Python, Django, Django REST Framework, Channels, Celery, Redis, MySQL, HTMX, Alpine.js, Tailwind CSS, Chart.js",
        "highlights": ["Tenant isolation built into the base models", "Live kitchen tickets over WebSockets", "Per-restaurant public website and subscriptions"],
        "links": [("GitHub", GH + "Restaurant_SaaS")],
    },
    {
        "slug": "careerflow", "title": "CareerFlow: job application management and career tracking",
        "short_title": "CareerFlow", "category": "full-stack", "kind": "personal", "status": "built", "year": "2026",
        "role": AI_ROLE,
        "tagline": "Job applications, interviews, documents and reminders on one board",
        "description": "A job-search workspace: save opportunities, track applications on a Kanban board, schedule interviews, store resumes, set reminders and see how the search is going, with a rule-based job-description analyser and resume matcher.",
        "problem": "A job search spread over spreadsheets, emails and notes makes it easy to miss follow-ups and hard to see what is working.",
        "approach": "A Django REST Framework API on PostgreSQL with token authentication and OpenAPI docs, and a React + TypeScript single-page app. Insights are transparent rules and counts; the resume matcher is a simple keyword comparison, not AI.",
        "outcome": "86 backend tests and 24 frontend tests passed on the last run, plus a 26-step end-to-end browser test. Prepared for free hosting but not deployed.",
        "limitations": "Not deployed; there is no live URL.\nEmail reminders are not implemented; password-reset emails print in the terminal until SMTP is set up.\nSmart features use a fixed skill dictionary.\nThe login token is kept in localStorage.",
        "stack": "Python, Django, Django REST Framework, PostgreSQL, React, TypeScript, Vite, Tailwind CSS, TanStack Query",
        "highlights": ["Kanban board with saved status history", "Rule-based job-description analyser and resume matcher", "Backend, frontend and end-to-end tests"],
        "links": [],
    },
    {
        "slug": "finora", "title": "Finora: smart expense tracker",
        "short_title": "Finora", "category": "full-stack", "kind": "personal", "status": "built", "year": "2026",
        "role": AI_ROLE,
        "tagline": "Income, expenses and monthly budgets, with a dashboard calculated from your own records",
        "description": "A full-stack personal finance app: record income and expenses, set monthly budgets, and see balance, savings rate, trends and spending by category, calculated live from your own records.",
        "problem": "Personal spending is hard to control without seeing where money goes against a budget.",
        "approach": "A Django REST Framework API with JWT authentication; every user sees only their own data and the backend does all calculations. A React + TypeScript frontend with Recharts shows the dashboard and reports.",
        "outcome": "42 automated backend tests cover authentication, validation, data isolation, filters, budgets and reports. Prepared for free hosting.",
        "limitations": "Tested on SQLite during development; run the tests against PostgreSQL after setting it up.\nNo email features, recurring transactions or bank import.\nThe frontend has no unit tests.",
        "stack": "Python, Django, Django REST Framework, Simple JWT, PostgreSQL, React, TypeScript, Vite, Tailwind CSS, Recharts",
        "highlights": ["Per-user data isolation, tested", "Budgets and period comparisons", "CSV export"],
        "links": [],
    },
    {
        "slug": "airos", "title": "AirOS: touchless control for a Windows PC",
        "short_title": "AirOS", "category": "ai-ml", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "Hand gestures from a webcam, with optional offline voice commands",
        "description": "A native Windows desktop app that tracks a hand in real time and turns deliberate gestures into mouse movement, clicks, drags, scrolling, media keys, slide navigation and air drawing, with optional offline voice commands and an optional Claude layer that maps free phrasing to allowlisted commands.",
        "problem": "Hand tracking is noisy; one gesture must produce exactly one action, and a voice or AI layer must never run anything unsafe.",
        "approach": "MediaPipe Hand Landmarker and OpenCV feed a gesture engine with hysteresis, debounce and cooldowns, smoothed with a One Euro Filter, in a PySide6 app. Voice uses Vosk against a fixed list of safe commands; Claude output is validated and confirmed before running.",
        "outcome": "338 automated tests that need no webcam, microphone, GPU or API key, also run on GitHub Actions.",
        "limitations": "Not yet used with a live webcam or microphone; thresholds were calibrated on sample photographs.\nWindows only; left click only.\nVerified on Python 3.13 only.",
        "stack": "Python, MediaPipe, OpenCV, PySide6, PyAutoGUI, Pydantic, Vosk, Claude API, pytest",
        "highlights": ["Seven gestures, stabilised with hysteresis and cooldowns", "Offline voice mapped to a fixed list of safe commands", "338 tests without any hardware"],
        "links": [],
    },
    {
        "slug": "upid", "title": "UPID: universal personal intelligent digital assistant",
        "short_title": "UPID", "category": "ai-ml", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "A desktop AI assistant that talks in English or Bengali and really operates the computer",
        "description": "A desktop assistant for Windows and Ubuntu that listens, answers aloud in English or Bengali, remembers preferences locally, and carries out multi-step work with real tools: apps, files, commands, a browser and the screen.",
        "problem": "Assistant demos often pretend to act; this one only reports an action when the action really happened.",
        "approach": "A PySide6 app that calls a chosen model provider (Groq's free tier or local Ollama) with tools for applications, files, shell commands, Playwright browsing and screenshots. Destructive actions show exactly what they will do and ask first. Memory is stored locally in SQLite.",
        "outcome": "Installers for Windows and Ubuntu, with a five-step first-run setup.",
        "limitations": "",
        "stack": "Python, PySide6, Playwright, SQLite, edge-tts, Groq, Ollama, PyAutoGUI",
        "highlights": ["English, Bengali and Banglish detected automatically", "Confirmation before any irreversible action", "Runs on Windows and Ubuntu"],
        "links": [],
    },
    {
        "slug": "developer-portfolio", "title": "Developer portfolio with a built-in CMS",
        "short_title": "Developer Portfolio", "category": "web", "kind": "personal", "status": "live", "year": "2026",
        "tagline": "This website: Django case studies published as a fast static site, with an admin panel at the edge",
        "description": "This portfolio. Django renders the pages and case studies; the content lives in Cloudflare D1 and is edited in an admin panel; publishing rebuilds a static site on Cloudflare Pages. Contact, project inquiries and reviews run as Pages Functions.",
        "problem": "A portfolio should be fast and cheap to host, yet editable without touching code.",
        "approach": "Django templates rendered to static files, Cloudflare Pages Functions and Workers KV for forms, reviews and media, D1 for content, admin accounts and first-party analytics, and a GitHub Actions publish pipeline.",
        "outcome": "Live at mdnahiduzzamandipu.top.",
        "limitations": "",
        "stack": "Python, Django, Cloudflare Pages, Pages Functions, D1, Workers KV, JavaScript, CSS",
        "highlights": ["Static pages, dynamic admin and forms at the edge", "Cookieless first-party analytics", "Publish from the admin panel"],
        "links": [("Live site", "https://mdnahiduzzamandipu.top/"), ("GitHub", GH + "MDNahiduzzamanDipu-portfolio")],
    },
    {
        "slug": "onehelp", "title": "OneHelp: everyday-services marketplace for Bangladesh",
        "short_title": "OneHelp", "category": "full-stack", "kind": "personal", "status": "in-progress", "year": "2026",
        "tagline": "Find, compare and book local professionals, searching in English, Bengali or Banglish",
        "description": "A marketplace where customers find and book electricians, plumbers, tutors, cleaners and more, and providers build a verified profile. Early development: phase 5 of 10 is complete.",
        "problem": "Finding a trustworthy local professional depends on word of mouth, and search has to work in English, Bengali and Banglish.",
        "approach": "A Django REST Framework API on PostgreSQL with session authentication and Argon2, and a React + TypeScript frontend. Bookings respect the provider's hours and free slots, and double bookings are refused by the database.",
        "outcome": "Accounts, service discovery, provider onboarding and verification, and bookings with quotations, messages, notifications and reviews work.",
        "limitations": "Disputes, online payments and the admin dashboard are not built yet.\nNo email or SMS provider is configured.\nNo deployment yet.",
        "stack": "Python, Django, Django REST Framework, PostgreSQL, React, TypeScript, Vite, Tailwind CSS, TanStack Query",
        "highlights": ["Typo-tolerant search in English, Bengali and Banglish", "Provider verification with an audit trail", "Bookings with itemised quotations"],
        "links": [],
    },
    {
        "slug": "doctorvibe", "title": "DoctorVibe: practice management and e-prescriptions for doctors",
        "short_title": "DoctorVibe", "category": "full-stack", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "Prescriptions, patient history, chambers and follow-ups for doctors in Bangladesh",
        "description": "A practice-management and e-prescription platform: doctors register and get verified, write and print prescriptions, manage patient history, run chambers and serials, and track follow-ups. An MVP for internal testing, not production-certified.",
        "problem": "Doctors in busy chambers need prescriptions and patient history that are quick to write and still available when the connection drops.",
        "approach": "A Django REST Framework backend on PostgreSQL with Celery and Redis, and a Next.js 15 frontend reached through a same-origin proxy with an httpOnly session cookie. Drafts are kept offline in IndexedDB with a service worker.",
        "outcome": "An MVP for internal testing.",
        "limitations": "Not production-certified; needs legal and security review before going live.\nThe Render deployment did not respond when checked on 2 January 2027.",
        "stack": "Python, Django, Django REST Framework, PostgreSQL, Celery, Redis, Next.js, React, TypeScript, Tailwind CSS",
        "highlights": ["Offline prescription drafts (IndexedDB, service worker)", "Doctor verification by a super admin", "Two-factor sign-in for admins"],
        "links": [("GitHub", GH + "doctorvibe")],
    },
    {
        "slug": "dipu-turf-champion", "title": "Dipu Turf Champion: booking and operations for one turf",
        "short_title": "Dipu Turf Champion", "category": "full-stack", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "A public booking page for players and a private workspace for the owner and staff",
        "description": "A single-turf booking and operations app: players book from a public page; the owner and staff handle bookings, payments, availability, prices, customers, expenses and reports from a mobile-friendly workspace.",
        "problem": "One turf's bookings, payments and prices are usually managed by phone and paper.",
        "approach": "Django on MySQL with server-rendered pages, separate booking, payment and settings permissions for staff, and an installable mobile web app.",
        "outcome": "Runs locally with Docker Compose; a Dockerfile and Render Blueprint are included. No public deployment.",
        "limitations": "Card payments and automatic bKash/Nagad verification are not configured; owners verify transfers manually.",
        "stack": "Python, Django, MySQL, openpyxl, segno, WhiteNoise",
        "highlights": ["Weekday, weekend, peak and special-date prices", "Payment ledger with transfer verification", "CSV and Excel reports"],
        "links": [("GitHub", GH + "dipu-turf-champion")],
    },
    {
        "slug": "turf-gaming-zone", "title": "Turf & Gaming Zone booking platform",
        "short_title": "Turf & Gaming Zone", "category": "full-stack", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "Book a turf or a gaming station, pay by cash or mobile money, get an SMS confirmation",
        "description": "A booking and management platform for a sports turf with a gaming zone, built for Bangladesh: live slot availability, turf and gaming-station bookings, cash and mobile-money payments with staff verification, SMS confirmations and a staff panel.",
        "problem": "A venue with both a turf and gaming stations needs one booking system for very different resources.",
        "approach": "Django with MySQL or PostgreSQL, server-rendered templates with a Tailwind-built design system, a database-backed job queue for messages, and logged, redacted integrations for SMS, maps, webhooks and a CCTV recorder.",
        "outcome": "Tests run on every push against MySQL 8.4 and PostgreSQL 16. No public deployment.",
        "limitations": "BulkSMSBD, the bKash gateway and Hikvision export need real credentials or devices to verify end to end.\nPage body text is English; Bengali covers navigation and key labels.",
        "stack": "Python, Django, MySQL, PostgreSQL, Tailwind CSS, JavaScript",
        "highlights": ["Turf and gaming-station bookings in one engine", "Integration calls logged with credentials redacted", "Tests on MySQL and PostgreSQL in CI"],
        "links": [("GitHub", GH + "personal-turf")],
    },
    {
        "slug": "careerbridge", "title": "CareerBridge: AI-assisted job portal and applicant tracking system",
        "short_title": "CareerBridge", "category": "full-stack", "kind": "personal", "status": "in-progress", "year": "2026",
        "tagline": "A job portal and ATS backend: jobs, resumes, applications, interviews and recommendations",
        "description": "A job portal and applicant tracking system built phase by phase. Phases 0 to 7 are complete: authentication and roles, profiles and companies, jobs and search, resume management, applications, the recruiter ATS with interviews, and recommendations with LinkedIn import.",
        "problem": "Candidates and recruiters need one system, from job search to interview, with each side seeing only what it should.",
        "approach": "A Django REST Framework API on PostgreSQL with JWT authentication, Redis, Celery and Django Channels.",
        "outcome": "The backend phases 0 to 7 are complete.",
        "limitations": "Notifications, messaging, the AI career assistant, the admin API and billing are not built yet.\nThe React frontend is planned and not built yet.\nNot deployed.",
        "stack": "Python, Django, Django REST Framework, Simple JWT, PostgreSQL, Redis, Celery, Channels",
        "highlights": ["Recruiter ATS with interviews", "Recommendation engine", "Resume analysis"],
        "links": [],
    },
    {
        "slug": "message-analytics", "title": "Message Analytics: private statistics for your own chat exports",
        "short_title": "Message Analytics", "category": "full-stack", "kind": "personal", "status": "built", "year": "2027",
        "tagline": "Counts your own Messenger, WhatsApp and Telegram exports on your own computer",
        "description": "A local app that imports your own Messenger, WhatsApp and Telegram exports and shows who wrote what, where and when, including messages marked deleted or unsent. Everything stays on the computer.",
        "problem": "Each platform exports chats differently and none exports deletion times, so counts have to be careful about what the data can prove.",
        "approach": "One parser per platform feeding a Django backend on SQLite with full-text search, and a React + TypeScript interface. Importing the same chat again adds only new messages, and a missing message is only marked deleted when the newer export is not partial.",
        "outcome": "A benchmark builds a separate 500,000-message database.",
        "limitations": "No live sync: new data arrives only through an import.\nThe same person on two platforms counts as two people.",
        "stack": "Python, Django, SQLite, React, TypeScript, Vite",
        "highlights": ["Runs entirely on the user's computer", "Duplicate-safe re-imports", "Deleted and unsent messages recovered by comparing exports"],
        "links": [],
    },
    {
        "slug": "gesture-vision-controller", "title": "Gesture Vision Controller: a webcam virtual mouse for Windows",
        "short_title": "Gesture Controller", "category": "ai-ml", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "Hand poses from a webcam become cursor, click, drag, scroll and keyboard actions",
        "description": "A Windows desktop virtual mouse that uses a webcam and MediaPipe Hands to turn hand poses into cursor, click, drag, scroll and keyboard actions. Camera frames are processed locally.",
        "problem": "A webcam mouse has to stay steady and not click by accident.",
        "approach": "MediaPipe hand landmarks, gesture classification with temporal stabilisation, smoothing and calibration, and PyAutoGUI for input.",
        "outcome": "Unit tests cover gesture classification, stabilisation, smoothing, calibration bounds and mouse actions through a fake input backend.",
        "limitations": "Camera accuracy and real pointer behaviour depend on the webcam and lighting.",
        "stack": "Python, MediaPipe, OpenCV, NumPy, PyAutoGUI",
        "highlights": ["Processed locally", "Temporal stabilisation and smoothing", "Tested with a fake input backend"],
        "links": [("GitHub", GH + "AI-Powered-Hand-Gesture-Control-System")],
    },
    {
        "slug": "cineplex-ticket-hunter", "title": "Cineplex Ticket Hunter: release-day seat monitor",
        "short_title": "Cineplex Ticket Hunter", "category": "automation", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "Watches STAR Cineplex for the first 3D show and holds good seats until you pay",
        "description": "A desktop assistant for release days at STAR Cineplex Bangladesh: it watches three branches for the first 3D show, picks adjacent centre seats in rows E, J and K, and hands over to you for login and payment, with a voice alert.",
        "problem": "On release day the best seats for the first show go in minutes.",
        "approach": "Python with Playwright and asyncio in a PySide6 app, a live re-scan when a seat is taken mid-click, and offline Windows text-to-speech alerts. It never stores payment details, never pays on its own, and never bypasses Cloudflare Turnstile or OTP.",
        "outcome": "",
        "limitations": "",
        "stack": "Python, PySide6, Playwright, asyncio, SQLite, pyttsx3, pytest",
        "highlights": ["Centre-seat picking with live race recovery", "Manual login and payment handoff", "Voice and chime alerts"],
        "links": [],
    },
    {
        "slug": "doxivra", "title": "Doxivra: clinic workflow prototype for doctors",
        "short_title": "Doxivra", "category": "full-stack", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "A Bangladesh-focused prototype for a doctor's day-to-day practice",
        "description": "A doctor practice management prototype with core day-to-day workflows, plus product, data, API, security and clinical-data-governance designs. It includes a Node.js prototype on SQLite and a Django backend with MySQL.",
        "problem": "",
        "approach": "",
        "outcome": "A working local prototype with API workflow checks.",
        "limitations": "A prototype, not a finished product.",
        "stack": "Node.js, SQLite, Python, Django, Django REST Framework, MySQL",
        "highlights": ["Written product, security and data-governance designs"],
        "links": [],
    },
    {
        "slug": "vibesoft", "title": "VibeSoft: reviewed AI coding skills for several agents",
        "short_title": "VibeSoft", "category": "automation", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "Curated Agent Skills for Codex, Claude Code, Cursor, Gemini CLI, OpenCode and GitHub Copilot",
        "description": "A curated collection of reusable Agent Skills, first-party design and engineering skills included, with a Node.js installer and a review process that keeps third-party tools opt-in and never auto-installed.",
        "problem": "Agent skills from many sources need review before they touch a project.",
        "approach": "A Node.js installer with explicit agent and scope selection, dry runs, backups and ownership-aware uninstall, plus a weekly discovery workflow that only adds new sources to a pending queue.",
        "outcome": "",
        "limitations": "",
        "stack": "JavaScript, Node.js, GitHub Actions",
        "highlights": ["Dry run before any write", "Third-party candidates never auto-installed", "One installer for six agents"],
        "links": [("GitHub", GH + "VibeSoft")],
    },
    {
        "slug": "universal-agent-skills", "title": "Universal Agent Skills: a review-first skill registry and installer",
        "short_title": "Universal Agent Skills", "category": "automation", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "A low-token registry that fetches a reviewed skill only when asked",
        "description": "An open, review-first registry and installer for reusable Agent Skills. It keeps a small metadata index in context and fetches a selected skill only when asked; skills are pinned to reviewed sources.",
        "problem": "Loading every skill into an agent wastes context, and unreviewed skills are a risk.",
        "approach": "A Python installer using only the standard library; it prints a plan and asks before writing, never runs downloaded scripts, and maps nine agents to their documented skill folders.",
        "outcome": "An early release with five manually reviewed skills.",
        "limitations": "The catalogue is small: five reviewed skills from one upstream project.",
        "stack": "Python",
        "highlights": ["Standard library only", "Plan shown before any write", "Nine agents mapped"],
        "links": [("GitHub", GH + "universal-agent-skills")],
    },
    {
        "slug": "render-keep-alive-bot", "title": "Render Keep-Alive Bot",
        "short_title": "Keep-Alive Bot", "category": "automation", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "A GitHub Actions workflow that pings a Render app every ten minutes to reduce cold starts",
        "description": "A small GitHub Actions workflow that sends an HTTP GET to a Render-hosted app on a 10-minute schedule, to reduce cold starts on Render's free plan. A best-effort workaround, not an uptime guarantee.",
        "problem": "Render's free plan puts an idle service to sleep, so the next visitor waits for it to wake.",
        "approach": "A scheduled GitHub Actions workflow with a plain HTTP request.",
        "outcome": "",
        "limitations": "GitHub often delays or skips scheduled runs, sometimes for hours.",
        "stack": "GitHub Actions",
        "highlights": [],
        "links": [("GitHub", GH + "render-keep-alive-bot")],
    },
    {
        "slug": "agrismart", "title": "AgriSmart: farm dashboard interface",
        "short_title": "AgriSmart", "category": "web", "kind": "personal", "status": "concept", "year": "2025",
        "tagline": "A one-page dashboard design for weather, soil, crops and market prices",
        "description": "A single-page dashboard interface for farmers, with weather, irrigation advice, soil readings, a crop calendar and market prices. The figures on the page are sample content, not live data.",
        "problem": "",
        "approach": "One HTML page styled with Tailwind CSS, with English and Bangla labels.",
        "outcome": "",
        "limitations": "A front-end design only: it has no backend and shows sample data.",
        "stack": "HTML, Tailwind CSS, JavaScript",
        "highlights": [],
        "links": [("GitHub", GH + "AgriSmart")],
    },
    {
        "slug": "connecthub", "title": "ConnectHub: unified social media management landing page",
        "short_title": "ConnectHub", "category": "web", "kind": "personal", "status": "concept", "year": "2025",
        "tagline": "A landing page for one dashboard that manages every social page",
        "description": "A landing page for a social media management product for online sellers: post once to several platforms and answer every message in one inbox. It presents the idea; the dashboard itself is not built.",
        "problem": "",
        "approach": "One HTML page with Font Awesome icons.",
        "outcome": "",
        "limitations": "A landing page only; there is no working product behind it.",
        "stack": "HTML, CSS, JavaScript",
        "highlights": [],
        "links": [("GitHub", GH + "unified_smm")],
    },
    {
        "slug": "meal-calculator", "title": "Meal Calculator: bachelor meal and bill splitter",
        "short_title": "Meal Calculator", "category": "web", "kind": "personal", "status": "built", "year": "2026",
        "tagline": "Split shared meals and utility bills between members, in the browser",
        "description": "A one-page calculator for bachelor housing: add members and their meal counts and payments, share utility bills equally, and see each person's balance, with PDF export.",
        "problem": "Settling shared meals and bills at the end of a month leads to arguments over the arithmetic.",
        "approach": "One HTML page with Tailwind CSS and JavaScript that works offline, with html2pdf for export.",
        "outcome": "",
        "limitations": "Runs in one browser; there are no accounts and nothing is shared between devices.",
        "stack": "HTML, Tailwind CSS, JavaScript, html2pdf.js",
        "highlights": [],
        "links": [("GitHub", GH + "meal")],
    },
    {
        "slug": "supporthub", "title": "SupportHub: omnichannel customer support SaaS",
        "short_title": "SupportHub", "category": "full-stack", "kind": "personal", "status": "in-progress", "year": "2026",
        "tagline": "Planned: every customer channel in one shared support inbox",
        "description": "A planned omnichannel support and ticketing SaaS built with Django. It is at phase 3 of 27 (PostgreSQL configuration): no application code exists yet.",
        "problem": "A business answering customers on many channels loses track of conversations.",
        "approach": "Planned: Django and Django REST Framework, Channels and Redis for live updates, Celery for background jobs, PostgreSQL, and official platform APIs only.",
        "outcome": "",
        "limitations": "No application code exists yet.\nEvery channel integration is planned, none built.",
        "stack": "Python, Django, PostgreSQL",
        "highlights": [],
        "links": [],
    },
]
# GitHub links only where the repository is public (checked 2 January 2027). Private: insaaf-sports-zone,
# shonali-shopno-somiti, UPID, doxivra. No remote: careerflow, finora, onehelp, message analytics,
# CareerBridge, AirOS, Cineplex Ticket Hunter, SupportHub.

FIELDS = ("title", "short_title", "tagline", "description", "problem", "approach", "outcome", "limitations",
          "stack", "category", "kind", "status", "year", "role")


def cover_for(slug: str) -> dict:
    return COVER(slug, COVERS[slug])


def with_cover(slug: str, gallery: list) -> list | None:
    """The gallery with the cover first, or None when the cover is already there."""
    cover = cover_for(slug)
    gallery = list(gallery or [])
    if any(isinstance(g, dict) and g.get("src") == cover["src"] for g in gallery):
        return None
    return [cover, *gallery]


def sync(Project, ProjectLink) -> dict:
    """Idempotent: covers first, new projects only when their slug is free. Returns counts."""
    from django.db.models import Max

    counts = {"covers": 0, "created": 0, "links": 0}
    for slug in COVERS:
        project = Project.objects.filter(slug=slug).first()
        if project is None:
            continue
        new = with_cover(slug, project.gallery)
        if new is not None:
            project.gallery = new
            project.save(update_fields=["gallery"])
            counts["covers"] += 1
    order = (Project.objects.aggregate(m=Max("order"))["m"] or 0) + 1
    for item in NEW_PROJECTS:
        if Project.objects.filter(slug=item["slug"]).exists():
            continue
        values = {k: item.get(k, "") for k in FIELDS}
        project = Project.objects.create(
            slug=item["slug"], order=order, highlights=item.get("highlights", []),
            gallery=[cover_for(item["slug"])], featured=False, published=True, **values)
        order += 1
        counts["created"] += 1
        for i, (label, url) in enumerate(item.get("links", [])):
            ProjectLink.objects.create(project=project, order=i, label=label, url=url)
            counts["links"] += 1
    return counts

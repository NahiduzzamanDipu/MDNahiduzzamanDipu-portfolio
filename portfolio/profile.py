"""
Identity and rarely-changing facts — the single place to edit who you are.

Projects, skills, education, training and the timeline are in
portfolio/seed.py (loaded into the database; editable at /studio/).
Everything here is plain Python: change it, save, rebuild.

House rule: only write what you could defend in an interview. The site, the
structured data Google reads and (when enabled) the AI assistant all repeat
what is written here.
"""

IDENTITY = {
    "name": "MD Nahiduzzaman Dipu",
    "short_name": "Dipu",
    "initials": "ND",
    # In priority order — the first three are the roles you are applying for.
    "roles": [
        "Junior Python Developer",
        "Junior Django Developer",
        "Junior Machine Learning Engineer",
        "AI Engineer",
        "Computer Vision Engineer",
        "Backend Developer",
    ],
    "headline": "Building practical software with Python, Django & AI, and helping people find it.",
    "tagline": "Python · Django · Machine Learning",  # short line under the name in the header
    "statement": (
        "I'm MD Nahiduzzaman Dipu, an early-career software developer and Computer Science graduate in Bangladesh. "
        "I build web and backend projects with Python and Django, alongside applied machine-learning and computer-vision work."
    ),
    "bio": [
        "I studied Computer Science and Engineering at Green University of Bangladesh. What kept me interested "
        "through the degree wasn't any single subject — it was the moment a piece of software stops being an "
        "assignment and starts being something a person can actually use.",
        "Python is where I'm most at home. As a Python/Django developer intern at O'dell Tech Ltd. I worked on a "
        "point-of-sale system built to a written business specification: role-based access, sales that run "
        "inside database transactions, and a test suite of 281 tests. That project taught me how much of backend "
        "work is about being correct every time — with money, with stock, with permissions.",
        "Alongside the backend work I trained in machine learning and deep learning at Creative IT Institute, and "
        "I also founded and built TurfBari, a live turf-discovery and management platform that brings public "
        "booking together with owner and manager workspaces. My thesis, PothPradarshak, put machine learning "
        "into practice: I built and verified a dataset, trained a YOLO object "
        "detector, measured it honestly class by class, and wrapped it in a real-time application that gives "
        "spoken guidance in Bengali and English. CitizenCare, a public-safety platform with a YOLOv8 camera "
        "service, sits between the two worlds.",
        "I'm looking for my first full-time role as a junior Python or Django developer, or a junior machine "
        "learning engineer — somewhere I can ship real features, learn from experienced engineers, and keep "
        "getting better at both.",
    ],
    # Third-person version used by the assistant. It represents Dipu; it is not Dipu.
    "ai_narrative": (
        "MD Nahiduzzaman Dipu holds a B.Sc. in Computer Science and Engineering from Green University of "
        "Bangladesh. He is an early-career developer looking for junior Python developer, junior Django developer "
        "or junior machine learning engineer roles. From 16 August to 19 September 2026 he was a Python/Django "
        "Developer Intern at O'dell Tech Ltd., working on a Django point-of-sale system with role-based access and "
        "a 281-test suite. He founded and is the main developer of TurfBari, a live multi-tenant turf discovery "
        "and management platform. He completed Machine Learning and Deep Learning training at Creative IT Institute. His "
        "thesis, PothPradarshak, is a real-time vision assistant for visually impaired people: he built the "
        "dataset, trained and evaluated a YOLO11 detector, and wrote the application that turns detections into "
        "spoken Bengali and English guidance. He also built CitizenCare, a public-safety platform with a YOLOv8 "
        "CCTV service. His experience comes from one internship, training, thesis research and projects, not "
        "from full-time employment."
    ),
    "location": "Bangladesh",
    "availability": {
        "open": True,
        "label": "Open to junior developer opportunities",
        "detail": (
            "I'm looking for junior Python, Django or machine learning roles, and entry-level AI work. "
            "I'm also open to suitable freelance projects and collaborations. Based in Bangladesh, I can work "
            "on-site, hybrid or remotely."
        ),
    },
    "interests_career": (
        "He is looking for a junior Python developer, junior Django developer or junior machine learning engineer "
        "role, or entry-level AI development work. He is most interested in backend systems built with Django and "
        "in applied computer vision — training detection models, evaluating them honestly and deploying them as "
        "services."
    ),
}

CONTACT = {
    "email": "mdnahiduzzamandipu@gmail.com",
    # Not shown on the public site (it isn't in your public contact list). Set "show_phone" to True to show it.
    "phone": "+8801717525858",
    "show_phone": False,
    "location": "Bangladesh",
    "timezone": "Asia/Dhaka (UTC+6)",
}

# "primary" profiles appear in the hero, contact section and structured data (sameAs).
# Keep these names, photos and bios consistent with this site — that consistency is
# what helps search engines connect the accounts to one person.
SOCIALS = [
    {"id": "github", "label": "GitHub", "handle": "NahiduzzamanDipu",
     "href": "https://github.com/NahiduzzamanDipu", "primary": True,
     "description": "Source code for PothPradarshak, CitizenCare, the POS system and more."},
    {"id": "linkedin", "label": "LinkedIn", "handle": "in/mdnahiduzzamandipu",
     "href": "https://linkedin.com/in/mdnahiduzzamandipu/", "primary": True,
     "description": "Professional profile, experience and updates."},
    {"id": "kaggle", "label": "Kaggle", "handle": "nahiduzzamandipu",
     "href": "https://kaggle.com/nahiduzzamandipu", "primary": True,
     "description": "Machine learning notebooks and datasets."},
    # Kept from the earlier site but hidden: it is not in your list of public profiles.
    {"id": "facebook", "label": "Facebook", "handle": "md.nahiduzzaman.dipu",
     "href": "https://www.facebook.com/md.nahiduzzaman.dipu", "primary": False, "hidden": True,
     "description": "Personal profile."},
]

SITE = {
    # The live address comes from SITE_URL (.env / build command), never from here.
    "title": "MD Nahiduzzaman Dipu | Python & Django Web Developer",
    "description": (
        "MD Nahiduzzaman Dipu is a Bangladesh-based CSE graduate and early-career Python/Django developer. "
        "Explore web software, machine-learning and computer-vision projects, internship and education. "
        "Open to junior roles and freelance work."
    ),
    # The CV button downloads this file when it exists in static/, and turns into
    # "Request CV" (opens an email) while it doesn't. See PORTFOLIO_SETUP_GUIDE.md.
    "resume": "files/MD-Nahiduzzaman-Dipu-CV.pdf",
    # Introduction video: paste a YouTube link (watch, youtu.be or shorts URL) and rebuild.
    # The "Watch intro" button appears only once this is set.
    "intro_video": "",
    "og_image": "img/og.png",
}

# The main portrait is visible in the About section. It is also used for Person
# structured data; the social crop supplies Open Graph/X previews.
PROFILE_PHOTOS = {
    "folder": "images/profile",
    "main": "md-nahiduzzaman-dipu.webp",
    "professional": "",
    "social": "md-nahiduzzaman-dipu-social.jpg",
    "alt": "MD Nahiduzzaman Dipu, Python and Django developer from Bangladesh",
}

# Optional gallery for additional portraits. The profile image itself is visible
# on the home page, which makes that image discoverable without a separate gallery.
PHOTO_GALLERY_PUBLIC = False

INTERESTS = [
    {"label": "Photography", "body": "Portrait and street photography. Framing a shot is a lot like framing a problem."},
    {"label": "Design", "body": "Visual identity and layout work in Photoshop and Illustrator, from before I moved into software."},
    {"label": "Travelling", "body": "Seeing places outside the city — and photographing them."},
]

LANGUAGES = [
    {"name": "Bengali", "level": "Native"},
    {"name": "English", "level": "Professional working proficiency"},
    {"name": "Hindi", "level": "Conversational"},
    {"name": "Urdu", "level": "Conversational"},
    {"name": "German", "level": "Beginner (A1)"},
]

# Three things a recruiter should take away. Each one points at evidence on this site.
PILLARS = [
    {"index": "01", "title": "Django backends",
     "body": "Role-based access, transactional sales with row locks and a 281-test suite — from my internship POS project at O'dell Tech.",
     "href": "pos-odelltech"},
    {"index": "02", "title": "Machine learning, measured",
     "body": "A YOLO11 detector trained on 2,782 hand-verified images, evaluated per class with sample sizes shown.",
     "href": "pothpradarshak"},
    {"index": "03", "title": "Complete systems",
     "body": "TurfBari connects public venue discovery and booking with multi-tenant owner and manager workspaces.",
     "href": "turfbari"},
]

# The short credential ribbon under the hero. Facts only, each one checkable on this site.
CREDENTIALS = [
    {"value": "B.Sc. CSE", "label": "Green University of Bangladesh"},
    {"value": "Intern", "label": "Python/Django, O'dell Tech Ltd."},
    {"value": "281", "label": "tests on the O'dell Tech POS"},
    {"value": "0.837", "label": "mAP@50 on people, thesis model"},
    {"value": "Founder", "label": "TurfBari, a live platform"},
]

# The three disciplines shown in the hero and the "Expertise" band. Every line of
# "proof" must point at something a visitor can check: a certificate, a project
# page or this site itself.
DISCIPLINES = [
    {"numeral": "I", "slug": "marketing", "title": "Digital Marketing", "role": "Digital Marketing Specialist",
     "summary": "Getting the right people to a product, and giving them a reason to act.",
     "capabilities": ["SEO: on-page and technical", "Social media marketing", "Meta Ads campaigns",
                      "Visual content in Photoshop and Illustrator"],
     "proof": "Trained at SR Dream IT (2023). The technical SEO on this site is my own work: structured data, "
              "XML and image sitemaps, canonical URLs and share images.",
     "href": "design-marketing", "link_label": "Design & marketing work"},
    {"numeral": "II", "slug": "django", "title": "Python & Django", "role": "Python & Django Developer",
     "summary": "Back-end systems that stay correct every time: with money, with stock, with permissions.",
     "capabilities": ["Django and Django REST Framework", "FastAPI and Flask services",
                      "Role-based access and database transactions", "MySQL, SQLite, Celery and Redis"],
     "proof": "O'dell Tech point-of-sale system: 36 business requirements, 4 roles and 281 passing tests.",
     "href": "pos-odelltech", "link_label": "POS case study"},
    {"numeral": "III", "slug": "ml", "title": "Machine Learning & AI", "role": "Machine Learning Engineer",
     "summary": "Training, evaluating and serving models, computer vision most of all.",
     "capabilities": ["PyTorch, Ultralytics YOLO11 and YOLOv8", "Building and verifying datasets",
                      "Per-class evaluation (mAP)", "Real-time inference applications"],
     "proof": "PothPradarshak: mAP@50 of 0.837 on people, about 25 FPS on a laptop RTX 3050 Ti.",
     "href": "pothpradarshak", "link_label": "PothPradarshak case study"},
]

# The roles you are applying for, in priority order. Shown in "Opportunities".
CAREER = [
    {"title": "Junior Python Developer", "icon": "code",
     "body": "Writing clean, tested Python — services, scripts, data pipelines and the code around ML models.",
     "evidence": "Python across every project on this site", "href": "pothpradarshak"},
    {"title": "Junior Django Developer", "icon": "server",
     "body": "Server-rendered Django apps and APIs: models, permissions, transactions, admin and tests.",
     "evidence": "Internship POS system · this portfolio is Django too", "href": "pos-odelltech"},
    {"title": "Junior Machine Learning Engineer", "icon": "cpu",
     "body": "Preparing data, training and evaluating models, and putting them behind an API that people can use.",
     "evidence": "PothPradarshak thesis · ML & DL training", "href": "pothpradarshak"},
    {"title": "Entry-level AI / Computer Vision", "icon": "eye",
     "body": "Object detection, real-time video pipelines and honest evaluation of what a model can and can't do.",
     "evidence": "YOLO11 and YOLOv8 in two projects", "href": "citizencare"},
]

# What you are studying right now. Read by the assistant; shown under the thesis.
LEARNING = [
    {"title": "Django REST Framework",
     "body": "Moving from server-rendered views to clean, documented JSON APIs.",
     "tag": "Self-study"},
    {"title": "Closing the class-imbalance gap",
     "body": "Collecting more verified examples of PothPradarshak's rare classes, such as stairs and curbs.",
     "tag": "Research"},
    {"title": "Model deployment",
     "body": "Serving models outside a laptop GPU: latency budgets, containers and embedded targets.",
     "tag": "Self-study"},
]

# Navigation, in page order. The ids are stable anchors — labels can change, ids should not.
SECTIONS = [
    {"id": "top", "label": "Home", "num": "00"},
    {"id": "about", "label": "About", "num": "01"},
    {"id": "expertise", "label": "Expertise", "num": "02"},
    {"id": "work", "label": "Projects", "num": "03"},
    {"id": "skills", "label": "Skills", "num": "04"},
    {"id": "experience", "label": "Experience", "num": "05"},
    {"id": "education", "label": "Education", "num": "06"},
    {"id": "contact", "label": "Contact", "num": "07"},
]

# The honest case for hiring him, in third person, for the assistant.
HIRING_CASE = [
    "He has worked on a production-style Django codebase: during his internship at O'dell Tech Ltd. (16 August – "
    "19 September 2026) he worked on a point-of-sale system with capability-based roles, atomic transactions with "
    "row locking, and 281 automated tests passing on SQLite and MySQL.",
    "He has taken a computer-vision model through the whole lifecycle: assembling and de-duplicating a dataset, "
    "verifying 2,782 images of labels, training YOLO11n and evaluating it per class on a held-out split.",
    "He reports results with their caveats — the PothPradarshak write-up flags scores that rest on too few test boxes.",
    "He builds the software around models: a FastAPI real-time application with Bengali voice output, and a Flask "
    "YOLOv8 service inside a three-role public-safety platform.",
    "He is early in his career — a recent graduate with one internship, training and projects — so he is best "
    "suited to junior positions where he can keep learning quickly.",
]

PHOTO_CAPTIONS = {
    # Captions for the optional /photos/ gallery (only used if PHOTO_GALLERY_PUBLIC is True).
}

# Other ways people write or search your name. Used in structured data only.
ALTERNATE_NAMES = ["Nahiduzzaman Dipu", "Md. Nahiduzzaman Dipu", "MD Nahiduzzaman", "Md Nahiduzzaman Dipu"]

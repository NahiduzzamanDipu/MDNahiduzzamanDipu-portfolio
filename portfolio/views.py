import json
import logging
from urllib.parse import urlencode
from urllib.request import Request as URLRequest, urlopen

from django.conf import settings
from django.contrib import messages
from django.core.cache import cache
from django.http import Http404, HttpResponse, HttpResponsePermanentRedirect, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.db.models import Q
from django.utils.safestring import mark_safe
from django.views.decorators.http import require_POST

from . import assistant, contributions, freelance, photos, profile, seed, site_assets
from .admin_auth import owner_only
from .markdown import render_markdown
from .assistant.knowledge import skill_evidence
from .forms import ContactForm
from .email_delivery import send_email
from .models import (Achievement, BlogPost, Certification, ContactMessage, Education, Experience,
                     JourneyEntry, MediaAsset, PageSEO, Project, ProjectImage, SiteSettings, SkillGroup)
from .site_content import current_content

log = logging.getLogger(__name__)

MAX_ASK_BODY = 4096  # bytes — a question is at most 500 characters


def client_ip(request) -> str:
    # Only trust X-Forwarded-For behind a proxy you control (it is spoofable otherwise).
    if getattr(settings, "TRUST_X_FORWARDED_FOR", False):
        forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip()
        if forwarded:
            return forwarded
    return request.META.get("REMOTE_ADDR", "") or "unknown"


def rate_limited(request, bucket: str, limit: int, window: int) -> bool:
    """Fixed-window per-IP limiter on the default cache."""
    key = f"rl:{bucket}:{client_ip(request)}"
    if cache.add(key, 1, window):
        return False
    try:
        count = cache.incr(key)
    except ValueError:
        cache.set(key, 1, window)
        return False
    return count > limit


def _dump(data) -> str:
    # Escape "</" so content can never break out of the <script> tag.
    return json.dumps(data, ensure_ascii=False).replace("</", "<\\/")


def _site(path: str = "/") -> str:
    return settings.SITE_URL + path


def _shot_url(item: dict) -> str:
    return site_assets.absolute(f"{item['src']}-{item['widths'][-1]}.webp")


# --------------------------------------------------------------------------- #
# Structured data (schema.org JSON-LD). Only facts that are on the page.
# --------------------------------------------------------------------------- #

def person_ld() -> dict:
    content = current_content()
    identity, contact, site = content["identity"], content["contact"], content["site"]
    person = {
        "@type": "Person",
        "@id": _site("/#person"),
        "name": identity["name"],
        "alternateName": profile.ALTERNATE_NAMES,
        "givenName": "Nahiduzzaman",
        "familyName": "Dipu",
        "jobTitle": "Python & Django Developer",
        "description": site["description"],
        "url": _site("/"),
        "mainEntityOfPage": _site("/"),
        "email": f"mailto:{contact['email']}",
        "address": {"@type": "PostalAddress", "addressCountry": "BD"},
        "nationality": {"@type": "Country", "name": "Bangladesh"},
        "alumniOf": {"@type": "CollegeOrUniversity", "name": "Green University of Bangladesh"},
        "knowsLanguage": [lang["name"] for lang in content["languages"]],
        "knowsAbout": ["Python", "Django", "REST APIs", "Machine Learning", "Deep Learning", "Computer Vision",
                       "Object Detection", "PyTorch", "TensorFlow", "Scikit-learn"],
        "seeks": {"@type": "Demand", "description": ", ".join(identity["roles"][:3])},
        "sameAs": [s["href"] for s in content["socials"] if s.get("primary")],
    }
    images = site_assets.person_images()
    if content["settings_row"] and content["settings_row"].profile_image_id and site_assets.uploads_public():
        images = [_site(content["profile_photo"])]
    if images:
        person["image"] = images if len(images) > 1 else images[0]
    return person


def home_ld() -> str:
    content = current_content()
    return _dump({
        "@context": "https://schema.org",
        "@graph": [
            person_ld(),
            {"@type": "WebSite", "@id": _site("/#website"), "url": _site("/"),
             "name": content["identity"]["name"], "alternateName": profile.ALTERNATE_NAMES[:2], "inLanguage": "en",
             "publisher": {"@id": _site("/#person")}},
            # Tells search engines this page is the official profile of this person.
            {"@type": "ProfilePage", "@id": _site("/#profile"), "url": _site("/"),
             "name": content["site"]["title"], "isPartOf": {"@id": _site("/#website")},
             "about": {"@id": _site("/#person")}, "mainEntity": {"@id": _site("/#person")}},
        ],
    })


def photos_ld(items: list[dict]) -> str:
    person = {"@id": _site("/#person")}
    return _dump({
        "@context": "https://schema.org",
        "@graph": [
            person_ld(),
            {"@type": "ImageGallery", "url": _site(reverse("portfolio:photos")),
             "name": f"Photos of {profile.IDENTITY['name']}", "about": person,
             "image": [{"@type": "ImageObject", "contentUrl": site_assets.absolute(p["path"]), "name": p["title"],
                        "caption": p["alt"], "about": person, "creditText": profile.IDENTITY["name"]}
                       for p in items]},
        ],
    })


def project_ld(project) -> str:
    url = _site(project.get_absolute_url())
    data = {
        "@type": "SoftwareSourceCode" if project.repo_url else "CreativeWork",
        "@id": url + "#project",
        "name": project.name,
        "headline": project.title,
        "description": project.description,
        "url": url,
        "author": {"@id": _site("/#person")},
        "keywords": ", ".join(project.stack_list),
    }
    if project.repo_url:
        data["codeRepository"] = project.repo_url
        data["programmingLanguage"] = project.stack_list[0] if project.stack_list else "Python"
    if project.year:
        data["dateCreated"] = project.year
    if project.gallery:
        data["image"] = [{"@type": "ImageObject", "contentUrl": _shot_url(g), "caption": g["caption"],
                          "width": g["w"], "height": g["h"]} for g in project.gallery]
    return _dump({
        "@context": "https://schema.org",
        "@graph": [
            person_ld(),
            data,
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": _site("/")},
                {"@type": "ListItem", "position": 2, "name": "Projects", "item": _site("/#work")},
                {"@type": "ListItem", "position": 3, "name": project.name, "item": url},
            ]},
        ],
    })


# --------------------------------------------------------------------------- #
# Pages
# --------------------------------------------------------------------------- #

def expertise(projects) -> list[dict]:
    """Skill groups with the evidence behind each skill: the projects that use it."""
    groups = []
    for group in SkillGroup.objects.prefetch_related("skills"):
        skills = []
        for skill in group.skills.all():
            used = skill_evidence(skill, projects)
            skills.append({
                "name": skill.name,
                "projects": used,
                "slugs": " ".join(p.slug for p in used),
                "source": "" if used else seed.SKILL_SOURCES.get(skill.name, ""),
            })
        groups.append({"group": group, "skills": skills})
    return groups


def home(request):
    projects = list(Project.objects.filter(published=True, noindex=False).prefetch_related("links", "uploaded_images__asset"))
    real = [p for p in projects if not p.placeholder]
    research = next((p for p in real if p.is_research), None)
    featured = [p for p in real if p.featured]
    more = [p for p in projects if not p.featured]
    content = current_content()
    experiences = content["experiences"] or [dict(seed.INTERNSHIP)]
    internship = experiences[0]
    if isinstance(internship, dict):
        internship["project"] = next((p for p in real if p.slug == internship["project_slug"]), None)

    context = {
        "research": research,
        "featured": featured,
        "more": more,
        "expertise": expertise(real),
        "education": Education.objects.all(),
        "certifications": Certification.objects.filter(visible=True),
        "achievements": Achievement.objects.filter(visible=True),
        "blog_posts": BlogPost.objects.filter(Q(status="published") | Q(status="scheduled"), noindex=False,
                                               published_at__lte=timezone.now()).select_related("category")[:3],
        "journey": JourneyEntry.objects.all(),
        "internship": internship,
        "experiences": experiences,
        "pillars": content["pillars"],
        "disciplines": profile.DISCIPLINES,
        "credentials": profile.CREDENTIALS,
        "career": content["careers"],
        "learning": content["learning"],
        "interests": content["interests"],
        "languages": content["languages"],
        "opportunities": ContactMessage.Opportunity.choices,
        "json_ld": home_ld(),
        "contributions": contributions.calendar(),
    }
    return render(request, "portfolio/home.html", context)


def github_stars(request):
    """Public repository shelf; repository data and README are loaded from GitHub in the browser."""
    return render(request, "portfolio/github_stars.html", {
        "repo_name": request.GET.get("repo", "")[:160],
    })


def blog_index(request):
    posts = BlogPost.objects.filter(Q(status="published") | Q(status="scheduled"), noindex=False,
                                    published_at__lte=timezone.now()).select_related("category", "cover").prefetch_related("tags")
    return render(request, "portfolio/blog_index.html", {"posts": posts})


def blog_post(request, slug):
    preview = request.GET.get("preview") == "1" and owner_only(request.user) and request.session.get("cms_otp_verified")
    queryset = BlogPost.objects.select_related("category", "cover").prefetch_related("tags")
    post = get_object_or_404(queryset, slug=slug) if preview else get_object_or_404(
        queryset, slug=slug, status__in=["published", "scheduled"], noindex=False, published_at__lte=timezone.now())
    rendered = render_markdown(post.body)
    response = render(request, "portfolio/blog_post.html", {"post": post, "rendered_body": mark_safe(rendered), "preview_mode": preview})
    if preview:
        response["X-Robots-Tag"] = "noindex, nofollow"
        response["Cache-Control"] = "private, no-store"
    return response


def project_detail(request, slug):
    if slug in seed.RENAMED:  # old URLs keep working
        return HttpResponsePermanentRedirect(reverse("portfolio:project", args=[seed.RENAMED[slug]]))
    preview = request.GET.get("preview") == "1" and owner_only(request.user) and request.session.get("cms_otp_verified")
    queryset = Project.objects.prefetch_related("links", "uploaded_images__asset")
    project = get_object_or_404(queryset, slug=slug) if preview else get_object_or_404(
        queryset, slug=slug, published=True, noindex=False)
    if preview:
        project.noindex = True
    all_items = list(Project.objects.filter(published=True, placeholder=False))
    idx = next((i for i, p in enumerate(all_items) if p.pk == project.pk), 0)
    next_project = all_items[(idx + 1) % len(all_items)] if len(all_items) > 1 else None

    # Only sections that have content appear on the page and in its contents list.
    sections = [
        ("overview", "Overview", True),
        ("problem", "Problem", bool(project.problem)),
        ("architecture", "Architecture", bool(project.architecture or project.pipeline or project.approach)),
        ("technologies", "Technologies", bool(project.stack_list)),
        ("implementation", "Implementation", bool(project.implementation)),
        ("challenges", "Challenges", bool(project.challenges)),
        ("results", "Results", bool(project.outcome or project.metrics or project.results_table)),
        ("limitations", "Limitations", bool(project.limitations)),
        ("media", "Screenshots", True),
    ]
    share = None
    if project.cover_image:
        c = project.cover_image
        if c.get("url"):
            share = {"url": _site(c["url"]), "width": c["w"], "height": c["h"], "alt": c["alt"]}
        else:
            share = {"url": _shot_url(c), "width": c["widths"][-1],
                     "height": round(c["h"] * c["widths"][-1] / c["w"]), "alt": c["alt"]}
    gallery_items = list(project.gallery or [])
    for image in (project.uploaded_images.all() if site_assets.uploads_public() else ()):
        if image.asset.file:
            gallery_items.append({"url": reverse("portfolio:media_file", args=[image.asset_id]),
                                  "w": image.asset.width or 1200, "h": image.asset.height or 750,
                                  "alt": image.alt_text or image.asset.alt_text,
                                  "caption": image.caption or image.asset.title})
    page_seo = PageSEO.objects.filter(page_key=project.slug).select_related("social_image").first()
    canonical_url = ((page_seo.canonical_url if page_seo else "") or project.canonical_url
                     or _site(project.get_absolute_url()))
    if page_seo and page_seo.noindex:
        project.noindex = True
    response = render(request, "portfolio/project_detail.html", {
        "project": project,
        "next_project": next_project,
        "sections": [{"id": s, "label": label} for s, label, show in sections if show],
        "share": share,
        "gallery_items": gallery_items,
        "page_seo": page_seo,
        "canonical_url": canonical_url,
        "json_ld": project_ld(project),
    })
    if preview:
        response["X-Robots-Tag"] = "noindex, nofollow"
        response["Cache-Control"] = "private, no-store"
    return response


def photo_gallery(request):
    if not profile.PHOTO_GALLERY_PUBLIC:
        raise Http404("The photo gallery is turned off.")
    items = photos.list_photos()
    return render(request, "portfolio/photos.html", {"photos": items, "json_ld": photos_ld(items)})


def image_sitemap(request):
    """
    Google's image-sitemap format. Lists only images that are visible on the
    page they are attached to: the visible home portrait, project screenshots
    on their case studies, and gallery photos when the gallery is public.
    """
    from xml.sax.saxutils import escape

    pages = []
    content = current_content()
    portrait = content["profile_photo"] if site_assets.uploads_public() else site_assets.profile_photo("main")
    home_images = []
    if portrait:
        image_url = _site(portrait) if portrait.startswith("/") else site_assets.absolute(portrait)
        home_images.append(image_url)
    if home_images:
        pages.append((_site(reverse("portfolio:home")), home_images))

    for project in Project.objects.filter(published=True, placeholder=False, noindex=False):
        seo = PageSEO.objects.filter(page_key=project.slug).first()
        if seo and seo.noindex:
            continue
        images = [_shot_url(g) for g in project.gallery]
        if site_assets.uploads_public():
            images.extend(_site(reverse("portfolio:media_file", args=[asset_id])) for asset_id in
                          ProjectImage.objects.filter(project=project).values_list("asset_id", flat=True))
        if images:
            pages.append((_site(project.get_absolute_url()), images))

    if not settings.STATIC_BUILD:
        for asset in MediaAsset.objects.filter(publication=MediaAsset.Publication.SEO):
            if asset.file:
                page_url = _site(reverse("portfolio:seo_image", args=[asset.slug]))
                image_url = _site(reverse("portfolio:media_file", args=[asset.pk]))
                pages.append((page_url, [image_url]))
    if profile.PHOTO_GALLERY_PUBLIC:
        items = photos.list_photos()
        if items:
            pages.append((_site(reverse("portfolio:photos")), [site_assets.absolute(p["path"]) for p in items]))

    body = "".join(
        f"<url><loc>{escape(loc)}</loc>"
        + "".join(f"<image:image><image:loc>{escape(img)}</image:loc></image:image>" for img in images)
        + "</url>"
        for loc, images in pages
    )
    xml = ('<?xml version="1.0" encoding="UTF-8"?>'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
           'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' + body + "</urlset>")
    return HttpResponse(xml, content_type="application/xml")


# --------------------------------------------------------------------------- #
# Contact form (used when the site runs on Django; the static build posts to
# the Cloudflare function in functions/api/contact.js instead)
# --------------------------------------------------------------------------- #

def _wants_json(request) -> bool:
    return "application/json" in request.headers.get("Accept", "")


def _verify_turnstile(token, remote_ip):
    if not settings.TURNSTILE_SECRET_KEY:
        return True
    if not token:
        return False
    payload = {"secret": settings.TURNSTILE_SECRET_KEY, "response": token}
    if remote_ip and remote_ip != "unknown":
        payload["remoteip"] = remote_ip
    verification_request = URLRequest(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        data=urlencode(payload).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"}, method="POST",
    )
    try:
        with urlopen(verification_request, timeout=5) as response:
            result = json.loads(response.read(4096))
            return result.get("success") is True
    except Exception:
        log.warning("Turnstile verification failed.")
        return False


@require_POST
def contact(request):
    wants_json = _wants_json(request)

    def reply(ok: bool, msg: str, status: int = 200, errors=None):
        if wants_json:
            return JsonResponse({"ok": ok, "message": msg, "errors": errors or {}}, status=status)
        (messages.success if ok else messages.error)(request, msg)
        return redirect(reverse("portfolio:home") + "#contact")

    try:
        if request.content_type == "application/json":
            if len(request.body) > 20_000:
                return reply(False, "That message is too large.", 413)
            payload = json.loads(request.body.decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Expected a JSON object")
            form_data = payload
        else:
            form_data = request.POST
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError):
        return reply(False, "The form submission could not be read.", 400)
    form = ContactForm(form_data)
    if not form.is_valid():
        return reply(False, "Please check the highlighted fields.", 400,
                     {k: [str(e) for e in v] for k, v in form.errors.items()})

    if form.is_spam():
        return reply(True, "Thanks — your message has been sent.")  # silently drop bots

    if rate_limited(request, "contact", limit=5, window=600):
        return reply(False, "Too many messages from your connection. Please try again in a few minutes.", 429)
    if not _verify_turnstile(form_data.get("cf-turnstile-response"), client_ip(request)):
        return reply(False, "Please complete the verification and try again.", 400)

    data = form.cleaned_data
    msg = ContactMessage.objects.create(
        name=data["name"], email=data["email"], subject=data["subject"], opportunity=data["opportunity"],
        company=data["company"], message=data["message"], ip=client_ip(request) or None,
    )
    label = dict(ContactMessage.Opportunity.choices)[data["opportunity"]]
    body = (
        f"{data['message']}\n\n"
        f"— {data['name']} <{data['email']}>\n"
        f"Opportunity: {label}\n"
        + (f"Company: {data['company']}\n" if data["company"] else "")
    )
    try:
        send_email(
            subject=f"[Portfolio] {label}: {data['subject'][:120]}",
            body=body,
            to=[settings.CONTACT_TO or current_content()["contact"]["email"]],
            reply_to=[data["email"]],
        )
        msg.emailed = True
        msg.save(update_fields=["emailed"])
    except Exception:  # message is saved either way; delivery failure is logged
        log.exception("Contact email delivery failed")
        return reply(False, f"Your message was saved but could not be emailed. Please contact {current_content()['contact']['email']} directly.", 503)

    first = data["name"].split(" ")[0]
    return reply(True, f"Thanks, {first} — your message has been sent. I'll reply to {data['email']} soon.")


# --------------------------------------------------------------------------- #
# AI assistant (only exposed when ASSISTANT_ENABLED; needs a Python host)
# --------------------------------------------------------------------------- #

@require_POST
def ask(request):
    """
    The assistant endpoint. CSRF-protected (same-origin only), rate-limited per IP,
    size-limited, and validated before anything reaches the retriever or the model.
    """
    if rate_limited(request, "ask", limit=settings.ASSISTANT_RATE_LIMIT, window=60):
        return JsonResponse({"error": "rate_limited",
                             "message": "You're asking faster than I can keep up — give it a minute."}, status=429)
    if len(request.body) > MAX_ASK_BODY:
        return JsonResponse({"error": "too_large", "message": "That question is too long."}, status=413)
    try:
        payload = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "invalid_json", "message": "Invalid request."}, status=400)
    if not isinstance(payload, dict) or not isinstance(payload.get("message"), str):
        return JsonResponse({"error": "invalid_message", "message": "Send a question as text."}, status=400)
    message = assistant.clean(payload["message"])
    if not message:
        return JsonResponse({"error": "empty", "message": "Type a question first."}, status=400)

    try:
        return JsonResponse(assistant.answer(message, request.session))
    except Exception:  # never leak a traceback to a visitor
        log.exception("Assistant failed")
        return JsonResponse({"error": "server", "message": "Something went wrong on my side. Please try again."},
                            status=500)


@require_POST
def ask_reset(request):
    assistant.reset(request.session)
    return JsonResponse({"ok": True})


def sitemap_xml(request):
    from xml.sax.saxutils import escape

    from .sitemaps import public_pages

    body = "".join(
        f"<url><loc>{escape(_site(p['path']))}</loc><changefreq>{p['changefreq']}</changefreq>"
        f"<priority>{p['priority']}</priority></url>"
        for p in public_pages()
    )
    xml = ('<?xml version="1.0" encoding="UTF-8"?>'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + body + "</urlset>")
    return HttpResponse(xml, content_type="application/xml")


def favicon(request):
    # Resolved per request: in production the hashed name only exists after collectstatic.
    from django.templatetags.static import static
    return redirect(static("img/favicon.ico"))


def robots(request):
    lines = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /studio/",
        "Disallow: /admin-panel/",
        "Disallow: /api/",
        "Disallow: /contact/",
        "Disallow: /freelancing/admin/",
        "Disallow: /admin/",
        "",
        f"Sitemap: {_site('/sitemap.xml')}",
        f"Sitemap: {_site('/image-sitemap.xml')}",
        "",
    ]
    return HttpResponse("\n".join(lines), content_type="text/plain")


def healthz(request):
    return HttpResponse("ok", content_type="text/plain")


def not_found(request, exception=None):
    return render(request, "404.html", status=404)


# --------------------------------------------------------------------------- #
# Freelancing. Reviews, inquiries and dashboard edits are handled by the
# Cloudflare Pages Functions in functions/ (stored in Workers KV); these views
# render the static page, the dashboard shell and the default catalog.
# --------------------------------------------------------------------------- #

def freelancing_ld() -> str:
    url = _site(reverse("portfolio:freelancing"))
    data = {
        "@context": "https://schema.org",
        "@type": "ProfessionalService",
        "@id": url + "#service",
        "name": f"{profile.IDENTITY['name']} — Freelance software development",
        "url": url,
        "description": freelance.HERO["lede"],
        "areaServed": "Worldwide",
        "provider": {"@id": _site("/") + "#person"},
        "hasOfferCatalog": {
            "@type": "OfferCatalog",
            "name": "Software development services",
            "itemListElement": [
                {"@type": "Offer", "itemOffered": {"@type": "Service", "name": s["title"], "description": s["summary"]}}
                for s in freelance.SERVICES
            ],
        },
    }
    return _dump(data)


def freelancing(request):
    catalog = freelance.catalog()
    return render(request, "portfolio/freelancing.html", {
        "hero": freelance.HERO,
        "services": [s for s in catalog["services"] if s.get("visible", True)],
        "groups": freelance.grouped(catalog["projects"]),
        "status_labels": freelance.STATUS_LABELS,
        "process": freelance.PROCESS,
        "why": freelance.WHY,
        "stack": freelance.STACK,
        "project_types": freelance.PROJECT_TYPES,
        "budgets": freelance.BUDGETS,
        "timelines": freelance.TIMELINES,
        "review_services": freelance.review_services(),
        "json_ld": freelancing_ld(),
    })


def freelancing_admin(request):
    return render(request, "portfolio/freelancing_admin.html", {
        "statuses_json": mark_safe(_dump(freelance.STATUS_LABELS)),
        "groups_json": mark_safe(_dump([{"id": g["id"], "label": g["label"]} for g in freelance.GROUPS])),
        "options_json": mark_safe(_dump({"project_types": dict(freelance.PROJECT_TYPES), "budgets": dict(freelance.BUDGETS),
                                         "timelines": dict(freelance.TIMELINES)})),
    })


def freelancing_catalog(request):
    response = JsonResponse(freelance.catalog(), json_dumps_params={"ensure_ascii": False})
    response["Cache-Control"] = "no-cache"
    return response

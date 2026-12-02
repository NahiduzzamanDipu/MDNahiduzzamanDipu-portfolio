from django.contrib import messages
from django.contrib.auth.decorators import user_passes_test
from django.core.cache import cache
from django.db import connection
from django.db.utils import DatabaseError
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views.decorators.http import require_POST

from . import publishing
from .admin_auth import owner_only
from .models import (Achievement, AdminLoginEvent, BlogPost, CMSAuditLog, CareerOpportunity, ContactMessage,
                    ContentRevision, Education, Experience, MediaAsset, MediaDocument, NavigationItem, PageSEO,
                    PortfolioPillar, PortfolioSection, Project, SiteSettings,
                    Skill, SkillGroup, SocialLink, Certification)
from django.conf import settings


MODULES = [
    ("Homepage and profile", "portfolio_sitesettings_changelist"),
    ("Skills", "portfolio_skillgroup_changelist"),
    ("Projects", "portfolio_project_changelist"),
    ("Blog articles", "portfolio_blogpost_changelist"),
    ("Media library", "portfolio_mediaasset_changelist"),
    ("PDF document library", "portfolio_mediadocument_changelist"),
    ("Experience", "portfolio_experience_changelist"),
    ("Education", "portfolio_education_changelist"),
    ("Training and certificates", "portfolio_certification_changelist"),
    ("Achievements", "portfolio_achievement_changelist"),
    ("Thesis and research", "portfolio_project_changelist"),
    ("Career opportunities", "portfolio_careeropportunity_changelist"),
    ("Portfolio highlights", "portfolio_portfoliopillar_changelist"),
    ("Languages", "portfolio_profilelanguage_changelist"),
    ("Interests", "portfolio_profileinterest_changelist"),
    ("Learning topics", "portfolio_learningtopic_changelist"),
    ("Contact information and social links", "portfolio_sociallink_changelist"),
    ("Contact messages", "portfolio_contactmessage_changelist"),
    ("Google Images SEO", "portfolio_mediaasset_changelist"),
    ("SEO management", "portfolio_pageseo_changelist"),
    ("Navigation and sections", "portfolio_navigationitem_changelist"),
    ("Section headings and visibility", "portfolio_portfoliosection_changelist"),
    ("Account security and login activity", "portfolio_adminloginevent_changelist"),
]

SHORTCUTS = {
    "profile": "portfolio_sitesettings_changelist", "homepage": "portfolio_portfoliosection_changelist",
    "projects": "portfolio_project_changelist", "blog": "portfolio_blogpost_changelist",
    "skills": "portfolio_skillgroup_changelist", "experience": "portfolio_experience_changelist",
    "education": "portfolio_education_changelist", "certificates": "portfolio_certification_changelist",
    "achievements": "portfolio_achievement_changelist", "messages": "portfolio_contactmessage_changelist",
    "media": "portfolio_mediaasset_changelist", "seo": "portfolio_pageseo_changelist",
    "documents": "portfolio_mediadocument_changelist",
    "appearance": "portfolio_sitesettings_changelist", "settings": "portfolio_sitesettings_changelist",
    "navigation": "portfolio_navigationitem_changelist", "footer": "portfolio_sociallink_changelist",
    "activity-logs": "portfolio_cmsauditlog_changelist",
    "revisions": "portfolio_contentrevision_changelist",
}


@user_passes_test(owner_only, login_url=settings.LOGIN_URL)
@require_POST
def publish_site(request):
    """Start the GitHub Actions run that rebuilds and deploys the public site."""
    key = f"cms-publish:{request.user.pk}"
    if not cache.add(key, 1, 60):
        messages.warning(request, "A publish was started less than a minute ago. Wait for it to finish first.")
        return redirect("portfolio:cms_dashboard")
    try:
        publishing.trigger()
    except publishing.PublishError as exc:
        cache.delete(key)
        messages.error(request, str(exc))
    else:
        CMSAuditLog.objects.create(user=request.user, action="publish", summary="Started publishing the public site")
        messages.success(request, "Publishing started. The public site updates in about 2–3 minutes.")
    return redirect("portfolio:cms_dashboard")


@user_passes_test(owner_only, login_url=settings.LOGIN_URL)
def admin_shortcut(request, module):
    name = SHORTCUTS.get(module)
    if not name:
        return redirect("portfolio:cms_dashboard")
    return redirect(reverse(f"admin:{name}"))


@user_passes_test(owner_only, login_url=settings.LOGIN_URL)
def dashboard(request):
    try:
        connection.ensure_connection()
        database_ok = True
    except DatabaseError:
        database_ok = False

    project_count = Project.objects.filter(placeholder=False).count()
    published_count = Project.objects.filter(placeholder=False, published=True).count()
    project_revisions = list(ContentRevision.objects.filter(model_name="portfolio.Project", action__in=("created", "updated"))[:5])
    project_map = Project.objects.in_bulk([int(item.object_id) for item in project_revisions if item.object_id.isdigit()])
    recent_project_updates = [(item, project_map.get(int(item.object_id))) for item in project_revisions
                              if item.object_id.isdigit() and project_map.get(int(item.object_id))]
    context = {
        "total_projects": project_count,
        "published_projects": published_count,
        "draft_projects": project_count - published_count,
        "published_articles": BlogPost.objects.filter(status="published").count(),
        "draft_articles": BlogPost.objects.filter(status="draft").count(),
        "media_count": MediaAsset.objects.count() + MediaDocument.objects.count(),
        "section_count": PortfolioSection.objects.count(),
        "unread_messages": ContactMessage.objects.filter(state="unread").count(),
        "pending_images": MediaAsset.objects.filter(publication=MediaAsset.Publication.UNPUBLISHED).count(),
        "last_content_update": SiteSettings.objects.order_by("-updated_at").values_list("updated_at", flat=True).first(),
        "database_ok": database_ok,
        "storage_ok": settings.R2_CONFIGURED,
        "email_ok": bool(settings.RESEND_API_KEY or (settings.EMAIL_HOST and settings.EMAIL_HOST_PASSWORD)),
        "seo_gaps": PageSEO.objects.filter(title="").count() + PageSEO.objects.filter(description="").count(),
        "modules": [(label, reverse(f"admin:{url_name}")) for label, url_name in MODULES],
        "recent_logins": AdminLoginEvent.objects.select_related("user")[:6],
        "recent_changes": CMSAuditLog.objects.select_related("user")[:6],
        "total_skills": Skill.objects.count(),
        "skill_groups": SkillGroup.objects.count(),
        "experience_count": Experience.objects.filter(visible=True).count(),
        "education_count": Education.objects.count(),
        "training_count": Certification.objects.count(),
        "opportunity_count": CareerOpportunity.objects.filter(visible=True).count(),
        "social_count": SocialLink.objects.filter(visible=True).count(),
        "navigation_count": NavigationItem.objects.filter(visible=True).count(),
        "pillar_count": PortfolioPillar.objects.filter(visible=True).count(),
        "total_achievements": Achievement.objects.filter(visible=True).count(),
        "analytics_connected": bool(SiteSettings.objects.filter(pk=1, ga4_measurement_id__gt="").exists()),
        "recent_messages": ContactMessage.objects.exclude(state="archived")[:5],
        "recent_project_updates": recent_project_updates,
        "publish_configured": publishing.configured(),
        "publish_run": publishing.latest_run(),
        "public_site_url": settings.SITE_URL,
    }
    return render(request, "admin_panel/dashboard.html", context)

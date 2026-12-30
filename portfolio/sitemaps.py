"""
The list of public pages — used by /sitemap.xml and by `manage.py build_site`.

Built from settings.SITE_URL rather than the request's host, so the static
build (rendered offline) still produces correct absolute URLs.
"""

from django.urls import reverse
from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from . import photos, profile
from .models import BlogPost, MediaAsset, PageSEO, Project


def public_pages() -> list[dict]:
    pages = [
        {"path": reverse("portfolio:home"), "priority": "1.0", "changefreq": "monthly"},
        {"path": reverse("portfolio:github"), "priority": "0.6", "changefreq": "daily"},
        {"path": reverse("portfolio:freelancing"), "priority": "0.9", "changefreq": "weekly"},
    ]
    blog_posts = BlogPost.objects.filter(Q(status="published") | Q(status="scheduled"), noindex=False, published_at__lte=timezone.now())
    if blog_posts.exists():
        pages.append({"path": reverse("portfolio:blog"), "priority": "0.6", "changefreq": "weekly"})
    for post in blog_posts:
        pages.append({"path": post.get_absolute_url(), "priority": "0.6", "changefreq": "monthly"})
    for project in Project.objects.filter(published=True, placeholder=False, noindex=False):
        seo = PageSEO.objects.filter(page_key=project.slug).first()
        if not seo or not seo.noindex:
            pages.append({"path": project.get_absolute_url(), "priority": "0.8", "changefreq": "monthly"})
    if not settings.STATIC_BUILD:
        for asset in MediaAsset.objects.filter(publication=MediaAsset.Publication.SEO):
            pages.append({"path": asset.public_url, "priority": "0.4", "changefreq": "yearly"})
    if profile.PHOTO_GALLERY_PUBLIC and photos.list_photos():  # off by default; empty is not worth indexing
        pages.append({"path": reverse("portfolio:photos"), "priority": "0.5", "changefreq": "yearly"})
    return pages

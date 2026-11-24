import mimetypes
from urllib.parse import quote

from django.contrib.auth.decorators import user_passes_test
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404, render
from django.utils.cache import patch_vary_headers
from django.utils import timezone
from django.db.models import Q

from .admin_auth import owner_only
from .models import MediaAsset, MediaDocument, PageSEO, Project, ProjectImage, SiteSettings
from .site_content import current_content
from django.conf import settings


def _file_response(asset, *, public=False, as_attachment=False, filename=None):
    if not asset.file:
        raise Http404
    try:
        asset.file.open("rb")
    except (FileNotFoundError, OSError):
        raise Http404
    content_type = mimetypes.guess_type(asset.file.name)[0] or "application/octet-stream"
    response = FileResponse(asset.file, content_type=content_type, as_attachment=as_attachment,
                            filename=filename or asset.file.name.rsplit("/", 1)[-1])
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "public, max-age=3600" if public else "private, no-store"
    patch_vary_headers(response, ("Cookie",))
    return response


def asset_file(request, asset_id):
    asset = get_object_or_404(MediaAsset, pk=asset_id)
    profile_settings = SiteSettings.objects.filter(pk=1).first()
    referenced_publicly = bool(
        asset.publication == MediaAsset.Publication.SEO
        or ProjectImage.objects.filter(asset=asset, project__published=True, project__placeholder=False).exists()
        or (profile_settings and asset.pk in {
            profile_settings.profile_image_id, profile_settings.default_social_image_id,
            profile_settings.logo_image_id, profile_settings.favicon_image_id,
        })
        or PageSEO.objects.filter(social_image=asset).exists()
        or asset.blog_covers.filter((Q(status="published") | Q(status="scheduled", published_at__lte=timezone.now())),
                                    noindex=False).exists()
    )
    if not referenced_publicly and not owner_only(request.user):
        raise Http404
    return _file_response(asset, public=referenced_publicly)


@user_passes_test(owner_only)
def private_asset_file(request, asset_id):
    asset = get_object_or_404(MediaAsset, pk=asset_id)
    return _file_response(asset, public=False)


@user_passes_test(owner_only)
def private_document(request, document_id):
    document = get_object_or_404(MediaDocument, pk=document_id)
    if not document.file:
        raise Http404
    try:
        document.file.open("rb")
    except (FileNotFoundError, OSError):
        raise Http404
    response = FileResponse(document.file, content_type="application/pdf", as_attachment=False,
                            filename=document.file.name.rsplit("/", 1)[-1])
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, no-store"
    return response


def seo_image(request, slug):
    asset = get_object_or_404(MediaAsset, slug=slug, publication=MediaAsset.Publication.SEO)
    content = current_content()
    image_url = f"{settings.SITE_URL}/media/file/{asset.pk}/"
    page_url = f"{settings.SITE_URL}/media/{quote(asset.slug)}/"
    schema = {
        "@context": "https://schema.org",
        "@type": "ImageObject",
        "name": asset.title,
        "contentUrl": image_url,
        "description": asset.description,
        "caption": asset.alt_text,
        "creator": {"@type": "Person", "name": asset.creator or content["identity"]["name"]},
        "creditText": asset.copyright_notice or content["identity"]["name"],
        "url": page_url,
    }
    return render(request, "portfolio/seo_image.html", {"asset": asset, "image_url": image_url,
                                                         "canonical": page_url, "json_ld": schema})


def resume_download(request):
    content = current_content()
    row = content["settings_row"]
    if row and row.resume_file:
        try:
            row.resume_file.open("rb")
        except (FileNotFoundError, OSError):
            raise Http404
        response = FileResponse(row.resume_file, content_type="application/pdf", as_attachment=True,
                                filename="MD-Nahiduzzaman-Dipu-CV.pdf")
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "public, max-age=3600"
        return response
    raise Http404("No CV has been published.")

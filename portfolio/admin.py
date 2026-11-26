from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.models import User
from django.apps import apps
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.http import HttpResponseForbidden
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import path, reverse
from django.utils.html import format_html
from ipaddress import ip_address
import json
from django.core.serializers.json import DjangoJSONEncoder

from .models import (
    Achievement, BlogCategory, BlogPost, BlogTag,
    Certification,
    ContactMessage,
    Education,
    JourneyEntry,
    Project,
    ProjectLink,
    Skill,
    SkillGroup,
    CareerOpportunity,
    CMSAuditLog,
    ContentRevision,
    Experience,
    MediaAsset,
    MediaDocument,
    NavigationItem,
    PageSEO,
    PortfolioPillar,
    PortfolioSection,
    ProjectImage,
    SiteSettings,
    SocialLink,
    AdminLoginEvent,
    AdminSecurity,
    LearningTopic,
    ProfileInterest,
    ProfileLanguage,
)
from .admin_auth import owner_only


class ProjectLinkInline(admin.TabularInline):
    model = ProjectLink
    extra = 1


class ProjectImageInline(admin.TabularInline):
    model = ProjectImage
    extra = 1
    autocomplete_fields = ("asset",)
    fields = ("asset", "alt_text", "caption", "order")


class AuditAdminMixin:
    @staticmethod
    def _snapshot(obj):
        if not obj or not obj.pk:
            return {}
        data = {"id": obj.pk}
        for field in obj._meta.concrete_fields:
            if field.primary_key:
                continue
            value = getattr(obj, field.attname) if field.is_relation else field.value_from_object(obj)
            if hasattr(value, "name") and field.get_internal_type() == "FileField":
                value = value.name
            data[field.name] = value
        return json.loads(json.dumps(data, cls=DjangoJSONEncoder))

    def save_model(self, request, obj, form, change):
        created = not change
        before = self._snapshot(obj.__class__.objects.get(pk=obj.pk)) if change else {}
        super().save_model(request, obj, form, change)
        remote_ip = request.META.get("REMOTE_ADDR", "")
        try:
            remote_ip = str(ip_address(remote_ip)) if remote_ip else None
        except ValueError:
            remote_ip = None
        CMSAuditLog.objects.create(user=request.user, action="created" if created else "updated",
                                   model_name=obj._meta.label, object_id=str(obj.pk),
                                   summary="Saved from the owner admin", ip_address=remote_ip)
        version = (ContentRevision.objects.filter(model_name=obj._meta.label, object_id=str(obj.pk))
                   .order_by("-version").values_list("version", flat=True).first() or 0) + 1
        ContentRevision.objects.create(user=request.user, model_name=obj._meta.label, object_id=str(obj.pk),
                                       version=version, action="created" if created else "updated",
                                       before=before, after=self._snapshot(obj))

    def delete_model(self, request, obj):
        before = self._snapshot(obj)
        remote_ip = request.META.get("REMOTE_ADDR", "")
        try:
            remote_ip = str(ip_address(remote_ip)) if remote_ip else None
        except ValueError:
            remote_ip = None
        CMSAuditLog.objects.create(user=request.user, action="deleted", model_name=obj._meta.label,
                                   object_id=str(obj.pk), summary="Deleted from the owner admin",
                                   ip_address=remote_ip)
        version = (ContentRevision.objects.filter(model_name=obj._meta.label, object_id=str(obj.pk))
                   .order_by("-version").values_list("version", flat=True).first() or 0) + 1
        ContentRevision.objects.create(user=request.user, model_name=obj._meta.label, object_id=str(obj.pk),
                                       version=version, action="deleted", before=before, after={})
        super().delete_model(request, obj)


@admin.register(Project)
class ProjectAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "category", "status", "year", "featured", "is_research", "placeholder", "published", "preview_link", "order")
    list_editable = ("featured", "published", "order")
    list_filter = ("category", "status", "placeholder", "published")
    search_fields = ("title", "tagline", "description", "stack")
    prepopulated_fields = {"slug": ("title",)}
    inlines = [ProjectLinkInline]
    fieldsets = (
        (None, {"fields": ("title", "short_title", "slug", "category", "kind", "role", "status", "year", "started_on", "completed_on", "tagline", "cover")}),
        ("Case study", {"fields": ("description", "problem", "approach", "architecture", "pipeline",
                                   "implementation", "challenges", "outcome", "metrics", "results_table",
                                   "limitations", "stack")}),
        ("Display", {"fields": ("featured", "is_research", "placeholder", "published", "order", "preview_link")}),
        ("Search appearance", {"fields": ("seo_title", "seo_description", "canonical_url", "noindex")}),
    )
    inlines = [ProjectLinkInline, ProjectImageInline]
    actions = ("duplicate_projects",)
    readonly_fields = ("preview_link",)

    @admin.action(description="Duplicate selected projects as unpublished copies")
    def duplicate_projects(self, request, queryset):
        with transaction.atomic():
            for item in queryset:
                source_links = list(item.links.all())
                source_images = list(item.uploaded_images.all())
                original_id, original_slug = item.pk, item.slug
                item.pk = None
                item.id = None
                item.title = f"{item.title} (copy)"
                item.short_title = ""
                item.slug = f"{original_slug[:175]}-copy-{original_id}"
                item.published = False
                item.featured = False
                item.order = 0
                item.save()
                for link in source_links:
                    link.pk = link.id = None
                    link.project = item
                    link.save()
                for image in source_images:
                    image.pk = image.id = None
                    image.project = item
                    image.save()

    @admin.display(description="Preview")
    def preview_link(self, obj):
        if not obj or not obj.pk:
            return "Save the project first to preview it."
        return format_html('<a href="{}?preview=1" target="_blank" rel="noopener">Open preview ↗</a>', obj.get_absolute_url())


@admin.register(MediaAsset)
class MediaAssetAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("preview", "title", "category", "publication", "indexing_status", "usage_count", "uploaded_at")
    list_filter = ("category", "publication", "indexing_status")
    search_fields = ("title", "slug", "alt_text", "description", "keywords")
    prepopulated_fields = {"slug": ("title",)}
    readonly_fields = ("preview", "uploaded_at", "updated_at", "usage_count", "width", "height", "size_bytes")
    fieldsets = (
        ("Image", {"fields": ("title", "slug", "file", "preview", "width", "height", "size_bytes", "category")}),
        ("Accessible and search metadata", {"fields": ("alt_text", "description", "keywords", "creator", "copyright_notice", "location")}),
        ("Publishing", {"fields": ("publication", "indexing_status")}),
        ("Usage", {"fields": ("usage_count", "uploaded_at", "updated_at")}),
    )

    @admin.display(description="Preview")
    def preview(self, obj):
        if not obj or not obj.file:
            return "No image uploaded"
        return format_html('<img src="{}" alt="" style="max-width:150px;max-height:96px;object-fit:cover;border-radius:8px">',
                           reverse("portfolio:private_media_file", args=[obj.pk]))

    @admin.display(description="Used by")
    def usage_count(self, obj):
        if not obj:
            return 0
        return (obj.project_uses.count() + obj.profile_uses.count() + obj.social_uses.count()
                + obj.logo_uses.count() + obj.favicon_uses.count() + obj.experience_uses.count()
                + PageSEO.objects.filter(social_image=obj).count())


@admin.register(MediaDocument)
class MediaDocumentAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "category", "size_bytes", "uploaded_at", "updated_at", "open_file")
    list_filter = ("category", "uploaded_at")
    search_fields = ("title", "description", "file")
    readonly_fields = ("size_bytes", "uploaded_at", "updated_at", "open_file")
    fields = ("title", "category", "file", "description", "size_bytes", "open_file", "uploaded_at", "updated_at")

    @admin.display(description="PDF preview")
    def open_file(self, obj):
        if not obj or not obj.pk:
            return "Save a PDF first."
        return format_html('<a href="{}" target="_blank" rel="noopener">Open securely ↗</a>', reverse("portfolio:private_document", args=[obj.pk]))


class SkillInline(admin.TabularInline):
    model = Skill
    extra = 1
    fields = ("name", "icon", "level", "aliases", "order")
    fields = ("name", "icon", "level", "aliases", "order")


@admin.register(SkillGroup)
class SkillGroupAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("label", "order")
    list_editable = ("order",)
    prepopulated_fields = {"slug": ("label",)}
    inlines = [SkillInline]


@admin.register(Education)
class EducationAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("credential", "institution", "start", "end", "order")
    list_editable = ("order",)
    fieldsets = ((None, {"fields": ("institution", "credential", "field", "start", "end", "ongoing", "summary", "result", "url", "document", "order")}),)


@admin.register(Certification)
class CertificationAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "provider", "start", "end", "ongoing", "visible", "order")
    list_editable = ("order",)


@admin.register(JourneyEntry)
class JourneyEntryAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("period", "title", "tag", "order")
    list_editable = ("order",)


@admin.register(ContactMessage)
class ContactMessageAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("name", "email", "opportunity", "created_at", "emailed", "state")
    list_editable = ("state",)
    list_filter = ("state", "opportunity", "emailed", "created_at")
    search_fields = ("name", "email", "subject", "company", "message")
    date_hierarchy = "created_at"
    readonly_fields = ("name", "email", "subject", "opportunity", "company", "message", "created_at", "ip", "emailed")

    def save_model(self, request, obj, form, change):
        obj.handled = obj.state != "unread"
        super().save_model(request, obj, form, change)


@admin.register(SiteSettings)
class SiteSettingsAdmin(AuditAdminMixin, admin.ModelAdmin):
    autocomplete_fields = ("profile_image", "default_social_image", "logo_image", "favicon_image")
    fieldsets = (
        ("Identity and homepage", {"fields": ("name", "short_name", "initials", "headline", "tagline",
                                                   "introduction", "biography", "roles", "projects_cta_label",
                                                   "projects_cta_href", "contact_cta_label", "contact_cta_href",
                                                   "profile_image")}),
        ("Availability and contact", {"fields": ("availability_open", "availability_label", "availability_detail",
                                                       "open_to_work", "location", "email", "phone", "show_phone", "timezone")}),
        ("Site metadata", {"fields": ("site_title", "site_description", "default_social_image", "footer_text",
                                             "copyright_text", "logo_image", "favicon_image", "resume_file",
                                             "ga4_measurement_id", "google_site_verification", "bing_site_verification")}),
        ("Appearance", {"fields": ("default_theme", "brand_color", "accent_color", "reduced_motion", "announcement_enabled", "announcement_text", "announcement_url")}),
        ("Maintenance", {"fields": ("maintenance_mode", "maintenance_message")}),
    )

    def has_add_permission(self, request):
        return not SiteSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(ProjectImage)
class ProjectImageAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("project", "asset", "alt_text", "order")
    list_filter = ("project",)
    autocomplete_fields = ("project", "asset")


@admin.register(SocialLink)
class SocialLinkAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("label", "handle", "url", "primary", "visible", "order")
    list_editable = ("primary", "visible", "order")
    search_fields = ("label", "handle", "url")


@admin.register(CareerOpportunity)
class CareerOpportunityAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "visible", "order")
    list_editable = ("visible", "order")
    search_fields = ("title", "description", "evidence")


@admin.register(PortfolioPillar)
class PortfolioPillarAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "visible", "order")
    list_editable = ("visible", "order")


@admin.register(ProfileLanguage)
class ProfileLanguageAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("name", "level", "visible", "order")
    list_editable = ("visible", "order")


@admin.register(ProfileInterest)
class ProfileInterestAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("label", "visible", "order")
    list_editable = ("visible", "order")


@admin.register(LearningTopic)
class LearningTopicAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "visible", "order")
    list_editable = ("visible", "order")


@admin.register(Experience)
class ExperienceAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("role", "company", "start_date", "end_date", "visible", "order")
    list_editable = ("visible", "order")
    search_fields = ("company", "role", "summary")
    date_hierarchy = "start_date"
    autocomplete_fields = ("logo", "project")
    fieldsets = ((None, {"fields": ("company", "role", "employment_type", "location", "start_date", "end_date", "ongoing", "summary", "responsibilities", "technologies", "repository_url", "project", "logo", "supporting_document", "visible", "order")}),)


@admin.register(NavigationItem)
class NavigationItemAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("label", "section_id", "custom_url", "is_contact_button", "visible", "order")
    list_editable = ("visible", "order")


@admin.register(PortfolioSection)
class PortfolioSectionAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("label", "section_id", "heading", "visible", "order")
    list_editable = ("visible", "order")
    search_fields = ("label", "section_id", "eyebrow", "heading", "description")
    list_per_page = 100

    class Media:
        css = {"all": ("css/admin-sortable.css",)}
        js = ("js/admin-sortable.js",)


@admin.register(PageSEO)
class PageSEOAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("page_key", "title", "noindex", "updated_at")
    list_editable = ("noindex",)
    search_fields = ("page_key", "title", "description")
    autocomplete_fields = ("social_image",)


@admin.register(Achievement)
class AchievementAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "issuer", "awarded_on", "visible", "order")
    list_editable = ("visible", "order")
    search_fields = ("title", "issuer", "description", "credential_id")
    fieldsets = ((None, {"fields": ("title", "issuer", "description", "awarded_on", "credential_id", "credential_url", "attachment", "visible", "order")}),)


@admin.register(BlogCategory)
class BlogCategoryAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("name", "slug", "order")
    prepopulated_fields = {"slug": ("name",)}
    search_fields = ("name", "description")


@admin.register(BlogTag)
class BlogTagAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("name", "slug", "order")
    prepopulated_fields = {"slug": ("name",)}
    search_fields = ("name",)


@admin.register(BlogPost)
class BlogPostAdmin(AuditAdminMixin, admin.ModelAdmin):
    list_display = ("title", "category", "status", "published_at", "preview_link", "updated_at")
    list_filter = ("status", "category", "tags", "noindex", "published_at")
    search_fields = ("title", "slug", "excerpt", "body")
    prepopulated_fields = {"slug": ("title",)}
    autocomplete_fields = ("cover",)
    filter_horizontal = ("tags",)
    date_hierarchy = "published_at"
    readonly_fields = ("created_at", "updated_at")
    fieldsets = ((None, {"fields": ("title", "slug", "excerpt", "body", "category", "tags", "cover")}),
                 ("Publishing", {"fields": ("status", "published_at", "noindex")}),
                 ("Search appearance", {"fields": ("seo_title", "seo_description", "canonical_url")}),
                 ("History", {"fields": ("created_at", "updated_at")}))

    @admin.display(description="Preview")
    def preview_link(self, obj):
        if not obj or not obj.pk:
            return "Save the article first to preview it."
        return format_html('<a href="{}?preview=1" target="_blank" rel="noopener">Open preview ↗</a>', obj.get_absolute_url())

    def save_model(self, request, obj, form, change):
        if obj.status == "published" and not obj.published_at:
            from django.utils import timezone
            obj.published_at = timezone.now()
        super().save_model(request, obj, form, change)


@admin.register(AdminLoginEvent)
class AdminLoginEventAdmin(admin.ModelAdmin):
    list_display = ("created_at", "user", "outcome", "ip_address", "email_fingerprint")
    list_filter = ("outcome", "created_at")
    readonly_fields = tuple(field.name for field in AdminLoginEvent._meta.fields)

    def has_add_permission(self, request):
        return False

    def has_view_permission(self, request, obj=None):
        return owner_only(request.user)

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AdminSecurity)
class AdminSecurityAdmin(admin.ModelAdmin):
    list_display = ("user", "must_change_password", "temporary_password_consumed", "otp_enabled", "updated_at")
    readonly_fields = tuple(field.name for field in AdminSecurity._meta.fields)

    def has_add_permission(self, request):
        return False

    def has_view_permission(self, request, obj=None):
        return owner_only(request.user)

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(CMSAuditLog)
class CMSAuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "user", "action", "model_name", "object_id", "ip_address")
    readonly_fields = tuple(field.name for field in CMSAuditLog._meta.fields)

    def has_add_permission(self, request):
        return False

    def has_view_permission(self, request, obj=None):
        return owner_only(request.user)

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(ContentRevision)
class ContentRevisionAdmin(admin.ModelAdmin):
    list_display = ("created_at", "model_name", "object_id", "version", "action", "user", "restore_link")
    list_filter = ("model_name", "action", "created_at")
    search_fields = ("model_name", "object_id", "user__email")
    date_hierarchy = "created_at"
    readonly_fields = tuple(field.name for field in ContentRevision._meta.fields)

    def get_urls(self):
        custom = [
            path("<int:revision_id>/restore/", self.admin_site.admin_view(self.restore_view),
                 name="portfolio_contentrevision_restore"),
        ]
        return custom + super().get_urls()

    @admin.display(description="Restore")
    def restore_link(self, obj):
        return format_html('<a href="{}">Review restore</a>', reverse(
            "admin:portfolio_contentrevision_restore", args=[obj.pk]))

    def restore_view(self, request, revision_id):
        if not owner_only(request.user):
            return HttpResponseForbidden("Not authorized.")
        revision = get_object_or_404(ContentRevision, pk=revision_id)
        try:
            model = apps.get_model(revision.model_name)
        except (LookupError, ValueError):
            model = None
        model_admin = admin.site._registry.get(model) if model else None
        if not model or not isinstance(model_admin, AuditAdminMixin):
            messages.error(request, "This revision belongs to content that cannot be restored here.")
            return redirect("admin:portfolio_contentrevision_changelist")

        snapshot = revision.after or revision.before
        if not snapshot:
            messages.error(request, "This revision has no restorable snapshot.")
            return redirect("admin:portfolio_contentrevision_changelist")

        if request.method == "POST":
            if request.POST.get("confirm") != "restore":
                return redirect("admin:portfolio_contentrevision_changelist")
            try:
                with transaction.atomic():
                    obj = model._default_manager.filter(pk=revision.object_id).first()
                    was_deleted = obj is None
                    before = AuditAdminMixin._snapshot(obj) if obj else {}
                    if obj is None:
                        obj = model()

                    skipped = []
                    for field in model._meta.concrete_fields:
                        key = field.name
                        if field.primary_key or key not in snapshot:
                            continue
                        value = snapshot[key]
                        if field.get_internal_type() == "FileField":
                            # Avoid restoring a path to an upload that may have been deleted.
                            skipped.append(key)
                            continue
                        if field.is_relation and value is not None:
                            related = field.remote_field.model
                            if not related._default_manager.filter(pk=value).exists():
                                skipped.append(key)
                                continue
                        setattr(obj, field.attname, value)
                    obj.full_clean()
                    obj.save()

                    version = (ContentRevision.objects.filter(
                        model_name=model._meta.label, object_id=str(obj.pk)
                    ).order_by("-version").values_list("version", flat=True).first() or 0) + 1
                    ContentRevision.objects.create(
                        user=request.user, model_name=model._meta.label, object_id=str(obj.pk),
                        version=version, action="updated", before=before,
                        after=AuditAdminMixin._snapshot(obj),
                    )
                    CMSAuditLog.objects.create(
                        user=request.user, action="restored", model_name=model._meta.label,
                        object_id=str(obj.pk),
                        summary=f"Restored from revision v{revision.version}" + (" (recreated)" if was_deleted else ""),
                        ip_address=self._request_ip(request),
                    )
                if skipped:
                    messages.warning(request, "Content restored. File fields and missing related records were left unchanged.")
                else:
                    messages.success(request, "Content restored and recorded as a new revision.")
                return redirect("admin:portfolio_contentrevision_changelist")
            except (ValidationError, IntegrityError):
                messages.error(request, "This snapshot conflicts with current content and could not be restored.")
                return redirect("admin:portfolio_contentrevision_changelist")

        context = {
            **self.admin_site.each_context(request),
            "opts": self.model._meta,
            "title": "Review content restore",
            "revision": revision,
            "model_label": model._meta.verbose_name,
            "snapshot_json": json.dumps(snapshot, cls=DjangoJSONEncoder, indent=2, ensure_ascii=False),
            "cancel_url": reverse("admin:portfolio_contentrevision_changelist"),
        }
        return render(request, "admin/portfolio/contentrevision/restore.html", context)

    @staticmethod
    def _request_ip(request):
        value = request.META.get("REMOTE_ADDR", "")
        try:
            return str(ip_address(value)) if value else None
        except ValueError:
            return None

    def has_add_permission(self, request):
        return False

    def has_view_permission(self, request, obj=None):
        return owner_only(request.user)

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


admin.site.unregister(User)


@admin.register(User)
class OwnerAccountAdmin(UserAdmin):
    """No UI path may create another staff account or edit the owner identity."""

    list_display = ("username", "email", "is_active", "last_login")
    readonly_fields = ("username", "email", "is_staff", "is_superuser", "last_login", "date_joined", "password")
    fieldsets = ((None, {"fields": ("username", "email", "password", "is_staff", "is_superuser", "is_active",
                                     "last_login", "date_joined")}),)

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

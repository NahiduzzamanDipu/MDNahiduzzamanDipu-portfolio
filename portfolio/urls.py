from django.urls import path

from . import views
from . import admin_auth, cms_views, media_views

app_name = "portfolio"

urlpatterns = [
    path("admin/login", admin_auth.login_view, name="cms_login_no_slash"),
    path("admin/login/", admin_auth.login_view, name="cms_login_short"),
    path("admin/", cms_views.dashboard, name="cms_dashboard_short"),
    path("admin/<slug:module>/", cms_views.admin_shortcut, name="cms_shortcut"),
    path("admin-panel/login/", admin_auth.login_view, name="cms_login"),
    path("admin-panel/verify/", admin_auth.verify_view, name="cms_verify"),
    path("admin-panel/resend/", admin_auth.resend_view, name="cms_resend"),
    path("admin-panel/logout/", admin_auth.logout_view, name="cms_logout"),
    path("admin-panel/security/password/", admin_auth.password_change_view, name="cms_password_change"),
    path("admin-panel/security/logout-all/", admin_auth.logout_all_view, name="cms_logout_all"),
    path("admin-panel/", cms_views.dashboard, name="cms_dashboard"),
    path("admin-panel/publish/", cms_views.publish_site, name="cms_publish"),
    path("github/", views.github_stars, name="github"),
    path("freelancing/", views.freelancing, name="freelancing"),
    path("freelancing/admin/", views.freelancing_admin, name="freelancing_admin"),
    path("freelancing/catalog.json", views.freelancing_catalog, name="freelancing_catalog"),
    path("blog/", views.blog_index, name="blog"),
    path("blog/<slug:slug>/", views.blog_post, name="blog_post"),
    path("media/file/<int:asset_id>/", media_views.asset_file, name="media_file"),
    path("admin-panel/media/<int:asset_id>/", media_views.private_asset_file, name="private_media_file"),
    path("admin-panel/documents/<int:document_id>/", media_views.private_document, name="private_document"),
    path("media/<slug:slug>/", media_views.seo_image, name="seo_image"),
    path("resume.pdf", media_views.resume_download, name="resume_download"),
    path("", views.home, name="home"),
    path("work/<slug:slug>/", views.project_detail, name="project"),
    path("contact/", views.contact, name="contact"),
    path("api/contact", views.contact, name="api_contact_no_slash"),
    path("api/contact/", views.contact, name="api_contact"),
    path("api/ask/", views.ask, name="ask"),
    path("api/ask/reset/", views.ask_reset, name="ask_reset"),
    path("photos/", views.photo_gallery, name="photos"),
    path("image-sitemap.xml", views.image_sitemap, name="image_sitemap"),
    path("robots.txt", views.robots, name="robots"),
    path("favicon.ico", views.favicon),
]

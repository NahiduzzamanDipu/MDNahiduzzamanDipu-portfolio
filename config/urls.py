from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from portfolio import admin_auth, views

admin.site.site_header = "Portfolio — content studio"
admin.site.site_title = "Portfolio admin"
admin.site.index_title = "Edit everything the site shows"

urlpatterns = [
    path("studio/login/", admin_auth.login_view, name="studio_login"),
    path("studio/", admin.site.urls),
    path("sitemap.xml", views.sitemap_xml, name="sitemap"),
    path("healthz/", views.healthz, name="healthz"),
    path("", include("portfolio.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

handler404 = "portfolio.views.not_found"

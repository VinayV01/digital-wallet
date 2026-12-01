from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health(_request):
    return JsonResponse({"status": "ok", "service": "digital-wallet-api"})


urlpatterns = [
    path("", health),
    path("api/health/", health),
    path("django-admin/", admin.site.urls),
    path("api/", include("wallet.urls")),
]

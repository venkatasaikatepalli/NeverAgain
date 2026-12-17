"""
URL configuration for neveragain_backend project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path
from api import views

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/workspace/', views.workspace),
    path('api/decisions/evaluate/', views.evaluate_decision),
    path('api/decisions/', views.list_decisions),
    path('api/decisions/record/', views.record_decision),
    path('api/outcomes/record/', views.record_outcome),
    path('api/imports/csv/', views.stage_csv),
    path('api/status/', views.integration_status),
    path('api/reset/', views.reset_neveragain),
    path('api/test-suite/start/', views.start_test_suite),
    path('api/test-suite/next/', views.next_test_suite_step),
    path('api/test-suite/status/', views.test_suite_status),
    path('api/loading/status/', views.data_loading_status),
    path('api/loading/cycle/', views.load_billing_cycle),
    path('api/loading/cycle/full/', views.load_all_billing_cycles),
    path('api/test-suite/start/', views.start_test_suite),
    path('api/test-suite/next/', views.next_test_suite_step),
    path('api/test-suite/status/', views.test_suite_status),
    path('api/clients/', views.list_clients),
    path('api/clients/onboard/', views.onboard_client),
    path('api/transactions/import/', views.import_transactions),
]

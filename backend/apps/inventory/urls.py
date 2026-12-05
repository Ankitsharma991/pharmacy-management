from rest_framework.routers import DefaultRouter

from .views import InventoryViewSet, StockMovementViewSet

router = DefaultRouter()
# Registered first so "movements" isn't captured as an inventory id.
router.register("inventory/movements", StockMovementViewSet, basename="stock-movement")
router.register("inventory", InventoryViewSet, basename="inventory")

urlpatterns = router.urls

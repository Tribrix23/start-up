from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

from . import Client, GatewayError


def list_view(table, *, fields, authorize, limit=25, database_id=None, collection_id=None):
    columns = tuple(fields)
    if isinstance(fields, str) or not columns or not callable(authorize):
        raise ValueError("Supply an explicit field list and authorization function")

    @never_cache
    @require_GET
    def view(request):
        if authorize(request) is not True:
            return JsonResponse({"error": "Forbidden"}, status=403)
        try:
            rows = Client.from_env().select(table, limit=limit, database_id=database_id,
                                            collection_id=collection_id)
            return JsonResponse([{k: row[k] for k in columns if k in row} for row in rows], safe=False)
        except (GatewayError, KeyError, TypeError, ValueError):
            return JsonResponse({"error": "Resource unavailable"}, status=502)

    return view

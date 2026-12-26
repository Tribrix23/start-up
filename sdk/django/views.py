from pollybase_django.views import list_view

items = list_view("item", fields=("id", "name"),
                  authorize=lambda request: request.user.is_active and request.user.is_staff)

# pollybase-django

Install locally with `python -m pip install ./sdk/django`. Set POLLYBASE_URL and POLLYBASE_API_KEY in the server environment. Use `from pollybase_django import Client` and `db = Client.from_env()` for tables(), databases(), collections(), select(), query() and insert().

Copy views.py into your application and add `path("api/items", views.items)` to urlpatterns. The example requires Django's authentication middleware and active staff access. Supply a verified session check for mobile requests. Customize the table and returned fields. Each authorized caller can read every selected row. Implement tenant filtering separately. Use a read-only key for reads. Never accept arbitrary SQL from a user.

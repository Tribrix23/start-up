"""Server-side client for cluster discovery, reads, and inserts."""
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class GatewayError(Exception):
    def __init__(self, status):
        self.status = status
        super().__init__(f"Pollybase request failed ({status})")


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Client:
    def __init__(self, endpoint, key, timeout=22):
        url = urlsplit(endpoint)
        local = url.hostname in {"localhost", "127.0.0.1", "::1"}
        if (not url.hostname or url.username is not None or url.password is not None
                or url.query or url.fragment or not (url.scheme == "https" or (local and url.scheme == "http"))):
            raise ValueError("Provide an HTTPS cluster endpoint")
        if not key or not all(33 <= ord(c) <= 126 for c in key):
            raise ValueError("Invalid cluster key")
        self._url = endpoint.rstrip("/")
        self._key = key
        self._timeout = timeout
        self._http = build_opener(_NoRedirect())

    @classmethod
    def from_env(cls):
        return cls(os.environ["POLLYBASE_URL"], os.environ["POLLYBASE_API_KEY"])

    def _call(self, path, body=None, idempotency_key=None):
        headers = {"Authorization": "Bearer " + self._key, "Accept": "application/json"}
        if body is not None:
            headers["Content-Type"] = "application/json"
        if idempotency_key is not None:
            if not 8 <= len(idempotency_key) <= 128 or not all(33 <= ord(c) <= 126 for c in idempotency_key):
                raise ValueError("Invalid idempotency key")
            headers["Idempotency-Key"] = idempotency_key
        payload = None if body is None else json.dumps(body, allow_nan=False).encode()
        request = Request(self._url + "/v1/" + path, data=payload, headers=headers)
        try:
            with self._http.open(request, timeout=self._timeout) as response:
                data = json.load(response)
                if not isinstance(data, dict):
                    raise GatewayError(502)
                return data
        except HTTPError as error:
            error.close()
            raise GatewayError(error.code) from None
        except (URLError, OSError, ValueError):
            raise GatewayError(502) from None

    def tables(self):
        return self._call("tables")["tables"]

    def databases(self):
        return self._call("databases")["databases"]

    def collections(self):
        return self._call("collections")["collections"]

    @staticmethod
    def _rows(data):
        if "records" in data:
            return [record["document"] for record in data["records"]]
        names = [c["name"] for c in data["table"]["columns"]]
        if len(set(names)) != len(names):
            raise GatewayError(502)
        return [dict(zip(names, row, strict=True)) for row in data["rows"]]

    def query(self, database_id, sql, *, consistency="auto"):
        return self._rows(self._call("query", {"databaseId": database_id, "sql": sql,
                                               "consistency": consistency}))

    @staticmethod
    def _target(table, database_id, collection_id):
        if database_id is not None and collection_id is not None:
            raise ValueError("Choose one target")
        target = {"table": table}
        if database_id is not None:
            target["databaseId"] = database_id
        if collection_id is not None:
            target["collectionId"] = collection_id
        return target

    def select(self, table, *, limit=25, database_id=None, collection_id=None, consistency="auto"):
        if type(limit) is not int or not 1 <= limit <= 100:
            raise ValueError("Choose a limit from 1 to 100")
        target = self._target(table, database_id, collection_id)
        return self._rows(self._call("select", {**target, "limit": limit, "consistency": consistency}))

    def insert(self, table, row, *, database_id=None, collection_id=None, idempotency_key=None):
        target = self._target(table, database_id, collection_id)
        return self._call("insert", {**target, "row": row}, idempotency_key)


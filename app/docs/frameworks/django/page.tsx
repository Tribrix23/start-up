import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "django")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "setup",
          title: "Prepare a staff endpoint",
          body: (
            <>
              <p>
                Suppose your staff dashboard needs the latest available list of demo notes. Every active
                staff member can read this shared table. The public site and ordinary signed-in users should
                have no access to it.
              </p>
              <p>
                Install the supplied Django package in the virtual environment that runs your project. Use
                Python 3.10 or newer with Django 4.2 or newer. Adjust the path to the folder containing{" "}
                <code>pyproject.toml</code>.
              </p>
              <CodeSample language="sh" label="Project terminal">{`python -m pip install ../sdk/django
python manage.py check`}</CodeSample>
              <p>
                Use the <Link href="/docs/sdks/python#client">Python discovery example</Link> to confirm
                your server environment has a read key, cluster URL and the correct database. Set{" "}
                <code>NOTES_DATABASE_ID</code> to the ID of the test database holding{" "}
                <code>demo_notes</code>.
              </p>
            </>
          ),
        },
        {
          id: "view",
          title: "Authorize the request",
          body: (
            <>
              <p>
                Enable Django’s session and authentication middleware so the view can read{" "}
                <code>request.user</code>. In this example the Django app is named <code>notes</code>. The
                helper checks authorization before reading the table.
              </p>
              <CodeSample language="python" label="notes/views.py">{`import os
from pollybase_django.views import list_view

def can_read_notes(request):
    user = request.user
    return user.is_authenticated and user.is_active and user.is_staff

notes = list_view(
    "demo_notes",
    database_id=os.environ["NOTES_DATABASE_ID"],
    fields=("id", "title"),
    limit=25,
    authorize=can_read_notes,
)`}</CodeSample>
              <Demo scene="staff" />
              <Tip>
                Staff access is a deliberate choice for this shared example. For private notes, enforce
                ownership on the server. The field list only controls which columns reach the caller.
              </Tip>
            </>
          ),
        },
        {
          id: "url",
          title: "Register the route",
          body: (
            <>
              <p>
                Add the following path to your project URL configuration, keeping your existing routes. The
                example uses the exact path that the browser client builds for the resource{" "}
                <code>notes</code>.
              </p>
              <CodeSample language="python" label="Project urls.py">{`from django.urls import path
from notes.views import notes

urlpatterns = [
    path("api/notes", notes, name="notes-list"),
]`}</CodeSample>
              <p>
                Open <code>/api/notes</code> while signed in as staff. Expect an array of note objects.
                Avoid a redirect to a trailing slash or an HTML login page. The browser client expects a
                direct JSON response from this URL.
              </p>
            </>
          ),
        },
        {
          id: "test",
          title: "Test without a cluster",
          body: (
            <>
              <p>
                Use Django’s request factory and a mock at the point where the helper creates a client. Set
                the example database ID in the test process before Django imports your views. No real
                gateway key is needed for these tests.
              </p>
              <CodeSample language="python" label="notes/tests.py">{`from types import SimpleNamespace
from unittest.mock import patch
from django.test import RequestFactory, SimpleTestCase
from .views import notes

class NotesTests(SimpleTestCase):
    def request(self, staff):
        request = RequestFactory().get("/api/notes")
        request.user = SimpleNamespace(
            is_authenticated=True, is_active=True, is_staff=staff,
        )
        return request

    @patch("pollybase_django.views.Client.from_env")
    def test_member_is_denied(self, client):
        response = notes(self.request(False))
        self.assertEqual(response.status_code, 403)
        client.assert_not_called()

    @patch("pollybase_django.views.Client.from_env")
    def test_staff_fields(self, client):
        client.return_value.select.return_value = [
            {"id": "n1", "title": "Buy tea", "internal": "private"}
        ]
        response = notes(self.request(True))
        self.assertEqual(response.status_code, 200)
        self.assertJSONEqual(
            response.content.decode(),
            [{"id": "n1", "title": "Buy tea"}],
        )`}</CodeSample>
              <p>
                Run <code>python manage.py test notes</code>. The first test verifies that a denied read
                never reaches the gateway client. The second checks that an extra database column stays out
                of the response.
              </p>
            </>
          ),
        },
        {
          id: "connect",
          title: "Connect the frontend",
          body: (
            <>
              <p>
                Use the same-origin client in the <Link href="/docs/frameworks/react">React</Link> or{" "}
                <Link href="/docs/frameworks/vue">Vue</Link> guide. Requests from a browser with a Django
                session can use the cookie. For native apps, add bearer-token validation before relying on{" "}
                <code>request.user</code>.
              </p>
              <p>
                If staff requests return 502, run discovery with the server’s settings and verify the table
                ID and permissions. The helper deliberately gives the browser a generic error.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

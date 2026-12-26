import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("python");
export default function Page() {
  return (
    <SdkGuide
      topic="python"
      examples={[
        {
          label: "Staff read",
          steps: [
            ["user", "Staff user"],
            ["verify", "Django view"],
            ["rows", "Notes"],
          ],
          result: "200 · id and title",
          caption:
            "The example view checks staff access and returns only the named fields from each readable row.",
        },
        {
          label: "Denied",
          steps: [
            ["user", "Guest"],
            ["verify", "Django view"],
            ["alert", "Forbidden"],
          ],
          result: "403 · No gateway call",
          caption: "The authorization check stops the request before Django creates a gateway client.",
        },
        {
          label: "Gateway error",
          steps: [
            ["server", "View"],
            ["table", "Gateway"],
            ["alert", "Unavailable"],
          ],
          result: "502 · Resource unavailable",
          caption:
            "The list helper hides gateway details from the caller. Check server configuration and permissions separately.",
        },
      ]}
      sections={[
        {
          id: "client",
          title: "Connect from Python",
          body: (
            <>
              <p>
                The supplied <code>pollybase-django</code> package contains a Python client and a Django
                view helper. Use the client directly for a management command, or use the helper when you
                want to expose a short list to authorized staff.
              </p>
              <p>
                After <Link href="/docs/sdks/installation#python">installing the package</Link>, set the
                cluster URL and read key in the Python process environment. Run the following file with{" "}
                <code>python inspect_notes.py</code> from your virtual environment.
              </p>
              <CodeSample language="python" label="inspect_notes.py">{`from pollybase_django import Client

db = Client.from_env()
for connection in db.databases():
    print(connection["name"], connection["id"])

print(db.tables())`}</CodeSample>
              <p>
                Find the database containing <code>demo_notes</code>. Set <code>NOTES_DATABASE_ID</code> to
                that database ID for the examples below. This extra variable gives the application an
                explicit destination.
              </p>
            </>
          ),
        },
        {
          id: "select",
          title: "Read a small list",
          body: (
            <>
              <p>
                Use <code>select</code> for a bounded read. Python returns a list of dictionaries. You can
                inspect the keys directly without unpacking a separate rows property.
              </p>
              <CodeSample language="python" label="notes.py">{`import os
from pollybase_django import Client, GatewayError

db = Client.from_env()
try:
    notes = db.select(
        "demo_notes",
        database_id=os.environ["NOTES_DATABASE_ID"],
        limit=10,
    )
except GatewayError as error:
    raise SystemExit(f"Gateway status {error.status}") from None

for note in notes:
    print(note["id"], note.get("title") or "Untitled")`}</CodeSample>
              <p>
                The limit defaults to 25 and accepts 1 through 100. For a sharded collection, pass{" "}
                <code>collection_id</code> in place of <code>database_id</code>. This client is synchronous,
                so a request occupies its calling thread while it waits.
              </p>
            </>
          ),
        },
        {
          id: "django",
          title: "Build a staff view",
          body: (
            <>
              <p>
                Suppose every active staff member may read all demo notes. Add this view to a Django app
                with authentication middleware configured. The helper requires an explicit field list and a
                function that returns <code>True</code> to grant access.
              </p>
              <CodeSample language="python" label="views.py">{`import os
from pollybase_django.views import list_view

notes = list_view(
    "demo_notes",
    fields=("id", "title"),
    database_id=os.environ["NOTES_DATABASE_ID"],
    authorize=lambda request: (
        request.user.is_active and request.user.is_staff
    ),
    limit=25,
)`}</CodeSample>
              <p>
                Register the view in the app’s URL configuration. This path assumes the app’s URLs are
                included at the site root.
              </p>
              <CodeSample language="python" label="urls.py">{`from django.urls import path
from .views import notes

urlpatterns = [path("api/notes", notes, name="notes")]`}</CodeSample>
              <Tip>
                The field list controls which columns reach the caller. It does not restrict rows by owner.
                For private notes, use a route that enforces the signed-in user’s row permissions before
                returning any records.
              </Tip>
            </>
          ),
        },
        {
          id: "test",
          title: "Check who can read",
          body: (
            <>
              <ol>
                <li>
                  Request <code>/api/notes</code> as a signed-in staff member. Expect an array of objects
                  containing the allowed fields.
                </li>
                <li>
                  Repeat as a signed-out user. Expect <code>403</code>. The helper checks access before
                  reading the table.
                </li>
                <li>
                  Send a method other than GET to this read-only view in a test environment. The method
                  check rejects it with <code>405</code>.
                </li>
              </ol>
              <p>
                The example relies on Django’s authenticated user. For{" "}
                <Link href="/docs/sdks/overview#request">mobile sessions</Link>, your server must also
                validate bearer tokens and associate them with users. A token in a header alone will not
                sign someone into Django.
              </p>
            </>
          ),
        },
        {
          id: "failures",
          title: "Diagnose a failed read",
          body: (
            <>
              <p>
                A missing environment variable can raise <code>KeyError</code> during setup. A direct
                gateway call can raise <code>GatewayError</code> with a status. The list view maps gateway
                and several configuration or response errors to a generic <code>502</code>.
              </p>
              <p>
                Run the discovery script in the same server environment to separate a connection problem
                from a view problem. If discovery works, verify the selected database ID, table name and
                returned fields.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

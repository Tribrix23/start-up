import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("kotlin");
export default function Page() {
  return (
    <SdkGuide
      topic="kotlin"
      examples={[
        {
          label: "Load notes",
          steps: [
            ["app", "Android"],
            ["clock", "IO thread"],
            ["rows", "Notes"],
          ],
          result: "JSONArray · 2 notes",
          caption:
            "The network request runs on a background thread. Android keeps drawing the list while it waits.",
        },
        {
          label: "Empty list",
          steps: [
            ["app", "Android"],
            ["server", "App API"],
            ["ok", "No notes"],
          ],
          result: "200 · []",
          caption:
            "An empty array is a successful read. Replace the loading state with an invitation to add a note.",
        },
        {
          label: "Expired token",
          steps: [
            ["key", "Session"],
            ["verify", "App API"],
            ["alert", "Sign in"],
          ],
          result: "PollybaseException · 401",
          caption:
            "Your application server rejected the session. Obtain a fresh session before requesting notes again.",
        },
      ]}
      sections={[
        {
          id: "setup",
          title: "Add the Android module",
          body: (
            <>
              <p>
                The Kotlin library is an Android Gradle module that uses <code>org.json</code>. The parent
                project supplies the Android library and Kotlin Android plugins. The module uses compile SDK
                35 and a minimum SDK of 23. The supplied setup targets Android Gradle Plugin 8.x.
              </p>
              <p>
                With <code>sdk/kotlin</code> beside your Android project, add the module to your settings.
                Adjust the folder so Gradle can find the library’s build file.
              </p>
              <CodeSample language="kotlin" label="settings.gradle.kts">{`include(":pollybase")
project(":pollybase").projectDir = file("../sdk/kotlin")`}</CodeSample>
              <p>
                Add the dependency to the application module and sync the project. The library declares the
                Android internet permission. Check the merged manifest if the app cannot reach the network.
              </p>
              <CodeSample language="kotlin" label="app/build.gradle.kts">{`dependencies {
    implementation(project(":pollybase"))
}`}</CodeSample>
            </>
          ),
        },
        {
          id: "request",
          title: "Set up the request",
          body: (
            <>
              <p>
                Use an HTTPS origin such as <code>https://app.example.com</code>. When you call{" "}
                <code>get(&quot;notes&quot;)</code>, the library adds <code>/api/notes</code>. Your server
                must accept bearer sessions and return the{" "}
                <Link href="/docs/sdks/overview#response">notes array</Link>.
              </p>
              <p>
                The token callback runs synchronously for every request. Pass a function that returns the
                current user’s application token. If your authentication system refreshes tokens
                asynchronously, finish that step before calling the client.
              </p>
              <Tip>
                Keep the cluster key in the server’s environment. The Android app only needs a user session
                and your application’s address.
              </Tip>
            </>
          ),
        },
        {
          id: "background",
          title: "Load on a worker thread",
          body: (
            <>
              <p>
                The network methods block the calling thread. This example assumes your app already uses
                Kotlin coroutines. Call the suspend function from a screen or view model scope. The IO
                dispatcher runs the blocking work away from the UI.
              </p>
              <CodeSample language="kotlin" label="Notes.kt">{`import com.pollybase.sdk.Pollybase
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONException

data class Note(val id: String, val title: String?)

suspend fun loadNotes(
    origin: String,
    sessionToken: () -> String
): List<Note> = withContext(Dispatchers.IO) {
    val api = Pollybase(origin, sessionToken)
    val rows = api.get("notes") as? JSONArray
        ?: throw JSONException("Expected a notes array")

    List(rows.length()) { index ->
        val row = rows.getJSONObject(index)
        val title = if (row.isNull("title")) null
                    else row.getString("title")
        Note(row.getString("id"), title)
    }
}`}</CodeSample>
              <p>
                A missing title becomes null. Show a local fallback such as <code>Untitled</code> and keep
                the ID for navigation. A parsing error means the app needs to check the response shape
                before it can display notes.
              </p>
            </>
          ),
        },
        {
          id: "queries",
          title: "Pass search parameters",
          body: (
            <>
              <p>
                If your route implements search, pass query values as a map on the worker thread. Replace
                the call to <code>api.get(&quot;notes&quot;)</code> above with this expression. The client
                encodes the spaces for you.
              </p>
              <CodeSample
                language="kotlin"
                label="Search request"
              >{`api.get("notes", mapOf("q" to "buy tea"))`}</CodeSample>
              <p>
                The application route decides how to handle <code>q</code>. For a search box, ignore results
                for an older query when a newer one has completed. This prevents a slow response from
                replacing the user’s current results.
              </p>
            </>
          ),
        },
        {
          id: "errors",
          title: "Keep the screen usable",
          body: (
            <>
              <p>
                Catch <code>PollybaseException</code> before a general <code>IOException</code> because the
                HTTP exception is a subclass. Check its <code>status</code> to distinguish a session issue
                from a temporary server failure.
              </p>
              <p>
                Keep the last successful list visible during a refresh. If the phone loses its connection,
                offer a retry for that read. Clear user-specific data on sign-out. For uncertain writes,
                follow <Link href="/docs/sdks/error-handling">Error handling</Link> before submitting again.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

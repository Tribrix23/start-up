import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "kotlin")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "setup",
          title: "Prepare the Android app",
          body: (
            <>
              <p>
                Start with a Jetpack Compose project using Material 3, Kotlin coroutines, lifecycle
                ViewModel support and <code>lifecycle-runtime-compose</code>. Include the local Pollybase
                Android module and copy <Link href="/docs/sdks/kotlin#background">Notes.kt</Link> from the
                Kotlin guide into the same package as this screen.
              </p>
              <p>
                The helper returns a list of notes with string IDs and nullable titles. It takes your
                application’s HTTPS origin and a function that reads the signed-in user’s current token.
                Check the device can reach the application server before debugging Compose.
              </p>
            </>
          ),
        },
        {
          id: "threads",
          title: "Keep the UI responsive",
          body: (
            <>
              <p>
                The SDK performs blocking network calls. Starting a coroutine on the main dispatcher alone
                would still leave those calls on the UI thread. The Kotlin helper wraps the request and JSON
                parsing in <code>withContext(Dispatchers.IO)</code>.
              </p>
              <Demo scene="threads" />
              <p>
                Once the helper returns, the ViewModel can update the state on the main dispatcher. If the
                screen is permanently removed, the ViewModel scope is cancelled. A blocking network
                operation can still take time to finish, so keep cancellation separate from a genuine error.
              </p>
            </>
          ),
        },
        {
          id: "state",
          title: "Keep state across rotation",
          body: (
            <>
              <p>
                Create one ViewModel for the signed-in screen. Supply its origin and token reader through
                your dependency injection setup or ViewModel factory. The in-flight guard prevents repeated
                taps from launching overlapping reads.
              </p>
              <CodeSample language="kotlin" label="NotesViewModel.kt">{`import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class NotesState(
    val rows: List<Note> = emptyList(),
    val busy: Boolean = true,
    val failed: Boolean = false
)

class NotesViewModel(
    private val origin: String,
    private val token: () -> String
) : ViewModel() {
    private val state = MutableStateFlow(NotesState())
    val ui = state.asStateFlow()

    init { fetch() }

    fun refresh() {
        if (!state.value.busy) fetch()
    }

    private fun fetch() {
        state.value = state.value.copy(busy = true, failed = false)
        viewModelScope.launch {
            try {
                state.value = NotesState(loadNotes(origin, token), false)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                state.value = state.value.copy(busy = false, failed = true)
            }
        }
    }
}`}</CodeSample>
            </>
          ),
        },
        {
          id: "screen",
          title: "Draw the list",
          body: (
            <>
              <p>
                Collect the state while the screen is active. A small progress bar leaves the previous rows
                visible during a refresh. A retry leaves the same ViewModel in place.
              </p>
              <CodeSample
                language="kotlin"
                label="NotesScreen.kt"
              >{`import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle

@Composable
fun NotesScreen(model: NotesViewModel) {
    val state by model.ui.collectAsStateWithLifecycle()
    Column {
        Button(onClick = model::refresh, enabled = !state.busy) {
            Text(if (state.failed) "Retry" else "Refresh")
        }
        if (state.busy) LinearProgressIndicator()
        if (state.failed) Text("Could not load notes.")
        if (!state.busy && !state.failed && state.rows.isEmpty()) {
            Text("No notes yet.")
        }
        LazyColumn {
            items(state.rows, key = { it.id }) { note ->
                Text(note.title ?: "Untitled")
            }
        }
    }
}`}</CodeSample>
              <Tip>
                Scope the ViewModel to an authenticated navigation entry. Remove that entry on sign-out so
                the next account cannot inherit a previous list.
              </Tip>
            </>
          ),
        },
        {
          id: "verify",
          title: "Test the lifecycle",
          body: (
            <>
              <p>
                Rotate during the first read. The same ViewModel should keep the active request through the
                configuration change. After a successful load, go offline and tap Refresh. Confirm the old
                rows stay visible and Retry appears.
              </p>
              <p>
                For production, handle a rejected session separately from a dropped connection. The{" "}
                <Link href="/docs/sdks/kotlin#errors">Kotlin exception guide</Link> explains which HTTP
                status to check.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "swift")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "model",
          title: "Prepare the Swift package",
          body: (
            <>
              <p>
                Link the supplied local Swift package to your iOS 15 or newer target. Follow the{" "}
                <Link href="/docs/sdks/swift">Swift guide</Link> to add <code>Note.swift</code> and{" "}
                <code>NotesAPI.swift</code>. Replace the example app host with the final HTTPS address for
                your backend.
              </p>
              <p>
                First run the local decoding check. The notes screen expects a JSON array. Each note must
                have a string ID. The display title falls back to Untitled if the server returns a null
                title.
              </p>
            </>
          ),
        },
        {
          id: "session",
          title: "Use a signed-in client",
          body: (
            <>
              <p>
                Create the API object after signing in. Give it a callback that can return the current
                application token on demand. This lets your authentication layer renew a session without
                putting the cluster key in your app.
              </p>
              <CodeSample language="swift" label="Signed-in screen factory">{`import SwiftUI

@MainActor
func makeNotesScreen(
    token: @escaping () async throws -> String
) throws -> NotesScreen {
    let api = try NotesAPI(token: token)
    return NotesScreen(api: api)
}`}</CodeSample>
              <Tip>
                Handle an invalid origin as a setup error before showing the screen. When the user signs
                out, remove the signed-in view hierarchy so the next account starts with an empty list.
              </Tip>
            </>
          ),
        },
        {
          id: "view",
          title: "Load with SwiftUI",
          body: (
            <>
              <p>
                The view starts a task when it appears. The first request shows a progress indicator. A
                later refresh leaves the current list in place and replaces it only after a successful read.
              </p>
              <CodeSample language="swift" label="NotesScreen.swift">{`import SwiftUI
import Foundation
import Pollybase

struct NotesScreen: View {
    let api: NotesAPI
    @State private var rows: [Note]?
    @State private var message: String?
    @State private var busy = false

    var body: some View {
        List {
            if let message = message {
                Text(message)
                Button("Retry") { Task { await refresh() } }
                    .disabled(busy)
            }
            if let rows = rows {
                if rows.isEmpty { Text("No notes yet.") }
                ForEach(rows) { note in Text(note.displayTitle) }
            } else if message == nil {
                ProgressView("Loading notes")
            }
        }
        .navigationTitle("Notes")
        .task { if rows == nil { await refresh() } }
        .refreshable { await refresh() }
    }

    @MainActor
    private func refresh() async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        message = nil
        do {
            let next = try await api.load()
            try Task.checkCancellation()
            rows = next
        } catch is CancellationError {
            return
        } catch let error as URLError where error.code == .cancelled {
            return
        } catch PollybaseError.http(401) {
            rows = nil
            message = "Sign in again to see notes."
        } catch {
            message = "Could not refresh notes."
        }
    }
}`}</CodeSample>
              <p>
                The optional array distinguishes a pending first request from a successful empty result. The
                busy flag prevents two refreshes from racing. Checking cancellation before assignment stops
                a cancelled load from replacing newer state.
              </p>
            </>
          ),
        },
        {
          id: "refresh",
          title: "Test pull to refresh",
          body: (
            <>
              <p>
                Start with two known notes. Add a third in your test workspace and pull down on the list.
                SwiftUI waits for the asynchronous action to finish. The app can keep the existing notes
                visible until the new array is ready.
              </p>
              <Demo scene="ios" />
              <p>
                Repeat the gesture with the device offline. Confirm the last successful list remains
                visible. For an expired session, route the user through your sign-in flow before retrying.
                Check the <Link href="/docs/sdks/swift#failure">Swift error types</Link> if the response
                arrives but decoding fails.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

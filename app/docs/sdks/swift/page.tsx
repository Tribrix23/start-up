import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("swift");
export default function Page() {
  return (
    <SdkGuide
      topic="swift"
      examples={[
        {
          label: "Decode",
          steps: [
            ["server", "App API"],
            ["json", "JSON array"],
            ["rows", "[Note]"],
          ],
          result: "2 decoded notes",
          caption:
            "Swift uses the requested return type to decode the array. Each object needs a string ID.",
        },
        {
          label: "Null title",
          steps: [
            ["json", "title = null"],
            ["code", "String?"],
            ["ok", "Untitled"],
          ],
          result: 'note.title ?? "Untitled"',
          caption:
            "An optional title can be nil. Choose a display value while keeping the original data intact.",
        },
        {
          label: "Missing ID",
          steps: [
            ["json", "No id"],
            ["code", "Decodable"],
            ["alert", "Key missing"],
          ],
          result: "DecodingError.keyNotFound",
          caption:
            "An item without a required ID prevents decoding the array. Check the response fields before retrying.",
        },
      ]}
      sections={[
        {
          id: "package",
          title: "Link the Swift package",
          body: (
            <>
              <p>
                In Xcode, add the local package from the supplied <code>sdk/swift</code> directory. Choose
                the folder containing <code>Package.swift</code> and link the <code>Pollybase</code> library
                product to the app target. The package uses Swift tools 5.7 and declares iOS 15 and macOS 12
                as its minimum platforms.
              </p>
              <p>
                Build the target with <code>import Pollybase</code>. If Xcode cannot find the module, check
                the target’s linked products and the local package path before investigating the network.
              </p>
            </>
          ),
        },
        {
          id: "model",
          title: "Describe a note",
          body: (
            <>
              <p>
                Start with the <Link href="/docs/sdks/overview#response">example response</Link>. The top
                level is an array. A note needs an ID even when it has no title. Swift can express both
                rules directly in a model.
              </p>
              <CodeSample language="swift" label="Note.swift">{`struct Note: Decodable, Identifiable {
    let id: String
    let title: String?

    var displayTitle: String {
        title ?? "Untitled"
    }
}`}</CodeSample>
              <p>
                Compare a null title and a missing ID in the diagram. A null or absent title becomes{" "}
                <code>nil</code>. A missing required ID throws a decoding error. If your server emits
                numeric IDs, update the model or agree on a string format at the server boundary.
              </p>
            </>
          ),
        },
        {
          id: "client",
          title: "Create the client",
          body: (
            <>
              <p>
                Pass your HTTPS application origin and a function that can retrieve a valid session token.
                The client awaits the function each time it builds a request. Replace the example host with
                the server that implements your notes route.
              </p>
              <CodeSample language="swift" label="NotesAPI.swift">{`import Foundation
import Pollybase

struct NotesAPI {
    private let client: PollybaseClient

    init(token: @escaping () async throws -> String) throws {
        guard let url = URL(string: "https://app.example.com") else {
            throw PollybaseError.invalidOrigin
        }
        client = try PollybaseClient(origin: url, token: token)
    }

    func load() async throws -> [Note] {
        try await client.get("notes")
    }
}`}</CodeSample>
              <p>
                The return type <code>[Note]</code> tells the client what to decode. It sends a GET to{" "}
                <code>/api/notes</code>. The session uses a bearer token and does not rely on a browser
                login cookie.
              </p>
              <Tip>
                Supply the origin without an API path. The client builds the path and refuses redirects. Use
                the final HTTPS address where the application serves JSON.
              </Tip>
            </>
          ),
        },
        {
          id: "test",
          title: "Test the model locally",
          body: (
            <>
              <p>
                Before connecting the phone, try decoding a fixture. Put this function in a file with the
                model available. Call it from a test and expect the result <code>Untitled</code>.
              </p>
              <CodeSample language="swift" label="Decoding check">{`import Foundation

func checkNote() throws -> String? {
    let data = Data(#"[{"id":"n2","title":null}]"#.utf8)
    let notes = try JSONDecoder().decode([Note].self, from: data)
    return notes.first?.displayTitle
}`}</CodeSample>
              <p>
                Try replacing the array with <code>[]</code>. Decoding succeeds and the first note is
                absent. Now remove the ID field from a single note. Decoding fails before any notes reach
                the list.
              </p>
            </>
          ),
        },
        {
          id: "failure",
          title: "Handle a failed request",
          body: (
            <>
              <p>
                Use <code>PollybaseError.http</code> for a rejected HTTP response. A{" "}
                <code>DecodingError</code> means the returned data could not become the requested model. A
                transport failure can surface as <code>URLError</code>. Handle a cancelled view task without
                presenting a connection warning.
              </p>
              <p>
                The client’s write methods return raw <code>Data</code>. Reserve the typed GET for routes
                that return a JSON body. See <Link href="/docs/sdks/error-handling">Error handling</Link>{" "}
                for deciding when to retry.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

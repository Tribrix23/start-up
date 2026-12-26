import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("dart");
export default function Page() {
  return (
    <SdkGuide
      topic="dart"
      examples={[
        {
          label: "Fetch",
          steps: [
            ["app", "Flutter"],
            ["server", "App API"],
            ["json", "JSON list"],
          ],
          result: "GET /api/notes",
          caption:
            "The Dart client requests notes with the user’s session. Its result is decoded JSON and still needs a shape check.",
        },
        {
          label: "Map rows",
          steps: [
            ["json", "List"],
            ["code", "Note.parse"],
            ["rows", "List<Note>"],
          ],
          result: "2 notes ready to display",
          caption:
            "Validate each row once. Widgets can now read note.title without indexing a dynamic map.",
        },
        {
          label: "Wrong shape",
          steps: [
            ["json", "Object"],
            ["code", "List check"],
            ["alert", "Format error"],
          ],
          result: "Expected a notes array",
          caption:
            "An object containing a rows field needs a different decoder. An unexpected response should not look like an empty list.",
        },
      ]}
      sections={[
        {
          id: "dependency",
          title: "Add a path dependency",
          body: (
            <>
              <p>
                The supplied <code>pollybase</code> package uses <code>dart:io</code> for native apps. It
                supports Dart 3.x. For a Flutter web target choose a browser-compatible HTTP client to call
                your application API.
              </p>
              <p>
                Run this in the Flutter project directory. Replace the relative path with the folder that
                contains the package’s <code>pubspec.yaml</code>. Ensure your app has internet access in the
                Android build you plan to ship.
              </p>
              <CodeSample
                language="sh"
                label="Flutter terminal"
              >{`flutter pub add pollybase --path ../sdk/flutter
flutter analyze`}</CodeSample>
              <p>
                If dependency resolution fails, check the SDK constraint and the path from the Flutter
                project. The dependency must also be present on any machine that builds your app.
              </p>
            </>
          ),
        },
        {
          id: "model",
          title: "Check the response shape",
          body: (
            <>
              <p>
                The <Link href="/docs/sdks/overview#response">notes endpoint</Link> returns an array. Each
                item has a string ID and an optional title. Convert these dynamic values once, as soon as
                the response arrives.
              </p>
              <CodeSample language="dart" label="note.dart">{`class Note {
  final String id;
  final String? title;

  const Note(this.id, this.title);

  factory Note.parse(Object? value) {
    if (value is! Map<String, dynamic>) {
      throw const FormatException('Expected a note');
    }
    final id = value['id'];
    final title = value['title'];
    if (id is! String || (title != null && title is! String)) {
      throw const FormatException('Invalid note fields');
    }
    return Note(id, title as String?);
  }
}`}</CodeSample>
              <p>
                A null title is valid. An invalid ID is worth surfacing because the app relies on it to
                distinguish notes. Replace null titles with a friendly label when rendering the list.
              </p>
            </>
          ),
        },
        {
          id: "load",
          title: "Read the notes",
          body: (
            <>
              <p>
                Pass a function that obtains the current application session token. The callback can return
                a string immediately or a future. Change the sample origin to your own HTTPS application
                host.
              </p>
              <CodeSample language="dart" label="notes_api.dart">{`import 'dart:async';
import 'package:pollybase/pollybase.dart';
import 'note.dart';

Future<List<Note>> loadNotes(
  FutureOr<String> Function() readSessionToken,
) async {
  final client = Pollybase(
    Uri.parse('https://app.example.com'),
    readSessionToken,
  );
  final data = await client.get('notes');
  if (data is! List) {
    throw const FormatException('Expected a notes array');
  }
  return data.map<Note>(Note.parse).toList(growable: false);
}`}</CodeSample>
              <Tip>
                Pass <code>notes</code> as the resource name. The client adds <code>/api/</code> for you.
                The server validates the session and chooses the database.
              </Tip>
            </>
          ),
        },
        {
          id: "render",
          title: "Avoid duplicate fetches",
          body: (
            <>
              <p>
                If you use <code>FutureBuilder</code>, create the future when the screen starts and keep it
                in state. Creating a new request inside <code>build</code> can make every rebuild reload the
                list. Replace the future deliberately on refresh or when the signed-in user changes.
              </p>
              <p>
                Display a loading state on the first request. After a successful read, show an empty state
                only if the parsed list is empty. During a refresh you can keep the current user’s previous
                notes visible.
              </p>
            </>
          ),
        },
        {
          id: "failures",
          title: "Distinguish failures",
          body: (
            <>
              <p>
                A non-success HTTP status produces <code>PollybaseException</code> with a{" "}
                <code>status</code> field. A timeout can throw <code>TimeoutException</code>. An offline
                device may produce a <code>SocketException</code>. Treat a <code>FormatException</code> as a
                response problem and compare the JSON shape with the model.
              </p>
              <p>
                For a write route that returns <code>204</code>, expect null. For a list with zero notes,
                arrange for the server to return <code>200</code> with <code>[]</code>. See{" "}
                <Link href="/docs/sdks/configuration">SDK configuration</Link> for details on timeouts.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

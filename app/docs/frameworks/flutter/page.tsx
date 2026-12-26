import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "flutter")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="future" />}
      sections={[
        {
          id: "setup",
          title: "Connect the Dart client",
          body: (
            <>
              <p>
                This guide builds on the <Link href="/docs/sdks/dart">Dart SDK guide</Link>. Add the local
                package and save its <code>note.dart</code> and <code>notes_api.dart</code> examples under{" "}
                <code>lib/</code>. Replace the sample host with your own application origin. The client uses{" "}
                <code>dart:io</code>, so use a native Flutter target.
              </p>
              <p>
                Before you add widgets, confirm the backend validates the application session and returns a
                JSON array of notes. A valid response with zero notes is an empty array. An authorization
                failure should carry an error status.
              </p>
            </>
          ),
        },
        {
          id: "state",
          title: "Give the request a lifetime",
          body: (
            <>
              <p>
                A widget can rebuild after a theme change, a rotation or a parent update. If the build
                method calls <code>loadNotes</code> each time, a single visit can start several network
                requests. Store the Future on the screen state and create it once during initialization.
              </p>
              <Tip>
                Give this screen a <code>ValueKey</code> based on the signed-in account ID. When accounts
                change, Flutter creates a fresh state and drops the old user’s data. Remove the screen on
                sign-out.
              </Tip>
            </>
          ),
        },
        {
          id: "screen",
          title: "Render the Future",
          body: (
            <>
              <p>
                Pass the token reader from your authentication layer. The first load and each deliberate
                refresh call the same function. If a refresh is still running, the button stays disabled.
              </p>
              <CodeSample
                language="dart"
                label="lib/notes_screen.dart"
              >{`import 'package:flutter/material.dart';
import 'note.dart';
import 'notes_api.dart';

class NotesScreen extends StatefulWidget {
  final Future<String> Function() token;
  const NotesScreen({super.key, required this.token});

  @override
  State<NotesScreen> createState() => _NotesState();
}

class _NotesState extends State<NotesScreen> {
  late Future<List<Note>> request;

  @override
  void initState() {
    super.initState();
    request = loadNotes(widget.token);
  }

  void refresh() {
    setState(() { request = loadNotes(widget.token); });
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Note>>(
      future: request,
      builder: (context, snapshot) {
        final busy = snapshot.connectionState != ConnectionState.done;
        final notes = snapshot.data ?? const <Note>[];
        return Scaffold(
          appBar: AppBar(title: const Text('Notes'), actions: [
            IconButton(
              tooltip: 'Refresh',
              onPressed: busy ? null : refresh,
              icon: const Icon(Icons.refresh),
            ),
          ]),
          body: busy && !snapshot.hasData
              ? const Center(child: CircularProgressIndicator())
              : snapshot.hasError
              ? Center(child: TextButton(
                  onPressed: refresh, child: const Text('Retry')))
              : notes.isEmpty
              ? const Center(child: Text('No notes yet.'))
              : ListView.builder(
                  itemCount: notes.length,
                  itemBuilder: (_, i) => ListTile(
                    key: ValueKey(notes[i].id),
                    title: Text(notes[i].title ?? 'Untitled'),
                  ),
                ),
        );
      },
    );
  }
}`}</CodeSample>
            </>
          ),
        },
        {
          id: "results",
          title: "Check the result",
          body: (
            <>
              <p>
                Test a small array first, then try an empty response. The list should show an empty message
                only after a successful read. A failed read gives the user a retry button.
              </p>
              <Demo scene="flutter" />
              <p>
                Rotate the device and inspect the request count in your backend logs. A normal rebuild
                should reuse the existing Future. Tap Refresh once to request a fresh list. If every rebuild
                makes a call, check where you create the Future and whether the widget key changes between
                builds.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

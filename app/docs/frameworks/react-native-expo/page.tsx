import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { CodeSample } from "@/components/docs/sdk-guide";
import { Demo } from "@/components/docs/framework-scenes";
import { frameworks, frameworkMetadata } from "@/lib/docs/content";
const page = frameworks.find((entry) => entry.id === "expo")!;
export const metadata = frameworkMetadata(page);
export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "install",
          title: "Prepare your project",
          body: (
            <>
              <p>
                Use the React adapter with your existing React Native or Expo app. Install both matching
                0.3.0 packages from your local bundle. Adjust the paths so they point to the archives from
                the app directory.
              </p>
              <CodeSample
                language="sh"
                label="Project terminal"
              >{`npm install ../sdk/dist/pollybase-sdk-0.3.0.tgz ../sdk/dist/pollybase-react-0.3.0.tgz`}</CodeSample>
              <p>
                Provide an HTTPS application host the device can reach. Your server must validate bearer
                tokens and serve the <Link href="/docs/sdks/overview#response">notes array</Link> from{" "}
                <code>/api/notes</code>. An endpoint that only accepts a desktop browser cookie needs mobile
                session support first.
              </p>
              <Tip>
                On a physical phone, localhost points to the phone itself. Use a reachable HTTPS application
                origin. Keep the cluster endpoint and key on your backend.
              </Tip>
            </>
          ),
        },
        {
          id: "session",
          title: "Read the current token",
          body: (
            <>
              <p>
                Supply a function from your authentication layer that returns a valid application session
                token. The client calls it for each request and adds the bearer header. Return the raw token
                without the word Bearer.
              </p>
              <Demo scene="session" />
              <p>
                Keep the function reference stable for the current account. If the session expires, refresh
                it through your authentication layer. Avoid capturing the token from the initial sign-in
                forever.
              </p>
            </>
          ),
        },
        {
          id: "screen",
          title: "Build a notes screen",
          body: (
            <>
              <p>
                The screen below expects a trusted user ID and a token reader supplied by the signed-in
                parent. The key gives each account its own mounted list. Changing accounts discards the
                previous list and cancels its pending request.
              </p>
              <CodeSample language="jsx" label="NotesScreen.jsx">{`import { useMemo } from "react";
import { Button, FlatList, Text } from "react-native";
import { createAppClient, usePollybase } from "@pollybase/react";

export default function NotesScreen({ userId, getToken }) {
  if (!userId) return <Text>Sign in to see notes.</Text>;
  return <PrivateNotes key={userId} getToken={getToken} />;
}

function PrivateNotes({ getToken }) {
  const client = useMemo(() => createAppClient({
    origin: "https://app.example.com",
    getToken
  }), [getToken]);

  const { data, error, loading, reload } =
    usePollybase(client, "notes");

  if (loading) return <Text>Loading notes…</Text>;
  if (error?.status === 401) return <Text>Sign in again.</Text>;
  if (error) return <Button title="Retry" onPress={reload} />;
  if (!Array.isArray(data)) return <Text>Invalid response.</Text>;

  return (
    <FlatList
      data={data}
      keyExtractor={item => item.id}
      renderItem={({ item }) => <Text>{item.title ?? "Untitled"}</Text>}
      ListEmptyComponent={<Text>No notes yet.</Text>}
    />
  );
}`}</CodeSample>
              <p>
                Replace the example origin. Pass the token function itself, so your authentication layer can
                choose the latest session. The server must derive the user’s permissions from that session.
                The screen’s React key only controls local state.
              </p>
            </>
          ),
        },
        {
          id: "verify",
          title: "Test on a real device",
          body: (
            <>
              <p>
                Try opening the screen on Wi-Fi, briefly going offline and retrying after the connection
                returns. Then sign out while a read is running. The old account’s notes should never
                reappear after someone else signs in.
              </p>
              <p>
                If the app shows a 401, check the application session first. If it fails before an HTTP
                response arrives, check device reachability and the origin format in{" "}
                <Link href="/docs/sdks/configuration#mobile">SDK configuration</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

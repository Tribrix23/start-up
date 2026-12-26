import Link from "next/link";
import { GuidePage } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";
import { CodeSample } from "@/components/docs/sdk-guide";
import { agentSnippet } from "@/lib/docs/content";
import { toolGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = toolGuides["agent-prompts"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      sections={[
        {
          id: "prepare",
          title: "Set the boundaries",
          body: (
            <>
              <p>
                Start with a test cluster containing sample data. Add the{" "}
                <Link href="/docs/sdks/javascript-typescript">JavaScript SDK</Link> to your server project.
                Set <code>POLLYBASE_URL</code> to the cluster endpoint and <code>POLLYBASE_API_KEY</code> to
                a key with only <code>gateway:read</code>.
              </p>
              <p>
                Use variable names in the prompt. Keep their values out of chat, browser code and
                screenshots. If your assistant can run commands, review which files and environments it can
                access before starting.
              </p>
            </>
          ),
        },
        {
          id: "discover",
          title: "Ask for discovery first",
          body: (
            <>
              <p>
                Copy this starting prompt from the <Link href="/docs">docs home page</Link> or use the block
                below. It asks the assistant to discover available data and pause for a decision.
              </p>
              <CodeSample language="text" label="Discovery prompt">
                {agentSnippet.replaceAll(". ", ".\n")}
              </CodeSample>
              <Demo scene="prompt" />
              <p>
                Review the proposed database and table together. If two databases contain{" "}
                <code>demo_notes</code>, identify the right one using the{" "}
                <Link href="/docs/api-reference/database-discovery#tables">catalog</Link> before asking for
                a route.
              </p>
            </>
          ),
        },
        {
          id: "draft",
          title: "Request one small change",
          body: (
            <>
              <p>
                Suppose your test table contains only shared sample notes. Once you approve the target,
                narrow the next task to a single read. Adjust the authorization requirement for your own
                app.
              </p>
              <CodeSample
                language="text"
                label="Follow-up prompt"
              >{`Draft a server route for the approved demo_notes table.
Require the existing workspace membership check.
Use the confirmed database ID on the server.
Return at most ten notes with only id and title.
Keep the route read-only. Show the diff and tests.
Wait for review before running it against a database.`}</CodeSample>
              <p>
                For private notes, ask for an ownership filter derived from the session. The application
                must enforce <Link href="/docs/security/access-control">access control</Link> even when the
                cluster key is read-only.
              </p>
            </>
          ),
        },
        {
          id: "review",
          title: "Review the result",
          body: (
            <>
              <ul>
                <li>Check that the route uses a fixed target and rejects callers outside the workspace.</li>
                <li>Test an empty response, a successful read and a denied request with sample data.</li>
                <li>
                  Inspect client responses and logs for accidental credentials or raw provider errors.
                </li>
              </ul>
              <p>
                For a recurring discovery task, consider exposing a small{" "}
                <Link href="/docs/tools/mcp-integration">MCP tool</Link> with a fixed set of allowed
                operations.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

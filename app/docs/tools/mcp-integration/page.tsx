import Link from "next/link";
import { GuidePage, Tip } from "@/components/docs/getting-started";
import { Demo } from "@/components/docs/configuration-demo";
import { CodeSample } from "@/components/docs/sdk-guide";

import { toolGuides, guideMetadata } from "@/lib/docs/configuration-tools";
const page = toolGuides["mcp-integration"];
export const metadata = guideMetadata(page);

export default function Page() {
  return (
    <GuidePage
      page={page}
      illustration={<Demo scene="mcp" />}
      sections={[
        {
          id: "roles",
          title: "Decide what the server can do",
          body: (
            <>
              <p>
                A coding assistant can call tools through a Model Context Protocol (MCP) client. The server
                defines the tools and handles each request. See the{" "}
                <a href="https://modelcontextprotocol.io/docs/learn/architecture">MCP architecture guide</a>{" "}
                for the roles involved.
              </p>
              <p>
                This walkthrough describes a custom integration. Pollybase supplies the cluster API. You
                supply the MCP server and connect your assistant to it. A cluster URL accepts gateway
                requests and cannot serve as an MCP endpoint on its own.
              </p>
            </>
          ),
        },
        {
          id: "contract",
          title: "Define one read-only tool",
          body: (
            <>
              <p>
                Start with a tool that answers “Which tables can I use?” Choose one test cluster and one
                database on the server. An empty input schema keeps the assistant from choosing another
                endpoint or supplying raw SQL.
              </p>
              <CodeSample label="Tool definition" language="json">{`{
  "name": "list_tables",
  "description": "List approved table names for this workspace.",
  "inputSchema": {
    "type": "object",
    "properties": {},
    "additionalProperties": false
  }
}`}</CodeSample>
              <p>
                This definition describes the tool. Register a handler in your server to perform the work.
                The{" "}
                <a href="https://modelcontextprotocol.io/docs/learn/server-concepts">MCP server guide</a>{" "}
                explains how clients discover tools.
              </p>
            </>
          ),
        },
        {
          id: "handler",
          title: "Connect the handler to Pollybase",
          body: (
            <>
              <ol>
                <li>
                  Authenticate the caller. Resolve their permitted workspace, database ID and list of
                  allowed tables using trusted server configuration.
                </li>
                <li>
                  Validate the tool name and arguments before making a request. Reject unexpected fields and
                  unknown tools.
                </li>
                <li>
                  Call <Link href="/docs/api-reference/database-discovery#tables">GET /v1/tables</Link> at
                  the configured cluster endpoint with a server-held{" "}
                  <Link href="/docs/security/api-keys">read key</Link>.
                </li>
                <li>
                  For this example, keep only PostgreSQL entries matching the approved database ID and table
                  names. Return just the names, without credentials or row contents.
                </li>
              </ol>
              <CodeSample label="Example result text" language="json">{`{
  "tables": ["demo_notes"]
}`}</CodeSample>
              <Tip>
                A cluster key authorizes your service. Your server still needs to check which catalog
                entries each caller may see.
              </Tip>
            </>
          ),
        },
        {
          id: "test",
          title: "Test the boundary",
          body: (
            <>
              <p>
                Register your server with the assistant’s MCP client. Confirm that discovery lists only the
                intended tool. Run it against a test workspace and compare the names with the approved list.
              </p>
              <p>
                Test a caller with no workspace access and a request containing an unexpected database ID.
                Both should stop before the gateway. A permitted caller with no matching tables should
                receive an empty list. Keep that result distinct from a failed catalog request.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

import Link from "next/link";
import { Tip } from "@/components/docs/getting-started";
import { SdkGuide, CodeSample } from "@/components/docs/sdk-guide";
import { sdkMetadata } from "@/lib/docs/sdks";
export const metadata = sdkMetadata("installation");
export default function Page() {
  return (
    <SdkGuide
      topic="installation"
      examples={[
        {
          label: "Node.js",
          steps: [
            ["cli", "npm"],
            ["package", "SDK 0.4.0"],
            ["ok", "Import"],
          ],
          result: "@pollybase/sdk",
          caption:
            "Install the Node package in your server project. Verify the import locally before making a gateway request.",
        },
        {
          label: "Python",
          steps: [
            ["file", "sdk/django"],
            ["package", "pip"],
            ["ok", "Import"],
          ],
          result: "pollybase_django",
          caption: "Install the supplied Django folder into the Python environment used by your server.",
        },
        {
          label: "Mobile",
          steps: [
            ["file", "Library"],
            ["code", "App build"],
            ["ok", "Linked"],
          ],
          result: "App → /api/notes",
          caption:
            "Link the native library to the application target. Set up the app route separately on your server.",
        },
      ]}
      sections={[
        {
          id: "runtime",
          title: "Pick the right package",
          body: (
            <>
              <p>
                Install the library in the project that will actually run it. If your repository contains
                separate <code>web</code>, <code>server</code> and <code>mobile</code> folders, start in the
                server folder for a gateway connection. A mobile client needs the matching platform package
                and a working HTTPS application route.
              </p>
              <Tip>
                You can complete the import checks below without a cluster key. If an import fails, fix the
                package path or runtime before changing any database settings.
              </Tip>
            </>
          ),
        },
        {
          id: "node",
          title: "Node.js and TypeScript",
          body: (
            <>
              <p>
                Use Node.js 20.3 or newer. The JavaScript examples target version 0.4.0, which includes
                TypeScript declarations. Check that your gateway supports the 0.4.0 table routes before
                upgrading an older deployment.
              </p>
              <CodeSample language="sh" label="Server terminal">{`node --version
npm install @pollybase/sdk@0.4.0
npm ls @pollybase/sdk`}</CodeSample>
              <p>
                Save this check as <code>check.mjs</code> beside your server’s package manifest. Run{" "}
                <code>node check.mjs</code>. The extension tells Node to treat the file as an ES module.
              </p>
              <CodeSample language="js" label="check.mjs">{`import { createClient } from "@pollybase/sdk";

console.log(typeof createClient);`}</CodeSample>
              <p>
                Expect <code>function</code>. This proves the module loads. A successful connection still
                requires an endpoint and a read key. For a local SDK checkout you can install the{" "}
                <code>sdk/javascript</code> folder instead, then check the resolved version with the same
                list command.
              </p>
            </>
          ),
        },
        {
          id: "python",
          title: "Python and Django",
          body: (
            <>
              <p>
                Use Python 3.10 or newer and the supplied <code>sdk/django</code> source folder. Activate
                your project’s virtual environment first. This example assumes the SDK folder is beside your
                application directory. Change the relative path to match your checkout.
              </p>
              <CodeSample language="sh" label="Python environment">{`python -m pip install ../sdk/django
python -c "from pollybase_django import Client; print(Client.__name__)"`}</CodeSample>
              <p>
                Look for <code>Client</code>. The installer brings in Django 4.2 or newer. If the command
                works but the app cannot import the module, check that your server starts with the same
                Python interpreter.
              </p>
            </>
          ),
        },
        {
          id: "mobile",
          title: "Native app libraries",
          body: (
            <>
              <p>
                The native examples use the supplied source folders. If you received an archive, extract it
                first and locate the build file inside. Keep that folder available to your build system and
                CI workers.
              </p>
              <ul>
                <li>
                  <Link href="/docs/sdks/kotlin">Android</Link> uses the Gradle module in{" "}
                  <code>sdk/kotlin</code>. Look for <code>build.gradle.kts</code>.
                </li>
                <li>
                  <Link href="/docs/sdks/swift">Swift</Link> uses a local Swift package. Select the folder
                  containing <code>Package.swift</code> in <code>sdk/swift</code>.
                </li>
                <li>
                  <Link href="/docs/sdks/dart">Flutter</Link> uses a path dependency on{" "}
                  <code>sdk/flutter</code>, which contains <code>pubspec.yaml</code>.
                </li>
              </ul>
              <p>
                Build the app once before adding a network call. An unresolved import belongs to the build
                setup. An HTTP status belongs to a request that reached a server.
              </p>
            </>
          ),
        },
        {
          id: "connect",
          title: "After installation",
          body: (
            <>
              <p>
                For server code, follow <Link href="/docs/sdks/configuration">SDK configuration</Link> to
                set the two environment variables. Use database discovery as a first check. It reads
                connection metadata without writing a row.
              </p>
              <p>
                For mobile code, ask your server for the example{" "}
                <Link href="/docs/sdks/overview#response">notes response</Link>. Confirm the route accepts
                your app’s session token and returns JSON directly, including when the list is empty.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

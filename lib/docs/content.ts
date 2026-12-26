export const frameworks = [
  {
    id: "react",
    title: "React",
    href: "/docs/frameworks/react",
    sdk: "@pollybase/react",
    group: "Web",
    description:
      "Build a notes list that handles loading, empty results and failed requests. Keep the client stable so rendering the list doesn’t start another fetch.",
  },
  {
    id: "nextjs",
    title: "Next.js",
    href: "/docs/frameworks/nextjs",
    sdk: "@pollybase/react/next",
    group: "Web",
    description:
      "Give a Next.js App Router project a protected notes route. Keep the cluster key on the server and send only the fields your React component needs.",
  },
  {
    id: "vue",
    title: "Vue",
    href: "/docs/frameworks/vue",
    sdk: "@pollybase/vue",
    group: "Web",
    description:
      "Connect a Vue 3 component to your notes API. Use a reactive resource for server requests and a computed list for instant local filtering.",
  },
  {
    id: "vite",
    title: "Vite",
    href: "/docs/frameworks/vite",
    sdk: "@pollybase/sdk/client",
    group: "Web",
    description:
      "Connect a Vite app to a separate backend during development. Keep the same request path when you deploy and cancel requests when the view closes.",
  },
  {
    id: "svelte",
    title: "SvelteKit",
    href: "/docs/frameworks/sveltekit",
    sdk: "@pollybase/sveltekit",
    group: "Web",
    description:
      "Load notes through a SvelteKit endpoint, check the user in the server handler and pass the result to the page through its load function.",
  },
  {
    id: "expo",
    title: "React Native & Expo",
    href: "/docs/frameworks/react-native-expo",
    sdk: "@pollybase/react",
    group: "Mobile",
    description:
      "Connect a phone to your application server with a short-lived session. Refresh the list without carrying data across accounts.",
  },
  {
    id: "flutter",
    title: "Flutter",
    href: "/docs/frameworks/flutter",
    sdk: "pollybase · Dart",
    group: "Mobile",
    description:
      "Turn a Dart request into a Flutter screen. Keep the request alive across widget rebuilds and let the user choose when to refresh.",
  },
  {
    id: "kotlin",
    title: "Android",
    href: "/docs/frameworks/android",
    sdk: "Pollybase · Kotlin",
    group: "Mobile",
    description:
      "Build a notes screen with Kotlin, a ViewModel and Jetpack Compose. Move network work off the main thread and keep the list through a rotation.",
  },
  {
    id: "swift",
    title: "iOS",
    href: "/docs/frameworks/ios",
    sdk: "Pollybase · Swift",
    group: "Mobile",
    description:
      "Display notes with SwiftUI. Load the first page as the screen appears and keep the last successful list visible during a pull to refresh.",
  },
  {
    id: "django",
    title: "Django",
    href: "/docs/frameworks/django",
    sdk: "pollybase-django",
    group: "Backend",
    description:
      "Serve a staff-only JSON endpoint from Django. Connect a URL to the Python helper, narrow the response and test who can read it.",
  },
] as const;

export function frameworkMetadata(page: (typeof frameworks)[number]) {
  return { title: page.title + " — Frameworks — Pollybase Docs", description: page.description };
}

export const coreGuides = [
  {
    id: "topology",
    title: "Cluster Topology",
    description: "Connect databases and configure routing.",
  },
  {
    id: "authentication",
    title: "Authentication & Tokens",
    description: "Create scoped cluster keys.",
  },
  {
    id: "api",
    title: "Table API",
    description: "Inspect columns, check routing, and read rows.",
  },
] as const;

export const agentSnippet =
  "Help me connect my application server to Pollybase. Use the Pollybase JavaScript SDK supplied with this project. Read POLLYBASE_URL and POLLYBASE_API_KEY from server-only environment variables, then discover available databases and tables. Ask me which data to use before adding an authenticated application route. Keep cluster keys out of browser and mobile code, and never log them.";
export const cliSnippet = `import { createClient } from '@pollybase/sdk';

const db = createClient(
  process.env.POLLYBASE_URL,
  process.env.POLLYBASE_API_KEY,
);

const databases = await db.databases();
const tables = await db.tables();`;

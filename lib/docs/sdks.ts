export const sdkGuides = {
  overview: {
    title: "SDK overview",
    href: "/docs/sdks/overview",
    description:
      "Choose a library by where your code runs. Follow one request from a user’s device to a table and back, then pick the guide for your project.",
  },
  installation: {
    title: "Installation",
    href: "/docs/sdks/installation",
    description:
      "Set up the package for your runtime. A local import check can catch a missing dependency before you connect a cluster or create a key.",
  },
  "javascript-typescript": {
    title: "JavaScript & TypeScript",
    href: "/docs/sdks/javascript-typescript",
    description:
      "Use the Node.js client to discover your databases, read a page of notes and generate TypeScript types from your own schema.",
  },
  python: {
    title: "Python",
    href: "/docs/sdks/python",
    description:
      "Read a table with the Python client and turn that read into a Django view. Decide who can open the view and which fields they can see.",
  },
  kotlin: {
    title: "Kotlin",
    href: "/docs/sdks/kotlin",
    description:
      "Load notes in an Android app without blocking the screen. The Kotlin library adds a session token to requests and returns Android JSON values.",
  },
  swift: {
    title: "Swift",
    href: "/docs/sdks/swift",
    description:
      "Read notes from your application API in Swift. Use a Decodable model to describe each note and handle a missing field differently from a failed request.",
  },
  dart: {
    title: "Dart",
    href: "/docs/sdks/dart",
    description:
      "Fetch notes in a native Flutter app. Turn a dynamic JSON response into typed Dart objects before it reaches your widgets.",
  },
  configuration: {
    title: "SDK configuration",
    href: "/docs/sdks/configuration",
    description:
      "Match each client to the right address and credential. Then choose how long your server should wait for a response and when it should try again.",
  },
  "error-handling": {
    title: "Error handling",
    href: "/docs/sdks/error-handling",
    description:
      "A failed read and a timed-out write need different responses. Learn which details to capture, when to retry and how to check whether a change was saved.",
  },
} as const;

export type SdkTopic = keyof typeof sdkGuides;
export function sdkMetadata(topic: SdkTopic) {
  const { title, description } = sdkGuides[topic];
  return { title: title + " — SDKs & libraries — Pollybase Docs", description };
}

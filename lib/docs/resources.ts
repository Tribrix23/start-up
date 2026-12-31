export const resources = {
  troubleshooting: {
    title: "Troubleshooting",
    description:
      "Start with a failed request. Use its status, request ID and last known result to decide what to check before trying again.",
    href: "/docs/resources/troubleshooting",
  },
  "best-practices": {
    title: "Best practices",
    description:
      "Take a notes app from a test cluster to production. Keep the environments separate, make edits safe to repeat and rehearse recovery before a migration.",
    href: "/docs/resources/best-practices",
  },
  examples: {
    title: "Examples",
    description:
      "Build a read-only notes viewer with the JavaScript SDK. Find a table, read a small page and follow its cursor without changing any records.",
    href: "/docs/resources/examples",
  },
  pagination: {
    title: "PostgreSQL keyset pagination",
    description:
      "Reproduce a skipped order with OFFSET, then use an indexed ID to fetch the next page after a deletion. Includes a runnable PostgreSQL script.",
    href: "/docs/resources/postgres-pagination",
  },
  faq: {
    title: "FAQ",
    description:
      "Quick answers about connecting databases, choosing policies, reading usage and giving applications access to a cluster.",
    href: "/docs/resources/faq",
  },
  changelog: {
    title: "Changelog",
    description:
      "Selected changes to Pollybase and the JavaScript SDK. The dates below refer to repository updates. Check your deployment before relying on a new capability.",
    href: "/docs/resources/changelog",
  },
  glossary: {
    title: "Glossary",
    description:
      "Look up a word from the dashboard or an API response. Each definition includes a practical example or a clue about where to use it.",
    href: "/docs/resources/glossary",
  },
} as const;

export function guideMetadata(page: (typeof resources)[keyof typeof resources]) {
  return { title: page.title + " — Resources — Pollybase Docs", description: page.description };
}

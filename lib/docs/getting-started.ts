export const guides = {
  overview: {
    title: "Overview",
    href: "/docs/getting-started",
    description:
      "Pollybase gives you one workspace for your databases. Start with built-in PollyDB storage or connect a database you already use.",
  },
  cluster: {
    title: "Create your first cluster",
    href: "/docs/getting-started/create-cluster",
    description:
      "Set up a workspace called notes-demo. You’ll choose a plan, pick a region, and set a password before adding any databases.",
  },
  database: {
    title: "Connect a database",
    href: "/docs/getting-started/connect-database",
    description:
      "Give your cluster a place to store notes. Create a PollyDB partition or connect an existing PostgreSQL database. You only need one for this guide.",
  },
  explore: {
    title: "Explore your data",
    href: "/docs/getting-started/explore-data",
    description:
      "Use Explorer to create a table, save your first note, and find it again. You can do everything in the dashboard.",
  },
  how: {
    title: "How Pollybase works",
    href: "/docs/getting-started/how-it-works",
    description:
      "Follow a request from your application to a database and see how the gateway decides where to send it.",
  },
};

export type Guide = keyof typeof guides;
export function guideMetadata(key: Guide) {
  const { title, description } = guides[key];
  return { title: title + " — Getting started — Pollybase Docs", description };
}

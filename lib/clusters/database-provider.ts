export function databaseProviderError(adapter: string, hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  const provider = ((host.startsWith("db.") && host.endsWith(".supabase.co")) || host.endsWith(".pooler.supabase.com"))
    ? "supabase" : host.endsWith(".neon.tech") ? "neon" : host.endsWith(".mongodb.net") ? "mongo" : null;
  if (provider && provider !== adapter) {
    const name = { supabase: "Supabase", neon: "Neon", mongo: "MongoDB Atlas" }[provider];
    return `This hostname belongs to ${name}. Select ${name} before testing or saving.`;
  }
  if (["supabase", "neon", "mongo"].includes(adapter) && provider !== adapter) {
    return "This hostname does not match the selected provider. Copy its database endpoint from the provider’s Connect panel. For another PostgreSQL host, select PostgreSQL / AWS RDS.";
  }
  return null;
}

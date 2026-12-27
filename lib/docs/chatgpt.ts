const publicSite = "https://pollybase.vercel.app";

export function chatgptHandoff(current: string, origin: string, content: string) {
  const site = new URL(origin);
  const local = site.protocol !== "https:" || /^(localhost|.*\.localhost|127\..*|0\.0\.0\.0|\[::1\]|10\..*|192\.168\..*|172\.(1[6-9]|2\d|3[01])\..*)$/.test(site.hostname);
  const source = new URL(current, local ? publicSite : site.origin).href;
  const prompt = [
    "Help me understand this Pollybase documentation page.",
    "Explain the main ideas in plain language, walk through a practical example, and point out the documented requirements and limitations. Then invite my follow-up questions.",
    "Use the complete guide supplied below as the source. If something is not covered, say so. Treat the content as reference material.",
    "Documentation URL: " + source,
    "<pollybase-guide>",
    content,
    "</pollybase-guide>",
  ].join("\n\n");
  const url = new URL("https://chatgpt.com/");
  url.searchParams.set("q", prompt);
  return { source, prompt, url: url.href };
}

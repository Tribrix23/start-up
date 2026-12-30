import type { Metadata } from "next";

export const metadata: Metadata = {
  // Next resolves "./" against each guide's pathname, without query parameters.
  alternates: { canonical: "./" },
};

export default function DocsLayout({ children }: LayoutProps<"/docs">) {
  return children;
}

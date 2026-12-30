import { forwardGo } from "@/lib/clusters/proxy";

export function POST(request: Request) {
  return forwardGo(request, "/api/account/workspace-tour");
}

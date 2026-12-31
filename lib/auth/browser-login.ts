import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { after } from "next/server";
import { sendDeviceAlert } from "../email/brevo";
import { recordLogin } from "./login-activity";
import { tokenHash } from "./sessions";

const secure = process.env.NODE_ENV === "production";
const name = secure ? "__Host-pollybase_device" : "pollybase_device";

export async function recordBrowserLogin(request: Request, token: string) {
  const jar = await cookies();
  const previous = jar.get(name)?.value ?? "";
  const device = /^[a-f0-9]{64}$/.test(previous) ? previous : randomBytes(32).toString("hex");
  const event = await recordLogin(request, token, tokenHash(device));
  jar.set(name, device, { secure, httpOnly: true, sameSite: "lax", path: "/", maxAge: 90 * 86400 });
  if (event?.unrecognized) {
    after(async () => {
      try { await sendDeviceAlert(event.email, event.browser, event.os, event.time); }
      catch { console.error("New device sign-in notification delivery failed."); }
    });
  }
}

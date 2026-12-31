import "server-only";
import { createHash } from "node:crypto";
import { VerificationError } from "./errors.ts";

// SHA-1 is the range service lookup format only. Stored passwords still use scrypt.
export async function checkCompromisedPassword(password: string) {
  const digest = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  let match = false;
  try {
    const response = await fetch("https://api.pwnedpasswords.com/range/" + digest.slice(0, 5), {
      headers: { "Add-Padding": "true", "User-Agent": "Pollybase-Password-Check" },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error();
    const rows = (await response.text()).trim().split(/\r?\n/);
    let valid = false;
    for (const row of rows) {
      if (!/^[A-F0-9]{35}:\d+$/i.test(row)) throw Error();
      if (Number(row.slice(36)) > 0) {
        valid = true;
        if (row.slice(0, 35).toUpperCase() === digest.slice(5)) match = true;
      }
    }
    if (!valid) throw Error();
  } catch {
    throw new VerificationError("Password screening is temporarily unavailable. Please try again.", 503);
  }
  if (match) throw new VerificationError("This password appears in a known data breach. Choose a different passphrase.");
}

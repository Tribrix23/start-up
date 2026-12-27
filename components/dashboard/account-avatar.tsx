"use client";

import Image from "next/image";
import { useState } from "react";
import { avatarFallback } from "@/lib/auth/avatar";
import type { AuthenticatedUser } from "@/lib/auth/sessions";
import styles from "./cluster-dashboard.module.css";

export default function AccountAvatar({ profile, sources }: {
  profile: Pick<AuthenticatedUser, "id" | "firstName" | "email">;
  sources: string[];
}) {
  const { initial, color } = avatarFallback(profile.id, profile.firstName, profile.email);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const src = sources[index];
  return (
    <span className={styles.avatar} aria-hidden="true" style={{ backgroundColor: color }}>
      {!loaded && initial}
      {src && <Image key={src} src={src} alt="" width={24} height={24}
        data-loaded={loaded} onLoad={() => setLoaded(true)}
        onError={() => { setLoaded(false); setIndex(index + 1); }} />}
    </span>
  );
}

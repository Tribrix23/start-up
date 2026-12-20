import { ViewTransition, type ReactNode } from "react";

export default function ClusterPageTransition({ children }: { children: ReactNode }) {
  const animation = { "cluster-navigation": "cluster-content-morph", default: "none" };
  return <ViewTransition name="cluster-content" default="none" share={animation} enter={animation} exit={animation}>{children}</ViewTransition>;
}

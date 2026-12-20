import { ViewTransition, type ReactNode } from "react";

export default function PageTransition({ children }: { children: ReactNode }) {
  return <ViewTransition name="site-page" default="none" share={{ "site-navigation": "site-page-morph", "cluster-entry": "cluster-page-morph", default: "none" }} enter={{ "site-navigation": "site-page-morph", "cluster-entry": "cluster-page-morph", default: "none" }} exit={{ "site-navigation": "site-page-morph", "cluster-entry": "cluster-page-morph", default: "none" }}>{children}</ViewTransition>;
}

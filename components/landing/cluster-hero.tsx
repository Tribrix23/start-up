import { ViewTransition } from "react";
import { ArrowRight, BookOpen } from "@phosphor-icons/react";
import { useSiteActions } from "@/components/site/site-shell";
import GradientText from "./react-bits/GradientText";
import ClusterButton from "./cluster-button";
import ClusterScene from "./cluster-scene";
import s from "./cluster-hero.module.css";

export default function ClusterHero() {
  const { open, user } = useSiteActions();
  return (
    <section className={s.hero} aria-labelledby="cluster-heading">
      <ViewTransition
        name="auth-form"
        default="none"
        share={{ "auth-entry": "auth-entry-morph", "site-navigation": "site-heading-morph", default: "none" }}
      >
        <div className={s.copy}>
          <h1 id="cluster-heading">
            Unify your databases.
            <br />
            <GradientText
              colors={["#493bd8", "#7050f7", "#435bed"]}
              animationSpeed={6}
              scale={1.85}
              followPointer
            >
              Scale without lock-in.
            </GradientText>
          </h1>
          <p>
            Connect PostgreSQL and MongoDB or start with PollyDB. Use Pollybase to browse data, route
            queries, and manage shards in one workspace.
          </p>
          <div className={s.actions}>
            <ClusterButton
              className={s.start}
              onClick={() => open("start")}
              label={
                <>
                  {user ? "Open cluster" : "Start your cluster"}
                  <ArrowRight size={17} weight="bold" aria-hidden />
                </>
              }
            />
            <button onClick={() => open("docs")}>
              <BookOpen size={18} />
              Documentation
            </button>
          </div>
        </div>
      </ViewTransition>
      <ViewTransition
        name="auth-illustration"
        default="none"
        share={{ "auth-entry": "auth-entry-morph", default: "none" }}
      >
        <ClusterScene />
      </ViewTransition>
    </section>
  );
}

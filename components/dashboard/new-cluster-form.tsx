"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import {regionFlagPath} from "@/lib/clusters/region-flag";
import { useRouter, useSearchParams } from "next/navigation";
import { CaretDown, Eye, EyeSlash } from "@phosphor-icons/react";
import { useDashboard } from "./dashboard-shell";
import { assessClusterPassword, clusterStrengthLabels, minimumClusterStrength } from "@/lib/clusters/password-policy";
import { audiences, clusterPath, clusterPlans, providers, topologies, useCases } from "@/lib/dashboard/cluster-config";
import type { Blueprint } from "@/lib/dashboard/blueprints";
import BlueprintPreview from "./blueprint-preview";
import { ClusterBlueprints } from "./cluster-dashboard";
import RoundedSelect from './rounded-select';
import styles from "./new-cluster-form.module.css";

export default function NewClusterForm({ blueprint }: { blueprint?: Blueprint }) {
  const { userId, addDraft } = useDashboard();
  const router = useRouter();
  const query = useSearchParams();
  const password = useRef<HTMLInputElement>(null);
  const [region,setRegion]=useState('auto');
  const [regionData,setRegionData]=useState<{defaultRegion:string;regions:{id:string;label:string}[];canChoose:boolean}|null>(null);
  const [regionError,setRegionError]=useState('');
  useEffect(()=>{const controller=new AbortController();fetch('/api/regions',{cache:'no-store',signal:controller.signal}).then(async response=>{const data=await response.json();if(!response.ok)throw Error(data.error??'Could not discover regions');return data}).then(setRegionData).catch(e=>{if(!controller.signal.aborted)setRegionError(e.message)});return()=>controller.abort()},[]);
  const storageRegion = region === "auto" ? regionData?.defaultRegion : region;
  const storageLabel = regionData?.regions.find(option => option.id === storageRegion)?.label ?? storageRegion;
  const [visible, setVisible] = useState(false);
  const [hasSpecialCharacters, setHasSpecialCharacters] = useState(false);
  const [strength, setStrength] = useState(0);
  const [passwordHint, setPasswordHint] = useState(() => assessClusterPassword("").hint);
  const passwordAllowed = strength >= minimumClusterStrength;

  function checkPassword(value: string) {
    const { level, hint } = assessClusterPassword(value);
    setStrength(level);
    setHasSpecialCharacters(/[^a-zA-Z0-9]/.test(value));
    setPasswordHint(hint);
    return level >= minimumClusterStrength;
  }
  const [expanded, setExpanded] = useState(true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const requestedTopology = query.get("topology");
  const topology = blueprint?.topology ?? topologies.find(value => value === requestedTopology) ?? "Custom";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const secret = password.current?.value ?? "";
    if (!checkPassword(secret)) { password.current?.focus(); return; }
    setPending(true);
    const validation = await addDraft({ region, name: String(form.get("name") ?? "").trim(), plan: String(form.get("plan") ?? ""), topology, audience: String(form.get("audience") ?? "Personal"), useCase: String(form.get("useCase") ?? ""), provider: String(form.get("provider") ?? "") }, secret, blueprint?.slug);
    setPending(false);
    if (validation) { setError(validation); return; }
    // Clear the secret after the server stores its salted hash.
    if (password.current) password.current.value = "";
    checkPassword("");
    router.push(clusterPath(userId), { transitionTypes: ["cluster-navigation"] });
  }

  return <main className={styles.main}>
    <div className={styles.creationWorkspace}>
    <nav className={styles.creationOptions} aria-label="Cluster setup options">
      <Link href={clusterPath(userId)} transitionTypes={["cluster-navigation"]}>Your clusters</Link>
      <Link href={`${clusterPath(userId)}/connect-cli`} transitionTypes={["cluster-navigation"]}>Connect via CLI</Link>
    </nav>
    <form className={styles.form} onSubmit={submit} aria-busy={pending} inert={pending}>
      <header className={styles.intro}>{blueprint && <span className={styles.blueprintLabel}>CLUSTER BLUEPRINT</span>}<h1>{blueprint?.name ?? "Create a new cluster"}</h1><p>{blueprint?.description ?? "Clusters group your connected databases, topologies, and sharding rules. Each cluster can be configured with its own team seats and billing plan."}</p></header>
      {blueprint && <BlueprintPreview blueprint={blueprint} />}
      <div className={styles.row}><label htmlFor="new-cluster-name">Name</label><div><input id="new-cluster-name" name="name" defaultValue={blueprint?.defaultName ?? "prod-core-infra"} required minLength={2} maxLength={63} pattern="[a-zA-Z0-9][a-zA-Z0-9 _\-]{1,62}" autoComplete="off" aria-describedby="cluster-name-help" /><p id="cluster-name-help">What’s the name of your cluster or team? You can change this later.</p></div></div>
      <div className={styles.row}><label htmlFor="new-cluster-plan">Plan</label><div><select id="new-cluster-plan" name="plan" defaultValue="Developer" aria-describedby="cluster-plan-help">{clusterPlans.map(plan => <option key={plan.value} value={plan.value}>{plan.label}</option>)}</select><p id="cluster-plan-help">Developer is active for free. Paid selections are saved as requests until billing is available. <Link href="/pricing" scroll={false}>Learn more</Link>.</p></div></div>
      <div className={styles.row}>
        <label htmlFor="new-cluster-region">Region</label>
        <div>
          <RoundedSelect
            id="new-cluster-region"
            aria-label="Cluster region"
            aria-describedby="cluster-region-help"
            value={region}
            onChange={event => setRegion(event.target.value)}
            disabled={!regionData?.defaultRegion}
            renderOption={(value, label) => (
              <span className={styles.regionOption}>
                <Image src={regionFlagPath(value)} width={20} height={14} alt="" aria-hidden="true" />
                <span>{label}</span>
              </span>
            )}
          >
            <option value="auto">Auto</option>
            {regionData?.regions.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </RoundedSelect>
          <p id="cluster-region-help" aria-live="polite">{regionError || (storageLabel
            ? (region === "auto" ? "Auto uses " : "Pollybase will use ") + storageLabel + " for new PollyDB records and tables."
            : "Checking available storage regions…")}</p>
        </div>
      </div>
      <div className={styles.row}>
        <label htmlFor="new-cluster-password">Password</label>
        <div>
          <div className={styles.password}>
            <input ref={password} id="new-cluster-password" type={visible ? "text" : "password"}
              placeholder="Enter a strong cluster password" autoComplete="new-password" minLength={12}
              maxLength={128} required onInput={event => checkPassword(event.currentTarget.value)}
              aria-invalid={strength > 0 && !passwordAllowed}
              aria-describedby={`cluster-password-strength cluster-password-help${hasSpecialCharacters ? " cluster-password-special" : ""}`} />
            <button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)}>
              {visible ? <EyeSlash size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div className={styles.strength} data-level={strength}>
            <div className={styles.track} role="meter" aria-label="Password strength"
              aria-valuemin={0} aria-valuemax={4} aria-valuenow={strength}
              aria-valuetext={clusterStrengthLabels[strength] || "No password entered"}>
              <span style={{transform: `scaleX(${strength / 4})`}} />
            </div>
            <div className={styles.strengthCaption} id="cluster-password-strength" aria-live="polite" aria-atomic="true">
              <span>{passwordAllowed ? "Meets the strength requirement" : "High strength or above required"}</span>
              <strong>{clusterStrengthLabels[strength]}</strong>
            </div>
          </div>
          <p id="cluster-password-help">{passwordAllowed
            ? "Used to authenticate control-plane connections and VPC agents."
            : passwordHint}</p>
          {hasSpecialCharacters && <p id="cluster-password-special" className={styles.passwordNotice} role="status">
            URL-encode special characters when building a connection URI. Use the original password to sign in.
          </p>}
        </div>
      </div>
      <section className={styles.optional}><button type="button" className={styles.disclosure} aria-expanded={expanded} aria-controls="cluster-context" onClick={() => setExpanded(!expanded)}>HELP IMPROVE POLLYBASE<CaretDown size={14} className={expanded ? styles.rotated : ""} /></button><p>Optional questions to tailor topology defaults and onboarding</p>
        <div id="cluster-context" hidden={!expanded} className={styles.context}>
          <div className={styles.contextRow}><label htmlFor="cluster-audience">Who is this cluster for?</label><select id="cluster-audience" name="audience" defaultValue="Personal">{audiences.map(value => <option key={value}>{value}</option>)}</select></div>
          <div className={styles.contextRow}><label htmlFor="cluster-use-case">What are you building?</label><select id="cluster-use-case" name="useCase" defaultValue={blueprint?.useCase ?? ""}><option value="">Select an option</option>{useCases.map(value => <option key={value}>{value}</option>)}</select></div>
          <div className={styles.contextRow}><label htmlFor="cluster-provider">Primary provider?</label><select id="cluster-provider" name="provider" defaultValue={blueprint?.provider ?? ""}><option value="">Select an option</option>{providers.map(value => <option key={value}>{value}</option>)}</select></div>
        </div>
      </section>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <footer className={styles.footer}><Link href={clusterPath(userId)} transitionTypes={["cluster-navigation"]} className={styles.cancel}>Cancel</Link><button type="submit" className={styles.submit} disabled={pending || !regionData?.defaultRegion || !passwordAllowed}>{pending ? "Creating…" : "Create cluster"}</button></footer>
    </form>
    <ClusterBlueprints userId={userId} />
    </div>
  </main>;
}

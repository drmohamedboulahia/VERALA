/** Field Ledger / VERALA V0.1 controlled update: Settings is the non-clinical documentation surface; clinical logic remains unchanged. */
import { Cloud, Database, FileCode2, FileText, Info, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusPill } from "@/components/StatusPill";
import { useAppState } from "@/contexts/AppState";
import { listClinicalRules } from "@/lib/local-db";
import type { ClinicalRule } from "@/lib/types";

const terminology = [
  ["CDSS", "Clinical Decision Support System."],
  ["Offline-first", "Core clinical functions remain available without network connectivity."],
  ["Local rule engine", "Clinical rules execute locally rather than requiring cloud execution."],
  ["Rule version", "The specific clinical rule version used to generate a recommendation."],
  ["Decision trace", "The sequence of rule evaluations leading to a recommendation."],
  ["Local configuration", "Facility or regional parameters applied without changing the underlying software."],
  ["Antimicrobial stewardship", "Structured support intended to improve antimicrobial selection and use."],
  ["Antimicrobial-use surveillance", "Structured capture of prescribing and consumption-related information."],
  ["AWaRe", "WHO Access, Watch, Reserve classification."],
];

export default function Settings() {
  const { clinician, preferences, setSimulatedOffline } = useAppState();
  const [rules, setRules] = useState<ClinicalRule[]>([]);

  useEffect(() => {
    listClinicalRules().then(setRules).catch(() => setRules([]));
  }, []);

  return (
    <AppShell eyebrow="Workspace configuration" title="Settings and rule ledger">
      <div className="settings-grid">
        <section className="panel">
          <div className="panel__eyebrow"><ShieldCheck size={18} />Local clinician profile</div>
          <h2>{clinician?.displayName || "Prototype clinician"}</h2>
          <dl className="simple-dl">
            <div><dt>Role</dt><dd>{clinician?.role || "Not set"}</dd></div>
            <div><dt>Facility</dt><dd>{clinician?.facility || "Not set"}</dd></div>
            <div><dt>Data handling</dt><dd>Synthetic, local-only</dd></div>
          </dl>
        </section>
        <section className="panel">
          <div className="panel__eyebrow"><Cloud size={18} />Future Firebase boundary</div>
          <h2>Not connected</h2>
          <p>Authentication, cloud synchronization, remote configuration, and persistence remain deliberately unconfigured. The rule engine does not require them.</p>
          <StatusPill tone="placeholder">Planned integration</StatusPill>
        </section>
        <section className="panel">
          <div className="panel__eyebrow"><Database size={18} />Offline presentation state</div>
          <h2>Local workspace preference</h2>
          <p>Use the simulation control to review how the prototype signals local-only use.</p>
          <button type="button" className="button button--secondary" onClick={() => setSimulatedOffline(!preferences.simulatedOffline)}>{preferences.simulatedOffline ? "Disable offline simulation" : "Enable offline simulation"}</button>
        </section>
      </div>

      <section className="about-verala panel" aria-labelledby="about-verala-title">
        <div className="panel__eyebrow"><Info size={18} />About VERALA</div>
        <div className="about-verala__grid">
          <div>
            <h2 id="about-verala-title">VERALA V0.1.0</h2>
            <p><strong>Functional research prototype.</strong> Clinical content is pending validation where applicable.</p>
            <p>VERALA combines <em>VERITAS</em>, the Latin word for truth, with “LA,” derived from the lead author’s surname, Boulahia. As a technical acronym, it represents Verification, Evidence, Reasoning, Adaptive, Local, and Action.</p>
          </div>
          <dl className="about-verala__principles">
            <div><dt>V · E · R</dt><dd>Verification · Evidence · Reasoning</dd></div>
            <div><dt>A · L · A</dt><dd>Adaptive · Local · Action</dd></div>
          </dl>
        </div>
      </section>

      <section className="terminology-panel panel" aria-labelledby="terminology-title">
        <div className="panel__eyebrow"><FileText size={18} />Terminology</div>
        <h2 id="terminology-title">Prototype terms</h2>
        <dl className="terminology-list">
          {terminology.map(([term, definition]) => <div key={term}><dt>{term}</dt><dd>{definition}</dd></div>)}
        </dl>
      </section>

      <section className="rule-ledger-panel">
        <div className="rule-ledger-panel__heading">
          <div><p className="eyebrow">Local structured JSON</p><h2>Installed placeholder rules</h2></div>
          <FileCode2 size={24} />
        </div>
        <div className="rule-ledger-list">
          {rules.map((rule) => <article key={rule.rule_id}><div><strong>{rule.title}</strong><small>{rule.rule_id}</small></div><span>{rule.version}</span><span>{rule.effective_date}</span><StatusPill tone="placeholder">{rule.status}</StatusPill></article>)}
        </div>
        <p className="rule-ledger-panel__note">All installed rules are synthetic placeholders. Replace them only through qualified clinical governance and version-controlled review.</p>
      </section>
    </AppShell>
  );
}

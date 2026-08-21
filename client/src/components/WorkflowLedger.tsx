/** Field Ledger style reminder: staged progression is represented as a readable clinical ledger, not a gamified progress bar. */
import { Check } from "lucide-react";
export const CONSULTATION_STEPS = ["Patient context", "Syndrome", "Assessment", "Safety review"] as const;
export function WorkflowLedger({ activeStep }: { activeStep: number }) { return <ol className="workflow-ledger" aria-label="Consultation progress">{CONSULTATION_STEPS.map((step, index) => { const done = index < activeStep; const active = index === activeStep; return <li key={step} className={`${done ? "is-complete" : ""} ${active ? "is-current" : ""}`}><span className="workflow-ledger__marker">{done ? <Check size={13} /> : index + 1}</span><span>{step}</span></li>; })}</ol>; }

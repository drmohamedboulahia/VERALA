/** Field Ledger style reminder: statuses are small evidence labels with clear, calm contrast. */
import { CloudOff, Radio, ShieldCheck, TriangleAlert } from "lucide-react";
export function StatusPill({ tone, children }: { tone: "offline" | "online" | "placeholder" | "alert"; children: React.ReactNode }) { const Icon = tone === "offline" ? CloudOff : tone === "online" ? Radio : tone === "alert" ? TriangleAlert : ShieldCheck; return <span className={`status-pill status-pill--${tone}`}><Icon size={14} strokeWidth={2.1} aria-hidden="true" />{children}</span>; }

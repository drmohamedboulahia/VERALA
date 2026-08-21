/** Field Ledger style reminder: the compact three-arc mark is prominent, practical, and never decorative noise. */
import { Link } from "wouter";
export const markUrl = "/manus-storage/verala-mark_cc852fad.png";
export function VeralaLogo({ compact = false }: { compact?: boolean }) { return <Link href="/" className="verala-logo" aria-label="VERALA home"><img src={markUrl} alt="" className="verala-mark" />{!compact && <span className="verala-wordmark"><strong>VERALA</strong><small>Clinical support, locally resilient</small></span>}</Link>; }

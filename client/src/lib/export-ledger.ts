/** Field Ledger style reminder: local-only, canonical-ID exports with zero network calls or translated strings. */
import type { AnswerValue, ConsultationRecord } from "./types";

export interface ExportedLedgerRow {
  id: string;
  caseCode: string;
  createdAt: string;
  updatedAt: string;
  clinicianId: string;
  clinicianLabel: string;
  facility: string;
  patientAgeBand: ConsultationRecord["patientAgeBand"];
  clinicalSetting: ConsultationRecord["clinicalSetting"];
  syndrome: ConsultationRecord["syndrome"];
  ruleId: string;
  ruleVersion: string;
  ruleStatus: ConsultationRecord["decision"]["rule"]["status"];
  criteriaMet: boolean;
  excluded: boolean;
  urgency: ConsultationRecord["decision"]["urgency"];
  triggeredRedFlagIds: string[];
  answers: Record<string, AnswerValue>;
  syncStatus: ConsultationRecord["syncStatus"];
  syntheticCase: true;
}

export interface ExportedLedgerPayload {
  schema: "verala-local-ledger-export/v1";
  syntheticOnly: true;
  exportedAt: string;
  recordCount: number;
  records: ExportedLedgerRow[];
}

export const CSV_COLUMNS = [
  "id",
  "caseCode",
  "createdAt",
  "updatedAt",
  "clinicianId",
  "clinicianLabel",
  "facility",
  "patientAgeBand",
  "clinicalSetting",
  "syndrome",
  "ruleId",
  "ruleVersion",
  "ruleStatus",
  "criteriaMet",
  "excluded",
  "urgency",
  "triggeredRedFlagIds",
  "answers",
  "syncStatus",
  "syntheticCase",
] as const;

export function toExportRow(record: ConsultationRecord): ExportedLedgerRow {
  return {
    id: record.id,
    caseCode: record.caseCode,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    clinicianId: record.clinicianId,
    clinicianLabel: record.clinicianLabel,
    facility: record.facility,
    patientAgeBand: record.patientAgeBand,
    clinicalSetting: record.clinicalSetting,
    syndrome: record.syndrome,
    ruleId: record.decision.rule.rule_id,
    ruleVersion: record.decision.rule.version,
    ruleStatus: record.decision.rule.status,
    criteriaMet: record.decision.criteriaMet,
    excluded: record.decision.excluded,
    urgency: record.decision.urgency,
    triggeredRedFlagIds: record.decision.triggeredRedFlags.map((flag) => flag.id),
    answers: record.answers,
    syncStatus: record.syncStatus,
    syntheticCase: record.syntheticCase,
  };
}

export function escapeCsvField(value: unknown): string {
  const stringValue = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

export function serializeLedgerJson(
  records: ConsultationRecord[],
  exportedAt: string = new Date().toISOString(),
): string {
  const payload: ExportedLedgerPayload = {
    schema: "verala-local-ledger-export/v1",
    syntheticOnly: true,
    exportedAt,
    recordCount: records.length,
    records: records.map(toExportRow),
  };
  return JSON.stringify(payload, null, 2);
}

export function serializeLedgerCsv(records: ConsultationRecord[]): string {
  const header = CSV_COLUMNS.join(",");
  const rows = records.map((record) => {
    const row = toExportRow(record);
    return CSV_COLUMNS.map((column) => {
      if (column === "triggeredRedFlagIds") {
        return escapeCsvField(row.triggeredRedFlagIds.join("; "));
      }
      if (column === "answers") {
        return escapeCsvField(JSON.stringify(row.answers));
      }
      return escapeCsvField(row[column]);
    }).join(",");
  });
  return [header, ...rows].join("\r\n");
}

export function buildExportFilename(format: "json" | "csv", date: Date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10);
  return `verala-synthetic-ledger-${stamp}.${format}`;
}

export function downloadLocalFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

import { describe, expect, it } from "vitest";
import {
  CSV_COLUMNS,
  buildExportFilename,
  escapeCsvField,
  serializeLedgerCsv,
  serializeLedgerJson,
} from "./export-ledger";
import { evaluateRule } from "./rule-engine";
import type { ConsultationRecord } from "./types";

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && csv[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field);
  rows.push(row);
  return rows;
}

function makeSampleRecord(overrides: Partial<ConsultationRecord> = {}): ConsultationRecord {
  const answers = overrides.answers ?? {
    diarrhea_acute_onset: true,
    diarrhea_severe_dehydration: true,
    diarrhea_blood_in_stool: false,
  };
  const syndrome = overrides.syndrome ?? "diarrhea";
  const decision = overrides.decision ?? evaluateRule(syndrome, answers);

  return {
    id: "rec-001",
    createdAt: "2026-12-19T12:00:00.000Z",
    updatedAt: "2026-12-19T12:00:00.000Z",
    clinicianId: "prototype-clinician",
    clinicianLabel: "Prototype Clinician",
    facility: "Primary care demonstration site",
    caseCode: "SYN-100001",
    patientAgeBand: "adult",
    clinicalSetting: "primary-care",
    syndrome,
    answers,
    decision,
    syncStatus: "local-only",
    syntheticCase: true,
    ...overrides,
  };
}

describe("VERALA local ledger export serialization", () => {
  it("escapes CSV fields containing commas, quotes, and newlines per RFC 4180", () => {
    expect(escapeCsvField("plain-value")).toBe("plain-value");
    expect(escapeCsvField("Clinic A, North")).toBe('"Clinic A, North"');
    expect(escapeCsvField('Dr. "Test" Clinician')).toBe('"Dr. ""Test"" Clinician"');
    expect(escapeCsvField("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCsvField(undefined)).toBe("");
  });

  it("serializes canonical synthetic consultation records to valid structured JSON", () => {
    const flagged = makeSampleRecord();
    const routine = makeSampleRecord({
      id: "rec-002",
      caseCode: "SYN-100002",
      syndrome: "ari",
      answers: {
        ari_duration_short: true,
        ari_breathing_distress: false,
        ari_reduced_consciousness: false,
      },
    });

    const json = serializeLedgerJson([flagged, routine], "2026-12-19T15:30:00.000Z");
    const parsed = JSON.parse(json);

    expect(parsed.schema).toBe("verala-local-ledger-export/v1");
    expect(parsed.syntheticOnly).toBe(true);
    expect(parsed.exportedAt).toBe("2026-12-19T15:30:00.000Z");
    expect(parsed.recordCount).toBe(2);
    expect(parsed.records[0]).toMatchObject({
      id: "rec-001",
      caseCode: "SYN-100001",
      syndrome: "diarrhea",
      ruleId: "verala-diarrhea-assessment-v0-1",
      ruleVersion: "0.1.0-placeholder",
      criteriaMet: true,
      excluded: flagged.decision.excluded,
      urgency: "red-flag",
      triggeredRedFlagIds: ["diarrhea-severe-dehydration"],
      syncStatus: "local-only",
      syntheticCase: true,
    });
    expect(parsed.records[1]).toMatchObject({
      id: "rec-002",
      syndrome: "ari",
      urgency: "routine-review",
      triggeredRedFlagIds: [],
    });
  });

  it("serializes CSV with proper escaping for embedded special characters and multiple red flags", () => {
    const tricky = makeSampleRecord({
      id: "rec-special",
      clinicianLabel: 'Dr. "A", Primary\nCare',
      facility: "Site 1, East Wing",
      answers: {
        diarrhea_acute_onset: true,
        diarrhea_severe_dehydration: true,
        diarrhea_blood_in_stool: true,
      },
    });

    const csv = serializeLedgerCsv([tricky]);
    const rows = parseCsv(csv);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual([...CSV_COLUMNS]);
    expect(rows[1]).toHaveLength(CSV_COLUMNS.length);

    const byCol = Object.fromEntries(CSV_COLUMNS.map((col, idx) => [col, rows[1][idx]]));
    expect(byCol.clinicianLabel).toBe('Dr. "A", Primary\nCare');
    expect(byCol.facility).toBe("Site 1, East Wing");
    expect(byCol.ruleId).toBe("verala-diarrhea-assessment-v0-1");
    expect(byCol.ruleVersion).toBe("0.1.0-placeholder");
    expect(byCol.urgency).toBe("red-flag");
    expect(byCol.triggeredRedFlagIds).toBe("diarrhea-severe-dehydration; diarrhea-blood-in-stool");
    expect(JSON.parse(byCol.answers)).toEqual({
      diarrhea_acute_onset: true,
      diarrhea_severe_dehydration: true,
      diarrhea_blood_in_stool: true,
    });
  });

  it("handles empty record lists and produces dated export filenames", () => {
    const csv = serializeLedgerCsv([]);
    expect(csv).toBe(CSV_COLUMNS.join(","));

    const json = JSON.parse(serializeLedgerJson([], "2026-12-19T00:00:00.000Z"));
    expect(json.recordCount).toBe(0);
    expect(json.records).toEqual([]);

    const date = new Date("2026-12-19T12:00:00.000Z");
    expect(buildExportFilename("json", date)).toBe("verala-synthetic-ledger-2026-12-19.json");
    expect(buildExportFilename("csv", date)).toBe("verala-synthetic-ledger-2026-12-19.csv");
  });
});

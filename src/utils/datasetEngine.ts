import readXlsxFile from "read-excel-file";
import { DEPARTMENT_DIRECTORY } from "../data/hospitalDirectory";
import {
  OpdVisitRecord,
  QueueStatus,
  ValidationIssue,
  ValidationReport,
  VisitType,
} from "../types/opd";

export const CANONICAL_COLUMNS = [
  "Visit_ID",
  "Visit_Date",
  "Department",
  "Visit_Type",
  "Appointment_Time",
  "Arrival_Time",
  "Registration_Start",
  "Registration_End",
  "Consultation_Start",
  "Consultation_End",
  "Exit_Time",
  "Registration_Wait_Min",
  "Registration_Process_Min",
  "Consultation_Wait_Min",
  "Consultation_Duration_Min",
  "Total_TAT_Min",
  "Satisfaction_Score",
  "Appointment_Status",
] as const;

export type CanonicalColumn = (typeof CANONICAL_COLUMNS)[number];

const COLUMN_ALIASES: Record<CanonicalColumn, string[]> = {
  Visit_ID: ["visit_id", "visitid", "id", "patient_visit_id", "opd_id", "token_id"],
  Visit_Date: ["visit_date", "date", "opd_date", "appointment_date"],
  Department: ["department", "dept", "speciality", "specialty", "clinic"],
  Visit_Type: ["visit_type", "type", "visit_mode", "category"],
  Appointment_Time: ["appointment_time", "appt_time", "scheduled_time", "slot_time"],
  Arrival_Time: ["arrival_time", "arrival", "check_in_time", "checkin"],
  Registration_Start: ["registration_start", "reg_start"],
  Registration_End: ["registration_end", "reg_end"],
  Consultation_Start: ["consultation_start", "consult_start", "doctor_start"],
  Consultation_End: ["consultation_end", "consult_end", "doctor_end"],
  Exit_Time: ["exit_time", "departure_time", "checkout_time"],
  Registration_Wait_Min: ["registration_wait_min", "reg_wait_min", "reg_wait"],
  Registration_Process_Min: ["registration_process_min", "reg_process_min", "reg_duration"],
  Consultation_Wait_Min: [
    "consultation_wait_min",
    "consult_wait_min",
    "waiting_time_min",
    "wait_min",
    "wait_time",
  ],
  Consultation_Duration_Min: [
    "consultation_duration_min",
    "consult_duration_min",
    "consultation_time",
    "consult_time",
  ],
  Total_TAT_Min: ["total_tat_min", "tat_min", "total_tat", "turnaround_time"],
  Satisfaction_Score: ["satisfaction_score", "satisfaction", "rating", "csat"],
  Appointment_Status: ["appointment_status", "appt_status", "status", "attendance_status"],
};

function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

export function inferColumnMapping(headers: string[]): {
  mapping: Record<string, string>; // canonical -> sourceHeader
  unmappedHeaders: string[];
} {
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const canonical of CANONICAL_COLUMNS) {
    const aliases = COLUMN_ALIASES[canonical];
    const match = headers.find((h) => {
      if (usedHeaders.has(h)) return false;
      const norm = normalizeHeader(h);
      return norm === normalizeHeader(canonical) || aliases.includes(norm);
    });
    if (match) {
      mapping[canonical] = match;
      usedHeaders.add(match);
    }
  }

  const unmappedHeaders = headers.filter((h) => !usedHeaders.has(h));
  return { mapping, unmappedHeaders };
}

export function parseCsvText(csvText: string): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const clean = csvText.replace(/^\uFEFF/, "");
  const lines: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    const next = clean[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        i++;
      }
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        lines.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== "")) {
      lines.push(currentRow);
    }
  }

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = lines[0].map((h, idx) => h || `Column_${idx + 1}`);
  const rows = lines.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = cells[idx] ?? "";
    });
    return obj;
  });

  return { headers, rows };
}

function formatCellValue(cell: unknown): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    // Check if Excel encoded a time-only value (1899-12-30 / 1899-12-31)
    if (cell.getUTCFullYear() <= 1900) {
      const hh = String(cell.getUTCHours()).padStart(2, "0");
      const mm = String(cell.getUTCMinutes()).padStart(2, "0");
      return `${hh}:${mm}`;
    }
    const yyyy = cell.getUTCFullYear();
    const mm = String(cell.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(cell.getUTCDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  return String(cell).trim();
}

export async function parseUploadedSpreadsheet(file: File): Promise<{
  headers: string[];
  rows: Record<string, string>[];
}> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    const rawGrid = await readXlsxFile(file);
    if (!rawGrid || rawGrid.length === 0) {
      return { headers: [], rows: [] };
    }
    const headers = rawGrid[0].map((cell, idx) => formatCellValue(cell) || `Column_${idx + 1}`);
    const rows = rawGrid
      .slice(1)
      .filter((r) => r.some((c) => formatCellValue(c) !== ""))
      .map((r) => {
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h] = formatCellValue(r[idx]);
        });
        return obj;
      });
    return { headers, rows };
  }

  const text = await file.text();
  return parseCsvText(text);
}

export function timeStringToMinutes(timeStr: string): number | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function normalizeDateString(raw: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    ) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    return null;
  }

  const slashMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    ) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }
  return null;
}

function parseOptionalNumber(raw: string): { value: number | null; valid: boolean } {
  if (raw === "" || raw === null || raw === undefined) {
    return { value: null, valid: true };
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return { value: null, valid: false };
  }
  return { value: num, valid: true };
}

export function buildTokenNumber(department: string, visitId: string, index: number): string {
  const deptInfo = DEPARTMENT_DIRECTORY.find(
    (d) => d.name.toLowerCase() === department.toLowerCase()
  );
  const prefix = deptInfo ? deptInfo.code : department.slice(0, 2).toUpperCase() || "OP";
  const digitsMatch = /(\d+)$/.exec(visitId);
  const num = digitsMatch ? digitsMatch[1].padStart(3, "0") : String(index + 1).padStart(3, "0");
  return `${prefix}-${num}`;
}

export function isNoShowStatus(status: string): boolean {
  return /no[- ]?show|absent|missed|cancelled/i.test(status || "");
}

function deriveInitialQueueStatus(
  appointmentStatus: string,
  consultEnd: string,
  consultStart: string,
  arrivalTime: string
): QueueStatus {
  if (isNoShowStatus(appointmentStatus)) return "No-show";
  if (consultEnd) return "Completed";
  if (consultStart) return "In Consultation";
  if (arrivalTime) return "Waiting";
  return "Scheduled";
}

export function validateAndTransformDataset(
  rawRows: Record<string, string>[],
  columnMapping: Record<string, string>,
  unmappedHeaders: string[],
  fileName: string
): {
  records: OpdVisitRecord[];
  report: ValidationReport;
} {
  const issues: ValidationIssue[] = [];
  const validRecords: OpdVisitRecord[] = [];
  const seenIds = new Set<string>();

  const summaryCounts = {
    duplicates: 0,
    missingValues: 0,
    invalidDates: 0,
    inconsistentRecords: 0,
    invalidNumbers: 0,
  };

  let quarantinedRowCount = 0;

  const getField = (row: Record<string, string>, canonical: CanonicalColumn): string => {
    const sourceCol = columnMapping[canonical];
    if (!sourceCol) return "";
    return (row[sourceCol] ?? "").trim();
  };

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2; // 1-indexed with header on row 1
    let rowHasBlockingError = false;

    const visitId = getField(row, "Visit_ID");
    const rawDate = getField(row, "Visit_Date");
    const department = getField(row, "Department");
    const rawVisitType = getField(row, "Visit_Type");
    const apptTime = getField(row, "Appointment_Time");
    const arrivalTime = getField(row, "Arrival_Time");
    const regStart = getField(row, "Registration_Start");
    const regEnd = getField(row, "Registration_End");
    const consultStart = getField(row, "Consultation_Start");
    const consultEnd = getField(row, "Consultation_End");
    const exitTime = getField(row, "Exit_Time");
    const apptStatus = getField(row, "Appointment_Status") || "Not applicable";

    const idLabel = visitId || `Row ${rowNumber}`;

    if (!visitId) {
      summaryCounts.missingValues++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Visit_ID",
        severity: "error",
        category: "missing",
        message: "Missing Visit_ID; row quarantined without inventing an ID.",
      });
      rowHasBlockingError = true;
    } else if (seenIds.has(visitId.toUpperCase())) {
      summaryCounts.duplicates++;
      issues.push({
        rowNumber,
        visitId,
        field: "Visit_ID",
        severity: "error",
        category: "duplicate",
        message: `Duplicate Visit_ID "${visitId}" detected; duplicate row quarantined.`,
      });
      rowHasBlockingError = true;
    } else {
      seenIds.add(visitId.toUpperCase());
    }

    const normalizedDate = normalizeDateString(rawDate);
    if (!rawDate) {
      summaryCounts.missingValues++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Visit_Date",
        severity: "error",
        category: "missing",
        message: "Missing Visit_Date.",
      });
      rowHasBlockingError = true;
    } else if (!normalizedDate) {
      summaryCounts.invalidDates++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Visit_Date",
        severity: "error",
        category: "invalid_date",
        message: `Invalid date format "${rawDate}" (expected YYYY-MM-DD or DD/MM/YYYY).`,
      });
      rowHasBlockingError = true;
    }

    if (!department) {
      summaryCounts.missingValues++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Department",
        severity: "error",
        category: "missing",
        message: "Missing Department name.",
      });
      rowHasBlockingError = true;
    }

    let visitType: VisitType = "Walk-in";
    if (/appoint/i.test(rawVisitType)) {
      visitType = "Appointment";
    } else if (/walk/i.test(rawVisitType)) {
      visitType = "Walk-in";
    } else if (!rawVisitType) {
      summaryCounts.missingValues++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Visit_Type",
        severity: "warning",
        category: "missing",
        message: "Missing Visit_Type; treated as Walk-in in audit preview.",
      });
    } else {
      summaryCounts.inconsistentRecords++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Visit_Type",
        severity: "warning",
        category: "inconsistent_record",
        message: `Unrecognized Visit_Type "${rawVisitType}".`,
      });
    }

    // Numeric checks
    const regWait = parseOptionalNumber(getField(row, "Registration_Wait_Min"));
    const regProc = parseOptionalNumber(getField(row, "Registration_Process_Min"));
    const consultWait = parseOptionalNumber(getField(row, "Consultation_Wait_Min"));
    const consultDur = parseOptionalNumber(getField(row, "Consultation_Duration_Min"));
    const totalTat = parseOptionalNumber(getField(row, "Total_TAT_Min"));
    const satisfaction = parseOptionalNumber(getField(row, "Satisfaction_Score"));

    const numChecks: Array<[string, { value: number | null; valid: boolean }]> = [
      ["Registration_Wait_Min", regWait],
      ["Registration_Process_Min", regProc],
      ["Consultation_Wait_Min", consultWait],
      ["Consultation_Duration_Min", consultDur],
      ["Total_TAT_Min", totalTat],
      ["Satisfaction_Score", satisfaction],
    ];

    for (const [field, res] of numChecks) {
      if (!res.valid) {
        summaryCounts.invalidNumbers++;
        issues.push({
          rowNumber,
          visitId: idLabel,
          field,
          severity: "warning",
          category: "invalid_number",
          message: `Non-numeric value in ${field}.`,
        });
      } else if (res.value !== null && res.value < 0) {
        summaryCounts.inconsistentRecords++;
        issues.push({
          rowNumber,
          visitId: idLabel,
          field,
          severity: "warning",
          category: "inconsistent_record",
          message: `Negative duration (${res.value}) in ${field}.`,
        });
      }
    }

    // Time consistency checks
    const arrivalMin = timeStringToMinutes(arrivalTime);
    const regStartMin = timeStringToMinutes(regStart);
    const regEndMin = timeStringToMinutes(regEnd);
    const consultStartMin = timeStringToMinutes(consultStart);
    const consultEndMin = timeStringToMinutes(consultEnd);
    const exitMin = timeStringToMinutes(exitTime);

    if (arrivalTime && arrivalMin === null) {
      summaryCounts.inconsistentRecords++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Arrival_Time",
        severity: "warning",
        category: "inconsistent_record",
        message: `Unrecognized Arrival_Time "${arrivalTime}".`,
      });
    }
    if (
      arrivalMin !== null &&
      consultStartMin !== null &&
      consultStartMin < arrivalMin
    ) {
      summaryCounts.inconsistentRecords++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Consultation_Start",
        severity: "warning",
        category: "inconsistent_record",
        message: `Consultation_Start (${consultStart}) is earlier than Arrival_Time (${arrivalTime}).`,
      });
    }
    if (
      consultStartMin !== null &&
      consultEndMin !== null &&
      consultEndMin < consultStartMin
    ) {
      summaryCounts.inconsistentRecords++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Consultation_End",
        severity: "warning",
        category: "inconsistent_record",
        message: `Consultation_End (${consultEnd}) is earlier than Consultation_Start (${consultStart}).`,
      });
    }
    if (consultEndMin !== null && exitMin !== null && exitMin < consultEndMin) {
      summaryCounts.inconsistentRecords++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Exit_Time",
        severity: "warning",
        category: "inconsistent_record",
        message: `Exit_Time (${exitTime}) is earlier than Consultation_End (${consultEnd}).`,
      });
    }
    if (regStartMin !== null && regEndMin !== null && regEndMin < regStartMin) {
      summaryCounts.inconsistentRecords++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Registration_End",
        severity: "warning",
        category: "inconsistent_record",
        message: `Registration_End (${regEnd}) is earlier than Registration_Start (${regStart}).`,
      });
    }
    if (visitType === "Walk-in" && apptTime) {
      summaryCounts.inconsistentRecords++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Appointment_Time",
        severity: "warning",
        category: "inconsistent_record",
        message: `Walk-in visit has Appointment_Time (${apptTime}) populated.`,
      });
    }
    if (visitType === "Appointment" && !apptTime && !isNoShowStatus(apptStatus)) {
      summaryCounts.missingValues++;
      issues.push({
        rowNumber,
        visitId: idLabel,
        field: "Appointment_Time",
        severity: "warning",
        category: "missing",
        message: "Appointment visit is missing Appointment_Time.",
      });
    }

    if (rowHasBlockingError) {
      quarantinedRowCount++;
      return;
    }

    const numericId = visitId.replace(/\D+/g, "") || String(idx + 1).padStart(3, "0");

    validRecords.push({
      Visit_ID: visitId,
      Visit_Date: normalizedDate!,
      Department: department,
      Visit_Type: visitType,
      Appointment_Time: apptTime,
      Arrival_Time: arrivalTime,
      Registration_Start: regStart,
      Registration_End: regEnd,
      Consultation_Start: consultStart,
      Consultation_End: consultEnd,
      Exit_Time: exitTime,
      Registration_Wait_Min: regWait.value,
      Registration_Process_Min: regProc.value,
      Consultation_Wait_Min: consultWait.value,
      Consultation_Duration_Min: consultDur.value,
      Total_TAT_Min: totalTat.value,
      Satisfaction_Score: satisfaction.value,
      Appointment_Status: apptStatus,
      Queue_Status: deriveInitialQueueStatus(
        apptStatus,
        consultEnd,
        consultStart,
        arrivalTime
      ),
      Token_Number: buildTokenNumber(department, visitId, idx),
      Synthetic_Patient_Label: `Synthetic Patient #${numericId}`,
    });
  });

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;

  return {
    records: validRecords,
    report: {
      fileName,
      loadedAt: new Date().toISOString(),
      totalRawRows: rawRows.length,
      validRowCount: validRecords.length,
      quarantinedRowCount,
      warningCount,
      errorCount,
      summaryCounts,
      columnMappingUsed: columnMapping,
      unmappedHeaders,
      issues,
    },
  };
}

export function exportRecordsToCsv(records: OpdVisitRecord[]): string {
  const headerLine = CANONICAL_COLUMNS.join(",");
  const rows = records.map((r) =>
    CANONICAL_COLUMNS.map((col) => {
      const val = r[col];
      const str = val === null || val === undefined ? "" : String(val);
      return str.includes(",") || str.includes('"')
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    }).join(",")
  );
  return [headerLine, ...rows].join("\n");
}

export function generateTemplateCsv(): string {
  const header = CANONICAL_COLUMNS.join(",");
  const sample1 =
    "OPD901,2026-12-12,General Medicine,Appointment,09:30,09:28,09:28,09:33,09:40,09:51,09:56,0,5,7,11,28,5,On time";
  const sample2 =
    "OPD902,2026-12-12,Orthopaedics,Walk-in,,09:45,09:48,09:54,10:12,10:22,10:28,3,6,18,10,43,4,Not applicable";
  const sample3 =
    "OPD903,2026-12-12,Paediatrics,Appointment,10:15,,,,,,,,,,,,,,,No-show";
  return [header, sample1, sample2, sample3].join("\n");
}

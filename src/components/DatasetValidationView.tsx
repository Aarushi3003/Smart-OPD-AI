import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Loader2,
  RotateCcw,
  Upload,
} from "lucide-react";
import { OpdVisitRecord, ValidationReport } from "../types/opd";
import {
  CANONICAL_COLUMNS,
  exportRecordsToCsv,
  generateTemplateCsv,
  inferColumnMapping,
  parseCsvText,
  parseUploadedSpreadsheet,
  validateAndTransformDataset,
} from "../utils/datasetEngine";

interface DatasetValidationViewProps {
  records: OpdVisitRecord[];
  report: ValidationReport | null;
  onApplyDataset: (records: OpdVisitRecord[], report: ValidationReport) => void;
  onResetToBundledDataset: () => void;
}

interface PendingUpload {
  fileName: string;
  headers: string[];
  rawRows: Record<string, string>[];
  mapping: Record<string, string>;
}

const SAMPLE_DIRTY_CSV = [
  "Visit_ID,Visit_Date,Department,Visit_Type,Appointment_Time,Arrival_Time,Registration_Start,Registration_End,Consultation_Start,Consultation_End,Exit_Time,Registration_Wait_Min,Registration_Process_Min,Consultation_Wait_Min,Consultation_Duration_Min,Total_TAT_Min,Satisfaction_Score,Appointment_Status",
  "OPD901,2026-12-12,General Medicine,Appointment,09:15,09:12,09:12,09:17,09:20,09:31,09:35,0,5,3,11,23,5,On time",
  "OPD901,2026-12-12,General Medicine,Appointment,09:30,09:28,09:28,09:33,09:35,09:45,09:50,0,5,2,10,22,4,On time",
  "OPD902,invalid-date,Orthopaedics,Walk-in,,09:40,09:40,09:45,09:55,10:06,10:12,0,5,10,11,32,4,Not applicable",
  ",2026-12-12,Paediatrics,Walk-in,,10:00,10:00,10:04,10:08,10:19,10:24,0,4,4,11,24,5,Not applicable",
  "OPD903,2026-12-12,Dermatology,Appointment,10:30,10:45,10:45,10:50,10:40,10:52,10:58,0,5,-10,12,13,3,Late",
  "OPD904,2026-12-12,Gynaecology,Appointment,11:00,,,,,,,,,,,,,,,No-show",
].join("\n");

function triggerCsvDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const DatasetValidationView: React.FC<DatasetValidationViewProps> = ({
  records,
  report,
  onApplyDataset,
  onResetToBundledDataset,
}) => {
  const [parsing, setParsing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null);
  const [issueFilter, setIssueFilter] = useState<"all" | "error" | "warning">("all");

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    setParsing(true);
    try {
      const { headers, rows } = await parseUploadedSpreadsheet(file);
      if (headers.length === 0 || rows.length === 0) {
        throw new Error(
          "The uploaded file appears empty or has no data rows beneath the header."
        );
      }
      const { mapping } = inferColumnMapping(headers);
      setPendingUpload({
        fileName: file.name,
        headers,
        rawRows: rows,
        mapping,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : "Unable to parse the uploaded CSV or Excel file."
      );
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmMappingAndValidate = () => {
    if (!pendingUpload) return;
    const mappedSourceSet = new Set(Object.values(pendingUpload.mapping));
    const unmapped = pendingUpload.headers.filter((h) => !mappedSourceSet.has(h));
    const { records: validated, report: nextReport } = validateAndTransformDataset(
      pendingUpload.rawRows,
      pendingUpload.mapping,
      unmapped,
      pendingUpload.fileName
    );

    if (validated.length === 0) {
      setUploadError(
        "All rows in the uploaded file failed critical validation checks (missing Visit_ID, Visit_Date, or Department). Please inspect your column mapping or file format."
      );
      return;
    }

    onApplyDataset(validated, nextReport);
    setPendingUpload(null);
  };

  const handleRunValidationDemo = () => {
    setUploadError(null);
    const { headers, rows } = parseCsvText(SAMPLE_DIRTY_CSV);
    const { mapping, unmappedHeaders } = inferColumnMapping(headers);
    const { records: validated, report: nextReport } = validateAndTransformDataset(
      rows,
      mapping,
      unmappedHeaders,
      "Validation_Test_Sample.csv"
    );
    onApplyDataset(validated, nextReport);
  };

  const filteredIssues = (report?.issues ?? []).filter((i) =>
    issueFilter === "all" ? true : i.severity === issueFilter
  );

  return (
    <div className="space-y-6">
      {/* Upload & Google Sheets Export Instructions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                CSV & Excel Dataset Import
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload `.csv` or `.xlsx` files exported from Google Sheets or Excel.
                Original data is validated without inventing missing rows.
              </p>
            </div>
            <FileSpreadsheet className="w-5 h-5 text-sky-700" />
          </div>

          <label className="mt-4 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-sky-500 rounded-xl p-8 cursor-pointer bg-slate-50/70 hover:bg-sky-50/40 transition-colors">
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelected(f);
                e.target.value = "";
              }}
            />
            {parsing ? (
              <div className="flex items-center gap-2 text-sm text-sky-700 font-medium">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Parsing spreadsheet columns...</span>
              </div>
            ) : (
              <>
                <Upload className="w-7 h-7 text-sky-600 mb-2" />
                <span className="text-sm font-semibold text-slate-900">
                  Click to choose a CSV or Excel (.xlsx) file
                </span>
                <span className="text-xs text-slate-500 mt-1">
                  Supports Google Sheets exports (File → Download → CSV / Excel)
                </span>
              </>
            )}
          </label>

          {uploadError && (
            <div className="mt-4 p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onResetToBundledDataset}
              className="px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Load Bundled 500-Visit Dataset</span>
            </button>

            <button
              type="button"
              onClick={handleRunValidationDemo}
              className="px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Test Validation with Dirty Sample</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerCsvDownload("SmartOPD_Template.csv", generateTemplateCsv())
              }
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV Template</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerCsvDownload(
                  "SmartOPD_Active_Dataset.csv",
                  exportRecordsToCsv(records)
                )
              }
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Active CSV ({records.length})</span>
            </button>
          </div>
        </section>

        {/* Active Dataset Audit Summary */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-base font-semibold text-slate-900 pb-4 border-b border-slate-100">
            Active Dataset Validation Summary
          </h2>

          {report ? (
            <div className="mt-4 space-y-4">
              <div className="text-xs text-slate-600">
                Active Source:{" "}
                <strong className="text-slate-900">{report.fileName}</strong>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-slate-500">Total Raw Rows</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                    {report.totalRawRows}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/60">
                  <div className="text-emerald-800">Valid Loaded Rows</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-emerald-800 mt-0.5">
                    {report.validRowCount}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-red-200 bg-red-50/50">
                  <div className="text-red-800">Quarantined Errors</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-red-800 mt-0.5">
                    {report.quarantinedRowCount}
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/50">
                  <div className="text-amber-800">Consistency Warnings</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-amber-800 mt-0.5">
                    {report.warningCount}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Duplicate Visit IDs</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {report.summaryCounts.duplicates}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Missing Required Values</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {report.summaryCounts.missingValues}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Invalid Dates</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {report.summaryCounts.invalidDates}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Inconsistent Timestamps / Numbers</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {report.summaryCounts.inconsistentRecords +
                      report.summaryCounts.invalidNumbers}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-xs text-slate-500">
              Loading validation summary...
            </div>
          )}
        </section>
      </div>

      {/* Column Mapping Review Step (shown when user uploads a new file) */}
      {pendingUpload && (
        <section className="bg-white rounded-xl border border-sky-300 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Verify Column Mapping for {pendingUpload.fileName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {pendingUpload.rawRows.length} rows detected across{" "}
                {pendingUpload.headers.length} columns. Confirm or adjust column
                mapping before applying.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingUpload(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmMappingAndValidate}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
              >
                Validate & Load Dataset
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {CANONICAL_COLUMNS.map((canonical) => (
              <div
                key={canonical}
                className="p-3 rounded-lg border border-slate-200 bg-slate-50/70"
              >
                <label className="block font-mono font-semibold text-slate-800 mb-1">
                  {canonical}
                </label>
                <select
                  value={pendingUpload.mapping[canonical] ?? ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPendingUpload((prev) => {
                      if (!prev) return prev;
                      const nextMap = { ...prev.mapping };
                      if (val) {
                        nextMap[canonical] = val;
                      } else {
                        delete nextMap[canonical];
                      }
                      return { ...prev, mapping: nextMap };
                    });
                  }}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="">-- Not Mapped --</option>
                  {pendingUpload.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Validation Issues Audit Table */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Data Integrity Audit Log
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every missing value, duplicate ID, invalid date, or timestamp discrepancy
              is surfaced here without modifying your source records.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {(["all", "error", "warning"] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setIssueFilter(level)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors capitalize ${
                  issueFilter === level
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredIssues.length === 0 ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Zero {issueFilter === "all" ? "validation issues" : `${issueFilter}s`}{" "}
                found in the active dataset. All records passed schema and consistency
                checks.
              </span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Row</th>
                  <th className="py-2 px-3 font-medium">Visit ID</th>
                  <th className="py-2 px-3 font-medium">Severity</th>
                  <th className="py-2 px-3 font-medium">Category</th>
                  <th className="py-2 px-3 font-medium">Field</th>
                  <th className="py-2 pl-3 font-medium">Diagnostic Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIssues.slice(0, 100).map((issue, idx) => (
                  <tr key={`${issue.rowNumber}-${issue.field}-${idx}`}>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-700">
                      {issue.rowNumber}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-900">
                      {issue.visitId}
                    </td>
                    <td className="py-2.5 px-3">
                      {issue.severity === "error" ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <AlertCircle className="w-3.5 h-3.5" /> Error
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" /> Warning
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{issue.category}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-800">
                      {issue.field}
                    </td>
                    <td className="py-2.5 pl-3 text-slate-700">{issue.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};

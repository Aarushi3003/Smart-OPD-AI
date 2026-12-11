import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  ClipboardList,
  Database,
  Loader2,
  Menu,
  MessageSquareHeart,
  ShieldAlert,
  Stethoscope,
  X,
} from "lucide-react";
import { AdminDashboardView } from "./components/AdminDashboardView";
import { ArchitectureGuideView } from "./components/ArchitectureGuideView";
import { DatasetValidationView } from "./components/DatasetValidationView";
import { PatientAssistantView } from "./components/PatientAssistantView";
import { ReceptionistDashboardView } from "./components/ReceptionistDashboardView";
import {
  OpdVisitRecord,
  QueueStatus,
  ValidationReport,
  VisitType,
} from "./types/opd";
import {
  buildTokenNumber,
  inferColumnMapping,
  parseCsvText,
  validateAndTransformDataset,
} from "./utils/datasetEngine";
import { computeOpdKpis } from "./utils/kpiCalculator";

type WorkspaceTab =
  | "admin"
  | "receptionist"
  | "patient"
  | "dataset"
  | "architecture";

const BUNDLED_DATASET_URL = "/assets/aistudio/SmartOPD_Synthetic_Visits_13f41ba3";

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "admin",
    label: "Hospital Administrator",
    subtitle: "7 KPIs, Charts & Gemini AI",
    icon: BarChart3,
  },
  {
    id: "receptionist",
    label: "Receptionist Desk",
    subtitle: "Tokens, Queue & Triage Flow",
    icon: ClipboardList,
  },
  {
    id: "patient",
    label: "Patient Assistant",
    subtitle: "Lookup, Wait & Multilingual AI",
    icon: MessageSquareHeart,
  },
  {
    id: "dataset",
    label: "Dataset & Validation",
    subtitle: "CSV / Excel Import & Audit",
    icon: Database,
  },
  {
    id: "architecture",
    label: "Architecture & Guide",
    subtitle: "Formulas, Privacy & Testing",
    icon: BookOpen,
  },
];

function nowTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("admin");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [baseRecords, setBaseRecords] = useState<OpdVisitRecord[]>([]);
  const [records, setRecords] = useState<OpdVisitRecord[]>([]);
  const [validationReport, setValidationReport] = useState<ValidationReport | null>(
    null
  );
  const [loadingDataset, setLoadingDataset] = useState(true);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [hasSessionModifications, setHasSessionModifications] = useState(false);

  const loadBundledDataset = useCallback(async () => {
    setLoadingDataset(true);
    setDatasetError(null);
    try {
      const res = await fetch(BUNDLED_DATASET_URL);
      if (!res.ok) {
        throw new Error(`Failed to fetch bundled dataset (HTTP ${res.status}).`);
      }
      const csvText = await res.text();
      const { headers, rows } = parseCsvText(csvText);
      const { mapping, unmappedHeaders } = inferColumnMapping(headers);
      const { records: parsed, report } = validateAndTransformDataset(
        rows,
        mapping,
        unmappedHeaders,
        "SmartOPD_Synthetic_Visits_500.csv"
      );
      setBaseRecords(parsed);
      setRecords(parsed);
      setValidationReport(report);
      setHasSessionModifications(false);
    } catch (err) {
      setDatasetError(
        err instanceof Error ? err.message : "Unable to load bundled synthetic dataset."
      );
    } finally {
      setLoadingDataset(false);
    }
  }, []);

  useEffect(() => {
    loadBundledDataset();
  }, [loadBundledDataset]);

  const globalKpis = useMemo(() => computeOpdKpis(records), [records]);

  const generateNextVisitId = useCallback((existing: OpdVisitRecord[]): string => {
    let maxNum = existing.length;
    for (const r of existing) {
      const m = /^OPD(\d+)$/i.exec(r.Visit_ID.trim());
      if (m) {
        const n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    }
    return `OPD${String(maxNum + 1).padStart(3, "0")}`;
  }, []);

  const handleRegisterPatient = useCallback(
    (payload: {
      department: string;
      visitType: VisitType;
      visitDate: string;
      appointmentTime: string;
      initialStatus: QueueStatus;
      syntheticLabel: string;
    }): OpdVisitRecord => {
      const nextId = generateNextVisitId(records);
      const nowStr = nowTimeHHMM();
      const isScheduledOnly = payload.initialStatus === "Scheduled";
      const isCompleted = payload.initialStatus === "Completed";

      const createdRecord: OpdVisitRecord = {
        Visit_ID: nextId,
        Visit_Date: payload.visitDate,
        Department: payload.department,
        Visit_Type: payload.visitType,
        Appointment_Time:
          payload.visitType === "Appointment" ? payload.appointmentTime : "",
        Arrival_Time: isScheduledOnly ? "" : nowStr,
        Registration_Start: isScheduledOnly ? "" : nowStr,
        Registration_End: isScheduledOnly ? "" : nowStr,
        Consultation_Start:
          payload.initialStatus === "In Consultation" || isCompleted ? nowStr : "",
        Consultation_End: isCompleted ? nowStr : "",
        Exit_Time: isCompleted ? nowStr : "",
        Registration_Wait_Min: isScheduledOnly ? null : 1,
        Registration_Process_Min: isScheduledOnly ? null : 4,
        Consultation_Wait_Min: isScheduledOnly ? null : 0,
        Consultation_Duration_Min: isCompleted ? 10 : null,
        Total_TAT_Min: isCompleted ? 15 : null,
        Satisfaction_Score: null,
        Appointment_Status:
          payload.visitType === "Appointment" ? "On time" : "Not applicable",
        Queue_Status: payload.initialStatus,
        Token_Number: buildTokenNumber(payload.department, nextId, records.length),
        Synthetic_Patient_Label: payload.syntheticLabel,
        isLiveEntry: true,
      };

      setRecords((prev) => [...prev, createdRecord]);
      setHasSessionModifications(true);
      return createdRecord;
    },
    [generateNextVisitId, records]
  );

  const handleBookFromPatientAssistant = useCallback(
    (payload: {
      department: string;
      preferredTime: string;
      visitDate: string;
      noteLabel: string;
    }) => {
      return handleRegisterPatient({
        department: payload.department,
        visitType: "Appointment",
        visitDate: payload.visitDate,
        appointmentTime: payload.preferredTime,
        initialStatus: "Scheduled",
        syntheticLabel: payload.noteLabel,
      });
    },
    [handleRegisterPatient]
  );

  const handleUpdateQueueStatus = useCallback(
    (visitId: string, nextStatus: QueueStatus) => {
      const nowStr = nowTimeHHMM();
      setRecords((prev) =>
        prev.map((row) => {
          if (row.Visit_ID !== visitId) return row;

          let nextApptStatus = row.Appointment_Status;
          if (nextStatus === "No-show") {
            nextApptStatus = "No-show";
          } else if (
            row.Visit_Type === "Appointment" &&
            row.Appointment_Status === "No-show"
          ) {
            nextApptStatus = "On time";
          }

          return {
            ...row,
            Queue_Status: nextStatus,
            Appointment_Status: nextApptStatus,
            Arrival_Time:
              nextStatus !== "Scheduled" && nextStatus !== "No-show" && !row.Arrival_Time
                ? nowStr
                : row.Arrival_Time,
            Consultation_Start:
              (nextStatus === "In Consultation" || nextStatus === "Completed") &&
              !row.Consultation_Start
                ? nowStr
                : row.Consultation_Start,
            Consultation_End:
              nextStatus === "Completed" && !row.Consultation_End
                ? nowStr
                : row.Consultation_End,
            Exit_Time:
              nextStatus === "Completed" && !row.Exit_Time ? nowStr : row.Exit_Time,
            Consultation_Duration_Min:
              nextStatus === "Completed" && row.Consultation_Duration_Min === null
                ? 10
                : row.Consultation_Duration_Min,
            Total_TAT_Min:
              nextStatus === "Completed" && row.Total_TAT_Min === null
                ? (row.Registration_Wait_Min ?? 2) +
                  (row.Registration_Process_Min ?? 4) +
                  (row.Consultation_Wait_Min ?? 8) +
                  10
                : row.Total_TAT_Min,
          };
        })
      );
      setHasSessionModifications(true);
    },
    []
  );

  const handleStageLiveShiftDemo = useCallback(() => {
    setRecords((prev) => {
      if (prev.length < 8) return prev;
      const startIdx = Math.max(0, prev.length - 8);
      const demoStatuses: QueueStatus[] = [
        "Scheduled",
        "Scheduled",
        "Arrived",
        "Waiting",
        "Waiting",
        "Waiting",
        "In Consultation",
        "In Consultation",
      ];
      return prev.map((row, idx) => {
        if (idx < startIdx) return row;
        const status = demoStatuses[idx - startIdx] || "Waiting";
        return {
          ...row,
          Queue_Status: status,
        };
      });
    });
    setHasSessionModifications(true);
  }, []);

  const handleResetToOriginalDataset = useCallback(() => {
    setRecords(baseRecords);
    setHasSessionModifications(false);
  }, [baseRecords]);

  const handleApplyUploadedDataset = useCallback(
    (nextRecords: OpdVisitRecord[], nextReport: ValidationReport) => {
      setBaseRecords(nextRecords);
      setRecords(nextRecords);
      setValidationReport(nextReport);
      setHasSessionModifications(false);
    },
    []
  );

  const activeNavMeta =
    NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sidebar Navigation (Desktop fixed, Mobile slide-over) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 truncate">
                SmartOPD AI
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Aarogya Multispeciality
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg flex items-start gap-3 transition-colors ${
                  isActive
                    ? "bg-sky-50 text-sky-900 border border-sky-200"
                    : "text-slate-700 hover:bg-slate-50 border border-transparent"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    isActive ? "text-sky-700" : "text-slate-400"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{item.label}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1.5">
          <div className="font-semibold text-slate-700">Academic Demo Safeguard</div>
          <p className="leading-relaxed">
            Synthetic OPD records only. Not for clinical diagnosis, prescriptions, or
            production patient care.
          </p>
        </div>
      </aside>

      {/* Mobile backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 zones, single-line controls */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0 hidden sm:inline">
                Aarogya Multispeciality Hospital
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-sky-800 truncate">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            <span>{globalKpis.totalOpdVisits} visits</span>
            <span aria-hidden="true">·</span>
            <span>{globalKpis.scheduledAppointmentsTotal} appointments</span>
            <span aria-hidden="true">·</span>
            <span>{globalKpis.avgTotalWaitMin}m avg wait</span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("dataset")}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Upload CSV / Excel
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {/* Responsible AI & Academic Banner */}
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                <strong className="text-slate-900">Academic Demonstration:</strong>{" "}
                Synthetic demonstration data loaded (
                <span className="font-mono">
                  {validationReport?.fileName ?? "SmartOPD_Synthetic_Visits_500.csv"}
                </span>
                ). Administrative insights require human review.
              </span>
            </div>
            {hasSessionModifications && (
              <span className="text-sky-700 font-medium">
                Live session queue edits active
              </span>
            )}
          </div>

          {loadingDataset ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
              <span>Loading and validating 500 synthetic OPD records...</span>
            </div>
          ) : datasetError ? (
            <div className="bg-white rounded-xl border border-red-200 p-8 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-red-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">
                Unable to load default dataset
              </div>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                {datasetError}
              </p>
              <button
                type="button"
                onClick={loadBundledDataset}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
              >
                Retry Loading Dataset
              </button>
            </div>
          ) : (
            <>
              {activeTab === "admin" && (
                <AdminDashboardView
                  records={records}
                  datasetName={
                    validationReport?.fileName ?? "SmartOPD_Synthetic_Visits_500.csv"
                  }
                />
              )}

              {activeTab === "receptionist" && (
                <ReceptionistDashboardView
                  records={records}
                  kpis={globalKpis}
                  onRegisterPatient={handleRegisterPatient}
                  onUpdateQueueStatus={handleUpdateQueueStatus}
                  onStageLiveShiftDemo={handleStageLiveShiftDemo}
                  onResetToOriginalDataset={handleResetToOriginalDataset}
                  hasSessionModifications={hasSessionModifications}
                />
              )}

              {activeTab === "patient" && (
                <PatientAssistantView
                  records={records}
                  kpis={globalKpis}
                  onBookSyntheticAppointment={handleBookFromPatientAssistant}
                />
              )}

              {activeTab === "dataset" && (
                <DatasetValidationView
                  records={records}
                  report={validationReport}
                  onApplyDataset={handleApplyUploadedDataset}
                  onResetToBundledDataset={loadBundledDataset}
                />
              )}

              {activeTab === "architecture" && <ArchitectureGuideView />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

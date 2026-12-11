import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Printer,
  RotateCcw,
  Search,
  Ticket,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { DEPARTMENT_DIRECTORY } from "../data/hospitalDirectory";
import { OpdKpiSummary, OpdVisitRecord, QueueStatus, VisitType } from "../types/opd";

interface ReceptionistDashboardViewProps {
  records: OpdVisitRecord[];
  kpis: OpdKpiSummary;
  onRegisterPatient: (payload: {
    department: string;
    visitType: VisitType;
    visitDate: string;
    appointmentTime: string;
    initialStatus: QueueStatus;
    syntheticLabel: string;
  }) => OpdVisitRecord;
  onUpdateQueueStatus: (visitId: string, nextStatus: QueueStatus) => void;
  onStageLiveShiftDemo: () => void;
  onResetToOriginalDataset: () => void;
  hasSessionModifications: boolean;
}

type VisitTab = "active" | "all" | "appointments" | "walkins";

export const ReceptionistDashboardView: React.FC<ReceptionistDashboardViewProps> = ({
  records,
  kpis,
  onRegisterPatient,
  onUpdateQueueStatus,
  onStageLiveShiftDemo,
  onResetToOriginalDataset,
  hasSessionModifications,
}) => {
  const uniqueDates = useMemo(
    () => Array.from(new Set(records.map((r) => r.Visit_Date))).sort(),
    [records]
  );

  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [selectedDept, setSelectedDept] = useState<string>("all");
  const [visitTab, setVisitTab] = useState<VisitTab>("all");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const pageSize = 20;

  // Registration form state
  const [regDept, setRegDept] = useState<string>(DEPARTMENT_DIRECTORY[0].name);
  const [regType, setRegType] = useState<VisitType>("Walk-in");
  const [regDate, setRegDate] = useState<string>(
    () => uniqueDates[uniqueDates.length - 1] || "2026-12-11"
  );
  const [regApptTime, setRegApptTime] = useState<string>("11:00");
  const [regStatus, setRegStatus] = useState<QueueStatus>("Waiting");
  const [regLabel, setRegLabel] = useState<string>("Synthetic Walk-in Visitor");
  const [newlyIssuedToken, setNewlyIssuedToken] = useState<OpdVisitRecord | null>(
    null
  );
  const [tokenModalRecord, setTokenModalRecord] = useState<OpdVisitRecord | null>(
    null
  );

  const activeQueueCount = useMemo(
    () =>
      records.filter(
        (r) =>
          r.Queue_Status === "Scheduled" ||
          r.Queue_Status === "Arrived" ||
          r.Queue_Status === "Waiting" ||
          r.Queue_Status === "In Consultation"
      ).length,
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records
      .filter((r) => {
        if (selectedDate !== "all" && r.Visit_Date !== selectedDate) return false;
        if (selectedDept !== "all" && r.Department !== selectedDept) return false;
        if (visitTab === "active") {
          if (
            r.Queue_Status !== "Scheduled" &&
            r.Queue_Status !== "Arrived" &&
            r.Queue_Status !== "Waiting" &&
            r.Queue_Status !== "In Consultation"
          ) {
            return false;
          }
        } else if (visitTab === "appointments" && r.Visit_Type !== "Appointment") {
          return false;
        } else if (visitTab === "walkins" && r.Visit_Type !== "Walk-in") {
          return false;
        }
        if (q) {
          const hay = `${r.Visit_ID} ${r.Token_Number} ${r.Department} ${r.Synthetic_Patient_Label} ${r.Queue_Status} ${r.Appointment_Status}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice()
      .reverse(); // Show newest / live registrations first
  }, [records, selectedDate, selectedDept, visitTab, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filteredRecords.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRecords, safePage]
  );

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const created = onRegisterPatient({
      department: regDept,
      visitType: regType,
      visitDate: regDate || uniqueDates[uniqueDates.length - 1] || "2026-12-11",
      appointmentTime: regType === "Appointment" ? regApptTime : "",
      initialStatus: regType === "Appointment" && regStatus === "Waiting" ? "Arrived" : regStatus,
      syntheticLabel: regLabel.trim() || "Synthetic OPD Visitor",
    });
    setNewlyIssuedToken(created);
    setTokenModalRecord(created);
    setPage(1);
  };

  const overcrowdedDepts = kpis.departmentStats.filter((d) => d.isOvercrowded);

  return (
    <div className="space-y-6">
      {/* Top Department-Wise Queue & Overcrowding Monitor */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Department Queue & Overcrowding Monitor
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live queue counts and verified department congestion thresholds across{" "}
              {kpis.departmentStats.length} OPD clinics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onStageLiveShiftDemo();
                setVisitTab("active");
                setPage(1);
              }}
              className="px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Stage Active Shift Queue</span>
            </button>
            {hasSessionModifications && (
              <button
                type="button"
                onClick={onResetToOriginalDataset}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Original Dataset</span>
              </button>
            )}
          </div>
        </div>

        {overcrowdedDepts.length > 0 && (
          <div className="mt-4 p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 flex items-start gap-3 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">
                Overcrowded Departments Detected ({overcrowdedDepts.length}):
              </span>{" "}
              {overcrowdedDepts
                .map(
                  (d) =>
                    `${d.department} (${d.avgTotalWaitMin}m avg wait, peak ${d.maxConsultWaitMin}m)`
                )
                .join(" · ")}
              . Consider redirecting walk-in overflow or opening an auxiliary counter.
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {kpis.departmentStats.map((dept) => (
            <button
              key={dept.department}
              type="button"
              onClick={() => {
                setSelectedDept(
                  selectedDept === dept.department ? "all" : dept.department
                );
                setPage(1);
              }}
              className={`text-left p-4 rounded-xl border transition-colors ${
                selectedDept === dept.department
                  ? "border-sky-500 bg-sky-50/60"
                  : dept.isOvercrowded
                  ? "border-amber-200 bg-amber-50/30 hover:bg-amber-50/60"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {dept.department}
                </div>
                {dept.isOvercrowded ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <div>
                  <div className="text-[11px] text-slate-500">Active Waiting</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
                    {dept.activeQueueCount}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-500">In Consult</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-sky-700">
                    {dept.inConsultationCount}
                  </div>
                </div>
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span
                  className={
                    dept.isOvercrowded
                      ? "font-semibold text-amber-700"
                      : "text-emerald-700 font-medium"
                  }
                >
                  {dept.isOvercrowded ? "Overcrowded" : "Balanced"}
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  {dept.avgTotalWaitMin}m avg wait
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Register Synthetic Patient & Generate Token Form */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-sky-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Register Synthetic Patient & Generate OPD Token
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Synthetic demo records only — do not enter real patient names or clinical
            notes.
          </span>
        </div>

        <form
          onSubmit={handleRegisterSubmit}
          className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Department
            </label>
            <select
              value={regDept}
              onChange={(e) => setRegDept(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {DEPARTMENT_DIRECTORY.map((d) => (
                <option key={d.code} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Visit Type
            </label>
            <select
              value={regType}
              onChange={(e) => {
                const v = e.target.value as VisitType;
                setRegType(v);
                setRegStatus(v === "Appointment" ? "Scheduled" : "Waiting");
              }}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="Walk-in">Walk-in</option>
              <option value="Appointment">Appointment</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Visit Date
            </label>
            <input
              type="date"
              value={regDate}
              onChange={(e) => setRegDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {regType === "Appointment" ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Scheduled Time
              </label>
              <input
                type="time"
                value={regApptTime}
                onChange={(e) => setRegApptTime(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Initial Queue Stage
              </label>
              <select
                value={regStatus}
                onChange={(e) => setRegStatus(e.target.value as QueueStatus)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="Arrived">Arrived</option>
                <option value="Waiting">Waiting</option>
                <option value="In Consultation">In Consultation</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Synthetic Visitor Tag
            </label>
            <input
              type="text"
              value={regLabel}
              onChange={(e) => setRegLabel(e.target.value)}
              maxLength={45}
              placeholder="Synthetic Visitor"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <button
              type="submit"
              className="w-full px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
            >
              <ClipboardPlus className="w-4 h-4" />
              <span>Issue OPD Token</span>
            </button>
          </div>
        </form>

        {newlyIssuedToken && (
          <div className="mt-4 p-3.5 rounded-lg border border-teal-200 bg-teal-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-teal-950">
              <span className="font-semibold">Token Issued:</span>{" "}
              <span className="font-mono font-bold text-teal-800">
                {newlyIssuedToken.Token_Number}
              </span>{" "}
              ({newlyIssuedToken.Visit_ID}) · {newlyIssuedToken.Department} ·{" "}
              {newlyIssuedToken.Visit_Type} · Stage:{" "}
              <span className="font-semibold">{newlyIssuedToken.Queue_Status}</span>
            </div>
            <button
              type="button"
              onClick={() => setTokenModalRecord(newlyIssuedToken)}
              className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-white border border-teal-300 rounded-md hover:bg-teal-50 whitespace-nowrap shrink-0"
            >
              View Token Slip
            </button>
          </div>
        )}
      </section>

      {/* Scheduled Appointments, Walk-Ins & Queue Management Table */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {(
              [
                ["all", `All Visits (${records.length})`],
                ["active", `Active Queue (${activeQueueCount})`],
                ["appointments", "Scheduled Appointments"],
                ["walkins", "Walk-in Visits"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setVisitTab(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  visitTab === key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, token, status..."
                aria-label="Search OPD queue"
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 w-48"
              />
            </div>

            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Department"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">All Departments</option>
              {DEPARTMENT_DIRECTORY.map((d) => (
                <option key={d.code} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Date"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">All Dates</option>
              {uniqueDates.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-medium">Token / ID</th>
                <th className="py-2.5 px-3 font-medium">Date & Time</th>
                <th className="py-2.5 px-3 font-medium">Department</th>
                <th className="py-2.5 px-3 font-medium">Type & Punctuality</th>
                <th className="py-2.5 px-3 font-medium text-right">Wait / TAT</th>
                <th className="py-2.5 px-3 font-medium">Queue Status</th>
                <th className="py-2.5 pl-3 font-medium text-right">Queue Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No visits match the active queue filters. Try switching to{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setVisitTab("all");
                        setSelectedDept("all");
                        setSelectedDate("all");
                        setSearchTerm("");
                      }}
                      className="text-sky-700 font-semibold underline"
                    >
                      All Visits
                    </button>{" "}
                    or click <strong>Stage Active Shift Queue</strong> above.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => {
                  const totalWait =
                    (row.Registration_Wait_Min ?? 0) +
                    (row.Consultation_Wait_Min ?? 0);
                  return (
                    <tr key={row.Visit_ID} className="hover:bg-slate-50/80">
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-semibold text-sky-800">
                          {row.Token_Number}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {row.Visit_ID}
                          {row.isLiveEntry ? " · Live" : ""}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        <div>{row.Visit_Date}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.Arrival_Time
                            ? `Arr ${row.Arrival_Time}`
                            : row.Appointment_Time
                            ? `Slot ${row.Appointment_Time}`
                            : "Pending arrival"}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        <div>{row.Department}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          {row.Synthetic_Patient_Label}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{row.Visit_Type}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.Appointment_Status}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <div className="text-slate-900">{totalWait}m wait</div>
                        <div className="text-[11px] text-slate-500">
                          {row.Total_TAT_Min !== null
                            ? `${row.Total_TAT_Min}m TAT`
                            : "In progress"}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={row.Queue_Status}
                          onChange={(e) =>
                            onUpdateQueueStatus(
                              row.Visit_ID,
                              e.target.value as QueueStatus
                            )
                          }
                          aria-label={`Queue status for ${row.Visit_ID}`}
                          className={`px-2 py-1 text-xs font-medium rounded-md border bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                            row.Queue_Status === "Completed"
                              ? "border-emerald-300 text-emerald-800"
                              : row.Queue_Status === "In Consultation"
                              ? "border-sky-300 text-sky-800"
                              : row.Queue_Status === "No-show"
                              ? "border-red-300 text-red-800"
                              : "border-amber-300 text-amber-800"
                          }`}
                        >
                          <option value="Scheduled">Scheduled</option>
                          <option value="Arrived">Arrived</option>
                          <option value="Waiting">Waiting</option>
                          <option value="In Consultation">In Consultation</option>
                          <option value="Completed">Completed</option>
                          <option value="No-show">No-show</option>
                        </select>
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {row.Queue_Status === "Scheduled" && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQueueStatus(row.Visit_ID, "Arrived")
                              }
                              className="px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-50 border border-sky-200 rounded whitespace-nowrap"
                            >
                              Mark Arrived
                            </button>
                          )}
                          {(row.Queue_Status === "Arrived" ||
                            row.Queue_Status === "Scheduled") && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQueueStatus(row.Visit_ID, "Waiting")
                              }
                              className="px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 border border-amber-200 rounded whitespace-nowrap"
                            >
                              To Waiting
                            </button>
                          )}
                          {row.Queue_Status === "Waiting" && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQueueStatus(
                                  row.Visit_ID,
                                  "In Consultation"
                                )
                              }
                              className="px-2 py-1 text-[11px] font-medium text-sky-800 hover:bg-sky-50 border border-sky-200 rounded whitespace-nowrap"
                            >
                              Start Consult
                            </button>
                          )}
                          {row.Queue_Status === "In Consultation" && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQueueStatus(row.Visit_ID, "Completed")
                              }
                              className="px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50 border border-emerald-200 rounded whitespace-nowrap"
                            >
                              Complete
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setTokenModalRecord(row)}
                            title="View OPD Token Slip"
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                          >
                            <Ticket className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="tabular-nums">
            Showing {(safePage - 1) * pageSize + (paginatedRows.length > 0 ? 1 : 0)}–
            {(safePage - 1) * pageSize + paginatedRows.length} of{" "}
            {filteredRecords.length} matching records
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 border border-slate-300 rounded-md disabled:opacity-40 hover:bg-slate-50"
            >
              Previous
            </button>
            <span className="font-mono tabular-nums">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 border border-slate-300 rounded-md disabled:opacity-40 hover:bg-slate-50"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Printable Token Slip Modal */}
      {tokenModalRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="OPD Token Slip"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="text-xs font-medium text-sky-700">
                  Aarogya Multispeciality Hospital
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  OPD Consultation Token Slip
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTokenModalRecord(null)}
                aria-label="Close token slip"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-5 text-center border-b border-dashed border-slate-200">
              <div className="text-xs text-slate-500">Token Number</div>
              <div className="text-4xl font-bold font-mono tabular-nums text-sky-700 mt-1">
                {tokenModalRecord.Token_Number}
              </div>
              <div className="text-xs text-slate-600 mt-1.5">
                {tokenModalRecord.Department} · {tokenModalRecord.Visit_Type}
              </div>
            </div>

            <div className="py-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Visit ID</span>
                <span className="font-mono font-semibold text-slate-900">
                  {tokenModalRecord.Visit_ID}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Synthetic Label</span>
                <span className="text-slate-900">
                  {tokenModalRecord.Synthetic_Patient_Label}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date & Slot</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {tokenModalRecord.Visit_Date}{" "}
                  {tokenModalRecord.Appointment_Time ||
                    tokenModalRecord.Arrival_Time ||
                    ""}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Queue Stage</span>
                <span className="font-semibold text-teal-700">
                  {tokenModalRecord.Queue_Status}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Clock className="w-3.5 h-3.5" />
                <span>Academic synthetic token</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTokenModalRecord(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

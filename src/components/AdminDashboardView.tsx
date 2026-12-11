import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  Send,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { askAdminAiQuestion, fetchAdminAiInsights } from "../services/aiClient";
import { AdminAiInsights, OpdVisitRecord } from "../types/opd";
import { computeOpdKpis } from "../utils/kpiCalculator";

interface AdminDashboardViewProps {
  records: OpdVisitRecord[];
  datasetName: string;
}

interface AdminChatItem {
  id: string;
  role: "user" | "assistant";
  text: string;
}

const AI_QUICK_QUESTIONS = [
  "Explain the main waiting-time patterns across departments.",
  "Which hours and departments show the highest OPD congestion?",
  "Summarize department performance and satisfaction scores.",
  "Suggest non-clinical workflow improvements for peak morning hours.",
];

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  records,
  datasetName,
}) => {
  const uniqueDepartments = useMemo(
    () => Array.from(new Set(records.map((r) => r.Department))).sort(),
    [records]
  );
  const uniqueDates = useMemo(
    () => Array.from(new Set(records.map((r) => r.Visit_Date))).sort(),
    [records]
  );

  const [deptFilter, setDeptFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [visitTypeFilter, setVisitTypeFilter] = useState<
    "all" | "Appointment" | "Walk-in"
  >("all");
  const [hoveredHour, setHoveredHour] = useState<string | null>(null);

  // Gemini AI state
  const [focusArea, setFocusArea] = useState<string>("Overall OPD Operations");
  const [insights, setInsights] = useState<AdminAiInsights | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<AdminChatItem[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (deptFilter !== "all" && r.Department !== deptFilter) return false;
      if (visitTypeFilter !== "all" && r.Visit_Type !== visitTypeFilter) return false;
      if (dateFrom && r.Visit_Date < dateFrom) return false;
      if (dateTo && r.Visit_Date > dateTo) return false;
      return true;
    });
  }, [records, deptFilter, visitTypeFilter, dateFrom, dateTo]);

  const kpis = useMemo(() => computeOpdKpis(filteredRecords), [filteredRecords]);

  const filterSummary = useMemo(() => {
    const dLabel = deptFilter === "all" ? "All Departments" : deptFilter;
    const rangeLabel =
      dateFrom || dateTo
        ? `${dateFrom || uniqueDates[0] || "Start"} to ${
            dateTo || uniqueDates[uniqueDates.length - 1] || "End"
          }`
        : uniqueDates.length > 0
        ? `${uniqueDates[0]} to ${uniqueDates[uniqueDates.length - 1]}`
        : "No dates";
    return {
      department: dLabel,
      dateRange: `${rangeLabel} (${visitTypeFilter === "all" ? "All Types" : visitTypeFilter})`,
    };
  }, [deptFilter, dateFrom, dateTo, visitTypeFilter, uniqueDates]);

  const maxHourlyArrivals = useMemo(
    () => Math.max(1, ...kpis.hourlyBreakdown.map((h) => h.arrivals)),
    [kpis.hourlyBreakdown]
  );
  const maxHourlyWait = useMemo(
    () => Math.max(10, ...kpis.hourlyBreakdown.map((h) => h.avgConsultWaitMin)),
    [kpis.hourlyBreakdown]
  );
  const maxDeptVisits = useMemo(
    () => Math.max(1, ...kpis.departmentStats.map((d) => d.totalVisits)),
    [kpis.departmentStats]
  );

  const topDept = kpis.departmentStats[0];

  const handleGenerateInsights = async () => {
    setInsightsError(null);
    setInsightsLoading(true);
    try {
      const data = await fetchAdminAiInsights(kpis, filterSummary, focusArea);
      setInsights(data);
    } catch (err) {
      setInsightsError(
        err instanceof Error ? err.message : "Failed to generate AI operational summary."
      );
    } finally {
      setInsightsLoading(false);
    }
  };

  const handleAskAdminAi = async (promptOverride?: string) => {
    const q = (promptOverride ?? chatInput).trim();
    if (!q || chatLoading) return;

    setChatError(null);
    const nextUser: AdminChatItem = { id: `u-${Date.now()}`, role: "user", text: q };
    const prevHistory = chatMessages.map((m) => ({ role: m.role, text: m.text }));
    setChatMessages((prev) => [...prev, nextUser]);
    if (!promptOverride) setChatInput("");
    setChatLoading(true);

    try {
      const res = await askAdminAiQuestion(q, kpis, filterSummary, prevHistory);
      setChatMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: res.answer },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Unable to answer question.");
    } finally {
      setChatLoading(false);
    }
  };

  const hasActiveFilters =
    deptFilter !== "all" || dateFrom !== "" || dateTo !== "" || visitTypeFilter !== "all";

  return (
    <div className="space-y-6">
      {/* Interactive Filter Toolbar */}
      <section className="bg-white rounded-xl border border-slate-200 px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Filter className="w-4 h-4 text-sky-700" />
            <span>Analytics Scope</span>
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter dashboard by department"
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="all">All Departments ({uniqueDepartments.length})</option>
            {uniqueDepartments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">From</span>
            <input
              type="date"
              value={dateFrom}
              min={uniqueDates[0] || undefined}
              max={uniqueDates[uniqueDates.length - 1] || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter from date"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <span className="text-slate-500">To</span>
            <input
              type="date"
              value={dateTo}
              min={uniqueDates[0] || undefined}
              max={uniqueDates[uniqueDates.length - 1] || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter to date"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
            {(["all", "Appointment", "Walk-in"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setVisitTypeFilter(t)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  visitTypeFilter === t
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t === "all" ? "All Types" : t}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setDeptFilter("all");
                setDateFrom("");
                setDateTo("");
                setVisitTypeFilter("all");
              }}
              className="text-xs font-medium text-sky-700 hover:text-sky-900 underline whitespace-nowrap"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          Source: <span className="font-medium text-slate-700">{datasetName}</span> ·{" "}
          {filteredRecords.length} of {records.length} records
        </div>
      </section>

      {/* Seven Authoritative KPI Cards */}
      <section aria-label="Seven Key Performance Indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {/* KPI 1: Total OPD Visits */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>1. Total OPD Visits</span>
              <Users className="w-4 h-4 text-sky-600 shrink-0" />
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {kpis.totalOpdVisits}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {kpis.attendedAppointments} Appt · {kpis.walkInVisits} Walk-in
              </div>
            </div>
          </div>

          {/* KPI 2: Avg Patient Waiting Time */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>2. Avg Waiting Time</span>
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {kpis.avgTotalWaitMin}m
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Reg {kpis.avgRegistrationWaitMin}m + Consult {kpis.avgConsultationWaitMin}m
              </div>
            </div>
          </div>

          {/* KPI 3: Avg Consultation Time */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>3. Avg Consult Time</span>
              <Activity className="w-4 h-4 text-teal-600 shrink-0" />
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {kpis.avgConsultationDurationMin}m
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Avg Total TAT: {kpis.avgTotalTatMin}m
              </div>
            </div>
          </div>

          {/* KPI 4: Appointment Attendance Rate */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>4. Attendance Rate</span>
              <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {kpis.scheduledAppointmentsTotal > 0
                  ? `${kpis.appointmentAttendanceRatePct}%`
                  : "N/A"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {kpis.attendedAppointments} / {kpis.scheduledAppointmentsTotal} scheduled
              </div>
            </div>
          </div>

          {/* KPI 5: No-Show Rate */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>5. No-Show Rate</span>
              <UserX className="w-4 h-4 text-red-600 shrink-0" />
            </div>
            <div className="mt-2">
              <div
                className={`text-2xl font-bold font-mono tabular-nums ${
                  kpis.noShowRatePct > 10 ? "text-red-700" : "text-slate-900"
                }`}
              >
                {kpis.scheduledAppointmentsTotal > 0 ? `${kpis.noShowRatePct}%` : "N/A"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {kpis.noShowAppointments} missed of {kpis.scheduledAppointmentsTotal}
              </div>
            </div>
          </div>

          {/* KPI 6: Department-Wise Volume (Lead Dept) */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>6. Lead Dept Volume</span>
              <BarChart3 className="w-4 h-4 text-sky-700 shrink-0" />
            </div>
            <div className="mt-2">
              <div className="text-lg font-bold text-slate-900 truncate">
                {topDept ? topDept.department : "—"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {topDept
                  ? `${topDept.totalVisits} visits (${topDept.volumeSharePct}%)`
                  : "No department data"}
              </div>
            </div>
          </div>

          {/* KPI 7: OPD Throughput & Congestion */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>7. OPD Throughput</span>
              <TrendingUp className="w-4 h-4 text-teal-700 shrink-0" />
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {kpis.avgThroughputPerHour}
                <span className="text-xs font-normal text-slate-500 ml-1">/hr</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Peak {kpis.peakHourLabel} · {kpis.overcrowdedDepartmentCount} alerts
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chart 1: Hourly Congestion & Waiting Time */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Hourly OPD Arrivals & Wait-Time Congestion
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hover bars to inspect appointment vs walk-in surges and consultation
                wait delays.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 inline-block" />
                Appointments
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-500 inline-block" />
                Walk-ins
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-0.5 bg-amber-600 inline-block" />
                Consult Wait (m)
              </span>
            </div>
          </div>

          <div className="mt-5">
            {filteredRecords.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No records match the current filters.
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-2 items-end h-56 pt-6 pb-2 border-b border-slate-200 relative">
                {kpis.hourlyBreakdown.map((h) => {
                  const totalHeightPct = Math.max(
                    4,
                    Math.round((h.arrivals / maxHourlyArrivals) * 100)
                  );
                  const apptPct =
                    h.arrivals > 0 ? Math.round((h.appointments / h.arrivals) * 100) : 0;
                  const walkPct = 100 - apptPct;
                  const isHovered = hoveredHour === h.hourKey;

                  return (
                    <div
                      key={h.hourKey}
                      onMouseEnter={() => setHoveredHour(h.hourKey)}
                      onMouseLeave={() => setHoveredHour(null)}
                      className="flex flex-col items-center h-full justify-end group relative cursor-pointer"
                    >
                      {isHovered && (
                        <div className="absolute -top-2 z-20 w-44 -translate-y-full bg-slate-900 text-white rounded-lg p-2.5 text-[11px] shadow-lg pointer-events-none">
                          <div className="font-semibold">{h.hourLabel}</div>
                          <div className="mt-1 space-y-0.5 font-mono tabular-nums">
                            <div>Arrivals: {h.arrivals} ({h.appointments}A / {h.walkIns}W)</div>
                            <div>Reg Wait: {h.avgRegWaitMin} min</div>
                            <div>Consult Wait: {h.avgConsultWaitMin} min</div>
                            <div>Status: {h.congestionLevel}</div>
                          </div>
                        </div>
                      )}

                      <div className="text-[11px] font-mono tabular-nums text-slate-600 mb-1">
                        {h.arrivals}
                      </div>

                      <div
                        className="w-full max-w-[44px] rounded-t-md overflow-hidden flex flex-col justify-end transition-opacity"
                        style={{ height: `${totalHeightPct}%` }}
                      >
                        <div
                          className="bg-teal-500 w-full"
                          style={{ height: `${walkPct}%` }}
                        />
                        <div
                          className="bg-sky-600 w-full"
                          style={{ height: `${apptPct}%` }}
                        />
                      </div>

                      <div className="mt-2 text-[10px] font-mono tabular-nums text-amber-700 font-medium">
                        {h.avgConsultWaitMin}m
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-7 gap-2 pt-2 text-center">
              {kpis.hourlyBreakdown.map((h) => (
                <div key={h.hourKey} className="text-[11px]">
                  <div className="font-mono text-slate-700">{h.hourKey}</div>
                  <div
                    className={`text-[10px] font-medium ${
                      h.congestionLevel === "Congested"
                        ? "text-red-700"
                        : h.congestionLevel === "Elevated"
                        ? "text-amber-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {h.congestionLevel}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 text-[11px] text-slate-500 flex items-center justify-between">
              <span>Max Hourly Wait Observed: {maxHourlyWait} min avg</span>
              <span>
                Peak Arrival Window:{" "}
                <strong className="text-slate-800">{kpis.peakHourLabel}</strong> (
                {kpis.peakHourArrivals} visits)
              </span>
            </div>
          </div>
        </section>

        {/* Chart 2: Department-Wise Volume & Wait Comparison */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6">
          <div className="pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Department-Wise Volume & Congestion
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any department bar to filter the entire dashboard to that clinic.
            </p>
          </div>

          <div className="mt-4 space-y-3.5">
            {kpis.departmentStats.map((dept) => {
              const barPct = Math.max(
                6,
                Math.round((dept.totalVisits / maxDeptVisits) * 100)
              );
              const apptShare =
                dept.totalVisits > 0
                  ? Math.round((dept.appointments / dept.totalVisits) * 100)
                  : 0;
              const isSelected = deptFilter === dept.department;

              return (
                <button
                  key={dept.department}
                  type="button"
                  onClick={() =>
                    setDeptFilter(isSelected ? "all" : dept.department)
                  }
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                    isSelected
                      ? "border-sky-500 bg-sky-50/70"
                      : "border-transparent hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-900">
                      {dept.department}
                    </span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {dept.totalVisits} visits ({dept.volumeSharePct}%) ·{" "}
                      <span
                        className={
                          dept.isOvercrowded
                            ? "text-amber-700 font-semibold"
                            : "text-teal-700"
                        }
                      >
                        {dept.avgTotalWaitMin}m wait
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-sky-600"
                      style={{ width: `${(barPct * apptShare) / 100}%` }}
                      title={`Appointments: ${dept.appointments}`}
                    />
                    <div
                      className="h-full bg-teal-500"
                      style={{ width: `${(barPct * (100 - apptShare)) / 100}%` }}
                      title={`Walk-ins: ${dept.walkIns}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-center text-xs">
            <div>
              <div className="text-slate-500">Median Wait</div>
              <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                {kpis.medianTotalWaitMin} min
              </div>
            </div>
            <div>
              <div className="text-slate-500">90th %ile Wait</div>
              <div className="font-mono font-semibold tabular-nums text-amber-700 mt-0.5">
                {kpis.p90TotalWaitMin} min
              </div>
            </div>
            <div>
              <div className="text-slate-500">Avg Satisfaction</div>
              <div className="font-mono font-semibold tabular-nums text-teal-700 mt-0.5">
                {kpis.avgSatisfactionScore !== null
                  ? `${kpis.avgSatisfactionScore} / 5.0`
                  : "N/A"}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Daily Trends + Congestion Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Throughput & Turnaround Table */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
          <div className="pb-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Daily OPD Volume, Wait Time & Satisfaction Trend
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Day-by-day throughput ({kpis.avgDailyVisits} avg visits/day across{" "}
                {kpis.uniqueDatesCount} days).
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 px-3 font-medium text-right">Visits</th>
                  <th className="py-2 px-3 font-medium text-right">Appt / Walk</th>
                  <th className="py-2 px-3 font-medium text-right">Avg Wait</th>
                  <th className="py-2 px-3 font-medium text-right">Avg Consult</th>
                  <th className="py-2 px-3 font-medium text-right">Avg TAT</th>
                  <th className="py-2 pl-3 font-medium text-right">CSAT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {kpis.dailyTrends.map((d) => (
                  <tr key={d.date} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      {d.date}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                      {d.totalVisits}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600">
                      {d.appointments} / {d.walkIns}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right ${
                        d.avgWaitMin >= 20 ? "text-amber-700 font-semibold" : "text-slate-800"
                      }`}
                    >
                      {d.avgWaitMin}m
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {d.avgConsultMin}m
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      {d.avgTatMin}m
                    </td>
                    <td className="py-2.5 pl-3 text-right text-teal-700">
                      {d.avgSatisfaction !== null ? `${d.avgSatisfaction}/5` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Deterministic Congestion Alerts */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6">
          <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Congestion & Bottleneck Alerts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Triggered deterministically from wait thresholds and arrival surges.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
              {kpis.congestionAlerts.length} active
            </span>
          </div>

          <div className="mt-4 space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {kpis.congestionAlerts.length === 0 ? (
              <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/70 text-xs text-emerald-900 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  All departments and hourly windows in the current filter scope are
                  operating within normal wait thresholds.
                </span>
              </div>
            ) : (
              kpis.congestionAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-3 rounded-lg border text-xs ${
                    alert.severity === "Critical"
                      ? "border-red-200 bg-red-50/60 text-red-950"
                      : "border-amber-200 bg-amber-50/60 text-amber-950"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          alert.severity === "Critical"
                            ? "text-red-600"
                            : "text-amber-600"
                        }`}
                      />
                      <span>{alert.title}</span>
                    </span>
                    <span className="font-mono tabular-nums">{alert.metricValue}</span>
                  </div>
                  <p className="mt-1 text-[11px] opacity-90">{alert.detail}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Detailed Department Performance Table */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="pb-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            Department Performance Matrix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Exact computed KPIs per department from verified records (all figures in
            minutes unless marked).
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-medium">Department</th>
                <th className="py-2.5 px-3 font-medium text-right">Visits</th>
                <th className="py-2.5 px-3 font-medium text-right">Share</th>
                <th className="py-2.5 px-3 font-medium text-right">Reg Wait</th>
                <th className="py-2.5 px-3 font-medium text-right">Consult Wait</th>
                <th className="py-2.5 px-3 font-medium text-right">Peak Wait</th>
                <th className="py-2.5 px-3 font-medium text-right">Consult Dur</th>
                <th className="py-2.5 px-3 font-medium text-right">Total TAT</th>
                <th className="py-2.5 px-3 font-medium text-right">CSAT</th>
                <th className="py-2.5 pl-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {kpis.departmentStats.map((d) => (
                <tr key={d.department} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-semibold text-slate-900">
                    {d.department}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {d.totalVisits}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                    {d.volumeSharePct}%
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {d.avgRegWaitMin}m
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                      d.avgConsultWaitMin >= 15 ? "text-amber-700" : "text-slate-900"
                    }`}
                  >
                    {d.avgConsultWaitMin}m
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {d.maxConsultWaitMin}m
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {d.avgConsultDurationMin}m
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                    {d.avgTatMin}m
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-700">
                    {d.avgSatisfaction !== null ? `${d.avgSatisfaction}` : "—"}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-medium">
                    {d.isOvercrowded ? (
                      <span className="text-amber-700">Congested</span>
                    ) : (
                      <span className="text-emerald-700">Nominal</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Gemini AI Operational Analysis & Daily Summary */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <Bot className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Gemini AI — Operational Insights & Daily OPD Summary
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                AI interprets the verified dashboard metrics above to identify
                bottlenecks and suggest non-clinical workflow improvements.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={focusArea}
              onChange={(e) => setFocusArea(e.target.value)}
              aria-label="Select AI analysis focus area"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="Overall OPD Operations">Overall OPD Operations</option>
              <option value="Waiting-Time Bottlenecks">Waiting-Time Bottlenecks</option>
              <option value="Walk-in vs Appointment Balance">
                Walk-in vs Appointment Balance
              </option>
              <option value="Department Staffing & Counter Flow">
                Department Staffing & Counter Flow
              </option>
            </select>

            <button
              type="button"
              onClick={handleGenerateInsights}
              disabled={insightsLoading || filteredRecords.length === 0}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              {insightsLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating Summary...</span>
                </>
              ) : (
                <span>Generate Daily OPD Summary</span>
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Structured Daily OPD Insights */}
          <div className="xl:col-span-7 space-y-4">
            {insightsError && (
              <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{insightsError}</span>
              </div>
            )}

            {!insights && !insightsLoading && !insightsError && (
              <div className="p-8 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 text-center">
                <p className="text-sm font-medium text-slate-800">
                  Click &ldquo;Generate Daily OPD Summary&rdquo; to analyze the current
                  filtered dataset
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
                  Gemini receives only your deterministic KPI summary (never alters
                  records) and produces an executive brief, waiting-time pattern
                  explanation, bottleneck audit, and non-clinical workflow suggestions.
                </p>
              </div>
            )}

            {insightsLoading && (
              <div className="p-8 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-center gap-2 text-xs text-sky-700">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  Analyzing {kpis.totalOpdVisits} verified OPD records with Gemini AI...
                </span>
              </div>
            )}

            {insights && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/50">
                  <div className="flex items-center justify-between text-[11px] text-sky-800 mb-1.5">
                    <span className="font-semibold">
                      AI-Generated Daily OPD Management Summary
                    </span>
                    <span className="font-mono">
                      Scope: {filterSummary.department}
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    {insights.executiveSummary}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200">
                    <h3 className="text-xs font-semibold text-slate-900 mb-2">
                      Waiting-Time Patterns
                    </h3>
                    <ul className="space-y-1.5 text-xs text-slate-700 list-disc list-inside">
                      {insights.waitingTimePatterns.map((item, i) => (
                        <li key={i} className="leading-relaxed">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200">
                    <h3 className="text-xs font-semibold text-slate-900 mb-2">
                      Non-Clinical Workflow Improvements
                    </h3>
                    <ul className="space-y-1.5 text-xs text-slate-700 list-disc list-inside">
                      {insights.workflowImprovements.map((item, i) => (
                        <li key={i} className="leading-relaxed">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {insights.bottlenecks.length > 0 && (
                  <div className="p-4 rounded-xl border border-slate-200">
                    <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                      Verified Operational Bottlenecks
                    </h3>
                    <div className="space-y-2">
                      {insights.bottlenecks.map((b, i) => (
                        <div
                          key={i}
                          className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {b.area}
                            </span>
                            <span className="text-slate-600 ml-2">{b.evidence}</span>
                          </div>
                          <span className="font-mono text-[11px] font-semibold text-amber-700 shrink-0">
                            {b.severity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/70 text-[11px] text-amber-950 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Human Oversight Required:</strong>{" "}
                    {insights.humanOversightNote}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right: Interactive Administrative Q&A Chat */}
          <div className="xl:col-span-5 flex flex-col rounded-xl border border-slate-200 p-4 bg-slate-50/50">
            <div className="pb-3 border-b border-slate-200">
              <h3 className="text-xs font-semibold text-slate-900">
                Ask Administrative OPD Questions
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Grounded strictly in the current filtered KPI table.
              </p>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {AI_QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleAskAdminAi(q)}
                  disabled={chatLoading}
                  className="text-left text-[11px] px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-sky-50 hover:border-sky-200 text-slate-700 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="mt-3 flex-1 min-h-[220px] max-h-80 overflow-y-auto space-y-2.5 pr-1">
              {chatMessages.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-center text-xs text-slate-500 px-4">
                  Ask a question about wait times, department throughput, attendance
                  rates, or congestion patterns.
                </div>
              ) : (
                chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[92%] rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                        m.role === "user"
                          ? "bg-sky-600 text-white"
                          : "bg-white border border-slate-200 text-slate-800"
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="flex items-center gap-2 text-xs text-sky-700">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Analyzing verified metrics...</span>
                </div>
              )}
            </div>

            {chatError && (
              <div className="mt-2 p-2.5 rounded-lg border border-red-200 bg-red-50 text-[11px] text-red-800">
                {chatError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskAdminAi();
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about bottlenecks, wait times, or staffing..."
                aria-label="Ask administrative OPD question"
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};

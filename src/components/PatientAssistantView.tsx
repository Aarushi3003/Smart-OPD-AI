import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarCheck,
  Clock,
  Globe,
  HelpCircle,
  Loader2,
  MapPin,
  PhoneCall,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import {
  DEPARTMENT_DIRECTORY,
  HOSPITAL_INFO,
  SUPPORTED_LANGUAGES,
} from "../data/hospitalDirectory";
import { askPatientAiAssistant } from "../services/aiClient";
import { OpdKpiSummary, OpdVisitRecord } from "../types/opd";

interface PatientAssistantViewProps {
  records: OpdVisitRecord[];
  kpis: OpdKpiSummary;
  onBookSyntheticAppointment: (payload: {
    department: string;
    preferredTime: string;
    visitDate: string;
    noteLabel: string;
  }) => OpdVisitRecord;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  language?: string;
}

const SAMPLE_PROMPTS = [
  "How do I register for a walk-in OPD visit?",
  "Which department currently has the shortest waiting time?",
  "What documents should I carry to the registration counter?",
  "How do I reach the Orthopaedics wing and contact staff?",
];

export const PatientAssistantView: React.FC<PatientAssistantViewProps> = ({
  records,
  kpis,
  onBookSyntheticAppointment,
}) => {
  const [lookupQuery, setLookupQuery] = useState("OPD498");
  const [selectedDeptInfo, setSelectedDeptInfo] = useState<string>(
    DEPARTMENT_DIRECTORY[0].name
  );

  // Synthetic appointment guidance / booking helper
  const [bookingDept, setBookingDept] = useState<string>(DEPARTMENT_DIRECTORY[0].name);
  const [bookingDate, setBookingDate] = useState<string>(() => {
    const dates = Array.from(new Set(records.map((r) => r.Visit_Date))).sort();
    return dates[dates.length - 1] || "2026-12-11";
  });
  const [bookingTime, setBookingTime] = useState<string>("10:30");
  const [bookingAlias, setBookingAlias] = useState<string>("Synthetic Demo Visitor");
  const [bookedConfirmation, setBookedConfirmation] =
    useState<OpdVisitRecord | null>(null);

  // Multilingual Gemini Assistant state
  const [language, setLanguage] = useState<string>(SUPPORTED_LANGUAGES[0]);
  const [question, setQuestion] = useState<string>("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Quick sample token suggestions (prioritize live/active ones first, then latest records)
  const quickLookupIds = useMemo(() => {
    const active = records
      .filter((r) => r.Queue_Status !== "Completed" && r.Queue_Status !== "No-show")
      .slice(0, 3)
      .map((r) => r.Visit_ID);
    const tail = records.slice(-4).map((r) => r.Visit_ID);
    return Array.from(new Set([...active, ...tail])).slice(0, 5);
  }, [records]);

  const matchedToken = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    if (!q) return null;
    return (
      records.find(
        (r) =>
          r.Visit_ID.toLowerCase() === q || r.Token_Number.toLowerCase() === q
      ) || null
    );
  }, [lookupQuery, records]);

  const matchedDeptMeta = useMemo(() => {
    if (!matchedToken) return null;
    return (
      DEPARTMENT_DIRECTORY.find(
        (d) => d.name.toLowerCase() === matchedToken.Department.toLowerCase()
      ) || null
    );
  }, [matchedToken]);

  const matchedDeptKpi = useMemo(() => {
    if (!matchedToken) return null;
    return (
      kpis.departmentStats.find(
        (d) => d.department.toLowerCase() === matchedToken.Department.toLowerCase()
      ) || null
    );
  }, [matchedToken, kpis.departmentStats]);

  const estimatedRemainingWait = useMemo(() => {
    if (!matchedToken) return null;
    if (matchedToken.Queue_Status === "Completed") return 0;
    if (matchedToken.Queue_Status === "In Consultation") return 0;
    if (matchedToken.Queue_Status === "No-show") return null;
    const deptAvg = matchedDeptKpi?.avgTotalWaitMin ?? kpis.avgTotalWaitMin;
    if (matchedToken.Queue_Status === "Waiting") {
      return Math.max(5, Math.round(deptAvg * 0.7));
    }
    return Math.round(deptAvg);
  }, [matchedToken, matchedDeptKpi, kpis.avgTotalWaitMin]);

  const activeDepartmentInfo = useMemo(
    () =>
      DEPARTMENT_DIRECTORY.find((d) => d.name === selectedDeptInfo) ||
      DEPARTMENT_DIRECTORY[0],
    [selectedDeptInfo]
  );

  const activeDepartmentKpi = useMemo(
    () =>
      kpis.departmentStats.find(
        (d) => d.department.toLowerCase() === activeDepartmentInfo.name.toLowerCase()
      ),
    [kpis.departmentStats, activeDepartmentInfo]
  );

  const handleBookDemoAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    const created = onBookSyntheticAppointment({
      department: bookingDept,
      preferredTime: bookingTime,
      visitDate: bookingDate,
      noteLabel: bookingAlias.trim() || "Synthetic Demo Visitor",
    });
    setBookedConfirmation(created);
    setLookupQuery(created.Visit_ID);
  };

  const handleSendAiQuestion = async (promptOverride?: string) => {
    const text = (promptOverride ?? question).trim();
    if (!text || aiLoading) return;

    setAiError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
      language,
    };
    setChatHistory((prev) => [...prev, userMsg]);
    if (!promptOverride) setQuestion("");
    setAiLoading(true);

    try {
      const res = await askPatientAiAssistant(text, language, kpis, matchedToken);
      setChatHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          language: res.language,
        },
      ]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Unable to reach assistant.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Safety & Non-Clinical Boundary Banner */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Patient Administrative Helpdesk — Non-Clinical Guidance Only
            </p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              This assistant helps with OPD tokens, queue wait estimates, registration
              steps, and department directions using synthetic demo data. It does not
              provide medical diagnoses or prescribe medicines.
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-700 shrink-0 sm:text-right">
          <div className="font-semibold text-slate-900">Hospital Helpdesk</div>
          <div className="font-mono tabular-nums">{HOSPITAL_INFO.helpdeskPhone}</div>
        </div>
      </div>

      {/* Main 2-column Grid: Left = Token Lookup & Wait Estimator + Dept Directory; Right = Registration Guidance & Multilingual AI */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols) */}
        <div className="xl:col-span-7 space-y-6">
          {/* 1. Appointment & Token Status Lookup */}
          <section className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Appointment & Token Status Lookup
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter a Visit ID (e.g. OPD498) or Token Number (e.g. DM-498) to view
                  queue stage and wait estimate.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickLookupIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLookupQuery(id)}
                    className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                      lookupQuery.toUpperCase() === id.toUpperCase()
                        ? "bg-sky-600 text-white border-sky-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Search Visit ID or Token Number (e.g., OPD001, OR-001)"
                  aria-label="Search Visit ID or Token Number"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
                />
              </div>
            </div>

            {matchedToken ? (
              <div className="mt-5 pt-5 border-t border-slate-100">
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500">
                      {matchedToken.Synthetic_Patient_Label} · {matchedToken.Visit_Date}
                    </div>
                    <div className="mt-1 flex items-baseline gap-3">
                      <span className="text-2xl font-bold font-mono tabular-nums text-sky-700">
                        {matchedToken.Token_Number}
                      </span>
                      <span className="text-sm font-medium text-slate-700">
                        {matchedToken.Department} ({matchedToken.Visit_Type})
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Current Queue Stage</div>
                    <div
                      className={`text-sm font-semibold mt-0.5 ${
                        matchedToken.Queue_Status === "Completed"
                          ? "text-emerald-700"
                          : matchedToken.Queue_Status === "In Consultation"
                          ? "text-sky-700"
                          : matchedToken.Queue_Status === "No-show"
                          ? "text-red-700"
                          : "text-amber-700"
                      }`}
                    >
                      {matchedToken.Queue_Status}
                    </div>
                  </div>
                </div>

                {/* Progress Steps */}
                <div className="mt-5 grid grid-cols-4 gap-2 text-center">
                  {(
                    ["Scheduled / Arrived", "Waiting", "In Consultation", "Completed"] as const
                  ).map((step, idx) => {
                    const statusOrder: Record<string, number> = {
                      Scheduled: 0,
                      Arrived: 0,
                      Waiting: 1,
                      "In Consultation": 2,
                      Completed: 3,
                      "No-show": -1,
                    };
                    const currentIdx = statusOrder[matchedToken.Queue_Status] ?? 0;
                    const active = currentIdx >= idx;
                    const current = currentIdx === idx;
                    return (
                      <div
                        key={step}
                        className={`py-2 px-2 rounded-lg border text-xs ${
                          current
                            ? "border-sky-500 bg-sky-50 text-sky-900 font-semibold"
                            : active
                            ? "border-teal-200 bg-teal-50/50 text-teal-800"
                            : "border-slate-200 bg-slate-50 text-slate-400"
                        }`}
                      >
                        {step}
                      </div>
                    );
                  })}
                </div>

                {/* Timings & Location */}
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Visit ID</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {matchedToken.Visit_ID}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">
                      {matchedToken.Visit_Type === "Appointment"
                        ? "Appointment Slot"
                        : "Arrival Time"}
                    </div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                      {matchedToken.Appointment_Time ||
                        matchedToken.Arrival_Time ||
                        "Walk-in Check-in"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">
                      {matchedToken.Queue_Status === "Completed"
                        ? "Recorded Total Wait"
                        : "Est. Remaining Wait"}
                    </div>
                    <div className="font-mono font-semibold tabular-nums text-teal-700 mt-0.5">
                      {matchedToken.Queue_Status === "Completed"
                        ? `${
                            (matchedToken.Registration_Wait_Min ?? 0) +
                            (matchedToken.Consultation_Wait_Min ?? 0)
                          } min`
                        : estimatedRemainingWait !== null
                        ? `~${estimatedRemainingWait} min`
                        : "Missed / Reschedule"}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Location</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {matchedDeptMeta
                        ? `${matchedDeptMeta.floor}, ${matchedDeptMeta.consultationRooms}`
                        : "Main OPD Block"}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 py-6 text-center border-t border-slate-100 text-sm text-slate-500">
                No matching Visit ID or Token Number found in the loaded dataset. Try{" "}
                <span className="font-mono text-slate-700">OPD001</span> or register a
                synthetic appointment below.
              </div>
            )}
          </section>

          {/* 2. Estimated Waiting Time & Department Directory */}
          <section className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Department Wait-Time Estimator & Directory
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verified average wait times from loaded OPD records · Select a
                  department for wing & room directions.
                </p>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                OPD Hours: {HOSPITAL_INFO.opdHours}
              </span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Department</th>
                    <th className="py-2.5 px-3 font-medium">Location</th>
                    <th className="py-2.5 px-3 font-medium text-right">Avg Wait</th>
                    <th className="py-2.5 px-3 font-medium text-right">Avg Consult</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Load Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {DEPARTMENT_DIRECTORY.map((dept) => {
                    const stat = kpis.departmentStats.find(
                      (s) => s.department.toLowerCase() === dept.name.toLowerCase()
                    );
                    const isSelected = selectedDeptInfo === dept.name;
                    return (
                      <tr
                        key={dept.code}
                        onClick={() => setSelectedDeptInfo(dept.name)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-sky-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-sky-700">
                              {dept.code}
                            </span>
                            <span>{dept.name}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          {dept.floor} · {dept.consultationRooms}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                          {stat ? `${stat.avgTotalWaitMin} min` : "—"}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                          {stat ? `${stat.avgConsultDurationMin} min` : "—"}
                        </td>
                        <td className="py-3 pl-3 text-right text-xs font-medium">
                          {stat?.isOvercrowded ? (
                            <span className="text-amber-700">High Demand</span>
                          ) : (
                            <span className="text-emerald-700">Normal Flow</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Selected Department Operational Detail */}
            <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-sky-700">
                  <Building2 className="w-4 h-4" />
                  <span>{activeDepartmentInfo.wing}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-1">
                  {activeDepartmentInfo.name} OPD
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {activeDepartmentInfo.overview}
                </p>
                <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 mt-3">
                  <strong className="font-semibold">Tip:</strong>{" "}
                  {activeDepartmentInfo.registrationTip}
                </p>
              </div>
              <div className="space-y-2.5 text-xs text-slate-700 bg-slate-50 rounded-lg border border-slate-200 p-4">
                <div className="flex justify-between">
                  <span className="text-slate-500">Floor & Rooms</span>
                  <span className="font-medium text-slate-900">
                    {activeDepartmentInfo.floor} ({activeDepartmentInfo.consultationRooms})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Department Desk</span>
                  <span className="font-mono text-slate-900">
                    {activeDepartmentInfo.extension}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Historical Visits</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {activeDepartmentKpi?.totalVisits ?? 0} visits
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Avg Wait Time</span>
                  <span className="font-mono tabular-nums font-semibold text-sky-700">
                    {activeDepartmentKpi
                      ? `${activeDepartmentKpi.avgTotalWaitMin} min`
                      : "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Live Waiting Queue</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {activeDepartmentKpi?.activeQueueCount ?? 0} active
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Registration Guidance & Synthetic Pre-Registration */}
          <section className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-base font-semibold text-slate-900">
              OPD Registration Guidance & Synthetic Slot Request
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Follow these four steps when visiting Aarogya Multispeciality Hospital, or
              generate a synthetic appointment token for Receptionist Desk testing.
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                <div className="font-semibold text-slate-900">
                  1. Counter Check-In (Counters 1–4)
                </div>
                <p className="text-slate-600 mt-1">
                  Report at {HOSPITAL_INFO.registrationCounters} 15 minutes before your
                  slot. Walk-in patients receive the next available queue token.
                </p>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                <div className="font-semibold text-slate-900">
                  2. Documents & Verification
                </div>
                <ul className="text-slate-600 mt-1 space-y-1 list-disc list-inside">
                  {HOSPITAL_INFO.documentsToCarry.map((doc) => (
                    <li key={doc}>{doc}</li>
                  ))}
                </ul>
              </div>
            </div>

            <form
              onSubmit={handleBookDemoAppointment}
              className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <select
                  value={bookingDept}
                  onChange={(e) => setBookingDept(e.target.value)}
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
                  Visit Date
                </label>
                <input
                  type="date"
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Preferred Time
                </label>
                <input
                  type="time"
                  min="09:00"
                  max="15:45"
                  value={bookingTime}
                  onChange={(e) => setBookingTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <button
                  type="submit"
                  className="w-full px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>Book Demo Slot</span>
                </button>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Synthetic Visitor Label (No real names or medical details)
                </label>
                <input
                  type="text"
                  value={bookingAlias}
                  onChange={(e) => setBookingAlias(e.target.value)}
                  maxLength={50}
                  placeholder="e.g., Synthetic Demo Visitor 01"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </form>

            {bookedConfirmation && (
              <div className="mt-4 p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">Synthetic Appointment Scheduled:</span>{" "}
                  Visit ID <span className="font-mono font-bold">{bookedConfirmation.Visit_ID}</span>{" "}
                  · Token <span className="font-mono font-bold">{bookedConfirmation.Token_Number}</span>{" "}
                  for {bookedConfirmation.Department} at {bookedConfirmation.Appointment_Time} on{" "}
                  {bookedConfirmation.Visit_Date}.
                </div>
                <span className="text-emerald-700 font-medium">
                  Visible in Receptionist Desk
                </span>
              </div>
            )}
          </section>
        </div>

        {/* Right Column (5 cols): Multilingual Gemini Assistant + Staff Contact */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Multilingual OPD Assistant
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  AI-generated administrative answers grounded in live queue data.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-slate-500" />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  aria-label="Select Assistant Language"
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick sample prompts */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleSendAiQuestion(p)}
                  disabled={aiLoading}
                  className="text-left text-xs px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-200 text-slate-700 transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Conversation Box */}
            <div className="mt-4 h-80 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              {chatHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500 px-4">
                  <HelpCircle className="w-7 h-7 text-sky-600 mb-2" />
                  <p className="font-medium text-slate-700">
                    Ask an OPD administrative question in {language}
                  </p>
                  <p className="mt-1">
                    Examples: registration counters, wait times, timings, or directions.
                    Clinical or medicine questions are redirected to hospital doctors.
                  </p>
                </div>
              ) : (
                chatHistory.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === "user"
                          ? "bg-sky-600 text-white"
                          : "bg-white border border-slate-200 text-slate-800"
                      }`}
                    >
                      {msg.text}
                    </div>
                    {msg.role === "assistant" && (
                      <span className="text-[11px] text-slate-400 mt-1">
                        AI-generated administrative guidance ({msg.language})
                      </span>
                    )}
                  </div>
                ))
              )}
              {aiLoading && (
                <div className="flex items-center gap-2 text-xs text-sky-700">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Preparing administrative response...</span>
                </div>
              )}
            </div>

            {aiError && (
              <div className="mt-3 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendAiQuestion();
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={`Ask in ${language} (e.g., OPD registration or wait time)...`}
                aria-label="Ask administrative question"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={aiLoading || !question.trim()}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Ask</span>
              </button>
            </form>
          </section>

          {/* Clear Instructions for Contacting Hospital Staff */}
          <section className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Contact Hospital Staff & Escalation Desk
            </h2>
            <div className="mt-4 space-y-3 text-xs text-slate-700">
              <div className="flex items-start gap-3">
                <PhoneCall className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">
                    Central OPD Helpdesk & Reception
                  </div>
                  <div className="font-mono mt-0.5">{HOSPITAL_INFO.helpdeskPhone}</div>
                  <div className="text-slate-500 mt-0.5">
                    For token changes, wheelchair support, or senior-citizen priority
                    desk.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
                <Clock className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">
                    Appointment Rescheduling Desk
                  </div>
                  <div className="font-mono mt-0.5">
                    {HOSPITAL_INFO.appointmentDeskPhone}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Available {HOSPITAL_INFO.opdHours}.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3 pt-3 border-t border-slate-100">
                <MapPin className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-slate-900">
                    In-Person Registration Counters
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {HOSPITAL_INFO.registrationCounters}
                  </div>
                </div>
              </div>
              <div className="mt-3 p-3 rounded-lg border border-amber-200 bg-amber-50/70 text-amber-950 flex items-start gap-2.5">
                <UserCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{HOSPITAL_INFO.emergencyDeskNote}</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

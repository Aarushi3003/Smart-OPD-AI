import { AdminAiInsights, OpdKpiSummary, OpdVisitRecord } from "../types/opd";

export interface PatientAiResponse {
  reply: string;
  language: string;
  aiDisclosed: boolean;
}

export interface AdminChatResponse {
  answer: string;
  generatedAt: string;
  aiDisclosed: boolean;
}

export function buildCompactMetricsContext(
  kpis: OpdKpiSummary,
  filterSummary: { department: string; dateRange: string }
) {
  return {
    hospital: "Aarogya Multispeciality Hospital",
    scope: filterSummary,
    sevenKpis: {
      totalOpdVisits: kpis.totalOpdVisits,
      walkInVisits: kpis.walkInVisits,
      scheduledAppointmentsTotal: kpis.scheduledAppointmentsTotal,
      attendedAppointments: kpis.attendedAppointments,
      noShowAppointments: kpis.noShowAppointments,
      appointmentAttendanceRatePct: kpis.appointmentAttendanceRatePct,
      noShowRatePct: kpis.noShowRatePct,
      avgRegistrationWaitMin: kpis.avgRegistrationWaitMin,
      avgConsultationWaitMin: kpis.avgConsultationWaitMin,
      avgTotalWaitMin: kpis.avgTotalWaitMin,
      medianTotalWaitMin: kpis.medianTotalWaitMin,
      p90TotalWaitMin: kpis.p90TotalWaitMin,
      avgConsultationDurationMin: kpis.avgConsultationDurationMin,
      avgTotalTatMin: kpis.avgTotalTatMin,
      avgSatisfactionScore: kpis.avgSatisfactionScore,
      avgThroughputPerHour: kpis.avgThroughputPerHour,
      avgDailyVisits: kpis.avgDailyVisits,
      peakHourLabel: kpis.peakHourLabel,
      peakHourArrivals: kpis.peakHourArrivals,
      overcrowdedDepartmentCount: kpis.overcrowdedDepartmentCount,
    },
    departmentBreakdown: kpis.departmentStats.map((d) => ({
      department: d.department,
      totalVisits: d.totalVisits,
      volumeSharePct: d.volumeSharePct,
      appointments: d.appointments,
      walkIns: d.walkIns,
      noShows: d.noShows,
      avgRegWaitMin: d.avgRegWaitMin,
      avgConsultWaitMin: d.avgConsultWaitMin,
      avgTotalWaitMin: d.avgTotalWaitMin,
      maxConsultWaitMin: d.maxConsultWaitMin,
      avgConsultDurationMin: d.avgConsultDurationMin,
      avgTatMin: d.avgTatMin,
      avgSatisfaction: d.avgSatisfaction,
      isOvercrowded: d.isOvercrowded,
      congestionReasons: d.congestionReasons,
    })),
    hourlyCongestion: kpis.hourlyBreakdown,
    dailyTrends: kpis.dailyTrends,
    congestionAlerts: kpis.congestionAlerts,
  };
}

export async function fetchAdminAiInsights(
  kpis: OpdKpiSummary,
  filterSummary: { department: string; dateRange: string },
  focusArea = "Overall OPD Operations"
): Promise<AdminAiInsights> {
  const res = await fetch("/api/ai/admin-insights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      metricsContext: buildCompactMetricsContext(kpis, filterSummary),
      focusArea,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to generate operational insights.");
  }
  return data as AdminAiInsights;
}

export async function askAdminAiQuestion(
  question: string,
  kpis: OpdKpiSummary,
  filterSummary: { department: string; dateRange: string },
  history: Array<{ role: "user" | "assistant"; text: string }>
): Promise<AdminChatResponse> {
  const res = await fetch("/api/ai/admin-chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      metricsContext: buildCompactMetricsContext(kpis, filterSummary),
      history,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to get administrative AI response.");
  }
  return data as AdminChatResponse;
}

export async function askPatientAiAssistant(
  question: string,
  language: string,
  kpis: OpdKpiSummary,
  tokenRecord?: OpdVisitRecord | null
): Promise<PatientAiResponse> {
  const departmentSummary = kpis.departmentStats.map((d) => ({
    department: d.department,
    avgTotalWaitMin: d.avgTotalWaitMin,
    avgConsultationWaitMin: d.avgConsultWaitMin,
    activeQueueCount: d.activeQueueCount,
    isOvercrowded: d.isOvercrowded,
  }));

  const tokenLookup = tokenRecord
    ? {
        Visit_ID: tokenRecord.Visit_ID,
        Token_Number: tokenRecord.Token_Number,
        Department: tokenRecord.Department,
        Visit_Type: tokenRecord.Visit_Type,
        Visit_Date: tokenRecord.Visit_Date,
        Appointment_Time: tokenRecord.Appointment_Time,
        Queue_Status: tokenRecord.Queue_Status,
        Consultation_Wait_Min: tokenRecord.Consultation_Wait_Min,
      }
    : null;

  const res = await fetch("/api/ai/patient-assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      language,
      departmentSummary,
      tokenLookup,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to contact Patient Assistant AI.");
  }
  return data as PatientAiResponse;
}

export type VisitType = "Appointment" | "Walk-in";

export type QueueStatus =
  | "Scheduled"
  | "Arrived"
  | "Waiting"
  | "In Consultation"
  | "Completed"
  | "No-show";

export interface OpdVisitRecord {
  Visit_ID: string;
  Visit_Date: string; // YYYY-MM-DD
  Department: string;
  Visit_Type: VisitType;
  Appointment_Time: string;
  Arrival_Time: string;
  Registration_Start: string;
  Registration_End: string;
  Consultation_Start: string;
  Consultation_End: string;
  Exit_Time: string;
  Registration_Wait_Min: number | null;
  Registration_Process_Min: number | null;
  Consultation_Wait_Min: number | null;
  Consultation_Duration_Min: number | null;
  Total_TAT_Min: number | null;
  Satisfaction_Score: number | null;
  Appointment_Status: string;
  Queue_Status: QueueStatus;
  Token_Number: string;
  Synthetic_Patient_Label: string;
  isLiveEntry?: boolean;
}

export type ValidationSeverity = "error" | "warning";

export type ValidationCategory =
  | "duplicate"
  | "missing"
  | "invalid_date"
  | "inconsistent_record"
  | "invalid_number";

export interface ValidationIssue {
  rowNumber: number;
  visitId: string;
  field: string;
  severity: ValidationSeverity;
  category: ValidationCategory;
  message: string;
}

export interface ValidationReport {
  fileName: string;
  loadedAt: string;
  totalRawRows: number;
  validRowCount: number;
  quarantinedRowCount: number;
  warningCount: number;
  errorCount: number;
  summaryCounts: {
    duplicates: number;
    missingValues: number;
    invalidDates: number;
    inconsistentRecords: number;
    invalidNumbers: number;
  };
  columnMappingUsed: Record<string, string>;
  unmappedHeaders: string[];
  issues: ValidationIssue[];
}

export interface DepartmentKpi {
  department: string;
  totalVisits: number;
  volumeSharePct: number;
  appointments: number;
  walkIns: number;
  noShows: number;
  avgRegWaitMin: number;
  avgConsultWaitMin: number;
  avgTotalWaitMin: number;
  maxConsultWaitMin: number;
  avgConsultDurationMin: number;
  avgTatMin: number;
  avgSatisfaction: number | null;
  activeQueueCount: number;
  inConsultationCount: number;
  isOvercrowded: boolean;
  congestionReasons: string[];
}

export interface HourlyCongestionPoint {
  hourKey: string; // e.g. "09:00"
  hourLabel: string; // e.g. "09:00–10:00"
  arrivals: number;
  appointments: number;
  walkIns: number;
  avgRegWaitMin: number;
  avgConsultWaitMin: number;
  avgTotalWaitMin: number;
  avgTatMin: number;
  congestionLevel: "Normal" | "Elevated" | "Congested";
}

export interface DailyTrendPoint {
  date: string;
  totalVisits: number;
  appointments: number;
  walkIns: number;
  noShows: number;
  avgWaitMin: number;
  avgConsultMin: number;
  avgTatMin: number;
  avgSatisfaction: number | null;
}

export interface CongestionAlert {
  id: string;
  scope: "Department" | "Peak Hour";
  title: string;
  severity: "Critical" | "Warning";
  metricValue: string;
  detail: string;
}

export interface OpdKpiSummary {
  totalRecordsInScope: number;
  totalOpdVisits: number;
  walkInVisits: number;
  scheduledAppointmentsTotal: number;
  attendedAppointments: number;
  noShowAppointments: number;
  appointmentAttendanceRatePct: number;
  noShowRatePct: number;
  onTimeAppointmentCount: number;
  lateAppointmentCount: number;
  earlyAppointmentCount: number;
  avgRegistrationWaitMin: number;
  avgConsultationWaitMin: number;
  avgTotalWaitMin: number;
  medianTotalWaitMin: number;
  p90TotalWaitMin: number;
  avgConsultationDurationMin: number;
  avgTotalTatMin: number;
  avgSatisfactionScore: number | null;
  uniqueDatesCount: number;
  avgDailyVisits: number;
  avgThroughputPerHour: number;
  peakHourLabel: string;
  peakHourArrivals: number;
  overcrowdedDepartmentCount: number;
  departmentStats: DepartmentKpi[];
  hourlyBreakdown: HourlyCongestionPoint[];
  dailyTrends: DailyTrendPoint[];
  congestionAlerts: CongestionAlert[];
}

export interface AdminAiInsights {
  executiveSummary: string;
  waitingTimePatterns: string[];
  bottlenecks: Array<{
    area: string;
    severity: string;
    evidence: string;
  }>;
  workflowImprovements: string[];
  humanOversightNote: string;
  generatedAt: string;
  modelUsed: string;
  aiDisclosed: boolean;
}

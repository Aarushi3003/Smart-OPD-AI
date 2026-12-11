import { DEPARTMENT_DIRECTORY } from "../data/hospitalDirectory";
import {
  CongestionAlert,
  DailyTrendPoint,
  DepartmentKpi,
  HourlyCongestionPoint,
  OpdKpiSummary,
  OpdVisitRecord,
} from "../types/opd";
import { isNoShowStatus, timeStringToMinutes } from "./datasetEngine";

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function isVisitNoShow(r: OpdVisitRecord): boolean {
  return r.Queue_Status === "No-show" || isNoShowStatus(r.Appointment_Status);
}

function getDeptCapacityPerHour(dept: string): number {
  const found = DEPARTMENT_DIRECTORY.find(
    (d) => d.name.toLowerCase() === dept.toLowerCase()
  );
  return found ? found.hourlyCapacity : 4;
}

export function computeOpdKpis(records: OpdVisitRecord[]): OpdKpiSummary {
  const totalRecordsInScope = records.length;

  const noShowRecords = records.filter((r) => isVisitNoShow(r));
  const attendedVisits = records.filter((r) => !isVisitNoShow(r));

  const walkInVisits = attendedVisits.filter((r) => r.Visit_Type === "Walk-in").length;

  const allScheduledAppointments = records.filter((r) => r.Visit_Type === "Appointment");
  const attendedAppointmentsList = allScheduledAppointments.filter((r) => !isVisitNoShow(r));
  const noShowAppointmentsList = allScheduledAppointments.filter((r) => isVisitNoShow(r));

  const scheduledAppointmentsTotal = allScheduledAppointments.length;
  const attendedAppointments = attendedAppointmentsList.length;
  const noShowAppointments = noShowAppointmentsList.length;

  const appointmentAttendanceRatePct =
    scheduledAppointmentsTotal > 0
      ? round1((attendedAppointments / scheduledAppointmentsTotal) * 100)
      : 0;
  const noShowRatePct =
    scheduledAppointmentsTotal > 0
      ? round1((noShowAppointments / scheduledAppointmentsTotal) * 100)
      : 0;

  const onTimeAppointmentCount = attendedAppointmentsList.filter((r) =>
    /^on\s*time$/i.test(r.Appointment_Status.trim())
  ).length;
  const lateAppointmentCount = attendedAppointmentsList.filter((r) =>
    /^late$/i.test(r.Appointment_Status.trim())
  ).length;
  const earlyAppointmentCount = attendedAppointmentsList.filter((r) =>
    /early/i.test(r.Appointment_Status.trim())
  ).length;

  const regWaits = attendedVisits
    .map((r) => r.Registration_Wait_Min)
    .filter((v): v is number => v !== null && v >= 0);

  const consultWaits = attendedVisits
    .map((r) => r.Consultation_Wait_Min)
    .filter((v): v is number => v !== null && v >= 0);

  const totalWaits = attendedVisits
    .filter((r) => r.Registration_Wait_Min !== null || r.Consultation_Wait_Min !== null)
    .map((r) => (r.Registration_Wait_Min ?? 0) + (r.Consultation_Wait_Min ?? 0));

  const sortedTotalWaits = [...totalWaits].sort((a, b) => a - b);

  const consultDurations = attendedVisits
    .map((r) => r.Consultation_Duration_Min)
    .filter((v): v is number => v !== null && v >= 0);

  const tatValues = attendedVisits
    .map((r) => r.Total_TAT_Min)
    .filter((v): v is number => v !== null && v >= 0);

  const satisfactionValues = attendedVisits
    .map((r) => r.Satisfaction_Score)
    .filter((v): v is number => v !== null && v >= 1 && v <= 5);

  const avgRegistrationWaitMin = round1(mean(regWaits));
  const avgConsultationWaitMin = round1(mean(consultWaits));
  const avgTotalWaitMin = round1(mean(totalWaits));
  const medianTotalWaitMin = round1(percentile(sortedTotalWaits, 0.5));
  const p90TotalWaitMin = round1(percentile(sortedTotalWaits, 0.9));
  const avgConsultationDurationMin = round1(mean(consultDurations));
  const avgTotalTatMin = round1(mean(tatValues));
  const avgSatisfactionScore =
    satisfactionValues.length > 0 ? round1(mean(satisfactionValues)) : null;

  const uniqueDates = Array.from(new Set(records.map((r) => r.Visit_Date))).sort();
  const uniqueDatesCount = uniqueDates.length;
  const avgDailyVisits =
    uniqueDatesCount > 0 ? round1(attendedVisits.length / uniqueDatesCount) : 0;

  // 7-hour operational OPD shift (09:00 - 16:00)
  const operationalHours = Math.max(uniqueDatesCount, 1) * 7;
  const avgThroughputPerHour =
    attendedVisits.length > 0 ? round1(attendedVisits.length / operationalHours) : 0;

  // Department-wise breakdown
  const deptMap = new Map<string, OpdVisitRecord[]>();
  for (const r of records) {
    const key = r.Department || "Unassigned";
    const list = deptMap.get(key) ?? [];
    list.push(r);
    deptMap.set(key, list);
  }

  const departmentStats: DepartmentKpi[] = Array.from(deptMap.entries())
    .map(([department, deptRows]) => {
      const deptAttended = deptRows.filter((r) => !isVisitNoShow(r));
      const deptNoShows = deptRows.filter((r) => isVisitNoShow(r)).length;
      const dRegWaits = deptAttended
        .map((r) => r.Registration_Wait_Min)
        .filter((v): v is number => v !== null && v >= 0);
      const dConsultWaits = deptAttended
        .map((r) => r.Consultation_Wait_Min)
        .filter((v): v is number => v !== null && v >= 0);
      const dTotalWaits = deptAttended
        .filter((r) => r.Registration_Wait_Min !== null || r.Consultation_Wait_Min !== null)
        .map((r) => (r.Registration_Wait_Min ?? 0) + (r.Consultation_Wait_Min ?? 0));
      const dConsultDur = deptAttended
        .map((r) => r.Consultation_Duration_Min)
        .filter((v): v is number => v !== null && v >= 0);
      const dTat = deptAttended
        .map((r) => r.Total_TAT_Min)
        .filter((v): v is number => v !== null && v >= 0);
      const dSat = deptAttended
        .map((r) => r.Satisfaction_Score)
        .filter((v): v is number => v !== null && v >= 1 && v <= 5);

      const dAvgRegWait = round1(mean(dRegWaits));
      const dAvgConsultWait = round1(mean(dConsultWaits));
      const dAvgTotalWait = round1(mean(dTotalWaits));
      const dMaxConsultWait =
        dConsultWaits.length > 0 ? Math.max(...dConsultWaits) : 0;

      const activeQueueCount = deptRows.filter(
        (r) => r.Queue_Status === "Arrived" || r.Queue_Status === "Waiting"
      ).length;
      const inConsultationCount = deptRows.filter(
        (r) => r.Queue_Status === "In Consultation"
      ).length;

      const avgDailyDeptVisits =
        uniqueDatesCount > 0 ? deptAttended.length / uniqueDatesCount : deptAttended.length;
      const capacityPerDay = getDeptCapacityPerHour(department) * 7;

      const congestionReasons: string[] = [];
      if (dAvgConsultWait >= 15) {
        congestionReasons.push(`Avg consultation wait ${dAvgConsultWait} min (>=15m threshold)`);
      }
      if (dMaxConsultWait >= 45) {
        congestionReasons.push(`Peak wait reached ${dMaxConsultWait} min`);
      }
      if (avgDailyDeptVisits > capacityPerDay) {
        congestionReasons.push(
          `${round1(avgDailyDeptVisits)} visits/day exceeds ~${capacityPerDay}/day nominal capacity`
        );
      }
      if (activeQueueCount >= 5) {
        congestionReasons.push(`${activeQueueCount} patients currently waiting in live queue`);
      }

      return {
        department,
        totalVisits: deptAttended.length,
        volumeSharePct:
          attendedVisits.length > 0
            ? round1((deptAttended.length / attendedVisits.length) * 100)
            : 0,
        appointments: deptAttended.filter((r) => r.Visit_Type === "Appointment").length,
        walkIns: deptAttended.filter((r) => r.Visit_Type === "Walk-in").length,
        noShows: deptNoShows,
        avgRegWaitMin: dAvgRegWait,
        avgConsultWaitMin: dAvgConsultWait,
        avgTotalWaitMin: dAvgTotalWait,
        maxConsultWaitMin: dMaxConsultWait,
        avgConsultDurationMin: round1(mean(dConsultDur)),
        avgTatMin: round1(mean(dTat)),
        avgSatisfaction: dSat.length > 0 ? round1(mean(dSat)) : null,
        activeQueueCount,
        inConsultationCount,
        isOvercrowded: congestionReasons.length > 0,
        congestionReasons,
      };
    })
    .sort((a, b) => b.totalVisits - a.totalVisits);

  // Hourly breakdown (09:00 through 15:00)
  const hourBuckets = [9, 10, 11, 12, 13, 14, 15];
  const hourlyMap = new Map<number, OpdVisitRecord[]>();
  hourBuckets.forEach((h) => hourlyMap.set(h, []));

  for (const r of attendedVisits) {
    const mins =
      timeStringToMinutes(r.Arrival_Time) ?? timeStringToMinutes(r.Appointment_Time);
    if (mins === null) continue;
    const hr = Math.floor(mins / 60);
    const bucket = Math.min(Math.max(hr, 9), 15);
    const list = hourlyMap.get(bucket) ?? [];
    list.push(r);
    hourlyMap.set(bucket, list);
  }

  const hourlyBreakdown: HourlyCongestionPoint[] = hourBuckets.map((h) => {
    const rows = hourlyMap.get(h) ?? [];
    const hReg = rows
      .map((r) => r.Registration_Wait_Min)
      .filter((v): v is number => v !== null && v >= 0);
    const hConsult = rows
      .map((r) => r.Consultation_Wait_Min)
      .filter((v): v is number => v !== null && v >= 0);
    const hTotal = rows
      .filter((r) => r.Registration_Wait_Min !== null || r.Consultation_Wait_Min !== null)
      .map((r) => (r.Registration_Wait_Min ?? 0) + (r.Consultation_Wait_Min ?? 0));
    const hTat = rows
      .map((r) => r.Total_TAT_Min)
      .filter((v): v is number => v !== null && v >= 0);

    const avgCW = round1(mean(hConsult));
    const avgTW = round1(mean(hTotal));
    const arrivalsPerDay = uniqueDatesCount > 0 ? rows.length / uniqueDatesCount : rows.length;

    let congestionLevel: "Normal" | "Elevated" | "Congested" = "Normal";
    if (avgCW >= 18 || arrivalsPerDay >= 18) {
      congestionLevel = "Congested";
    } else if (avgCW >= 10 || arrivalsPerDay >= 13) {
      congestionLevel = "Elevated";
    }

    const startLabel = `${String(h).padStart(2, "0")}:00`;
    const endLabel = `${String(h + 1).padStart(2, "0")}:00`;

    return {
      hourKey: startLabel,
      hourLabel: `${startLabel}–${endLabel}`,
      arrivals: rows.length,
      appointments: rows.filter((r) => r.Visit_Type === "Appointment").length,
      walkIns: rows.filter((r) => r.Visit_Type === "Walk-in").length,
      avgRegWaitMin: round1(mean(hReg)),
      avgConsultWaitMin: avgCW,
      avgTotalWaitMin: avgTW,
      avgTatMin: round1(mean(hTat)),
      congestionLevel,
    };
  });

  const peakHour = hourlyBreakdown.reduce<HourlyCongestionPoint>(
    (best, cur) => (cur.arrivals > best.arrivals ? cur : best),
    hourlyBreakdown[0] ?? {
      hourKey: "10:00",
      hourLabel: "10:00–11:00",
      arrivals: 0,
      appointments: 0,
      walkIns: 0,
      avgRegWaitMin: 0,
      avgConsultWaitMin: 0,
      avgTotalWaitMin: 0,
      avgTatMin: 0,
      congestionLevel: "Normal",
    }
  );

  // Daily trends
  const dailyTrends: DailyTrendPoint[] = uniqueDates.map((date) => {
    const dayRows = records.filter((r) => r.Visit_Date === date);
    const dayAttended = dayRows.filter((r) => !isVisitNoShow(r));
    const dayNoShows = dayRows.filter((r) => isVisitNoShow(r)).length;
    const dTotalWaits = dayAttended
      .filter((r) => r.Registration_Wait_Min !== null || r.Consultation_Wait_Min !== null)
      .map((r) => (r.Registration_Wait_Min ?? 0) + (r.Consultation_Wait_Min ?? 0));
    const dConsult = dayAttended
      .map((r) => r.Consultation_Duration_Min)
      .filter((v): v is number => v !== null && v >= 0);
    const dTat = dayAttended
      .map((r) => r.Total_TAT_Min)
      .filter((v): v is number => v !== null && v >= 0);
    const dSat = dayAttended
      .map((r) => r.Satisfaction_Score)
      .filter((v): v is number => v !== null && v >= 1 && v <= 5);

    return {
      date,
      totalVisits: dayAttended.length,
      appointments: dayAttended.filter((r) => r.Visit_Type === "Appointment").length,
      walkIns: dayAttended.filter((r) => r.Visit_Type === "Walk-in").length,
      noShows: dayNoShows,
      avgWaitMin: round1(mean(dTotalWaits)),
      avgConsultMin: round1(mean(dConsult)),
      avgTatMin: round1(mean(dTat)),
      avgSatisfaction: dSat.length > 0 ? round1(mean(dSat)) : null,
    };
  });

  // Deterministic Congestion Alerts
  const congestionAlerts: CongestionAlert[] = [];
  for (const d of departmentStats) {
    if (d.isOvercrowded) {
      congestionAlerts.push({
        id: `dept-${d.department}`,
        scope: "Department",
        title: `${d.department} Overcrowding`,
        severity: d.avgConsultWaitMin >= 20 || d.maxConsultWaitMin >= 60 ? "Critical" : "Warning",
        metricValue: `${d.avgTotalWaitMin}m avg wait`,
        detail: d.congestionReasons.join(" · "),
      });
    }
  }

  for (const h of hourlyBreakdown) {
    if (h.congestionLevel === "Congested") {
      congestionAlerts.push({
        id: `hour-${h.hourKey}`,
        scope: "Peak Hour",
        title: `Peak Surge (${h.hourLabel})`,
        severity: h.avgConsultWaitMin >= 22 ? "Critical" : "Warning",
        metricValue: `${h.arrivals} visits · ${h.avgConsultWaitMin}m consult wait`,
        detail: `${h.walkIns} walk-ins and ${h.appointments} appointments arrived during ${h.hourLabel}.`,
      });
    }
  }

  return {
    totalRecordsInScope,
    totalOpdVisits: attendedVisits.length,
    walkInVisits,
    scheduledAppointmentsTotal,
    attendedAppointments,
    noShowAppointments,
    appointmentAttendanceRatePct,
    noShowRatePct,
    onTimeAppointmentCount,
    lateAppointmentCount,
    earlyAppointmentCount,
    avgRegistrationWaitMin,
    avgConsultationWaitMin,
    avgTotalWaitMin,
    medianTotalWaitMin,
    p90TotalWaitMin,
    avgConsultationDurationMin,
    avgTotalTatMin,
    avgSatisfactionScore,
    uniqueDatesCount,
    avgDailyVisits,
    avgThroughputPerHour,
    peakHourLabel: peakHour.hourLabel,
    peakHourArrivals: peakHour.arrivals,
    overcrowdedDepartmentCount: departmentStats.filter((d) => d.isOvercrowded).length,
    departmentStats,
    hourlyBreakdown,
    dailyTrends,
    congestionAlerts,
  };
}

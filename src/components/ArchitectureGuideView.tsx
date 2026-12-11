import React from "react";
import { BookOpen, Cpu, Database, Lock, ShieldCheck } from "lucide-react";

export const ArchitectureGuideView: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Architecture Overview */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="pb-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            SmartOPD AI — System Architecture & Academic Documentation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chitkara Business School · MBA Healthcare & Hospital Management Project
            Demonstration (Aarogya Multispeciality Hospital)
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Database className="w-4 h-4 text-sky-700" />
              <span>1. Presentation & State Layer (React + TypeScript)</span>
            </div>
            <p className="text-slate-600 mt-2 leading-relaxed">
              Modular single-page React 19 + Tailwind CSS frontend housing three role
              interfaces (Patient Assistant, Receptionist Desk, Hospital Administrator)
              plus a CSV/Excel Validation Audit center.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Cpu className="w-4 h-4 text-teal-700" />
              <span>2. Deterministic KPI & Validation Engine</span>
            </div>
            <p className="text-slate-600 mt-2 leading-relaxed">
              Computes all 7 hospital KPIs mathematically in TypeScript directly from
              verified dataset rows. Validates missing values, duplicate IDs, invalid
              dates, and timestamp inversions without altering original records.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Lock className="w-4 h-4 text-sky-700" />
              <span>3. Express API Proxy & Gemini AI Layer</span>
            </div>
            <p className="text-slate-600 mt-2 leading-relaxed">
              Node/Express backend (<code className="font-mono">server.ts</code>) calls
              the <code className="font-mono">@google/genai</code> SDK securely using
              server-side <code className="font-mono">GEMINI_API_KEY</code>. Gemini is
              grounded strictly in verified KPI JSON and never invents metrics.
            </p>
          </div>
        </div>
      </section>

      {/* Deterministic KPI Formulas */}
      <section className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="text-base font-semibold text-slate-900 pb-4 border-b border-slate-100">
          Authoritative Seven-KPI Calculation Formulas
        </h2>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">KPI</th>
                <th className="py-2 px-4 font-medium">Deterministic Formula</th>
                <th className="py-2 pl-4 font-medium">Operational Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  1. Total OPD Visits
                </td>
                <td className="py-2.5 px-4 font-mono">
                  Count(records where Queue_Status != &quot;No-show&quot;)
                </td>
                <td className="py-2.5 pl-4">
                  Tracks realized outpatient footfall across Appointments and Walk-ins.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  2. Average Waiting Time
                </td>
                <td className="py-2.5 px-4 font-mono">
                  Mean(Registration_Wait_Min + Consultation_Wait_Min)
                </td>
                <td className="py-2.5 pl-4">
                  Measures end-to-end patient delay before seeing the doctor.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  3. Average Consultation Time
                </td>
                <td className="py-2.5 px-4 font-mono">
                  Mean(Consultation_Duration_Min)
                </td>
                <td className="py-2.5 pl-4">
                  Benchmarks clinician service time and room turnover efficiency.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  4. Appointment Attendance Rate
                </td>
                <td className="py-2.5 px-4 font-mono">
                  (Attended_Appointments / Scheduled_Appointments) × 100
                </td>
                <td className="py-2.5 pl-4">
                  Evaluates adherence to pre-booked outpatient slots.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  5. No-Show Rate
                </td>
                <td className="py-2.5 px-4 font-mono">
                  (NoShow_Appointments / Scheduled_Appointments) × 100
                </td>
                <td className="py-2.5 pl-4">
                  Highlights unutilized appointment slots for reminder interventions.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  6. Department-Wise Volume
                </td>
                <td className="py-2.5 px-4 font-mono">
                  Count(visits per Department) &amp; Share(%)
                </td>
                <td className="py-2.5 pl-4">
                  Identifies high-demand clinics (e.g., General Medicine, Orthopaedics).
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  7. OPD Throughput & Congestion
                </td>
                <td className="py-2.5 px-4 font-mono">
                  Total_Visits / (Active_Days × 7_OPD_Hours)
                </td>
                <td className="py-2.5 pl-4">
                  Detects hourly arrival surges and overcrowded departments (&ge;15m wait).
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Responsible AI & Testing Instructions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100">
            <ShieldCheck className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Responsible AI & Healthcare Privacy Safeguards
            </h2>
          </div>
          <ul className="mt-4 space-y-2.5 text-xs text-slate-700 list-disc list-inside leading-relaxed">
            <li>
              <strong>Synthetic Data Only:</strong> Uses anonymous synthetic IDs (
              <code className="font-mono">OPD001</code>–
              <code className="font-mono">OPD500</code>) with zero real patient names,
              phone numbers, or electronic medical records.
            </li>
            <li>
              <strong>Strict Non-Clinical Boundary:</strong> Both Patient and
              Administrator AI assistants reject medical diagnosis, test interpretation,
              or prescription queries and redirect urgent cases to hospital staff.
            </li>
            <li>
              <strong>Deterministic Authority:</strong> KPI cards and charts never rely
              on LLM estimation; Gemini strictly narrates pre-computed verified numbers.
            </li>
            <li>
              <strong>Human Oversight & Server-Side Keys:</strong> All AI recommendations
              carry explicit human-review disclosures, and <code className="font-mono">GEMINI_API_KEY</code> remains exclusively on the Express backend.
            </li>
          </ul>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100">
            <BookOpen className="w-4 h-4 text-sky-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Running & Testing Guide (MBA Demonstration)
            </h2>
          </div>
          <ol className="mt-4 space-y-2.5 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
            <li>
              <strong>Local Setup:</strong> Install dependencies with{" "}
              <code className="font-mono">npm install</code>, set{" "}
              <code className="font-mono">GEMINI_API_KEY</code> in AI Studio Secrets or{" "}
              <code className="font-mono">.env</code>, and start with{" "}
              <code className="font-mono">npm run dev</code> on port 3000.
            </li>
            <li>
              <strong>Test Administrator Dashboard:</strong> Filter by{" "}
              <em>General Medicine</em> or <em>2026-12-08</em>, observe all 7 KPIs and
              charts update, then click <strong>Generate Daily OPD Summary</strong>.
            </li>
            <li>
              <strong>Test Receptionist Workflow:</strong> Click{" "}
              <strong>Stage Active Shift Queue</strong> or register a new synthetic
              walk-in, update status from <em>Waiting</em> to <em>In Consultation</em>{" "}
              to <em>Completed</em>, and inspect the printable token slip.
            </li>
            <li>
              <strong>Test Patient Assistant:</strong> Look up token{" "}
              <code className="font-mono">OPD498</code>, switch language to Hindi or
              Punjabi, and ask about registration steps or waiting times.
            </li>
            <li>
              <strong>Test CSV/Excel Validation:</strong> Open{" "}
              <em>Dataset & Validation</em>, click{" "}
              <strong>Test Validation with Dirty Sample</strong> to verify duplicate
              and invalid-date catching, or upload your own CSV/XLSX sheet.
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
};

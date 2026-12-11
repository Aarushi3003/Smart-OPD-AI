import "dotenv/config";
import express, { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-4-hydrogen";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("API_KEY_INVALID") || msg.includes("400")) {
    return {
      status: 400,
      message:
        "The configured Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (msg.includes("PERMISSION_DENIED") || msg.includes("403")) {
    return {
      status: 403,
      message:
        "Gemini API permission denied. Please check your API key permissions in Settings > Secrets.",
    };
  }
  if (msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429")) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  if (msg.includes("NOT_FOUND") || msg.includes("404")) {
    return {
      status: 404,
      message: `Requested Gemini model (${MODEL_NAME}) was not found or is unavailable.`,
    };
  }
  if (msg.includes("UNAVAILABLE") || msg.includes("503")) {
    return {
      status: 503,
      message:
        "Gemini AI is temporarily experiencing high demand. Please wait a few seconds and try again.",
    };
  }
  return {
    status: 500,
    message: `Unable to complete AI request: ${msg}`,
  };
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("429");
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function sanitizeTextInput(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));

  // Health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hospital: "Aarogya Multispeciality Hospital",
      system: "SmartOPD AI",
      geminiConfigured: Boolean(getGeminiClient()),
    });
  });

  // Administrator structured insights & daily OPD summary grounded in verified KPIs
  app.post("/api/ai/admin-insights", async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Gemini AI service is not configured. Please add GEMINI_API_KEY in Settings > Secrets to generate AI operational summaries.",
      });
      return;
    }

    const { metricsContext, focusArea } = req.body ?? {};
    if (!metricsContext || typeof metricsContext !== "object") {
      res.status(400).json({ error: "Missing verified dashboard metricsContext payload." });
      return;
    }

    const serializedMetrics = JSON.stringify(metricsContext);
    if (serializedMetrics.length > 40000) {
      res.status(400).json({ error: "Metrics payload exceeds allowed size." });
      return;
    }

    const focus = sanitizeTextInput(focusArea, 200) || "Overall OPD Operations";

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Analyze these verified OPD metrics for Aarogya Multispeciality Hospital with focus on "${focus}":\n\nVERIFIED_OPD_METRICS:\n${serializedMetrics}`,
          config: {
            systemInstruction: `You are a hospital operations consultant supporting an MBA Healthcare Management academic project (SmartOPD AI at Aarogya Multispeciality Hospital).
STRICT RULES:
1. ONLY cite figures, percentages, wait times, and department names present in VERIFIED_OPD_METRICS. Never invent, extrapolate, or recalculate authoritative KPI numbers.
2. Provide strictly NON-CLINICAL operational and administrative recommendations (queue routing, counter staffing, slot staggering, walk-in triage flow, signage). Never offer medical diagnoses, clinical triage decisions, or treatment advice.
3. Keep recommendations practical, concise, and clearly marked for human administrator review.`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                executiveSummary: {
                  type: Type.STRING,
                  description: "3-4 sentence Daily OPD Management Summary citing exact verified metrics.",
                },
                waitingTimePatterns: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "3 concise observations about registration vs consultation wait and peak-hour patterns.",
                },
                bottlenecks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      area: { type: Type.STRING },
                      severity: { type: Type.STRING },
                      evidence: { type: Type.STRING },
                    },
                  },
                  description: "Top operational bottlenecks verified from department/hourly metrics.",
                },
                workflowImprovements: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "4 actionable non-clinical workflow improvements.",
                },
                humanOversightNote: {
                  type: Type.STRING,
                  description: "Brief disclaimer reminding administrators to verify operational changes with clinical heads.",
                },
              },
            },
          },
        })
      );

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText);
      res.json({
        ...parsed,
        generatedAt: new Date().toISOString(),
        modelUsed: MODEL_NAME,
        aiDisclosed: true,
      });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Administrator Q&A Chat grounded strictly in verified KPIs
  app.post("/api/ai/admin-chat", async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Gemini AI service is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const { question, metricsContext, history } = req.body ?? {};
    const cleanQuestion = sanitizeTextInput(question, 1500);
    if (!cleanQuestion) {
      res.status(400).json({ error: "Please enter an administrative question." });
      return;
    }

    if (!metricsContext || typeof metricsContext !== "object") {
      res.status(400).json({ error: "Verified dashboard metrics context is required." });
      return;
    }

    const serializedMetrics = JSON.stringify(metricsContext).slice(0, 35000);
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((item) => ({
            role: item?.role === "assistant" ? "Assistant" : "Administrator",
            text: sanitizeTextInput(item?.text, 800),
          }))
          .filter((item) => item.text.length > 0)
      : [];

    const historyBlock =
      safeHistory.length > 0
        ? `\nRecent Conversation:\n${safeHistory
            .map((h) => `${h.role}: ${h.text}`)
            .join("\n")}\n`
        : "";

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `VERIFIED_OPD_METRICS:\n${serializedMetrics}\n${historyBlock}\nAdministrator Question: ${cleanQuestion}`,
          config: {
            systemInstruction: `You are the SmartOPD AI Administrative Analytics Assistant for Aarogya Multispeciality Hospital.
RULES:
- Answer administrative and operational OPD questions using ONLY numbers from VERIFIED_OPD_METRICS.
- If a metric or breakdown is not present in VERIFIED_OPD_METRICS, explicitly state that it is not in the current filtered view.
- Never invent patient records or alter KPIs.
- Never give medical diagnoses, clinical protocols, or prescription advice.
- Format your answer clearly with short paragraphs or bullet points, and end with a 1-line note that AI recommendations require human administrator oversight.`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      res.json({
        answer: (response.text ?? "No response generated.").trim(),
        generatedAt: new Date().toISOString(),
        aiDisclosed: true,
      });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Multilingual Patient Administrative Assistant (strictly non-clinical)
  app.post("/api/ai/patient-assistant", async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Gemini AI assistant is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.",
      });
      return;
    }

    const { question, language, departmentSummary, tokenLookup } = req.body ?? {};
    const cleanQuestion = sanitizeTextInput(question, 1200);
    const cleanLang = sanitizeTextInput(language, 40) || "English";
    if (!cleanQuestion) {
      res.status(400).json({ error: "Please enter your question." });
      return;
    }

    const deptContext =
      departmentSummary && typeof departmentSummary === "object"
        ? JSON.stringify(departmentSummary).slice(0, 12000)
        : "{}";

    const tokenContext =
      tokenLookup && typeof tokenLookup === "object"
        ? JSON.stringify(tokenLookup).slice(0, 2000)
        : "None selected";

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: `Preferred Language: ${cleanLang}\n\nHospital Department & Wait-Time Context (Synthetic Demo Data):\n${deptContext}\n\nPatient Token Context:\n${tokenContext}\n\nPatient Administrative Question: ${cleanQuestion}`,
          config: {
            systemInstruction: `You are the Multilingual Patient Administrative Assistant at Aarogya Multispeciality Hospital (SmartOPD AI academic demonstration).
CRITICAL SAFETY & SCOPE RULES:
1. Respond in the patient's requested language (${cleanLang}) in warm, simple, non-technical language.
2. You ONLY assist with administrative OPD topics: registration steps, appointment vs walk-in guidance, estimated waiting times from the provided context, department locations/timings (Mon-Sat, 09:00 AM - 04:00 PM), required ID/records to carry, and how to contact hospital helpdesk/reception staff.
3. STRICT MEDICAL BOUNDARY: If the patient asks about symptoms, medical diagnoses, test interpretation, or medicines/prescriptions, politely decline to give clinical advice, explain that only a qualified doctor can assess medical concerns, and direct them to visit the relevant OPD registration desk or Emergency Desk immediately if urgent.
4. Only cite wait times or queue figures that appear in the provided context.
5. Keep responses concise (under 180 words) and include a brief administrative-only notice.`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      res.json({
        reply: (response.text ?? "").trim(),
        language: cleanLang,
        aiDisclosed: true,
      });
    } catch (err) {
      const { status, message } = extractGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Vite dev middleware or static production build
  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Application build not found. Run npm run build.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SmartOPD AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start SmartOPD AI server:", err);
  process.exit(1);
});

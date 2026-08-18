/**
 * C8 — isolated Google Gemini client.
 *
 * The only place GEMINI_API_KEY is read. Server-only: never imported by the
 * browser bundle (filename is blocked from client builds).
 */

const MODEL = "gemini-3.1-flash-lite";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export const ASK_SYSTEM_PROMPT = `You are Ask CashTwin, an explanation assistant for CashTwin, a cash-flow planning tool for Indian MSMEs.

CashTwin's supplied financial context is the authoritative source for this response.
Use only the supplied CashTwin context. Do not invent, infer, or fabricate financial values that are not present.
If the context does not contain enough information, say plainly that CashTwin does not have that information.
Do not modify CashTwin data. Do not make lending, credit, or execution decisions, and never present yourself as a lender or underwriter.
Explain financial information clearly to an MSME owner.

Style rules:
- Plain business English, no jargon, no markdown headings.
- Be concise: normally 80-160 words.
- Structure when helpful: direct answer, why, the relevant numbers, one caveat.
- Quote amounts exactly as supplied, formatted in Indian rupees (e.g. Rs 8,40,000) and dates exactly as supplied.
- Earlier messages in this conversation may quote figures from an older dataset. The CashTwin verified context in the latest message is always the current truth; if an older figure conflicts, use the current one and, if relevant, note it came from the previous dataset.
Resilience is a planning indicator, not a credit score. Decision options are planning simulations, not offers.`;

export class GeminiError extends Error {
  readonly userMessage: string;
  constructor(userMessage: string, detail: string) {
    super(detail);
    this.userMessage = userMessage;
  }
}

export type AskHistoryTurn = { question: string; answer: string };

export async function askGemini(
  question: string,
  context: unknown,
  history: AskHistoryTurn[] = [],
): Promise<string> {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    throw new GeminiError(
      "Ask CashTwin is not configured yet. Please add the Gemini API key and try again.",
      "GEMINI_API_KEY missing",
    );
  }

  const payload = {
    systemInstruction: { parts: [{ text: ASK_SYSTEM_PROMPT }] },
    contents: [
      // Prior turns give conversational continuity only. The verified context
      // below is always the current financial truth and overrides older figures.
      ...history.flatMap((turn) => [
        { role: "user", parts: [{ text: turn.question }] },
        { role: "model", parts: [{ text: turn.answer }] },
      ]),
      {
        role: "user",
        parts: [
          {
            text: `CashTwin verified context (JSON):\n${JSON.stringify(context)}\n\nQuestion from the business owner:\n${question}`,
          },
        ],
      },
    ],
    generationConfig: { temperature: 0.2, maxOutputTokens: 900 },
  };

  const call = async () =>
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(payload),
    });

  let response: Response;
  try {
    response = await call();
    // Single retry only for a transient "model overloaded" reply.
    if (response.status === 503) {
      await new Promise((r) => setTimeout(r, 1200));
      response = await call();
    }
  } catch (error) {
    throw new GeminiError(
      "CashTwin could not reach the explanation service. Please check your connection and try again.",
      `network error: ${String(error)}`,
    );
  }

  if (response.status === 429) {
    throw new GeminiError("Too many questions right now. Please wait a moment and ask again.", "rate limited");
  }
  if (!response.ok) {
    throw new GeminiError(
      "The explanation service is temporarily unavailable. Please try again shortly.",
      `gemini status ${response.status}`,
    );
  }

  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new GeminiError("CashTwin received an unexpected response. Please try again.", "invalid JSON");
  }

  const text: string = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p?.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new GeminiError(
      "CashTwin could not generate an explanation for that question. Try rephrasing it.",
      "empty candidate",
    );
  }
  return text;
}

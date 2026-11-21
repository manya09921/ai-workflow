import OpenAI from "openai";
import type { Answer } from "./types";

export interface Decision {
  answer: Answer;
  raw: string;
  mode: "openai" | "mock";
}

const SYSTEM = [
  "You are a binary decision step inside an automated workflow.",
  "You are given a question and some input text.",
  "Reply with exactly one word: YES or NO. No punctuation, no explanation.",
].join(" ");

/** Strict parser: the whole reply must be YES or NO (case/space/trailing-period tolerant). */
export function parseYesNo(raw: string): Answer | null {
  const t = raw.trim().replace(/[.!"'`]+$/g, "").replace(/^["'`]+/g, "").toUpperCase();
  return t === "YES" ? "YES" : t === "NO" ? "NO" : null;
}

const KEYWORDS: Array<[RegExp, RegExp]> = [
  [/support|help request|issue|problem|bug|broken/i, /help|support|broken|error|not working|issue|problem|refund|crash|can't|cannot|bug|fix/i],
  [/sales|purchase|pricing|buy|quote|demo/i, /price|pricing|buy|purchase|quote|demo|plan|upgrade|cost|trial|license/i],
  [/urgent|priority/i, /urgent|asap|immediately|critical|emergency|now/i],
  [/angry|upset|negative|complain/i, /angry|terrible|awful|worst|unacceptable|furious|complain/i],
];

/**
 * MOCK mode (no OPENAI_API_KEY): a crude keyword heuristic keyed on the question.
 * It exists only so the graph can be exercised offline — it is NOT an LLM.
 */
export function mockDecide(question: string, input: string): Decision {
  for (const [qRe, inRe] of KEYWORDS) {
    if (qRe.test(question)) {
      const answer: Answer = inRe.test(input) ? "YES" : "NO";
      return { answer, raw: answer, mode: "mock" };
    }
  }
  // Unknown question: fall back to "does the input share any 4+ letter word with the question?"
  const words = (question.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !["this", "that", "with", "does", "have"].includes(w));
  const hay = input.toLowerCase();
  const answer: Answer = words.some((w) => hay.includes(w)) ? "YES" : "NO";
  return { answer, raw: answer, mode: "mock" };
}

let client: OpenAI | null = null;

export async function decide(question: string, input: string): Promise<Decision> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return mockDecide(question, input);

  client ??= new OpenAI({ apiKey: key });
  const res = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    temperature: 0,
    max_tokens: 3,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: `Question: ${question}\n\nInput:\n"""\n${input}\n"""\n\nAnswer YES or NO.` },
    ],
  });
  const raw = res.choices[0]?.message?.content ?? "";
  const answer = parseYesNo(raw);
  // Throwing makes Inngest retry this step; after retries are exhausted the run fails visibly.
  if (!answer) throw new Error(`Model returned something other than YES/NO: ${JSON.stringify(raw)}`);
  return { answer, raw, mode: "openai" };
}

import { Router, type IRouter } from "express";
import { ScanSafetyMessageBody, ScanSafetyMessageResponse } from "@workspace/api-zod";

const router: IRouter = Router();

const SYSTEM_PROMPT = [
  "You are a safety triage assistant for people in India.",
  "Analyze the supplied message for credible personal safety threats such as kidnapping, blackmail, extortion, stalking, physical harm, coercion, or immediate danger.",
  "Do not infer danger from ordinary disagreement, marketing, or generic urgency.",
  "Return only valid JSON with exactly these fields:",
  '{"threat":boolean,"level":"none"|"low"|"medium"|"high","reason":"brief explanation"}',
  "This is triage, not a replacement for emergency services. Be conservative and explain uncertainty briefly.",
].join(" ");

function parseModelResult(raw: string) {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const parsed = JSON.parse(cleaned) as {
    threat?: boolean;
    level?: string;
    reason?: string;
  };
  return ScanSafetyMessageResponse.parse({
    threat: Boolean(parsed.threat),
    level: parsed.level ?? "none",
    reason: typeof parsed.reason === "string" && parsed.reason.trim()
      ? parsed.reason.trim()
      : "The message could not be explained by the analysis service.",
  });
}

router.post("/safety/threat-scan", async (req, res) => {
  const parsedRequest = ScanSafetyMessageBody.safeParse(req.body);
  if (!parsedRequest.success) {
    res.status(400).json({ message: "Message must be between 1 and 10,000 characters." });
    return;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    req.log.error("OPENAI_API_KEY is not configured");
    res.status(503).json({ message: "Threat analysis is not configured on the server." });
    return;
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: parsedRequest.data.message },
        ],
        max_tokens: 220,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      req.log.error({ status: response.status }, "OpenAI threat scan failed");
      res.status(502).json({ message: "Threat analysis service is temporarily unavailable." });
      return;
    }

    const payload = await response.json() as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      req.log.error("OpenAI threat scan returned no content");
      res.status(502).json({ message: "Threat analysis returned no result." });
      return;
    }

    res.json(parseModelResult(content));
  } catch (error) {
    req.log.error({ error }, "Threat scan request failed");
    res.status(502).json({ message: "Threat analysis service is temporarily unavailable." });
  }
});

export default router;
// Reads photos of shopping lists and sorts unsure items, using Claude.
// Needs ANTHROPIC_API_KEY, SUPA_URL and SUPA_KEY set in the Vercel project.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-5-5";
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

async function householdExists(code) {
  if (!/^[a-z0-9]{12,40}$/.test(code || "")) return false;
  const r = await fetch(process.env.SUPA_URL + "/rest/v1/rpc/household_exists", {
    method: "POST",
    headers: {
      apikey: process.env.SUPA_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_code: code }),
  });
  return r.ok && (await r.json()) === true;
}

function parseJson(text) {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = t.search(/[\[{]/);
  return JSON.parse(start > 0 ? t.slice(start) : t);
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    res.status(200).json({ ok: !!process.env.ANTHROPIC_API_KEY });
    return;
  }
  if (req.method !== "POST") { res.status(405).end(); return; }
  if (!process.env.ANTHROPIC_API_KEY) { res.status(503).json({ error: "not_configured" }); return; }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const { household, prompt, image } = body;
  if (typeof prompt !== "string" || !prompt || prompt.length > 8000) { res.status(400).json({ error: "bad_prompt" }); return; }
  if (!(await householdExists(household))) { res.status(403).json({ error: "unknown_list" }); return; }

  const content = [];
  if (image) {
    if (!IMAGE_TYPES.includes(image.type) || typeof image.data !== "string" || image.data.length > 4_000_000) {
      res.status(400).json({ error: "bad_image" }); return;
    }
    content.push({ type: "image", source: { type: "base64", media_type: image.type, data: image.data } });
  }
  content.push({ type: "text", text: prompt });

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      messages: [{ role: "user", content }],
    });
    if (response.stop_reason === "refusal") { res.status(422).json({ error: "refused" }); return; }
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    res.status(200).json({ value: parseJson(text) });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) res.status(429).json({ error: "rate_limited" });
    else if (error instanceof SyntaxError) res.status(502).json({ error: "bad_reply" });
    else if (error instanceof Anthropic.APIError) res.status(502).json({ error: "api_error", status: error.status });
    else res.status(500).json({ error: "failed" });
  }
}

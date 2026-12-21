/**
 * NIGHTGUARD Gemini ModelProvider adapter.
 * Implements the observed Omega ModelProvider generate(request) contract.
 * API key is read at call time and never embedded in source.
 */
export class NightguardGeminiProvider {
  id = "nightguard-gemini";
  supports = ["text"];
  billingSource = "caller";
  honorsMaxOutputTokens = true;
  constructor(options = {}) {
    this.model = options.model || process.env.NIGHTGUARD_GEMINI_MODEL || "gemini-3.5-flash-lite";
    this.fetch = options.fetch || globalThis.fetch;
  }
  async generate(request) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY is not set.");
    const messages = (request.messages || []).map(m => {
      const role = m.role === "assistant" ? "model" : "user";
      const content = typeof m.content === "string" ? m.content :
        Array.isArray(m.content) ? m.content.map(p => p.text || "").join("\n") : "";
      return { role, parts: [{ text: content }] };
    }).filter(m => m.parts[0].text);
    const system = request.messages?.find(m => m.role === "system");
    const body = {
      contents: messages.filter(m => m.role !== "model" || true),
      ...(system ? { systemInstruction: { parts: [{ text: String(system.content) }] } } : {}),
      generationConfig: request.maxOutputTokens ?
        { maxOutputTokens: request.maxOutputTokens } : {}
    };
    const response = await this.fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      this.model + ":generateContent",
      { method: "POST", headers: {
        "content-type": "application/json", "x-goog-api-key": key
      }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) }
    );
    const data = await response.json();
    if (!response.ok) throw new Error("Gemini provider HTTP " + response.status);
    const content = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("");
    if (!content) throw new Error("Gemini returned an empty response.");
    return { content };
  }
}

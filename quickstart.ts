import { ChatCompletionsCompatibleProvider, OmegaRuntime, ProviderRegistry, SkillRegistry, ToolRegistry, type AgentSpec, type GuardrailCheck } from "@future-agi/omega-core";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import agentJson from "./omega.agent.json" with { type: "json" };
import { scaffoldTools } from "./tools.js";
import { scaffoldSkills } from "./skills.js";

const agent = agentJson as AgentSpec;
const geminiKey = readFileSync(`${homedir()}/.config/nightguard/gemini.key`, "utf8").trim();
if (!geminiKey) throw new Error("Gemini API key is missing.");
const providers = new ProviderRegistry().register(
  new ChatCompletionsCompatibleProvider({ id: "gemini", model: "gemini-3.5-flash-lite", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", apiKey: geminiKey })
);
const tools = new ToolRegistry();
for (const tool of scaffoldTools) {
  tools.register(tool);
}
// The spec's skills are registered too: a spec that declares a skill nothing registers is blocked
// by the agent contract, so the generated app must supply every capability its own spec names.
const skills = new SkillRegistry();
for (const skill of scaffoldSkills) {
  skills.register(skill);
}
const approvalGuardrail: GuardrailCheck = {
  id: "approval-for-external-actions",
  stages: ["tool_call"],
  check: ({ tool }) => {
    const allowedLocalTools = new Set([
      "approval_request",
      "search_docs",
      "create_ticket"
    ]);

    if (tool?.name && allowedLocalTools.has(tool.name)) {
      return { action: "pass" };
    }

    return {
      action: "block",
      reason: `Unapproved tool call: ${tool?.name ?? "unknown"}`,
      message: "This tool is not enabled. Obtain human review before enabling external actions."
    };
  }
};

const runtime = new OmegaRuntime({
  providers,
  tools,
  skills,
  guardrailChecks: [approvalGuardrail]
});

const output = await runtime.run(agent, {
  input: "Reply with exactly NIGHTGUARD_GEMINI_LIVE_OK",
  sessionId: "init-session",
  userId: "local-user",
  workspaceId: "local-workspace"
});

console.log(output.content);
console.error("Next: omega dev opens Studio, where you can run this agent and see each step.");

import {
  ChatCompletionsCompatibleProvider,
  OmegaRuntime,
  ProviderRegistry,
  SkillRegistry,
  ToolRegistry,
  type AgentSpec
} from "@future-agi/omega-core";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import agentJson from "../omega.agent.json" with { type: "json" };
import { scaffoldTools } from "../tools.js";
import { scaffoldSkills } from "../skills.js";
import { approvalGuardrail } from "../guardrails.js";

const key = readFileSync(
  `${homedir()}/.config/nightguard/gemini.key`,
  "utf8"
).trim();

if (!key) throw new Error("Gemini API key missing.");

const providers = new ProviderRegistry().register(
  new ChatCompletionsCompatibleProvider({
    id: "gemini",
    model: "gemini-3.5-flash-lite",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    apiKey: key
  })
);

const tools = new ToolRegistry();
for (const tool of scaffoldTools) tools.register(tool);

const skills = new SkillRegistry();
for (const skill of scaffoldSkills) skills.register(skill);

const runtime = new OmegaRuntime({
  providers,
  tools,
  skills,
  guardrailChecks: [approvalGuardrail]
});

const output = await runtime.run(agentJson as AgentSpec, {
  input: "Call search_docs with query README.md. Report the actual tool result. Do not invent results.",
  sessionId: "gemini-tool-verification",
  userId: "local-user",
  workspaceId: "local-workspace"
});

console.log("=== GEMINI TOOL TEST OUTPUT ===");
console.dir(output, { depth: 8 });

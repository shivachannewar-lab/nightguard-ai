import { approvalGuardrail } from "../guardrails.js";

const check = approvalGuardrail.check as (context: any) => { action: string };

const allowed = check({ tool: { name: "search_docs", callId: "test-1" } });
const denied = check({ tool: { name: "unknown_external_tool", callId: "test-2" } });

if (allowed.action !== "pass") throw new Error("Known local tool was not allowed.");
if (denied.action !== "block") throw new Error("Unknown tool was not blocked.");

console.log("PASS: known local tool allowed");
console.log("PASS: unknown tool blocked");

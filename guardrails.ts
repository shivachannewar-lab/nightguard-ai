import type { GuardrailCheck } from "@future-agi/omega-core";

export const approvalGuardrail: GuardrailCheck = {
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

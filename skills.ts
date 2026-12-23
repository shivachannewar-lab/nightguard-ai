import { defineSkill } from "@future-agi/omega-core";

export const scaffoldSkills = [
  defineSkill({
    name: "approval-aware-execution",
    version: "1.0.0",
    description: "Govern local operations, evidence collection, and human approval.",
    instructions: `
Before acting:
1. Explain the intended action and identify its risks.
2. Use only registered tools and respect their declared schemas.
3. Treat approval_request as a request for human review, never as approval.
4. A pending approval record does not authorize execution.
5. Never claim an external action was completed when only a local draft exists.
6. Use search_docs only for reviewed project documentation.
7. Use create_ticket only to create a local draft.
8. Report tool results accurately and distinguish verified facts from assumptions.
9. Require explicit human authorization before external, irreversible, or sensitive actions.
10. Never expose secrets, credentials, or private environment values.
    `,
    metadata: {
      source: "nightguard-reviewed-policy",
      preview: false
    }
  })
];

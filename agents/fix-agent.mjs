import fs from "node:fs/promises";

const REPORT = "nightguard-report.json";
const OUTPUT = "fix-proposals.json";

async function main() {
  console.log("NIGHTGUARD AI — FIX AGENT V1");
  console.log("Proposal-only mode enabled.\n");

  const report = JSON.parse(
    await fs.readFile(REPORT, "utf8")
  );

  const proposals = [];

  for (const finding of report.findings) {
    let recommendation;

    if (finding.issue === "Console logging") {
      recommendation =
        "No fix recommended. Console logging may be useful for diagnostics.";
    } else {
      recommendation =
        "Requires human review before proposing a patch.";
    }

    proposals.push({
      file: finding.file,
      line: finding.line,
      issue: finding.issue,
      severity: finding.severity,
      recommendation,
      status: "PENDING_HUMAN_REVIEW",
      patchApplied: false
    });
  }

  const result = {
    agent: "NIGHTGUARD_FIX_AGENT_V1",
    mode: "PROPOSAL_ONLY",
    generatedAt: new Date().toISOString(),
    sourceFilesModified: false,
    totalProposals: proposals.length,
    proposals
  };

  await fs.writeFile(
    OUTPUT,
    JSON.stringify(result, null, 2),
    "utf8"
  );

  console.log("Analysis completed.");
  console.log("Proposals:", proposals.length);
  console.log("Output:", OUTPUT);
  console.log("Source files modified: NO");
}

main().catch(error => {
  console.error("Fix Agent failed:", error.message);
  process.exitCode = 1;
});
0


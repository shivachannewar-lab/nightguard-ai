# NIGHTGUARD AI

**Autonomous Multi-Agent Developer Maintenance System**

NIGHTGUARD AI is a supervised developer-maintenance framework that coordinates multiple agents to inspect code, identify issues, review dependencies, check quality, and prepare fix proposals for human approval.

## Current Agent Team

| Agent | Responsibility |
|---|---|
| Code Detective V3 | Scans source files and reports findings |
| Security Agent V1 | Performs read-only security inspection |
| Dependency Agent V1 | Checks npm vulnerabilities and outdated packages |
| Quality Agent V1 | Runs quality and syntax checks |
| Fix Agent V1 | Generates proposals without applying patches |
| Night Manager V2 | Coordinates and tracks agent execution |

## Verified Test Results — 22 December 2026

| Check | Result |
|---|---:|
| Night Manager tasks | 5 completed, 0 failed |
| Quality checks | 5 passed, 0 failed |
| Security findings | 0 |
| npm vulnerabilities | 0 |
| Outdated packages | 3 |
| Code Detective findings | 34 informational |
| Fix proposals | 27 |

These results represent the recorded inspection run, not a guarantee that the software is free from every possible vulnerability.

## Safety and Approval

- Automatic fixes are disabled.
- Fix proposals require human review.
- Dependency inspection is read-only.
- Security inspection is read-only.
- No automatic package updates are enabled.

## Technology

- Node.js
- JavaScript / ECMAScript modules
- TypeScript
- Omega framework
- npm
- Termux / Android development environment

## Installation

```bash
git clone https://github.com/shivachannewar-lab/nightguard-ai.git
cd nightguard-ai
npm install
npm run typecheck
npm run validate
npm run framework
npm run check:scaffold
node agents/night-manager.mjs run
node agents/night-manager.mjs list
cd ~/nightguard-ai || exit 1

mkdir -p docs

cat > docs/TESTING-AND-DEMO.md <<'EOF'
# NIGHTGUARD AI — Testing Evidence & Demo Guide

**Test date:** 22 December 2026

## 1. Execution Summary

The NIGHTGUARD AI Night Manager V2 completed its five configured tasks.

| Agent | Result |
|---|---|
| Code Detective | PASS |
| Fix Agent | PASS |
| Quality Agent | PASS |
| Security Agent | PASS |
| Dependency Agent | PASS |

**Total:** 5 completed, 0 failed, 0 pending.

## 2. Quality Evidence

- TypeScript type checking: PASS
- Code Detective syntax: PASS
- Fix Agent syntax: PASS
- Quality Agent syntax: PASS
- Omega agent validation: PASS

## 3. Security Evidence

- Files scanned: 27
- Findings: 0
- High severity: 0
- Medium severity: 0
- Inspection mode: READ_ONLY

## 4. Dependency Evidence

- npm audit: COMPLETED
- Total reported vulnerabilities: 0
- Outdated packages: 3
- Automatic updates: DISABLED
- Inspection mode: READ_ONLY

## 5. Fix Proposal Evidence

- Proposals generated: 27
- Mode: PROPOSAL_ONLY
- Automatic patch application: DISABLED
- Human review: REQUIRED

## 6. Six-Hour Runtime Evidence

A six-hour continuous runtime test has not yet been verified. Record the actual start time, end time, interruptions, logs, and final agent status before claiming completion.

## 7. Demo Video Script

Suggested duration: 3–5 minutes.

1. Introduce NIGHTGUARD AI and its purpose.
2. Show the project repository and agent directory.
3. Explain the five configured agents.
4. Run `node agents/night-manager.mjs run`.
5. Show the completed task summary.
6. Open `security-report.json`.
7. Open `dependency-report.json`.
8. Open `quality-report.json`.
9. Open `fix-proposals.json`.
10. Explain human approval and disabled automatic fixes.
11. Finish with current limitations and future improvements.

## 8. Evidence Checklist

- [ ] Repository overview recording
- [ ] Night Manager execution recording
- [ ] Five-agent completion output
- [ ] Security report screenshot
- [ ] Dependency report screenshot
- [ ] Quality report screenshot
- [ ] Fix proposal screenshot
- [ ] Six-hour runtime logs, if completed
- [ ] Final demo video

**Important:** Present only tests actually executed and evidence actually collected.

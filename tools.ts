import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { JsonObject } from "@future-agi/omega-core";
import { tool } from "@future-agi/omega-core/framework";

const root = process.cwd();
const base = path.join(root, ".nightguard");

function saveRecord(folder: string, data: Record<string, unknown>) {
  const dir = path.join(base, folder);
  fs.mkdirSync(dir, { recursive: true });

  const id = crypto.randomUUID();
  const file = path.join(dir, `${id}.json`);

  // "wx" prevents accidental overwrites.
  fs.writeFileSync(file, JSON.stringify({ id, ...data }, null, 2) + "\n", {
    encoding: "utf8",
    flag: "wx"
  });

  return {
    id,
    file: path.relative(root, file)
  };
}

function searchReviewedDocs(query: string) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const allowedFiles = ["README.md", "AGENTS.md"];
  const results: Array<{ file: string; line: number; text: string }> = [];

  function scan(file: string) {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return;

    const relative = path.relative(root, file);
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);

    lines.forEach((text, index) => {
      if (
        terms.some(term => text.toLowerCase().includes(term)) &&
        results.length < 50
      ) {
        results.push({ file: relative, line: index + 1, text: text.slice(0, 500) });
      }
    });
  }

  for (const name of allowedFiles) {
    scan(path.join(root, name));
  }

  const docsDir = path.join(root, "docs");
  if (fs.existsSync(docsDir)) {
    function visit(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);

        if (entry.isDirectory()) visit(full);
        else if (/\.(md|txt)$/i.test(entry.name)) scan(full);
        if (results.length >= 50) return;
      }
    }
    visit(docsDir);
  }

  return results;
}

export const nightguardTools = [
  tool({
    name: "approval_request",
    description: "Create a local pending approval request. This does not approve or execute the requested action.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", minLength: 1, maxLength: 300 },
        reason: { type: "string", minLength: 1, maxLength: 1000 }
      },
      required: ["action", "reason"],
      additionalProperties: false
    } as JsonObject,
    annotations: {
      title: "Create Approval Request",
      readOnly: false,
      destructive: false,
      idempotent: false,
      risk: "low",
      approval: { mode: "never", reason: "Creates only a local pending request." },
      provenance: { kind: "local", source: "nightguard-local-tools" }
    },
    async execute(input) {
      const action = String(input.action ?? "").trim();
      const reason = String(input.reason ?? "").trim();
      if (!action || !reason) throw new Error("Action and reason are required.");

      const record = saveRecord("approvals", {
        action,
        reason,
        status: "pending",
        createdAt: new Date().toISOString(),
        approvedAt: null
      });

      return { status: "pending", ...record };
    }
  }),

  tool({
    name: "search_docs",
    description: "Search reviewed project documentation in README.md, AGENTS.md and docs/*.md or docs/*.txt.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, maxLength: 300 }
      },
      required: ["query"],
      additionalProperties: false
    } as JsonObject,
    annotations: {
      title: "Search Reviewed Documentation",
      readOnly: true,
      destructive: false,
      idempotent: true,
      risk: "low",
      approval: { mode: "never", reason: "Read-only search of approved documentation." },
      provenance: { kind: "local", source: "nightguard-local-tools" }
    },
    async execute(input) {
      const query = String(input.query ?? "").trim();
      if (!query) throw new Error("A search query is required.");

      return {
        status: "success",
        query,
        results: searchReviewedDocs(query)
      };
    }
  }),

  tool({
    name: "create_ticket",
    description: "Create a local draft support ticket. Does not publish to an external ticketing service.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, maxLength: 200 },
        description: { type: "string", minLength: 1, maxLength: 3000 },
        priority: { type: "string", enum: ["low", "normal", "high"] }
      },
      required: ["title", "description"],
      additionalProperties: false
    } as JsonObject,
    annotations: {
      title: "Create Local Draft Ticket",
      readOnly: false,
      destructive: false,
      idempotent: false,
      risk: "low",
      approval: { mode: "never", reason: "Creates only a local draft; external publication is not performed." },
      provenance: { kind: "local", source: "nightguard-local-tools" }
    },
    async execute(input) {
      const title = String(input.title ?? "").trim();
      const description = String(input.description ?? "").trim();
      const priority = String(input.priority ?? "normal");

      if (!title || !description) {
        throw new Error("Ticket title and description are required.");
      }
      if (!["low", "normal", "high"].includes(priority)) {
        throw new Error("Invalid ticket priority.");
      }

      const record = saveRecord("tickets", {
        title,
        description,
        priority,
        status: "draft",
        createdAt: new Date().toISOString()
      });

      return { status: "draft", ...record };
    }
  })
];

// Keep the old export name if another project file imports it.
export const scaffoldTools = nightguardTools;

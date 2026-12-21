import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { tool, type JsonObject } from "@future-agi/omega-core";

const ROOT = process.cwd();
const MAX_FILES = 100;
const MAX_FILE_SIZE = 256 * 1024;
const MAX_RESULTS = 10;

function safeText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

async function saveRecord(
  folder: string,
  prefix: string,
  data: JsonObject
): Promise<string> {
  const directory = path.join(ROOT, folder);
  await fs.mkdir(directory, { recursive: true });

  const id = randomUUID();
  const filename = `${prefix}-${id}.json`;
  const destination = path.join(directory, filename);
  const temporary = `${destination}.tmp`;

  try {
    await fs.writeFile(
      temporary,
      JSON.stringify(data, null, 2),
      { encoding: "utf8", flag: "wx" }
    );

    await fs.rename(temporary, destination);
  } catch (error) {
    await fs.rm(temporary, { force: true });
    throw error;
  }

  return path.relative(ROOT, destination);
}

export const nightguardTools = [

  tool<{ title: string; action: string; reason: string }, JsonObject>({
    name: "approval_request",
    description:
      "Create a local human-review request. This records a request only; it does not approve or execute the action.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 3, maxLength: 120 },
        action: { type: "string", minLength: 3, maxLength: 500 },
        reason: { type: "string", minLength: 3, maxLength: 500 }
      },
      required: ["title", "action", "reason"],
      additionalProperties: false
    },
    mutating: true,
    annotations: {
      title: "Create Approval Request",
      readOnly: false,
      destructive: false,
      idempotent: false,
      risk: "low",
      approval: {
        mode: "never",
        reason: "This tool only records a local review request."
      }
    },
    async execute(input) {
      const record = {
        id: randomUUID(),
        type: "HUMAN_REVIEW_REQUEST",
        title: safeText(input.title, 120),
        requestedAction: safeText(input.action, 500),
        reason: safeText(input.reason, 500),
        status: "PENDING_HUMAN_REVIEW",
        approved: false,
        createdAt: new Date().toISOString()
      };

      const file = await saveRecord("approvals", "approval", record);

      return {
        success: true,
        status: "PENDING_HUMAN_REVIEW",
        file,
        message: "Review request recorded. No action was approved or executed."
      };
    }
  }),

  tool<{ query: string }, JsonObject>({
    name: "search_docs",
    description:
      "Search text in the project's local docs folder. Does not access files outside docs.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 2, maxLength: 120 }
      },
      required: ["query"],
      additionalProperties: false
    },
    annotations: {
      title: "Search Project Documentation",
      readOnly: true,
      destructive: false,
      idempotent: true,
      risk: "low",
      approval: {
        mode: "never",
        reason: "Read-only search restricted to local documentation."
      }
    },
    async execute(input) {
      const query = safeText(input.query, 120).toLowerCase();
      const docsRoot = path.resolve(ROOT, "docs");
      const matches: JsonObject[] = [];
      let scanned = 0;

      async function walk(directory: string): Promise<void> {
        if (scanned >= MAX_FILES || matches.length >= MAX_RESULTS) return;

        let entries;
        try {
          entries = await fs.readdir(directory, { withFileTypes: true });
        } catch {
          return;
        }

        for (const entry of entries) {
          if (scanned >= MAX_FILES || matches.length >= MAX_RESULTS) break;
          if (entry.isSymbolicLink()) continue;

          const fullPath = path.resolve(directory, entry.name);

          if (!fullPath.startsWith(docsRoot + path.sep)) continue;

          if (entry.isDirectory()) {
            await walk(fullPath);
            continue;
          }

          if (
            !entry.isFile() ||
            !/\.(md|txt)$/i.test(entry.name)
          ) continue;

          scanned++;

          try {
            const stat = await fs.stat(fullPath);
            if (stat.size > MAX_FILE_SIZE) continue;

            const content = await fs.readFile(fullPath, "utf8");
            const index = content.toLowerCase().indexOf(query);

            if (index === -1) continue;

            matches.push({
              file: path.relative(docsRoot, fullPath),
              excerpt: content
                .slice(Math.max(0, index - 150), index + 350)
                .replace(/\s+/g, " ")
            });
          } catch {
            // Skip unreadable documentation files.
          }
        }
      }

      await walk(docsRoot);

      return {
        success: true,
        query,
        scannedFiles: scanned,
        resultCount: matches.length,
        results: matches
      };
    }
  }),

  tool<{
    title: string;
    description: string;
    priority: string;
  }, JsonObject>({
    name: "create_ticket",
    description:
      "Create a local support-ticket draft. Does not contact an external service.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 3, maxLength: 120 },
        description: { type: "string", minLength: 5, maxLength: 2000 },
        priority: {
          type: "string",
          enum: ["low", "medium", "high"]
        }
      },
      required: ["title", "description", "priority"],
      additionalProperties: false
    },
    mutating: true,
    annotations: {
      title: "Create Local Ticket Draft",
      readOnly: false,
      destructive: false,
      idempotent: false,
      risk: "low",
      approval: {
        mode: "never",
        reason: "Creates a local draft only; no external ticket is submitted."
      }
    },
    async execute(input) {
      const record = {
        id: randomUUID(),
        title: safeText(input.title, 120),
        description: safeText(input.description, 2000),
        priority: input.priority,
        status: "DRAFT",
        externalSubmission: false,
        createdAt: new Date().toISOString()
      };

      const file = await saveRecord("tickets", "ticket", record);

      return {
        success: true,
        status: "DRAFT",
        file,
        message: "Local ticket draft created. Nothing was submitted externally."
      };
    }
  })

];

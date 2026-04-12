#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { homedir } from "node:os";

const REQUIRED_FIELDS = ["title", "type", "created", "updated", "summary"];

function parseFrontmatter(content) {
  const lines = content.split("\n");
  if (lines[0].trim() !== "---") return { status: "missing" };

  const endIndex = lines.indexOf("---", 1);
  if (endIndex === -1) return { status: "unclosed" };

  const fmLines = lines.slice(1, endIndex);
  const fields = new Set();

  for (const line of fmLines) {
    const match = line.match(/^(\w[\w-]*):/);
    if (match) {
      fields.add(match[1]);
    }
  }

  return { status: "ok", fields };
}

async function main() {
  let input = "";
  try {
    input = await readFile("/dev/stdin", "utf-8");
  } catch (err) {
    if (process.env.MEW_DEBUG) {
      process.stderr.write(`[Mew DEBUG validate-page] ${err.message || err}\n`);
    }
    return;
  }

  let toolData;
  try {
    toolData = JSON.parse(input);
  } catch (err) {
    if (process.env.MEW_DEBUG) {
      process.stderr.write(`[Mew DEBUG validate-page] ${err.message || err}\n`);
    }
    return;
  }

  const filePath = toolData?.tool_input?.file_path;
  if (!filePath) return;

  const raw = process.env.MEW_WIKI_PATH;
  if (!raw) return;

  const resolvedWikiPath = raw.startsWith("~") ? join(homedir(), raw.slice(1)) : raw;
  const wikiDir = join(resolvedWikiPath, "wiki");

  // Check if the file is inside wiki/
  if (!filePath.startsWith(wikiDir + "/") && filePath !== wikiDir) return;

  try {
    const content = await readFile(filePath, "utf-8");
    const parsed = parseFrontmatter(content);
    const relPath = relative(resolvedWikiPath, filePath);

    if (parsed.status === "missing") {
      const output = {
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: `[Mew] \u26a0 ${relPath}: frontmatter\uac00 \uc5c6\uc2b5\ub2c8\ub2e4 \u2014 ${REQUIRED_FIELDS.join(", ")} \ud544\ub4dc\uac00 \ud544\uc694\ud569\ub2c8\ub2e4`,
        },
      };
      process.stdout.write(JSON.stringify(output));
      return;
    }

    if (parsed.status === "unclosed") {
      const output = {
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: `[Mew] \u26a0 ${relPath}: frontmatter\uac00 \ub2eb\ud788\uc9c0 \uc54a\uc558\uc2b5\ub2c8\ub2e4 \u2014 \ub450 \ubc88\uc9f8 '---' \uc120\uc774 \ud544\uc694\ud569\ub2c8\ub2e4`,
        },
      };
      process.stdout.write(JSON.stringify(output));
      return;
    }

    const fields = parsed.fields;
    const missing = REQUIRED_FIELDS.filter((f) => !fields.has(f));
    if (missing.length === 0) return;

    const output = {
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: `[Mew] \u26a0 ${relPath}: frontmatter \ub204\ub77d \u2014 ${missing.join(", ")} \ud544\ub4dc\uac00 \uc5c6\uc2b5\ub2c8\ub2e4`,
      },
    };
    process.stdout.write(JSON.stringify(output));
  } catch (err) {
    if (process.env.MEW_DEBUG) {
      process.stderr.write(`[Mew DEBUG validate-page] ${err.message || err}\n`);
    }
    // Fail silently
  }
}

main();

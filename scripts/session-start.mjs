#!/usr/bin/env node

import { readdir, readFile, access } from "node:fs/promises";
import { join, resolve } from "node:path";
import { homedir } from "node:os";

async function resolveWikiPath() {
  const raw = process.env.MEW_WIKI_PATH;
  if (raw) {
    return raw.startsWith("~") ? join(homedir(), raw.slice(1)) : resolve(raw);
  }

  // PWD fallback: if cwd looks like a Mew wiki (wiki/, raw/, _state/ all present),
  // use it. This supports the personal scenario (wiki and code in the same repo).
  const cwd = process.cwd();
  try {
    await Promise.all([
      access(join(cwd, "wiki")),
      access(join(cwd, "raw")),
      access(join(cwd, "_state")),
    ]);
    return cwd;
  } catch {
    return null;
  }
}

async function main() {
  const wikiPath = await resolveWikiPath();
  if (!wikiPath) return;

  try {
    await access(wikiPath);
  } catch (err) {
    if (process.env.MEW_DEBUG) {
      process.stderr.write(`[Mew DEBUG session-start] ${err.message || err}\n`);
    }
    return;
  }

  try {
    const wikiDir = join(wikiPath, "wiki");
    const rawDir = join(wikiPath, "raw");
    const absorbLog = join(wikiPath, "_state", "absorb-log.json");
    const graphFile = join(wikiPath, "_state", "graph.json");

    // Count .md files in wiki/
    let pageCount = 0;
    try {
      const wikiFiles = await readdir(wikiDir, { recursive: true });
      pageCount = wikiFiles.filter((f) => f.endsWith(".md")).length;
    } catch (err) {
      if (process.env.MEW_DEBUG) {
        process.stderr.write(`[Mew DEBUG session-start] ${err.message || err}\n`);
      }
      // wiki dir may not exist
    }

    // Count absorbed entries from _state/absorb-log.json
    // Expected structure: { "absorbed": { "raw/file.md": {...}, ... } } or { "absorbed": [...] }
    let absorbedCount = 0;
    try {
      const logContent = await readFile(absorbLog, "utf-8");
      const logData = JSON.parse(logContent);
      const absorbed = logData && logData.absorbed;
      if (Array.isArray(absorbed)) {
        absorbedCount = absorbed.length;
      } else if (absorbed && typeof absorbed === "object") {
        absorbedCount = Object.keys(absorbed).length;
      }
    } catch (err) {
      if (process.env.MEW_DEBUG) {
        process.stderr.write(`[Mew DEBUG session-start] ${err.message || err}\n`);
      }
      // absorb log may not exist
    }

    // Count files in raw/ (files only, exclude directories and dotfiles)
    let rawCount = 0;
    try {
      const rawEntries = await readdir(rawDir, { recursive: true, withFileTypes: true });
      rawCount = rawEntries.filter((e) => e.isFile() && !e.name.startsWith(".")).length;
    } catch (err) {
      if (process.env.MEW_DEBUG) {
        process.stderr.write(`[Mew DEBUG session-start] ${err.message || err}\n`);
      }
      // raw dir may not exist
    }

    // Count relations from _state/graph.json
    // Distinguish: missing file / corrupt json / valid
    let relationCount = 0;
    let graphCorrupt = false;
    try {
      const graphContent = await readFile(graphFile, "utf-8");
      try {
        const graphData = JSON.parse(graphContent);
        if (graphData && Array.isArray(graphData.edges)) {
          relationCount = graphData.edges.length;
        } else {
          graphCorrupt = true;
        }
      } catch (err) {
        if (process.env.MEW_DEBUG) {
          process.stderr.write(`[Mew DEBUG session-start] ${err.message || err}\n`);
        }
        graphCorrupt = true;
      }
    } catch (err) {
      if (process.env.MEW_DEBUG) {
        process.stderr.write(`[Mew DEBUG session-start] ${err.message || err}\n`);
      }
      // graph.json may not exist — treat as 0 relations, not corrupt
    }

    const unprocessed = rawCount - absorbedCount;

    // Build a short display path
    const displayPath = wikiPath.startsWith(homedir())
      ? "~" + wikiPath.slice(homedir().length)
      : wikiPath;

    const relationsDisplay = graphCorrupt ? "⚠ graph.json 손상" : `${relationCount} relations`;
    const summary = `[Mew] ${displayPath} | ${pageCount} pages | ${unprocessed} unprocessed | ${relationsDisplay}`;

    const output = {
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: summary,
      },
    };

    process.stdout.write(JSON.stringify(output));
  } catch (err) {
    if (process.env.MEW_DEBUG) {
      process.stderr.write(`[Mew DEBUG session-start] ${err.message || err}\n`);
    }
    // Fail silently
  }
}

main();

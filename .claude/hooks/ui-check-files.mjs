// Claude Code PreToolUse hook for the ui-check subagent: keeps every file the
// Playwright MCP server saves for it, such as screenshots, inside the
// git-ignored .playwright-mcp/ folder. The server saves a relative file name
// from the project root, so "dashboard.png" would land where git sees it.

import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

const PROJECT_DIR = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const OUTPUT_DIR = resolve(PROJECT_DIR, '.playwright-mcp');

function isInOutputDir(filename) {
  const path = relative(OUTPUT_DIR, resolve(PROJECT_DIR, filename));
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
}

function deny(reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
    }),
  );
}

let event;
try {
  event = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  // A guard that can't read the tool call blocks it rather than letting it through.
  console.error('ui-check-files hook: could not read the tool call, so it was blocked.');
  process.exit(2);
}

const filename = event.tool_input?.filename;
if (typeof filename === 'string' && !isInOutputDir(filename)) {
  deny(
    `ui-check saves files only in .playwright-mcp/, which git ignores. Use a filename such as .playwright-mcp/dashboard-light.png instead of ${filename}.`,
  );
}

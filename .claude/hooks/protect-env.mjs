// Claude Code PreToolUse hook: blocks any edit to a .env file, which holds
// this computer's own secrets and is only for the user to change.
// File tools are blocked by path. A Bash command is blocked if it names a .env
// file at all, because there are too many ways to write a file to tell a read
// from a write. .env.example and the like are not .env files, so stay open.

import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const NAMES_ENV_FILE = /(?<![\w.-])\.env(?![\w.-])/;

function touchesEnvFile({ tool_name: tool, tool_input: input = {} }) {
  if (tool === 'Bash') return NAMES_ENV_FILE.test(input.command ?? '');
  const path = input.file_path ?? input.notebook_path;
  return typeof path === 'string' && basename(path) === '.env';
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
  console.error('protect-env hook: could not read the tool call, so it was blocked.');
  process.exit(2);
}

if (touchesEnvFile(event)) {
  deny(".env holds this computer's secrets and only the user edits it. Ask the user to make the change.");
}

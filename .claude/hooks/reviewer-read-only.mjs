// Claude Code PreToolUse hook for the reviewer subagent: lets its Bash run only
// commands that read, so a review can never change the repo.
// The command is split at pipes, &&, || and ;, and every part must start with a
// command on the list below and pass that command's check. Anything the hook
// can't read for certain is blocked: $(...), backticks, ${...}, braces, and any
// redirect except to /dev/null. A command that passes is left to the usual
// permission rules, never approved here.

import { readFileSync } from 'node:fs';

const GIT_READS = new Set([
  'blame',
  'cat-file',
  'describe',
  'diff',
  'diff-tree',
  'grep',
  'log',
  'ls-files',
  'ls-tree',
  'merge-base',
  'name-rev',
  'rev-list',
  'rev-parse',
  'shortlog',
  'show',
  'show-branch',
  'status',
]);
const GIT_BRANCH_LISTING = new Set(['--show-current', '-a', '--all', '-r', '--remotes', '-v', '-vv', '--verbose']);
const FIND_WRITES = new Set([
  '-delete',
  '-exec',
  '-execdir',
  '-ok',
  '-okdir',
  '-fls',
  '-fprint',
  '-fprint0',
  '-fprintf',
]);
const SAFE_REDIRECT = /\d?(?:>>?|&>)\s*\/dev\/null(?=$|[\s|;&])|\d?>&\d(?=$|[\s|;&])/g;
const OPERATORS = ['&&', '||', '|', ';', '&', '\n'];

const READERS = {
  cat: anyArgs,
  cd: anyArgs,
  diff: anyArgs,
  echo: anyArgs,
  find: (args) => !args.some((arg) => FIND_WRITES.has(arg)),
  git: isGitRead,
  grep: anyArgs,
  head: anyArgs,
  ls: anyArgs,
  pwd: anyArgs,
  rg: (args) => !args.some((arg) => arg.startsWith('--pre')),
  tail: anyArgs,
  wc: anyArgs,
};

function anyArgs() {
  return true;
}

// Git takes any unambiguous start of a long option, so --outp means --output.
function namesOption(arg, option) {
  const name = arg.split('=')[0];
  return name.startsWith(option) || (name.length > 3 && option.startsWith(name));
}

function writesFile(arg) {
  return namesOption(arg, '--output') || namesOption(arg, '--open-files-in-pager') || arg.startsWith('-O');
}

function isGitRead(args) {
  let rest = args;
  while (rest[0] === '--no-pager' || rest[0] === '-P' || rest[0] === '-C') {
    rest = rest.slice(rest[0] === '-C' ? 2 : 1);
  }
  const [subcommand, ...options] = rest;
  if (subcommand === 'branch') return options.every((option) => GIT_BRANCH_LISTING.has(option));
  return GIT_READS.has(subcommand) && !options.some(writesFile);
}

function readQuoted(command, start) {
  const quote = command[start];
  let text = '';
  let i = start + 1;
  while (i < command.length && command[i] !== quote) {
    if (quote === '"' && command[i] === '\\') i += 1;
    text += command[i] ?? '';
    i += 1;
  }
  if (i >= command.length) throw new Error('a quote is never closed');
  if (quote === '"' && expands(text)) throw new Error('it expands $(...), ${...} or backticks inside quotes');
  return { text, end: i + 1 };
}

function expands(text) {
  return /\$[({'"]|`/.test(text);
}

function checkUnquoted(command, i) {
  const char = command[i];
  if (char === '>' || char === '<') throw new Error('it redirects to or from a file');
  if (char === '`' || char === '{' || char === '}') throw new Error('it uses backticks or braces');
  if (char === '$' && /[({'"]/.test(command[i + 1] ?? '')) throw new Error("it expands $(...), ${...} or $'...'");
}

// Splits a command into its parts, each a list of words with the quotes taken off.
function splitCommand(command) {
  const parts = [[]];
  let word = null;
  const endWord = () => {
    if (word !== null) parts.at(-1).push(word);
    word = null;
  };
  for (let i = 0; i < command.length;) {
    const operator = OPERATORS.find((op) => command.startsWith(op, i));
    if (operator || /\s/.test(command[i])) {
      endWord();
      if (operator) parts.push([]);
      i += operator?.length ?? 1;
    } else if (command[i] === "'" || command[i] === '"') {
      const { text, end } = readQuoted(command, i);
      word = (word ?? '') + text;
      i = end;
    } else {
      checkUnquoted(command, i);
      word = (word ?? '') + (command[i] === '\\' ? (command[i + 1] ?? '') : command[i]);
      i += command[i] === '\\' ? 2 : 1;
    }
  }
  endWord();
  return parts.filter((part) => part.length > 0);
}

function blockReason(command) {
  try {
    for (const [name, ...args] of splitCommand(command.replace(SAFE_REDIRECT, ' '))) {
      const check = Object.hasOwn(READERS, name) ? READERS[name] : null;
      if (!check) return `${name} isn't on the reviewer's list of commands that only read`;
      if (!check(args)) return `this use of ${name} can write or run another program`;
    }
    return null;
  } catch (error) {
    return error.message;
  }
}

function deny(reason) {
  const allowed = `Allowed: ${Object.keys(READERS).join(', ')}; git ${[...GIT_READS].join(', ')} and branch listing.`;
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `The reviewer only reads, and this command was blocked because ${reason}. ${allowed} Quote any braces, and use the Read tool for line ranges.`,
      },
    }),
  );
}

let event;
try {
  event = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  // A guard that can't read the tool call blocks it rather than letting it through.
  console.error('reviewer-read-only hook: could not read the tool call, so it was blocked.');
  process.exit(2);
}

const reason = blockReason(event.tool_input?.command ?? '');
if (reason) deny(reason);

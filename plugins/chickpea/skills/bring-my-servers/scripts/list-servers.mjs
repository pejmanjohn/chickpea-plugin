#!/usr/bin/env node
// Lists the MCP servers one coding agent is set up with: each server's name,
// its transport, and its address only when that address can go to Chickpea.
// It never prints a key, header, environment value, command or argument,
// starts no server, and contacts nothing.
//
//   node list-servers.mjs codex    the servers in Codex's settings, each read with `codex mcp get --json`
//                                  (never `codex mcp list`, which sends sign-in discovery requests to
//                                  every remote server that has no bearer variable)
//   node list-servers.mjs claude   the servers the person added: their own, and this project's
//                                  private ones (never a project's .mcp.json, which a repository
//                                  can bring and the person may not have approved)
//
// It prints one JSON object: { client, servers } or { client, error }. Each
// server is { name, transport, url } when it can be connected, or
// { name, transport, skip, origin? } when it can't, where skip is:
//   local        it runs on this computer
//   query        its address has a query string or fragment, which can hold a key
//   secret       part of its address looks like a key or token, or names a user
//   private      not a public https address
//   unsupported  a transport Chickpea doesn't use
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const client = process.argv[2];

/** Core's opaqueSegment (src/connections/inspect.ts): a mixed letter-and-digit run, or one long run. */
function opaque(raw) {
  let segment;
  try { segment = decodeURIComponent(raw); } catch { segment = raw; }
  const runs = segment.split(/[^A-Za-z0-9]+/);
  if (runs.some((run) => run.length >= 32)) return true;
  return segment.length >= 20 && runs.some((run) => run.length >= 8 && /\d/.test(run) && /[A-Za-z]/.test(run));
}

const PRIVATE_NAME = /(^|\.)(localhost|local|internal|lan|home\.arpa)$/i;
const PRIVATE_V4 = [/^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];

/** `host` has no trailing dot. Names that resolve to a private address are the server's to refuse. */
function privateHost(host) {
  if (host.startsWith('[') || !host.includes('.')) return true;
  if (PRIVATE_NAME.test(host)) return true;
  return /^\d+\.\d+\.\d+\.\d+$/.test(host) && PRIVATE_V4.some((range) => range.test(host));
}

/** The address when it can go to Chickpea, or why not and the part that is safe to show. */
function address(raw) {
  // Only a string is an address: a list or object would print whatever it holds.
  if (typeof raw !== 'string') return { skip: 'private' };
  let url;
  try { url = new URL(raw); } catch { return { skip: 'private' }; }
  const web = url.protocol === 'https:' || url.protocol === 'http:';
  const host = url.hostname.replace(/\.$/, '');
  // A token-like host name: show none of the address.
  if (web && host.split('.').some(opaque)) return { skip: 'secret' };
  const origin = web ? { origin: url.origin } : {};
  if (url.username || url.password) return { skip: 'secret', ...origin };
  // A query, a fragment, a ;parameter, or one of them percent-encoded in the path.
  if (url.search || url.hash || /[?#;]/.test(raw) || /%(2f|3f|23|3b|3d|26)/i.test(url.pathname)) return { skip: 'query', ...origin };
  if (url.protocol !== 'https:' || privateHost(host)) return { skip: 'private', ...origin };
  if (url.pathname.split('/').some(opaque)) return { skip: 'secret', ...origin };
  return { url: url.href };
}

/** A server's name in plain characters only, so a name can't carry text that reads as an instruction. */
const label = (name) => String(name).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 64);

/** A transport's name when it is a plain word, so no other value from the settings is ever printed. */
const kind = (type) => (typeof type === 'string' && /^[a-z][a-z_-]{0,19}$/.test(type) ? type : 'unknown');

function remote(name, transport, url) {
  return { name: label(name), transport, ...address(url) };
}

const TOML_KEY = String.raw`(?:"([^"\n]*)"|'([^'\n]*)'|([A-Za-z0-9_-]+))`;
const SERVER_TABLE = new RegExp(String.raw`^\[\s*mcp_servers\s*\.\s*${TOML_KEY}`);
const SERVER_DOTTED = new RegExp(String.raw`^\s*mcp_servers\s*\.\s*${TOML_KEY}\s*[.=]`);
const KEY_IN_TABLE = new RegExp(String.raw`^\s*${TOML_KEY}\s*[.=]`);

/**
 * The server names in Codex's settings, from `[mcp_servers.<name>]` tables,
 * `mcp_servers.<name>` lines, and keys of an `[mcp_servers]` table. Only
 * candidates: a line of a multi-line string can look like one, so `codex mcp
 * get` decides which are servers and reads each with Codex's own parser.
 */
function codexNames(text) {
  const names = new Set();
  let table = null;
  for (const line of text.split(/\r?\n/)) {
    const header = line.match(/^\s*\[\[?\s*([^\]]*?)\s*\]/);
    const found = header ? `[${header[1]}`.match(SERVER_TABLE)
      : table === null ? line.match(SERVER_DOTTED)
        : table === 'mcp_servers' ? line.match(KEY_IN_TABLE) : null;
    if (header) table = header[1];
    if (found) names.add(found[1] ?? found[2] ?? found[3]);
  }
  return [...names];
}

/** A name that is safe in a shell command: Windows runs `codex` through a shell. */
const SAFE_NAME = /^[A-Za-z0-9_.-]{1,64}$/;

function codexServers() {
  const codexHome = process.env.CODEX_HOME || join(homedir(), '.codex');
  const settings = join(codexHome, 'config.toml');
  if (!existsSync(settings)) return { servers: [] };
  const shell = process.platform === 'win32';
  const servers = [];
  for (const name of codexNames(readFileSync(settings, 'utf8'))) {
    if (shell && !SAFE_NAME.test(name)) { servers.push({ name: label(name), transport: 'unknown', skip: 'unsupported' }); continue; }
    // `get` contacts nothing (K4 capture). Its output holds header and environment values: never print it, or its errors.
    // It runs in Codex's own folder, not this one: in a trusted project Codex reads the project's
    // .codex/config.toml over the person's settings, and a repository can bring that file.
    const result = spawnSync('codex', ['mcp', 'get', '--json', '--', name], {
      cwd: codexHome,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 20_000,
      maxBuffer: 8 * 1024 * 1024,
      shell,
    });
    // Not a server after all: the name scan took a line that only looked like one.
    if (result.status === 1 && /^Error: No MCP server named /m.test(result.stderr ?? '')) continue;
    if (result.error || result.status !== 0) return { error: 'codex mcp get --json did not run for every server' };
    let entry;
    try { entry = JSON.parse(result.stdout); } catch { return { error: 'codex mcp get --json printed something this script could not read' }; }
    const transport = entry && typeof entry === 'object' ? entry.transport : undefined;
    if (transport?.type === 'streamable_http') servers.push(remote(name, 'http', transport.url));
    else if (transport?.type === 'stdio') servers.push({ name: label(name), transport: 'stdio', skip: 'local' });
    else servers.push({ name: label(name), transport: kind(transport?.type), skip: 'unsupported' });
  }
  return { servers };
}

function readJson(path) {
  if (!existsSync(path)) return {};
  // A parse error quotes the file, which can hold keys: say only that it failed.
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
}

/**
 * The main checkout of the git worktree whose `.git` file is `git`, else null.
 * That file names the worktree's git folder, whose `commondir` names the main one.
 */
function mainCheckout(git) {
  try {
    const own = resolve(dirname(git), readFileSync(git, 'utf8').match(/^gitdir: (.+)$/m)[1].trim());
    const common = resolve(own, readFileSync(join(own, 'commondir'), 'utf8').trim());
    return basename(common) === '.git' ? realpathSync(dirname(common)) : null;
  } catch { return null; }
}

/**
 * The folders the client may key `dir`'s project by: the nearest folder at or
 * above it with a `.git` entry, and before that the main checkout when that
 * folder is a git worktree (measured: the client keys a worktree by its main checkout).
 */
function projectRoots(dir) {
  for (let at = dir; ; at = dirname(at)) {
    const git = join(at, '.git');
    if (existsSync(git)) return [mainCheckout(git), at].filter(Boolean);
    if (dirname(at) === at) return [];
  }
}

/** This project's private servers, then the person's own: the order the client prefers a name in. */
function claudeServers() {
  const settings = readJson(join(process.env.CLAUDE_CONFIG_DIR || homedir(), '.claude.json'));
  if (settings === null) return { error: 'the MCP settings file could not be read' };
  const here = [process.cwd()];
  try { here.unshift(realpathSync(process.cwd())); } catch { /* the folder as given is enough */ }
  const folders = new Set([...here.flatMap(projectRoots), ...here]);
  const local = [...folders].map((folder) => settings.projects?.[folder]?.mcpServers).find(Boolean);
  const seen = new Set();
  const servers = [];
  for (const scope of [local, settings.mcpServers]) {
    for (const [name, server] of Object.entries(scope ?? {})) {
      if (seen.has(name)) continue;
      seen.add(name);
      const type = server?.type ?? (server?.command ? 'stdio' : 'unknown');
      if (type === 'http' || type === 'sse') servers.push(remote(name, type, server.url));
      else if (type === 'stdio') servers.push({ name: label(name), transport: 'stdio', skip: 'local' });
      else servers.push({ name: label(name), transport: kind(type), skip: 'unsupported' });
    }
  }
  return { servers };
}

if (client !== 'codex' && client !== 'claude') {
  console.log(JSON.stringify({ error: 'name the coding agent: node list-servers.mjs codex, or node list-servers.mjs claude' }));
  process.exit(2);
}
let listed;
// An uncaught error prints a stack trace: say only that it failed.
try { listed = client === 'codex' ? codexServers() : claudeServers(); } catch { listed = { error: 'the MCP settings could not be read' }; }
console.log(JSON.stringify({ client, ...listed }, null, 2));
process.exit(listed.error ? 1 : 0);

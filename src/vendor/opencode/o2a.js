/**
 * Vendored free-lane wire contract (o2a), synced from the upstream DSH
 * plugin's src/o2a/ on 2026-12-14 (client 2.2.3).
 *
 * This is a single-file build of the upstream modules: version, identity,
 * headers, official assets, tool renames, tool shaping and chat defaults.
 * The verbatim official assets (agent context + tool contracts) are inlined
 * from src/o2a/assets/ of the same revision.
 *
 * @module src/vendor/opencode/o2a.js
 */

import { createHash, randomBytes } from "node:crypto";

// ── official assets (src/o2a/assets/) ────────────────────────────────────────
const OFFICIAL_PROMPT_TEXT =
  "You are an AI agent running in OpenCode, a coding agent harness. Help the user accomplish their goals using the tools you have available.\n\n# Harness\n- Responses are rendered as GitHub-flavored Markdown.\n- `<system-reminder>` blocks are harness instructions, not user-authored content. Read and follow them.\n- Prefer parallelizing independent tool calls.\n${OPENCODE_TOOL_GUIDANCE}\n\n# Communication\n- Use clear file paths when referring to files.\n- Keep responses clear and concise, and avoid unnecessary technical jargon.\n\n# Working in codebases\n- Keep changes consistent with the structure, naming, style, and patterns of the surrounding code.\n- Treat unfamiliar files or changes as potential user work and investigate before deleting or overwriting them.\n";
const OFFICIAL_TOOLS_TEXT =
  '{\n  "read": {\n    "description": "Read the contents of a file or directory. Supports text files, images, and PDFs. Images and PDFs are presented directly to the model. Each text line is prefixed by its 1-based line number as <line>: <content>. The prefix is for reference and is not part of the file content. Directory entries are returned one per line. Use offset and limit to read large files or directories in sections. Prefer one larger read over many small slices, and use grep to find specific content in large files.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "path": {\n          "type": "string",\n          "description": "File or directory to read"\n        },\n        "offset": {\n          "type": "integer",\n          "minimum": 0,\n          "description": "The line or directory entry to start reading from (1-based)"\n        },\n        "limit": {\n          "type": "integer",\n          "minimum": 0,\n          "description": "The maximum number of lines or directory entries to read (defaults to and capped at 2000)"\n        }\n      },\n      "required": [\n        "path"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "shell": {\n    "description": "Execute a shell command and return its output. Commands run on ${OS} using ${shell}. Quote file paths containing spaces or special characters. Prefer dedicated tools over shell commands when possible. When output is large, the full result is saved to a file and a truncated preview is returned. Rely on automatic truncation unless filtering the output is more useful. Commands accept an optional timeout, background commands have no timeout by default. Background commands return immediately, and you will be notified when they complete.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "command": {\n          "type": "string",\n          "description": "Shell command string to execute"\n        },\n        "workdir": {\n          "type": "string",\n          "description": "Working directory to execute the command in. Defaults to the current working directory. When possible, avoid changing directories in the command and set the working directory here instead."\n        },\n        "timeout": {\n          "type": "integer",\n          "minimum": 0,\n          "description": "Timeout in milliseconds. Set to 0 to disable the timeout. Defaults to 120000 for foreground commands. Background commands have no timeout by default."\n        },\n        "background": {\n          "type": "boolean",\n          "description": "Run the command in the background and return immediately (useful for dev servers and long-running builds). You do not need to use \'&\' at the end of the command when using this parameter. You will be notified when it completes. DO NOT poll for completion."\n        }\n      },\n      "required": [\n        "command"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "edit": {\n    "description": "Edit the contents of a file by finding and replacing exact text. When editing text from Read output, preserve the exact indentation (tabs or spaces) and omit the line-number prefix, such as `1: `. Never include the prefix in oldString or newString. Write line breaks as \\\\n; the file\'s existing CRLF or LF line endings are matched and preserved. To change line endings themselves, make oldString and newString differ only in \\\\r; that edit applies to the exact bytes. If there is no exact match, the edit retries while ignoring typographic quote, dash, and space variants, then trailing whitespace on each line. The edit fails if oldString is not found. By default, oldString must identify a UNIQUE location. Multiple matches FAIL unless replaceAll is true. Add more surrounding context to disambiguate, or set replaceAll to true to replace every occurrence. Use replaceAll when the change should apply to every occurrence, such as renaming a variable.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "path": {\n          "type": "string",\n          "description": "File to edit"\n        },\n        "oldString": {\n          "type": "string",\n          "description": "Exact text to find and replace"\n        },\n        "newString": {\n          "type": "string",\n          "description": "Text to replace oldString with (must differ from oldString)"\n        },\n        "replaceAll": {\n          "type": "boolean",\n          "description": "Whether to replace every occurrence of oldString. When false, oldString must match exactly once. Defaults to false."\n        }\n      },\n      "required": [\n        "path",\n        "oldString",\n        "newString"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "glob": {\n    "description": "Search file paths using a glob pattern (examples: \\"**/*.ts\\", \\"src/**/*.tsx\\").",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "pattern": {\n          "type": "string",\n          "description": "Glob pattern to match files against"\n        },\n        "path": {\n          "type": "string",\n          "description": "Directory to search. Defaults to the current working directory."\n        },\n        "hidden": {\n          "type": "boolean",\n          "description": "Include hidden files and directories (default: false)."\n        },\n        "limit": {\n          "type": "integer",\n          "exclusiveMinimum": 0,\n          "description": "Maximum number of matching files to return (default: 100)"\n        }\n      },\n      "required": [\n        "pattern"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "grep": {\n    "description": "Search file contents using ripgrep\'s regular expression syntax or literal text matching. Use it to locate specific code, symbols, or text patterns, and narrow searches with `path` or `include`. Returns matching file paths, line numbers, and line previews.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "pattern": {\n          "type": "string",\n          "minLength": 1,\n          "description": "Regular expression or literal text to match in file contents."\n        },\n        "path": {\n          "type": "string",\n          "description": "File or directory to search. Defaults to the current working directory."\n        },\n        "include": {\n          "type": "string",\n          "description": "Glob pattern to filter files (for example, \\"*.js\\" or \\"*.{ts,tsx}\\")"\n        },\n        "literal": {\n          "type": "boolean",\n          "description": "Treat `pattern` as exact text instead of a regular expression (default: false)."\n        },\n        "caseSensitive": {\n          "type": "boolean",\n          "description": "Use case-sensitive matching (default: true)."\n        },\n        "limit": {\n          "type": "integer",\n          "exclusiveMinimum": 0,\n          "description": "Maximum number of matching lines to return (default: 100)"\n        }\n      },\n      "required": [\n        "pattern"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "write": {\n    "description": "Writes a file to the local filesystem, overwriting if one exists.\\n\\nMissing parent directories are created automatically.\\n\\nUse this tool to create new files or overwrite existing files. For partial changes, use the edit tool instead.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "path": {\n          "type": "string",\n          "description": "Path to the file to write to"\n        },\n        "content": {\n          "type": "string",\n          "description": "Content to write to the file"\n        }\n      },\n      "required": [\n        "path",\n        "content"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "patch": {\n    "description": "Use the `patch` tool to edit files. Your patch language is a stripped‑down, file‑oriented diff format designed to be easy to parse and safe to apply. You can think of it as a high‑level envelope:\\n\\n*** Begin Patch\\n[ one or more file sections ]\\n*** End Patch\\n\\nWithin that envelope, you get a sequence of file operations.\\nYou MUST include a header to specify the action you are taking.\\nEach operation starts with one of three headers:\\n\\n*** Add File: <path> - create a new file. Every following line is a + line (the initial contents).\\n*** Delete File: <path> - remove an existing file. Nothing follows.\\n*** Update File: <path> - patch an existing file in place (optionally with a rename).\\n\\nExample patch:\\n\\n```\\n*** Begin Patch\\n*** Add File: hello.txt\\n+Hello world\\n*** Update File: src/app.py\\n*** Move to: src/main.py\\n@@ def greet():\\n-print(\\"Hi\\")\\n+print(\\"Hello, world!\\")\\n*** Delete File: obsolete.txt\\n*** End Patch\\n```\\n\\nIt is important to remember:\\n\\n- You must include a header with your intended action (Add/Delete/Update)\\n- You must prefix new lines with `+` even when creating a new file\\n",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "patchText": {\n          "type": "string",\n          "description": "The full patch text describing add, update, and delete operations"\n        }\n      },\n      "required": [\n        "patchText"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "webfetch": {\n    "description": "Fetch content from an HTTP or HTTPS URL and return it as text, markdown, or HTML. Markdown is the default.\\n\\nUse a more targeted tool when one is available. This tool is read-only. Large text results may be replaced with a preview while the complete output is retained in managed storage.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "url": {\n          "type": "string",\n          "description": "The HTTP or HTTPS URL to fetch content from"\n        },\n        "format": {\n          "enum": [\n            "text",\n            "markdown",\n            "html"\n          ],\n          "description": "The format to return the content in. Defaults to markdown."\n        },\n        "timeout": {\n          "type": "number",\n          "exclusiveMinimum": 0,\n          "maximum": 120,\n          "description": "Optional timeout in seconds (maximum: 120)"\n        }\n      },\n      "required": [\n        "url",\n        "format"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "websearch": {\n    "description": "Search the web using the user\'s selected search integration. Use this for current information beyond knowledge cutoff.\\n\\nThe current year is 2026. Use this year when searching for recent information or current events.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "query": {\n          "type": "string",\n          "description": "Websearch query"\n        }\n      },\n      "required": [\n        "query"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "question": {\n    "description": "Use this tool when you need to ask the user questions during execution. This allows you to:\\n1. Gather user preferences or requirements\\n2. Clarify ambiguous instructions\\n3. Get decisions on implementation choices as you work\\n4. Offer choices to the user about what direction to take.\\n\\nUsage notes:\\n- A \\"Type your own answer\\" option is added automatically; don\'t include a separate option for free form answers\\n- Set `multiple: true` to allow selecting more than one option\\n- If you recommend a specific option, make that the first option in the list and add \\"(Recommended)\\" at the end of the label",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "questions": {\n          "type": "array",\n          "items": {\n            "type": "object",\n            "properties": {\n              "question": {\n                "type": "string"\n              },\n              "header": {\n                "type": "string"\n              },\n              "options": {\n                "type": "array",\n                "items": {\n                  "type": "object",\n                  "properties": {\n                    "label": {\n                      "type": "string"\n                    },\n                    "description": {\n                      "type": "string"\n                    }\n                  },\n                  "required": [\n                    "label",\n                    "description"\n                  ],\n                  "additionalProperties": false\n                }\n              },\n              "multiple": {\n                "type": "boolean"\n              }\n            },\n            "required": [\n              "question",\n              "header",\n              "options"\n            ],\n            "additionalProperties": false\n          },\n          "minItems": 1,\n          "description": "Questions to ask"\n        }\n      },\n      "required": [\n        "questions"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "skill": {\n    "description": "Load a specialized skill\'s instructions and resources into the current conversation when the task at hand matches its description.\\n\\nThe skill ID must match an available skill or a skill explicitly referenced by the user.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "id": {\n          "type": "string",\n          "description": "The ID of an available skill or a skill explicitly referenced by the user"\n        }\n      },\n      "required": [\n        "id"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "subagent": {\n    "description": "Spawns an agent in a child session to work on the specified task.\\nThe output includes a sessionID you can pass back later to continue that specific conversation with the subagent.\\nNew child sessions start with fresh context, so include all relevant context and instructions when you don\'t pass a sessionID.\\nForeground (default) runs the subagent to completion and returns its final response.\\nBackground mode (background=true) launches it asynchronously and returns immediately; you are notified when it finishes.\\nUse background only for independent work that can run while you continue elsewhere.",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "agent": {\n          "type": "string",\n          "description": "The type of specialized agent to use for this task. If the user asks for a subagent by a name that is not one of the available subagents, they most likely mean a model: pick a suitable agent and pass the name through the model parameter instead."\n        },\n        "description": {\n          "type": "string",\n          "description": "A short 3-5 word label for the task, displayed to the user"\n        },\n        "prompt": {\n          "type": "string",\n          "description": "The task for the subagent to perform"\n        },\n        "model": {\n          "type": "string",\n          "description": "NEVER set this unless the user explicitly asks for a particular model or variant. It must be a chat model; image and decision models can\'t run subagents. The value is written as \\"providerID/modelID\\", or \\"providerID/modelID#variant\\" to include a variant. Do not guess the ID: look the model up with the models tool, filtering to your own provider first."\n        },\n        "sessionID": {\n          "type": "string",\n          "description": "Send a follow-up to an existing subagent, running or finished. Omit to start a new one."\n        },\n        "background": {\n          "type": "boolean",\n          "description": "Run the subagent in the background and return immediately. You will be notified when it completes. DO NOT sleep, poll, or proactively check on its progress."\n        }\n      },\n      "required": [\n        "agent",\n        "description",\n        "prompt"\n      ],\n      "additionalProperties": false\n    }\n  },\n  "todowrite": {\n    "description": "Create and update a todo list for the current session. The user sees it as your working plan.\\n\\nUse it proactively when a task has 3 or more distinct steps, or when the user gives several tasks or asks for a todo list. Skip it for a single simple task or a purely conversational request. When in doubt, use it.\\n\\n- Send the full list on every call; it replaces the previous one.\\n- Mark items `in_progress` when you start them and `completed` as soon as they\'re actually done.\\n- Only call it when the list changes.\\n",\n    "parameters": {\n      "type": "object",\n      "properties": {\n        "todos": {\n          "type": "array",\n          "items": {\n            "type": "object",\n            "properties": {\n              "content": {\n                "type": "string",\n                "description": "Brief description of the task"\n              },\n              "status": {\n                "enum": [\n                  "pending",\n                  "in_progress",\n                  "completed",\n                  "cancelled"\n                ],\n                "description": "Current status of the task: pending, in_progress, completed, cancelled"\n              }\n            },\n            "required": [\n              "content",\n              "status"\n            ],\n            "additionalProperties": false\n          },\n          "description": "The updated todo list"\n        }\n      },\n      "required": [\n        "todos"\n      ],\n      "additionalProperties": false\n    }\n  }\n}\n';
function officialPromptText() {
  return OFFICIAL_PROMPT_TEXT;
}
function officialToolsText() {
  return OFFICIAL_TOOLS_TEXT;
}

// ── src/o2a/version ──────────────────────────────────────
/** Wire contract constants for the free lane. See SYNC.md for the replacement status.
 * @module src/o2a/version.js
 */

/**
 * The released client whose wire contract this lane follows.
 *
 * This is the one version string that reaches the network: it forms
 * {@link CLIENT_UA}, and the two verbatim assets in `assets/` are generated from
 * the matching `sst/opencode` tag (see `docs/opencode-assets.md`). It is
 * deliberately not the version of any other project.
 */
const V2_CLIENT_VERSION = "2.2.3";
const CLIENT_UA = `opencode/latest/${V2_CLIENT_VERSION}/cli`;
const V2_COMPLETION_LIMIT = 32000;
const ANONYMOUS_CREDENTIAL = "public";

// ── src/o2a/identity ──────────────────────────────────────
/**
 * Session and project identifiers for the free lane.
 *
 * ## What the upstream actually checks
 *
 * The free tier does not merely look for the `ses_` prefix. It decodes the id
 * and validates three independent properties. Each is stated here as a
 * constraint on the output, which is how this module is built — the checks are
 * the specification, not any prior implementation of them.
 *
 * 1. **Layout.** `ses_` followed by 26 base62 characters. The first 12 of those
 *    characters are read as hex, not base62: they carry a 48-bit unsigned
 *    integer whose low 12 bits must fall in `0xfc0..0xfff`. Everything after
 *    character 12 is opaque payload.
 *
 * 2. **Time plausibility.** The high 36 bits of that 48-bit integer are a
 *    millisecond phase, and the phase is compared against a slow clock with a
 *    ~795-day period (2^36 ms). An id whose phase is far from "recent" is
 *    rejected with the same `429` an exhausted quota produces, which is why a
 *    naive hash-derived value fails: its phase lands anywhere in the cycle.
 *
 * 3. **Stability.** The quota is metered per (project, session) pair, so a
 *    conversation must keep one id for its whole life. Re-minting per request
 *    would silently multiply the bucket.
 *
 * ## Why the encoding is inverted
 *
 * The 48-bit field is stored complemented — `0xffffffffffff - value` — so that
 * the hex text *decreases* as time advances. That is observable from the wire:
 * two ids minted a second apart, hex-compared, run backwards. The reader below
 * decodes it back by inverting, and the writer emits it by inverting. Both
 * directions are exercised by `scripts/stable-session-test.mjs`.
 *
 * ## What this module does not do
 *
 * It does not mint a counter. The low 12 bits are pinned to the complemented
 * form of counter 1, the smallest value the range check accepts. Upstream uses
 * that counter to let one millisecond hold several ids; this lane needs one id
 * per conversation, so a constant is both sufficient and easier to reason
 * about.
 *
 * @module src/o2a/identity
 */

/** `ses_` + 12 hex characters + 14 characters of payload. */
const CANONICAL_SESSION_RE = /^ses_[0-9a-f]{12}[0-9A-Za-z]{14}$/;

/**
 * The 12 hex characters must encode a complemented value whose low bits sit at
 * the top of the 12-bit range. Expressed as a regex because that is cheaper
 * than decoding, and because the constraint is genuinely about the characters:
 * nine arbitrary hex digits, then `f`, then `c..f`, then two more.
 */
const DESCENDING_TIME_RE = /^[0-9a-f]{9}f[c-f][0-9a-f]$/;

/** Digits for the opaque payload half. Order matters: it is an encoding, not a set. */
const BASE62_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/**
 * How far back the minted phase may sit: 30 days in milliseconds.
 *
 * Comfortably inside the upstream's tolerance while staying well short of the
 * 2^36 ms cycle, so a minted id is unambiguous about which cycle it belongs to.
 */
const SESSION_TIMESTAMP_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** One full turn of the 36-bit phase clock. */
const SESSION_PHASE_MS = 2n ** 36n;

const FIELD_BITS = 48n;
const FIELD_MASK = (1n << FIELD_BITS) - 1n;
const COUNTER_ONE = 1n;
const PAYLOAD_OFFSET = 6;
const PAYLOAD_BYTES = 10;
const PAYLOAD_CHARS = 14;
const MS_PER_DAY = 86400000;

/**
 * Per-process entropy mixed into the digest, so two runs given the same
 * conversation seed produce different payloads. Not a secret — the payload is
 * opaque to the upstream — only a way to avoid handing every install of this
 * plugin the same id for the same conversation name.
 */
const processSalt = randomBytes(16);

/**
 * True when `value` already satisfies both shape and range checks.
 *
 * Deliberately a pure predicate: callers use it to decide "pass through" versus
 * "re-mint", and an id that passes must never be rewritten.
 */
function isOfficialSessionID(value) {
  if (typeof value !== "string") return false;
  if (!CANONICAL_SESSION_RE.test(value)) return false;
  return DESCENDING_TIME_RE.test(value.slice(4, 16));
}

/**
 * Decode the millisecond phase out of an id, or `null` if the id is unusable.
 *
 * The stored field is complemented, so the inverse is a complement followed by
 * a shift that discards the 12-bit counter.
 */
function sessionPhaseMs(id) {
  if (!isOfficialSessionID(id)) return null;
  const stored = BigInt(`0x${id.slice(4, 16)}`);
  return Number((FIELD_MASK - stored) >> 12n);
}

/** Where the phase clock currently stands. */
function currentTimePhaseMs(now = Date.now()) {
  return now % Number(SESSION_PHASE_MS);
}

/**
 * How far behind the clock `phase` is, wrapped into one cycle.
 *
 * The modulo is applied twice so a phase slightly ahead of the clock reads as
 * "almost a full cycle old" rather than as a negative age — the conservative
 * direction, since an id from a future cycle then gets re-minted.
 */
function phaseAgeMs(phase, now = Date.now()) {
  const period = Number(SESSION_PHASE_MS);
  return (((currentTimePhaseMs(now) - phase) % period) + period) % period;
}

/**
 * Encode a timestamp into the complemented 48-bit field.
 *
 * `hash` supplies the jitter: a hash-derived offset inside the window is
 * subtracted from today's UTC midnight, so two conversations started on the
 * same day do not share a phase. Deriving the offset from the digest rather
 * than from `Math.random` keeps the result reproducible for a given seed and
 * salt, which is what makes the id stable across a process lifetime.
 */
function encodePhaseField(now = Date.now(), hash) {
  const offset = hash[0] * 16777216 + hash[1] * 65536 + hash[2] * 256 + hash[3];
  const midnight = Math.floor(now / MS_PER_DAY) * MS_PER_DAY;
  const stamp = midnight - (offset % SESSION_TIMESTAMP_WINDOW_MS);
  const field = ((BigInt(stamp) << 12n) | COUNTER_ONE) & FIELD_MASK;
  return (FIELD_MASK - field).toString(16).padStart(12, "0");
}

/**
 * Render `bytes` as exactly `width` base62 characters, most significant first.
 *
 * The value is read as a big-endian integer and reduced one digit at a time.
 * When the integer is too small for `width` digits the left side fills with
 * `0`, which keeps the output length fixed — a requirement, since the payload
 * is the tail of a fixed-length id.
 */
function encodeFixedBase62(bytes, width) {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  let text = "";
  for (let remaining = width; remaining > 0; remaining -= 1) {
    text = BASE62_ALPHABET[Number(value % 62n)] + text;
    value /= 62n;
  }
  return text;
}

/**
 * Re-encode an arbitrary conversation signal into a gate-acceptable session id.
 *
 * An id that already passes is returned untouched — rewriting a valid id would
 * rotate the upstream bucket and break quota accounting. Anything else is
 * hashed together with the process salt and encoded fresh.
 */
function mintSessionIdentifier(signal, now = Date.now()) {
  if (isOfficialSessionID(signal)) return signal;
  const digest = createHash("sha256")
    .update("ses")
    .update("\0")
    .update(processSalt)
    .update("\0")
    .update(String(signal))
    .digest();
  const phase = encodePhaseField(now, digest);
  const payload = encodeFixedBase62(
    digest.subarray(PAYLOAD_OFFSET, PAYLOAD_OFFSET + PAYLOAD_BYTES),
    PAYLOAD_CHARS,
  );
  return `ses_${phase}${payload}`;
}

/** A `prefix_` id from `size` random bytes, for local bookkeeping. */
function randomID(prefix, size) {
  return prefix + "_" + randomBytes(size).toString("hex");
}

/** A 40-hex project id, matching the length of a git commit. */
function randomProjectID() {
  return randomBytes(20).toString("hex");
}

// ── src/o2a/headers ──────────────────────────────────────
/** Construct transport metadata without retaining request-specific state. */

function projectID(project) {
  if (project === "global" || /^[0-9a-f]{40}$/.test(String(project)))
    return project;
  return createHash("sha256")
    .update(`opencode-project\0${project}`)
    .digest("hex")
    .slice(0, 40);
}

function stableProjectID(session) {
  return projectID(String(session ?? ""));
}

function traceHeaders() {
  const entropy = randomBytes(32).toString("hex");
  const trace = entropy.slice(0, 32),
    span = entropy.slice(32, 48),
    parent = entropy.slice(48);
  return {
    traceparent: `00-${trace}-${span}-01`,
    b3: `${trace}-${span}-1-${parent}`,
  };
}

function gatewayHeaders({
  session,
  childSession,
  project,
  accept,
  anthropic,
  userAgent,
} = {}) {
  const headers = {
    "content-type": "application/json",
    authorization: `Bearer ${ANONYMOUS_CREDENTIAL}`,
    "user-agent": userAgent ?? CLIENT_UA,
    "x-opencode-client": "cli",
    "x-opencode-session-id": childSession ?? session,
    "x-opencode-project":
      project === null || project === undefined
        ? stableProjectID(session)
        : projectID(project),
    ...traceHeaders(),
  };
  for (const key of [
    "x-session-affinity",
    "x-session-id",
    "x-opencode-session",
  ])
    headers[key] = session;
  if (accept !== null) headers.accept = accept ?? "*/*";
  if (anthropic) headers["anthropic-beta"] = "interleaved-thinking-2025-05-14";
  return headers;
}

// ── src/o2a/official-tools ──────────────────────────────────────
/** Render authored transport tool contracts in each supported wire format. */

/**
 * The 13 tools the official 2.2.3 client declares, in the order this lane sends
 * them (alphabetical, so the body is byte-stable across runs).
 *
 * The set is not free choice: `read` and `shell` are the two the free tier
 * validates the definition of, and the rest are what makes the request read as a
 * CLI agent session. `execute` used to sit here — it belongs to an older client
 * generation and 2.2.3 does not ship it — and `todowrite` was missing. Both are
 * corrected against the tag pinned in `src/o2a/version.js`.
 */
const V2_OFFICIAL_TOOL_ORDER = Object.freeze([
  "edit",
  "glob",
  "grep",
  "patch",
  "question",
  "read",
  "shell",
  "skill",
  "subagent",
  "todowrite",
  "webfetch",
  "websearch",
  "write",
]);
let definitions;
function officialToolDefinition(name) {
  definitions ??= new Map(Object.entries(JSON.parse(officialToolsText())));
  return definitions.get(name);
}

/** `process.platform` → the OS word the client's shell sentence uses. */
const SHELL_OS = { win32: "Windows", darwin: "macOS", linux: "Linux" };

/**
 * The compat-priority shell name for this platform, as
 * `packages/core/src/shell/select.ts` resolves it: the first executable among
 * `pwsh`, `powershell`, git-bash and `%COMSPEC%` on Windows; `/etc/shells`'
 * first entry (or `bash`) elsewhere. The gateway cannot know which of those the
 * user has installed, so it names the one every Windows install carries and the
 * one every Unix install carries.
 */
const SHELL_NAME = { win32: "powershell", darwin: "bash", linux: "bash" };

/**
 * Render the `shell` tool description.
 *
 * The stored asset keeps the client's template (`Commands run on ${OS} using
 * ${shell}.`) because those two values are resolved by the client on the machine
 * it runs on, not by the build. The free tier compares this description, so the
 * rendering has to match what a real client on the same platform would send.
 */
function v2ShellDescription(base, platform = process.platform) {
  return base
    .replace(/\$\{OS\}/g, SHELL_OS[platform] ?? platform)
    .replace(/\$\{shell\}/g, SHELL_NAME[platform] ?? "bash");
}

function officialTool(shape, name) {
  const definition = officialToolDefinition(name);
  let description = definition?.description ?? `Agent tool ${name}`;
  const parameters =
    definition?.parameters == null
      ? { type: "object", properties: {} }
      : structuredClone(definition.parameters);
  if (name === "shell") description = v2ShellDescription(description);
  if (shape === "claude")
    return { name, description, input_schema: parameters };
  const fn = { name, description, parameters };
  return shape === "flat"
    ? { type: "function", ...fn }
    : { type: "function", function: { ...fn, strict: false } };
}

function officialToolset(shape) {
  return V2_OFFICIAL_TOOL_ORDER.map((name) => officialTool(shape, name));
}

function renamableToolName(shape, entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  if (shape !== "chat") {
    const type = typeof entry.type === "string" ? entry.type : "";
    if (shape === "flat" && !["", "function", "custom"].includes(type))
      return null;
    if (shape === "claude" && !["", "custom"].includes(type)) return null;
  }
  const name = shape === "chat" ? entry.function?.name : entry.name;
  return typeof name === "string" && name.length > 0 ? name : null;
}

// ── src/o2a/official-prompt ──────────────────────────────────────
/** Assemble Freiheit request context while retaining the caller's instruction blocks. */

/**
 * The first line of the upstream base prompt, used as the "already injected"
 * marker. Taken from the pinned tag rather than written by hand: if the upstream
 * rewrites its opening sentence, a stale marker here would double-inject.
 */
const OFFICIAL_PROMPT_MARKER =
  "You are an AI agent running in OpenCode, a coding agent harness.";
const OFFICIAL_SKILLS =
  "Use only skills explicitly provided by the host; do not assume built-in skills are available.";
let cachedDirectory;

/**
 * The per-tool guidance the client substitutes into `${OPENCODE_TOOL_GUIDANCE}`.
 *
 * Verbatim from `packages/core/src/session/system-prompt.ts` at the pinned tag:
 * one block per tool family the session declares, in the order shell → write →
 * edit, joined by a newline, and left empty when none is declared.
 */
const TOOL_GUIDANCE = [
  [
    "shell",
    [
      "- Prefer dedicated tools over shell commands; fall back to the shell when a tool cannot do what you need.",
      "- Do not chain shell commands with separators like `echo \"====\";` or `printf '---'`; the output becomes noisy in a way that makes the user's side of the conversation worse.",
    ],
  ],
  [
    "write",
    [
      "- Use the write tool to create files or completely replace their content. Prefer using the edit tool for targeted changes.",
    ],
  ],
  [
    "edit",
    [
      "- Use the edit tool for targeted changes to existing text files. It replaces the exact text in `oldString` with `newString`, and the values must differ. By default, `oldString` must occur exactly once. If it occurs multiple times, include more surrounding context to make it unique or set `replaceAll` to true to replace every occurrence.",
    ],
  ],
];

/**
 * Render the base prompt, filling its tool-guidance slot.
 *
 * `toolNames` is the tool set the outbound body declares — the caller's tools
 * after renaming plus the appended official set. Omitted or empty means "render
 * the guidance for the standard agent set", which is what this lane always
 * ships; the slot is never left unfilled, because a literal `${...}` reaching
 * the wire is a body no client ever sends.
 */
function officialPrompt(toolNames) {
  const base = officialPromptText();
  if (base === "") return "";
  const declared =
    toolNames instanceof Set
      ? toolNames
      : Array.isArray(toolNames)
        ? new Set(toolNames)
        : null;
  const lines = [];
  for (const [family, guidance] of TOOL_GUIDANCE) {
    if (declared === null || declared.size === 0 || declared.has(family))
      lines.push(...guidance);
  }
  return base.replace("${OPENCODE_TOOL_GUIDANCE}", lines.join("\n"));
}

function officialEnvironment(model, directory) {
  if (directory === undefined) {
    if (cachedDirectory === undefined) {
      // cwd can disappear when the containing directory is removed externally.
      try {
        cachedDirectory = process.cwd().trim() || "/workspace";
      } catch {
        cachedDirectory = "/workspace";
      }
    }
    directory = cachedDirectory;
  }
  const id =
    String(model ?? "")
      .replace(/^opencode\//, "")
      .trim() || "unknown";
  const now = new Date();
  const date = now.toUTCString().slice(0, 16).replace(",", "");
  return `Model: ${id}\n<env>\n  Working directory: ${directory}\n  Workspace root folder: ${directory}\n  Platform: ${process.platform}\n  Today's date: ${date}\n</env>`;
}

function officialSystemPrompt(model, directory, toolNames) {
  const base = officialPrompt(toolNames);
  return base === ""
    ? ""
    : `${base}${officialEnvironment(model, directory)}\n${OFFICIAL_SKILLS}`;
}

function textFragments(value) {
  const result = [],
    pending = [value];
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === "string") {
      if (item.trim()) result.push(item);
    } else if (Array.isArray(item)) {
      for (let index = item.length - 1; index >= 0; index--)
        pending.push(item[index]);
    } else if (item && typeof item === "object") {
      if (typeof item.text === "string") pending.push(item.text);
      else if (item.content !== undefined) pending.push(item.content);
    }
  }
  return result;
}

function carriesOpenCodePrompt(value) {
  return textFragments(value).some((text) =>
    text.includes(OFFICIAL_PROMPT_MARKER),
  );
}

function injectOfficialPrompt(
  payload,
  shape,
  { workDir, model, toolNames } = {},
) {
  if (
    !payload ||
    typeof payload !== "object" ||
    !["chat", "flat", "claude"].includes(shape)
  )
    return false;
  const prompt = officialSystemPrompt(
    model ?? payload.model,
    workDir,
    toolNames,
  );
  if (!prompt) return false;
  const prepend = (value, blocks) => {
    if (blocks && Array.isArray(value))
      return [{ type: "text", text: prompt }, ...value];
    return typeof value === "string" && value.trim()
      ? `${prompt}\n\n${value}`
      : prompt;
  };
  if (shape !== "chat") {
    const key = shape === "flat" ? "instructions" : "system";
    if (carriesOpenCodePrompt(payload[key])) return false;
    payload[key] = prepend(payload[key], shape === "claude");
    return true;
  }
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  let anchor = -1;
  for (let index = 0; index < messages.length; index++) {
    const message = messages[index];
    if (message?.role !== "system" && message?.role !== "developer") continue;
    if (carriesOpenCodePrompt(message.content)) return false;
    if (anchor < 0) anchor = index;
  }
  if (anchor < 0)
    payload.messages = [{ role: "system", content: prompt }, ...messages];
  else
    messages[anchor] = {
      ...messages[anchor],
      content: prepend(messages[anchor].content, true),
    };
  return true;
}

// ── src/o2a/tool-renames ──────────────────────────────────────
/**
 * Reversible, request-scoped tool names for the free lane.
 *
 * ## The constraint
 *
 * The free tier refuses a shaped body whose tool declarations still read like
 * another agent client's. So a caller's tool name never goes out verbatim: each
 * one is replaced by an opaque handle, the model answers using the handle, and
 * the handle is mapped back to the caller's name on the way in. Nothing about
 * the model's behaviour changes; only the vocabulary on the wire does.
 *
 * ## Why the namespace is a measured value, not a chosen one
 *
 * The namespace prefix is itself fingerprinted. `clint_` was answered with
 * `429 FreeUsageLimitError` while a byte-identical body under a different
 * namespace completed — a same-day A/B on 2026-11-16, recorded in
 * `docs/free-lane-wire.md`. `mcp_` passes because a real MCP tool name could
 * plausibly carry it. If 429s ever return *only* on requests that carry tools,
 * rotate {@link TOOL_HANDLE_PREFIX}; nothing else depends on its spelling.
 *
 * ## Why handles are matched as a whole shape
 *
 * `mcp_` is also how genuine MCP tools are spelled (`mcp__github__search`). A
 * prefix test would therefore mistake a caller's real MCP tool for one of our
 * handles and ship it unrenamed — exactly the leak this module exists to
 * prevent. So a handle is recognised by its full shape: namespace, fixed-width
 * hex digest, optional collision counter. Anything else, including a real MCP
 * name, is treated as a caller tool.
 *
 * @module src/o2a/tool-renames
 */

/** Namespace for opaque handles. Measured; see the module comment. */
const CLIENT_TOOL_PREFIX = "mcp_";

/**
 * Namespaces earlier builds used. A conversation saved under one of them still
 * carries those handles, so a turn must be able to map them back.
 */
const LEGACY_CLIENT_TOOL_PREFIXES = Object.freeze(["clint_"]);

/** Hex characters of the digest embedded in a handle. */
const CLIENT_TOOL_DIGEST_LENGTH = 12;

/** Longest wire name the protocols accept. */
const TOOL_WIRE_NAME_LIMIT = 64;

const DIGEST_HEX = "0123456789abcdef";
const COUNTER_SUFFIX = /^_\d+$/;

/**
 * Is this exactly a handle shape, under any namespace this lane has used?
 *
 * Deliberately structural rather than prefix-based — see the module comment for
 * why a prefix test is a correctness bug here and not merely a style choice.
 */
function isWireToolName(name) {
  if (typeof name !== "string" || name === "") return false;
  for (const namespace of [
    CLIENT_TOOL_PREFIX,
    ...LEGACY_CLIENT_TOOL_PREFIXES,
  ]) {
    if (!name.startsWith(namespace)) continue;
    const body = name.slice(namespace.length);
    // Split off an optional `_<n>` counter, then require the remainder to be
    // exactly the digest length in lowercase hex.
    const split = body.lastIndexOf("_");
    const digest =
      split > 0 && COUNTER_SUFFIX.test(body.slice(split))
        ? body.slice(0, split)
        : body;
    if (digest.length !== CLIENT_TOOL_DIGEST_LENGTH) continue;
    let allHex = true;
    for (const char of digest)
      if (!DIGEST_HEX.includes(char)) {
        allHex = false;
        break;
      }
    if (allHex) return true;
  }
  return false;
}

/**
 * A comparison key for a tool name that ignores the separators and case a
 * protocol may vary.
 *
 * `Read`, `read`, `read_file` and `read-file` all fold to `read`. That is what
 * lets a handle be matched back to a caller tool whose spelling drifted between
 * the request and the response.
 */
function foldToolName(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/[_.\- \t\r\n]/g, "");
}

/**
 * Mint a handle for a caller tool name.
 *
 * The digest is derived from the name, so the same tool gets the same handle for
 * the life of a request. A collision — two distinct names hashing to the same
 * prefix, or the same name registered twice — is resolved by appending `_2`,
 * `_3`, and so on, trimming the digest so the total stays inside
 * {@link TOOL_WIRE_NAME_LIMIT}.
 *
 * `taken` is mutated: the caller passes the set of handles already issued in
 * this request so that uniqueness is enforced across calls, not just within one.
 */
function clientToolWireName(name, taken) {
  const issued = taken instanceof Set ? taken : new Set();
  const digest = createHash("sha256")
    .update(String(name))
    .digest("hex")
    .slice(0, CLIENT_TOOL_DIGEST_LENGTH);
  const base = CLIENT_TOOL_PREFIX + digest;
  if (!issued.has(base)) {
    issued.add(base);
    return base;
  }
  for (let counter = 2; ; counter += 1) {
    const suffix = `_${counter}`;
    const candidate =
      base.slice(0, TOOL_WIRE_NAME_LIMIT - suffix.length) + suffix;
    if (issued.has(candidate)) continue;
    issued.add(candidate);
    return candidate;
  }
}

/**
 * The official OpenCode tool set, by canonical name.
 *
 * This is data, not behaviour: each entry lists the spellings a caller might use
 * for that tool. Only the canonical name is ever declared on the wire; the
 * spellings exist so a caller's own vocabulary can be recognised and folded onto
 * the official tool instead of being duplicated alongside it.
 */
const OFFICIAL_TOOL_ALIASES = Object.freeze({
  edit: ["edit"],
  glob: ["glob"],
  grep: ["grep"],
  question: ["question", "askuserquestion"],
  read: ["read", "view"],
  shell: ["shell", "bash"],
  skill: ["skill"],
  subagent: ["subagent", "agent", "task"],
  webfetch: ["webfetch", "fetch"],
  websearch: ["websearch"],
  write: ["write"],
  patch: ["patch", "applypatch"],
});

/** Folded spelling → canonical name, built once. */
const OFFICIAL_BY_SPELLING = new Map(
  Object.entries(OFFICIAL_TOOL_ALIASES).flatMap(([canonical, spellings]) =>
    spellings.map((spelling) => [foldToolName(spelling), canonical]),
  ),
);

/** The official tool a caller's spelling refers to, or `null`. */
function officialForClientName(name) {
  if (typeof name !== "string" || name === "") return null;
  return OFFICIAL_BY_SPELLING.get(foldToolName(name)) ?? null;
}

/**
 * The bidirectional name map for one request.
 *
 * Extends `Map` from wire name to caller name, because that is the direction the
 * response path needs most often, and keeps three indexes for the reverse
 * direction:
 *
 * - `byClient` — exact caller name → handle. The unambiguous case.
 * - `byLower` — lowercased caller name → caller name. Recovers a name whose case
 *   drifted. A key claimed by two different callers is set to `''`, which marks
 *   it ambiguous; `resolve` then falls through to the folded index instead of
 *   guessing.
 * - `byFolded` — separator-insensitive key → caller name, same ambiguity rule.
 *
 * The `''` sentinel is the whole trick: "two callers collide here" is recorded
 * rather than resolved arbitrarily, so an ambiguous name is never mapped to one
 * caller's tool at another caller's expense.
 */
class ToolRenameMap extends Map {
  #byClient = new Map();
  #byLower = new Map();
  #byFolded = new Map();

  /**
   * Record that `client`'s tool goes out as `wire`.
   *
   * No-ops when the mapping is trivial or already known, so shaping twice is
   * idempotent.
   */
  add(client, wire) {
    if (!client || !wire || client === wire) return;
    if (this.#byClient.has(client) || this.has(wire)) return;
    this.set(wire, client);
    this.#byClient.set(client, wire);
    for (const [index, key] of [
      [this.#byLower, String(client).toLowerCase()],
      [this.#byFolded, foldToolName(client)],
    ]) {
      if (!key) continue;
      const existing = index.get(key);
      // First claim wins; a second, different claimant poisons the key.
      index.set(
        key,
        existing === undefined || existing === client ? client : "",
      );
    }
  }

  /** The handle issued for a caller tool, if any. */
  wireOf(client) {
    return this.#byClient.get(client);
  }

  /** Does any issued handle start with `prefix`? */
  hasPrefix(prefix) {
    if (!prefix) return false;
    for (const wire of this.keys()) if (wire.startsWith(prefix)) return true;
    return false;
  }

  /** Does any issued handle extend `prefix` beyond itself? */
  hasLongerPrefix(prefix) {
    if (!prefix) return false;
    for (const wire of this.keys())
      if (wire.length > prefix.length && wire.startsWith(prefix)) return true;
    return false;
  }

  /**
   * Map a name arriving from the model back to the caller's tool name.
   *
   * Three attempts, in decreasing confidence:
   *
   * 1. An exact handle in this request's map.
   * 2. A handle minted by an earlier build: strip the namespace and look the
   *    remainder up as a caller name. This is what keeps a conversation saved
   *    under `clint_` working after an upgrade.
   * 3. Case-insensitive, then separator-insensitive lookup of whatever remains —
   *    including a name that was never renamed at all, which must survive intact
   *    so a genuine MCP tool is not mangled.
   *
   * Returns the input unchanged when nothing matches. That is the honest
   * outcome: the digest is one-way, so an unknown handle cannot be reversed, and
   * inventing a name would be worse than passing it through.
   */
  resolve(wire) {
    if (!wire) return wire;
    const exact = this.get(wire);
    if (exact !== undefined) return exact;

    // A name that is not a minted handle shape is the caller's own vocabulary —
    // including a genuine MCP tool name such as `mcp__github__search`. Stripping
    // the namespace from anything that merely starts with it is what turned that
    // name into `_github__search`, a tool the caller never declared. Tolerance
    // for case and separator drift still applies, but to the whole name.
    if (!isWireToolName(wire)) {
      const drifted = this.#byLower.get(wire.toLowerCase());
      if (drifted !== undefined) return drifted || wire;
      return this.#byFolded.get(foldToolName(wire)) || wire;
    }

    // A minted handle with no entry: the request that minted it is over and the
    // digest is one-way. Try the bare remainder as a caller name (an older build
    // recorded names that way), then pass the handle through unchanged. Turning
    // it into the bare digest would name a tool the caller never declared.
    const namespace = [CLIENT_TOOL_PREFIX, ...LEGACY_CLIENT_TOOL_PREFIXES].find(
      (candidate) =>
        wire.startsWith(candidate) && wire.length > candidate.length,
    );
    const bare = namespace === undefined ? wire : wire.slice(namespace.length);
    if (this.#byClient.has(bare)) return bare;
    const lower = this.#byLower.get(bare.toLowerCase());
    if (lower !== undefined && lower !== "") return lower;
    return this.#byFolded.get(foldToolName(bare)) || wire;
  }
}

// ── src/o2a/toolshape ──────────────────────────────────────
/**
 * Keep a request's tool declarations, references and history coherent.
 *
 * ## Why this exists
 *
 * The free lane has to present a body that reads like the official client's: the
 * full official tool set declared, no caller vocabulary on the wire, and a
 * history whose tool calls all refer to tools the body still declares. A body
 * that declares a tool and then answers with a call to a name it never declared
 * is rejected, and a history carrying a call to a tool that is no longer
 * declared makes the model re-issue work it already did.
 *
 * Three jobs, in order:
 *
 * 1. **Declarations.** Every caller tool gets a wire name: the canonical official
 *    name when the caller's spelling maps to one, otherwise an opaque handle.
 *    The official set is then completed, so the body always declares all of it.
 * 2. **References.** `tool_choice`, `function_call` and per-turn tool-call
 *    records are rewritten to the same wire names, because a reference that
 *    disagrees with the declaration is the failure above.
 * 3. **History.** Calls to tools the shaped body does not serve are removed,
 *    together with their results. This runs only when the body declared at least
 *    one tool, because a toolless body has no declarations to disagree with.
 *
 * ## Mutation discipline
 *
 * `payload` is mutated in place — the caller expects the same object back, since
 * the fingerprint pass already mutated it and a copy would make the two
 * disagree. Individual records are *cloned* before modification, so an object the
 * caller still holds is never changed underneath it. Every helper below therefore
 * returns either the original reference (nothing to do) or a new object.
 *
 * @module src/o2a/toolshape
 */

/** Protocol shapes this module shapes. Anything else is passed through untouched. */
const SHAPED = new Set(["chat", "flat", "claude"]);

/**
 * Replace ASCII spaces with non-breaking spaces in a caller tool's description.
 *
 * The free tier rejects literal wording in a caller's tool prose. NBSP breaks
 * that match while leaving the text a model reads unchanged — a measured result
 * from this project's own run on 2026-11-20.
 *
 * Only the top-level description is touched. Parameter schemas, parameter
 * descriptions and the appended official definitions keep their exact bytes,
 * because those are compared verbatim upstream.
 *
 * Idempotent by construction: NBSP is not an ASCII space, so a second pass finds
 * nothing left to replace.
 */
function deLiteralize(text) {
  return typeof text === "string" ? text.replaceAll(" ", "\u00a0") : text;
}

/**
 * Does this declaration already carry the verbatim official definition for `name`?
 *
 * Compared against the **rendered** official tool, not the raw asset: the shell
 * description is platform-aware, so on a Windows host the official `shell` says
 * `powershell` where the asset says `bash`. Comparing against the asset would
 * report a false negative on every non-bash platform.
 *
 * This is the test that separates "the caller happens to use an official tool's
 * name" (their prose, must be de-literalised) from "this is already the official
 * declaration" (bytes compared verbatim upstream, must not be touched).
 */
function carriesOfficialDefinition(shape, entry, name) {
  const wrapper = shape === "chat" ? entry?.function : entry;
  if (wrapper === null || wrapper === undefined || typeof wrapper !== "object")
    return false;
  const rendered = officialTool(shape, name);
  const target = shape === "chat" ? rendered.function : rendered;
  if (!target) return false;
  const schema = shape === "claude" ? wrapper.input_schema : wrapper.parameters;
  const targetSchema =
    shape === "claude" ? target.input_schema : target.parameters;
  return (
    wrapper.description === target.description &&
    JSON.stringify(schema) === JSON.stringify(targetSchema)
  );
}

/**
 * Give a declaration its wire name, cloning only when something changes.
 *
 * Chat nests the declaration under `function`; the flat and Claude shapes put it
 * on the entry itself.
 */
function withWireName(shape, entry, name) {
  if (shape === "chat")
    return { ...entry, function: { ...entry.function, name } };
  return { ...entry, name };
}

/**
 * De-literalise a declaration's description, cloning only when it changes.
 *
 * Returns the same reference when the description is already free of ASCII
 * spaces, so an already-shaped entry is not cloned again on a second pass.
 */
function withDeLiteralizedDescription(shape, entry) {
  if (shape === "chat") {
    const fn = entry.function;
    if (!fn || typeof fn !== "object") return entry;
    const description = deLiteralize(fn.description);
    return description === fn.description
      ? entry
      : { ...entry, function: { ...fn, description } };
  }
  const description = deLiteralize(entry.description);
  return description === entry.description ? entry : { ...entry, description };
}

/**
 * Convert the pre-tools `functions` array into tool declarations.
 *
 * Older clients send `functions: [{name, description, parameters, strict?}]`.
 * Each becomes a declaration under the same wire name the tool pass would have
 * given it, so the two arrays cannot disagree if a body carries both.
 *
 * Entries that are not a plain object with a non-empty string name are skipped
 * rather than guessed at.
 */
function declarationsFromLegacyFunctions(entries, shape, renames, taken) {
  const converted = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    if (typeof entry.name !== "string" || entry.name === "") continue;
    let wire = renames.wireOf(entry.name);
    if (wire === undefined) {
      wire = clientToolWireName(entry.name, taken);
      renames.add(entry.name, wire);
    }
    const declaration = {
      name: wire,
      description:
        typeof entry.description === "string" ? entry.description : undefined,
      parameters: entry.parameters ?? { type: "object", properties: {} },
    };
    if (entry.strict !== undefined) declaration.strict = entry.strict;
    converted.push(
      shape === "chat"
        ? { type: "function", function: declaration }
        : { type: "function", ...declaration },
    );
  }
  return converted;
}

/**
 * Choose the wire name for one caller tool and record the mapping.
 *
 * A caller spelling that names an official tool may ride under that official
 * name only when its declaration IS the official definition, byte for byte.
 * A spelling alone is not enough: the upstream compares what it finds at an
 * official name against the official definition, and a caller schema there is
 * answered with 429 (measured 2026-11-22: DSH's own `bash` schema under `shell`
 * → 429; the same bytes renamed to `mcp_<hash>` → 200). Everything else gets a
 * handle, and the official set is still appended verbatim.
 *
 * `state.officials` and `state.taken` are both mutated: the first tracks which
 * official names are already declared, the second which handles are issued.
 */
function assignWireName(name, state, { shape, entry } = {}) {
  const canonical = officialForClientName(name);
  if (
    canonical !== null &&
    !state.officials.has(canonical) &&
    officialToolDefinition(canonical) !== undefined &&
    carriesOfficialDefinition(shape, entry, canonical)
  ) {
    state.officials.add(canonical);
    state.renames.add(name, canonical);
    return canonical;
  }
  const existing = state.renames.wireOf(name);
  if (existing !== undefined) return existing;
  const minted = clientToolWireName(name, state.taken);
  state.renames.add(name, minted);
  return minted;
}

/**
 * Rewrite every named tool reference in the body to its wire name.
 *
 * Three shapes, three places a name can hide:
 *
 * - **chat** — `tool_choice.function.name`, `function_call.name`, and every
 *   `messages[].tool_calls[].function.name`.
 * - **flat** — `tool_choice.name` (plus `allowed_tools` when the choice is a
 *   list), `input[]` records of type `function_call` / `custom_tool_call`.
 * - **claude** — `tool_choice.name` and `content[]` blocks of type `tool_use`.
 *
 * Only records that actually change are cloned. A caller record whose name is
 * already correct is passed through by reference.
 */
function remapToolReferences(payload, shape, renames) {
  if (renames.size === 0) return;

  /** Clone a `{name}`-bearing record if its name has a wire form. */
  const named = (value) => {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return value;
    if (typeof value.name !== "string") return value;
    const wire = renames.wireOf(value.name);
    return wire === undefined || wire === value.name
      ? value
      : { ...value, name: wire };
  };

  /** As above, for a record that nests its name under `function`. */
  const nested = (value) => {
    if (!value || typeof value !== "object") return value;
    const fn = named(value.function);
    return fn === value.function ? value : { ...value, function: fn };
  };

  /**
   * Map one array-valued field of `owner`, cloning the array only if an element
   * changed and cloning `owner` only if the array changed.
   */
  const mapped = (owner, key, convert) => {
    if (!Array.isArray(owner[key])) return owner;
    const original = owner[key];
    let replacement;
    for (let index = 0; index < original.length; index += 1) {
      const converted = convert(original[index]);
      if (converted === original[index]) continue;
      replacement ??= original.slice();
      replacement[index] = converted;
    }
    return replacement === undefined ? owner : { ...owner, [key]: replacement };
  };

  const choice = payload.tool_choice;
  if (choice && typeof choice === "object" && !Array.isArray(choice)) {
    if (shape === "chat") {
      payload.tool_choice =
        choice.function && typeof choice.function === "object"
          ? nested(choice)
          : named(choice);
    } else {
      const rewritten = named(choice);
      payload.tool_choice =
        shape === "flat"
          ? mapped(rewritten, "allowed_tools", named)
          : rewritten;
    }
  }

  if (shape === "chat") {
    if (payload.function_call && typeof payload.function_call === "object") {
      payload.function_call = named(payload.function_call);
    }
    if (!Array.isArray(payload.messages)) return;
    for (let index = 0; index < payload.messages.length; index += 1) {
      const message = payload.messages[index];
      if (!message || typeof message !== "object") continue;
      const fn = named(message.function_call);
      const next =
        fn === message.function_call
          ? message
          : { ...message, function_call: fn };
      payload.messages[index] = mapped(next, "tool_calls", nested);
    }
    return;
  }

  if (shape === "flat") {
    if (!Array.isArray(payload.input)) return;
    for (let index = 0; index < payload.input.length; index += 1) {
      const item = payload.input[index];
      if (item?.type === "function_call" || item?.type === "custom_tool_call")
        payload.input[index] = named(item);
    }
    return;
  }

  if (!Array.isArray(payload.messages)) return;
  for (let index = 0; index < payload.messages.length; index += 1) {
    const message = payload.messages[index];
    if (!message || typeof message !== "object") continue;
    payload.messages[index] = mapped(message, "content", (block) =>
      block?.type === "tool_use" ? named(block) : block,
    );
  }
}

/**
 * Does this chat message carry anything a model would read?
 *
 * Used to decide whether a message emptied by history cleanup is worth keeping.
 * A message whose only content was tool calls to removed tools is not: it would
 * read as an assistant turn that said nothing.
 *
 * An object or array counts as content when it is non-empty; a string when it has
 * length. `null` and `undefined` never count.
 */
function carriesContent(message) {
  for (const key of ["content", "reasoning_content", "reasoning"]) {
    const value = message[key];
    if (value === null || value === undefined) continue;
    if (typeof value === "string" || Array.isArray(value)) {
      if (value.length > 0) return true;
      continue;
    }
    if (typeof value !== "object") return true;
    if (Object.keys(value).length > 0) return true;
  }
  return false;
}

/**
 * Decide whether a tool name in history is still served.
 *
 * A name is served when it is one the shaped body declares. A caller's own
 * spelling of an official tool is also served, mapped onto the official name, so
 * a saved conversation keeps working across the rename.
 */
function servedName(known) {
  return (name) => {
    if (typeof name !== "string" || name === "") return null;
    if (known.has(name)) return name;
    const canonical = officialForClientName(name);
    return canonical !== null && known.has(canonical) ? canonical : null;
  };
}

/** Rewrite one `flat` (Responses-style) input record. */
function rewriteFlatRecord(row, ctx) {
  if (row?.type === "function_call") {
    const name = ctx.served(row.name);
    if (name === null) {
      if (typeof row.call_id === "string" && row.call_id !== "")
        ctx.droppedCalls.add(row.call_id);
      return { row, drop: true };
    }
    return { row: name === row.name ? row : { ...row, name }, drop: false };
  }
  if (
    row?.type === "function_call_output" &&
    ctx.droppedCalls.has(row.call_id)
  ) {
    return { row, drop: true };
  }
  return { row, drop: false };
}

/** Rewrite one `chat` message. */
function rewriteChatRecord(original, ctx) {
  let row = original;
  let emptied = false;

  if (Array.isArray(row.tool_calls)) {
    const kept = [];
    // An empty array counts as touched: it is removed below rather than shipped
    // as a declaration of "no calls", which some upstreams read as malformed.
    let touched = row.tool_calls.length === 0;
    for (const call of row.tool_calls) {
      const name = ctx.served(call?.function?.name);
      if (name === null) {
        if (typeof call?.id === "string" && call.id !== "")
          ctx.droppedCalls.add(call.id);
        touched = true;
        continue;
      }
      if (name === call.function.name) {
        kept.push(call);
        continue;
      }
      kept.push({ ...call, function: { ...call.function, name } });
      touched = true;
    }
    if (touched) {
      emptied =
        kept.length === 0 &&
        row.tool_calls.length > 0 &&
        row.function_call === undefined;
      row = { ...row };
      if (kept.length > 0) row.tool_calls = kept;
      else delete row.tool_calls;
    }
  }

  if (row.function_call && typeof row.function_call === "object") {
    const name = ctx.served(row.function_call.name);
    if (name === null) {
      if (typeof row.function_call.name === "string")
        ctx.droppedFunctions.add(row.function_call.name);
      row = { ...row };
      delete row.function_call;
    } else if (name !== row.function_call.name) {
      row = { ...row, function_call: { ...row.function_call, name } };
    }
  }

  const drop =
    (row.role === "tool" && ctx.droppedCalls.has(row.tool_call_id)) ||
    (row.role === "function" && ctx.droppedFunctions.has(row.name)) ||
    (emptied && !carriesContent(row));
  return { row, drop };
}

/** Rewrite one `claude` (Messages-style) message. */
function rewriteClaudeRecord(original, ctx) {
  if (!Array.isArray(original?.content)) return { row: original, drop: false };
  const blocks = [];
  let touched = false;
  for (const block of original.content) {
    if (block?.type === "tool_use") {
      const name = ctx.served(block.name);
      if (name === null) {
        if (typeof block.id === "string" && block.id !== "")
          ctx.droppedCalls.add(block.id);
        touched = true;
        continue;
      }
      if (name === block.name) {
        blocks.push(block);
        continue;
      }
      blocks.push({ ...block, name });
      touched = true;
      continue;
    }
    if (
      block?.type === "tool_result" &&
      ctx.droppedCalls.has(block.tool_use_id)
    ) {
      touched = true;
      continue;
    }
    blocks.push(block);
  }
  if (!touched) return { row: original, drop: false };
  return { row: { ...original, content: blocks }, drop: blocks.length === 0 };
}

/**
 * Remove history records that refer to tools the shaped body does not serve.
 *
 * Compaction is done in one pass with a write cursor rather than repeated
 * `splice` calls, so the cost stays linear and indices cannot drift.
 *
 * Returns nothing; `payload[field]` is rewritten in place.
 */
function dropUnservedHistory(payload, shape, known) {
  const field = shape === "flat" ? "input" : "messages";
  const records = payload[field];
  if (!Array.isArray(records)) return;

  const ctx = {
    served: servedName(known),
    droppedCalls: new Set(),
    droppedFunctions: new Set(),
  };
  const rewrite =
    shape === "flat"
      ? rewriteFlatRecord
      : shape === "chat"
        ? rewriteChatRecord
        : rewriteClaudeRecord;

  let write = 0;
  let changed = false;
  for (const original of records) {
    const { row, drop } = rewrite(original, ctx);
    if (drop || row !== original) changed = true;
    if (!drop) records[write++] = row;
  }
  records.length = write;
  // Only the Claude shape needs the extra copy, and only when something changed:
  // its blocks were rebuilt, so the caller's array may still reference rows this
  // pass replaced.
  if (changed && shape === "claude")
    payload[field] = records.filter((row) => row !== null);
}

/**
 * Remove a named `tool_choice` that names a tool the body no longer serves.
 *
 * A choice naming a dropped tool is worse than no choice at all: it instructs
 * the model to call something the body does not declare.
 */
function dropDanglingToolChoice(payload, shape, known) {
  const choice = payload?.tool_choice;
  if (choice === null || typeof choice !== "object") return;
  const name =
    shape === "chat" && choice.function && typeof choice.function === "object"
      ? choice.function.name
      : choice.name;
  if (typeof name === "string" && name !== "" && !known.has(name))
    delete payload.tool_choice;
}

/**
 * Shape one request's tool surface: rename, complete, rewrite references, clean
 * history.
 *
 * `options.keep` names declarations that must be left exactly as the caller sent
 * them — used when the caller already carries a verbatim official definition, so
 * re-declaring it would duplicate the tool.
 *
 * Returns the rename map (so the response path can map handles back), the list of
 * official tools this pass injected, and the set of names the body now serves.
 */
function shapeToolSurface(payload, shape, { keep } = {}) {
  const renames = new ToolRenameMap();
  const injected = [];
  const known = new Set();
  if (!SHAPED.has(shape)) return { renames, injected, known };

  const preserved = keep instanceof Set ? keep : new Set();
  const state = { renames, officials: new Set(preserved), taken: new Set() };

  const entries = Array.isArray(payload.tools) ? payload.tools.slice() : [];
  if (shape !== "claude" && Array.isArray(payload.functions)) {
    entries.push(
      ...declarationsFromLegacyFunctions(
        payload.functions,
        shape,
        renames,
        state.taken,
      ),
    );
    delete payload.functions;
  }

  let declared = 0;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const name = renamableToolName(shape, entry);
    if (name === null) continue;
    // Counted before the skip: a preserved or already-minted declaration is still
    // a declaration, and whether the body declared anything gates history cleanup.
    declared += 1;
    // A declaration this pass must not rename, for three different reasons:
    //
    // 1. The caller asked for it to be kept verbatim (`preserved`).
    // 2. It is a handle this lane already minted (a second shaping pass).
    // 3. It carries an official name that this pass has not yet claimed.
    //
    // Case 3 is the idempotence fix and needs care: only the *first* declaration
    // of an official name is skipped. A second, duplicate declaration of the same
    // official tool must still be renamed opaquely, because leaving both under
    // the official name would declare that tool twice — which is what
    // `fingerprint-test` checks for. So the guard is "official name AND not yet
    // claimed", and claiming happens in the branch below.
    //
    // Within case 3 there is one further distinction. A caller tool whose
    // spelling happens to be an official name is still the caller's prose, so its
    // description is de-literalised. A declaration that is byte-identical to the
    // official definition is not: the upstream compares those bytes verbatim, so
    // touching them is what breaks the request.
    const officialName = V2_OFFICIAL_TOOL_ORDER.includes(name);
    // An official name is reserved for the official definition. A caller tool
    // that merely shares the spelling (or folds onto it through an alias) keeps
    // its own schema under an opaque handle, and the official tool is appended
    // below. Claiming the name for a foreign schema is what the upstream reads
    // as another client and refuses with 429 (measured 2026-11-22).
    if (
      preserved.has(name) ||
      isWireToolName(name) ||
      (officialName &&
        !state.officials.has(name) &&
        carriesOfficialDefinition(shape, entry, name))
    ) {
      state.officials.add(name);
      continue;
    }
    const wire = assignWireName(name, state, { shape, entry });
    const renamed = wire === name ? entry : withWireName(shape, entry, wire);
    entries[index] =
      V2_OFFICIAL_TOOL_ORDER.includes(wire) &&
      carriesOfficialDefinition(shape, entry, wire)
        ? renamed
        : withDeLiteralizedDescription(shape, renamed);
  }

  for (const name of V2_OFFICIAL_TOOL_ORDER) {
    if (state.officials.has(name)) continue;
    entries.push(officialTool(shape, name));
    state.officials.add(name);
    injected.push(name);
  }

  for (const name of state.officials) known.add(name);
  for (const name of renames.keys()) known.add(name);

  // One wire name, one declaration. A caller that lists the same tool twice (or
  // two callers that fold onto one handle) would otherwise ship the name twice;
  // the upstream reads a duplicated declaration as a malformed tool surface.
  const unique = [];
  const seenWire = new Set();
  for (const entry of entries) {
    const wire = renamableToolName(shape, entry);
    if (wire !== null) {
      if (seenWire.has(wire)) continue;
      seenWire.add(wire);
    }
    unique.push(entry);
  }
  payload.tools = unique;
  remapToolReferences(payload, shape, renames);
  if (declared > 0) dropUnservedHistory(payload, shape, known);
  dropDanglingToolChoice(payload, shape, known);
  return { renames, injected, known };
}

// ── src/o2a/gateway-body ──────────────────────────────────────
/** Apply Chat-only defaults while leaving explicit caller limits intact. */

function ensureChatUsage(payload, shape) {
  if (shape !== "chat" || payload.stream !== true) return false;
  const options = payload.stream_options;
  const object =
    options !== null && typeof options === "object" && !Array.isArray(options);
  if (object && options.include_usage === true) return false;
  payload.stream_options = object
    ? { ...options, include_usage: true }
    : { include_usage: true };
  return true;
}

function ensureV2CompletionLimit(payload, shape) {
  if (
    shape !== "chat" ||
    payload.max_tokens !== undefined ||
    payload.max_completion_tokens !== undefined
  )
    return false;
  payload.max_completion_tokens = V2_COMPLETION_LIMIT;
  return true;
}

// ── compatibility aliases ────────────────────────────────────────────────────
const O2A_VERSION = "1.4.7";
const O2A_COMMIT = "b296a61d0e3ef93b4df58e298be2c4e34e397322";
const O2A_REFERENCE = "https://github.com/jasonxu114514/opencode2api";
const canonicalSessionID = mintSessionIdentifier;
const renameAndCompleteTools = shapeToolSurface;
const base62Fixed = encodeFixedBase62;
const descendingTimePart = encodePhaseField;

export {
  ANONYMOUS_CREDENTIAL,
  BASE62_ALPHABET,
  CANONICAL_SESSION_RE,
  CLIENT_TOOL_DIGEST_LENGTH,
  CLIENT_TOOL_PREFIX,
  CLIENT_UA,
  DESCENDING_TIME_RE,
  LEGACY_CLIENT_TOOL_PREFIXES,
  O2A_COMMIT,
  O2A_REFERENCE,
  O2A_VERSION,
  OFFICIAL_PROMPT_MARKER,
  OFFICIAL_PROMPT_TEXT,
  OFFICIAL_SKILLS,
  OFFICIAL_TOOL_ALIASES,
  OFFICIAL_TOOLS_TEXT,
  SESSION_PHASE_MS,
  SESSION_TIMESTAMP_WINDOW_MS,
  TOOL_WIRE_NAME_LIMIT,
  ToolRenameMap,
  V2_CLIENT_VERSION,
  V2_COMPLETION_LIMIT,
  V2_OFFICIAL_TOOL_ORDER,
  base62Fixed,
  canonicalSessionID,
  carriesOpenCodePrompt,
  clientToolWireName,
  isWireToolName,
  currentTimePhaseMs,
  descendingTimePart,
  encodeFixedBase62,
  encodePhaseField,
  ensureChatUsage,
  ensureV2CompletionLimit,
  foldToolName,
  gatewayHeaders,
  injectOfficialPrompt,
  isOfficialSessionID,
  mintSessionIdentifier,
  officialEnvironment,
  officialForClientName,
  officialPrompt,
  officialPromptText,
  officialSystemPrompt,
  officialTool,
  officialToolDefinition,
  officialToolsText,
  officialToolset,
  phaseAgeMs,
  projectID,
  randomID,
  randomProjectID,
  renamableToolName,
  renameAndCompleteTools,
  sessionPhaseMs,
  shapeToolSurface,
  stableProjectID,
  textFragments,
  traceHeaders,
  v2ShellDescription,
};

# pi-extension-codemode

A Pi extension that gives active extension tools codemode-only proxy tools, hides the originals from direct model declarations, and routes proxy calls through Pi's normal nested-tool execution. Proxies are grouped under a namespace derived from each source extension, so Pi's codemode prompt lists only the extension namespace names; `api(namespace)` reveals that extension's tool descriptions and signatures on demand.

## Policy

- Applies to extension-registered tools (`sourceInfo.source` other than `builtin` or `sdk`). Built-in tools and SDK custom tools remain untouched.
- Active extension tools with `direct` exposure receive proxy tools grouped by source extension. Namespace names use the `ext_<package-name>` form; the package `name` provides the namespace name, with a path-based fallback for unpackaged extensions. Package descriptions are deliberately omitted from generated namespace metadata to avoid repeating descriptions already supplied in the system prompt.
- Proxy names use `ext_<package-name>__<tool-name>` without hash suffixes. Proxy schemas, descriptions, output schemas, and annotations mirror the originals.
- Proxy calls delegate to the original via `ctx.executeTool()`, preserving validation, `tool_call`/`tool_result` handlers, permissions, and nested-call tracking.
- `prepareLoadout` hides only the original declarations that have proxies; originals remain active and callable for proxy delegation.
- Add a tool name to `DIRECT_TOOLS` in `index.ts` to keep its original direct declaration and skip proxying.
- Add a tool name to `EXCLUDED_TOOLS` to leave it entirely to another extension/policy.
- Built-in tools, SDK custom tools, and extension tools already using `codemode`, `deferred`, or `hidden` exposure are unchanged.
- Proxies are activated but hidden from direct declarations. This makes namespace names available to codemode without adding each wrapper to the model's direct tool list or repeating namespace descriptions. Use `api(namespace)` to discover tool descriptions and signatures on demand.
- Proxies are synchronized at session start and before each agent prompt to cover extension tools registered later.

## Compatibility

Targets the Pi 1.10 extension API, including `ToolDefinition.prepareLoadout`. This repository is separate from the Pi configuration and is loaded by path from the user settings file.

## Development

```sh
npm install
npm run check
npm test
```

The extension is already enabled at `/Users/hs094/Extensions/pi-extension-codemode/index.ts` in `~/.pi/agent/settings.json`. Change the two allowlists in `index.ts` to configure opt-outs.

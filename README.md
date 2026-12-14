# pi-lazy-tools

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

## Changelog and releases

Add concise, user-facing entries under `## [Unreleased]` in `CHANGELOG.md`. Run the manual `release` workflow from `main` to test, increment the patch version, stamp the changelog with the release date, commit and tag, and create a GitHub Release. Configure the repository secret `NPM_TOKEN` to also publish the package to npm; without it, npm publishing is skipped.

## Compatibility

Targets the Pi 1.10 extension API, including `ToolDefinition.prepareLoadout`. Install this repository from GitHub through the Pi package entry in the user settings file.

## Development

```sh
npm install
npm run check
npm test
```

Install from `git:github.com/hs094/pi-lazy-tools` in `~/.pi/agent/settings.json`. Change the two allowlists in `index.ts` to configure opt-outs.

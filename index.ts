import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { ExtensionAPI, ToolInfo, ToolNamespace } from "@earendil-works/pi-coding-agent";

/** Keep these lists explicit; names match the original registered tool names. */
const DIRECT_TOOLS = new Set<string>([]);
const EXCLUDED_TOOLS = new Set<string>([]);

interface ExtensionIdentity {
  key: string;
  name: string;
  namespace: ToolNamespace;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "") || "extension";
}

function findPackageInfo(tool: ToolInfo): { name?: string; description?: string } {
  let directory = tool.sourceInfo.baseDir ?? dirname(tool.sourceInfo.path);
  for (let depth = 0; depth < 8; depth += 1) {
    const manifest = join(directory, "package.json");
    if (existsSync(manifest)) {
      try {
        const parsed = JSON.parse(readFileSync(manifest, "utf8")) as {
          name?: unknown;
          description?: unknown;
        };
        return {
          name: typeof parsed.name === "string" ? parsed.name : undefined,
          description: typeof parsed.description === "string" ? parsed.description.trim() : undefined,
        };
      } catch {
        // Continue upward if this is not a readable package manifest.
      }
    }
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return {};
}

function extensionIdentity(tool: ToolInfo): ExtensionIdentity {
  const info = findPackageInfo(tool);
  const sourcePath = tool.sourceInfo.path;
  const fallbackFile = basename(sourcePath).replace(/\.[^.]+$/, "");
  const fallbackName = fallbackFile === "index"
    ? basename(tool.sourceInfo.baseDir ?? dirname(sourcePath))
    : fallbackFile;
  const displayName = info.name ?? fallbackName ?? "extension";
  const namespaceName = `ext_${slug(displayName)}`;

  return {
    key: info.name ?? sourcePath,
    name: displayName,
    namespace: {
      name: namespaceName,
      description: info.description || `Tools from the ${displayName} extension.`,
      instructions: `These tools come from ${displayName}. Inspect each tool's description and schema before calling it through codemode.`,
    },
  };
}

function proxyName(tool: ToolInfo, namespaceName: string): string {
  const toolSlug = tool.name.replace(/[^a-zA-Z0-9_]/g, "_");
  return `${namespaceName}__${toolSlug}`;
}

function isExtensionTool(tool: ToolInfo): boolean {
  return tool.sourceInfo.source !== "builtin" && tool.sourceInfo.source !== "sdk";
}

export default function extensionCodemode(pi: ExtensionAPI) {
  const originalToProxy = new Map<string, string>();
  const proxyToOriginal = new Map<string, string>();
  const identities = new Map<string, ExtensionIdentity>();

  function getIdentity(tool: ToolInfo): ExtensionIdentity {
    const identity = extensionIdentity(tool);
    const existing = identities.get(identity.key);
    if (existing) return existing;
    identities.set(identity.key, identity);
    return identity;
  }

  function registerMissingProxies() {
    const active = new Set(pi.getActiveTools());
    let addedActiveProxy = false;

    for (const tool of pi.getAllTools()) {
      if (!isExtensionTool(tool)) continue;
      if (proxyToOriginal.has(tool.name)) continue;
      if (tool.exposure !== "direct") continue;
      if (DIRECT_TOOLS.has(tool.name) || EXCLUDED_TOOLS.has(tool.name)) continue;
      if (originalToProxy.has(tool.name)) continue;

      const identity = getIdentity(tool);
      const baseName = proxyName(tool, identity.namespace.name);
      const existingNames = new Set(pi.getAllTools().map((registered) => registered.name));
      let name = baseName;
      let collision = 2;
      while (existingNames.has(name)) name = `${baseName}_${collision++}`;

      originalToProxy.set(tool.name, name);
      proxyToOriginal.set(name, tool.name);

      pi.registerTool({
        name,
        label: `${identity.name}: ${tool.name}`,
        description: tool.description,
        parameters: tool.parameters,
        outputSchema: tool.outputSchema,
        promptGuidelines: tool.promptGuidelines,
        namespace: identity.namespace,
        exposure: "codemode",
        reachesTools: () => [tool.name],
        annotations: tool.annotations,
        prepareLoadout(loadout) {
          const hiddenDeclarations = loadout.declared
            .filter((declared) =>
              proxyToOriginal.has(declared.name) ||
              (originalToProxy.has(declared.name) && loadout.getExposure(declared.name) === "direct"),
            )
            .map((declared) => declared.name);
          return hiddenDeclarations.length > 0 ? { hiddenDeclarations } : undefined;
        },
        async execute(_toolCallId, params, signal, _onUpdate, ctx) {
          const outcome = await ctx.executeTool(tool.name, params, { signal });
          if (outcome.isError && !outcome.result.isError) {
            return { ...outcome.result, isError: true };
          }
          return outcome.result;
        },
      });

      active.add(name);
      addedActiveProxy = true;
    }

    if (addedActiveProxy) pi.setActiveTools([...active]);
  }

  pi.on("session_start", () => registerMissingProxies());
  pi.on("before_agent_start", () => registerMissingProxies());
}

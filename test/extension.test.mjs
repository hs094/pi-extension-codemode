import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Type } from "typebox";
import extensionCodemode from "../index.ts";

const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "sample-extension");
const fixtureEntry = join(fixtureRoot, "dist", "index.js");

const extensionTool = {
  name: "sample_extension__search",
  description: "Search sample data",
  parameters: Type.Object({ query: Type.String() }),
  exposure: "direct",
  sourceInfo: { source: "extension", path: fixtureEntry, baseDir: dirname(fixtureEntry) },
};
const companionExtensionTool = {
  name: "sample_extension__list",
  description: "List sample data",
  parameters: Type.Object({}),
  exposure: "direct",
  sourceInfo: { source: "extension", path: fixtureEntry, baseDir: dirname(fixtureEntry) },
};
const lateExtensionTool = {
  name: "late_extension__refresh",
  description: "A tool registered after startup",
  parameters: Type.Object({}),
  exposure: "direct",
  sourceInfo: { source: "extension", path: "/extensions/late/index.ts" },
};
const builtinTool = {
  name: "read",
  description: "Read a file",
  parameters: Type.Object({ path: Type.String() }),
  exposure: "direct",
  sourceInfo: { source: "builtin", path: "builtin:read" },
};

test("extension tools become codemode proxies and their direct declarations are hidden", async () => {
  const registered = [];
  const baseTools = [extensionTool, companionExtensionTool, builtinTool];
  const handlers = new Map();
  let active = [extensionTool.name, builtinTool.name];
  const pi = {
    registerTool(tool) {
      registered.push(tool);
    },
    getAllTools() {
      return [...baseTools, ...registered.map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
        outputSchema: tool.outputSchema,
        promptGuidelines: tool.promptGuidelines,
        exposure: tool.exposure ?? "direct",
        namespace: tool.namespace,
        annotations: tool.annotations,
        sourceInfo: { source: "extension", path: "/extensions/pi-extension-codemode/index.ts" },
      }))];
    },
    getActiveTools: () => active,
    setActiveTools(names) { active = names; },
    on(event, handler) { handlers.set(event, handler); },
  };

  extensionCodemode(pi);
  handlers.get("session_start")();

  const proxy = registered.find((tool) => tool.name.startsWith("ext_example_sample_extension__sample_extension__search"));
  assert.ok(proxy, "proxy registered");
  assert.equal(proxy.exposure, "codemode");
  assert.equal(proxy.namespace.name, "ext_example_sample_extension");
  assert.equal(proxy.namespace.description, undefined, "namespace descriptions stay out of the generated prompt");
  assert.equal(proxy.namespace.instructions, undefined, "no redundant namespace instructions are generated");
  const companionProxy = registered.find((tool) => tool.name.startsWith("ext_example_sample_extension__sample_extension__list"));
  assert.ok(companionProxy);
  assert.equal(companionProxy.namespace.name, proxy.namespace.name, "tools from one extension share one namespace");
  assert.ok(active.includes(proxy.name), "proxy activated for codemode namespace discovery");

  const loadout = {
    declared: [extensionTool, companionExtensionTool, builtinTool, { name: proxy.name }, { name: companionProxy.name }],
    getExposure(name) { return name === proxy.name ? "codemode" : "direct"; },
  };
  assert.deepEqual(proxy.prepareLoadout(loadout)?.hiddenDeclarations, [
    extensionTool.name,
    companionExtensionTool.name,
    proxy.name,
    companionProxy.name,
  ]);

  const expectedResult = { content: [{ type: "text", text: "ok" }], details: {} };
  const called = [];
  const actualResult = await proxy.execute("call-1", { query: "abc" }, undefined, undefined, {
    async executeTool(name, args) {
      called.push({ name, args });
      return { result: expectedResult };
    },
  });
  assert.deepEqual(called, [{ name: extensionTool.name, args: { query: "abc" } }]);
  assert.equal(actualResult, expectedResult);

  const failedResult = await proxy.execute("call-2", { query: "bad" }, undefined, undefined, {
    async executeTool() {
      return { isError: true, result: { content: [{ type: "text", text: "failed" }], details: undefined } };
    },
  });
  assert.equal(failedResult.isError, true, "nested tool failures stay marked as errors");

  baseTools.push(lateExtensionTool);
  handlers.get("before_agent_start")();
  const lateProxy = registered.find((tool) => tool.name.startsWith("ext_late__late_extension__refresh"));
  assert.ok(lateProxy, "tools registered after startup are proxied before the next prompt");
  assert.equal(lateProxy.namespace.name, "ext_late");
  assert.ok(active.includes(lateProxy.name), "late proxy is activated");
});

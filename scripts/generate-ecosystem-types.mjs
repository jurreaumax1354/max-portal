import { readFileSync, writeFileSync } from "node:fs";

const schemaPath = new URL("../contracts/ecosystem/v1/schema.json", import.meta.url);
const outputPath = new URL("../max-core/contracts/ecosystem.generated.ts", import.meta.url);
const { $defs } = JSON.parse(readFileSync(schemaPath, "utf8"));

// Project the wire shape. Bounds, patterns and other value constraints stay in JSON Schema.
function typeOf(schema, level = 0) {
  const pad = "  ".repeat(level);
  if (schema.$ref) {
    const name = schema.$ref.match(/^#\/\$defs\/(\w+)$/)?.[1];
    if (name && Object.hasOwn($defs, name)) return name;
  } else if (Object.hasOwn(schema, "const")) {
    return JSON.stringify(schema.const);
  } else if (schema.enum) {
    return schema.enum.map(value => JSON.stringify(value)).join(" | ");
  } else if (schema.oneOf) {
    return schema.oneOf.map(value => typeOf(value, level)).join(" | ");
  } else if (schema.type === "object" && schema.properties && schema.additionalProperties === false) {
    const fields = Object.entries(schema.properties).map(([name, field]) =>
      `${pad}  ${JSON.stringify(name)}${schema.required.includes(name) ? "" : "?"}: ${typeOf(field, level + 1)};`);
    return `{\n${fields.join("\n")}\n${pad}}`;
  } else if (schema.type === "array") {
    return `Array<${typeOf(schema.items, level)}>`;
  } else if (["integer", "number", "string", "boolean", "null"].includes(schema.type)) {
    return schema.type === "integer" ? "number" : schema.type;
  }
  throw new Error(`Unsupported ecosystem schema shape: ${JSON.stringify(schema)}`);
}

const output = [
  "// Generated from contracts/ecosystem/v1/schema.json by scripts/generate-ecosystem-types.mjs.",
  "// Validate wire data against the schema before using these types.",
  'import type { Json } from "./index.js";',
  "",
  ...Object.entries($defs).filter(([name]) => name !== "Json")
    .map(([name, schema]) => `export type ${name} = ${typeOf(schema)};\n`),
].join("\n");

if (process.argv.includes("--check")) {
  if (readFileSync(outputPath, "utf8") !== output) {
    throw new Error("Ecosystem types are out of date. Run node scripts/generate-ecosystem-types.mjs.");
  }
} else {
  writeFileSync(outputPath, output);
}

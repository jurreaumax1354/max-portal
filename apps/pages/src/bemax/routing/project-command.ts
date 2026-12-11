/** Only explicit project creation with a named domain may mutate the project registry. */
export type ProjectCommand = { name: string; module: string; discoveryIdea?: string };
export function projectCommand(input:string):ProjectCommand|null {
  const discovery = input.trim().match(/^create\s+(?:a\s+)?max[- ](?:layer|media)\s+discovery\s*:\s*([\s\S]+)$/i)?.[1]?.trim();
  if (discovery) return { name: "MAX-LAYER: " + discovery.replace(/\s+/g, " ").slice(0, 139), module: "max-media", discoveryIdea: discovery };
  const match=input.trim().match(/^create\s+(?:a\s+)?max[- ](sport|sports|games|media)\s+project\s*:\s*([\s\S]+)$/i);
  if (!match) return null;
  let name=match[2]!.trim();
  if ((name.startsWith('"') && name.endsWith('"')) || (name.startsWith("“") && name.endsWith("”"))) name=name.slice(1,-1).trim();
  if (!name) return null;
  const domain=match[1]!.toLowerCase();
  return {name,module:`max-${domain === "sports" ? "sport" : domain}`};
}

// Réexécutable après une modification directe du registre, sans reconstruire
// les sprites ni les catalogues. Le registre canonique reste la source unique.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

export function buildRegistryCache(file) {
  const registry = JSON.parse(fs.readFileSync(file, "utf8"));
  const compressed = gzipSync(JSON.stringify(registry), { level: 9 });
  fs.writeFileSync(`${file}.gz`, compressed);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildRegistryCache("assets/modular/registry.json");
}

// Compiles the script of the second campaign: src/campaign/bureaucracy/ink/*.ink becomes ink/arc.json, which is all the game reads.
//   npm run ink
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Compiler, CompilerOptions, JsonFileHandler } from "inkjs/full";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/campaign/bureaucracy/ink");

/** The compiled story as text. Throws with every complaint of the compiler, warnings included. */
export function compile() {
  const files = Object.fromEntries(fs.readdirSync(DIR).filter((f) => f.endsWith(".ink")).map((f) => [f, fs.readFileSync(path.join(DIR, f), "utf8")])), complaints = [];
  const story = new Compiler(files["arc.ink"], new CompilerOptions("arc.ink", [], false, (m) => complaints.push(m), new JsonFileHandler(files))).Compile();
  if (complaints.length > 0) throw new Error(complaints.join("\n"));
  return `${story.ToJson()}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = compile();
  fs.writeFileSync(path.join(DIR, "arc.json"), text);
  console.log(`arc.json: ${text.length.toLocaleString("en")} characters`);
}

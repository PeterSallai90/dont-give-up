import { readFileSync } from "node:fs";
import { versionProblems } from "./version-check";

const problems = versionProblems(
  readFileSync("package.json", "utf8"),
  readFileSync("package-lock.json", "utf8"),
);
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("version OK");

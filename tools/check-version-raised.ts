import { execFileSync } from "node:child_process";
import { checkRaised } from "./version-check";

// npm run check:version-raised -- [head = HEAD] [base = origin/develop]
// Reads the committed package.json of both refs. It does not fetch: run git fetch origin develop.
const [head = "HEAD", base = "origin/develop"] = process.argv.slice(2);
const show = (ref: string): string =>
  execFileSync("git", ["show", `${ref}:package.json`], { encoding: "utf8", stdio: "pipe" });

const result = checkRaised(show, head, base);
if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}
console.log(result.message);

const fs = require("fs");
const { execSync } = require("child_process");

const files = execSync('git ls-files "app/admin/*/finance*"')
  .toString()
  .trim()
  .split(/\r?\n/)
  .filter(Boolean);

let fixed = 0;
for (const file of files) {
  let src = fs.readFileSync(file, "utf8");
  if (!/['"]?Credentials['"]?\s*:\s*['"]include['"]/.test(src)) continue;

  let next = src
    .replace(/headers:\s*\{\s*['"]?Credentials['"]?\s*:\s*['"]include['"]\s*,?\s*\}/g, 'credentials: "include"')
    .replace(/headers:\s*\{\s*([^}]*?),\s*['"]?Credentials['"]?\s*:\s*['"]include['"]\s*,?\s*\}/g, 'credentials: "include",\n        headers: { $1 }')
    .replace(/headers:\s*\{\s*['"]?Credentials['"]?\s*:\s*['"]include['"]\s*,\s*([^}]*?)\}/g, 'credentials: "include",\n        headers: { $1 }');

  if (next !== src) {
    fs.writeFileSync(file, next, "utf8");
    console.log("Fixed:", file);
    fixed++;
  }
}
console.log("Total files fixed:", fixed);

const fs = require('fs');

const content = fs.readFileSync('lib/ai/workforce/toolRegistry.ts', 'utf8');
const execIdx = content.indexOf('public static async executeTool');
if (execIdx !== -1) {
  const execSection = content.slice(execIdx);
  const regex = /case\s+"([^"]+)":/g;
  const cases = [];
  let m;
  while ((m = regex.exec(execSection)) !== null) {
    cases.push(m[1]);
  }
  console.log('Total tools handled in executeTool switch:', cases.length);
  console.log('Handled tools:', cases);
}


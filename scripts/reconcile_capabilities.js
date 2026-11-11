const fs = require('fs');

// 1. Reconcile Workforce Agents
const agentFile = fs.readFileSync('lib/ai/workforce/agentRegistry.ts', 'utf8');
const agentKeys = (agentFile.match(/key:\s*"([^"]+)"/g) || []).map(k => k.replace(/key:\s*"/, '').replace('"', ''));
const uniqueAgentKeys = Array.from(new Set(agentKeys));
console.log('--- WORKFORCE AGENTS ---');
console.log('Total key matches:', agentKeys.length);
console.log('Unique agent keys:', uniqueAgentKeys.length);
console.log('Agent keys:', uniqueAgentKeys);

// 2. Reconcile Workforce Tools
const toolFile = fs.readFileSync('lib/ai/workforce/toolRegistry.ts', 'utf8');
const toolNames = [];
const toolMatches = toolFile.matchAll(/name:\s*"([a-zA-Z0-9_]+)"/g);
for (const match of toolMatches) {
  toolNames.push(match[1]);
}
const uniqueToolNames = Array.from(new Set(toolNames));
console.log('\n--- WORKFORCE TOOLS ---');
console.log('Total name matches:', toolNames.length);
console.log('Unique tool names:', uniqueToolNames.length);
console.log('Tool names:', uniqueToolNames);

// 3. Reconcile Mascot Capabilities
const capFile = fs.readFileSync('lib/ai/mascot/capabilityRegistry.ts', 'utf8');
const capIds = [];
const capMatches = capFile.matchAll(/id:\s*"([a-zA-Z0-9_:]+)"/g);
for (const match of capMatches) {
  capIds.push(match[1]);
}
const uniqueCapIds = Array.from(new Set(capIds));
console.log('\n--- MASCOT CAPABILITIES ---');
console.log('Total id matches:', capIds.length);
console.log('Unique capability IDs:', uniqueCapIds.length);
console.log('Capability IDs:', uniqueCapIds);

// Module breakdown
const moduleMap = {};
const capBlocks = capFile.split('{\n    id: "').slice(1);
capBlocks.forEach(b => {
  const idMatch = b.match(/^([^"]+)"/);
  const modMatch = b.match(/module:\s*"([^"]+)"/);
  if (idMatch && modMatch) {
    const mod = modMatch[1];
    moduleMap[mod] = (moduleMap[mod] || []);
    moduleMap[mod].push(idMatch[1]);
  }
});
console.log('\n--- CAPABILITIES BY MODULE ---');
for (const [mod, list] of Object.entries(moduleMap)) {
  console.log(`${mod} (${list.length}): ${list.join(', ')}`);
}


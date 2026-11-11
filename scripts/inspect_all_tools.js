const fs = require('fs');

const content = fs.readFileSync('lib/ai/workforce/toolRegistry.ts', 'utf8');

const chunks = content.split('WorkforceToolRegistry.registerTool({');
console.log('Total registered tools:', chunks.length - 1);

const toolSummaries = [];

for (let i = 1; i < chunks.length; i++) {
  const chunk = chunks[i];
  const nameMatch = chunk.match(/name:\s*"([^"]+)"/);
  if (!nameMatch) continue;
  const name = nameMatch[1];
  
  const descMatch = chunk.match(/description:\s*"([^"]+)"/);
  const desc = descMatch ? descMatch[1] : '';

  const approvalMatch = chunk.match(/requiresApproval:\s*(true|false)/);
  const requiresApproval = approvalMatch ? approvalMatch[1] === 'true' : false;

  const levelMatch = chunk.match(/levelScope:\s*\[([^\]]+)\]/);
  const levels = levelMatch ? levelMatch[1].replace(/\s+/g, '') : '';

  const rolesMatch = chunk.match(/allowedRoles:\s*\[([^\]]+)\]/);
  const allowedRoles = rolesMatch ? rolesMatch[1].replace(/\s+/g, '') : 'ALL';

  // Check execute body
  const execIdx = chunk.indexOf('execute:');
  const execBody = execIdx !== -1 ? chunk.slice(execIdx) : '';

  const usesPrisma = execBody.includes('prisma.');
  const usesFetch = execBody.includes('fetch(');
  const callsService = execBody.includes('Service.') || execBody.includes('Manager.') || execBody.includes('Adapter.') || execBody.includes('emailQueue') || execBody.includes('sendWhatsApp');
  
  // Categorize implementation status
  let status = 'REGISTERED';
  if (execIdx !== -1) {
    status = 'IMPLEMENTED';
    if (usesPrisma || usesFetch || callsService) {
      status = 'INTEGRATED';
    }
  }

  // Find Prisma models accessed
  const prismaModels = [];
  const pMatches = execBody.matchAll(/prisma\.([a-zA-Z0-9]+)\./g);
  for (const pm of pMatches) {
    if (!prismaModels.includes(pm[1])) prismaModels.push(pm[1]);
  }

  toolSummaries.push({
    index: i,
    name,
    requiresApproval,
    levels,
    allowedRoles,
    models: prismaModels.join(','),
    usesFetch,
    callsService,
    status,
    desc: desc.slice(0, 50),
  });
}

console.log('--- WORKFORCE TOOLS MATURITY INVENTORY ---');
console.table(toolSummaries);

fs.writeFileSync('scripts/tool_inventory.json', JSON.stringify(toolSummaries, null, 2));
console.log('Saved to scripts/tool_inventory.json');

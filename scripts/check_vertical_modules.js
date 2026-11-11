const fs = require('fs');
const content = fs.readFileSync('lib/ai/mascot/capabilityRegistry.ts', 'utf8');
const regex = /id:\s*"([^"]+)",\s*module:\s*"([^"]+)"/g;
let m;
const list = [];
while ((m = regex.exec(content)) !== null) {
  list.push({ id: m[1], module: m[2] });
}
console.log(list.filter(item => 
  item.id.includes('restaurant') || 
  item.id.includes('booking') || 
  item.id.includes('education') || 
  item.id.includes('clinic') || 
  item.id.includes('property')
));


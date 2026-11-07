const fs = require('fs');
const path = require('path');

const adminSlugDir = path.resolve('c:/Users/Brenden/Desktop/SalesForce/SalesMan/app/admin/[slug]');
const dirs = fs.readdirSync(adminSlugDir).filter(f => fs.statSync(path.join(adminSlugDir, f)).isDirectory());
console.log('Total routes in app/admin/[slug]:', dirs.length);
console.log(dirs.sort().join('\n'));

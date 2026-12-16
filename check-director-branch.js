const fs = require('fs');
const vm = require('vm');
const html = fs.readFileSync('director.html', 'utf8');
const re = /<script\b(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
let match, count = 0, errors = 0;
while ((match = re.exec(html))) {
  if (/application\/ld\+json/i.test(match[1])) continue;
  count++;
  try { new vm.Script(match[2], { filename: 'director-inline-' + count + '.js' }); console.log('OK inline script', count); }
  catch (error) { errors++; console.error('ERROR inline script', count, error.stack); }
}
const rules = JSON.parse(fs.readFileSync('database.rules.json', 'utf8'));
console.log('Inline scripts checked:', count, '| Syntax errors:', errors);
console.log('Rule collections:', Object.keys(rules.rules).length);
console.log('Director direct profile rule:', rules.rules.directors && rules.rules.directors['$uid'] && rules.rules.directors['$uid']['.read']);
if (errors) process.exit(1);

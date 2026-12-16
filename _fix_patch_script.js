const fs=require('fs');
const p='C:/Users/graph/Documents/directeur portaille/_patch_student_filter.js';
let a=fs.readFileSync(p,'utf8').split(/\r?\n/);
const i=a.findIndex(x=>x.startsWith('const old ='));
const j=a.findIndex(x=>x.startsWith('fs.writeFileSync(path, s'));
if(i<0||j<0) throw new Error('patch tail not found');
a.splice(i,j-i,
"const old = \"        const classFilter = document.getElementById('classFilter').value;\";",
"const neu = \"        const classSelect = document.getElementById('classFilter');\\\\n        const classFilter = classSelect?.value || '';\\\\n        const selectedClassName = classSelect?.selectedOptions?.[0]?.dataset?.className || classFilter;\";",
"if (!s.includes(old)) throw new Error('Cannot locate class selection');",
"s = s.replace(old, neu);",
"if (!s.includes('          const selected = normList(classFilter);')) throw new Error('Cannot locate registration comparison');",
"s = s.replace('          const selected = normList(classFilter);', '          const selected = normList(selectedClassName);');"
);
fs.writeFileSync(p,a.join(String.fromCharCode(10)));
console.log('PATCH_SCRIPT_FIXED');

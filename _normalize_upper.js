const fs=require('fs');
for(const f of ['secretary.html','bulletin_primaire.html','primary-tests.js']){let s=fs.readFileSync(f,'utf8');s=s.replace(/\uFFFD\?"/g,"'-'");s=s.replace(/\r?\n/g,'\r\n');fs.writeFileSync(f,s,'utf8');}
let b=fs.readFileSync('bulletin_primaire.html','utf8');if(b.includes('\uFFFD'))throw Error('Replacement character remains in bulletin');fs.writeFileSync('bulletin_primaire.html',b,'utf8');console.log('Normalized line endings and removed replacement placeholders.');

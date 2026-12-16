const fs=require('fs');
const p=String.raw`C:\\Users\\hp-14dq1037wm\\Documents\\directeur portaille\\bulletin_primaire.html`;
let s=fs.readFileSync(p,'utf8');
let start=s.indexOf('async function transferMyClassStudent(studentId){');
let end=s.indexOf('// ===== PROFILE =====',start);
if(start<0||end<0)throw Error('transfer function target missing');
const transfer=String.raw`async function transferMyClassStudent(studentId){
  const student=filteredStudents.find(s=>String(s._id||s.id)===String(studentId));
  if(!student)return toast('Élève introuvable.','error');
  const oldBranch=String(student.branch||student.branche||student.branchName||primaryBranchFor(student)||'').trim();
  const oldClass=String(student.classe||student.class||student.classes||'').trim();
  const branches=['Kacyiru','Gisozi','Kimisagara'];
  const branchInput=prompt('Branche de destination ('+branches.join(' / ')+') :',oldBranch||branches[0]);
  if(branchInput===null)return;
  const newBranch=branches.find(x=>x.toLowerCase()===branchInput.trim().toLowerCase());
  if(!newBranch)return toast('Branche de destination invalide.','error');
  let classRows=[];
  try{
    const snap=await db.ref('classes').once('value');
    if(snap.exists())snap.forEach(c=>classRows.push({id:c.key,...(c.val()||{})}));
  }catch(e){console.warn('Classes node indisponible; fallback sur les classes chargées.',e);}
  let options=classRows.filter(c=>{
    const br=String(c.branch||c.branche||c.branchName||c.schoolBranch||'').trim().toLowerCase();
    return br===newBranch.toLowerCase();
  }).map(c=>String(c.name||c.className||c.class||c.classe||c.id||'').trim()).filter(Boolean);
  if(!options.length){
    options=[...new Set((filteredStudents||[]).filter(s=>String(s.branch||s.branche||s.branchName||primaryBranchFor(s)||'').trim().toLowerCase()===newBranch.toLowerCase()).map(s=>String(s.classe||s.class||s.classes||'').trim()).filter(Boolean))];
  }
  options=[...new Set(options)].sort((a,b)=>a.localeCompare(b,'fr'));
  const target=prompt('Classe de destination pour '+getStudentName(student)+':'+(options.length?'\\\\nClasses disponibles : '+options.join(', '):'\\\\nSaisissez la classe de destination :'),newBranch===oldBranch?oldClass:'');
  if(target===null)return;
  const newClass=options.find(x=>x.toLowerCase()===target.trim().toLowerCase())||(options.length?null:target.trim());
  if(!newClass)return toast('Choisissez une classe de la branche '+newBranch+'.','error');
  if(!newClass||newClass===oldClass&&newBranch===oldBranch)return toast('Choisissez une classe différente de la classe actuelle.','info');
  const year=prompt('Année académique :',student.academicYear||student.anneeAcademique||primaryYear());
  if(year===null||!year.trim())return;
  const reason=prompt('Motif du transfert :','Transfert de classe')||'';
  if(!confirm('Confirmer le transfert de '+getStudentName(student)+' ?\\\\n'+oldClass+' ('+oldBranch+') → '+newClass+' ('+newBranch+')\\\\nAnnée : '+year))return;
  const now=new Date().toISOString(),updates={};
  ['classe','class','classes'].forEach(k=>updates['students/'+studentId+'/'+k]=newClass);
  ['branch','branche'].forEach(k=>updates['students/'+studentId+'/'+k]=newBranch);
  ['academicYear','anneeAcademique'].forEach(k=>updates['students/'+studentId+'/'+k]=year.trim());
  const history=Array.isArray(student.transferHistory)?student.transferHistory:[];
  updates['students/'+studentId+'/transferHistory']=history.concat([{from:{branch:oldBranch,class:oldClass,academicYear:student.academicYear||student.anneeAcademique||''},to:{branch:newBranch,class:newClass,academicYear:year.trim()},reason,date:now,by:auth.currentUser?.email||auth.currentUser?.uid||''}]);
  const ref=db.ref('studentTransfers').push();
  updates['studentTransfers/'+ref.key]={studentId,studentName:getStudentName(student),fromBranch:oldBranch,fromClass:oldClass,toBranch:newBranch,toClass:newClass,academicYear:year.trim(),reason,transferredAt:now,transferredBy:auth.currentUser?.uid||''};
  try{
    await db.ref().update(updates);
    toast('Transfert effectué : '+oldClass+' → '+newClass+'.','success');
    await loadStudents();await loadMyClassView();
  }catch(error){console.error(error);toast('Erreur pendant le transfert : '+(error.message||error),'error');}
}

`;
s=s.slice(0,start)+transfer+s.slice(end);
start=s.indexOf('function exportMyClassPDF(){'); if(start<0)start=s.indexOf('// ===== PROFILE =====');
end=s.indexOf('// ===== PROFILE =====',start);
const pdf=String.raw`function exportMyClassPDF(){
  const q=(document.getElementById('myclass-search')?.value||'').trim().toLowerCase();
  const cls=(document.getElementById('myclass-class-filter')?.value||'').trim().toLowerCase();
  const rows=(filteredStudents||[]).filter(s=>{const name=getStudentName(s).toLowerCase(),sc=String(s.classe||s.class||s.classes||'').trim().toLowerCase();return (!q||name.includes(q))&&(!cls||sc===cls);});
  if(!rows.length)return toast('Aucun élève à exporter.','error');
  const hidden=new Set(['_id','id','transferHistory','createdAt','updatedAt','updatedBy','sdmsCodeUpdatedAt','sdmsCodeUpdatedBy']);
  const keys=[...new Set(rows.flatMap(s=>Object.keys(s||{})))].filter(k=>!hidden.has(k)&&!k.startsWith('_')).sort((a,b)=>{
    const priority=['name','firstName','lastName','sdmsCode','sdms_code','branch','branche','classe','class','classes','gender','dateOfBirth','birthDate','parentName','parent','phone','phoneParent','email','address','adresse','academicYear'];
    const ai=priority.indexOf(a),bi=priority.indexOf(b);return (ai<0?999:ai)-(bi<0?999:bi)||a.localeCompare(b);
  });
  const label=k=>({name:'Nom complet',firstName:'Prénom',lastName:'Nom',sdmsCode:'Code SDMS',sdms_code:'Code SDMS (ancien)',branch:'Branche',branche:'Branche',classe:'Classe',class:'Classe',classes:'Classes',gender:'Sexe',dateOfBirth:'Date de naissance',birthDate:'Date de naissance',parentName:'Parent / tuteur',parent:'Parent',phone:'Téléphone',phoneParent:'Téléphone parent',email:'E-mail',address:'Adresse',adresse:'Adresse',academicYear:'Année scolaire',anneeAcademique:'Année académique'}[k]||k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()));
  const value=v=>{if(v===null||v===undefined||v==='')return '—';if(typeof v==='object')return JSON.stringify(v);return String(v);};
  const esc=v=>escapeHtml(value(v));
  const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Liste complète des élèves - Eden Family School</title><style>body{font-family:Arial,sans-serif;color:#111;padding:22px}h1{font-size:20px;margin:0 0 5px}p{margin:0 0 18px;color:#555;font-size:12px}table{width:100%;border-collapse:collapse;font-size:9px}th,td{border:1px solid #999;padding:5px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#e8edf3}tr{page-break-inside:avoid}@media print{body{padding:0}@page{size:landscape;margin:10mm}}</style></head><body><h1>Eden Family School — Informations complètes des élèves</h1><p>'+rows.length+' élève(s) · Export du '+new Date().toLocaleDateString('fr-FR')+'</p><table><thead><tr>'+keys.map(k=>'<th>'+escapeHtml(label(k))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(s=>'<tr>'+keys.map(k=>'<td>'+esc(s[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table><script>window.onload=()=>setTimeout(()=>window.print(),300)<\\\\/script></body></html>';
  const win=window.open('','_blank');if(!win)return toast('Autorisez les fenêtres pop-up pour exporter le PDF.','error');
  win.document.open();win.document.write(html);win.document.close();
}

`;
if(start<0||end<0)throw Error('PDF function target missing');
s=s.slice(0,start)+pdf+s.slice(end);
fs.writeFileSync(p,s,'utf8');
console.log('Transfer and complete PDF export updated');

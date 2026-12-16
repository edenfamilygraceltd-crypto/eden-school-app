from pathlib import Path
p=Path(r"C:\Users\hp-14dq1037wm\Documents\directeur portaille\bulletin_primaire.html")
s=p.read_text(encoding="utf-8")

# Replace the student row renderer with compact, visible controls.
start=s.index("  tbody.innerHTML=rows.map(s=>{", s.index("function renderMyClass(){"))
end=s.index("  document.getElementById('myclass-count')", start)
new="""  tbody.innerHTML=rows.map(s=>{
    const id=String(s._id||s.id||''),sdms=s.sdmsCode||s.sdms_code||'',gender=String(s.gender||'').toUpperCase()==='M'?'Garçon':String(s.gender||'').toUpperCase()==='F'?'Fille':'—';
    return '<tr>'+
      '<td>'+escapeHtml(getStudentName(s))+'</td>'+
      '<td>'+escapeHtml(s.classe||s.class||s.classes||'')+'</td>'+
      '<td>'+gender+'</td>'+
      '<td>'+escapeHtml(s.parentName||s.parent||'—')+'<br><small>'+escapeHtml(s.phone||s.phoneParent||'—')+'</small></td>'+
      '<td><div class="myclass-sdms-cell"><span class="myclass-sdms-value">'+(sdms?escapeHtml(sdms):'<em>Non renseigné</em>')+'</span><button type="button" class="myclass-icon-btn edit" onclick="editMyClassStudent(\\\\''+escapeJs(id)+'\\\\')" title="Modifier les informations et le SDMS"><i class="fa-solid fa-pen"></i></button></div></td>'+
      '<td><div class="myclass-actions"><button type="button" class="myclass-action-btn transfer" onclick="transferMyClassStudent(\\\\''+escapeJs(id)+'\\\\')"><i class="fa-solid fa-right-left"></i><span>Transférer</span></button><button type="button" class="myclass-icon-btn bulletin" onclick="selectMyClassStudent(\\\\''+escapeJs(id)+'\\\\')" title="Créer le bulletin"><i class="fa-solid fa-file-lines"></i></button></div></td>'+
      '</tr>';
  }).join('');
"""
s=s[:start]+new+s[end:]

# Replace inline SDMS saver with a single edit action for the student's full profile and SDMS code.
start=s.index("async function saveMyClassSdms(studentId){")
end=s.index("function selectMyClassStudent(studentId){", start)
new="""async function editMyClassStudent(studentId){
  const student=filteredStudents.find(s=>String(s._id||s.id)===String(studentId));
  if(!student)return toast('Élève introuvable.','error');
  const ask=(label,current)=>prompt(label,current==null?'':String(current));
  const name=ask('Nom complet de l’élève :',getStudentName(student));if(name===null)return;
  const sdms=ask('Code SDMS :',student.sdmsCode||student.sdms_code||'');if(sdms===null)return;
  const parent=ask('Nom du parent / tuteur :',student.parentName||student.parent||'');if(parent===null)return;
  const phone=ask('Téléphone du parent :',student.phone||student.phoneParent||'');if(phone===null)return;
  const gender=ask('Sexe (M ou F) :',student.gender||'');if(gender===null)return;
  const address=ask('Adresse :',student.address||student.adresse||'');if(address===null)return;
  const email=ask('E-mail :',student.email||'');if(email===null)return;
  const parts=name.trim().split(/\\\\s+/), first=parts.shift()||'', last=parts.join(' ');
  const updates={
    name:name.trim(),firstName:first,lastName:last,
    sdmsCode:sdms.trim(),sdms_code:sdms.trim(),
    parentName:parent.trim(),parent:parent.trim(),
    phone:phone.trim(),phoneParent:phone.trim(),
    gender:gender.trim().toUpperCase(),
    address:address.trim(),adresse:address.trim(),email:email.trim(),
    updatedAt:new Date().toISOString(),updatedBy:auth.currentUser?.uid||''
  };
  try{
    await db.ref('students/'+studentId).update(updates);
    Object.assign(student,updates);
    renderMyClass();
    toast('Informations de l’élève et SDMS mis à jour.','success');
  }catch(error){console.error(error);toast('Erreur de mise à jour : '+(error.message||error),'error');}
}
"""
s=s[:start]+new+s[end:]

# Add PDF export button beside refresh.
needle='<button class="btn btn-ghost" onclick="loadStudents().then(loadMyClassView)">'
if needle not in s: raise SystemExit("Refresh button not found")
s=s.replace(needle,'<button class="btn myclass-export-btn" type="button" onclick="exportMyClassPDF()"><i class="fa-solid fa-file-pdf"></i> Exporter PDF</button>'+needle,1)

# Add print/export function before profile section.
needle="// ===== PROFILE ====="
pdf="""function exportMyClassPDF(){
  const q=(document.getElementById('myclass-search')?.value||'').trim().toLowerCase();
  const cls=(document.getElementById('myclass-class-filter')?.value||'').trim().toLowerCase();
  const rows=(filteredStudents||[]).filter(s=>{
    const name=getStudentName(s).toLowerCase(),sc=String(s.classe||s.class||s.classes||'').trim().toLowerCase();
    return (!q||name.includes(q))&&(!cls||sc===cls);
  });
  if(!rows.length)return toast('Aucun élève à exporter.','error');
  const fields=[
    ['Nom complet',s=>getStudentName(s)],['Code SDMS',s=>s.sdmsCode||s.sdms_code],
    ['Branche',s=>s.branch||s.branche||s.branchName],['Classe',s=>s.classe||s.class||s.classes],
    ['Sexe',s=>s.gender],['Date de naissance',s=>s.dateOfBirth||s.birthDate||s.dob],
    ['Parent / tuteur',s=>s.parentName||s.parent],['Téléphone',s=>s.phone||s.phoneParent],
    ['E-mail',s=>s.email],['Adresse',s=>s.address||s.adresse],
    ['Année scolaire',s=>s.academicYear||s.anneeAcademique]
  ];
  const esc=v=>escapeHtml(v==null||v===''?'—':String(v));
  const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Liste des élèves - Eden Family School</title><style>'+
    'body{font-family:Arial,sans-serif;color:#111;padding:22px}h1{font-size:20px;margin:0 0 5px}p{margin:0 0 18px;color:#555;font-size:12px}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #999;padding:6px;text-align:left;vertical-align:top}th{background:#e8edf3}tr{page-break-inside:avoid}@media print{body{padding:0}@page{size:landscape;margin:12mm}}</style></head><body>'+
    '<h1>Eden Family School — Liste des élèves</h1><p>'+rows.length+' élève(s) · Export du '+new Date().toLocaleDateString('fr-FR')+'</p><table><thead><tr>'+fields.map(f=>'<th>'+esc(f[0])+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(s=>'<tr>'+fields.map(f=>'<td>'+esc(f[1](s))+'</td>').join('')+'</tr>').join('')+
    '</tbody></table><script>window.onload=()=>setTimeout(()=>window.print(),300)<\\/script></body></html>';
  const win=window.open('','_blank');if(!win)return toast('Autorisez les fenêtres pop-up pour exporter le PDF.','error');
  win.document.open();win.document.write(html);win.document.close();
}

"""
if needle not in s: raise SystemExit("Profile marker not found")
s=s.replace(needle,pdf+needle,1)

# Ensure the transfer and edit controls stay visible on the dark theme.
css="""
/* MY CLASS — commandes visibles et compactes */
#myclass-page .myclass-sdms-cell,#myclass-page .myclass-actions{display:flex;align-items:center;justify-content:center;gap:7px;min-width:105px}
#myclass-page .myclass-sdms-value{font-weight:700;color:#000!important;overflow-wrap:anywhere}
#myclass-page .myclass-icon-btn{display:inline-flex!important;align-items:center;justify-content:center;width:34px;height:34px;min-width:34px;border:1px solid #b98d2e;border-radius:8px;background:#f4d77d!important;color:#172033!important;cursor:pointer;padding:0;visibility:visible!important;opacity:1!important}
#myclass-page .myclass-icon-btn i{color:#172033!important}
#myclass-page .myclass-action-btn{display:inline-flex!important;align-items:center;justify-content:center;gap:6px;padding:8px 11px;border:1px solid #1d4ed8;border-radius:8px;background:#1d4ed8!important;color:#fff!important;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;visibility:visible!important;opacity:1!important}
#myclass-page .myclass-action-btn i,#myclass-page .myclass-action-btn span{color:#fff!important}
#myclass-page .myclass-export-btn{background:#0f766e!important;color:#fff!important;border:1px solid #0f766e!important}
#myclass-page .myclass-export-btn i{color:#fff!important}
#myclass-page .table-wrap{overflow-x:auto}
#myclass-page .notes-table{min-width:850px}
#myclass-page .notes-table td{color:#000!important}
@media(max-width:700px){#myclass-page .myclass-actions{gap:4px}#myclass-page .myclass-action-btn{padding:7px;font-size:10px}}
"""
marker="/* MY CLASS — textes noirs et parfaitement lisibles */"
if marker not in s: raise SystemExit("My Class CSS marker not found")
s=s.replace(marker,css+"\\n"+marker,1)

p.write_text(s,encoding="utf-8")
print("My Class updated")


/* Deliberation director - branch isolated */
(function(){
const PASS=50, REPECHAGE=40;
let state={branch:'',year:'',classes:[],index:0,students:[],reports:[],results:{},historyKey:''};
window.__directorDelibState=state;
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
const yearNow=()=>{const d=new Date(),y=d.getFullYear(),s=d.getMonth()>=7?y:y-1;return s+'-'+(s+1)};
const yearNext=y=>{const n=parseInt(String(y).split('-')[0],10);return Number.isFinite(n)?n+1+'-'+(n+2):''};
const clsOf=s=>String(s.class||s.className||s.classe||s.studentClass||'').trim();
const nameOf=s=>String(s.fullName||s.studentName||s.nomComplet||s.name||s.nom||s.first_name&&s.last_name&&[s.first_name,s.last_name].join(' ')||[s.firstName||s.prenom||s.firstname||s.givenName,s.lastName||s.nomFamille||s.lastname||s.familyName].filter(Boolean).join(' ')||'Nom non renseigné').trim();
const branchOf=s=>normalizeDirectorBranch(s.directorBranch||s.branch||s.branche);
const safe=v=>directorGradeSafeText(v==null?'':String(v));
function activeYear(){return document.getElementById('directorDelibYear')?.value||state.activeYear||yearNow()}
function normalizeYear(v){const m=String(v||'').match(/(20\d{2})\D+(20\d{2})/);return m?m[1]+'-'+m[2]:''}
function recordYear(r){return normalizeYear(r.academicYear||r.anneeAcademique||r.schoolYear||r.anneeScolaire||r.year||'')}
function yearMatches(r){return recordYear(r)===state.year}
function isPrimaryClass(c){return /^P[1-5][A-Z0-9]*$/i.test(String(c||'').replace(/[\s_-]+/g,''))}
function studentBelongsToYear(s){const y=recordYear(s);return !y||y===state.year}
function annualAverage(r){const t=String(r.trimester||r.trimestre||r.term||'').toUpperCase();if(t!=='BN')return null;const raw=r.average??r.annualPct??r.percentage??r.generalAverage??r.moyenneGenerale??r.moyenne;const n=parseFloat(String(raw??'').replace(',','.').replace('%',''));return Number.isFinite(n)?n:null}
function decision(avg){return avg==null?'A_VERIFIER':avg>=PASS?'ADMIS':avg>=REPECHAGE?'REPECHAGE':'REDOUBLE'}
function classSort(a,b){const parse=x=>{const m=String(x).toUpperCase().match(/^([NP])(\d+)([A-Z]?)$/);return m?[m[1]==='N'?0:1,Number(m[2]),m[3]]:[9,99,String(x)]};const x=parse(a),y=parse(b);return x[0]-y[0]||x[1]-y[1]||String(x[2]).localeCompare(String(y[2]))}
function nextClass(c){const i=state.classes.findIndex(x=>norm(x)===norm(c));return i>=0&&i<state.classes.length-1?state.classes[i+1]:''}
function roster(c){return state.students.filter(s=>norm(clsOf(s))===norm(c)&&studentBelongsToYear(s))}
function show(view){['directorDelibHome','directorDelibWork','directorDelibSummary'].forEach(id=>document.getElementById(id).style.display=id===view?'block':'none')}
window.loadDirectorDeliberation=async function(){
 try{
  state.branch=requireDirectorBranch();state.year=activeYear();
  document.getElementById('directorDelibBranch').textContent=directorBranchLabel();
  const ys=document.getElementById('directorDelibYear');if(!ys.options.length){const n=parseInt(yearNow().split('-')[0],10);ys.innerHTML=[n-1,n,n+1].map(y=>'<option value="'+y+'-'+(y+1)+'">'+y+'-'+(y+1)+'</option>').join('');ys.value=yearNow();ys.addEventListener('change',()=>loadDirectorDeliberation())}
  const activeYearSnap=await database.ref('schoolSettings/activeAcademicYear').once('value');
  state.activeYear=normalizeYear(activeYearSnap.val())||yearNow();
  if(!ys.dataset.initialized){if(![...ys.options].some(o=>o.value===state.activeYear))ys.add(new Option(state.activeYear,state.activeYear));ys.value=state.activeYear;ys.dataset.initialized='1';}
  state.year=activeYear();
  const [students,reports,saved]=await Promise.all([
   getDirectorStudentsData(),
   getDirectorBranchData('reports'),
   database.ref('deliberations/'+state.year+'/'+norm(state.branch)).once('value')
  ]);
  state.students=Object.entries(students||{}).map(([id,s])=>({id:String(s.id||s._id||id),...s})).filter(s=>recordBelongsToDirectorBranch(s)&&isPrimaryClass(clsOf(s))&&studentBelongsToYear(s));window.__directorDelibStudents=state.students;
  state.reports=Object.values(reports||{}).filter(r=>r&&typeof r==='object'&&(!r.reportType||String(r.reportType).toLowerCase().includes('bulletin'))&&(!r.branch&&!r.branche&&!r.directorBranch||recordBelongsToDirectorBranch(r)));
  state.results=saved.val()||{};window.__directorDelibResults=state.results;
  state.classes=[...new Set(state.students.map(clsOf).filter(isPrimaryClass))].sort(classSort);
  renderHome();
 }catch(e){console.error('Director deliberation load',e);showNotification('Délibération : '+(e.message||e),'error')}
};
function renderHome(){show('directorDelibHome');document.getElementById('directorDelibClasses').innerHTML=state.classes.map(c=>{const bucket=state.results[c]||{},done=bucket.__meta?.status==='done';return '<div class="col-md-4 col-lg-3"><div class="card-modern p-3 h-100" style="cursor:pointer" onclick="directorDelibOpenClass('+JSON.stringify(c).replace(/"/g,'&quot;')+')"><div class="d-flex justify-content-between"><strong>'+safe(c)+'</strong><span class="badge '+(done?'bg-success':'bg-warning text-dark')+'">'+(done?'Terminé':'À faire')+'</span></div><small class="text-muted">'+roster(c).length+' élève(s)</small></div></div>'}).join('')||'<div class="alert alert-info">Aucune classe dans cette branche.</div>'}
window.__directorDelibRenderHome=renderHome;
window.directorDelibOpenClass=function(c){state.index=state.classes.findIndex(x=>norm(x)===norm(c));const bucket=state.results[c]||{};const rows=roster(c);document.getElementById('directorDelibClassTitle').textContent='Délibération — '+c;document.getElementById('directorDelibProgress').textContent=(state.index+1)+' / '+state.classes.length;
 document.getElementById('directorDelibStudents').innerHTML=rows.map(s=>{const saved=bucket[s.id]||{};const report=state.reports.filter(r=>String(r.studentId||r.studentUid||r.id||'')===s.id&&yearMatches(r)&&(!r.class&&!r.classe&&!r.className||norm(r.class||r.classe||r.className)===norm(c))).sort((a,b)=>Number(b.savedAt||b.createdAt||0)-Number(a.savedAt||a.createdAt||0))[0];const avg=saved.average??(report?annualAverage(report):null);const dec=saved.decision||decision(avg);return '<tr data-student="'+safe(s.id)+'"><td><strong>'+safe(nameOf(s))+'</strong></td><td class="fw-bold">'+(avg==null?'—':Number(avg).toFixed(2)+'%')+'</td><td><select class="form-select form-select-sm director-delib-decision"><option value="A_VERIFIER">À vérifier</option><option value="ADMIS">Admis</option><option value="REPECHAGE">Repêchage</option><option value="REDOUBLE">Redouble</option></select></td><td><select class="form-select form-select-sm director-delib-repechage"><option value="EN_ATTENTE">En attente</option><option value="REUSSI">Réussi</option><option value="ECHEC">Échoué</option></select></td><td><span>'+safe(nextClass(c)||'Fin de cycle / à affecter')+'</span></td><td><input class="form-control form-control-sm director-delib-comment" value="'+safe(saved.comment||'')+'" placeholder="Commentaire"></td></tr>'}).join('')||'<tr><td colspan="6" class="text-center">Aucun élève dans cette classe pour cette année.</td></tr>';
 rows.forEach(s=>{const tr=document.querySelector('tr[data-student="'+CSS.escape(s.id)+'"]');if(!tr)return;const saved=bucket[s.id]||{};const report=state.reports.find(r=>String(r.studentId||r.studentUid||r.id||'')===s.id&&yearMatches(r)&&(!r.class&&!r.classe&&!r.className||norm(r.class||r.classe||r.className)===norm(c)));const avg=saved.average??(report?annualAverage(report):null);tr.querySelector('.director-delib-decision').value=saved.decision||decision(avg);tr.querySelector('.director-delib-repechage').value=saved.repechageResult||'EN_ATTENTE';tr.querySelector('.director-delib-repechage').style.display=tr.querySelector('.director-delib-decision').value==='REPECHAGE'?'block':'none';tr.querySelector('.director-delib-decision').addEventListener('change',e=>tr.querySelector('.director-delib-repechage').style.display=e.target.value==='REPECHAGE'?'block':'none');tr.dataset.average=avg==null?'':String(avg);});
 show('directorDelibWork')
};
window.directorDelibStart=function(){if(!state.classes.length)return showNotification('Aucune classe disponible.','warning');const first=state.classes.find(c=>state.results[c]?.__meta?.status!=='done')||state.classes[0];directorDelibOpenClass(first)};
window.directorDelibHome=function(){renderHome()};
window.directorDelibSaveClass=async function(){const c=(document.getElementById("directorDelibClassTitle")?.textContent||"").replace(/^Délibération\s*[—-]\s*/,"").trim(),bucket={};document.querySelectorAll('#directorDelibStudents tr[data-student]').forEach(tr=>{const id=tr.dataset.student;bucket[id]={average:tr.dataset.average===''?null:Number(tr.dataset.average),decision:tr.querySelector('.director-delib-decision').value,repechageResult:tr.querySelector('.director-delib-repechage').value,comment:tr.querySelector('.director-delib-comment').value,studentName:tr.querySelector('strong')?.textContent||''}});bucket.__meta={status:'done',savedAt:Date.now(),savedBy:currentUser?.uid||'',branch:state.branch,year:state.year};try{await database.ref('deliberations/'+state.year+'/'+norm(state.branch)+'/'+c).set(bucket);state.results[c]=bucket;showNotification('Délibération de '+c+' enregistrée.','success');renderHome();}catch(e){showNotification('Enregistrement impossible : '+e.message,'error')}};
window.directorDelibApply=async function(){const changes={},before={};let promoted=0,held=0;for(const c of state.classes){const bucket=state.results[c]||{};for(const [sid,d] of Object.entries(bucket)){if(sid==='__meta')continue;const s=state.students.find(x=>x.id===sid);if(!s||!recordBelongsToDirectorBranch(s))continue;const avg=Number(d.average);if(!Number.isFinite(avg))continue;const admitted=d.decision==='ADMIS'||(d.decision==='REPECHAGE'&&d.repechageResult==='REUSSI');const dest=admitted?nextClass(c):c;if(admitted&&!dest)continue;const fields=['class','className','classe','studentClass','academicYear','anneeAcademique','schoolYear','branch','branche'];fields.forEach(f=>{before['students/'+sid+'/'+f]=s[f]===undefined?null:s[f]});const y=yearNext(state.year);['class','className','classe','studentClass'].forEach(f=>changes['students/'+sid+'/'+f]=dest);['academicYear','anneeAcademique','schoolYear'].forEach(f=>changes['students/'+sid+'/'+f]=y);changes['students/'+sid+'/branch']=state.branch;changes['students/'+sid+'/branche']=state.branch;changes['students/'+sid+'/promotionStatus']=admitted?'PROMOTED':d.decision==='REDOUBLE'?'REDOUBLE':'PENDING_REVIEW';changes['students/'+sid+'/lastPromotion']={fromClass:c,toClass:dest,fromAcademicYear:state.year,toAcademicYear:y,decision:d.decision,average:d.average,at:Date.now()};if(admitted)promoted++;else held++;}}
 if(!Object.keys(changes).length)return showNotification('Aucune promotion valide à appliquer. Vérifiez les moyennes et décisions.','warning');
 if(!confirm('Appliquer '+promoted+' promotion(s) et '+held+' maintien(s) pour la branche '+directorBranchLabel()+' ? Une sauvegarde permettra d’annuler.'))return;
 const key=norm(state.branch),hist=database.ref('deliberationHistory/'+state.year+'/'+key).push();try{await hist.set({type:'DIRECTOR_PROMOTION_APPLICATION',status:'active',createdAt:Date.now(),branch:state.branch,year:state.year,before,after:changes});await database.ref().update(changes);showNotification('Délibération appliquée : '+promoted+' promotion(s).','success');await loadDirectorDeliberation()}catch(e){showNotification('Application impossible : '+e.message,'error')}
};
window.directorDelibUndo=async function(){const key=norm(state.branch);const snap=await database.ref('deliberationHistory/'+state.year+'/'+key).once('value');let found=null;snap.forEach(ch=>{const v=ch.val()||{};if(v.type==='DIRECTOR_PROMOTION_APPLICATION'&&v.status==='active'&&(!found||v.createdAt>found.createdAt))found={id:ch.key,...v}});if(!found)return showNotification('Aucune application à annuler.','info');if(!confirm('Restaurer les champs des élèves avant la dernière application ?'))return;try{await database.ref().update(found.before||{});await database.ref('deliberationHistory/'+state.year+'/'+key+'/'+found.id+'/status').set('undone');showNotification('Dernière application annulée.','success');await loadDirectorDeliberation()}catch(e){showNotification('Annulation impossible : '+e.message,'error')}};
})();

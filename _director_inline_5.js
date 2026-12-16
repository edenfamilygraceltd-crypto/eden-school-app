
/* Correctifs délibération primaire : catégories, transfert contrôlé et isolation P1-P5 */
(function(){
 const state=window.__directorDelibState;
 const clsOf=s=>String(s.class||s.className||s.classe||s.studentClass||'').trim();
 const yearNext=y=>{const n=parseInt(String(y).split('-')[0],10);return Number.isFinite(n)?n+1+'-'+(n+2):''};
 const renderHome=()=>window.__directorDelibRenderHome&&window.__directorDelibRenderHome();
 const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
 const isPrimary=c=>/^P[1-5][A-Z0-9]*$/i.test(String(c||'').replace(/[\s_-]+/g,'').trim());
 const category=d=>d==='EXCLU'?'EXCLUS':d==='ADMIS'||d==='REPECHAGE'?'PROMUS':d==='REDOUBLE'?'REDOUBLANTS':'EN ATTENTE';
 const originalLoad=window.loadDirectorDeliberation;
 window.loadDirectorDeliberation=async function(){
   await originalLoad();
   state.students=state.students.filter(s=>isPrimary(clsOf(s)));
   state.classes=state.classes.filter(isPrimary);
   window.__directorDelibStudents=state.students;
   state.reports=state.reports.filter(r=>isPrimary(r.class||r.classe||r.className));
   renderHome();
 };
 const nextPrimaryClass=c=>{
   const m=String(c||'').trim().toUpperCase().match(/^P([1-4])([A-Z]?)$/);
   if(!m)return '';
   const wanted='P'+(Number(m[1])+1)+m[2];
   if(state.classes.some(x=>norm(x)===norm(wanted)))return state.classes.find(x=>norm(x)===norm(wanted));
   const candidates=state.classes.filter(x=>new RegExp('^P'+(Number(m[1])+1)+'[A-Z]?$','i').test(x));
   return candidates.length===1?candidates[0]:'';
 };
 const originalOpen=window.directorDelibOpenClass;
 window.directorDelibOpenClass=async function(c){
   if(!isPrimary(c))return showNotification('Cette délibération concerne uniquement les classes primaires P1 à P5.','warning');
   await originalOpen(c);
   const tbody=document.getElementById('directorDelibStudents');
   if(!tbody)return;
   let controls=document.getElementById('directorDelibCategoryPanel');
   if(!controls){
     controls=document.createElement('div');controls.id='directorDelibCategoryPanel';controls.className='card-modern p-3 mb-3';
     controls.innerHTML='<div class="d-flex flex-wrap align-items-center justify-content-between gap-2"><div id="directorDelibCategoryCounts" class="d-flex flex-wrap gap-2"></div><label class="d-flex align-items-center gap-2 mb-0"><span>Afficher :</span><select id="directorDelibCategoryFilter" class="form-select form-select-sm" style="width:auto"><option value="TOUS">Toutes les catégories</option><option value="PROMUS">Promus</option><option value="REDOUBLANTS">Redoublants</option><option value="EXCLUS">Exclus</option><option value="EN ATTENTE">En attente</option></select></label></div>';
     document.getElementById('directorDelibWork').insertBefore(controls,document.getElementById('directorDelibWork').querySelector('.table-responsive'));
   }
   const update=()=>{
     const rows=[...tbody.querySelectorAll('tr[data-student]')],counts={'PROMUS':0,'REDOUBLANTS':0,'EXCLUS':0,'EN ATTENTE':0};
     rows.forEach(tr=>{const dec=tr.querySelector('.director-delib-decision')?.value||'A_VERIFIER';const cat=category(dec);counts[cat]++;tr.dataset.category=cat;});
     document.getElementById('directorDelibCategoryCounts').innerHTML=Object.entries(counts).map(([k,v])=>'<span class="badge '+(k==='EXCLUS'?'bg-danger':k==='PROMUS'?'bg-success':k==='REDOUBLANTS'?'bg-warning text-dark':'bg-secondary')+'">'+k+': '+v+'</span>').join('');
     const filter=document.getElementById('directorDelibCategoryFilter')?.value||'TOUS';
     rows.forEach(tr=>tr.style.display=filter==='TOUS'||tr.dataset.category===filter?'':'none');
   };
   tbody.querySelectorAll('.director-delib-decision').forEach(sel=>{
     if(![...sel.options].some(o=>o.value==='EXCLU')){const opt=document.createElement('option');opt.value='EXCLU';opt.textContent='Exclu(e)';sel.appendChild(opt);}
     const savedDecision=state.results[c]?.[sel.closest('tr')?.dataset.student]?.decision;
     if(savedDecision==='EXCLU')sel.value='EXCLU';
     sel.addEventListener('change',update);
   });
   const filter=document.getElementById('directorDelibCategoryFilter');
   if(filter){filter.onchange=update;}
   update();
 };
 const originalSave=window.directorDelibSaveClass;
 window.directorDelibSaveClass=async function(){
   if(!state.classes.some(c=>norm(c)===norm((document.getElementById('directorDelibClassTitle')?.textContent||'').replace(/^Délibération\s*[—-]\s*/,''))))return showNotification('Classe primaire non reconnue.','error');
   await originalSave();
 };
 window.directorDelibApply=async function(){
   const changes={},before={};let promoted=0,redoubled=0,excluded=0,pending=0;
   const year=state.year,key=norm(state.branch),nextYear=yearNext(year);
   for(const c of state.classes){
     const bucket=state.results[c]||{};
     for(const [sid,d] of Object.entries(bucket)){
       if(sid==='__meta')continue;
       const s=state.students.find(x=>String(x.id)===String(sid));
       if(!s||!recordBelongsToDirectorBranch(s)||!isPrimary(clsOf(s)))continue;
       const decision=d.decision||'A_VERIFIER';
       if(!['ADMIS','REPECHAGE','REDOUBLE','EXCLU','A_VERIFIER'].includes(decision))continue;
       if(decision==='REPECHAGE'&&d.repechageResult==='EN_ATTENTE')continue;
       const admitted=decision==='ADMIS'||(decision==='REPECHAGE'&&d.repechageResult==='REUSSI');
       const dest=admitted?nextPrimaryClass(c):c;
       if(admitted&&!dest){pending++;continue;}
       if(admitted&&!Number.isFinite(Number(d.average))){pending++;continue;}
       const fields=['class','className','classe','studentClass','academicYear','anneeAcademique','schoolYear','branch','branche','promotionStatus','lastPromotion'];
       fields.forEach(f=>before['students/'+sid+'/'+f]=s[f]===undefined?null:s[f]);
       ['class','className','classe','studentClass'].forEach(f=>changes['students/'+sid+'/'+f]=dest);
       ['academicYear','anneeAcademique','schoolYear'].forEach(f=>changes['students/'+sid+'/'+f]=nextYear);
       changes['students/'+sid+'/branch']=state.branch;changes['students/'+sid+'/branche']=state.branch;
       const status=admitted?'PROMOTED':decision==='REDOUBLE'?'REDOUBLE':decision==='EXCLU'?'EXCLUDED':'PENDING_REVIEW';
       changes['students/'+sid+'/promotionStatus']=status;
       changes['students/'+sid+'/lastPromotion']={fromClass:c,toClass:dest,fromAcademicYear:year,toAcademicYear:nextYear,decision,repechageResult:d.repechageResult||'',average:d.average??null,at:Date.now()};
       if(admitted)promoted++;else if(decision==='REDOUBLE')redoubled++;else if(decision==='EXCLU')excluded++;else pending++;
     }
   }
   if(!Object.keys(changes).length)return showNotification('Aucune décision primaire applicable. Vérifiez les décisions et les classes P1 à P5.','warning');
   if(!confirm('Appliquer la délibération primaire de '+directorBranchLabel()+' ?\nPromus : '+promoted+'\nRedoublants : '+redoubled+'\nExclus maintenus : '+excluded+'\nEn attente maintenus : '+pending+'\nLes anciens bulletins seront conservés.'))return;
   const hist=database.ref('deliberationHistory/'+year+'/'+key).push();
   try{
     await hist.set({type:'DIRECTOR_PROMOTION_APPLICATION',status:'active',createdAt:Date.now(),branch:state.branch,year,before,after:changes,counts:{promoted,redoubled,excluded,pending}});
     await database.ref().update(changes);
     showNotification('Délibération appliquée : '+promoted+' promu(s), '+redoubled+' redoublant(s), '+excluded+' exclu(s), '+pending+' en attente.','success');
     await loadDirectorDeliberation();
   }catch(e){showNotification('Application impossible : '+e.message,'error')}
 };
})();

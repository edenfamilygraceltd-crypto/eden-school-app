
/* Deliberation: calcul depuis les vrais tests TJ et leurs barèmes de cotation */
(function(){
 const subjects=[
  {name:"Pre-mathématique",subs:["Pré-calcul","Formes géométriques"]},
  {name:"Français",subs:["Pré-lecture","Pré-écriture"]},
  {name:"Étude du milieu",subs:["Observation","D.E. du Milieu"]},
  {name:"Français langage",subs:["Expression orale","Histoire"]},
  {name:"Art& Culture",subs:["Dessin","Coloriage","Peinture","Découpage","Déchiquetage","Modelage","Pliage","Récitation","Bricolage et construction","Chant"]},
  {name:"Activité Physique et Motrice",subs:["Exercices physiques","Jeux collectifs"]}
 ];
 const key=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
 const scoreOf=v=>Number(v&&typeof v==="object"?v.score:v);
 const getEntry=(entries,id)=>entries&&((entries[id])||(entries[String(id)]))||{};
 async function getStudentTestSummary(student,cls,year,branch){
  const trimesterRows=[];
  for(const tri of ["1","2","3"]){
   const subjectRows=[];
   for(const subject of subjects){
    const path="cotations/"+key(branch)+"_"+key(cls)+"_"+key(subject.name)+"_"+key(year)+"_T"+tri+"_TJ";
    let snapshot;
    try{snapshot=await database.ref(path).once("value")}catch(err){console.warn("Cotation non accessible",path,err);continue}
    if(!snapshot.exists())continue;
    const tests=[];
    snapshot.forEach(child=>{
     const rec=child.val()||{}, studentEntries=getEntry(rec.entries,student.id);
     if(!Object.keys(studentEntries).length)return;
     const cfg=rec.exerciseConfig||{};
     let earned=0,possible=0,found=0;
     subject.subs.forEach(sub=>{
      const k=key(sub),entry=studentEntries[k]??studentEntries[sub];
      let max=Number(cfg[k]??cfg[sub]);
      if(!Number.isFinite(max)||max<=0)max=(sub==="Bricolage et construction"?10:100/subject.subs.length);
      if(entry===undefined||entry===null||entry.score===""&&typeof entry==="object")return;
      const score=scoreOf(entry);if(!Number.isFinite(score))return;
      earned+=Math.max(0,Math.min(score,max));possible+=max;found++;
     });
     if(found&&possible>0)tests.push({label:rec.label||child.key,earned,possible,pct:earned/possible*100});
    });
    if(tests.length){
     const subjectPct=tests.reduce((sum,t)=>sum+t.pct,0)/tests.length;
     subjectRows.push({subject:subject.name,tests,average:subjectPct});
    }
   }
   if(subjectRows.length){
    const avg=subjectRows.reduce((sum,s)=>sum+s.average,0)/subjectRows.length;
    trimesterRows.push({trimester:tri,average:avg,subjects:subjectRows});
   }
  }
  const annual=trimesterRows.length?trimesterRows.reduce((sum,t)=>sum+t.average,0)/trimesterRows.length:null;
  return {annual,trimesterRows};
 }
 const oldOpen=window.directorDelibOpenClass;
 window.directorDelibOpenClass=async function(c){
  await oldOpen(c);
  const table=document.getElementById("directorDelibStudents");
  if(!table)return;
  const rows=[...table.querySelectorAll("tr[data-student]")];
  const branch=requireDirectorBranch(),year=document.getElementById("directorDelibYear")?.value||"";
  for(const tr of rows){
   const sid=tr.dataset.student,student=stateStudent(sid);
   if(!student)continue;
   tr.querySelectorAll("td")[1].textContent="Calcul en cours…";
   try{
    const summary=await getStudentTestSummary(student,c,year,branch);
    const saved=(window.__directorDelibResults&&window.__directorDelibResults[c]&&window.__directorDelibResults[c][sid])||{};
    const avg=saved.average!==undefined&&saved.average!==null?saved.average:summary.annual;
    tr.dataset.average=avg===null?"":String(avg);
    tr.dataset.testSummary=JSON.stringify(summary.trimesterRows);
    tr.querySelectorAll("td")[1].textContent=avg===null?"Aucune cotation TJ":Number(avg).toFixed(2)+" %";
    let detail=tr.querySelector(".director-delib-test-detail");
    if(!detail){detail=document.createElement("td");detail.className="director-delib-test-detail";tr.insertBefore(detail,tr.querySelectorAll("td")[2]);}
    detail.innerHTML=summary.trimesterRows.length?summary.trimesterRows.map(t=>'<div><strong>T'+t.trimester+': '+t.average.toFixed(2)+'%</strong><br><small>'+t.subjects.map(s=>s.subject+': '+s.average.toFixed(1)+'% ('+s.tests.map(x=>x.label+' '+x.earned.toFixed(1)+'/'+x.possible.toFixed(1)+' = '+x.pct.toFixed(1)+'%').join(', ')+')').join('<br>')+'</small></div>').join('<hr class="my-1">'):'<span class="text-muted">Aucun test TJ trouvé</span>';
    if(saved.average===undefined||saved.average===null){
     const dec=avg===null?"A_VERIFIER":avg>=50?"ADMIS":avg>=40?"REPECHAGE":"REDOUBLE";
     tr.querySelector(".director-delib-decision").value=dec;
     tr.querySelector(".director-delib-repechage").style.display=dec==="REPECHAGE"?"block":"none";
    }
   }catch(e){console.error("Calcul cotation de délibération",sid,e);tr.querySelectorAll("td")[1].textContent="Erreur cotation"}
  }
 };
 function stateStudent(id){return (window.__directorDelibStudents||[]).find(s=>String(s.id)===String(id))||null}
 const oldLoad=window.loadDirectorDeliberation;
 window.loadDirectorDeliberation=async function(){ await oldLoad(); };
 const oldSave=window.directorDelibSaveClass;
 window.directorDelibSaveClass=async function(){
  const c=(document.getElementById("directorDelibClassTitle")?.textContent||"").replace(/^Délibération\s*[—-]\s*/,"").trim(),bucket={};
  document.querySelectorAll("#directorDelibStudents tr[data-student]").forEach(tr=>{
   const id=tr.dataset.student;
   bucket[id]={average:tr.dataset.average===""?null:Number(tr.dataset.average),testSummary:JSON.parse(tr.dataset.testSummary||"[]"),decision:tr.querySelector(".director-delib-decision").value,repechageResult:tr.querySelector(".director-delib-repechage").value,comment:tr.querySelector(".director-delib-comment").value,studentName:tr.querySelector("strong")?.textContent||""};
  });
  bucket.__meta={status:"done",savedAt:Date.now(),savedBy:currentUser?.uid||"",branch:requireDirectorBranch(),year:document.getElementById("directorDelibYear")?.value||""};
  try{
   await database.ref("deliberations/"+bucket.__meta.year+"/"+key(bucket.__meta.branch)+"/"+c).set(bucket);
   window.__directorDelibResults=window.__directorDelibResults||{};window.__directorDelibResults[c]=bucket;
   showNotification("Délibération de "+c+" enregistrée avec les pourcentages des tests TJ.","success");renderDirectorDelibHomeSafe();
  }catch(e){showNotification("Enregistrement impossible : "+e.message,"error")}
 };
 function renderDirectorDelibHomeSafe(){if(typeof window.directorDelibHome==="function")window.directorDelibHome()}
})();

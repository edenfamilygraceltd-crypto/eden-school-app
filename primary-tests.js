/* Eden Smart — Primary Tests and Exams. Uses only the teacher's assigned Primary students. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const subjectsPrimary=()=>SUBJECTS.map((s,i)=>({key:'subject_'+i,name:s.name,testMax:Number(s.testMax),examMax:Number(s.exMax)}));
  const state={students:[],testId:'test_1',testLabel:'Test 1',testScores:{},examScores:{},testPalmares:false,timers:{},busy:false,academicYear:''};
  const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
  const classOf=s=>{let v=s.classes??s.classe??s.class??s.className??s.studentClass??s.class_name??s.grade??s.niveau??'';if(Array.isArray(v))v=v.find(x=>String(x||'').trim())||'';else if(v&&typeof v==='object')v=v.name||v.label||v.class||v.classe||'';return String(v||'').split(',')[0].trim()};
  const branchOf=s=>String(s.branch||s.branche||s.schoolBranch||s.branchName||'').trim();
  const studentId=s=>String(s._id||s.id||s.studentId||'');
  const studentName=s=>([s.firstName||s.prenom,s.lastName||s.nom].filter(Boolean).join(' ').trim()||s.name||s.fullName||'Élève');
  const isPrimary=s=>/^P[1-5]/i.test(classOf(s).replace(/[\\s_-]/g,''))||/primaire|primary/i.test(String(s.section||s.level||s.levelName||s.branchSection||''));
  const schoolYear=()=>typeof getSchoolYear==='function'?getSchoolYear().replace(/[–—]/g,'-'):(()=>{const d=new Date(),y=d.getFullYear(),a=d.getMonth()>=8?y:y-1;return a+'-'+(a+1)})();
  const teacherBranch=()=>String(currentTeacher?.branch||currentTeacher?.branche||currentTeacher?.branchName||currentTeacher?.schoolBranch||'').trim();
  const teacherDisplay=()=>String(currentTeacher?.name||currentTeacher?.displayName||[currentTeacher?.firstName,currentTeacher?.lastName].filter(Boolean).join(' ')||'Enseignant');
  const currentClass=type=>$((type==='tests'?'pt':'pe')+'-class')?.value||'';
  const currentTrim=type=>$((type==='tests'?'pt':'pe')+'-trim')?.value||'1';
  const currentYear=()=>state.academicYear||schoolYear();
  const pagePrefix=type=>type==='tests'?'pt':'pe';
  function selectExamTrim(trim){
    const value=String(Math.max(1,Math.min(3,Number(trim)||1)));
    const select=$('pe-trim');
    if(select)select.value=value;
    document.querySelectorAll('[data-exam-trim]').forEach(button=>{
      const active=button.dataset.examTrim===value;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',active?'true':'false');
    });
    return loadTypeData('exam');
  }
  const branchForClass=cls=>teacherBranch()||branchOf(state.students.find(s=>norm(classOf(s))===norm(cls))||{});
  const pathSegment=v=>String(v||'').trim().replace(/[.#$\\/\\[\\]]/g,'_')||'unknown';
  const basePath=(type,cls,trim)=>(isUpperLevelTeacher()?'primary_upper_tests':'primary_tests')+'/'+pathSegment(branchForClass(cls)||teacherBranch())+'/'+pathSegment(currentYear())+'/'+pathSegment(cls)+'/T'+trim;
  async function ensureTermMeta(cls,trim){
    const path=basePath('tests',cls,trim)+'/_meta';
    const uid=auth.currentUser?.uid||'';
    await db.ref(path).set({teacherId:uid,teacherName:teacherDisplay(),branch:branchForClass(cls)||teacherBranch(),class:cls,academicYear:currentYear(),trimester:String(trim),updatedAt:Date.now()});
  }
  const testCollectionPath=(cls,trim)=>basePath('tests',cls,trim)+'/tests';
  const examPath=(cls,trim)=>basePath('exam',cls,trim)+'/exam';
  const scoreKey=sub=>sub.key;
  const maxFor=(sub,type)=>isUpperLevelTeacher()?Number(type==='tests'?sub.testMax:sub.examMax):(type==='tests'?Number(sub.testMax)/2:sub.examMax);
  const formatPoints=value=>Number.isInteger(Number(value))?String(Number(value)):Number(value).toLocaleString('fr-FR',{maximumFractionDigits:2});
  const status=(type,msg)=>{const el=$(pagePrefix(type)+'-status');if(el)el.textContent=msg};
  const mention=p=>p>=80?'TRÈS BIEN':p>=70?'BIEN':p>=60?'ASSEZ BIEN':p>=50?'PASSABLE':'INSUFFISANT';
  const mentionClass=p=>p>=80?'pa-score-good':p>=60?'pa-score-mid':p>=50?'pa-score-low':'pa-score-bad';

  /* The main teacher portal already loads /students by teacherId and then filters
     branch, section and assigned classes. Never query the full student collection here. */
  function getAssignedPrimaryStudents(){
    const all=Array.isArray(allStudents)?allStudents:[];
    const visible=Array.isArray(filteredStudents)?filteredStudents:[];
    // Both arrays originate from the teacher portal's assigned-student loading.
    // Merge them so a secondary UI filter cannot accidentally hide every class.
    const merged=new Map();
    [...all,...visible].forEach(s=>{const id=studentId(s);if(id)merged.set(id,{...(merged.get(id)||{}),...s});});
    const branch=norm(teacherBranch());
    return [...merged.values()].filter(s=>{
      if(!studentId(s)||!classOf(s)||!isPrimary(s))return false;
      const studentBranch=norm(branchOf(s));
      return !branch||!studentBranch||studentBranch===branch;
    }).sort((a,b)=>classOf(a).localeCompare(classOf(b),'fr',{numeric:true})||studentName(a).localeCompare(studentName(b),'fr'));
  }
  function fillTeacherHeader(type){
    const pre=pagePrefix(type),branch=teacherBranch()||[...new Set(state.students.map(branchOf).filter(Boolean))].join(', ');
    if($(pre+'-teacher'))$(pre+'-teacher').value=teacherDisplay();
    if($(pre+'-branch-display'))$(pre+'-branch-display').value=branch||'Branche du profil enseignant';
    if($(pre+'-year'))$(pre+'-year').value=currentYear();
  }
  function fillClassOptions(type,keep=true){
    const pre=pagePrefix(type),sel=$(pre+'-class');if(!sel)return;
    const old=keep?sel.value:'';
    const classes=[...new Set(state.students.map(classOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true}));
    sel.innerHTML=classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')||'<option value="">Aucune classe attribuée</option>';
    if(classes.includes(old))sel.value=old;
    else if(classes.length)sel.value=classes[0];
  }
  function fillQuickOptions(type){
    const pre=pagePrefix(type),stu=$(pre+'-quick-student'),sub=$(pre+'-quick-subject');
    if(stu){const old=stu.value;stu.innerHTML='<option value="">— Choisir un élève —</option>'+state.students.filter(s=>!currentClass(type)||norm(classOf(s))===norm(currentClass(type))).map(s=>'<option value="'+esc(studentId(s))+'">'+esc(studentName(s))+'</option>').join('');if([...stu.options].some(o=>o.value===old))stu.value=old;}
    if(sub){const old=sub.value;sub.innerHTML=subjectsPrimary().map(s=>'<option value="'+s.key+'">'+esc(s.name)+' (/'+maxFor(s,type)+')</option>').join('');if([...sub.options].some(o=>o.value===old))sub.value=old;}
  }
  function currentScores(type){return type==='tests'?state.testScores:state.examScores}
  function setCurrentScores(type,data){if(type==='tests')state.testScores=data||{};else state.examScores=data||{};}
  function scorePath(type,cls,trim,id,sid,key){const parent=type==='tests'?testCollectionPath(cls,trim)+'/'+id:examPath(cls,trim);return parent+'/scores/'+sid+'/'+key;}
  function activeTestRef(cls,trim){return testCollectionPath(cls,trim)+'/'+state.testId;}
  function renderTable(type){
    const pre=pagePrefix(type),head=$(pre+'-table-head'),body=$(pre+'-table-body');if(!head||!body)return;
    const subs=subjectsPrimary(),cls=currentClass(type),list=state.students.filter(s=>norm(classOf(s))===norm(cls)),scores=currentScores(type);
    const totalMax=subs.reduce((sum,s)=>sum+maxFor(s,type),0);
    head.innerHTML='<tr><th>N°</th><th style="text-align:left;min-width:190px">NOM COMPLET</th><th>CLASSE</th>'+subs.map(s=>'<th>'+esc(s.name)+'<br><small>/'+maxFor(s,type)+'</small></th>').join('')+'<th>TOTAL<br>/'+totalMax+'</th><th>MENTION</th><th>BULLETIN TEST</th></tr>';
    if(!cls||!list.length){body.innerHTML='<tr><td colspan="'+(subs.length+6)+'" class="pa-empty">Aucun élève primaire assigné à cette classe.</td></tr>';if($(pre+'-count'))$(pre+'-count').textContent='0 élève';return;}
    let sums=subs.map(()=>({sum:0,count:0})),classSum=0,classCount=0;
    body.innerHTML=list.map((st,i)=>{
      const sid=studentId(st),row=scores[sid]||{};
      let total=0,filled=0;
      const cells=subs.map((sub,idx)=>{
        const v=row[scoreKey(sub)];const value=v===undefined||v===null?'':Number(v);
        if(value!==''){total+=value;filled++;sums[idx].sum+=value;sums[idx].count++;}
        const mx=maxFor(sub,type),clsName=value===''?'':(value/mx>=.8?'pa-score-good':value/mx>=.6?'pa-score-mid':value/mx>=.5?'pa-score-low':'pa-score-bad');
        return '<td><input type="number" min="0" max="'+mx+'" step="0.5" value="'+(value===''?'':esc(value))+'" data-sid="'+esc(sid)+'" data-sub="'+sub.key+'" data-max="'+mx+'" readonly title="Double-cliquez pour modifier" class="'+clsName+'" ondblclick="primaryEnableScore(this)" onblur="primaryDisableScore(this)" oninput="primaryScoreInput(this,\''+type+'\')" onkeydown="primaryScoreKeydown(event,this)"></td>';
      }).join('');
      if(filled){classSum+=total;classCount++;}
      const pct=filled?total/totalMax*100:null;
      return '<tr><td>'+(i+1)+'</td><td class="pa-name">'+esc(studentName(st))+'</td><td class="pa-class">'+esc(cls)+'</td>'+cells+'<td class="pa-total" id="'+pre+'-total-'+esc(sid)+'">'+(filled?total.toFixed(1).replace(/\.0$/,''):'—')+'</td><td>'+(pct===null?'—':'<span class="pa-mention">'+mention(pct)+'</span>')+'</td><td><button class="btn btn-gold" style="padding:6px 9px;font-size:10px" onclick="primaryPrintStudent(\''+type+'\',\''+esc(sid)+'\')"><i class="fas fa-file-pdf"></i> Bulletin</button></td></tr>';
    }).join('');
    const avgTotal=classCount?(classSum/classCount).toFixed(1):'—',avgPct=classCount?Number(avgTotal)/totalMax*100:null;
    body.insertAdjacentHTML('beforeend','<tr class="pa-avg-row"><td colspan="3" style="text-align:right">MOYENNE DE LA CLASSE</td>'+sums.map(s=>'<td>'+(s.count?(s.sum/s.count).toFixed(1):'—')+'</td>').join('')+'<td>'+avgTotal+'</td><td>'+(avgPct===null?'—':mention(avgPct))+'</td><td>—</td></tr>');
    if($(pre+'-count'))$(pre+'-count').textContent=list.length+' élève(s) assigné(s) • '+totalMax+' points';
  }
  function updateRow(type,sid){
    const pre=pagePrefix(type),row=$(pre+'-table-body')?.querySelector('tr input[data-sid="'+CSS.escape(sid)+'"]')?.closest('tr');if(!row)return;
    const totalMax=subjectsPrimary().reduce((s,x)=>s+maxFor(x,type),0);let total=0,filled=0;
    row.querySelectorAll('input[data-sid]').forEach(inp=>{if(inp.value!==''){total+=Number(inp.value)||0;filled++;}});
    const cell=$(pre+'-total-'+sid);if(cell)cell.textContent=filled?total.toFixed(1).replace(/\.0$/,''):'—';
    const mentionCell=row.children[subjectsPrimary().length+4];
    if(mentionCell)mentionCell.innerHTML=filled?'<span class="pa-mention">'+mention(total/totalMax*100)+'</span>':'—';
  }
  function getTypeRecordPath(type){
    const cls=currentClass(type),trim=currentTrim(type);
    if(!cls)return '';
    return type==='tests'?activeTestRef(cls,trim):examPath(cls,trim);
  }
  async function loadTypeData(type){
    const cls=currentClass(type),trim=currentTrim(type);if(!cls){renderTable(type);return;}
    try{
      await ensureTermMeta(cls,trim);
      if(type==='tests'){
        const snap=await db.ref(testCollectionPath(cls,trim)).once('value'),data=snap.val()||{};
        let list=Object.keys(data).filter(id=>id!=='_meta').map(id=>({id,...data[id]})).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0)).slice(0,2);
        if(!list.length)list=[{id:'test_1',label:'Test 1'}];
        const sel=$('pt-test-select'),prev=state.testId;
        sel.innerHTML=list.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.label||t.name||'Test')+'</option>').join('');const ps=$('palmares-test-select');if(ps){const oldp=ps.value;ps.innerHTML=list.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.label||t.name||'Test')+'</option>').join('');ps.value=list.some(t=>t.id===oldp)?oldp:state.testId;}
        state.testId=list.some(t=>t.id===prev)?prev:list[0].id;sel.value=state.testId;
        state.testLabel=list.find(t=>t.id===state.testId)?.label||list.find(t=>t.id===state.testId)?.name||'Test 1';
        const active=data[state.testId]||{};state.testScores=active.scores||{};const rankSnap=await db.ref(testPalmaresPath(cls,trim,state.testId)).once('value');state.testPalmares=rankSnap.exists();
        $('pt-test-info').textContent='Test actif : '+state.testLabel+' • Notes sur '+subjectsPrimary().reduce((s,x)=>s+maxFor(x,'tests'),0)+' points maximum pour ce test. Deux tests sont prévus par trimestre.';
      }else{
        const snap=await db.ref(examPath(cls,trim)).once('value'),record=snap.val()||{};
        state.examScores=record.scores||{};
      }
      fillQuickOptions(type);renderTable(type);
      status(type,type==='tests'?'Test chargé : '+state.testLabel:'Examen chargé — un seul examen pour ce trimestre.');
    }catch(e){console.error(e);status(type,'Erreur de chargement : '+(e.message||e));}
  }
  async function ensureTestRecord(){
    const cls=currentClass('tests'),trim=currentTrim('tests'),path=activeTestRef(cls,trim);
    const snap=await db.ref(path).once('value');
    if(!snap.exists())await db.ref(path).set({id:state.testId,label:state.testLabel||'Test 1',type:'TEST',class:cls,branch:branchForClass(cls)||teacherBranch(),teacherId:auth.currentUser?.uid||'',teacherName:teacherDisplay(),academicYear:currentYear(),trimester:trim,scores:{},createdAt:Date.now(),updatedAt:Date.now()});
    return path;
  }
  async function saveOneScore(type,sid,key,value){
    const cls=currentClass(type),trim=currentTrim(type);if(!cls)return;
    await ensureTermMeta(cls,trim);
    const parent=type==='tests'?await ensureTestRecord():examPath(cls,trim);
    const meta={type:type==='tests'?'TEST':'EXAM',class:cls,branch:branchForClass(cls)||teacherBranch(),teacherId:auth.currentUser?.uid||'',teacherName:teacherDisplay(),academicYear:currentYear(),trimester:trim,updatedAt:Date.now()};
    await db.ref(parent).update(meta);
    const ref=db.ref(parent+'/scores/'+sid+'/'+key);
    if(value===''||value===null)await ref.remove();else await ref.set(Number(value));
    const target=currentScores(type);if(!target[sid])target[sid]={};
    if(value===''||value===null)delete target[sid][key];else target[sid][key]=Number(value);
    status(type,'✓ Note enregistrée — '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}));
  }
  async function saveAll(type){
    const cls=currentClass(type),trim=currentTrim(type);if(!cls){status(type,'Aucune classe attribuée à cet enseignant.');return;}
    const scores={};let invalid='';
    document.querySelectorAll('#'+pagePrefix(type)+'-table-body input[data-sid]').forEach(inp=>{
      if(inp.value==='')return;
      const val=Number(inp.value),max=Number(inp.dataset.max);
      if(!Number.isFinite(val)||val<0||val>max){invalid='Une note doit être comprise entre 0 et '+max;return;}
      (scores[inp.dataset.sid]||={})[inp.dataset.sub]=val;
    });
    if(invalid){status(type,invalid);return;}
    try{
      status(type,'Enregistrement des notes en cours…');
      await ensureTermMeta(cls,trim);
      const path=type==='tests'?await ensureTestRecord():examPath(cls,trim);
      await db.ref(path).update({scores, type:type==='tests'?'TEST':'EXAM',class:cls,branch:branchForClass(cls)||teacherBranch(),teacherId:auth.currentUser?.uid||'',teacherName:teacherDisplay(),academicYear:currentYear(),trimester:trim,updatedAt:Date.now()});
      setCurrentScores(type,scores);status(type,'✓ Toutes les notes ont été sauvegardées.');
    }catch(e){console.error(e);status(type,'Échec de sauvegarde : '+(e.message||e));}
  }
  function scheduleScoreSave(input,type){
    const sid=input.dataset.sid,key=input.dataset.sub,value=input.value,max=Number(input.dataset.max);
    if(value!==''&&(!Number.isFinite(Number(value))||Number(value)<0||Number(value)>max)){input.setCustomValidity('La note doit être entre 0 et '+max);input.reportValidity();return;}
    input.setCustomValidity('');
    const v=value===''?'':Number(value),scores=currentScores(type);if(!scores[sid])scores[sid]={};
    if(v==='')delete scores[sid][key];else scores[sid][key]=v;
    const cls=classOf(state.students.find(s=>studentId(s)===sid)||{}),row=input.closest('tr');
    if(row){let total=0,filled=0;row.querySelectorAll('input[data-sid]').forEach(i=>{if(i.value!==''){total+=Number(i.value)||0;filled++;}});const cell=$(pagePrefix(type)+'-total-'+sid);if(cell)cell.textContent=filled?total.toFixed(1).replace(/\.0$/,''):'—';const mentionCell=row.children[subjectsPrimary().length+4];const maxTotal=subjectsPrimary().reduce((s,x)=>s+maxFor(x,type),0);if(mentionCell)mentionCell.innerHTML=filled?'<span class="pa-mention">'+mention(total/maxTotal*100)+'</span>':'—';}
    clearTimeout(state.timers[type+sid+key]);state.timers[type+sid+key]=setTimeout(()=>saveOneScore(type,sid,key,v).catch(e=>{console.error(e);status(type,'Erreur de sauvegarde : '+(e.message||e));}),700);
  }
  async function createTest(){
    const cls=currentClass('tests'),trim=currentTrim('tests');if(!cls){status('tests','Aucune classe assignée à cet enseignant.');return;}
    const existing=[...$('pt-test-select').options].length;
    if(existing>=2){status('tests','Les deux tests du trimestre existent déjà. Vous ne pouvez pas créer un troisième test.');return;}
    const label=await showCreateTestModal('Test '+(existing+1));if(!label)return;
    const id='test_'+Date.now(),path=testCollectionPath(cls,trim)+'/'+id;
    try{if(existing===1)await ensureTestRecord();await db.ref(path).set({id,label:label.trim(),type:'TEST',class:cls,branch:branchForClass(cls)||teacherBranch(),teacherId:auth.currentUser?.uid||'',teacherName:teacherDisplay(),academicYear:currentYear(),trimester:trim,scores:{},createdAt:Date.now(),updatedAt:Date.now()});state.testId=id;await loadTypeData('tests');status('tests','Test « '+label.trim()+' » créé.');}
    catch(e){console.error(e);status('tests','Impossible de créer le test : '+(e.message||e));}
  }
  async function removeTest(){
    const cls=currentClass('tests'),trim=currentTrim('tests');if(!cls)return;
    const options=[...$('pt-test-select').options];if(options.length<=1){status('tests','Conservez au moins un test dans ce trimestre.');return;}
    if(!await showConfirmModal('Supprimer « '+state.testLabel+' » et toutes ses notes ?'))return;
    try{await db.ref(activeTestRef(cls,trim)).remove();state.testId=options.find(o=>o.value!==state.testId).value;await loadTypeData('tests');}
    catch(e){status('tests','Suppression impossible : '+(e.message||e));}
  }
  function quickApply(type){
    const pre=pagePrefix(type),sid=$(pre+'-quick-student').value,key=$(pre+'-quick-subject').value,val=$(pre+'-quick-score').value;
    const fb=$(pre+'-quick-feedback');
    if(!sid||val===''){if(fb)fb.textContent='Choisissez un élève assigné et saisissez les points.';return;}
    const inp=document.querySelector('#'+pre+'-table-body input[data-sid="'+CSS.escape(sid)+'"][data-sub="'+key+'"]');
    if(!inp){if(fb)fb.textContent='Élève introuvable dans le tableau de cette classe.';return;}
    const max=Number(inp.dataset.max),score=Number(val);if(!Number.isFinite(score)||score<0||score>max){if(fb)fb.textContent='Le maximum autorisé est '+max+' points.';return;}
    inp.value=String(score);inp.readOnly=false;scheduleScoreSave(inp,type);inp.readOnly=true;$(pre+'-quick-score').value='';
    if(fb)fb.textContent='✓ '+$(pre+'-quick-student').selectedOptions[0].text+' — '+$(pre+'-quick-subject').selectedOptions[0].text+' : '+score+'/'+max;
  }
  function buildTestBulletinPage(st,records,rank,totalStudents){
    const sid=studentId(st),cls=classOf(st),branch=(branchOf(st)||teacherBranch()||'').toUpperCase();
    const tests=records.slice(0,2);
    const totalsBySubject=subjectsPrimary().map(sub=>Number(sub.testMax));
    const studentScores=tests.map(t=>t.scores?.[sid]||{});
    const maxTotal=totalsBySubject.reduce((a,b)=>a+b,0);
    const total=subjectsPrimary().reduce((sum,sub)=>sum+tests.reduce((a,t)=>a+(Number(t.scores?.[sid]?.[sub.key])||0),0),0);
    const languageFlag=name=>{
      const n=norm(name);
      if(n.includes('anglais')||n.includes('english'))return '<svg class="language-flag" viewBox="0 0 30 20" aria-label="Drapeau anglais"><rect width="30" height="20" fill="#fff"/><path d="M0 0L30 20M30 0L0 20" stroke="#c8102e" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="2"/><path d="M15 0V20M0 10H30" stroke="#fff" stroke-width="7"/><path d="M15 0V20M0 10H30" stroke="#c8102e" stroke-width="4"/></svg>';
      if(n.includes('francais')||n.includes('french'))return '<svg class="language-flag" viewBox="0 0 30 20" aria-label="Drapeau français"><rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ed2939"/></svg>';
      if(n.includes('kinyarwanda')||n.includes('rwanda'))return '<svg class="language-flag" viewBox="0 0 30 20" aria-label="Drapeau rwandais"><rect width="30" height="7" fill="#00a1de"/><rect y="7" width="30" height="6" fill="#fad201"/><rect y="13" width="30" height="7" fill="#20603d"/><circle cx="24" cy="4" r="2.3" fill="#fad201"/></svg>';
      if(n.includes('mathematique')||n.includes('math'))return '<svg class="subject-icon" viewBox="0 0 30 30" aria-label="Mathématiques"><rect x="3" y="2" width="24" height="26" rx="3" fill="#17458f"/><g fill="#fff"><rect x="7" y="6" width="4" height="4" rx="1"/><rect x="13" y="6" width="4" height="4" rx="1"/><rect x="19" y="6" width="4" height="4" rx="1"/><rect x="7" y="13" width="4" height="4" rx="1"/><rect x="13" y="13" width="4" height="4" rx="1"/><rect x="19" y="13" width="4" height="4" rx="1"/><rect x="7" y="20" width="4" height="4" rx="1"/><rect x="13" y="20" width="4" height="4" rx="1"/><rect x="19" y="20" width="4" height="4" rx="1"/></g></svg>';
      if(n.includes('science'))return '<svg class="subject-icon" viewBox="0 0 30 30" aria-label="Sciences"><g fill="none" stroke="#173b79" stroke-width="1.8"><ellipse cx="15" cy="15" rx="13" ry="5"/><ellipse cx="15" cy="15" rx="13" ry="5" transform="rotate(60 15 15)"/><ellipse cx="15" cy="15" rx="13" ry="5" transform="rotate(120 15 15)"/></g><circle cx="15" cy="15" r="2.5" fill="#d6a51e"/></svg>';
      if(n.includes('soci')||n.includes('relig'))return '<svg class="subject-icon" viewBox="0 0 30 30" aria-label="Études sociales et religion"><path d="M2 6q7-4 13 1v19q-6-5-13-1zM28 6q-7-4-13 1v19q6-5 13-1z" fill="#fff" stroke="#173b79" stroke-width="1.8"/><path d="M15 7v19" stroke="#173b79" stroke-width="1.5"/></svg>';
      if(n.includes('art')||n.includes('culture'))return '<svg class="subject-icon" viewBox="0 0 30 30" aria-label="Art et culture"><path d="M15 2a13 13 0 1 0 0 26h2a3 3 0 0 0 2-5c-1-2 0-4 3-4 4 0 6-3 6-7C28 7 22 2 15 2z" fill="#fff1cf" stroke="#173b79" stroke-width="1.8"/><circle cx="9" cy="11" r="2" fill="#e64b4b"/><circle cx="15" cy="7" r="2" fill="#e8bd22"/><circle cx="21" cy="11" r="2" fill="#2876c7"/><circle cx="10" cy="18" r="2" fill="#2b9b67"/></svg>';
      if(n.includes('education')||n.includes('phys'))return '<svg class="subject-icon" viewBox="0 0 30 30" aria-label="Éducation physique"><circle cx="15" cy="15" r="12" fill="#fff" stroke="#173b79" stroke-width="1.8"/><path d="M8 5l4 5-2 5-5 1M22 5l-4 5 2 5 5 1M8 25l4-5-2-5M22 25l-4-5 2-5" fill="none" stroke="#173b79" stroke-width="1.8"/></svg>';
      return '';
    };
    const rows=subjectsPrimary().map((sub,i)=>{
      const maxes=tests.map(()=>maxFor(sub,'tests'));
      const scores=studentScores.map(sc=>sc[sub.key]===undefined||sc[sub.key]===''?'—':Number(sc[sub.key]));
      const earned=scores.reduce((a,v)=>a+(v==='—'?0:Number(v)),0);
      return '<tr><td class="subject">'+languageFlag(sub.name)+'<span>'+esc(sub.name).toUpperCase()+'</span></td><td class="max-total">'+totalsBySubject[i]+'</td>'+maxes.map(v=>'<td class="max-test">'+v+'</td>').join('')+scores.map(v=>'<td class="score-test">'+v+'</td>').join('')+'<td class="subject-total">'+earned+'</td></tr>';
    }).join('');
    const maxTestHead=tests.map((t,i)=>'<th class="max-head">MAX TEST '+(i+1)+'</th>').join('');
    const scoreTestHead=tests.map((t,i)=>'<th class="score-head">POINTS OBTENUS '+(i+1)+'</th>').join('');
    const maxGrand=subjectsPrimary().reduce((a,s)=>a+s.testMax,0);
    const testGrand=tests.map(()=>subjectsPrimary().reduce((a,s)=>a+maxFor(s,'tests'),0));
    const scoreGrand=tests.map((t,i)=>subjectsPrimary().reduce((a,s)=>a+(Number(t.scores?.[sid]?.[s.key])||0),0));
    const trimester=Number(currentTrim('tests'))||1,trimLabel=trimester===1?'1er':trimester===2?'2ème':'3ème';
    const pct=maxTotal?total/maxTotal*100:0;
    const logo=new URL('asset/img/teste1.png',location.href).href;
    const footer=new URL('asset/img/designe3.png',location.href).href;
    const dateLabel=new Date().toLocaleDateString('fr-FR');
    const metaIcon=(kind)=>{const paths={name:'M15 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10M5 27c0-5 4-8 10-8s10 3 10 8',class:'M4 5h22v22H4zM9 10h12M9 15h12M9 20h8',year:'M5 4h20v23H5zM9 2v5M21 2v5M5 10h20M9 15h4M17 15h4',term:'M15 3v12l8 5M15 27a12 12 0 1 0 0-24 12 12 0 0 0 0 24',teacher:'M15 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10M4 27c1-7 5-10 11-10s10 3 11 10',date:'M5 5h20v22H5zM9 2v6M21 2v6M5 11h20M9 16h4'};return '<svg class="meta-icon" viewBox="0 0 30 30" aria-hidden="true"><path d="'+paths[kind]+'" fill="none" stroke="#123f91" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';};
    const metaItem=(kind,label,value)=>'<div class="meta-item">'+metaIcon(kind)+'<span class="meta-label">'+label+'</span><strong>'+esc(value)+'</strong></div>';
    const metaHtml='<div class="student-meta">'+metaItem('name','NOM :',studentName(st))+metaItem('class','CLASSE :',cls)+metaItem('year','ANNÉE :',currentYear())+metaItem('term','TRIMESTRE :',currentTrim('tests'))+metaItem('teacher','ENSEIGNANT :',teacherDisplay())+metaItem('date','DATE :',dateLabel)+'</div>';
    return '<section class="test-page" style="background-image:url('+footer+')"><div class="outer-gold-frame"><header class="school-head"><img class="school-logo" src="'+logo+'"><div class="school-details"><h1>EDEN FAMILY SCHOOL</h1><h2>NURSERY AND PRIMARY</h2><div class="branch">BRANCHE '+esc(branch)+'</div><div class="contacts">☎ 0788883842 / 0788410242 / 0792570074 / 0785592018</div><div class="email">✉ edenfamily9@gmail.com</div></div></header>'+metaHtml+'<div class="report-title"><span>BULLETIN DE TESTS DU '+trimLabel.toUpperCase()+' TRIMESTRE</span></div><table class="test-table"><thead><tr><th class="course-head">COURS</th><th>MAX TOT</th>'+maxTestHead+scoreTestHead+'<th class="total-head">TOTAL</th></tr></thead><tbody>'+rows+'<tr class="grand-total"><td>GRAND TOTAL</td><td>'+maxGrand+'</td>'+testGrand.map(v=>'<td>'+v+'</td>').join('')+scoreGrand.map(v=>'<td>'+v+'</td>').join('')+'<td>'+total+'</td></tr></tbody></table><div class="result-band"><div>POURCENTAGE</div><strong>'+pct.toFixed(1).replace('.',',')+' %</strong><div>POSITION</div><strong>'+rank+'/'+totalStudents+'</strong></div><div class="approval"><div class="approval-lines"><p><span class="approval-icon">✓</span> APPROUVÉ PAR : DOS : <strong>........................................................</strong></p><p><span class="approval-icon">♟</span> DIRECTION DE L’ÉCOLE : <strong>......................................................</strong></p><p><span class="approval-icon">✎</span> CACHET ET SIGNATURE DE L’ÉCOLE : <span class="stamp-line">..............................................</span></p></div></div></div></section>';
  }
  function testBulletinReadiness(records,students){
    if(records.length<2)return 'Le bulletin est bloqué : les deux tests du trimestre doivent être créés et enregistrés (Test 1 et Test 2).';
    for(const st of students){
      const sid=studentId(st);
      for(let i=0;i<2;i++){
        const rec=records[i];
        for(const sub of subjectsPrimary()){
          const raw=rec.scores?.[sid]?.[sub.key];
          if(raw===undefined||raw===null||raw==='')return 'Bulletin non disponible : '+studentName(st)+' n’a pas encore de note pour '+sub.name+' au Test '+(i+1)+'.';
          const value=Number(raw),max=maxFor(sub,'tests');
          if(!Number.isFinite(value)||value<0||value>max)return 'Note incorrecte pour '+studentName(st)+' — '+sub.name+' au Test '+(i+1)+' : maximum '+formatPoints(max)+' points.';
        }
      }
    }
    return '';
  }
  async function getTestRecordsForClass(cls,trim){
    try{
      const snap=await db.ref(testCollectionPath(cls,trim)).once('value'),data=snap.val()||{};
      return Object.keys(data).filter(id=>id!=='_meta').map(id=>({id,...data[id]})).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0)).slice(0,2);
    }catch(e){
      console.warn('Lecture des tests pour le bulletin:',e);
      return [];
    }
  }
  function testClassRanking(list,records){
    const totals=list.map(st=>({id:studentId(st),total:subjectsPrimary().reduce((sum,sub)=>sum+records.reduce((a,t)=>a+(Number(t.scores?.[studentId(st)]?.[sub.key])||0),0),0)})).sort((a,b)=>b.total-a.total);
    return new Map(totals.map((x,i)=>[x.id,{rank:i+1,total:x.total}]));
  }
  async function printStudent(type,sid){
    const st=state.students.find(s=>studentId(s)===String(sid));if(!st)return;
    if(type!=='tests'){
      const scores=currentScores(type)[sid]||{},totalMax=subjectsPrimary().reduce((a,s)=>a+maxFor(s,type),0),total=subjectsPrimary().reduce((a,s)=>a+(Number(scores[s.key])||0),0),pct=total/totalMax*100;
      const title='FICHE D’EXAMEN',rows=subjectsPrimary().map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+(scores[s.key]??'—')+'</td><td>'+maxFor(s,type)+'</td></tr>').join('');
      const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:A4 portrait;margin:12mm}body{font-family:Arial;color:#26364b}.head{text-align:center;color:#214b78}table{width:100%;border-collapse:collapse}th{background:#214b78;color:#fff}td,th{border:1px solid #c49a2d;padding:10px;text-align:center}</style></head><body><div class="head"><h1>EDEN FAMILY SCHOOL</h1><h2>'+title+'</h2><p>'+esc(studentName(st))+' — '+esc(classOf(st))+'</p></div><table><thead><tr><th>MATIÈRE</th><th>POINTS</th><th>MAXIMUM</th></tr></thead><tbody>'+rows+'<tr><th>TOTAL</th><th>'+total+'</th><th>'+totalMax+'</th></tr></tbody></table><h3>'+pct.toFixed(1)+'% — '+mention(pct)+'</h3><script>window.onload=()=>setTimeout(()=>window.print(),350);<\/script></body></html>';
      const w=window.open('','_blank');if(!w){status(type,'Autorisez les fenêtres d’impression pour continuer.');return;}w.document.open();w.document.write(html);w.document.close();return;
    }
    const cls=classOf(st),trim=currentTrim('tests'),list=state.students.filter(s=>norm(classOf(s))===norm(cls)),records=await getTestRecordsForClass(cls,trim);
    const ranking=testClassRanking(list,records),pos=ranking.get(String(sid))?.rank||'—';
    const title='Bulletin de tests — '+studentName(st),page=buildTestBulletinPage(st,records,pos,list.length);
    const w=window.open('','_blank');if(!w){status(type,'Le navigateur a bloqué la fenêtre d’impression. Autorisez les fenêtres d’impression pour continuer.');return;}
    w.document.open();w.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}html,body{margin:0;padding:0;width:210mm;height:297mm;font-family:Arial,sans-serif;color:#082f78}.test-page{position:relative;width:210mm;height:297mm;padding:4mm 5mm 42mm;overflow:hidden;background-color:transparent;background-size:100% 100%;background-position:center;background-repeat:no-repeat}.outer-gold-frame{position:relative;z-index:1;background:transparent!important;border:0!important;box-shadow:none!important}.school-head{height:62mm;display:flex;border:2px solid #123f91;padding:2mm;gap:3mm}.school-logo{width:53mm;height:57mm;object-fit:contain;border-right:1mm solid #123f91;padding-right:2mm}.school-details{flex:1;text-align:left;align-items:flex-start;display:flex;flex-direction:column;justify-content:space-around;min-width:0;padding-left:4mm;padding-right:20mm}.school-details h1{font-family:Georgia,serif;font-size:22pt;line-height:1;margin:0;color:#082f78;font-weight:900}.school-details h2{font-family:Georgia,serif;font-size:15pt;margin:0;color:#082f78}.branch{display:inline-block;align-self:flex-start;background:#123f91;color:#fff;border-radius:10mm;padding:1mm 8mm;font-size:14pt;font-weight:900}.contacts,.email{font-family:Georgia,serif;font-size:9pt;font-weight:900;color:#082f78}.student-meta{display:grid;grid-template-columns:1fr 1fr 1fr;gap:1.5mm 3mm;margin:2mm 0 3mm;padding:2mm 3mm;border:.45mm solid #16458f;border-radius:2mm;background:rgba(255,255,255,.72)}.meta-item{display:flex;align-items:center;gap:1.2mm;min-width:0;font-family:Georgia,serif;font-size:8pt;color:#102f63;white-space:nowrap}.meta-icon{width:5mm;height:5mm;flex:none}.meta-label{font-weight:900}.meta-item strong{font-weight:700;overflow:hidden;text-overflow:ellipsis}.report-title{height:13mm;margin-top:2mm;background:#123f91;color:white;display:flex;align-items:center;justify-content:space-between;padding:0 4mm;font-family:Georgia,serif;font-size:15pt;font-weight:900}.test-table{width:100%;border-collapse:collapse;margin-top:3mm;table-layout:auto;font-family:Georgia,serif;font-size:9pt}.test-table th,.test-table td{border:1px solid #123f91;padding:2mm 1mm;text-align:center;font-weight:900}.test-table th{background:#dcecff;color:#061d4f}.test-table .course-head{text-align:center}.test-table .max-head{background:#e5efff}.test-table .score-head{background:#ffe500;color:#111}.test-table td.subject{text-align:left;color:#082f78;font-size:9pt;white-space:nowrap}.language-flag{display:inline-block;width:6mm;height:4mm;vertical-align:middle;margin-right:1.2mm;border:.2mm solid #9aa8bd;border-radius:.4mm;flex:none}.test-table td.subject span{vertical-align:middle}.test-table td.max-total,.test-table td.subject-total{font-size:12pt;color:#082f78}.test-table .grand-total td{background:#123f91;color:#fff;font-size:12pt}.result-band{display:grid;grid-template-columns:2fr 1.1fr 1.2fr 1fr;margin-top:4mm;border:1px solid #123f91;background:#123f91;align-items:stretch}.result-band div{color:#fff;font-family:Georgia,serif;font-weight:900;font-size:15pt;text-align:center;padding:2mm}.result-band strong{background:#fff;color:#082f78;font-family:Georgia,serif;font-size:17pt;text-align:center;padding:2mm}.approval{font-family:Georgia,serif;font-size:12pt;font-weight:900;color:#082f78;margin-top:8mm;line-height:2}.approval p{margin:0}.stamp-line{display:inline-block;border-bottom:1px dotted #082f78;min-width:60mm}.design-footer{position:absolute;left:0;right:0;bottom:0;height:39mm;background-size:100% 100%;background-position:center;background-repeat:no-repeat;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5mm}.design-footer strong{color:white;font-family:Georgia,serif;font-size:13pt;letter-spacing:1.5px;text-shadow:1px 1px 2px #082f78}.test-page{padding:3mm 4mm 0!important}.outer-gold-frame{position:relative;z-index:1;height:291mm;min-height:291mm;border:0!important;border-radius:0!important;padding:2mm 2.5mm 38mm;background:transparent!important;box-shadow:none!important}.subject-icon{display:inline-block;width:7mm;height:7mm;vertical-align:middle;margin-right:1.2mm;flex:none}.school-head{height:48mm!important;display:flex;align-items:center;border:0!important;border-bottom:.7mm solid #d6aa24!important;border-radius:5mm 5mm 0 0;padding:1mm 2mm!important;gap:2mm!important;background:rgba(255,255,255,.12)!important}.school-logo{width:43mm!important;height:43mm!important;object-fit:contain;border-right:.8mm solid #16458f!important;padding-right:2mm!important}.school-details h1{font-size:22pt!important;letter-spacing:.3px;text-shadow:.2mm .2mm #d9b33c}.school-details h2{font-size:14pt!important}.branch{border:1mm solid #d6a51e;background:linear-gradient(90deg,#073b91,#1764c4)!important;border-radius:9mm!important;padding:1mm 7mm!important;font-size:13pt!important;box-shadow:0 .5mm 1mm #9a8a54}.contacts,.email{font-size:8.5pt!important}.header-books{width:22mm;height:42mm;display:flex;align-items:center;justify-content:center;flex:none}.header-books svg{width:100%;height:100%}.student-name{height:10mm;display:flex;align-items:center;font-size:12pt!important;padding:1mm 3mm!important;border:0!important;border-bottom:.5mm dotted #17458d!important;background:#fff}.student-name strong{margin-left:2mm;text-decoration:underline;text-underline-offset:1mm}.report-title{height:14mm!important;margin-top:2mm!important;border:1mm solid #d6a51e;border-radius:9mm!important;background:linear-gradient(90deg,#06398d,#1769c8)!important;box-shadow:0 .6mm 1mm #b9a15a;font-size:14pt!important;padding:0 5mm!important}.test-table{margin-top:3mm!important;font-size:9pt!important;border-collapse:separate!important;border-spacing:0;overflow:hidden;border:1mm solid #16458f;border-radius:3mm}.test-table th,.test-table td{padding:1.5mm .8mm!important;border: .25mm solid #16458f!important;font-weight:900!important}.test-table th{background:#cce7ff!important;color:#082f78!important}.test-table .max-head{background:#dceeff!important;font-size:7pt!important}.test-table .score-head{background:#ffe500!important;color:#111!important;font-size:6.5pt!important;line-height:1.05!important}.test-table td.score-test{background:#fff2a6!important;color:#111!important;font-size:11pt!important}.test-table td.subject{font-size:9pt!important}.test-table td.max-total,.test-table td.subject-total{font-size:12pt!important;font-weight:900!important}.test-table .grand-total td{background:#073b91!important;color:#fff!important;font-size:12pt!important}.test-table .grand-total td:nth-child(2){background:#06317c!important}.result-band{margin-top:3mm!important;border:1mm solid #d6a51e!important;border-radius:4mm!important;overflow:hidden;background:linear-gradient(90deg,#063b91,#1769c8)!important;box-shadow:0 .5mm 1mm #bca65e}.result-band div{font-size:14pt!important}.result-band strong{font-size:17pt!important;color:#b21e1e!important;border-radius:2mm;margin:1mm}.approval{display:flex;align-items:center;justify-content:space-between;position:relative;min-height:48mm;margin-top:3mm!important;padding:3mm 5mm!important;border:.6mm solid #9ac5e8;border-radius:5mm;background:linear-gradient(120deg,#f5faff,#fff)}.approval-lines{width:100%;font-size:10.5pt;line-height:2.1}.approval-lines p{margin:0;white-space:nowrap}.approval-icon{display:inline-flex;width:8mm;height:8mm;align-items:center;justify-content:center;border:.6mm solid #16458f;border-radius:50%;font-size:15pt;color:#16458f;font-weight:900;margin-right:1mm}.stamp-line{min-width:38mm!important}.design-footer{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;width:100%!important;height:39mm!important;z-index:2!important;display:block!important;padding:0!important;border:0!important;border-radius:0!important;overflow:visible!important;box-shadow:none!important;background-size:100% 100%!important;background-position:center!important;background-repeat:no-repeat!important}.school-head,.student-name,.report-title,.test-table,.result-band,.approval{position:relative;z-index:1}@media print{.test-page{overflow:hidden}.outer-gold-frame{break-inside:avoid}}@media print{.test-page{page-break-after:always}}</style></head><body>'+page+'<script>window.onload=()=>setTimeout(()=>window.print(),500);<\/script></body></html>');w.document.close();
  }
  async function printClass(type){
    const list=state.students.filter(s=>norm(classOf(s))===norm(currentClass(type)));if(!list.length){status(type,'Aucun élève attribué dans cette classe.');return;}
    const title=type==='tests'?'Bulletins de tests':'Fiches d’examen';
    const w=window.open('','_blank');if(!w){status(type,'Le navigateur a bloqué la fenêtre d’impression. Autorisez les fenêtres d’impression pour continuer.');return;}
    if(type!=='tests'){
      const scores=currentScores(type),totalMax=subjectsPrimary().reduce((a,s)=>a+maxFor(s,type),0);
      const pages=list.map(st=>{const sid=studentId(st),row=scores[sid]||{},total=subjectsPrimary().reduce((a,s)=>a+(Number(row[s.key])||0),0),pct=total/totalMax*100;return '<section class="page"><h1>EDEN FAMILY SCHOOL</h1><h2>FICHE D’EXAMEN</h2><p>'+esc(studentName(st))+' — '+esc(classOf(st))+'</p><table><tr><th>Matière</th><th>Points</th><th>Maximum</th></tr>'+subjectsPrimary().map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+(row[s.key]??'—')+'</td><td>'+maxFor(s,type)+'</td></tr>').join('')+'<tr><th>Total</th><th>'+total+'</th><th>'+totalMax+'</th></tr></table><h3>'+pct.toFixed(1)+'% — '+mention(pct)+'</h3></section>';}).join('');
      w.document.write('<!doctype html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:15mm}body{font-family:Arial;color:#234}.page{page-break-after:always}table{width:100%;border-collapse:collapse}td,th{border:1px solid #c49a2d;padding:10px}</style></head><body>'+pages+'<script>window.onload=()=>setTimeout(()=>window.print(),350);<\/script></body></html>');w.document.close();return;
    }
    const records=await getTestRecordsForClass(currentClass(type),currentTrim(type));
    const ranking=testClassRanking(list,records);
    const pages=list.map(st=>buildTestBulletinPage(st,records,ranking.get(studentId(st))?.rank||'—',list.length)).join('');
    w.document.open();w.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}html,body{margin:0;padding:0;width:210mm;font-family:Arial,sans-serif;color:#082f78}.test-page{position:relative;width:210mm;height:297mm;padding:4mm 5mm 42mm;overflow:hidden;background-color:transparent;background-size:100% 100%;background-position:center;background-repeat:no-repeat}.outer-gold-frame{position:relative;z-index:1;background:transparent!important;border:0!important;box-shadow:none!important};page-break-after:always}.school-head{height:62mm;display:flex;border:2px solid #123f91;padding:2mm;gap:3mm}.school-logo{width:53mm;height:57mm;object-fit:contain;border-right:1mm solid #123f91;padding-right:2mm}.school-details{flex:1;text-align:left;align-items:flex-start;display:flex;flex-direction:column;justify-content:space-around;min-width:0;padding-left:4mm;padding-right:20mm}.school-details h1{font-family:Georgia,serif;font-size:22pt;line-height:1;margin:0;color:#082f78;font-weight:900}.school-details h2{font-family:Georgia,serif;font-size:15pt;margin:0;color:#082f78}.branch{display:inline-block;align-self:flex-start;background:#123f91;color:#fff;border-radius:10mm;padding:1mm 8mm;font-size:14pt;font-weight:900}.contacts,.email{font-family:Georgia,serif;font-size:9pt;font-weight:900;color:#082f78}.student-meta{display:grid;grid-template-columns:1fr 1fr 1fr;gap:1.5mm 3mm;margin:2mm 0 3mm;padding:2mm 3mm;border:.45mm solid #16458f;border-radius:2mm;background:rgba(255,255,255,.72)}.meta-item{display:flex;align-items:center;gap:1.2mm;min-width:0;font-family:Georgia,serif;font-size:8pt;color:#102f63;white-space:nowrap}.meta-icon{width:5mm;height:5mm;flex:none}.meta-label{font-weight:900}.meta-item strong{font-weight:700;overflow:hidden;text-overflow:ellipsis}.report-title{height:13mm;margin-top:2mm;background:#123f91;color:white;display:flex;align-items:center;justify-content:space-between;padding:0 4mm;font-family:Georgia,serif;font-size:15pt;font-weight:900}.test-table{width:100%;border-collapse:collapse;margin-top:3mm;table-layout:auto;font-family:Georgia,serif;font-size:9pt}.test-table th,.test-table td{border:1px solid #123f91;padding:2mm 1mm;text-align:center;font-weight:900}.test-table th{background:#dcecff;color:#061d4f}.test-table .course-head{text-align:center}.test-table .max-head{background:#e5efff}.test-table .score-head{background:#ffe500;color:#111}.test-table td.subject{text-align:left;color:#082f78;font-size:9pt;white-space:nowrap}.language-flag{display:inline-block;width:6mm;height:4mm;vertical-align:middle;margin-right:1.2mm;border:.2mm solid #9aa8bd;border-radius:.4mm;flex:none}.test-table td.subject span{vertical-align:middle}.test-table td.max-total,.test-table td.subject-total{font-size:12pt;color:#082f78}.test-table .grand-total td{background:#123f91;color:#fff;font-size:12pt}.result-band{display:grid;grid-template-columns:2fr 1.1fr 1.2fr 1fr;margin-top:4mm;border:1px solid #123f91;background:#123f91;align-items:stretch}.result-band div{color:#fff;font-family:Georgia,serif;font-weight:900;font-size:15pt;text-align:center;padding:2mm}.result-band strong{background:#fff;color:#082f78;font-family:Georgia,serif;font-size:17pt;text-align:center;padding:2mm}.approval{font-family:Georgia,serif;font-size:12pt;font-weight:900;color:#082f78;margin-top:8mm;line-height:2}.approval p{margin:0}.stamp-line{display:inline-block;border-bottom:1px dotted #082f78;min-width:60mm}.design-footer{position:absolute;left:0;right:0;bottom:0;height:39mm;background-size:100% 100%;background-position:center;background-repeat:no-repeat;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5mm}.design-footer strong{color:white;font-family:Georgia,serif;font-size:13pt;letter-spacing:1.5px;text-shadow:1px 1px 2px #082f78}.test-page{padding:3mm 4mm 0!important}.outer-gold-frame{position:relative;z-index:1;height:291mm;min-height:291mm;border:0!important;border-radius:0!important;padding:2mm 2.5mm 38mm;background:transparent!important;box-shadow:none!important}.subject-icon{display:inline-block;width:7mm;height:7mm;vertical-align:middle;margin-right:1.2mm;flex:none}.school-head{height:48mm!important;display:flex;align-items:center;border:0!important;border-bottom:.7mm solid #d6aa24!important;border-radius:5mm 5mm 0 0;padding:1mm 2mm!important;gap:2mm!important;background:rgba(255,255,255,.12)!important}.school-logo{width:43mm!important;height:43mm!important;object-fit:contain;border-right:.8mm solid #16458f!important;padding-right:2mm!important}.school-details h1{font-size:22pt!important;letter-spacing:.3px;text-shadow:.2mm .2mm #d9b33c}.school-details h2{font-size:14pt!important}.branch{border:1mm solid #d6a51e;background:linear-gradient(90deg,#073b91,#1764c4)!important;border-radius:9mm!important;padding:1mm 7mm!important;font-size:13pt!important;box-shadow:0 .5mm 1mm #9a8a54}.contacts,.email{font-size:8.5pt!important}.header-books{width:22mm;height:42mm;display:flex;align-items:center;justify-content:center;flex:none}.header-books svg{width:100%;height:100%}.student-name{height:10mm;display:flex;align-items:center;font-size:12pt!important;padding:1mm 3mm!important;border:0!important;border-bottom:.5mm dotted #17458d!important;background:#fff}.student-name strong{margin-left:2mm;text-decoration:underline;text-underline-offset:1mm}.report-title{height:14mm!important;margin-top:2mm!important;border:1mm solid #d6a51e;border-radius:9mm!important;background:linear-gradient(90deg,#06398d,#1769c8)!important;box-shadow:0 .6mm 1mm #b9a15a;font-size:14pt!important;padding:0 5mm!important}.test-table{margin-top:3mm!important;font-size:9pt!important;border-collapse:separate!important;border-spacing:0;overflow:hidden;border:1mm solid #16458f;border-radius:3mm}.test-table th,.test-table td{padding:1.5mm .8mm!important;border: .25mm solid #16458f!important;font-weight:900!important}.test-table th{background:#cce7ff!important;color:#082f78!important}.test-table .max-head{background:#dceeff!important;font-size:7pt!important}.test-table .score-head{background:#ffe500!important;color:#111!important;font-size:6.5pt!important;line-height:1.05!important}.test-table td.score-test{background:#fff2a6!important;color:#111!important;font-size:11pt!important}.test-table td.subject{font-size:9pt!important}.test-table td.max-total,.test-table td.subject-total{font-size:12pt!important;font-weight:900!important}.test-table .grand-total td{background:#073b91!important;color:#fff!important;font-size:12pt!important}.test-table .grand-total td:nth-child(2){background:#06317c!important}.result-band{margin-top:3mm!important;border:1mm solid #d6a51e!important;border-radius:4mm!important;overflow:hidden;background:linear-gradient(90deg,#063b91,#1769c8)!important;box-shadow:0 .5mm 1mm #bca65e}.result-band div{font-size:14pt!important}.result-band strong{font-size:17pt!important;color:#b21e1e!important;border-radius:2mm;margin:1mm}.approval{display:flex;align-items:center;justify-content:space-between;position:relative;min-height:48mm;margin-top:3mm!important;padding:3mm 5mm!important;border:.6mm solid #9ac5e8;border-radius:5mm;background:linear-gradient(120deg,#f5faff,#fff)}.approval-lines{width:100%;font-size:10.5pt;line-height:2.1}.approval-lines p{margin:0;white-space:nowrap}.approval-icon{display:inline-flex;width:8mm;height:8mm;align-items:center;justify-content:center;border:.6mm solid #16458f;border-radius:50%;font-size:15pt;color:#16458f;font-weight:900;margin-right:1mm}.stamp-line{min-width:38mm!important}.design-footer{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;width:100%!important;height:39mm!important;z-index:2!important;display:block!important;padding:0!important;border:0!important;border-radius:0!important;overflow:visible!important;box-shadow:none!important;background-size:100% 100%!important;background-position:center!important;background-repeat:no-repeat!important}.school-head,.student-name,.report-title,.test-table,.result-band,.approval{position:relative;z-index:1}@media print{.test-page{overflow:hidden}.outer-gold-frame{break-inside:avoid}}</style></head><body>'+pages+'<script>window.onload=()=>setTimeout(()=>window.print(),500);<\/script></body></html>');w.document.close();
  }  async function validateSchoolBulletinTests(sid,cls,trim){
    const pupil=state.students.find(s=>studentId(s)===String(sid))||(typeof selectedStudent!=='undefined'&&selectedStudent&&studentId(selectedStudent)===String(sid)?selectedStudent:null);
    if(!pupil){const message='Impossible de vérifier les tests : élève introuvable dans la liste de la classe.';status('tests',message);alert(message);return false;}
    const records=await getTestRecordsForClass(cls,trim);
    const message=testBulletinReadiness(records,[pupil]);
    if(message){status('tests',message);alert('Bulletin scolaire non disponible. '+message);return false;}
    return true;
  }
  async function syncBulletinScores(studentId,cls,trim){
    if(!studentId||!cls||!trim)return;
    const branch=branchForClass(cls)||teacherBranch(),base=basePath('tests',cls,trim);
    try{
      await ensureTermMeta(cls,trim);
      const [testsSnap,examSnap]=await Promise.all([db.ref(base+'/tests').once('value'),db.ref(base+'/exam').once('value')]);
      const tests=testsSnap.val()||{},exam=(examSnap.val()||{}).scores?.[studentId]||{};
      subjectsPrimary().forEach((sub,idx)=>{
        const values=Object.values(tests).map(t=>t?.scores?.[studentId]?.[sub.key]).filter(v=>v!==undefined&&v!==null&&v!=='').map(Number).filter(Number.isFinite);
        if(values.length){const avg=values.reduce((a,b)=>a+b,0)/values.length;setV('si-t'+trim+'-test-'+idx,Number(avg.toFixed(2)));}
        if(exam[sub.key]!==undefined&&exam[sub.key]!==null)setV('si-t'+trim+'-ex-'+idx,Number(exam[sub.key]));
      });
      recalculate();
    }catch(e){console.warn('Synchronisation tests/examen vers bulletin impossible',e);}
  }
  async function refreshAssignedStudents(){
    state.students=getAssignedPrimaryStudents();
    ['tests','exam'].forEach(type=>{fillTeacherHeader(type);fillClassOptions(type);fillQuickOptions(type);});
    if(!state.students.length){
      ['tests','exam'].forEach(type=>{const pre=pagePrefix(type);status(type,'Aucune classe primaire détectée. Vérifiez que les élèves sont bien attribués à votre compte et que leur classe est renseignée.');const body=$(pre+'-table-body');if(body)body.innerHTML='<tr><td colspan="20" class="pa-empty">Aucune classe disponible pour cet enseignant.</td></tr>';});
      return;
    }
    await Promise.all([loadTypeData('tests'),loadTypeData('exam')]);
  }

const testPalmaresPath=(c,t,id)=>'primary_test_palmares/'+pathSegment(branchForClass(c)||teacherBranch())+'/'+pathSegment(currentYear())+'/'+pathSegment(c)+'/T'+t+'/'+id;
async function createTestPalmares(){
 const c=currentClass('tests'),t=currentTrim('tests');if(!c){status('tests','Aucune classe attribuée à cet enseignant.');return;}
 try{await saveAll('tests');const max=subjectsPrimary().reduce((a,s)=>a+maxFor(s,'tests'),0);
 const rows=state.students.filter(s=>norm(classOf(s))===norm(c)).map(s=>{const id=studentId(s),sc=state.testScores[id]||{},total=subjectsPrimary().reduce((a,x)=>a+(Number(sc[x.key])||0),0),filled=subjectsPrimary().some(x=>sc[x.key]!==undefined&&sc[x.key]!==null&&sc[x.key]!=='');return{id,name:studentName(s),class:c,branch:branchForClass(c)||branchOf(s),total,maximum:max,percentage:filled?Number((total/max*100).toFixed(2)):0,scores:sc};}).sort((a,b)=>b.percentage-a.percentage||a.name.localeCompare(b.name,'fr'));
 let rank=0,last=null;rows.forEach((x,i)=>{if(x.percentage!==last)rank=i+1;x.rank=rank;last=x.percentage;});
 await db.ref(testPalmaresPath(c,t,state.testId)).set({type:'TEST_PALMARES',testId:state.testId,testLabel:state.testLabel,class:c,branch:branchForClass(c)||teacherBranch(),academicYear:currentYear(),trimester:t,teacherId:auth.currentUser?.uid||'',teacherName:teacherDisplay(),createdAt:Date.now(),students:rows});
 state.testPalmares=true;renderTable('tests');status('tests','✓ Palmarès du test créé. Les bulletins sont maintenant disponibles.');
 }catch(e){console.error(e);status('tests','Impossible de créer le palmarès : '+(e.message||e));}
}
function showTestPalmaresNotice(message){const page=$('palmares-page'),body=$('palmares-body');if(!page||!body)return;let box=$('test-palmares-inline-notice');if(!box){box=document.createElement('div');box.id='test-palmares-inline-notice';box.className='pt-inline-notice';body.parentNode.insertBefore(box,body);}box.innerHTML='<div class="pt-inline-notice-text"><strong>Palmarès des tests</strong><span>'+esc(message)+'</span></div><button type="button" class="pt-inline-notice-action" onclick="window.showPage(\'tests\')">Aller à Tests</button>';box.style.display='flex';}
async function openTestBulletin(id){const cls=currentClass('tests')||$('class-select')?.value||'',trim=currentTrim('tests')||$('trimester-select')?.value||'1',testId=$('palmares-test-select')?.value||state.testId;try{const snap=await db.ref(testPalmaresPath(cls,trim,testId)).once('value'),rec=snap.val();if(!rec){window.showPage('palmares');$('palmares-kind').value='tests';showTestPalmaresNotice('Ce palmarès n’est pas encore créé. Créez d’abord le palmarès de ce test dans la page Tests pour pouvoir imprimer les bulletins.');return;}state.testId=testId;state.testLabel=rec.testLabel||'Test';state.testScores={};(rec.students||[]).forEach(s=>{state.testScores[s.id]=s.scores||{};});state.testPalmares=true;printStudent('tests',id);}catch(e){window.showPage('palmares');showTestPalmaresNotice('Le bulletin ne peut pas être ouvert pour le moment : '+(e.message||e));}}
async function loadTestPalmares(){
 const c=currentClass('tests')||$('class-select')?.value||'',t=currentTrim('tests')||$('trimester-select')?.value||'1',id=$('palmares-test-select')?.value||state.testId,b=$('palmaresTable');if(!b)return;
 const row=(cls,msg)=>'<tr class="pt-table-message-row"><td colspan="9"><div class="pt-table-message '+cls+'">'+msg+'</div></td></tr>';
 if(!c){b.innerHTML=row('pt-message-info','Sélectionnez une classe dans la page Tests pour afficher son palmarès.');return;}
 b.innerHTML=row('pt-message-loading','<span class="pt-loading-spinner"></span><span>Chargement du palmarès…</span>');
 try{const s=await db.ref(testPalmaresPath(c,t,id)).once('value'),r=s.val();if(!r||!Array.isArray(r.students)){b.innerHTML=row('pt-message-info','Aucun palmarès enregistré pour ce test. Créez-le depuis la page Tests.');return;}
 if(!r.students.length){b.innerHTML=row('pt-message-info','Le palmarès existe, mais aucun élève avec des notes n’est disponible.');return;}
 b.innerHTML=r.students.map(x=>'<tr><td>'+esc(x.rank??'—')+'</td><td>'+esc(x.name)+'</td><td>'+esc(x.class)+'</td><td>'+esc(x.branch||'')+'</td><td>'+Number(x.total||0)+'/'+Number(x.maximum||0)+'</td><td>'+Number(x.percentage||0).toFixed(1)+'%</td><td>'+mention(Number(x.percentage||0))+'</td><td>—</td><td><button class="btn btn-gold" onclick="primaryOpenTestBulletin(\''+esc(x.id)+'\')">Bulletin test</button></td></tr>').join('');
 }catch(e){console.error('Chargement palmarès test:',e);b.innerHTML=row('pt-message-error','Impossible de charger le palmarès : '+esc(e.message||e));}
}
function showConfirmModal(message){return new Promise(resolve=>{let modal=$('pt-confirm-action-modal');if(!modal){modal=document.createElement('div');modal.id='pt-confirm-action-modal';modal.className='pt-modal-backdrop';modal.innerHTML='<div class="pt-modal-card" role="dialog" aria-modal="true"><div class="pt-modal-eyebrow">EDEN SMART • CONFIRMATION</div><h3>Confirmer l’action</h3><p class="pt-confirm-message"></p><div class="pt-modal-actions"><button type="button" class="pt-modal-cancel">Annuler</button><button type="button" class="pt-modal-confirm">Confirmer</button></div></div>';document.body.appendChild(modal);}modal.querySelector('.pt-confirm-message').textContent=message;const yes=modal.querySelector('.pt-modal-confirm'),no=modal.querySelector('.pt-modal-cancel');const close=v=>{modal.classList.remove('is-open');yes.removeEventListener('click',onYes);no.removeEventListener('click',onNo);modal.removeEventListener('click',onOutside);resolve(v);};const onYes=()=>close(true),onNo=()=>close(false),onOutside=e=>{if(e.target===modal)close(false);};yes.addEventListener('click',onYes);no.addEventListener('click',onNo);modal.addEventListener('click',onOutside);modal.classList.add('is-open');});}
function showCreateTestModal(suggested){
    return new Promise(resolve=>{
      let modal=$('primary-create-test-modal');
      if(!modal){modal=document.createElement('div');modal.id='primary-create-test-modal';modal.className='pt-modal-backdrop';modal.innerHTML='<div class="pt-modal-card" role="dialog" aria-modal="true" aria-labelledby="pt-modal-title"><div class="pt-modal-icon"><i class="fas fa-clipboard-check"></i></div><div class="pt-modal-eyebrow">EDEN SMART • ÉVALUATIONS</div><h3 id="pt-modal-title">Créer un nouveau test</h3><p>Donnez un nom clair à cette évaluation. Les notes seront enregistrées pour l’année scolaire active.</p><label for="pt-new-test-name">Nom du test</label><input id="pt-new-test-name" type="text" maxlength="60" placeholder="Ex. Test 2"><div class="pt-modal-actions"><button type="button" class="pt-modal-cancel">Annuler</button><button type="button" class="pt-modal-confirm"><i class="fas fa-plus"></i> Créer le test</button></div></div>';document.body.appendChild(modal);}
      const input=$('pt-new-test-name'),ok=modal.querySelector('.pt-modal-confirm'),cancel=modal.querySelector('.pt-modal-cancel');input.value=suggested||'Nouveau test';
      const close=value=>{modal.classList.remove('is-open');ok.removeEventListener('click',submit);cancel.removeEventListener('click',dismiss);modal.removeEventListener('click',outside);input.removeEventListener('keydown',key);resolve(value);};
      const submit=()=>{const v=input.value.trim();if(!v){input.focus();input.classList.add('is-invalid');return;}close(v);};
      const dismiss=()=>close('');const outside=e=>{if(e.target===modal)dismiss();};const key=e=>{if(e.key==='Enter')submit();if(e.key==='Escape')dismiss();};
      ok.addEventListener('click',submit);cancel.addEventListener('click',dismiss);modal.addEventListener('click',outside);input.addEventListener('keydown',key);modal.classList.add('is-open');setTimeout(()=>{input.focus();input.select();},80);
    });
  }
  async function loadActiveAcademicYear(){
    try{
      const [termSnap,yearSnap]=await Promise.all([
        db.ref('settings/termConfig').once('value'),
        db.ref('schoolSettings/activeAcademicYear').once('value')
      ]);
      const config=termSnap.val()||{};
      const configuredYear=String(config.academicYear||yearSnap.val()||'').trim();
      if(/^\d{4}-\d{4}$/.test(configuredYear))state.academicYear=configuredYear;
      else state.academicYear=schoolYear();
      const configuredTrim=String(config.trimester??config.trimestre??'').trim();
      if(['1','2','3'].includes(configuredTrim)){
        const select=$('pe-trim');
        if(select)select.value=configuredTrim;
        document.querySelectorAll('[data-exam-trim]').forEach(button=>{
          const active=button.dataset.examTrim===configuredTrim;
          button.classList.toggle('active',active);
          button.setAttribute('aria-pressed',active?'true':'false');
        });
      }
    }catch(e){console.warn('Configuration de trimestre/année indisponible pour Tests/Examen:',e);state.academicYear=schoolYear();}
    ['tests','exam'].forEach(fillTeacherHeader);return state.academicYear;
  }
  function init(){
    const originalShow=window.showPage;
    window.showPage=function(page){
      const pages={form:'form-page',tests:'primary-tests-page',exam:'primary-exam-page',palmares:'palmares-page',myclass:'myclass-page'};
      Object.entries(pages).forEach(([key,id])=>{if($(id))$(id).style.display=page===key?'block':'none';});
      document.querySelectorAll('.page-tab').forEach((b,i)=>b.classList.toggle('active',i===({form:0,tests:1,exam:2,palmares:3,myclass:4}[page])));
      if(page==='palmares'&&$('palmares-kind')?.value==='tests')loadTestPalmares();else if(page==='palmares'&&typeof loadPalmares==='function')loadPalmares();
      if(page==='myclass'&&typeof window.loadMyClassView==='function')window.loadMyClassView();
      if(page==='tests'||page==='exam'){if(!state.students.length)state.students=getAssignedPrimaryStudents();refreshAssignedStudents();}
    };
    ['pt-class','pt-trim','pe-class','pe-trim'].forEach(id=>$(id)?.addEventListener('change',()=>{
      if(id==='pe-trim')document.querySelectorAll('[data-exam-trim]').forEach(button=>{
        const active=button.dataset.examTrim===$('pe-trim').value;
        button.classList.toggle('active',active);
        button.setAttribute('aria-pressed',active?'true':'false');
      });
      loadTypeData(id.startsWith('pt')?'tests':'exam');
    }));
    $('pt-test-select')?.addEventListener('change',async()=>{state.testId=$('pt-test-select').value;await loadTypeData('tests');});$('palmares-kind')?.addEventListener('change',()=>{const q=$('palmares-kind').value==='tests';$('palmares-test-wrap').style.display=q?'block':'none';$('palmares-standard-controls').style.display=q?'none':'flex';if(q)loadTestPalmares();else loadPalmares();});$('palmares-test-select')?.addEventListener('change',loadTestPalmares);
    const oldLoad=window.loadStudents;
    if(typeof oldLoad==='function')window.loadStudents=async function(){await oldLoad();await refreshAssignedStudents();};
    const getBulletinTrim=()=>typeof window.getPrimaryBulletinTrim==='function'?window.getPrimaryBulletinTrim():String(document.querySelector('.trim-btn.active')?.dataset?.trim||document.querySelector('.trim-btn.active')?.getAttribute('data-trim')||1);
    const oldLoadScores=window.loadStudentScores;
    if(typeof oldLoadScores==='function')window.loadStudentScores=async function(sid,cls){await oldLoadScores(sid,cls);const trim=getBulletinTrim();if(trim&&sid&&cls)await syncBulletinScores(sid,cls,trim);};
    const oldSelectTrim=window.selectTrim;
    if(typeof oldSelectTrim==='function')window.selectTrim=function(t){oldSelectTrim(t);if(selectedStudent)syncBulletinScores(selectedStudent._id||selectedStudent.id,classOf(selectedStudent),String(t));};
    const oldSave=window.saveBulletin;
    if(typeof oldSave==='function')window.saveBulletin=async function(){
      const sid=selectedStudent?._id||selectedStudent?.id,cls=selectedStudent?classOf(selectedStudent):'',trim=getBulletinTrim();
      if(!isAnnualMode&&sid&&trim){
        if(!await validateSchoolBulletinTests(sid,cls,trim))return;
        await syncBulletinScores(sid,cls,trim);
      }
      return oldSave();
    };
    const oldPreview=window.previewAndPrint;
    if(typeof oldPreview==='function')window.previewAndPrint=async function(){
      const sid=selectedStudent?._id||selectedStudent?.id,cls=selectedStudent?classOf(selectedStudent):'',trim=getBulletinTrim();
      if(!isAnnualMode&&sid&&trim){
        if(!await validateSchoolBulletinTests(sid,cls,trim))return;
        await syncBulletinScores(sid,cls,trim);
      }
      return oldPreview();
    };
    window.primaryValidateSchoolBulletinTests=validateSchoolBulletinTests;
    window.primarySelectExamTrim=selectExamTrim;
    window.primaryCreateTest=createTest;window.primaryCreateTestPalmares=createTestPalmares;window.primaryOpenTestBulletin=openTestBulletin;window.loadTestPalmares=loadTestPalmares;window.primaryRemoveTest=removeTest;window.primarySaveTestScores=()=>saveAll('tests');window.primarySaveExamScores=()=>saveAll('exam');
    window.primaryLoadTests=()=>loadTypeData('tests');window.primaryApplyQuick=quickApply;window.primaryPrintStudent=(type,id)=>type==='tests'?openTestBulletin(id):printStudent(type,id);window.primaryPrintClass=printClass;
    window.primaryEnableScore=input=>{if(!input)return;input.readOnly=false;input.focus();input.select();};
    window.primaryDisableScore=input=>{if(input)input.readOnly=true;};
    window.primaryScoreInput=scheduleScoreSave;
    window.primaryScoreKeydown=(e,input)=>{if(e.key!=='Tab')return;const col=input.dataset.sub,row=input.closest('tr'),target=e.shiftKey?row?.previousElementSibling:row?.nextElementSibling,next=target?.querySelector('input[data-sub="'+col+'"]');if(next){e.preventDefault();next.focus();next.select();}};
    // Keep the exam trimester and school year synchronized with Comptable > Term Configuration.
    if(typeof db!=='undefined')db.ref('settings/termConfig').on('value',snap=>{
      const config=snap.val()||{};
      const year=String(config.academicYear||'').trim();
      const trim=String(config.trimester??config.trimestre??'').trim();
      let changed=false;
      if(/^\d{4}-\d{4}$/.test(year)&&state.academicYear!==year){state.academicYear=year;changed=true;}
      if(['1','2','3'].includes(trim)&&$('pe-trim')&&$('pe-trim').value!==trim){
        $('pe-trim').value=trim;
        document.querySelectorAll('[data-exam-trim]').forEach(button=>{
          const active=button.dataset.examTrim===trim;
          button.classList.toggle('active',active);
          button.setAttribute('aria-pressed',active?'true':'false');
        });
        changed=true;
      }
      if(changed){
        fillTeacherHeader('tests');fillTeacherHeader('exam');
        Promise.all([loadTypeData('tests'),loadTypeData('exam')]);
      }
    });
    // Refresh after Firebase auth/profile and the teacher's assigned-student list are ready.
    if(typeof auth!=='undefined'&&auth.onAuthStateChanged)auth.onAuthStateChanged(user=>{if(user)loadActiveAcademicYear().then(async()=>{if(typeof window.loadStudents==='function')await window.loadStudents();else await refreshAssignedStudents();});});
    if(typeof currentTeacher!=='undefined'&&currentTeacher)loadActiveAcademicYear().then(()=>refreshAssignedStudents());
  }
  document.addEventListener('DOMContentLoaded',init);
})();

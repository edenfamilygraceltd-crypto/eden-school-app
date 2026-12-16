
// ===== FIREBASE =====
const FC={apiKey:"AIzaSyApUFNELOfgIe7rWEek9GLS9EIphNW09-A",authDomain:"edensmart-app.firebaseapp.com",databaseURL:"https://edensmart-app-default-rtdb.firebaseio.com",projectId:"edensmart-app",storageBucket:"edensmart-app.firebasestorage.app",messagingSenderId:"1093120876724",appId:"1:1093120876724:web:bc37448cadd18d651c77e1"};
firebase.initializeApp(FC);
const db=firebase.database();
const auth=firebase.auth();

function handleImageFallback(img) {
  if (!img) return;
  img.onerror = null;
  img.src = 'https://via.placeholder.com/40x40.png?text=Image+manquante';
}

// No named query helpers needed with compat API; use ref().orderByChild().equalTo() directly.

// ===== SUBJECTS =====
const LOWER_LEVEL_SUBJECTS=[
  {name:'MATHEMATIQUES',testMax:100,exMax:100},{name:'ENGLISH',testMax:100,exMax:100},{name:'KINYARWANDA',testMax:60,exMax:60},{name:'FRANÃ‡AIS',testMax:50,exMax:50},{name:'SCIENCE ET I.C.T',testMax:80,exMax:80},{name:'ET. SOCI ET RELIG',testMax:80,exMax:80},{name:'ART ET CULTURE',testMax:20,exMax:20},{name:'EDUCATION PHYS',testMax:10,exMax:10}
];
const UPPER_LEVEL_SUBJECTS=[
  {name:'MATHEMATICS',testMax:100,exMax:100},{name:'KINYARWANDA',testMax:100,exMax:100},{name:'ENGLISH',testMax:100,exMax:100},{name:'FRENCH',testMax:100,exMax:100},{name:'S.T.E',testMax:100,exMax:100},{name:'S.R.E',testMax:100,exMax:100},{name:'ART',testMax:30,exMax:30},{name:'P.E.D',testMax:20,exMax:20}
];
let SUBJECTS=LOWER_LEVEL_SUBJECTS.map(s=>({...s}));
let SUBJECTS_EXAM=LOWER_LEVEL_SUBJECTS.slice(0,6).map(s=>s.name);
let TRIM_MAX_GRAND=SUBJECTS.reduce((sum,s)=>sum+s.testMax+s.exMax,0);
let ANNUAL_MAX_GRAND=TRIM_MAX_GRAND*3;
function isUpperLevelTeacher(teacher=currentTeacher){const type=String(teacher?.bulletinType||teacher?.reportCardType||'').toLowerCase().replace(/[\s-]+/g,'_');return type==='upper'||type==='upper_level';}
function applyTeacherBulletinType(teacher=currentTeacher){const upper=isUpperLevelTeacher(teacher);SUBJECTS=(upper?UPPER_LEVEL_SUBJECTS:LOWER_LEVEL_SUBJECTS).map(s=>({...s}));SUBJECTS_EXAM=upper?UPPER_LEVEL_SUBJECTS.slice(0,6).map(s=>s.name):LOWER_LEVEL_SUBJECTS.slice(0,6).map(s=>s.name);TRIM_MAX_GRAND=SUBJECTS.reduce((sum,s)=>sum+s.testMax+s.exMax,0);ANNUAL_MAX_GRAND=TRIM_MAX_GRAND*3;return upper;}

// ===== STATE =====
let currentStep=1,currentTrim=null,currentTeacher=null;
let allStudents=[],filteredStudents=[],selectedStudent=null;
window.getPrimaryBulletinTrim=()=>isAnnualMode?'annuel':String(currentTrim||1);
let conduiteVal='',allBulletins=[],rankedStudents=[];
let isAnnualMode=false;
let isTrimEditMode=false;
let activePrimaryAcademicYear='';
function primaryPathKey(value){return String(value||'').trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'')||'unknown';}
function primaryBranchFor(student=selectedStudent){return String(currentTeacher?.branch||currentTeacher?.branche||currentTeacher?.branchName||currentTeacher?.schoolBranch||document.getElementById('student-branch')?.value||student?.branch||student?.branche||student?.branchName||student?.schoolBranch||'').trim();}
function primaryYear(){return activePrimaryAcademicYear||String(document.getElementById('school-year')?.value||getSchoolYear()).trim();}
function primaryBulletinsClassPath(className,student=selectedStudent){return 'primary_bulletins/'+primaryPathKey(primaryBranchFor(student))+'/'+primaryPathKey(primaryYear())+'/'+primaryPathKey(className);}
function primaryBulletinPath(className,studentId,student=selectedStudent){return primaryBulletinsClassPath(className,student)+'/'+String(studentId||'');}
function primaryAnnualBulletinPath(className,studentId,student=selectedStudent){return 'primary_annual_bulletins/'+primaryPathKey(primaryBranchFor(student))+'/'+primaryPathKey(primaryYear())+'/'+primaryPathKey(className)+'/'+String(studentId||'');}
async function loadPrimaryAcademicYear(){try{const snap=await db.ref('schoolSettings/activeAcademicYear').once('value');const y=String(snap.val()||'').trim();activePrimaryAcademicYear=y.includes('-')&&y.split('-').every(part=>/^\d{4}$/.test(part))?y:getSchoolYear().replace(/[â€“â€”]/g,'-');}catch(e){console.warn('AnnÃ©e scolaire active indisponible',e);activePrimaryAcademicYear=getSchoolYear().replace('â€“','-');}const input=document.getElementById('school-year');if(input)input.value=activePrimaryAcademicYear;return activePrimaryAcademicYear;}

// ===== TRIMESTRE =====
function selectTrim(t){
  isAnnualMode=false;
  currentTrim=t;
  document.querySelectorAll('.trim-btn').forEach((b,i)=>b.classList.toggle('active',i+1===t));
  const annualBtn=document.getElementById('annual-btn');
  if(annualBtn)annualBtn.classList.remove('active');
  syncTrimModificationMode(t);
  highlightActiveTrim();
}

function updateSaveButtonMode(){
  const btn=document.getElementById('save-bulletin-btn');
  if(!btn)return;
  btn.textContent=isTrimEditMode?'âœï¸ Modifier le bulletin':'ðŸ’¾ Enregistrer dans Firebase';
}

async function syncTrimModificationMode(trim){
  if(!trim||!selectedStudent){
    isTrimEditMode=false;
    updateSaveButtonMode();
    return;
  }

  try{
    const studentClass=(selectedStudent.classes||selectedStudent.classe||selectedStudent.class||document.getElementById('student-class').value||'');
    const className=normalizeClass(studentClass);
    if(!className){
      isTrimEditMode=false;
      updateSaveButtonMode();
      return;
    }

    const snap=await db.ref(primaryBulletinPath(className,selectedStudent._id,selectedStudent)).once('value');
    if(!snap.exists()){
      isTrimEditMode=false;
      updateSaveButtonMode();
      return;
    }

    const bulletin=snap.val()||{};
    const trimKey=`t${trim}`;
    let hasTrimData=false;

    if(Array.isArray(bulletin.scores)){
      bulletin.scores.forEach((row,idx)=>{
        const tr=(row&&row[trimKey])||{};
        const t=Number(tr.test)||0;
        const e=Number(tr.ex)||0;
        if(t>0||e>0)hasTrimData=true;
        setV(`si-${trimKey}-test-${idx}`,t||'');
        setV(`si-${trimKey}-ex-${idx}`,e||'');
      });
    }

    isTrimEditMode=hasTrimData;
    updateSaveButtonMode();
    recalculate();
    if(hasTrimData)toast(`âœï¸ Mode modification activÃ© (${trim}e trimestre)`,'');
  }catch(e){
    isTrimEditMode=false;
    updateSaveButtonMode();
    console.error('Erreur syncTrimModificationMode:',e);
  }
}

function showAnnualBulletin() {
  if (!selectedStudent) {
    toast('Veuillez d\'abord sÃ©lectionner un Ã©lÃ¨ve', 'error');
    return;
  }

  isAnnualMode = true;
  currentTrim = null;
  isTrimEditMode = false;
  updateSaveButtonMode();
  document.querySelectorAll('.trim-btn').forEach((b,i)=>b.classList.toggle('active',i===3));
  highlightActiveTrim();

  const studentClass = selectedStudent.classes || selectedStudent.classe || selectedStudent.class || '';
  const className = normalizeClass(studentClass);

  if (!className) {
    toast('Classe de l\'Ã©lÃ¨ve non trouvÃ©e', 'error');
    return;
  }

  toast('Chargement des bulletins annuels de la classe...', '');

  // Charger les donnÃ©es de tous les Ã©lÃ¨ves de la classe
  const refPath = primaryBulletinsClassPath(className,selectedStudent);
  db.ref(refPath).once('value').then(snap => {
    if (!snap.exists()) {
      toast('Aucun bulletin trouvÃ© pour cette classe', 'error');
      return;
    }

    const classData = snap.val();
    const annualStudents = [];

    // Traiter chaque Ã©lÃ¨ve de la classe
    Object.keys(classData).forEach(studentId => {
      const studentBulletin = classData[studentId];
      const t1 = roundDecimal(studentBulletin.trim1Total || 0);
      const t2 = roundDecimal(studentBulletin.trim2Total || 0);
      const t3 = roundDecimal(studentBulletin.trim3Total || 0);
      const totalAnnual = roundDecimal(t1 + t2 + t3);
      const averageAnnual = roundDecimal(totalAnnual / 3);

      // Trouver le nom de l'Ã©lÃ¨ve
      const student = allStudents.find(s => s._id === studentId);
      const studentName = student ? getStudentName(student) : `Ã‰lÃ¨ve ${studentId}`;

      annualStudents.push({
        studentId,
        studentName,
        place: studentBulletin.annualPlace || studentBulletin.place || null,
        trimestre1: {
          total: t1,
          percentage: studentBulletin.trim1Pct || formatDecimal((t1 || 0) / 1000 * 100),
          place: studentBulletin.trim1Place || 'â€”'
        },
        trimestre2: {
          total: t2,
          percentage: studentBulletin.trim2Pct || formatDecimal((t2 || 0) / 1000 * 100),
          place: studentBulletin.trim2Place || 'â€”'
        },
        trimestre3: {
          total: t3,
          percentage: studentBulletin.trim3Pct || formatDecimal((t3 || 0) / 1000 * 100),
          place: studentBulletin.trim3Place || 'â€”'
        },
        annuel: {
          total: totalAnnual,
          percentage: studentBulletin.annualPct || studentBulletin.annualPctFinal || formatDecimal(totalAnnual / 3000 * 100),
          place: studentBulletin.annualPlace || studentBulletin.place || 'â€”',
          average: averageAnnual
        },
        scores: studentBulletin.scores || []
      });
    });

    // Trier par place manuelle si existante, sinon par total dÃ©croissant
    annualStudents.sort((a, b) => {
      const pa = a.place || Number.MAX_SAFE_INTEGER;
      const pb = b.place || Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return (b.annuel.total || 0) - (a.annuel.total || 0);
    });

    // DÃ©finir le rang d'affichage
    annualStudents.forEach((student, index) => {
      student.rank = student.place || index + 1;
    });

    // Trouver l'Ã©lÃ¨ve sÃ©lectionnÃ©
    const selectedAnnualData = annualStudents.find(s => s.studentId === selectedStudent._id);

    if (!selectedAnnualData) {
      toast('Bulletin annuel non trouvÃ© pour cet Ã©lÃ¨ve', 'error');
      return;
    }

    // Afficher les donnÃ©es dans la section notes
    displayAnnualData(selectedAnnualData, annualStudents);

    // Naviguer vers l'Ã©tape 3 (notes)
    goStep(3);

    toast('âœ… Bulletins annuels chargÃ©s avec succÃ¨s !', 'success');

  }).catch(e => {
    console.error(e);
    toast('Erreur lors du chargement des bulletins annuels', 'error');
  });
}

// ===== PARTICLES =====
(()=>{const c=document.getElementById('particles');for(let i=0;i<18;i++){const d=document.createElement('div');d.className='p';const sz=Math.random()*6+2;d.style.cssText=`width:${sz}px;height:${sz}px;left:${Math.random()*100}%;background:${Math.random()>.5?'#c8a84b':'#3b82f6'};animation-duration:${8+Math.random()*12}s;animation-delay:${Math.random()*10}s;`;c.appendChild(d);}})();

// ===== STEPPER =====
const STEPS=[{label:'Ã‰lÃ¨ve',icon:'<i class="fa-solid fa-user"></i>'},{label:'Trimestre',icon:'<i class="fa-solid fa-calendar-days"></i>'},{label:'Notes',icon:'<i class="fa-solid fa-chart-column"></i>'},{label:'Infos',icon:'<i class="fa-solid fa-clipboard-list"></i>'},{label:'Valider',icon:'<i class="fa-solid fa-circle-check"></i>'}];
function renderStepper(){
  const el=document.getElementById('stepper');el.innerHTML='';
  STEPS.forEach((s,i)=>{
    const n=i+1,isDone=n<currentStep,isActive=n===currentStep;
    const item=document.createElement('div');item.className='step-item';
    item.innerHTML=`<div class="step-circle ${isDone?'done':isActive?'active':''}">${isDone?'âœ“':s.icon}</div><div class="step-label ${isDone?'done':isActive?'active':''}">${s.label}</div>`;
    el.appendChild(item);
    if(i<STEPS.length-1){const conn=document.createElement('div');conn.className='step-connector'+(isDone?' done':'');el.appendChild(conn);}
  });
}

// ===== UTILS =====
function toast(msg,type=''){const w=document.getElementById('toastWrap');const d=document.createElement('div');d.className='toast '+type;d.textContent=msg;w.appendChild(d);setTimeout(()=>d.remove(),3500);}
function getStudentName(s){if(s.name)return s.name.trim();const first=(s.firstName||s.prenom||'').trim();const last=(s.lastName||s.nom||'').trim();return `${first} ${last}`.trim()||'Ã‰lÃ¨ve inconnu';}
function normalize(v){return(v||'').toString().trim().toLowerCase();}
function normalizeClass(c){return(c||'').toString().trim().toLowerCase().replace(/[^a-z0-9]/g,'');}
function normalizeSection(s){return(s||'').toString().trim().toLowerCase().replace(/level/g,'section');}
function parsePlaceValue(raw){
  const value = (raw||'').toString().trim();
  if(!value) return null;
  if(value.includes('/')){
    const num = parseInt(value.split('/')[0], 10);
    return Number.isInteger(num) ? num : null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}
function parseClasses(raw){if(Array.isArray(raw))return raw.map(v=>normalize(v)).filter(Boolean);return(raw||'').toString().split(',').map(v=>normalize(v)).filter(Boolean);}
function teacherName(t){return(t?.name||`${t?.firstName||''} ${t?.lastName||''}`.trim()||'Enseignant').trim();}
// Function to truncate to 1 decimal place without rounding and use period as decimal separator
function formatDecimal(num) {
  if (typeof num !== 'number' || isNaN(num)) return '0.0';
  // Truncate to 1 decimal place (floor the number multiplied by 10, then divide by 10)
  const truncated = Math.floor(num * 10) / 10;
  // Convert to string with period as decimal separator
  return truncated.toString().replace(',', '.');
}
function roundDecimal(num) {
  return Math.round((Number(num) || 0) * 10) / 10;
}
function grade(p){if(p>=80)return'D1';if(p>=75)return'C2';if(p>=70)return'C3';if(p>=60)return'C4';if(p>=55)return'C5';if(p>=50)return'P6';if(p>=45)return'P7';if(p>=40)return'P8';return'P9';}
function getSchoolYear(){const d=new Date();const y=d.getFullYear();const start=d.getMonth()>=8?y:y-1;return start+'â€“'+(start+1);}

// ===== MODAL =====
function showModal(icon,title,msg,btns){
  document.getElementById('modalIcon').textContent=icon;document.getElementById('modalTitle').textContent=title;
  document.getElementById('modalMsg').textContent=msg;
  const bc=document.getElementById('modalBtns');bc.innerHTML='';
  btns.forEach(b=>{const btn=document.createElement('button');btn.className='btn '+b.cls;btn.textContent=b.label;btn.onclick=()=>{document.getElementById('alertModal').classList.remove('visible');b.action&&b.action();};bc.appendChild(btn);});
  document.getElementById('alertModal').classList.add('visible');
}

// ===== NAV =====
function goStep(n){
  if(n===2&&!selectedStudent&&!document.getElementById('student-name-input').value.trim()){toast('Veuillez entrer le nom de l\'Ã©lÃ¨ve','error');return;}
  if(n===3&&!currentTrim&&!isAnnualMode){toast('Veuillez sÃ©lectionner un trimestre','error');return;}
  if(n===5)buildSummary();
  currentStep=n;renderStepper();
  document.querySelectorAll('.step-panel').forEach(p=>p.classList.remove('visible'));
  const panel=document.getElementById('panel-'+n);if(panel){panel.classList.add('visible');panel.scrollIntoView({behavior:'smooth',block:'start'});}
  if(n===3)highlightActiveTrim();
}

function showPage(p){
  const pages={
    form:['form-page'],
    tests:['primary-tests-page','primary-test-page','tests-page'],
    exam:['primary-exam-page'],
    palmares:['palmares-page'],
    myclass:['myclass-page']
  };
  ['form','tests','exam','palmares','myclass'].forEach(key=>{
    (pages[key]||[]).forEach(id=>{
      const el=document.getElementById(id);
      if(el)el.style.display=key===p?(key==='form'?'block':'block'):'none';
    });
  });
  document.querySelectorAll('.page-tab').forEach(t=>t.classList.toggle('active',t.getAttribute('onclick')===`showPage('${p}')`));
  if(p==='palmares')loadPalmares();
  if(p==='myclass')loadMyClassView();
}
window.showPage = showPage;


async function loadMyClassView(){
  const filter=document.getElementById('myclass-class-filter');
  const classes=[...new Set((filteredStudents||[]).map(s=>String(s.classe||s.class||s.classes||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
  if(filter){const selected=filter.value;filter.innerHTML='<option value="">Toutes mes classes</option>'+classes.map(c=>'<option value="'+escapeHtml(c)+'">'+escapeHtml(c)+'</option>').join('');filter.value=classes.includes(selected)?selected:'';}
  const teacherClasses=Array.isArray(currentTeacher?.classes)?currentTeacher.classes:[currentTeacher?.classes||currentTeacher?.classe||currentTeacher?.class||''];
  const label=document.getElementById('myclass-class-label');if(label)label.textContent=teacherClasses.filter(Boolean).join(', ')||classes.join(', ')||'Aucune classe assignÃ©e';
  renderMyClass();
}
function renderMyClass(){
  const tbody=document.getElementById('myclass-table-body');if(!tbody)return;
  const q=(document.getElementById('myclass-search')?.value||'').trim().toLowerCase();
  const cls=(document.getElementById('myclass-class-filter')?.value||'').trim().toLowerCase();
  const rows=(filteredStudents||[]).filter(s=>{const name=getStudentName(s).toLowerCase();const sc=String(s.classe||s.class||s.classes||'').trim().toLowerCase();return (!q||name.includes(q))&&(!cls||sc===cls);});
  const male=rows.filter(s=>String(s.gender||'').toUpperCase()==='M').length,female=rows.filter(s=>String(s.gender||'').toUpperCase()==='F').length;
  document.getElementById('myclass-total').textContent=rows.length;document.getElementById('myclass-male').textContent=male;document.getElementById('myclass-female').textContent=female;
  if(!rows.length){tbody.innerHTML='<tr><td colspan="6" style="text-align:center;padding:20px;">Aucun Ã©lÃ¨ve trouvÃ© dans vos classes.</td></tr>';return;}
  tbody.innerHTML=rows.map(s=>{
    const id=String(s._id||s.id||''),sdms=s.sdmsCode||s.sdms_code||'',gender=String(s.gender||'').toUpperCase()==='M'?'GarÃ§on':String(s.gender||'').toUpperCase()==='F'?'Fille':'â€”';
    return '<tr>'+
      '<td>'+escapeHtml(getStudentName(s))+'</td>'+
      '<td>'+escapeHtml(s.classe||s.class||s.classes||'')+'</td>'+
      '<td>'+gender+'</td>'+
      '<td>'+escapeHtml(s.parentName||s.parent||'â€”')+'<br><small>'+escapeHtml(s.phone||s.phoneParent||'â€”')+'</small></td>'+
      '<td><div class="myclass-sdms-cell"><span class="myclass-sdms-value">'+(sdms?escapeHtml(sdms):'<em>Non renseignÃ©</em>')+'</span><button type="button" class="myclass-icon-btn edit" onclick="editMyClassStudent(&quot;'+escapeJs(id)+'&quot;)" title="Modifier les informations et le SDMS"><i class="fa-solid fa-pen"></i></button></div></td>'+
      '<td><div class="myclass-actions"><button type="button" class="myclass-action-btn transfer" onclick="transferMyClassStudent(&quot;'+escapeJs(id)+'&quot;)"><i class="fa-solid fa-right-left"></i><span>TransfÃ©rer</span></button><button type="button" class="myclass-icon-btn bulletin" onclick="selectMyClassStudent(&quot;'+escapeJs(id)+'&quot;)" title="CrÃ©er le bulletin"><i class="fa-solid fa-file-lines"></i></button></div></td>'+
      '</tr>';
  }).join('');
  document.getElementById('myclass-count').textContent=rows.length+' Ã©lÃ¨ve(s) affichÃ©(s) Â· '+filteredStudents.length+' Ã©lÃ¨ve(s) assignÃ©(s)';
}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function escapeJs(value){return String(value??'').replace(/\\/g,'\\\\').replace(/'/g,"\\'");}
function myClassFormModal({title,description='',fields=[],confirmText='Enregistrer',danger=false}) {
  return new Promise(resolve=>{
    const overlay=document.createElement('div');
    overlay.className='myclass-modal-overlay';
    overlay.innerHTML='<div class="myclass-modal" role="dialog" aria-modal="true"><div class="myclass-modal-head"><div class="myclass-modal-icon"><i class="fa-solid fa-pen-to-square"></i></div><div><h3></h3><p></p></div><button type="button" class="myclass-modal-close" aria-label="Fermer">&times;</button></div><form class="myclass-modal-form"><div class="myclass-modal-fields"></div><div class="myclass-modal-error" aria-live="polite"></div><div class="myclass-modal-footer"><button type="button" class="myclass-modal-cancel">Annuler</button><button type="submit" class="myclass-modal-submit"></button></div></form></div>';
    const titleEl=overlay.querySelector('h3'),descEl=overlay.querySelector('.myclass-modal-head p'),fieldsEl=overlay.querySelector('.myclass-modal-fields'),form=overlay.querySelector('form');
    titleEl.textContent=title;descEl.textContent=description;overlay.querySelector('.myclass-modal-submit').textContent=confirmText;
    if(danger)overlay.querySelector('.myclass-modal-submit').classList.add('danger');
    fields.forEach((field,index)=>{
      const wrap=document.createElement('label');wrap.className='myclass-modal-field';wrap.innerHTML='<span></span>';
      wrap.querySelector('span').textContent=field.label;
      let input;
      if(field.type==='select'){
        input=document.createElement('select');
        (field.options||[]).forEach(option=>{const opt=document.createElement('option');opt.value=option.value;opt.textContent=option.label;input.appendChild(opt);});
      }else if(field.type==='textarea'){input=document.createElement('textarea');input.rows=3;}
      else{input=document.createElement('input');input.type=field.type||'text';}
      input.name=field.name;input.value=field.value??'';input.placeholder=field.placeholder||'';input.required=!!field.required;
      if(field.readonly)input.readOnly=true;
      wrap.appendChild(input);fieldsEl.appendChild(wrap);
      if(index===0)setTimeout(()=>input.focus(),80);
    });
    let finished=false;
    const close=result=>{if(finished)return;finished=true;document.removeEventListener('keydown',onKey);overlay.remove();resolve(result);};
    const onKey=e=>{if(e.key==='Escape')close(null);};
    document.addEventListener('keydown',onKey);
    overlay.addEventListener('click',e=>{if(e.target===overlay)close(null);});
    overlay.querySelector('.myclass-modal-close').onclick=()=>close(null);
    overlay.querySelector('.myclass-modal-cancel').onclick=()=>close(null);
    form.onsubmit=e=>{e.preventDefault();const values={};fields.forEach(f=>{const el=form.elements.namedItem(f.name);values[f.name]=el.value.trim();if(f.required&&!values[f.name])el.focus();});if(fields.some(f=>f.required&&!values[f.name])){overlay.querySelector('.myclass-modal-error').textContent='Veuillez remplir tous les champs obligatoires.';return;}close(values);};
    document.body.appendChild(overlay);
  });
}
async function myClassConfirmModal({title,description,confirmText='Confirmer',danger=false}){
  const result=await myClassFormModal({title,description,confirmText,danger,fields:[]});
  return result!==null;
}

async function openAddMyClassStudent(){
  if(!auth.currentUser){toast('Connectez-vous avant dâ€™ajouter un Ã©lÃ¨ve.','error');return;}
  const teacher=currentTeacher||{};
  const branch=String(teacher.branch||teacher.branche||teacher.schoolBranch||teacher.branchName||'').trim();
  let assigned=teacher.classes||teacher.classe||teacher.class||[];
  assigned=Array.isArray(assigned)?assigned:String(assigned).split(',');
  assigned=[...new Set(assigned.map(c=>String(c||'').trim()).filter(Boolean))];
  if(!branch){toast('La branche de votre profil enseignant est introuvable.','error');return;}
  if(!assigned.length){toast('Aucune classe ne vous est assignÃ©e. Contactez la Direction.','error');return;}
  const activeFilter=document.getElementById('myclass-class-filter')?.value||'';
  const form=await myClassFormModal({title:'Ajouter un Ã©lÃ¨ve',description:'Le nouvel Ã©lÃ¨ve sera enregistrÃ© dans votre branche et dans la classe choisie.',confirmText:'Enregistrer lâ€™Ã©lÃ¨ve',fields:[
    {name:'name',label:'Nom complet de lâ€™Ã©lÃ¨ve',required:true,placeholder:'PrÃ©nom et nom'},
    {name:'className',label:'Classe',type:'select',value:assigned.includes(activeFilter)?activeFilter:assigned[0],options:assigned.map(c=>({value:c,label:c}))},
    {name:'gender',label:'Sexe',type:'select',value:'',options:[{value:'',label:'SÃ©lectionner'},{value:'M',label:'GarÃ§on'},{value:'F',label:'Fille'}]},
    {name:'sdms',label:'Code SDMS',placeholder:'Code SDMS (facultatif)'},
    {name:'parent',label:'Nom du parent / tuteur'},
    {name:'phone',label:'TÃ©lÃ©phone du parent',type:'tel'},
    {name:'address',label:'Adresse'},
    {name:'email',label:'Adresse e-mail du parent',type:'email'}
  ]});
  if(!form)return;
  const name=form.name.trim();
  if(!name){toast('Veuillez saisir le nom complet de lâ€™Ã©lÃ¨ve.','error');return;}
  const parts=name.split(/\s+/),firstName=parts.shift()||'',lastName=parts.join(' ');
  const now=new Date().toISOString();
  const record={name,firstName,lastName,classe:form.className,class:form.className,classes:form.className,branch,branche:branch,schoolBranch:branch,section:teacher.section||teacher.sectionName||teacher.branchSection||'primaire',gender:form.gender,sdmsCode:form.sdms.trim(),sdms_code:form.sdms.trim(),parentName:form.parent.trim(),parent:form.parent.trim(),phone:form.phone.trim(),phoneParent:form.phone.trim(),address:form.address.trim(),adresse:form.address.trim(),email:form.email.trim(),teacherId:auth.currentUser.uid,teacherName:teacherName(teacher),academicYear:getSchoolYear(),status:'active',createdAt:now,updatedAt:now,createdBy:auth.currentUser.uid};
  try{
    const ref=db.ref('students').push();
    await ref.set(record);
    toast('Ã‰lÃ¨ve ajoutÃ© avec succÃ¨s dans '+form.className+'.','success');
    await loadStudents();
    await loadMyClassView();
  }catch(error){
    console.error('Erreur ajout Ã©lÃ¨ve My Class:',error);
    toast('Impossible dâ€™ajouter lâ€™Ã©lÃ¨ve : '+(error.message||error),'error');
  }
}

async function editMyClassStudent(studentId){
  const student=filteredStudents.find(s=>String(s._id||s.id)===String(studentId));
  if(!student)return toast('Ã‰lÃ¨ve introuvable.','error');
  const form=await myClassFormModal({title:'Modifier les informations de lâ€™Ã©lÃ¨ve',description:'Mettez Ã  jour les coordonnÃ©es et le code SDMS.',confirmText:'Enregistrer les modifications',fields:[
    {name:'name',label:'Nom complet de lâ€™Ã©lÃ¨ve',value:getStudentName(student),required:true},
    {name:'sdms',label:'Code SDMS',value:student.sdmsCode||student.sdms_code||''},
    {name:'parent',label:'Nom du parent / tuteur',value:student.parentName||student.parent||''},
    {name:'phone',label:'TÃ©lÃ©phone du parent',value:student.phone||student.phoneParent||'',type:'tel'},
    {name:'gender',label:'Sexe',type:'select',value:String(student.gender||'').toUpperCase(),options:[{value:'',label:'Non prÃ©cisÃ©'},{value:'M',label:'GarÃ§on (M)'},{value:'F',label:'Fille (F)'}]},
    {name:'address',label:'Adresse',value:student.address||student.adresse||''},
    {name:'email',label:'Adresse e-mail',value:student.email||'',type:'email'}
  ]});
  if(!form)return;
  const {name,sdms,parent,phone,gender,address,email}=form;
  const parts=name.trim().split(' ').filter(Boolean),first=parts.shift()||'',last=parts.join(' ');
  const updates={name:name.trim(),firstName:first,lastName:last,sdmsCode:sdms.trim(),sdms_code:sdms.trim(),parentName:parent.trim(),parent:parent.trim(),phone:phone.trim(),phoneParent:phone.trim(),gender:gender.trim().toUpperCase(),address:address.trim(),adresse:address.trim(),email:email.trim(),updatedAt:new Date().toISOString(),updatedBy:auth.currentUser?.uid||''};
  try{await db.ref('students/'+studentId).update(updates);Object.assign(student,updates);renderMyClass();toast('Informations de lâ€™Ã©lÃ¨ve et SDMS mis Ã  jour.','success');}
  catch(error){console.error(error);toast('Erreur de mise Ã  jour : '+(error.message||error),'error');}
}
function selectMyClassStudent(studentId){
  const student=filteredStudents.find(s=>String(s._id||s.id)===String(studentId));if(!student)return toast('Ã‰lÃ¨ve introuvable.','error');
  selectedStudent=student;const name=document.getElementById('student-name-input');if(name)name.value=getStudentName(student);
  const cls=document.getElementById('student-class');if(cls)cls.value=student.classe||student.class||student.classes||'';
  const branch=document.getElementById('student-branch');if(branch)branch.value=student.branch||student.branche||primaryBranchFor(student);
  showPage('form');goStep(1);toast(getStudentName(student)+' sÃ©lectionnÃ© pour le bulletin.','success');
}
async function transferMyClassStudent(studentId){
  const student=filteredStudents.find(s=>String(s._id||s.id)===String(studentId));
  if(!student)return toast('Ã‰lÃ¨ve introuvable.','error');
  const oldBranch=String(student.branch||student.branche||student.branchName||primaryBranchFor(student)||'').trim();
  const oldClass=String(student.classe||student.class||student.classes||'').trim();
  const branches=['Kacyiru','Gisozi','Kimisagara'];
  const branchForm=await myClassFormModal({title:'TransfÃ©rer un Ã©lÃ¨ve',description:'Choisissez la branche de destination.',confirmText:'Continuer',fields:[{name:'branch',label:'Branche de destination',type:'select',value:branches.includes(oldBranch)?oldBranch:branches[0],options:branches.map(x=>({value:x,label:x}))}]});
  if(!branchForm)return;
  const newBranch=branchForm.branch;
  let classRows=[];
  try{const snap=await db.ref('classes').once('value');if(snap.exists())snap.forEach(c=>classRows.push({id:c.key,...(c.val()||{})}));}
  catch(e){console.warn('Classes node indisponible; fallback sur les classes chargÃ©es.',e);}
  let options=classRows.filter(c=>String(c.branch||c.branche||c.branchName||c.schoolBranch||'').trim().toLowerCase()===newBranch.toLowerCase()).map(c=>String(c.name||c.className||c.class||c.classe||c.id||'').trim()).filter(Boolean);
  if(!options.length)options=[...new Set((filteredStudents||[]).filter(s=>String(s.branch||s.branche||s.branchName||primaryBranchFor(s)||'').trim().toLowerCase()===newBranch.toLowerCase()).map(s=>String(s.classe||s.class||s.classes||'').trim()).filter(Boolean))];
  options=[...new Set(options)].sort((a,b)=>a.localeCompare(b,'fr'));
  const classForm=await myClassFormModal({title:'Classe de destination',description:'Classes disponibles : '+(options.join(', ')||'Saisissez la classe souhaitÃ©e'),confirmText:'Continuer',fields:[{name:'className',label:'Nouvelle classe',value:newBranch===oldBranch?oldClass:(options[0]||''),placeholder:'Ex. P2A',required:true}]});
  if(!classForm)return;
  const newClass=classForm.className;
  if(newBranch===oldBranch&&newClass===oldClass)return toast('Choisissez une destination diffÃ©rente de la classe actuelle.','info');
  const transferForm=await myClassFormModal({title:'Confirmer le transfert',description:getStudentName(student)+' : '+oldClass+' ('+oldBranch+') â†’ '+newClass+' ('+newBranch+')',confirmText:'Confirmer le transfert',fields:[
    {name:'year',label:'AnnÃ©e acadÃ©mique',value:student.academicYear||student.anneeAcademique||primaryYear(),required:true},
    {name:'reason',label:'Motif du transfert',value:'Transfert de classe'}
  ]});
  if(!transferForm)return;
  const year=transferForm.year,reason=transferForm.reason,now=new Date().toISOString(),updates={};
  ['classe','class','classes'].forEach(k=>updates['students/'+studentId+'/'+k]=newClass);
  ['branch','branche'].forEach(k=>updates['students/'+studentId+'/'+k]=newBranch);
  ['academicYear','anneeAcademique'].forEach(k=>updates['students/'+studentId+'/'+k]=year);
  const history=Array.isArray(student.transferHistory)?student.transferHistory:[];
  updates['students/'+studentId+'/transferHistory']=history.concat([{from:{branch:oldBranch,class:oldClass,academicYear:student.academicYear||student.anneeAcademique||''},to:{branch:newBranch,class:newClass,academicYear:year},reason,date:now,by:auth.currentUser?.email||auth.currentUser?.uid||''}]);
  const ref=db.ref('studentTransfers').push();
  updates['studentTransfers/'+ref.key]={studentId,studentName:getStudentName(student),fromBranch:oldBranch,fromClass:oldClass,toBranch:newBranch,toClass:newClass,academicYear:year,reason,transferredAt:now,transferredBy:auth.currentUser?.uid||''};
  try{await db.ref().update(updates);toast('Transfert effectuÃ© : '+oldClass+' â†’ '+newClass+'.','success');await loadStudents();await loadMyClassView();}
  catch(error){console.error(error);toast('Erreur pendant le transfert : '+(error.message||error),'error');}
}
function exportMyClassPDF(){
  const q=(document.getElementById('myclass-search')?.value||'').trim().toLowerCase();
  const cls=(document.getElementById('myclass-class-filter')?.value||'').trim().toLowerCase();
  const rows=(filteredStudents||[]).filter(s=>{const name=getStudentName(s).toLowerCase(),sc=String(s.classe||s.class||s.classes||'').trim().toLowerCase();return (!q||name.includes(q))&&(!cls||sc===cls);});
  if(!rows.length)return toast('Aucun Ã©lÃ¨ve Ã  exporter.','error');
  const hidden=new Set(['_id','id','transferHistory','createdAt','updatedAt','updatedBy','sdmsCodeUpdatedAt','sdmsCodeUpdatedBy']);
  const keys=[...new Set(rows.flatMap(s=>Object.keys(s||{})))].filter(k=>!hidden.has(k)&&!k.startsWith('_')).sort((a,b)=>{
    const priority=['name','firstName','lastName','sdmsCode','sdms_code','branch','branche','classe','class','classes','gender','dateOfBirth','birthDate','parentName','parent','phone','phoneParent','email','address','adresse','academicYear'];
    const ai=priority.indexOf(a),bi=priority.indexOf(b);return (ai<0?999:ai)-(bi<0?999:bi)||a.localeCompare(b);
  });
  const label=k=>({name:'Nom complet',firstName:'PrÃ©nom',lastName:'Nom',sdmsCode:'Code SDMS',sdms_code:'Code SDMS (ancien)',branch:'Branche',branche:'Branche',classe:'Classe',class:'Classe',classes:'Classes',gender:'Sexe',dateOfBirth:'Date de naissance',birthDate:'Date de naissance',parentName:'Parent / tuteur',parent:'Parent',phone:'TÃ©lÃ©phone',phoneParent:'TÃ©lÃ©phone parent',email:'E-mail',address:'Adresse',adresse:'Adresse',academicYear:'AnnÃ©e scolaire',anneeAcademique:'AnnÃ©e acadÃ©mique'}[k]||k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()));
  const value=v=>{if(v===null||v===undefined||v==='')return 'â€”';if(typeof v==='object')return JSON.stringify(v);return String(v);};
  const esc=v=>escapeHtml(value(v));
  const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Liste complÃ¨te des Ã©lÃ¨ves - Eden Family School</title><style>body{font-family:Arial,sans-serif;color:#111;padding:22px}h1{font-size:20px;margin:0 0 5px}p{margin:0 0 18px;color:#555;font-size:12px}table{width:100%;border-collapse:collapse;font-size:9px}th,td{border:1px solid #999;padding:5px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#e8edf3}tr{page-break-inside:avoid}@media print{body{padding:0}@page{size:landscape;margin:10mm}}</style></head><body><h1>Eden Family School â€” Informations complÃ¨tes des Ã©lÃ¨ves</h1><p>'+rows.length+' Ã©lÃ¨ve(s) Â· Export du '+new Date().toLocaleDateString('fr-FR')+'</p><table><thead><tr>'+keys.map(k=>'<th>'+escapeHtml(label(k))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(s=>'<tr>'+keys.map(k=>'<td>'+esc(s[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table><script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>';
  const win=window.open('','_blank');if(!win)return toast('Autorisez les fenÃªtres pop-up pour exporter le PDF.','error');
  win.document.open();win.document.write(html);win.document.close();
}

// ===== PROFILE =====
async function loadUserProfile(uid,email){
  let snap=null;
  if(uid)snap=await db.ref(`teachers/${uid}`).once('value');
  if((!snap||!snap.exists())&&email)snap=await db.ref('teachers').orderByChild('email').equalTo(email).once('value');
  if(snap&&snap.exists()){
    if(uid&&snap.key===uid)return{id:uid,uid,...snap.val()};
    let t=null;snap.forEach(c=>{t={id:c.key,uid:uid||c.key,...c.val()};});if(t)return t;
  }
  if(uid){const us=await db.ref(`users/${uid}`).once('value');if(us.exists())return{id:uid,uid,...us.val()};}
  return null;
}

// ===== GET ACCESSIBLE STUDENTS - Same logic as teacher_clean.html =====
async function getAccessibleStudents(students) {
  if (!Array.isArray(students)) {
    students = [];
  }

  if (!currentTeacher) {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      return [];
    }

    try {
      const userSnap = await db.ref(`users/${uid}`).once('value');
      if (userSnap.exists()) {
        currentTeacher = userSnap.val();
        currentTeacher.uid = uid;
      } else {
        return [];
      }
    } catch (e) {
      return [];
    }
  }

  const teacherBranch = (currentTeacher.branche || currentTeacher.branch || currentTeacher.schoolBranch || currentTeacher.branchName || '').toString().toLowerCase().trim();

  let teacherClassesRaw = currentTeacher.classe || currentTeacher.class || currentTeacher.classes || '';
  let teacherClasses = [];

  if (Array.isArray(teacherClassesRaw)) {
    teacherClasses = teacherClassesRaw;
  } else if (typeof teacherClassesRaw === 'string') {
    teacherClasses = teacherClassesRaw.split(',').map(c => c.trim()).filter(Boolean);
  } else if (teacherClassesRaw !== null && teacherClassesRaw !== undefined) {
    teacherClasses = [String(teacherClassesRaw).trim()];
  }

  teacherClasses = teacherClasses.map(c => c.toLowerCase().trim()).filter(Boolean);

  const matchedStudents = [];

  students.forEach((student) => {
    const studentBranch = (student.branche || student.branch || student.schoolBranch || student.branchName || '').toString().toLowerCase().trim();
    const studentClass = (student.classe || student.class || student.classes || '').toString().toLowerCase().trim();

    const branchMatch = studentBranch === teacherBranch;
    const classMatch = teacherClasses.length === 0 ? true : teacherClasses.includes(studentClass);

    if (branchMatch && classMatch) {
      matchedStudents.push(student);
    }
  });

  return matchedStudents;
}

// ===== STUDENTS =====
async function loadStudents(){
  const uid = auth.currentUser?.uid;
  if (!uid) {
    toast('Utilisateur non connectÃ©', 'error');
    return;
  }

  try {
    // Charger le profil enseignant puis appliquer les mÃªmes rÃ¨gles d'accÃ¨s que teacher_clean.html.
    const teacher = await loadUserProfile(uid, auth.currentUser?.email) || {};
    currentTeacher = { ...teacher, uid };

    // My Class dans teacher_clean.html charge les Ã©lÃ¨ves puis filtre par branche et classes assignÃ©es.
    const teacherSnapshot = await db.ref('students').once('value');
    allStudents = [];
    const teacherStudents = [];
    if (teacherSnapshot.exists()) {
      teacherSnapshot.forEach(c => {
        const studentRecord = { _id: c.key, id: c.key, ...c.val() };
        allStudents.push(studentRecord);
        teacherStudents.push(studentRecord);
      });
    }

    const teacherBranch = (teacher.branch || teacher.branche || teacher.schoolBranch || teacher.branchName || "").toString().toLowerCase().trim();
    let teacherClasses = teacher.classes || teacher.classe || teacher.class || null;

    if (Array.isArray(teacherClasses)) {
      teacherClasses = teacherClasses.map(c => c.toString().toLowerCase().trim()).filter(Boolean);
    } else if (teacherClasses) {
      teacherClasses = teacherClasses.toString().split(',').map(c => c.toString().toLowerCase().trim()).filter(Boolean);
    } else {
      teacherClasses = [];
    }

    const teacherSection = (teacher.section || teacher.sectionName || teacher.branchSection || "primaire").toString().toLowerCase().trim();

    console.log("Teacher:", teacher);
    console.log("Raw teacher students:", teacherStudents.length);

    const normalizeSection = (val) => {
      if (!val) return "";
      val = val.toString().toLowerCase().trim();
      if (val.includes("primaire")) return "primaire";
      if (val.includes("maternelle")) return "maternelle";
      return val;
    };

    // ðŸ”¥ SECONDARY FILTERING: Branch + Section + Classes
    filteredStudents = teacherStudents.filter(student => {
      console.log("Filtering student:", student);

      const studentBranch = (student.branch || student.branche || student.schoolBranch || student.branchName || "").toString().toLowerCase().trim();
      const studentClass = (student.classes || student.classe || student.class || "").toString().toLowerCase().trim();
      const studentSection = normalizeSection(student.section || student.level || student.levelName || "");

      // Branch match
      if (studentBranch !== teacherBranch) {
        console.log(`Branch mismatch: ${studentBranch} !== ${teacherBranch}`);
        return false;
      }

      // Section match (cms compatible)
      if (studentSection) {
        if (studentSection !== teacherSection) {
          console.log("Section mismatch:", studentSection, "!=", teacherSection);
          return false;
        }
      }

      // Classes match
      let matchClass = false;
      if (!teacherClasses || teacherClasses.length === 0) {
        matchClass = true;
      } else if (Array.isArray(teacherClasses)) {
        matchClass = teacherClasses.includes(studentClass);
        console.log(`Array classes check: ${teacherClasses} includes ${studentClass} = ${matchClass}`);
      } else {
        matchClass = teacherClasses.toString().trim() === studentClass;
        console.log(`String classes check: ${teacherClasses} === ${studentClass} = ${matchClass}`);
      }

      if (!matchClass) {
        console.log(`Class mismatch for student ${student.name || 'unnamed'}`);
        return false;
      }

      return true;
    });

    console.log("Filtered students:", filteredStudents);

    // Sort by class then by student name
    filteredStudents.sort((a, b) => {
      const ca = (a.classe || a.class || a.classes || '').toString().toLowerCase().trim();
      const cb = (b.classe || b.class || b.classes || '').toString().toLowerCase().trim();
      if (ca !== cb) return ca.localeCompare(cb, 'fr');
      return getStudentName(a).localeCompare(getStudentName(b), 'fr');
    });

    // 4. CALCULER POURCENTAGES ET CLASSEMENT
    const classBulletinCache = {};
    for (const cls of teacherClasses) {
      const classKey = normalizeClass(cls);
      if (!classKey) continue;
      try {
        const bulletinsSnap = await db.ref(primaryBulletinsClassPath(classKey)).once('value');
        if (bulletinsSnap.exists()) {
          bulletinsSnap.forEach(b => {
            classBulletinCache[b.key] = b.val();
          });
        }
      } catch (e) {
        console.warn('Impossible de charger les bulletins de classe', classKey, e);
      }
    }

    filteredStudents = filteredStudents.map(student => {
      const studentId = student._id || student.id || '';
      const studentClass = (student.classe || student.class || student.classes || '').toString().toLowerCase().trim();
      const rawBulletin = classBulletinCache[studentId] || {};
      const total = Number(rawBulletin.annualTotal || rawBulletin.total || 0);
      const max = Number(rawBulletin.maxGrand || rawBulletin.max || 1000);
      const percentage = max > 0 ? formatDecimal((total / max) * 100) : '0.0';
      const placeRaw = rawBulletin.place || '';
      const place = parsePlaceValue(placeRaw);
      const placeLabel = placeRaw || '';
      return {
        ...student,
        studentClass,
        total: total,
        max: max,
        percentage: percentage,
        place: place
      };
    });

    // 5. TRIER PAR PLACE MANUELLE SI DÃ‰FINIE, SINON PAR PERFORMANCE
    filteredStudents.sort((a, b) => {
      const pa = a.place || Number.MAX_SAFE_INTEGER;
      const pb = b.place || Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return b.percentage - a.percentage;
    });

    // 6. ASSIGNER LE RANG POUR AFFICHAGE
    filteredStudents = filteredStudents.map((s, index) => ({ ...s, rank: s.place || index + 1 }));

    renderStudentsTable();
    populateClassFilters();
    updateStudentStats();
    if(document.getElementById('myclass-page')?.style.display!=='none')loadMyClassView();

    toast(`âœ… ${filteredStudents.length} Ã©lÃ¨ve(s) Primaire chargÃ©(s)`, 'success');

  } catch (error) {
    console.error('Erreur lors du chargement des Ã©lÃ¨ves:', error);
    toast('Erreur lors du chargement des Ã©lÃ¨ves', 'error');
  }
}

function reloadStudents(){
  window.location.reload();
}

function renderStudentsTable(){
  const tbody=document.getElementById('students-table-body');
  tbody.innerHTML='';
  
  if(!filteredStudents.length){
    tbody.innerHTML='<tr><td colspan="5" style="text-align:center;color:rgba(255,255,255,.4);padding:20px;">Aucun Ã©lÃ¨ve primaire trouvÃ©</td></tr>';
    return;
  }
  
  filteredStudents.forEach(s=>{
    const name=getStudentName(s);
    const cls=(s.classe||s.class||s.classes||'').toString().trim();
    const rank = s.place || s.rank || '-';
    const rankIcon = rank === 1 ? 'ðŸ¥‡' : rank === 2 ? 'ðŸ¥ˆ' : rank === 3 ? 'ðŸ¥‰' : rank;
    const rowStyle = rank === 1 ? 'background:rgba(255,215,0,0.12);' : rank === 2 ? 'background:rgba(192,192,192,0.1);' : rank === 3 ? 'background:rgba(205,127,50,0.08);' : '';
    const percentage = formatDecimal(s.percentage || 0);

    const tr=document.createElement('tr');
    tr.setAttribute('style', rowStyle);
    tr.innerHTML=`
      <td style="text-align:center;">${rankIcon}</td>
      <td style="text-align:left;padding-left:14px;"><strong>${name}</strong></td>
      <td style="text-align:center;">${cls}</td>
      <td style="text-align:center;"><strong>${percentage}%</strong></td>
      <td style="text-align:center;">
        <button class="btn btn-gold" style="padding:6px 12px;font-size:11px;" onclick="selectStudentFromTable('${s._id}','${name.replace(/'/g,"\\'")}')">
          âžœ SÃ©lectionner
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function filterStudentsTable(){
  const searchVal=(document.getElementById('student-search-input').value||'').toString().toLowerCase().trim();
  const classVal=(document.getElementById('student-class-filter').value||'').toString().toLowerCase().trim();
  
  const tbody=document.getElementById('students-table-body');
  tbody.innerHTML='';
  
  let filtered=filteredStudents.filter(s=>{
    const name=getStudentName(s).toLowerCase();
    const cls=(s.classe||s.class||s.classes||'').toString().toLowerCase().trim();
    const matchesSearch=!searchVal||name.includes(searchVal);
    const matchesClass=!classVal||cls===classVal;
    return matchesSearch&&matchesClass;
  });
  
  if(!filtered.length){
    tbody.innerHTML='<tr><td colspan="5" style="text-align:center;color:rgba(255,255,255,.4);padding:20px;">Aucun rÃ©sultat</td></tr>';
    return;
  }
  
  filtered.forEach(s=>{
    const name=getStudentName(s);
    const cls=(s.classe||s.class||s.classes||'').toString().trim();
    const rankIcon = s.rank===1 ? 'ðŸ¥‡' : s.rank===2 ? 'ðŸ¥ˆ' : s.rank===3 ? 'ðŸ¥‰' : s.rank || '-';
    const rowStyle = s.rank===1 ? 'background:rgba(255,215,0,0.12);' : s.rank===2 ? 'background:rgba(192,192,192,0.1);' : s.rank===3 ? 'background:rgba(205,127,50,0.08);' : '';
    const percentage = formatDecimal(s.percentage || 0);
    const tr=document.createElement('tr');
    tr.setAttribute('style', rowStyle);
    tr.innerHTML=`
      <td style="text-align:center;">${rankIcon}</td>
      <td style="text-align:left;padding-left:14px;"><strong>${name}</strong></td>
      <td style="text-align:center;">${cls}</td>
      <td style="text-align:center;">${percentage}%</td>
      <td style="text-align:center;">
        <button class="btn btn-gold" style="padding:6px 12px;font-size:11px;" onclick="selectStudentFromTable('${s._id}','${name.replace(/'/g,"\\'")}')">
          âžœ SÃ©lectionner
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function selectStudentFromTable(studentId,studentName){
  const student=filteredStudents.find(s=>s._id===studentId);
  if(!student){toast('Ã‰lÃ¨ve non trouvÃ©','error');return;}
  
  selectedStudent=student;
  document.getElementById('student-name-input').value=studentName;
  fillAutoFields();
  
  // Show selected student card
  const card=document.getElementById('selected-student-card');
  const initials=(studentName||'?').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
  document.getElementById('selected-student-initials').textContent=initials;
  document.getElementById('selected-student-name').textContent=studentName;
  const cls=(student.classe||student.class||student.classes||'').toString().trim();
  document.getElementById('selected-student-meta').textContent=`Classe: ${cls}`;
  card.style.display='block';
  
  // Charger les scores existants de cet Ã©lÃ¨ve
  await loadStudentScores(studentId, cls);

  if(currentTrim){
    await syncTrimModificationMode(currentTrim);
  }else{
    isTrimEditMode=false;
    updateSaveButtonMode();
  }
  
  toast('âœ… '+studentName+' sÃ©lectionnÃ©(e)','success');
}

function clearSelectedStudent(){
  selectedStudent=null;
  isTrimEditMode=false;
  updateSaveButtonMode();
  document.getElementById('student-name-input').value='';
  document.getElementById('student-branch').value='';
  document.getElementById('student-class').value='';
  document.getElementById('selected-student-card').style.display='none';
  document.querySelectorAll('.score-inp').forEach(i=>i.value='');
}

// ===== CHARGER LES SCORES EXISTANTS =====
async function loadStudentScores(studentId, studentClass){
  try {
    document.querySelectorAll('.score-inp').forEach(inp=>{inp.value='';inp.disabled=false;});
    const remark=document.getElementById('remarque-delib');if(remark)remark.value='';
    const conduite=document.getElementById('conduite-val');if(conduite)conduite.value='';
    const className = normalizeClass(studentClass || '');
    if(!className) {
      return; // Pas de classe, pas de donnÃ©es Ã  charger
    }

    const bulletinRef = db.ref(primaryBulletinPath(className,studentId,selectedStudent));
    const snap = await bulletinRef.once('value');
    
    if (!snap.exists()) {
      console.log('Aucun bulletin pour cet Ã©lÃ¨ve dans '+primaryYear()+' / '+primaryBranchFor(selectedStudent)+' / '+className);
      const directorEnabled=document.getElementById('director-details-enabled');if(directorEnabled)directorEnabled.checked=false;
      ['director-bulletin-city','director-bulletin-date','director-bulletin-name'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
      toggleDirectorBulletinFields();
      recalculate();
      return; // Les nouvelles donnÃ©es de l'annÃ©e commencent vides
    }

    const bulletin = snap.val();
    console.log('Bulletin chargÃ©:', bulletin);

    // Charger les scores par sujet et par trimestre
    if (bulletin.scores && Array.isArray(bulletin.scores)) {
      bulletin.scores.forEach((scoreRow, idx) => {
        // Charger T1
        if (scoreRow.t1) {
          setV(`si-t1-test-${idx}`, scoreRow.t1.test || '');
          setV(`si-t1-ex-${idx}`, scoreRow.t1.ex || '');
        }
        // Charger T2
        if (scoreRow.t2) {
          setV(`si-t2-test-${idx}`, scoreRow.t2.test || '');
          setV(`si-t2-ex-${idx}`, scoreRow.t2.ex || '');
        }
        // Charger T3
        if (scoreRow.t3) {
          setV(`si-t3-test-${idx}`, scoreRow.t3.test || '');
          setV(`si-t3-ex-${idx}`, scoreRow.t3.ex || '');
        }
      });
    }

    // Charger les autres informations du bulletin
    if (bulletin.remarqueDelib) {
      document.getElementById('remarque-delib').value = bulletin.remarqueDelib;
    }
    if (bulletin.conduite) {
      document.getElementById('conduite-val').value = bulletin.conduite;
      selectConduite(bulletin.conduite);
    }
    if (bulletin.bulletinDate) {
      const dateInput = document.getElementById('bul-date');
      if (dateInput) dateInput.value = bulletin.bulletinDate;
    }
    const directorEnabled=document.getElementById('director-details-enabled');
    if(directorEnabled){directorEnabled.checked=!!bulletin.directorDetailsEnabled;toggleDirectorBulletinFields();}
    const directorCity=document.getElementById('director-bulletin-city');if(directorCity)directorCity.value=bulletin.directorCity||'';
    const directorDate=document.getElementById('director-bulletin-date');if(directorDate)directorDate.value=bulletin.directorDate||'';
    const directorName=document.getElementById('director-bulletin-name');if(directorName)directorName.value=bulletin.directorName||'';

    // Activer les inputs pour modification
    document.querySelectorAll('.score-inp').forEach(inp => {
      inp.disabled = false;
    });

    // Recalculer aprÃ¨s chargement
    recalculate();
    
    toast('âœ… DonnÃ©es de l\'Ã©lÃ¨ve chargÃ©es','success');
  } catch (error) {
    console.error('Erreur lors du chargement des scores:', error);
    toast('DonnÃ©es non trouvÃ©es ou erreur de chargement','warning');
  }
}

function populateClassFilters(){
  const classSet=new Set();
  filteredStudents.forEach(s=>{
    const cls=(s.classe||s.class||s.classes||'').toString().trim();
    if(cls) classSet.add(cls);
  });
  
  const select=document.getElementById('student-class-filter');
  const currentVal=select.value;
  select.innerHTML='<option value="">Toutes les classes</option>';
  
  Array.from(classSet).sort().forEach(cls=>{
    const opt=document.createElement('option');
    opt.value=cls;
    opt.textContent=cls;
    select.appendChild(opt);
  });
  
  select.value=currentVal;
  
  // Also populate class-select for palmares
  const palmaresSelect=document.getElementById('class-select');
  const palmaresCurrentVal=palmaresSelect.value;
  palmaresSelect.innerHTML='<option value="">Toutes les classes</option>';
  
  Array.from(classSet).sort().forEach(cls=>{
    const opt=document.createElement('option');
    opt.value=cls;
    opt.textContent=cls;
    palmaresSelect.appendChild(opt);
  });
  
  palmaresSelect.value=palmaresCurrentVal;
}

function updateStudentStats(){
  const total=filteredStudents.length;
  const males=filteredStudents.filter(s=>(s.gender||s.sexe||'').toLowerCase()==='m').length;
  const females=filteredStudents.filter(s=>(s.gender||s.sexe||'').toLowerCase()==='f').length;
  
  document.getElementById('total-students-count').textContent=total;
  document.getElementById('male-students-count').textContent=males;
  document.getElementById('female-students-count').textContent=females;
}

// ===== AUTOCOMPLETE / FILL AUTO FIELDS =====
function onNameInput(){
  // This function is now just for the read-only field or future extensions
}
function fillAutoFields(){
  if(!selectedStudent)return;
  // Populate with student's branch and class (they are guaranteed to match teacher's due to filtering)
  const studentBranch=selectedStudent.branche||selectedStudent.branch||selectedStudent.branchName||selectedStudent.schoolBranch||'';
  const studentClass=selectedStudent.classes||selectedStudent.classe||selectedStudent.class||'';
  document.getElementById('student-branch').value=studentBranch;
  document.getElementById('student-class').value=studentClass;
  document.getElementById('teacher-name').value=teacherName(currentTeacher);
  document.getElementById('school-year').value=primaryYear();
}
function clearAutoFields(){
  document.getElementById('student-branch').value='';
  document.getElementById('student-class').value='';
}

async function addStudentPrompt(){
  if(!currentTeacher){toast('Profil enseignant non chargÃ©','error');return;}
  const fullName=prompt("Nom complet de l'Ã©lÃ¨ve ?");
  if(!fullName||!fullName.trim()) return;
  const teacherUid=(auth.currentUser&&auth.currentUser.uid)||currentTeacher?.uid||currentTeacher?.id||'';
  const payload={name:fullName.trim(),teacherId:teacherUid,level:'Primaire',createdAt:Date.now()};
  await db.ref('students').push(payload);
  toast('Ã‰lÃ¨ve ajoutÃ© avec succÃ¨s','success');
  await loadStudents();
}

async function editSelectedStudentNamePrompt(){
  if(!selectedStudent||!selectedStudent._id){toast("SÃ©lectionnez d'abord un Ã©lÃ¨ve",'error');return;}
  const currentName=getStudentName(selectedStudent);
  const nextName=prompt("Nouveau nom complet",currentName);
  if(nextName===null) return;
  if(!nextName.trim()){toast('Nom invalide','error');return;}
  await db.ref(`students/${selectedStudent._id}`).update({name:nextName.trim(),updatedAt:Date.now()});
  toast("Nom de l'Ã©lÃ¨ve modifiÃ©",'success');
  await loadStudents();
  const refreshed=filteredStudents.find(s=>s._id===selectedStudent._id);
  if(refreshed){selectedStudent=refreshed;document.getElementById('student-name-input').value=getStudentName(refreshed);fillAutoFields();}
}

// ===== TRIMESTRE =====
function selectTrim(t){
  isAnnualMode=false;
  currentTrim=t;
  document.querySelectorAll('.trim-btn').forEach((b,i)=>b.classList.toggle('active',i+1===t));
  const annualBtn=document.getElementById('annual-btn');
  if(annualBtn)annualBtn.classList.remove('active');
  syncTrimModificationMode(t);
  highlightActiveTrim();
}

function highlightActiveTrim(){
  const labelEl=document.getElementById('trim-label-active');
  if(labelEl)labelEl.textContent=currentTrim?['1er Trimestre','2e Trimestre','3e Trimestre'][currentTrim-1]:'Bulletin Annuel';
  ['th-trim1','th-trim2','th-trim3'].forEach((id,i)=>{
    const th=document.getElementById(id);th.style.background=currentTrim&&i+1===currentTrim?'rgba(200,168,75,.25)':'';th.style.color=currentTrim&&i+1===currentTrim?'var(--gold)':'';
  });
  SUBJECTS.forEach((_,idx)=>{for(let t=1;t<=3;t++){
    const te=document.querySelector(`.si-t${t}-test-${idx}`);
    const ex=document.querySelector(`.si-t${t}-ex-${idx}`);
    if(te)te.disabled=!!currentTrim&&t!==currentTrim;
    if(ex)ex.disabled=!!currentTrim&&t!==currentTrim;
  }});
  // Met Ã  jour total/percent/grade selon le trimestre actif
  recalculate();
}

// ===== SCORES TABLE =====
function buildScoresTable(){
  const tbody=document.getElementById('scores-body');tbody.innerHTML='';
  SUBJECTS.forEach((s,idx)=>{
    const maxTot=s.testMax+s.exMax,anMax=maxTot*3;
    const tr=document.createElement('tr');
    let cols=`<td>${s.name}</td><td>${s.testMax}</td><td>${s.exMax}</td><td>${maxTot}</td>`;
    for(let t=1;t<=3;t++)cols+=`<td><input class="score-inp si-t${t}-test-${idx}" type="number" min="0" max="${s.testMax}" oninput="recalculate()"></td><td><input class="score-inp si-t${t}-ex-${idx}" type="number" min="0" max="${s.exMax}" oninput="recalculate()"></td><td><input class="score-inp si-t${t}-tot-${idx}" type="text" readonly></td>`;
    cols+=`<td id="si-max-${idx}">${anMax}</td><td><input class="score-inp si-an-tot-${idx}" type="text" readonly></td><td><input class="score-inp si-an-pct-${idx}" type="text" readonly></td>`;
    tr.innerHTML=cols;tbody.appendChild(tr);
  });
}
function getV(cls){const el=document.querySelector('.'+CSS.escape(cls));if(!el)return 0;const v=parseFloat(el.value);if(isNaN(v))return 0;const m=parseFloat(el.max);return(!isNaN(m)&&v>m)?m:Math.max(v,0);}
function setV(cls,v){const el=document.querySelector('.'+CSS.escape(cls));if(el)el.value=v!==''&&v!=null?v:'';}
function recalculate(){
  const tri=[0,0,0];
  const activeT=currentTrim; // 1..3 ou null
  const grandMax = activeT ? TRIM_MAX_GRAND : ANNUAL_MAX_GRAND;

  SUBJECTS.forEach((s,idx)=>{
    const maxPerSubjectTrim = s.testMax + s.exMax;
    const maxPerSubjectShown = activeT ? maxPerSubjectTrim : maxPerSubjectTrim*3;
    const maxEl = document.getElementById(`si-max-${idx}`);
    if(maxEl) maxEl.textContent = maxPerSubjectShown;

    let annualLike=0;
    for(let t=1;t<=3;t++){
      const test=getV(`si-t${t}-test-${idx}`);
      const ex=getV(`si-t${t}-ex-${idx}`);
      const tot=test+ex;
      setV(`si-t${t}-tot-${idx}`,tot||'');

      // Quand un trimestre est actif, on ne calcule que celui-ci.
      if(!activeT || t===activeT){
        annualLike += tot;
        tri[t-1] += tot;
      }
    }

    const pct = maxPerSubjectShown ? formatDecimal(annualLike / maxPerSubjectShown * 100) : '';
    setV(`si-an-tot-${idx}`, annualLike || '');
    setV(`si-an-pct-${idx}`, annualLike ? pct + '%' : '');
  });

  const total = tri.reduce((a,b)=>a+b,0);
  const pct = grandMax ? formatDecimal(total / grandMax * 100) : '';
  document.getElementById('disp-total').textContent = total;
  document.getElementById('disp-pct').textContent = total ? pct + '%' : '0%';
  document.getElementById('disp-grade').textContent = total ? grade(parseFloat(pct)) : 'â€”';
  // MAJ des libellÃ©s "Total" / "Max"
  const maxLblEl = document.getElementById('disp-max-lbl');
  const maxValEl = document.getElementById('disp-max');
  const totalLblEl = document.getElementById('disp-total-lbl');
  if(maxValEl) maxValEl.textContent = grandMax;
  if(maxLblEl) maxLblEl.textContent = activeT ? 'Max Trimestre' : 'Max Annuel';
  if(totalLblEl) totalLblEl.textContent = activeT ? 'Total Trimestre' : 'Total Annuel';
}
function collectScores(){
  const activeT=currentTrim; // 1..3 ou null
  const grandMax = activeT ? TRIM_MAX_GRAND : ANNUAL_MAX_GRAND;

  const rows=[];
  const tri=[0,0,0];

  SUBJECTS.forEach((s,idx)=>{
    const maxPerSubjectTrim = s.testMax + s.exMax;
    const maxPerSubjectShown = activeT ? maxPerSubjectTrim : maxPerSubjectTrim*3;

    // RÃ©cupÃ©rer les valeurs avec vÃ©rification stricte
    const t1Test = getV(`si-t1-test-${idx}`);
    const t1Ex = getV(`si-t1-ex-${idx}`);
    const t2Test = getV(`si-t2-test-${idx}`);
    const t2Ex = getV(`si-t2-ex-${idx}`);
    const t3Test = getV(`si-t3-test-${idx}`);
    const t3Ex = getV(`si-t3-ex-${idx}`);

    const t1={test:t1Test,ex:t1Ex};
    const t2={test:t2Test,ex:t2Ex};
    const t3={test:t3Test,ex:t3Ex};
    t1.total=t1.test+t1.ex;
    t2.total=t2.test+t2.ex;
    t3.total=t3.test+t3.ex;

    // Si un trimestre est actif, on ignore les autres (pour ne pas "tirer" 1er/2e quand on est sur 3e).
    if(activeT){
      if(activeT!==1){ t1.test=0; t1.ex=0; t1.total=0; }
      if(activeT!==2){ t2.test=0; t2.ex=0; t2.total=0; }
      if(activeT!==3){ t3.test=0; t3.ex=0; t3.total=0; }
    }

    tri[0]+=t1.total; tri[1]+=t2.total; tri[2]+=t3.total;

    const shownTotal = t1.total + t2.total + t3.total;
    const shownPct = maxPerSubjectShown ? formatDecimal(shownTotal / maxPerSubjectShown * 100) : '0.0';

    rows.push({
      subject:s.name,
      maxTest:s.testMax,
      maxEx:s.exMax,
      maxTotal:s.testMax+s.exMax,
      annualMax: maxPerSubjectShown,
      annualTotal: shownTotal,
      annualPct: shownPct,
      t1,t2,t3
    });
  });

  const totalAnnual = tri[0] + tri[1] + tri[2];
  const annualPct = grandMax ? formatDecimal(totalAnnual / grandMax * 100) : '0.0';
  return { rows, tri, totalAnnual, annualPct, maxGrand: grandMax };
}

// ===== CONDUITE =====
function toggleDirectorBulletinFields(){
  const enabled=!!document.getElementById('director-details-enabled')?.checked;
  const fields=document.getElementById('director-bulletin-fields');
  if(fields)fields.style.display=enabled?'grid':'none';
}

function selectConduite(v){
  conduiteVal=v;document.getElementById('conduite-val').value=v;
  document.querySelectorAll('.conduite-btn').forEach(b=>{
    const map={'EXCELLENT':'excellent','TRÃˆS BIEN':'tres-bien','BIEN':'bien','MÃ‰DIOCRE':'mediocre'};
    const key=b.textContent.includes('EXCELL')?'EXCELLENT':b.textContent.includes('TRÃˆS')?'TRÃˆS BIEN':b.textContent.includes('BIEN')&&!b.textContent.includes('TRÃˆS')?'BIEN':'MÃ‰DIOCRE';
    b.classList.toggle('active',key===v);
  });
}

// ===== SUMMARY =====
function buildSummary(){
  const s=collectScores();
  const activePeriod=currentTrim?(['1er','2e','3e'][currentTrim-1]||'â€”')+' Trimestre':'Bulletin Annuel';
  const maxShown=currentTrim?TRIM_MAX_GRAND:ANNUAL_MAX_GRAND;
  const items=[
    ['Ã‰lÃ¨ve',document.getElementById('student-name-input').value||'â€”'],
    ['Branche',document.getElementById('student-branch').value||'â€”'],
    ['Classe',document.getElementById('student-class').value||'â€”'],
    ['Enseignant',document.getElementById('teacher-name').value||'â€”'],
    ['Trimestre actif',activePeriod],
    ['Total',s.totalAnnual+' / '+(s.maxGrand||maxShown)],
    ['Pourcentage',s.annualPct+'%'],
    ['Grade',grade(s.annualPct)],
    ['Conduite',document.getElementById('conduite-val').value||'â€”'],
    ['Remarque en dÃ©libÃ©ration',document.getElementById('remarque-delib').value||'â€”']
  ];
  document.getElementById('summary-view').innerHTML=`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">${items.map(([l,v])=>`<div style="background:rgba(255,255,255,.04);border:1px solid rgba(200,168,75,.15);border-radius:10px;padding:12px;"><div style="font-size:10px;color:var(--gold);font-weight:700;text-transform:uppercase;letter-spacing:.8px;margin-bottom:4px;">${l}</div><div style="font-size:14px;font-weight:600;">${v}</div></div>`).join('')}</div>`;
}

// ===== SAVE =====
async function saveBulletin(){
  const name=document.getElementById('student-name-input').value.trim();
  if(!name){toast('Nom Ã©lÃ¨ve manquant','error');return;}
  if(isAnnualMode){
    const annualStudentId = selectedStudent?._id || '';
    if(!annualStudentId){
      toast('SÃ©lectionnez un Ã©lÃ¨ve pour enregistrer le bulletin annuel','error');
      return;
    }
    await saveAnnualBulletins(annualStudentId);
    return;
  }
  if(!currentTrim){toast('Veuillez sÃ©lectionner un trimestre','error');return;}

  const scores=collectScores();
  
  // VÃ©rifier qu'au moins une note a Ã©tÃ© entrÃ©e
  const hasSomeScores = scores.rows.some(r => {
    const activeTriumValue = currentTrim === 1 ? r.t1 : currentTrim === 2 ? r.t2 : r.t3;
    return activeTriumValue && (activeTriumValue.test > 0 || activeTriumValue.ex > 0);
  });
  
  if(!hasSomeScores) {
    toast('âš ï¸ Veuillez entrer au moins une note avant de sauvegarder','warning');
    return;
  }
  
  const className = normalizeClass(document.getElementById('student-class').value || '');
  if(!className){toast('Classe manquante','error');return;}

  const studentId = selectedStudent?._id || '';
  if(!studentId){toast('SÃ©lectionnez un Ã©lÃ¨ve existant','error');return;}

  try {
    const bulletinRef = db.ref(primaryBulletinPath(className,studentId,selectedStudent));
    const snap = await bulletinRef.once('value');
    const existing = snap.exists() ? snap.val() : {};

    const existingRows = Array.isArray(existing.scores) ? existing.scores : [];
    const mergedRows = SUBJECTS.map((s,idx)=>{
      const oldRow = existingRows[idx] || {};
      const newRow = scores.rows[idx] || {};

      const row = {
        subject: s.name,
        maxTest: s.testMax,
        maxEx: s.exMax,
        maxTotal: s.testMax + s.exMax,
        t1: oldRow.t1 ? {...oldRow.t1} : {test:0,ex:0,total:0},
        t2: oldRow.t2 ? {...oldRow.t2} : {test:0,ex:0,total:0},
        t3: oldRow.t3 ? {...oldRow.t3} : {test:0,ex:0,total:0}
      };

      // VÃ©rifier que newRow a les propriÃ©tÃ©s t1, t2, t3 avec des valeurs valides
      if(currentTrim===1 && newRow.t1 && (newRow.t1.test !== null || newRow.t1.ex !== null)) {
        row.t1={test:Number(newRow.t1.test||0),ex:Number(newRow.t1.ex||0),total:0};
      }
      if(currentTrim===2 && newRow.t2 && (newRow.t2.test !== null || newRow.t2.ex !== null)) {
        row.t2={test:Number(newRow.t2.test||0),ex:Number(newRow.t2.ex||0),total:0};
      }
      if(currentTrim===3 && newRow.t3 && (newRow.t3.test !== null || newRow.t3.ex !== null)) {
        row.t3={test:Number(newRow.t3.test||0),ex:Number(newRow.t3.ex||0),total:0};
      }

      ['t1','t2','t3'].forEach(k=>{
        row[k].test=Number(row[k].test)||0;
        row[k].ex=Number(row[k].ex)||0;
        row[k].total=roundDecimal(row[k].test + row[k].ex);
      });

    row.annualMax=(s.testMax+s.exMax)*3;
    row.annualTotal=roundDecimal(row.t1.total + row.t2.total + row.t3.total);
    row.annualPct=row.annualMax?formatDecimal(row.annualTotal/row.annualMax*100):'0.0';
    return row;
  });

  // Mise Ã  jour des totaux par trimestre en conservant les autres trimestres existants.
  const trim1Total = roundDecimal(mergedRows.reduce((sum,r)=>sum+(r.t1.total||0),0));
  const trim2Total = roundDecimal(mergedRows.reduce((sum,r)=>sum+(r.t2.total||0),0));
  const trim3Total = roundDecimal(mergedRows.reduce((sum,r)=>sum+(r.t3.total||0),0));

  const annualTotal = roundDecimal(trim1Total + trim2Total + trim3Total);
  const averageScore = roundDecimal(annualTotal / 3);
  const annualPct = averageScore ? formatDecimal(averageScore / TRIM_MAX_GRAND * 100) : '0.0';
  const currentTrimTotal = currentTrim===1 ? trim1Total : currentTrim===2 ? trim2Total : trim3Total;
  const currentTrimPct = formatDecimal((currentTrimTotal / TRIM_MAX_GRAND) * 100);

  // Calcul des pourcentages par trimestre
  const trim1Pct = trim1Total ? formatDecimal(trim1Total / TRIM_MAX_GRAND * 100) : '0.0';
  const trim2Pct = trim2Total ? formatDecimal(trim2Total / TRIM_MAX_GRAND * 100) : '0.0';
  const trim3Pct = trim3Total ? formatDecimal(trim3Total / TRIM_MAX_GRAND * 100) : '0.0';

  const payload={
    studentId,
    academicYear: primaryYear(),
    schoolYear: primaryYear(),
    name: name,
    branch: document.getElementById('student-branch').value || '',
    class: document.getElementById('student-class').value || '',
    teacherId: (auth.currentUser&&auth.currentUser.uid)||currentTeacher?.uid||currentTeacher?.id||'',
    teacherName: document.getElementById('teacher-name').value || '',
    trimestre: currentTrim,
    total: currentTrimTotal,
    average: currentTrimPct,
    createdAt: new Date().toISOString(),
    updatedAt: Date.now(),
    mode: isTrimEditMode ? 'modification' : 'creation',
    remarqueDelib: document.getElementById('remarque-delib').value || '',
    conduite: document.getElementById('conduite-val').value || '',
    sdmsCode: selectedStudent?.sdmsCode || selectedStudent?.sdms_code || selectedStudent?.studentCode || selectedStudent?.student_code || selectedStudent?.code || selectedStudent?.admissionNumber || '',
    directorDetailsEnabled: !!document.getElementById('director-details-enabled')?.checked,
    directorCity: document.getElementById('director-bulletin-city')?.value.trim() || '',
    directorDate: document.getElementById('director-bulletin-date')?.value || '',
    directorName: document.getElementById('director-bulletin-name')?.value.trim() || '',
    bulletinDate: document.getElementById('bul-date').value || new Date().toISOString().split('T')[0],
    annualTotal,
    annualPct,
    maxGrand: ANNUAL_MAX_GRAND,
    trim1Total,
    trim2Total,
    trim3Total,
    // Save current trimester percentage only, preserve existing other trimester percentages
    trim1Pct: currentTrim === 1 ? currentTrimPct : (existing.trim1Pct || null),
    trim2Pct: currentTrim === 2 ? currentTrimPct : (existing.trim2Pct || null),
    trim3Pct: currentTrim === 3 ? currentTrimPct : (existing.trim3Pct || null),
    scores: mergedRows,
    // Preserve any trimester place values already stored so we don't overwrite them when saving notes
    trim1Place: existing.trim1Place || null,
    trim2Place: existing.trim2Place || null,
    trim3Place: existing.trim3Place || null,
    place: existing.place || null // Conserver l'ancien rang si dÃ©jÃ  attribuÃ©
  };
  await bulletinRef.set(payload);
  isTrimEditMode=true;
  updateSaveButtonMode();
  toast('âœ… Bulletin enregistrÃ© dans Firebase','success');
  showModal('âœ…','EnregistrÃ© !','Le bulletin a Ã©tÃ© sauvegardÃ© avec succÃ¨s. CrÃ©er un autre bulletin ?',[{label:'Nouveau bulletin',cls:'btn-gold',action:resetForm},{label:'Voir palmarÃ¨s',cls:'btn-success',action:()=>showPage('palmares')},{label:'Rester ici',cls:'btn-ghost',action:null}]);
  try { localStorage.setItem('edenBulletinUpdated', Date.now().toString()); } catch(e) {}
  } catch(error) {
    console.error('Erreur lors de la sauvegarde du bulletin:', error);
    toast('âŒ Erreur lors de la sauvegarde. VÃ©rifiez les donnÃ©es et rÃ©essayez.','error');
  }
}
function resetForm(){
  currentStep=1;currentTrim=null;selectedStudent=null;conduiteVal='';
  isAnnualMode=false;
  isTrimEditMode=false;
  ['student-name-input','student-branch','student-class','remarque-delib','conduite-val','director-bulletin-city','director-bulletin-date','director-bulletin-name'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  const directorEnabled=document.getElementById('director-details-enabled');if(directorEnabled)directorEnabled.checked=false;toggleDirectorBulletinFields();
  document.querySelectorAll('.score-inp').forEach(i=>i.value='');
  updateSaveButtonMode();
  document.getElementById('selected-student-card').style.display='none';
  recalculate();renderStepper();
  document.querySelectorAll('.step-panel').forEach(p=>p.classList.remove('visible'));
  document.getElementById('panel-1').classList.add('visible');
}

// ===== SAVE ANNUAL =====
async function saveAnnualBulletins(selectedStudentId) {
  if (!selectedStudentId) {
    toast('Aucun Ã©lÃ¨ve sÃ©lectionnÃ©', 'error');
    return;
  }

  // Trouver l'Ã©lÃ¨ve sÃ©lectionnÃ© pour obtenir sa classe
  const student = allStudents.find(s => s._id === selectedStudentId);
  if (!student) {
    toast('Ã‰lÃ¨ve non trouvÃ©', 'error');
    return;
  }

  const studentClass = student.classes || student.classe || student.class || '';
  const className = normalizeClass(studentClass);
  const schoolYear = (document.getElementById('school-year')?.value || getSchoolYear()).toString();
  const bulletinDate = document.getElementById('bul-date')?.value || new Date().toISOString().split('T')[0];

  if (!className) {
    toast('Classe de l\'Ã©lÃ¨ve non trouvÃ©e', 'error');
    return;
  }

  toast('Enregistrement des bulletins annuels...', '');

  try {
    // Charger les donnÃ©es actuelles de la classe
    const refPath = primaryBulletinsClassPath(className,selectedStudent);
    const snap = await db.ref(refPath).once('value');

    if (!snap.exists()) {
      toast('Aucun bulletin trouvÃ© pour cette classe', 'error');
      return;
    }

    const classData = snap.val();
    const updates = {};

    // Calculer et prÃ©parer les mises Ã  jour pour chaque Ã©lÃ¨ve
    Object.keys(classData).forEach(studentId => {
      const b = classData[studentId];
      const t1 = b.trim1Total || 0;
      const t2 = b.trim2Total || 0;
      const t3 = b.trim3Total || 0;
      const annualTotal = t1 + t2 + t3;
      const annualAverage = annualTotal / 3;
      const annualPct = formatDecimal(annualAverage / TRIM_MAX_GRAND * 100);
      const path = `${refPath}/${studentId}`;

      updates[`${path}/trim1Total`] = t1;
      updates[`${path}/trim2Total`] = t2;
      updates[`${path}/trim3Total`] = t3;
      updates[`${path}/trim1Pct`] = b.trim1Pct || formatDecimal(t1 / 1000 * 100);
      updates[`${path}/trim2Pct`] = b.trim2Pct || formatDecimal(t2 / 1000 * 100);
      updates[`${path}/trim3Pct`] = b.trim3Pct || formatDecimal(t3 / 1000 * 100);
      updates[`${path}/trim1Place`] = b.trim1Place || null;
      updates[`${path}/trim2Place`] = b.trim2Place || null;
      updates[`${path}/trim3Place`] = b.trim3Place || null;
      updates[`${path}/annualTotal`] = annualTotal;
      updates[`${path}/annualAverage`] = annualAverage;
      updates[`${path}/annualPct`] = annualPct;
      updates[`${path}/annualPctFinal`] = annualPct;
      updates[`${path}/annualPlace`] = b.annualPlace || b.place || null;
      updates[`${path}/place`] = b.annualPlace || b.place || null;
      updates[`${path}/bulletinType`] = 'annuel';
      updates[`${path}/schoolYear`] = schoolYear;
      updates[`${path}/bulletinDate`] = bulletinDate;
      updates[`${path}/updatedAt`] = Date.now();
    });

    // Appliquer les mises Ã  jour
    await db.ref().update(updates);

    // Garder les classements manuels (place) et Ã©viter la rÃ©Ã©criture automatique des rangs.
    const annualStudents = Object.keys(classData).map(studentId => {
      const studentBulletin = classData[studentId];
      const totalAnnual = (studentBulletin.trim1Total || 0) + (studentBulletin.trim2Total || 0) + (studentBulletin.trim3Total || 0);
      return { studentId, totalAnnual, place: studentBulletin.place || null };
    });

    // Trie local par place si prÃ©sent, sinon par total pour affichage.
    annualStudents.sort((a, b) => {
      const pa = a.place || Number.MAX_SAFE_INTEGER;
      const pb = b.place || Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return (b.totalAnnual || 0) - (a.totalAnnual || 0);
    });

    // Pas d'Ã©criture automatique de annualRank ici, place manuelle garde la prioritÃ©.
    // (La fonction assignPlaces() est disponible dans l'interface pour valider.)

    toast('âœ… Bulletins annuels enregistrÃ©s avec succÃ¨s !', 'success');

    // Recharger les donnÃ©es annuelles pour mettre Ã  jour l'affichage
    showAnnualBulletin();
    try { localStorage.setItem('edenBulletinUpdated', Date.now().toString()); } catch(e) {}

  } catch (error) {
    console.error('Erreur lors de l\'enregistrement des bulletins annuels:', error);
    toast('Erreur lors de l\'enregistrement des bulletins annuels', 'error');
  }
}

// ===== PRINT =====
async function previewAndPrint(){
  const name=document.getElementById('student-name-input').value.trim();
  if(!name){toast('Nom Ã©lÃ¨ve manquant','error');return;}
  const data=collectScores();
  // Try to fetch existing bulletin to get trimester places
  let trim1Place=null, trim2Place=null, trim3Place=null;
  try{
    const className = normalizeClass(document.getElementById('student-class').value || '');
    const studentId = selectedStudent?._id || '';
    if(className && studentId){
      const snap = await db.ref(primaryBulletinPath(className,studentId,selectedStudent)).once('value');
      if(snap.exists()){
        const b = snap.val();
        trim1Place = b.trim1Place || null;
        trim2Place = b.trim2Place || null;
        trim3Place = b.trim3Place || null;
      }
    }
  }catch(e){console.warn('Impossible de charger les places de trimestre pour l'+'aperÃ§u',e)}

  document.getElementById('print-area').innerHTML=buildBulletinHtml({
    studentName:name,
    branch:document.getElementById('student-branch').value||'â€”',
    class:document.getElementById('student-class').value||'â€”',
    teacher:document.getElementById('teacher-name').value||'â€”',
    date:document.getElementById('bul-date').value||new Date().toISOString().split('T')[0],
    remarqueDelib:document.getElementById('remarque-delib').value||'',
    conduite:document.getElementById('conduite-val').value||'',
    sdmsCode:selectedStudent?.sdmsCode||selectedStudent?.sdms_code||selectedStudent?.studentCode||selectedStudent?.student_code||selectedStudent?.code||selectedStudent?.admissionNumber||'',
    directorDetailsEnabled:!!document.getElementById('director-details-enabled')?.checked,
    directorCity:document.getElementById('director-bulletin-city')?.value.trim()||'',
    directorDate:document.getElementById('director-bulletin-date')?.value||'',
    directorName:document.getElementById('director-bulletin-name')?.value.trim()||'',
    data,
    trim1Place,trim2Place,trim3Place
  });
  window.print();
}

// ===== BUILD BULLETIN HTML â€” A4 PORTRAIT FIDÃˆLE AU PDF =====
function buildUpperLevelBulletinHtml(b){
  const d=b.data||{},rows=Array.isArray(d.rows)?d.rows:[],fmt=v=>formatDecimal(Number(v)||0);
  const totals={allTest:0,allExam:0,max:0,total:0,terms:[{test:0,exam:0,total:0},{test:0,exam:0,total:0},{test:0,exam:0,total:0}]};
  const body=rows.map(r=>{const ts=[r.t1||{},r.t2||{},r.t3||{}].map(x=>({test:Number(x.test)||0,exam:Number(x.ex)||0,total:Number(x.total??((Number(x.test)||0)+(Number(x.ex)||0)))||0}));const allTest=ts.reduce((a,x)=>a+x.test,0),allExam=ts.reduce((a,x)=>a+x.exam,0),max=((Number(r.maxTest)||0)+(Number(r.maxEx)||0))*3,total=ts.reduce((a,x)=>a+x.total,0),pct=max?total/max*100:0;totals.allTest+=allTest;totals.allExam+=allExam;totals.max+=max;totals.total+=total;ts.forEach((x,i)=>{totals.terms[i].test+=x.test;totals.terms[i].exam+=x.exam;totals.terms[i].total+=x.total;});return '<tr><td class="subject">'+escapeHtml(r.subject||'')+'</td><td>'+fmt(allTest)+'</td><td>'+fmt(allExam)+'</td><td>'+fmt(allTest+allExam)+'</td>'+ts.map(x=>'<td>'+fmt(x.test)+'</td><td>'+fmt(x.exam)+'</td><td>'+fmt(x.total)+'</td>').join('')+'<td>'+max+'</td><td>'+fmt(total)+'</td><td>'+fmt(pct)+'%</td></tr>';}).join('');
  const tr=totals.terms,grandPct=totals.max?fmt(totals.total/totals.max*100):'0';
  const totalRow='<tr class="total"><td>TOTAL</td><td>'+fmt(totals.allTest)+'</td><td>'+fmt(totals.allExam)+'</td><td>'+fmt(totals.allTest+totals.allExam)+'</td>'+tr.map(x=>'<td>'+fmt(x.test)+'</td><td>'+fmt(x.exam)+'</td><td>'+fmt(x.total)+'</td>').join('')+'<td>'+totals.max+'</td><td>'+fmt(totals.total)+'</td><td>'+grandPct+'%</td></tr>';
  return '<!doctype html><html><head><meta charset="utf-8"><title>Upper Level Report Card</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:Arial,sans-serif;padding:12px;color:#111}.head{text-align:center;font-weight:bold;margin-bottom:12px}.meta{display:flex;gap:16px;flex-wrap:wrap;margin:12px 0;font-size:12px;font-weight:bold}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:9px}th,td{border:1px solid #555;text-align:center;padding:5px 2px}th{font-weight:900}.subject{background:#c90000;text-align:left;font-weight:bold;width:100px}.all{background:#91bd62}.t1{background:#ffd21b}.t2{background:#ef8b43}.t3{background:#f3d7c8}.max{background:#00b45a}.total td{font-weight:900;background:#91bd62}.total td:first-child{background:#c90000}.percent td{background:#d9ead3;font-weight:bold}</style></head><body><div class="head"><h2>EDEN FAMILY SCHOOL</h2>UPPER LEVEL REPORT CARD</div><div class="meta"><span>STUDENT: '+escapeHtml(b.studentName||'â€”')+'</span><span>CLASS: '+escapeHtml(b.class||'â€”')+'</span><span>BRANCH: '+escapeHtml(b.branch||'â€”')+'</span><span>TEACHER: '+escapeHtml(b.teacher||'â€”')+'</span><span>YEAR: '+escapeHtml(primaryYear())+'</span></div><table><thead><tr><th rowspan="2" class="subject">SUBJECT</th><th colspan="3" class="all">ALL TERMS</th><th colspan="3" class="t1">TERM 1</th><th colspan="3" class="t2">TERM 2</th><th colspan="3" class="t3">TERM 3</th><th rowspan="2" class="max">MAX</th><th rowspan="2" class="max">TOTAL</th><th rowspan="2" class="max">%</th></tr><tr><th class="all">TEST</th><th class="all">EXAM</th><th class="all">TOT</th><th class="t1">TEST</th><th class="t1">EXAM</th><th class="t1">TOT</th><th class="t2">TEST</th><th class="t2">EXAM</th><th class="t2">TOT</th><th class="t3">TEST</th><th class="t3">EXAM</th><th class="t3">TOT</th></tr></thead><tbody>'+body+totalRow+'<tr class="percent"><td class="subject">PERCENTAGE</td><td colspan="3">'+fmt(totals.allTest+totals.allExam)+'</td><td colspan="3">'+(tr[0].total?fmt(tr[0].total/650*100)+'%':'â€”')+'</td><td colspan="3">'+(tr[1].total?fmt(tr[1].total/650*100)+'%':'â€”')+'</td><td colspan="3">'+(tr[2].total?fmt(tr[2].total/650*100)+'%':'â€”')+'</td><td colspan="3">'+grandPct+'%</td></tr></tbody></table><p>POSITION: '+escapeHtml(b.place||'â€”')+'</p></body></html>';
}

function buildBulletinHtml(b) {
  if(isUpperLevelTeacher()) return buildUpperLevelBulletinHtml(b);
  const d = b.data;
  const maxGrand = d.maxGrand || (currentTrim ? TRIM_MAX_GRAND : ANNUAL_MAX_GRAND);
  const trim1Pct = b.trim1Pct || (d.tri[0] ? formatDecimal(d.tri[0] / 1000 * 100) : '');
  const trim2Pct = b.trim2Pct || (d.tri[1] ? formatDecimal(d.tri[1] / 1000 * 100) : '');
  const trim3Pct = b.trim3Pct || (d.tri[2] ? formatDecimal(d.tri[2] / 1000 * 100) : '');
  const annualPlace = b.annualPlace || b.place || '';

  // IcÃ´nes pÃ©dagogiques pour la colonne MatiÃ¨res, comme sur le modÃ¨le visuel fourni.
  const subjectIcon = (subject) => {
    const s = String(subject || '').toLowerCase();
    if (/math|calcul|num[eÃ©]r/.test(s)) return 'fa-calculator';
    if (/anglais|english/.test(s)) return 'fa-book-open';
    if (/kinyarwanda|fran[cÃ§]ais|langue|lecture/.test(s)) return 'fa-book-open-reader';
    if (/science|technolog|ict|informatique/.test(s)) return 'fa-flask';
    if (/social|relig|citoyen|soci/.test(s)) return 'fa-hands-holding-circle';
    if (/art|culture|dessin|musique/.test(s)) return 'fa-palette';
    if (/phys|sport|eps/.test(s)) return 'fa-person-running';
    return 'fa-book';
  };
  const subjectCell = (subject) => `<td class="bul-subject-cell"><span class="bul-subject-icon"><i class="fa-solid ${subjectIcon(subject)}" aria-hidden="true"></i></span><span class="bul-subject-name">${subject}</span></td>`;

  // â”€â”€ Tableau 1 rows â”€â”€
  const tbl1Rows = d.rows.map(r => `
    <tr>
      ${subjectCell(r.subject)}
      <td>${r.maxTest}</td><td>${r.maxEx}</td><td>${r.maxTotal}</td>
      <td>${r.t1.test||''}</td><td>${r.t1.ex||''}</td><td>${r.t1.total ? formatDecimal(r.t1.total) : ''}</td>
      <td>${r.t2.test||''}</td><td>${r.t2.ex||''}</td><td>${r.t2.total ? formatDecimal(r.t2.total) : ''}</td>
      <td>${r.t3.test||''}</td><td>${r.t3.ex||''}</td><td>${r.t3.total ? formatDecimal(r.t3.total) : ''}</td>
      <td>${r.annualMax}</td><td>${r.annualTotal ? formatDecimal(r.annualTotal) : ''}</td><td>${r.annualTotal?r.annualPct+'%':''}</td>
    </tr>`).join('');

  const grandPct = d.totalAnnual ? d.annualPct+'%' : '';

  // â”€â”€ Tableau 2 â€” only the 6 main subjects (no Art/Phys) â€”
  const tbl2Rows = d.rows.filter(r => SUBJECTS_EXAM.includes(r.subject)).map(r => {
    const subMax = r.annualMax;
    const subTotal = r.annualTotal ? Math.round(Number(r.annualTotal) * 10) / 10 : 0;
    const subPct = subMax && subTotal ? formatDecimal(subTotal/subMax*100) + '%' : '';
    const g = subMax && subTotal ? grade(parseFloat(subTotal/subMax*100)) : '';
    const gradeClass = g ? 'bul-grade-'+g.toLowerCase() : '';
    return `<tr>
      ${subjectCell(r.subject)}
      <td>${subMax}</td>
      <td>${subTotal ? formatDecimal(Number(subTotal)) : ''}</td>
      <td>${subPct}</td>
      <td class="${gradeClass}">${g}</td>
      <td>${g}</td>
    </tr>`;
  }).join('');

  const examSubjects = d.rows.filter(r => SUBJECTS_EXAM.includes(r.subject));
  const examTotal = examSubjects.reduce((s,r)=>s+r.annualTotal,0);
  const examMax = examSubjects.reduce((s,r)=>s+r.annualMax,0);
  const examPct = examMax && examTotal ? formatDecimal(examTotal/examMax*100) + '%' : '';

  // â”€â”€ Logos â€” use local assets to avoid DNS failure (ERR_NAME_NOT_RESOLVED) â”€â”€
  const logoRwanda  = 'https://res.cloudinary.com/deacjkwxy/image/upload/v1774931378/logo_rwanda_nb0ize.png';
  const logoEden = 'https://res.cloudinary.com/deacjkwxy/image/upload/v1774931288/logo_eden_yg7o6h.png';
  const bulletinBackground = new URL('/asset/img/14.png', window.location.href).href;


  // â”€â”€ Grade table data â”€â”€
  const gradeRows = [
    ['POURCENTAGE','80â€“100','75â€“79','70â€“74','60â€“69','55â€“59','50â€“54','45â€“49','40â€“44','39â€“0'],
    ['GRADE','D1','C2','C3','C4','C5','P6','P7','P8','P9'],
    ['POINTS','1','2','3','4','5','6','7','8','9'],
    ['DIVISION','I:6-17','','II:18-36','','III:37-42','','IV:43-49','','V:50-54']
  ];

  const bulletinCSS = `
.bul-print {
  width: auto;
  height: auto;
  min-height: auto;
  max-height: auto;
  max-width: 210mm;
  margin: 0 auto;
  background: white;
  box-sizing: border-box;
  font-family: Arial, sans-serif;
  font-size: 8pt;
  line-height: 1;
  color: #000;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.bul-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 2px solid #1e3a5f;
  padding-bottom: 3mm;
  margin-bottom: 3mm;
}
.bul-logo {
  width: 16mm;
  height: 16mm;
  object-fit: contain;
}
.bul-school-info {
  text-align: center;
  flex: 1;
  padding: 0 2mm;
}
.bul-year {
  font-size: 10pt;
  font-weight: 900;
  color: #1e3a5f;
}
.bul-school-name {
  font-size: 11pt;
  font-weight: 900;
  color: #1e3a5f;
  line-height: 1;
}
.bul-school-name span {
  color: #c8a84b;
}
.bul-tagline {
  font-size: 7pt;
  color: #c8a84b;
  font-style: italic;
  font-weight: 700;
}
.bul-doc-title {
  font-size: 9pt;
  font-weight: 900;
  color: #1e3a5f;
  letter-spacing: 1px;
  margin-top: 1mm;
  text-decoration: underline;
  text-underline-offset: 1px;
}
.bul-info-row {
  display: flex;
  gap: 2mm;
  margin-bottom: 2mm;
}
.bul-info-box {
  flex: 1;
  border: 1px solid #000;
  padding: 1.5mm;
  text-align: center;
}
.bul-info-box.wide {
  flex: 2;
}
.bul-info-lbl {
  font-size: 8pt;
  font-weight: 700;
  text-transform: uppercase;
  margin-bottom: 1mm;
}
.bul-info-val {
  font-size: 9pt;
  font-weight: 600;
}
.bul-section-title {
  font-size: 11pt;
  font-weight: 900;
  color: #1e3a5f;
  text-align: center;
  margin: 5mm 0 2mm;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.bul-tbl1, .bul-tbl2 {
  width: 100%;
  border-collapse: collapse;
  font-size: 7.5pt;
  margin-bottom: 5mm;
  table-layout: auto;
  word-wrap: break-word;
  overflow-wrap: break-word;
  max-width: 100%;
}
.bul-tbl1 th, .bul-tbl2 th {
  border: 1px solid #000;
  padding: 0.6mm;
  background: white;
  font-weight: 700;
  text-align: center;
  word-break: break-word;
  font-size: 6.5pt;
}
.bul-tbl1 td, .bul-tbl2 td {
  border: 1px solid #000;
  padding: 0.6mm;
  text-align: center;
  word-break: break-word;
  font-size: 7pt;
}
.bul-tbl1 td:first-child, .bul-tbl2 td:first-child {
  text-align: left;
  padding-left: 0.6mm;
  max-width: 30mm;
  word-break: break-word;
  font-size: 7pt;
}
.grand-row {
  font-weight: 900;
}
.pct-row {
  background: #f9f9f9;
}
.bul-grade-wrap {
  margin: 5mm 0;
}
.bul-grade-tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: 6.5pt;
  table-layout: auto;
  word-wrap: break-word;
  margin: 5mm 0;
}
.bul-grade-tbl th, .bul-grade-tbl td {
  border: 1px solid #000;
  padding: 0.5mm;
  text-align: center;
  word-break: break-word;
  font-size: 6.5pt;
}
.bul-grade-row-label {
  font-weight: 700;
  text-align: left;
}
.bul-grade-d1 { background: white; }
.bul-grade-c2 { background: white; }
.bul-grade-c3 { background: white; }
.bul-grade-c4 { background: white; }
.bul-grade-c5 { background: white; }
.bul-grade-p6 { background: white; }
.bul-grade-p7 { background: white; }
.bul-grade-p8 { background: white; }
.bul-grade-p9 { background: white; }
.bul-footer-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1mm;
  margin: 3mm 0;
}
.bul-footer-box {
  border: 1px solid #000;
  padding: 1.5mm;
  text-align: center;
}
.bul-footer-lbl {
  font-size: 7pt;
  font-weight: 700;
  text-transform: uppercase;
  margin-bottom: 1mm;
}
.bul-footer-val {
  font-size: 8pt;
}
.bul-footer-box:nth-child(3) .bul-footer-lbl {
  font-size: 6pt;
}
.bul-footer-box:nth-child(3) .bul-footer-val {
  font-size: 7pt;
}
.bul-decision-row {
  display: flex;
  justify-content: space-around;
  margin: 2mm 0;
}
.bul-decision-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 1px solid #000;
  padding: 1mm;
  width: 20mm;
}
.bul-decision-lbl {
  font-size: 7pt;
  font-weight: 700;
  margin-bottom: 0.5mm;
}
.bul-decision-val {
  font-size: 10pt;
  font-weight: 900;
}
.bul-sig-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1mm;
  margin: 4mm 0 2mm;
}
.bul-sig-box {
  border: 1px solid #000;
  padding: 3mm;
  text-align: center;
  font-size: 6pt;
  min-height: 15mm;
  display: flex;
  align-items: center;
  justify-content: center;
}
.bul-watermark {
  position: absolute;
  bottom: 5mm;
  left: 5mm;
  right: 5mm;
  text-align: center;
  font-size: 5pt;
  color: #999;
  font-style: italic;
}
/* Nouveau modÃ¨le Eden Family School : le fond 14 contient dÃ©jÃ  le logo, les Ã©lÃ¨ves et le blason. */
@page{size:A4 portrait;margin:0;}
html,body{margin:0!important;padding:0!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}
.bul-print{position:relative!important;width:210mm!important;height:297mm!important;min-height:297mm!important;max-height:297mm!important;max-width:210mm!important;margin:0 auto!important;padding:0!important;overflow:hidden!important;background:#fff!important;display:block!important;}
.bul-bg{position:absolute;inset:0;width:210mm;height:297mm;object-fit:fill;z-index:0;}
/* En-tÃªte officiel Eden, alignÃ© sur le modÃ¨le de rÃ©fÃ©rence fourni. */
.bul-header{position:absolute!important;z-index:3;top:5mm;left:4mm;right:4mm;height:58mm;box-sizing:border-box;display:grid!important;grid-template-columns:31mm 1fr 27mm;align-items:center;gap:2mm;padding:3mm 3mm 4mm;background:linear-gradient(110deg,rgba(255,255,255,.97),rgba(235,246,255,.94),rgba(255,255,255,.97));border:1px solid #d7e6f4;border-bottom:2mm solid #f2c318;border-radius:4mm;box-shadow:0 1mm 3mm rgba(19,55,96,.12);}
.bul-header-left{display:flex;align-items:center;justify-content:center;}
.bul-header-logo{width:27mm;height:27mm;object-fit:contain;}
.bul-header-center{text-align:center;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.2mm;}
.bul-header-school{font-family:Arial,sans-serif;font-size:17pt;line-height:1;font-weight:1000;letter-spacing:-.4px;color:#123b70;white-space:nowrap;}
.bul-header-school span{color:#e4ad00;}
.bul-header-tagline{font-family:Georgia,serif;font-size:10pt;font-style:italic;font-weight:700;color:#173e70;line-height:1;}
.bul-header-rule{width:75%;height:.5mm;background:linear-gradient(90deg,transparent,#e7b915,transparent);}
.bul-header-branch{background:#174b8b;color:#fff;border:1px solid #f2c318;border-radius:8mm;padding:1.2mm 5mm;font-size:8pt;font-weight:900;letter-spacing:.5px;white-space:nowrap;}
.bul-header-title{background:linear-gradient(90deg,#123d79,#1760a8);color:#fff;border:1px solid #f3c52b;border-radius:8mm;padding:1.7mm 8mm;font-size:13pt;font-weight:1000;letter-spacing:.7px;white-space:nowrap;box-shadow:0 1mm 2mm rgba(16,53,99,.2);}
.bul-header-year{height:43mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff;background:linear-gradient(160deg,#205b9e,#092d65);border:1.5mm solid #f4c51c;clip-path:polygon(0 0,100% 0,100% 78%,50% 100%,0 78%);padding:2mm 1mm 5mm;box-sizing:border-box;filter:drop-shadow(0 1mm 1mm rgba(0,0,0,.2));}
.bul-header-year small{font-size:6pt;font-weight:900;line-height:1.1;}
.bul-header-year strong{font-size:10pt;font-weight:1000;line-height:1.2;margin-top:1mm;}
.bul-header-year .year-book{font-size:15pt;line-height:1.1;margin-top:1mm;color:#ffdf4b;}
.bul-header-textonly{position:absolute;z-index:2;top:1mm;left:5mm;right:5mm;height:39mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1mm;text-align:center;background:transparent!important;}
.bul-header-textonly .bul-header-school{font-family:Arial,sans-serif;font-size:22pt;line-height:1;font-weight:1000;letter-spacing:-.5px;color:#123b70;white-space:nowrap;}
.bul-header-textonly .bul-header-school span{color:#e4ad00;}
.bul-header-textonly .bul-header-tagline{font-family:Georgia,serif;font-size:11pt;font-style:italic;font-weight:700;color:#173e70;line-height:1.1;}
.bul-header-textonly .bul-header-rule{width:82%;height:.5mm;background:linear-gradient(90deg,transparent,#e7b915,transparent);}
.bul-header-textonly .bul-header-branch{background:#174b8b;color:#fff;border:1px solid #f2c318;border-radius:8mm;padding:1.2mm 7mm;font-size:8pt;font-weight:900;letter-spacing:.5px;white-space:nowrap;}
.bul-header-textonly .bul-header-title{background:linear-gradient(90deg,#123d79,#1760a8);color:#fff;border:1px solid #f3c52b;border-radius:8mm;padding:1.8mm 10mm;font-size:14pt;font-weight:1000;letter-spacing:.7px;white-space:nowrap;box-shadow:0 1mm 2mm rgba(16,53,99,.2);}
.bul-content{position:absolute;z-index:1;left:5mm;right:5mm;top:57mm;bottom:98mm;overflow:hidden;display:flex;flex-direction:column;gap:1mm;color:#17365f;}
.bul-student-title{background:#123f7d;color:#fff;border:1px solid #e5b51b;border-radius:3mm;text-align:center;padding:1.2mm 2mm;font-size:9pt;font-weight:900;letter-spacing:.5px;}
.bul-info-row{gap:1mm;margin:0;flex-shrink:0;}
.bul-info-box{background:rgba(255,255,255,.94)!important;border:1px solid #1d4f91!important;border-radius:1mm;padding:.7mm 1mm;}
.bul-info-lbl{font-size:5.2pt;color:#17447d;margin-bottom:.3mm;}
.bul-info-val{font-size:6.2pt;color:#142f50;font-weight:800;}
.bul-section-title{font-size:7pt;color:#123f7d;background:#f4c542;border:1px solid #17447d;border-radius:1mm;margin:0;padding:.8mm 1mm;text-decoration:none;flex-shrink:0;}
.bul-tbl1,.bul-tbl2{font-size:4.6pt;margin:0;table-layout:fixed;border-collapse:collapse;flex-shrink:0;}
.bul-tbl1 th,.bul-tbl2 th{background:#17447d!important;color:#fff!important;border:1px solid #fff!important;padding:.45mm .25mm;font-size:4.2pt;line-height:1.05;}
.bul-tbl1 td,.bul-tbl2 td{background:rgba(255,255,255,.94);color:#172b45;border:1px solid #9fb4ce;padding:.45mm .25mm;font-size:4.5pt;line-height:1.05;}
.bul-tbl1 tbody tr:nth-child(even) td,.bul-tbl2 tbody tr:nth-child(even) td{background:#edf4fc;}
.bul-tbl1 td:first-child,.bul-tbl2 td:first-child{font-size:4.3pt;font-weight:700;}
.bul-tbl1 .grand-row td,.bul-tbl2 .grand-row td{background:#f6d66d!important;color:#142f50!important;font-weight:900;}
.pct-row td{background:#fff4c9!important;color:#17365f!important;font-weight:800;}
.bul-grade-wrap{margin:0;flex-shrink:0;}
.bul-grade-tbl{font-size:4.2pt;margin:0;}
.bul-grade-tbl th,.bul-grade-tbl td{font-size:4pt;padding:.35mm .2mm;border:1px solid #8ca6c5;}
.bul-grade-tbl th{background:#17447d;color:#fff;}
.bul-grade-row-label{color:#123f7d;background:#e9f1fa;}
.bul-grade-d1{background:#23BB24!important;color:#fff!important}.bul-grade-c2{background:#0550ED!important;color:#fff!important}.bul-grade-c3{background:#023946!important;color:#fff!important}.bul-grade-c4{background:#0BB1F6!important;color:#073047!important}.bul-grade-c5{background:#F7E901!important;color:#302900!important}.bul-grade-p6{background:#7D1BE4!important;color:#fff!important}.bul-grade-p7{background:#DB0A85!important;color:#fff!important}.bul-grade-p8{background:#F60504!important;color:#fff!important}.bul-grade-p9{background:#AEB4BD!important;color:#26313D!important}
.bul-footer-grid{gap:1mm;margin:0;flex-shrink:0;}
.bul-footer-box{background:rgba(255,255,255,.95);border:1px solid #17447d;border-radius:1mm;padding:.8mm;}
.bul-footer-lbl{font-size:5pt;color:#17447d;margin-bottom:.3mm;}
.bul-footer-val{font-size:5.5pt;color:#17365f;font-weight:800;}
.bul-decision-row{margin:0;gap:1mm;flex-shrink:0;}
.bul-decision-box{background:rgba(255,255,255,.94);border:1px solid #17447d;padding:.6mm;width:22mm;}
.bul-decision-lbl{font-size:4.5pt;color:#17447d;}
.bul-decision-val{font-size:7pt;color:#15803d;}
.bul-sig-row{gap:1mm;margin:0;flex-shrink:0;}
.bul-sig-box{background:rgba(255,255,255,.94);border:1px solid #17447d;padding:1mm;min-height:9mm;font-size:4.5pt;color:#17365f;}
.bul-watermark{display:none;}
/* Mise en page compacte conforme au bulletin de rÃ©fÃ©rence fourni : tous les blocs tiennent sur une page A4. */
@page{size:A4 portrait;margin:0!important;}
html,body{width:210mm!important;min-height:297mm!important;margin:0!important;padding:0!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}
.bul-print{position:relative!important;box-sizing:border-box!important;width:210mm!important;height:297mm!important;min-height:297mm!important;max-height:297mm!important;overflow:hidden!important;margin:0 auto!important;}
.bul-bg{position:absolute!important;inset:0!important;width:210mm!important;height:297mm!important;object-fit:fill!important;z-index:0!important;}
.bul-content{position:absolute!important;z-index:1!important;top:5mm!important;left:4mm!important;right:4mm!important;bottom:5mm!important;height:auto!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:1mm!important;font-size:8px!important;color:#17365f!important;}
/* Espacement resserrÃ© : les tableaux s'enchaÃ®nent comme sur le modÃ¨le de rÃ©fÃ©rence. */
.bul-info-row{gap:1mm!important;margin:0!important;}
.bul-info-box{min-height:6mm!important;padding:.45mm 1mm!important;}
.bul-section-title{display:flex!important;align-items:center!important;justify-content:center!important;gap:1mm!important;min-height:4.5mm!important;padding:.45mm 1mm!important;font-size:6.5pt!important;}
.bul-section-title i.fa-solid{font-size:6pt!important;color:#f4c318!important;margin:0!important;}
.bul-info-lbl i.fa-solid,.bul-footer-lbl i.fa-solid,.bul-decision-lbl i.fa-solid{font-size:5.5pt!important;color:#d6a900!important;margin-right:.5mm!important;}
.bul-sig-box i.fa-solid{display:none!important;}
.bul-tbl1,.bul-tbl2{margin:0!important;}
.bul-grade-wrap,.bul-footer-grid,.bul-decision-row,.bul-sig-row{margin:0!important;}
.bul-sig-row{margin-top:.5mm!important;}
.bul-sig-box{min-height:8mm!important;padding:.6mm!important;}
.bul-content i.fa-solid{display:inline-block!important;color:#174b8b!important;font-size:1.05em!important;vertical-align:middle!important;margin-right:.7mm!important;}
.bul-section-title i.fa-solid{color:#174b8b!important;}
.bul-decision-lbl i.fa-solid,.bul-footer-lbl i.fa-solid{color:#174b8b!important;}
.bul-sig-box i.fa-solid{font-size:12pt!important;color:#174b8b!important;margin:0 0 1mm!important;}
.bul-info-lbl i.fa-solid{font-size:8pt!important;color:#d39b00!important;}
.bul-tbl1 th i.fa-solid,.bul-tbl2 th i.fa-solid{color:#f5ca38!important;}
.bul-info-row{display:flex!important;gap:1mm!important;margin:0!important;flex-shrink:0!important;}
.bul-info-box{padding:.5mm 1mm!important;border:1px solid #17447d!important;background:rgba(255,255,255,.94)!important;min-height:8mm!important;}
.bul-info-lbl{font-size:6pt!important;line-height:1!important;margin:0 0 .4mm!important;color:#17447d!important;font-weight:800!important;}
.bul-info-val{font-size:7pt!important;line-height:1.05!important;color:#142f50!important;font-weight:800!important;}
.bul-section-title{font-size:7pt!important;line-height:1.1!important;margin:0!important;padding:.7mm 1mm!important;background:#f4c542!important;color:#123f7d!important;border:1px solid #17447d!important;text-decoration:none!important;flex-shrink:0!important;}
.bul-tbl1,.bul-tbl2{width:100%!important;margin:0!important;table-layout:fixed!important;border-collapse:collapse!important;flex-shrink:0!important;}
.bul-tbl1 th,.bul-tbl2 th{font-size:5.2pt!important;line-height:1.05!important;padding:.35mm .2mm!important;background:#17447d!important;color:#fff!important;border:1px solid #fff!important;white-space:normal!important;}
.bul-tbl1 td,.bul-tbl2 td{font-size:5.3pt!important;line-height:1.05!important;padding:.35mm .2mm!important;color:#172b45!important;border:1px solid #9fb4ce!important;white-space:normal!important;}
.bul-tbl1 td:first-child,.bul-tbl2 td:first-child{font-size:5.2pt!important;font-weight:800!important;text-align:left!important;}
.bul-tbl1 tbody tr:nth-child(even) td,.bul-tbl2 tbody tr:nth-child(even) td{background:#edf4fc!important;}
.bul-tbl1 .grand-row td,.bul-tbl2 .grand-row td{background:#f6d66d!important;color:#142f50!important;font-weight:900!important;}
.pct-row td{background:#fff4c9!important;color:#17365f!important;font-size:5.2pt!important;font-weight:800!important;}
.bul-grade-wrap{margin:0!important;flex-shrink:0!important;}
.bul-grade-tbl{width:100%!important;margin:0!important;table-layout:fixed!important;border-collapse:collapse!important;font-size:5pt!important;}
.bul-grade-tbl th,.bul-grade-tbl td{font-size:4.8pt!important;line-height:1!important;padding:.3mm .15mm!important;border:1px solid #8ca6c5!important;}
.bul-grade-tbl th{color:#fff!important;}
.bul-grade-row-label{font-size:4.5pt!important;font-weight:800!important;}
.bul-footer-grid{display:grid!important;grid-template-columns:repeat(3,1fr)!important;gap:1mm!important;margin:0!important;flex-shrink:0!important;}
.bul-footer-box{padding:.6mm!important;background:rgba(255,255,255,.95)!important;border:1px solid #17447d!important;}
.bul-footer-lbl{font-size:5.2pt!important;line-height:1!important;margin:0 0 .4mm!important;color:#17447d!important;font-weight:800!important;}
.bul-footer-val{font-size:6.2pt!important;line-height:1.05!important;color:#17365f!important;font-weight:900!important;}
.bul-decision-row{display:flex!important;justify-content:space-around!important;gap:1mm!important;margin:0!important;flex-shrink:0!important;}
.bul-decision-box{width:22mm!important;padding:.5mm!important;background:rgba(255,255,255,.95)!important;border:1px solid #17447d!important;}
.bul-decision-lbl{font-size:5.2pt!important;line-height:1!important;color:#17447d!important;font-weight:900!important;}
.bul-decision-val{font-size:7pt!important;line-height:1.1!important;color:#15803d!important;}
.bul-sig-row{display:grid!important;grid-template-columns:repeat(4,1fr)!important;gap:1mm!important;margin:0!important;flex-shrink:0!important;}
.bul-sig-box{min-height:10mm!important;padding:.8mm!important;font-size:5pt!important;line-height:1.1!important;color:#17365f!important;background:rgba(255,255,255,.95)!important;border:1px solid #17447d!important;}
.bul-watermark{display:none!important;}
/* Ajustement final selon le bulletin de rÃ©fÃ©rence : contenu compact, sans grands espaces, icÃ´nes discrÃ¨tes. */
.bul-content{justify-content:flex-start!important;align-content:flex-start!important;gap:.7mm!important;overflow:hidden!important;}
.bul-content>*{flex:0 0 auto!important;}
.bul-info-row{gap:1mm!important;margin:0!important;}
.bul-info-box{min-height:5.5mm!important;padding:.35mm .8mm!important;}
.bul-info-lbl i.fa-solid,.bul-footer-lbl i.fa-solid,.bul-decision-lbl i.fa-solid{font-size:5pt!important;color:#d5a400!important;margin-right:.45mm!important;}
.bul-section-title{min-height:4mm!important;padding:.35mm .8mm!important;gap:.8mm!important;font-size:6pt!important;}
.bul-section-title i.fa-solid{font-size:5.5pt!important;color:#f3c21a!important;margin:0!important;}
.bul-tbl1,.bul-tbl2{margin:0!important;}
.bul-grade-wrap,.bul-footer-grid,.bul-decision-row,.bul-sig-row{margin:0!important;}
.bul-sig-box i.fa-solid{display:none!important;}
.bul-sig-box{min-height:7mm!important;padding:.45mm!important;}
.bul-content i.fa-solid{vertical-align:baseline!important;margin-right:.45mm!important;}
/* Colonne MATIÃˆRES redessinÃ©e selon l'image de rÃ©fÃ©rence : bandeau bleu, icÃ´nes et libellÃ©s lisibles. */
.bul-tbl1,.bul-tbl2{table-layout:fixed!important;width:100%!important;}
.bul-tbl1 th:first-child,.bul-tbl1 td:first-child{width:40mm!important;min-width:40mm!important;max-width:40mm!important;}
.bul-tbl2 th:first-child,.bul-tbl2 td:first-child{width:48mm!important;min-width:48mm!important;max-width:48mm!important;}
.bul-tbl1 th.bul-subject-heading{background:linear-gradient(180deg,#174b91,#082e69)!important;color:#fff!important;font-size:8pt!important;font-weight:900!important;letter-spacing:.3px!important;border:1px solid #d4e5f8!important;border-radius:2mm 2mm 0 0!important;}
.bul-tbl1 td.bul-subject-cell,.bul-tbl2 td.bul-subject-cell{display:table-cell!important;text-align:left!important;vertical-align:middle!important;white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important;padding:1mm 1.3mm!important;background:linear-gradient(90deg,#f4f8ff,#e6f0fb)!important;color:#102f58!important;font-size:7.4pt!important;font-weight:900!important;line-height:1.12!important;border:1px solid #b8cde4!important;}
.bul-subject-cell .bul-subject-icon{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:6.5mm!important;height:6.5mm!important;min-width:6.5mm!important;margin-right:1.5mm!important;border-radius:1.5mm!important;background:linear-gradient(145deg,#214f91,#092d65)!important;color:#fff!important;vertical-align:middle!important;box-shadow:0 .4mm 1mm rgba(10,45,90,.18)!important;}
.bul-subject-cell .bul-subject-icon i.fa-solid{font-size:9pt!important;color:#fff!important;margin:0!important;}
.bul-subject-cell .bul-subject-name{display:inline!important;vertical-align:middle!important;font-size:7.4pt!important;font-weight:900!important;line-height:1.1!important;color:#102f58!important;}
.bul-tbl1 tbody tr{height:8mm!important;}
.bul-tbl2 tbody tr{height:8mm!important;}
.bul-tbl1 td:first-child:not(.bul-subject-cell),.bul-tbl2 td:first-child:not(.bul-subject-cell){text-align:left!important;}
/* Remplissage rÃ©el de la page : tableaux agrandis, texte lisible et blocs rÃ©partis sans zones vides. */
.bul-print{width:210mm!important;height:297mm!important;min-height:297mm!important;max-height:297mm!important;overflow:hidden!important;}
.bul-bg{position:absolute!important;top:-5mm!important;left:0!important;width:210mm!important;height:302mm!important;object-fit:fill!important;z-index:0!important;}
.bul-content{top:5mm!important;bottom:7mm!important;left:4mm!important;right:4mm!important;height:auto!important;display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:1.5mm!important;overflow:hidden!important;z-index:2!important;}
.bul-info-row{display:flex!important;gap:1.5mm!important;min-height:10mm!important;flex:0 0 10mm!important;}
.bul-info-box{min-height:9mm!important;padding:1mm 1.5mm!important;display:flex!important;flex-direction:column!important;justify-content:center!important;}
.bul-info-lbl{font-size:8pt!important;line-height:1.15!important;margin-bottom:.8mm!important;font-weight:900!important;}
.bul-info-val{font-size:10pt!important;line-height:1.15!important;font-weight:900!important;}
.bul-info-lbl i.fa-solid{font-size:8pt!important;}
.bul-section-title{min-height:7mm!important;flex:0 0 7mm!important;display:flex!important;align-items:center!important;justify-content:center!important;font-size:9pt!important;line-height:1.1!important;padding:1mm 2mm!important;gap:1.5mm!important;}
.bul-section-title i.fa-solid{font-size:9pt!important;color:#f4c318!important;}
.bul-tbl1{flex:1 1 0!important;height:100mm!important;min-height:82mm!important;max-height:112mm!important;width:100%!important;}
.bul-tbl2{flex:1 1 0!important;height:65mm!important;min-height:52mm!important;max-height:76mm!important;width:100%!important;}
.bul-tbl1 th,.bul-tbl2 th{font-size:7.2pt!important;line-height:1.15!important;padding:1.1mm .6mm!important;}
.bul-tbl1 td,.bul-tbl2 td{font-size:7.2pt!important;line-height:1.15!important;padding:1mm .6mm!important;}
.bul-tbl1 td:first-child,.bul-tbl2 td:first-child{font-size:7pt!important;font-weight:800!important;}
.bul-tbl1 tbody tr,.bul-tbl2 tbody tr{height:5.5mm!important;}
.bul-grade-wrap{flex:0 0 27mm!important;height:27mm!important;display:flex!important;align-items:stretch!important;}
.bul-grade-tbl{height:100%!important;width:100%!important;}
.bul-grade-tbl th,.bul-grade-tbl td{font-size:7pt!important;line-height:1.15!important;padding:1.2mm .5mm!important;}
.bul-grade-row-label{font-size:7pt!important;}
.bul-footer-grid{flex:0 0 17mm!important;min-height:17mm!important;display:grid!important;grid-template-columns:repeat(3,1fr)!important;gap:1.5mm!important;}
.bul-footer-box{display:flex!important;flex-direction:column!important;justify-content:center!important;padding:1.5mm!important;}
.bul-footer-lbl{font-size:7.5pt!important;line-height:1.1!important;margin-bottom:1mm!important;}
.bul-footer-val{font-size:9pt!important;line-height:1.15!important;}
.bul-decision-row{flex:0 0 13mm!important;min-height:13mm!important;display:flex!important;justify-content:space-around!important;align-items:stretch!important;gap:2mm!important;}
.bul-decision-box{width:32mm!important;display:flex!important;justify-content:center!important;gap:1mm!important;padding:1.5mm!important;}
.bul-decision-lbl{font-size:8pt!important;line-height:1.1!important;}
.bul-decision-val{font-size:10pt!important;}
.bul-sig-row{flex:0 0 16mm!important;min-height:16mm!important;display:grid!important;grid-template-columns:repeat(4,1fr)!important;gap:1.5mm!important;}
.bul-sig-box{min-height:16mm!important;padding:1.5mm!important;font-size:7pt!important;line-height:1.2!important;}
.bul-sig-box i.fa-solid{display:none!important;}
.bul-content i.fa-solid{font-size:1em!important;vertical-align:middle!important;margin-right:.8mm!important;}
/* Positionnement dÃ©finitif : bandeau photo 14 entiÃ¨rement visible en haut, infos juste dessous. */
.bul-content{top:42mm!important;left:5mm!important;right:5mm!important;bottom:20mm!important;height:auto!important;display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:.7mm!important;overflow:hidden!important;z-index:2!important;}
/* Zone de sÃ©curitÃ© du pied de page : aucun tableau ni signature ne doit recouvrir la vague dorÃ©e/bleue et la devise de l'image 14. */
.bul-grade-wrap{flex:0 0 11mm!important;height:11mm!important;min-height:11mm!important;margin:0!important;overflow:hidden!important;}
.bul-grade-tbl{height:100%!important;margin:0!important;}
.bul-grade-tbl th,.bul-grade-tbl td{padding:.25mm .18mm!important;font-size:5.1pt!important;line-height:.95!important;}
.bul-footer-grid{flex:0 0 4.5mm!important;height:4.5mm!important;min-height:4.5mm!important;gap:.5mm!important;margin:.15mm 0!important;}
.bul-footer-box{padding:.18mm .45mm!important;min-width:0!important;}
.bul-footer-lbl{font-size:4.2pt!important;line-height:.9!important;margin:0!important;white-space:nowrap!important;}
.bul-footer-val{font-size:4.7pt!important;line-height:.9!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;}
.bul-decision-row{flex:0 0 3.5mm!important;height:3.5mm!important;min-height:3.5mm!important;gap:.5mm!important;margin:.15mm 0!important;}
.bul-decision-box{padding:.12mm .4mm!important;min-width:0!important;}
.bul-decision-lbl{font-size:4.1pt!important;line-height:.9!important;white-space:nowrap!important;}
.bul-decision-val{font-size:4.6pt!important;line-height:.9!important;}
.bul-sig-row{flex:0 0 9mm!important;height:9mm!important;min-height:9mm!important;gap:.6mm!important;margin:.2mm 0 0!important;}
.bul-sig-box{min-height:9mm!important;padding:.45mm!important;font-size:5.1pt!important;line-height:1.05!important;}
.bul-content{bottom:20mm!important;gap:.45mm!important;}
/* Les cadres d'identitÃ© commencent sous les deux logos, centrÃ©s dans la largeur utile. */
.bul-info-row{width:100%!important;max-width:100%!important;margin-left:auto!important;margin-right:auto!important;justify-content:center!important;align-items:stretch!important;}
.bul-info-box{box-sizing:border-box!important;}
.bul-info-box.wide{flex:2 1 0!important;}
.bul-info-row:not(:first-child) .bul-info-box{flex:1 1 0!important;}
.bul-info-row{display:flex!important;align-items:stretch!important;gap:1.2mm!important;flex:0 0 9mm!important;min-height:9mm!important;margin:0!important;}
.bul-info-box{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;text-align:left!important;gap:1mm!important;min-height:9mm!important;padding:.7mm 1.2mm!important;border:1px solid #174b8b!important;border-radius:1.4mm!important;background:rgba(255,255,255,.96)!important;}
.bul-info-lbl{display:inline-flex!important;align-items:center!important;white-space:nowrap!important;font-size:7pt!important;line-height:1.05!important;margin:0!important;color:#174b8b!important;font-weight:900!important;}
.bul-info-val{display:inline!important;font-size:9pt!important;line-height:1.08!important;color:#102f58!important;font-weight:900!important;}
.bul-info-lbl i.fa-solid{font-size:7pt!important;color:#d4a500!important;margin-right:.6mm!important;}
.bul-section-title{position:relative!important;isolation:isolate!important;width:100%!important;box-sizing:border-box!important;flex:0 0 9mm!important;min-height:9mm!important;display:grid!important;grid-template-columns:10mm auto 10mm!important;align-items:center!important;justify-content:center!important;gap:0!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;color:#fff!important;font-size:8pt!important;line-height:1!important;}
.bul-section-title::before{content:''!important;position:absolute!important;left:0!important;right:0!important;top:50%!important;height:.65mm!important;transform:translateY(-50%)!important;background:linear-gradient(90deg,transparent,#e6b817 8%,#e6b817 92%,transparent)!important;z-index:-1!important;}
.bul-section-title>i.fa-solid{position:relative!important;z-index:2!important;display:flex!important;align-items:center!important;justify-content:center!important;width:9mm!important;height:9mm!important;box-sizing:border-box!important;margin:0!important;border:1mm solid #f4c318!important;border-radius:2mm!important;background:linear-gradient(145deg,#1c5b9d,#092e68)!important;color:#ffd84a!important;font-size:14pt!important;box-shadow:0 .5mm 1mm rgba(0,0,0,.18)!important;}
.bul-section-title-text{position:relative!important;z-index:1!important;display:block!important;justify-self:center!important;width:max-content!important;max-width:100%!important;white-space:nowrap!important;text-align:center!important;padding:1.6mm 5mm!important;border:1px solid #f4c318!important;border-radius:8mm!important;background:linear-gradient(180deg,#1c5b9d,#092e68)!important;color:#fff!important;font-size:8pt!important;font-weight:900!important;letter-spacing:.15px!important;box-shadow:0 .5mm 1mm rgba(0,0,0,.18)!important;}
.bul-section-title-end{display:block!important;}
.bul-section-title i.fa-solid{font-size:14pt!important;color:#ffd84a!important;}
.bul-tbl1,.bul-tbl2{width:100%!important;margin:0!important;table-layout:fixed!important;border-collapse:collapse!important;}
.bul-tbl1 th:first-child,.bul-tbl1 td:first-child{width:39mm!important;min-width:39mm!important;max-width:39mm!important;}
.bul-tbl2 th:first-child,.bul-tbl2 td:first-child{width:45mm!important;min-width:45mm!important;max-width:45mm!important;}
.bul-tbl1 th.bul-subject-heading,.bul-tbl2 th.bul-subject-heading,.bul-tbl2 th:first-child{background:linear-gradient(180deg,#174b91,#082e69)!important;color:#fff!important;font-size:8pt!important;font-weight:900!important;letter-spacing:.25px!important;border:1px solid #d4e5f8!important;text-align:center!important;}
.bul-tbl1 td.bul-subject-cell,.bul-tbl2 td.bul-subject-cell{padding:.8mm 1mm!important;font-size:7pt!important;line-height:1.05!important;}
.bul-subject-cell .bul-subject-icon{width:5.5mm!important;height:5.5mm!important;min-width:5.5mm!important;margin-right:1mm!important;}
.bul-subject-cell .bul-subject-icon i.fa-solid{font-size:8pt!important;}
.bul-subject-cell .bul-subject-name{font-size:7pt!important;}
.bul-tbl1 th,.bul-tbl2 th{font-size:6.2pt!important;line-height:1.05!important;padding:.7mm .35mm!important;}
.bul-tbl1 td,.bul-tbl2 td{font-size:6.4pt!important;line-height:1.05!important;padding:.65mm .3mm!important;}
.bul-tbl1 tbody tr{height:6mm!important;}
.bul-tbl2 tbody tr{height:5.5mm!important;}
.bul-grade-wrap{flex:0 0 18mm!important;height:18mm!important;margin:0!important;}
.bul-grade-tbl{height:100%!important;width:100%!important;}
.bul-grade-tbl th,.bul-grade-tbl td{font-size:6pt!important;padding:.8mm .3mm!important;}
.bul-footer-grid{flex:0 0 12mm!important;min-height:12mm!important;display:grid!important;grid-template-columns:repeat(3,1fr)!important;gap:1mm!important;margin:0!important;}
.bul-footer-box{padding:1mm!important;}
.bul-footer-lbl{font-size:6.5pt!important;line-height:1.05!important;margin:0 0 .5mm!important;}
.bul-footer-val{font-size:7.5pt!important;line-height:1.05!important;}
.bul-decision-row{flex:0 0 10mm!important;min-height:10mm!important;display:flex!important;align-items:stretch!important;gap:1.5mm!important;margin:0!important;}
.bul-decision-box{width:auto!important;min-width:0!important;padding:1mm!important;display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;text-align:left!important;gap:1.2mm!important;}
.bul-decision-lbl{display:inline-flex!important;align-items:center!important;white-space:nowrap!important;font-size:6.5pt!important;line-height:1.05!important;margin:0!important;}
.bul-decision-val{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-width:3mm!important;font-size:8pt!important;line-height:1!important;margin:0!important;}
.bul-sig-row{flex:0 0 12mm!important;min-height:12mm!important;display:grid!important;grid-template-columns:repeat(4,1fr)!important;gap:1mm!important;margin:0!important;}
.bul-sig-box{min-height:12mm!important;padding:1mm!important;font-size:6pt!important;}
/* Alignement strict de toute la partie basse : mÃªmes bords, mÃªmes largeurs et colonnes rÃ©guliÃ¨res. */
.bul-tbl1,.bul-tbl2,.bul-grade-tbl{width:100%!important;max-width:100%!important;table-layout:fixed!important;border-collapse:collapse!important;margin-left:0!important;margin-right:0!important;}
.bul-grade-wrap{width:100%!important;max-width:100%!important;box-sizing:border-box!important;margin-left:0!important;margin-right:0!important;}
.bul-footer-grid{width:100%!important;max-width:100%!important;box-sizing:border-box!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:1.2mm!important;margin:1mm 0!important;}
.bul-footer-box{min-width:0!important;box-sizing:border-box!important;}
.bul-decision-row{width:100%!important;max-width:100%!important;box-sizing:border-box!important;display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:1.2mm!important;margin:1mm 0!important;align-items:stretch!important;}
.bul-decision-box{width:auto!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important;margin:0!important;}
.bul-sig-row{width:100%!important;max-width:100%!important;box-sizing:border-box!important;display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:1.2mm!important;margin:1mm 0 0!important;}
.bul-sig-box{min-width:0!important;max-width:none!important;box-sizing:border-box!important;margin:0!important;overflow-wrap:anywhere!important;}
.bul-tbl1 th,.bul-tbl1 td,.bul-tbl2 th,.bul-tbl2 td,.bul-grade-tbl th,.bul-grade-tbl td{box-sizing:border-box!important;}
/* En-tÃªtes des tableaux : caractÃ¨res plus grands et bien gras pour une lecture nette sur papier. */
.bul-tbl1 thead tr:first-child th{font-size:7.4pt!important;font-weight:900!important;line-height:1.05!important;padding:1mm .45mm!important;letter-spacing:.1px!important;}
.bul-tbl1 thead tr:nth-child(2) th{font-size:7.1pt!important;font-weight:900!important;line-height:1.05!important;padding:.85mm .35mm!important;}
.bul-tbl2 thead th{font-size:7.2pt!important;font-weight:900!important;line-height:1.05!important;padding:.9mm .4mm!important;}
.bul-grade-tbl thead th,.bul-grade-tbl tbody td{font-size:6.6pt!important;font-weight:900!important;line-height:1!important;padding:.55mm .25mm!important;}
/* Correction finale : tableaux contenus dans leur zone, pied de page horizontal et signatures visibles. */
.bul-content{top:42mm!important;bottom:20mm!important;gap:.45mm!important;overflow:hidden!important;}
.bul-section-title{flex:0 0 6mm!important;min-height:6mm!important;height:6mm!important;font-size:6.5pt!important;}
.bul-section-title>i.fa-solid{width:6mm!important;height:6mm!important;font-size:9pt!important;border-width:.5mm!important;}
.bul-section-title-text{font-size:6.5pt!important;padding:.8mm 3mm!important;}
.bul-tbl1{flex:0 1 78mm!important;height:78mm!important;min-height:0!important;max-height:78mm!important;overflow:hidden!important;}
.bul-tbl2{flex:0 1 49mm!important;height:49mm!important;min-height:0!important;max-height:49mm!important;overflow:hidden!important;}
.bul-tbl1 tbody tr,.bul-tbl2 tbody tr{height:4.2mm!important;}
.bul-tbl1 th,.bul-tbl2 th{padding:.45mm .25mm!important;font-size:6pt!important;line-height:1!important;}
.bul-tbl1 td,.bul-tbl2 td{padding:.4mm .2mm!important;font-size:5.8pt!important;line-height:1!important;}
.bul-grade-wrap{flex:0 0 13mm!important;height:13mm!important;min-height:13mm!important;overflow:hidden!important;}
.bul-grade-tbl th,.bul-grade-tbl td{padding:.35mm .18mm!important;font-size:5.5pt!important;line-height:.95!important;}
/* Ã‰chelle latÃ©rale et pied de bulletin harmonisÃ©s sur le modÃ¨le fourni. */
.bul-grade-wrap{position:relative!important;display:block!important;padding-left:26mm!important;box-sizing:border-box!important;overflow:hidden!important;}
.bul-grade-wrap::before{content:"Ã‰CHELLE\\A DE NOTATION\\A (POURCENTAGE)"!important;white-space:pre!important;position:absolute!important;left:0!important;top:0!important;bottom:0!important;width:24mm!important;display:flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;padding:1mm!important;box-sizing:border-box!important;border:1px solid #d9b53b!important;border-radius:3mm!important;background:linear-gradient(145deg,#174b91,#082e68)!important;color:#fff!important;font-size:7pt!important;line-height:1.2!important;font-weight:900!important;}
.bul-grade-wrap{position:relative!important;display:flex!important;flex-direction:row!important;align-items:stretch!important;gap:1mm!important;padding:0!important;box-sizing:border-box!important;overflow:hidden!important;}
.bul-grade-wrap::before{display:none!important;content:none!important;}
.bul-grade-scale-label{flex:0 0 25mm!important;width:25mm!important;min-width:25mm!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;text-align:center!important;padding:1mm!important;box-sizing:border-box!important;border:1px solid #e4b92f!important;border-radius:3mm!important;background:linear-gradient(145deg,#174b91,#082e68)!important;color:#fff!important;font-size:7pt!important;line-height:1.2!important;font-weight:900!important;}
.bul-grade-scale-label small{font-size:5.4pt!important;font-weight:800!important;}
.bul-grade-tbl{flex:1 1 auto!important;width:calc(100% - 26mm)!important;height:100%!important;margin:0!important;table-layout:fixed!important;}
.bul-grade-tbl th:first-child,.bul-grade-tbl td:first-child{width:23mm!important;font-weight:900!important;}
.bul-grade-tbl .bul-grade-d1{background:#20c83a!important;color:#fff!important;}
.bul-grade-tbl .bul-grade-c2{background:#1264e8!important;color:#fff!important;}
.bul-grade-tbl .bul-grade-c3{background:#073b4c!important;color:#fff!important;}
.bul-grade-tbl .bul-grade-c4{background:#16b5df!important;color:#fff!important;}
.bul-grade-tbl .bul-grade-c5{background:#ffe000!important;color:#111!important;}
.bul-grade-tbl .bul-grade-p6{background:#7416d8!important;color:#fff!important;}
.bul-grade-tbl .bul-grade-p7{background:#e50083!important;color:#fff!important;}
.bul-grade-tbl .bul-grade-p8{background:#ed1010!important;color:#fff!important;}
.bul-grade-tbl .bul-grade-p9{background:#d9d9d9!important;color:#111!important;}
.bul-footer-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;flex:0 0 13mm!important;height:13mm!important;min-height:13mm!important;gap:2mm!important;margin:1mm 0!important;}
.bul-footer-box{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;gap:0!important;min-width:0!important;height:13mm!important;padding:0!important;overflow:hidden!important;border:1px solid #d9b53b!important;border-radius:3mm!important;background:#fff!important;box-shadow:0 .4mm 1mm rgba(20,50,90,.12)!important;}
.bul-footer-lbl{display:flex!important;align-items:center!important;justify-content:center!important;gap:1mm!important;white-space:nowrap!important;height:6mm!important;flex:0 0 6mm!important;margin:0!important;padding:0 .8mm!important;background:linear-gradient(180deg,#2364a6,#0c3974)!important;color:#fff!important;font-size:6.4pt!important;line-height:1!important;font-weight:900!important;border-radius:2.5mm 2.5mm 0 0!important;}
.bul-footer-lbl i.fa-solid{font-size:8pt!important;color:#ffd43b!important;margin:0!important;}
.bul-footer-val{display:flex!important;align-items:center!important;justify-content:center!important;flex:1 1 auto!important;min-height:0!important;white-space:nowrap!important;font-size:8.5pt!important;line-height:1!important;font-weight:900!important;color:#101b2b!important;padding:.4mm!important;}
.bul-decision-row{flex:0 0 8mm!important;height:8mm!important;min-height:8mm!important;gap:2mm!important;margin:1mm 0!important;}
.bul-decision-box{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;gap:2mm!important;padding:.6mm 1mm!important;border:1px solid #9bb4ce!important;border-radius:2.5mm!important;background:linear-gradient(180deg,#f7fbff,#eaf2fa)!important;}
.bul-decision-box:has(.bul-decision-check.is-checked){background:linear-gradient(180deg,#e8fff0,#c9f5d7)!important;border-color:#79d69a!important;}
.bul-decision-check{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:5mm!important;height:5mm!important;min-width:5mm!important;border:1px solid #15202c!important;border-radius:1mm!important;background:#fff!important;color:#15803d!important;font-size:8pt!important;}
.bul-decision-check.is-checked{border-color:#20b85b!important;background:#fff!important;}
.bul-decision-check i.fa-solid{font-size:8pt!important;color:#16a34a!important;margin:0!important;}
.bul-decision-lbl{font-size:6.8pt!important;line-height:1!important;font-weight:900!important;color:#111827!important;}
.bul-decision-val{display:none!important;}
.bul-sig-row{flex:0 0 19mm!important;height:19mm!important;min-height:19mm!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:2mm!important;margin:1mm 0 0!important;}
.bul-sig-box{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:space-between!important;min-width:0!important;min-height:19mm!important;height:19mm!important;padding:1.2mm!important;font-size:6.5pt!important;line-height:1.05!important;text-align:center!important;border:1px solid #244f86!important;border-radius:3mm!important;background:linear-gradient(180deg,#fff,#f8fbff)!important;color:#101b2b!important;overflow:hidden!important;}
.bul-sig-box strong{display:block!important;font-size:6.5pt!important;font-weight:900!important;white-space:nowrap!important;}
.bul-sig-box small{display:block!important;font-size:5pt!important;line-height:1!important;}
.bul-sign-line{display:block!important;width:90%!important;border-bottom:1px dotted #243b5b!important;margin:0 auto 1mm!important;height:5mm!important;flex:0 0 5mm!important;}
/* Ã‰chelle complÃ¨te : les lignes POINTS et MENTION restent entiÃ¨rement visibles. */
.bul-grade-wrap{flex:0 0 25mm!important;height:25mm!important;min-height:25mm!important;max-height:25mm!important;overflow:visible!important;}
.bul-grade-wrap::before{display:none!important;content:none!important;}
.bul-grade-scale-label{flex:0 0 25mm!important;width:25mm!important;min-width:25mm!important;height:25mm!important;}
.bul-grade-tbl{height:25mm!important;min-height:25mm!important;max-height:25mm!important;table-layout:fixed!important;}
.bul-grade-tbl thead tr,.bul-grade-tbl tbody tr{height:6.25mm!important;}
.bul-grade-tbl th,.bul-grade-tbl td{height:6.25mm!important;padding:.45mm .2mm!important;font-size:5.2pt!important;line-height:1.05!important;white-space:normal!important;overflow:visible!important;overflow-wrap:anywhere!important;vertical-align:middle!important;}
.bul-grade-tbl th:first-child,.bul-grade-tbl td:first-child{width:23mm!important;font-size:5.2pt!important;white-space:nowrap!important;}
.bul-grade-tbl tbody tr:last-child td:not(:first-child){font-size:4.5pt!important;line-height:1!important;padding:.25mm .1mm!important;}
.bul-tbl1{flex-basis:58mm!important;height:58mm!important;max-height:58mm!important;}
.bul-tbl2{flex-basis:32mm!important;height:32mm!important;max-height:32mm!important;}
/* Ajustement rÃ©el de la zone utile : ne pas couper les cadres de signature. */
.bul-content{bottom:35mm!important;overflow:visible!important;}
.bul-sig-row{position:relative!important;z-index:3!important;flex-shrink:0!important;}
.bul-sig-box{position:relative!important;z-index:3!important;overflow:visible!important;}
/* Signatures lÃ©gÃ¨rement rÃ©duites pour rester au-dessus du dÃ©cor infÃ©rieur. */
.bul-sig-row{flex:0 0 13mm!important;height:13mm!important;min-height:13mm!important;margin:.5mm 0 0!important;gap:1.5mm!important;}
.bul-sig-box{height:13mm!important;min-height:13mm!important;padding:.7mm!important;font-size:5.8pt!important;}
.bul-sign-line{height:3.5mm!important;flex:0 0 3.5mm!important;margin-bottom:.5mm!important;}
/* Notes et rÃ©sultats : caractÃ¨res plus gras, plus grands et plus contrastÃ©s. */
.bul-tbl1 tbody td:not(.bul-subject-cell),
.bul-tbl2 tbody td:not(.bul-subject-cell){font-size:7.4pt!important;font-weight:900!important;color:#101827!important;line-height:1.1!important;text-shadow:0 0 .1px currentColor!important;}
.bul-tbl1 tbody td.bul-subject-cell,
.bul-tbl2 tbody td.bul-subject-cell{font-weight:800!important;color:#102f58!important;}
.bul-tbl1 tfoot td,.bul-tbl2 tfoot td,
.bul-tbl1 .grand-row td,.bul-tbl2 .grand-row td{font-size:7.6pt!important;font-weight:900!important;color:#071b35!important;}
/* Ligne MENTION : visibilitÃ© renforcÃ©e, mÃªme pour les mentions longues. */
.bul-grade-tbl tbody tr:last-child{height:8mm!important;min-height:8mm!important;}
.bul-grade-tbl tbody tr:last-child td{height:8mm!important;min-height:8mm!important;padding:.55mm .25mm!important;font-size:6.6pt!important;font-weight:900!important;line-height:1.08!important;color:#102f58!important;white-space:normal!important;overflow:visible!important;overflow-wrap:anywhere!important;word-break:normal!important;vertical-align:middle!important;}
.bul-grade-tbl tbody tr:last-child td:first-child{font-size:6.6pt!important;font-weight:900!important;color:#123f7d!important;white-space:nowrap!important;}
.bul-grade-tbl tbody tr:last-child td:not(:first-child){font-size:6.2pt!important;font-weight:900!important;color:#102f58!important;}
@media print {
  body {
    margin: 0;
    padding: 0;
  }
  .bul-print {
    width: 210mm;
    min-height: 297mm;
    page-break-after: always;
  }
}
`;

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<link rel="icon" type="image/png" sizes="32x32" href="/asset/img/logo_eden.png">
    <link rel="apple-touch-icon" href="/asset/img/logo_eden.png">
    <meta name="theme-color" content="#1e3a5f">
    <script type="application/ld+json" id="site-organization-schema">
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Eden Family School",
      "url": "https://edensmart-c7019.web.app/",
      "logo": "https://edensmart-c7019.web.app/asset/img/logo_eden.png",
      "image": "https://edensmart-c7019.web.app/asset/img/logo_eden.png"
    }
    <\/script>

    
<meta charset="UTF-8">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
<title>Bulletin Scolaire</title>
<style>
${bulletinCSS}
</style>
</head>
<body>
<div class="bul-print">
  <img class="bul-bg" src="${bulletinBackground}" alt="Fond du bulletin Eden Family School">
  <div class="bul-header-textonly" aria-label="En-tÃªte Eden Family School">
    <div class="bul-header-school">EDEN <span>FAMILY</span> SCHOOL</div>
    <div class="bul-header-tagline">Learning by Doing</div>
    <div class="bul-header-rule"></div>
    <div class="bul-header-branch"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> BRANCHE : ${(b.branch || "KACYIRU").toUpperCase()}</div>
    <div class="bul-header-title">BULLETIN SCOLAIRE</div>
  </div>
  <div class="bul-content">

    <!-- â•â• STUDENT INFO â•â• -->
    <div class="bul-info-row">
      <div class="bul-info-box wide">
        <div class="bul-info-lbl"><i class="fa-solid fa-user" aria-hidden="true"></i> NOMS :</div>
        <div class="bul-info-val">${b.studentName}</div>
      </div>
      <div class="bul-info-box">
        <div class="bul-info-lbl"><i class="fa-solid fa-id-card" aria-hidden="true"></i> SDMS CODE :</div>
        <div class="bul-info-val">${b.sdmsCode || b.sdms_code || b.studentCode || b.student_code || b.code || b.admissionNumber || "â€”"}</div>
      </div>
      <div class="bul-info-box">
        <div class="bul-info-lbl"><i class="fa-solid fa-calendar-days" aria-hidden="true"></i> DATE :</div>
        <div class="bul-info-val">${b.date||'â€”'}</div>
      </div>
    </div>
    <div class="bul-info-row">
      <div class="bul-info-box wide">
        <div class="bul-info-lbl"><i class="fa-solid fa-chalkboard-user" aria-hidden="true"></i> ENSEIGNANT(E) :</div>
        <div class="bul-info-val">${b.teacher}</div>
      </div>
      <div class="bul-info-box">
        <div class="bul-info-lbl"><i class="fa-solid fa-school" aria-hidden="true"></i> BRANCHE :</div>
        <div class="bul-info-val">${b.branch ? b.branch.toUpperCase() : 'â€”'}</div>
      </div>
      <div class="bul-info-box">
        <div class="bul-info-lbl"><i class="fa-solid fa-users" aria-hidden="true"></i> CLASSE :</div>
        <div class="bul-info-val">${b.class||'â€”'}</div>
      </div>
    </div>

    <!-- â•â• TABLEAU 1 â•â• -->
    <div class="bul-section-title bul-section-title-table1"><i class="fa-solid fa-book-open" aria-hidden="true"></i><span class="bul-section-title-text">TABLEAU 1 â€” RÃ‰SULTATS PAR MATIÃˆRE</span><span class="bul-section-title-end"></span></div>
    <table class="bul-tbl1">
      <thead>
        <tr>
          <th rowspan="2" class="bul-subject-heading"><i class="fa-solid fa-book-open" aria-hidden="true"></i> MATIÃˆRES</th>
          <th colspan="3">MAX Tot</th>
          <th colspan="3">1Ã¨re Trimestre</th>
          <th colspan="3">2Ã¨me Trimestre</th>
          <th colspan="3">3Ã¨me Trimestre</th>
          <th colspan="3">AnnÃ©e</th>
        </tr>
        <tr>
          <th>Test</th><th>Ex</th><th>Tot</th>
          <th>Test</th><th>Ex</th><th>Tot</th>
          <th>Test</th><th>Ex</th><th>Tot</th>
          <th>Test</th><th>Ex</th><th>Tot</th>
          <th>Mx</th><th>Tot</th><th>%</th>
        </tr>
      </thead>
      <tbody>
        ${tbl1Rows}
        <tr class="grand-row">
          <td>GRAND TOTAL</td>
          <td>500</td><td>500</td><td>1000</td>
          <td colspan="2"></td><td>${d.tri[0] ? formatDecimal(d.tri[0]) : ''}</td>
          <td colspan="2"></td><td>${d.tri[1] ? formatDecimal(d.tri[1]) : ''}</td>
          <td colspan="2"></td><td>${d.tri[2] ? formatDecimal(d.tri[2]) : ''}</td>
          <td>${maxGrand}</td>
          <td>${d.totalAnnual ? formatDecimal(d.totalAnnual) : ''}</td>
          <td>${grandPct}</td>
        </tr>
        <tr class="pct-row">
          <td colspan="4" style="text-align:left;padding-left:2mm;font-weight:900;font-size:6pt;">POURCENTAGE</td>
          <td colspan="3" style="font-weight:900;background:#fffbe6;">${trim1Pct ? trim1Pct + '%' : 'â€”'}</td>
          <td colspan="3" style="font-weight:900;background:#fffbe6;">${trim2Pct ? trim2Pct + '%' : 'â€”'}</td>
          <td colspan="3" style="font-weight:900;background:#fffbe6;">${trim3Pct ? trim3Pct + '%' : 'â€”'}</td>
          <td colspan="3" style="font-weight:900;background:#e8f5e9;">${d.totalAnnual ? d.annualPct + '%' : 'â€”'}</td>
        </tr>
        <tr class="pct-row">
          <td colspan="4" style="text-align:left;padding-left:2mm;font-weight:900;font-size:6pt;">PLACE</td>
          <td colspan="3" style="font-weight:900;background:#fffbe6;">${b.trim1Place || 'â€”'}</td>
          <td colspan="3" style="font-weight:900;background:#fffbe6;">${b.trim2Place || 'â€”'}</td>
          <td colspan="3" style="font-weight:900;background:#fffbe6;">${b.trim3Place || 'â€”'}</td>
          <td colspan="3" style="font-weight:900;background:#e8f5e9;">${annualPlace || 'â€”'}</td>
        </tr>
      </tbody>
    </table>

    <!-- â•â• TABLEAU 2 â•â• -->
    <div class="bul-section-title bul-section-title-table2"><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i><span class="bul-section-title-text">TABLEAU 2 â€” LEÃ‡ONS DES EXAMENS</span><span class="bul-section-title-end"></span></div>
    <table class="bul-tbl2">
      <thead>
        <tr>
          <th class="bul-subject-heading"><i class="fa-solid fa-book-open" aria-hidden="true"></i> MATIÃˆRES</th>
          <th>MAX</th>
          <th>LES POINTS</th>
          <th>POURCENTAGE</th>
          <th>GRADE</th>
          <th>TOT EN GRADE</th>
        </tr>
      </thead>
      <tbody>
        ${tbl2Rows}
        <tr class="grand-row">
          <td>GRAND TOTAL</td>
          <td>${examMax||0}</td>
          <td>${examTotal ? formatDecimal(examTotal) : ''}</td>
          <td>${examPct}</td>
          <td></td>
          <td></td>
        </tr>
      </tbody>
    </table>

    <!-- â•â• GRADE TABLE â•â• -->
    <div class="bul-grade-wrap">
      <div class="bul-grade-scale-label">Ã‰CHELLE<br>DE NOTATION<br><small>(POURCENTAGE)</small></div>
      <table class="bul-grade-tbl">
        <thead>
          <tr>
            <th>GRADE</th>
            <th class="bul-grade-d1">D1</th>
            <th class="bul-grade-c2">C2</th>
            <th class="bul-grade-c3">C3</th>
            <th class="bul-grade-c4">C4</th>
            <th class="bul-grade-c5">C5</th>
            <th class="bul-grade-p6">P6</th>
            <th class="bul-grade-p7">P7</th>
            <th class="bul-grade-p8">P8</th>
            <th class="bul-grade-p9">P9</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="bul-grade-row-label">POURCENTAGE</td>
            <td>80â€“100</td><td>75â€“79</td><td>70â€“74</td><td>60â€“69</td><td>55â€“59</td><td>50â€“54</td><td>45â€“49</td><td>40â€“44</td><td>39â€“0</td>
          </tr>
          <tr>
            <td class="bul-grade-row-label">POINTS</td>
            <td>5</td><td>4</td><td>3</td><td>2</td><td>1</td><td>0</td><td>0</td><td>0</td><td>0</td>
          </tr>
          <tr>
            <td class="bul-grade-row-label">MENTION</td>
            <td>Excellent</td><td>TrÃ¨s bien</td><td>Bien</td><td>Assez bien</td><td>Passable</td><td>Faible</td><td>Insuffisant</td><td>TrÃ¨s insuffisant</td><td>Ã‰chec</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- â•â• FOOTER INFO â•â• -->
    <div class="bul-footer-grid">
      <div class="bul-footer-box">
        <div class="bul-footer-lbl"><i class="fa-solid fa-award" aria-hidden="true"></i> CONDUITE</div>
        <div class="bul-footer-val">${b.conduite||'â€”'}</div>
      </div>
      <div class="bul-footer-box">
        <div class="bul-footer-lbl"><i class="fa-solid fa-chart-column" aria-hidden="true"></i> PLACE DU BULLETIN</div>
        <div class="bul-footer-val">${b.place||'â€”'}</div>
      </div>
      <div class="bul-footer-box">
        <div class="bul-footer-lbl"><i class="fa-solid fa-users" aria-hidden="true"></i> REMARQUES EN DÃ‰LIBÃ‰RATION</div>
        <div class="bul-footer-val">${b.remarqueDelib||'â€”'}</div>
      </div>
    </div>

    <!-- â•â• DÃ‰CISION â”‚ STATUTS â•â• -->
    <div class="bul-decision-row">
      <div class="bul-decision-box"><span class="bul-decision-check ${b.remarqueDelib==='PROMU(E)'?'is-checked':''}">${b.remarqueDelib==='PROMU(E)'?'<i class="fa-solid fa-check"></i>':''}</span><div class="bul-decision-lbl">PROMU(E)</div></div>
      <div class="bul-decision-box"><span class="bul-decision-check ${b.remarqueDelib==='REDOUBLÃ‰(E)'?'is-checked':''}">${b.remarqueDelib==='REDOUBLÃ‰(E)'?'<i class="fa-solid fa-check"></i>':''}</span><div class="bul-decision-lbl">REDOUBLÃ‰(E)</div></div>
      <div class="bul-decision-box"><span class="bul-decision-check ${b.remarqueDelib==='EXCLU(E)'?'is-checked':''}">${b.remarqueDelib==='EXCLU(E)'?'<i class="fa-solid fa-check"></i>':''}</span><div class="bul-decision-lbl">EXCLU(E)</div></div>
    </div>

    <!-- â•â• SIGNATURES â•â• -->
    <div class="bul-sig-row">
      <div class="bul-sig-box"><strong>Signature de l'enseignant(e)</strong><span class="bul-sign-line"></span></div>
      <div class="bul-sig-box"><strong>Signature des Parents</strong><span class="bul-sign-line"></span></div>
      <div class="bul-sig-box"><strong>Signature du Directeur de lâ€™Ã‰cole</strong>${b.directorDetailsEnabled && (b.directorCity || b.directorDate || b.directorName) ? `<small>Fait Ã  ${b.directorCity || "â€¦â€¦â€¦â€¦"} le ${b.directorDate ? new Date(b.directorDate + "T00:00:00").toLocaleDateString("fr-FR") : "â€¦â€¦/â€¦â€¦/20â€¦"} â€” ${b.directorName || ""}</small>` : ""}<span class="bul-sign-line"></span></div>
    </div>

    <!-- â•â• WATERMARK â•â• -->
    <div class="bul-watermark"><em>Interdiction formelle de reproduire ce bulletin sous peine des sanctions prÃ©vues par la loi.</em></div>

  </div>
</div></body></html>`;
}

// ===== PALMARES =====
function gradeLabel(p){return p>=80?'D1':p>=75?'C2':p>=70?'C3':p>=60?'C4':p>=55?'C5':p>=50?'P6':p>=45?'P7':p>=40?'P8':'P9';}

function assignRankWithTies(students){
  const totalStudents = students.length;
  let currentRank = 0;
  let previousPercentage = null;

  students.forEach((s, index) => {
    if (index === 0 || s.percentage !== previousPercentage) {
      currentRank = index + 1;
      previousPercentage = s.percentage;
    }

    s.rank = currentRank;
    s.rankLabel = `${s.rank}/${totalStudents}`;
  });
}

function getPalmaresAssignedRoster(){
  // Access the page-level teacher roster from a separate scope so no local
  // variable inside loadPalmares can shadow it and trigger a TDZ error.
  const visible = (typeof filteredStudents !== 'undefined' && Array.isArray(filteredStudents)) ? filteredStudents : [];
  const all = (typeof allStudents !== 'undefined' && Array.isArray(allStudents)) ? allStudents : [];
  return visible.length ? visible : all;
}

async function loadPalmares(){
  const selectedClassRaw = document.getElementById('class-select').value;
  const selectedTrim = document.getElementById('trimester-select').value || 'annuel';
  const palmaresTable = document.getElementById('palmaresTable');
  const showPalmaresMessage = (kind, message) => {
    palmaresTable.innerHTML = `<tr class="pt-table-message-row"><td colspan="9"><div class="pt-table-message ${kind}">${kind === 'pt-message-loading' ? '<span class="pt-loading-spinner"></span>' : ''}<span>${message}</span></div></td></tr>`;
  };
  showPalmaresMessage('pt-message-loading', 'Chargement des Ã©lÃ¨ves et de leurs rÃ©sultatsâ€¦');
  try {
  const withPalmaresTimeout = (promise, ms = 12000) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Le serveur met trop de temps Ã  rÃ©pondre. RÃ©essayez dans quelques instants.')), ms))]);
  // Ensure the teacher roster is loaded before building the PalmarÃ¨s.
  let teacherRoster = getPalmaresAssignedRoster();
  if (!teacherRoster.length && typeof loadStudents === 'function' && auth.currentUser) {
    await withPalmaresTimeout(loadStudents());
    teacherRoster = getPalmaresAssignedRoster();
  }
  // Use exactly the same teacher-assigned roster as Â« Mes Ã©lÃ¨ves Primaires Â».
  // Do not query /students globally here: that bypasses the teacher's assignments.
  const readStudentClass = s => {
    let value = s.class ?? s.classe ?? s.classes ?? s.studentClass ?? s.className ?? s.class_name ?? '';
    if (Array.isArray(value)) value = value.find(v => String(v || '').trim()) || '';
    if (value && typeof value === 'object') value = value.name || value.label || value.class || value.classe || '';
    return normalizeClass(String(value || '').split(',')[0].trim());
  };
  const rosterSource = teacherRoster;
  const rosterMap = new Map();
  rosterSource.forEach(s => {
    const id = String(s._id || s.id || s.studentId || '');
    if (id) rosterMap.set(id, { ...s, id });
  });
  const teacherBranchKey = normalizeClass(currentTeacher?.branch || currentTeacher?.branche || currentTeacher?.branchName || currentTeacher?.schoolBranch || '');
  let assignedRoster = [...rosterMap.values()].filter(s => {
    const cls = readStudentClass(s);
    const branch = normalizeClass(s.branch || s.branche || s.schoolBranch || s.branchName || '');
    const primary = /^p[1-5]/i.test(cls.replace(/[^a-z0-9]/gi,'')) || /primaire|primary/i.test(String(s.section || s.level || s.levelName || s.branchSection || ''));
    return !!cls && primary && (!teacherBranchKey || !branch || branch === teacherBranchKey);
  });
  const assignedClasses = [...new Set(assignedRoster.map(readStudentClass).filter(Boolean))];
  const classSelect = document.getElementById('class-select');
  if (classSelect) {
    const previous = selectedClassRaw;
    classSelect.innerHTML = '<option value="">Toutes les classes</option>' + assignedClasses.sort().map(c => '<option value="'+c+'">'+c.toUpperCase()+'</option>').join('');
    if (previous && assignedClasses.includes(normalizeClass(previous))) classSelect.value = normalizeClass(previous);
  }
  if (selectedClassRaw) assignedRoster = assignedRoster.filter(s => readStudentClass(s) === normalizeClass(selectedClassRaw));
  if (!assignedRoster.length) {
    showPalmaresMessage('pt-message-info', 'Aucun Ã©lÃ¨ve attribuÃ© trouvÃ© pour cette sÃ©lection. VÃ©rifiez la classe et la branche de votre profil.');
    return;
  }
  // Load all assigned-class bulletin branches concurrently to avoid long serial waits.
  const bulletins = {};
  const rosterClasses = [...new Set(assignedRoster.map(readStudentClass).filter(Boolean))];
  const bulletinSnapshots = await Promise.all(rosterClasses.map(cls => {
    const sample = assignedRoster.find(s => readStudentClass(s) === cls);
    return withPalmaresTimeout(db.ref(primaryBulletinsClassPath(cls, sample)).once('value'));
  }));
  bulletinSnapshots.forEach(snap => { if (snap.exists()) snap.forEach(child => { bulletins[child.key] = child.val(); }); });
  const palmaresStudents = assignedRoster;

  // Merge
  const students = palmaresStudents.map(s => {
    const b = bulletins[s.id] || {};
    const trim1Total = Number(b.trim1Total || 0);
    const trim2Total = Number(b.trim2Total || 0);
    const trim3Total = Number(b.trim3Total || 0);
    const annualTotal = trim1Total + trim2Total + trim3Total;
    const averageScore = annualTotal / 3;

    let displayTotal;
    let computedPct;

    if (selectedTrim === '1') {
      displayTotal = trim1Total;
      computedPct = trim1Total ? formatDecimal(trim1Total / 1000 * 100) : '0.0';
    } else if (selectedTrim === '2') {
      displayTotal = trim2Total;
      computedPct = trim2Total ? formatDecimal(trim2Total / 1000 * 100) : '0.0';
    } else if (selectedTrim === '3') {
      displayTotal = trim3Total;
      computedPct = trim3Total ? formatDecimal(trim3Total / 1000 * 100) : '0.0';
    } else {
      const annualAvg = (trim1Total + trim2Total + trim3Total) / 3;
      displayTotal = annualAvg;
      computedPct = annualAvg > 0
        ? formatDecimal(annualAvg / 1000 * 100)
        : (Number(b.annualPct) > 0
            ? formatDecimal(Number(b.annualPct))
            : (Number(b.annualPercentage) > 0
                ? formatDecimal(Number(b.annualPercentage))
                : '0.0'));
    }

    const grade = gradeLabel(Number(computedPct));

    return {
      id: s.id,
      name: s.name || s.fullName || [s.firstName || s.prenom, s.lastName || s.nom].filter(Boolean).join(' ') || 'Ã‰lÃ¨ve',
      class: s.class || s.classe || s.classes || s.studentClass || '',
      branch: s.branch || s.branche || s.schoolBranch || s.branchName || '',
      total: displayTotal,
      conduct: s.conduct || s.conduite || b.conduite || '',
      percentage: Number(computedPct),
      grade
    };
  });

  // Sort by percentage DESC
  students.sort((a, b) => b.percentage - a.percentage);

  // Assign rank and label using dense ranking with ties
  assignRankWithTies(students);

  // Store globally
  rankedStudents = students;

  // Also keep the currently affichÃ© bulletins dans global memory pour ZIP export
  allBulletins = Object.keys(bulletins).map(key => {
    const b = bulletins[key] || {};
    const student = students.find(s => s.id === key) || {};
    return {
      studentId: key,
      studentName: b.name || student.name || '',
      class: b.class || student.class || '',
      branch: b.branch || student.branch || '',
      scores: b.scores || [],
      trim1Total: b.trim1Total || 0,
      trim2Total: b.trim2Total || 0,
      trim3Total: b.trim3Total || 0,
      annualTotal: b.annualTotal || b.total || 0,
      annualPct: b.annualPct || b.percentage || 0,
      maxGrand: b.maxGrand || 3000,
      place: b.place || student.rankLabel || ''
    };
  });

  // Render table
  let html = '';
  students.forEach((s, index) => {
    // Detect if this student shares a rank with others (tie/ex Ã¦quo)
    const prevStudent = index > 0 ? students[index - 1] : null;
    const nextStudent = index < students.length - 1 ? students[index + 1] : null;
    const isTied = (prevStudent && prevStudent.rank === s.rank) || (nextStudent && nextStudent.rank === s.rank);
    const rankDisplay = isTied 
      ? `<span class="rank-badge rank-badge-tie">${s.rankLabel}</span>`
      : `<span class="rank-badge">${s.rankLabel}</span>`;
    
    html += `<tr>
      <td>${rankDisplay}</td>
      <td>${s.name}</td>
      <td>${s.class}</td>
      <td>${s.branch}</td>
      <td>${formatDecimal(s.total)} ${selectedTrim === 'annuel' ? '/ 1000 (annuel)' : '/ 1000'}</td>
      <td>${s.percentage}%</td>
      <td>${s.grade}</td>
      <td>${s.conduct}</td>
      <td class="palmares-actions">
        <button class="btn btn-blue" onclick="selectPalmares('${s.id}')">âžœ SÃ©lectionner</button>
        <button class="btn btn-gold" onclick="viewBulletin('${s.id}')">Voir Bulletin</button>
        <button class="btn btn-success" onclick="downloadPDF('${s.id}')">PDF</button>
      </td>
    </tr>`;
  });
  palmaresTable.innerHTML = html || '<tr><td colspan="9"><div class="pt-table-message pt-message-info">Aucun rÃ©sultat Ã  afficher pour cette sÃ©lection.</div></td></tr>';
  } catch (error) {
    console.error('Erreur de chargement du PalmarÃ¨s:', error);
    showPalmaresMessage('pt-message-error', 'Le chargement a Ã©chouÃ© : ' + String(error?.message || error));
  }
}

function showTeacherMissingNotes() {
  const report = getTeacherMissingNotesReport();
  renderTeacherMissingNotesReport(report);
}

function getTeacherMissingNotesReport() {
  const selectedClassRaw = document.getElementById('class-select')?.value || '';
  const selectedTrim = document.getElementById('trimester-select')?.value || 'annuel';
  const className = normalizeClass(selectedClassRaw || (currentTeacher?.classe || currentTeacher?.class || currentTeacher?.classes || ''));
  const teacherLabel = teacherName(currentTeacher || {});
  if (!className) {
    showModal('âš ï¸', 'Classe non dÃ©finie', 'Veuillez sÃ©lectionner une classe ou charger votre profil enseignant.', [{label:'OK',cls:'btn-ghost',action:null}]);
    return [];
  }

  const studentItems = Object.values(allBulletins || []);
  if (!studentItems.length) {
    return [];
  }

  const requiredSubjects = ['etude du milieu', 'pre mathematique', 'premathematique', 'premathe', 'francais', 'francais langage'];
  const report = [];

  studentItems.forEach(item => {
    const studentName = item.studentName || item.name || 'Ã‰lÃ¨ve inconnu';
    const studentClass = item.class || item.classe || '';
    const branch = item.branch || item.branche || '';
    const missing = new Set();

    if (selectedTrim === '1' || selectedTrim === '2' || selectedTrim === '3') {
      const trimKey = selectedTrim === '1' ? 'trim1Total' : selectedTrim === '2' ? 'trim2Total' : 'trim3Total';
      const trimTotal = item[trimKey];
      if (trimTotal === undefined || trimTotal === null || trimTotal === '') {
        missing.add(`Trimestre ${selectedTrim} manquant`);
      }
      const scores = Array.isArray(item.scores) ? item.scores : [];
      const triField = selectedTrim === '1' ? 't1' : selectedTrim === '2' ? 't2' : 't3';
      scores.forEach(subjectData => {
        const subjectName = normalizeClass(subjectData.subject || subjectData.nom || subjectData.name || '');
        if (!subjectName) return;
        const data = subjectData[triField] || {};
        const tjMissing = data?.tj === undefined || data?.tj === null || `${data?.tj}`.toString().trim() === '';
        const exMissing = (data?.ex === undefined && data?.exam === undefined) || `${data?.ex ?? data?.exam}`.toString().trim() === '';
        if (tjMissing) missing.add(`${subjectData.subject || subjectData.nom || subjectData.name || 'MatiÃ¨re'} TJ manquant`);
        if (exMissing) missing.add(`${subjectData.subject || subjectData.nom || subjectData.name || 'MatiÃ¨re'} EX manquant`);
      });
    } else {
      ['trim1Total', 'trim2Total', 'trim3Total'].forEach((trimKey, index) => {
        const value = item[trimKey];
        if (value === undefined || value === null || value === '') {
          missing.add(`Trimestre ${index + 1} manquant`);
        }
      });
    }

    if (missing.size > 0) {
      report.push({
        studentName,
        studentClass,
        branch,
        teacherName: teacherLabel,
        missingItems: Array.from(missing).sort()
      });
    }
  });

  return report;
}

function renderTeacherMissingNotesReport(report) {
  const panel = document.getElementById('teacherMissingNotesPanel');
  const summary = document.getElementById('teacherMissingNotesSummary');
  const tableContainer = document.getElementById('teacherMissingNotesTable');
  if (!panel || !summary || !tableContainer) return;
  panel.style.display = 'block';
  summary.textContent = report.length
    ? `${report.length} Ã©lÃ¨ve(s) avec notes manquantes dÃ©tectÃ©(s) pour la classe sÃ©lectionnÃ©e.`
    : 'Aucun Ã©lÃ¨ve avec notes manquantes dÃ©tectÃ©.';
  if (!report.length) {
    tableContainer.innerHTML = '<div class="alert alert-info">Aucun Ã©lÃ¨ve avec notes manquantes trouvÃ©.</div>';
    return;
  }

  let html = `<table class="table table-sm table-striped align-middle mb-0"><thead><tr><th>Ã‰lÃ¨ve</th><th>Classe</th><th>Branche</th><th>Points manquants</th></tr></thead><tbody>`;
  report.forEach(item => {
    html += `<tr><td>${item.studentName}</td><td>${item.studentClass}</td><td>${item.branch || 'â€”'}</td><td><small>${item.missingItems.join('<br>')}</small></td></tr>`;
  });
  html += '</tbody></table>';
  tableContainer.innerHTML = html;
}

function filterPalmares() {
  const q = (document.getElementById('palmaresSearch')?.value || '').toLowerCase().trim();
  const tbody = document.getElementById('palmaresTable');
  if (!tbody) return;
  const rows = Array.from(tbody.querySelectorAll('tr'));
  let anyVisible = false;
  rows.forEach(row => {
    if (row.classList && row.classList.contains('no-results-row')) return;
    const text = (row.textContent || '').toLowerCase();
    const show = !q || text.includes(q);
    row.style.display = show ? '' : 'none';
    if (show) anyVisible = true;
  });
  const existingNo = tbody.querySelector('.no-results-row');
  if (!anyVisible) {
    if (!existingNo) {
      const r = document.createElement('tr');
      r.className = 'no-results-row';
      r.innerHTML = '<td colspan="9"><div class="empty-state"><div class="icon">ðŸ”Ž</div><p>Aucun rÃ©sultat pour votre recherche.</p></div></td>';
      tbody.appendChild(r);
    }
  } else {
    if (existingNo) existingNo.remove();
  }
}

function downloadTeacherMissingNotesReport() {
  const report = getTeacherMissingNotesReport();
  if (!report.length) {
    toast('Aucune donnÃ©e de notes manquantes Ã  exporter.', 'warning');
    return;
  }
  const headers = ['Ã‰lÃ¨ve', 'Classe', 'Branche', 'Enseignant', 'Points manquants'];
  const rows = report.map(item => ({
    'Ã‰lÃ¨ve': item.studentName,
    'Classe': item.studentClass,
    'Branche': item.branch || '',
    'Enseignant': item.teacherName || '',
    'Points manquants': item.missingItems.join(' ; ')
  }));
  const csv = [headers.join(',')].concat(rows.map(row => headers.map(header => `"${String(row[header] || '').replace(/"/g,'""')}"`).join(','))).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'notes_manquantes_enseignant.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function printSingleFromPalmares(key){
  showModal('ðŸ–¨ï¸','Imprimer le bulletin','Voulez-vous imprimer le bulletin de cet Ã©lÃ¨ve ?',[
    {label:'Imprimer',cls:'btn-gold',action:()=>{
      const b=allBulletins.find(x=>x._key===key);if(!b){toast('Bulletin introuvable','error');return;}
      const mockData={rows:b.scores||[],tri:[0,0,0],totalAnnual:b.annualTotal||0,annualPct:b.annualPct||0,maxGrand:b.maxGrand||3000};
      if(b.scores)b.scores.forEach(r=>{mockData.tri[0]+=r.t1?.total||0;mockData.tri[1]+=r.t2?.total||0;mockData.tri[2]+=r.t3?.total||0;});
      document.getElementById('print-area').innerHTML=buildBulletinHtml({studentName:b.studentName,branch:b.branch,class:b.class,teacher:b.teacherName,date:b.bulletinDate,remarqueDelib:b.remarqueDelib,conduite:b.conduite,data:mockData,place:b.place,trim1Place:b.trim1Place,trim2Place:b.trim2Place,trim3Place:b.trim3Place});
      window.print();
    }},
    {label:'Annuler',cls:'btn-ghost',action:null}
  ]);
}

function updateLocalPlace(key, newPlace) {
  const student = rankedStudents.find(s => s._key === key);
  if (student) {
    const numericPlace = parseInt(newPlace, 10);
    student.place = Number.isInteger(numericPlace) && numericPlace > 0 ? numericPlace : null;
  }
}

function closeBulletinPreview(){
  document.body.classList.remove('bulletin-preview-active');
  const area=document.getElementById('print-area');if(area)area.innerHTML='';
}
function printBulletinPreview(){
  if(!document.body.classList.contains('bulletin-preview-active'))return;
  window.print();
}
window.addEventListener('afterprint',()=>{if(document.body.classList.contains('bulletin-preview-active'))document.body.classList.add('bulletin-preview-active');});

async function viewBulletin(studentId){
  const selectedTrim = isAnnualMode ? 'annuel' : String(currentTrim || 1);
  if (!studentId) {
    toast('Erreur: ID Ã©tudiant manquant', 'error');
    return;
  }

  // First try to find in rankedStudents (from loaded palmares)
  let student = rankedStudents?.find(s => s.id === studentId);
  
  // If not found, try to load directly from database
  if (!student) {
    console.log('Ã‰tudiant non trouvÃ© dans rankedStudents, chargement direct...');
    
    try {
      // Get all students to find this one
      const studentsSnap = await db.ref('students').once('value');
      if (studentsSnap.exists()) {
        studentsSnap.forEach(child => {
          if (child.key === studentId) {
            student = { id: child.key, ...child.val() };
          }
        });
      }
    } catch(e) {
      console.error('Erreur lors du chargement de l\'Ã©tudiant:', e);
      toast('Erreur lors du chargement de l\'Ã©tudiant', 'error');
      return;
    }
  }

  if (!student) {
    toast('Ã‰tudiant introuvable', 'error');
    return;
  }

  const className = normalizeClass(student.class || student.classe || student.classes || '');
  if (!className) {
    toast('Classe non dÃ©finie pour cet Ã©tudiant', 'error');
    return;
  }

  try {
    const snap = await db.ref(primaryBulletinPath(className,studentId,student)).once('value');
    if (!snap.exists()) {
      toast('Bulletin introuvable pour cet Ã©tudiant', 'error');
      return;
    }

    const b = snap.val();
    if (selectedTrim === 'annuel') {
      try {
        const annualSnap = await db.ref(primaryAnnualBulletinPath(className,studentId,student)).once('value');
        if (annualSnap.exists()) b.remarqueDelib = (annualSnap.val() || {}).remarqueDelib || b.remarqueDelib || 'DÃ‰LIBÃ‰RÃ‰(E) ENCORE';
      } catch (annualRemarkError) { console.warn('Remarque de dÃ©libÃ©ration annuelle non chargÃ©e', annualRemarkError); }
    }
    const trim1Total = Number(b.trim1Total || 0);
    const trim2Total = Number(b.trim2Total || 0);
    const trim3Total = Number(b.trim3Total || 0);
    const annualTotal = trim1Total + trim2Total + trim3Total;

    const mockData = { 
      rows: b.scores || [], 
      tri: [trim1Total, trim2Total, trim3Total],
      totalAnnual: annualTotal || 0, 
      annualPct: b.annualPct || formatDecimal(annualTotal / 3 / 1000 * 100) || '0.0',
      maxGrand: b.maxGrand || 3000
    };

    const place = student.rankLabel || student.rank || b.place || '';
    
    if (!buildBulletinHtml) {
      toast('Erreur: Fonction buildBulletinHtml non dÃ©finie', 'error');
      return;
    }

    try {
      const bulletinHtml = buildBulletinHtml({
        studentName: b.name || student.name || 'Sans nom',
        sdmsCode: b.sdmsCode || student.sdmsCode || student.sdms_code || student.studentCode || student.student_code || student.code || student.admissionNumber || '',
        directorDetailsEnabled: !!b.directorDetailsEnabled,
        directorCity: b.directorCity || '',
        directorDate: b.directorDate || '',
        directorName: b.directorName || '',
        branch: b.branch || student.branch || student.branche || '',
        class: b.class || student.class || student.classe || student.classes || '',
        teacher: b.teacherName || '',
        date: b.bulletinDate || new Date().toISOString().split('T')[0],
        remarqueDelib: b.remarqueDelib || '',
        conduite: b.conduite || student.conduct || student.conduite || '',
        data: mockData,
        place: place,
        trim1Place: b.trim1Place || null,
        trim2Place: b.trim2Place || null,
        trim3Place: b.trim3Place || null
      });

      const printArea = document.getElementById('print-area');
      if (!printArea) {
        toast('Erreur: Ã‰lÃ©ment print-area non trouvÃ©', 'error');
        return;
      }

      printArea.innerHTML = bulletinHtml;
      document.body.classList.add('bulletin-preview-active');
      window.scrollTo({top:0,behavior:'smooth'});
      console.log('âœ… AperÃ§u du bulletin affichÃ©. Lâ€™impression attend une action explicite.');
    } catch(buildError) {
      console.error('Erreur lors du build du bulletin HTML:', buildError);
      toast('Erreur lors de la gÃ©nÃ©ration du bulletin: ' + buildError.message, 'error');
    }
  } catch(e) {
    console.error('Erreur lors du chargement du bulletin:', e);
    toast('Erreur lors de la prÃ©paration du bulletin: ' + e.message, 'error');
  }
}

function selectPalmares(studentId) {
  const student = rankedStudents.find(s => s.id === studentId);
  if (!student) { toast('Ã‰lÃ¨ve introuvable', 'error'); return; }
  selectedStudent = allStudents.find(s => s._id === studentId) || allStudents.find(s => s.id === studentId) || null;
  if (selectedStudent) {
    document.getElementById('student-name-input').value = selectedStudent.name || '';
    fillAutoFields();
    showPage('form');
    toast('Ã‰lÃ¨ve sÃ©lectionnÃ© depuis le palmarÃ¨s', 'success');
  } else {
    toast('Ã‰lÃ¨ve non chargÃ© dans la liste des Ã©tudiants', 'error');
  }
}

async function downloadPDF(studentId){
  // Same as viewBulletin for now, since print can be saved as PDF
  await viewBulletin(studentId);
}

async function generateAnnual(studentId, className) {
  const refPath = primaryBulletinPath(className,studentId,selectedStudent);
  const snap = await db.ref(refPath).once('value');
  if (!snap.exists()) return;

  const data = snap.val();

  const t1 = data.trim1Total || 0;
  const t2 = data.trim2Total || 0;
  const t3 = data.trim3Total || 0;
  const totalAnnual = t1 + t2 + t3;
  const averageAnnual = totalAnnual / 3;

  const annualPayload = {
    studentId,
    teacherId: (auth.currentUser&&auth.currentUser.uid)||currentTeacher?.uid||currentTeacher?.id||'',
    academicYear: primaryYear(),
    schoolYear: primaryYear(),
    studentName: data.name || '',
    class: data.class || '',
    branch: data.branch || '',
    trim1Total: t1,
    trim2Total: t2,
    trim3Total: t3,
    totalAnnual,
    averageAnnual,
    annualPct: averageAnnual ? formatDecimal(averageAnnual / 1000 * 100) : '0.0',
    max: 3000,
    generatedAt: new Date().toISOString(),
    sourceBulletin: primaryBulletinPath(className,studentId,selectedStudent)
  };

  const annualRef = db.ref(primaryAnnualBulletinPath(className,studentId,selectedStudent));
  await annualRef.set(annualPayload);
  return annualPayload;
}

async function generateAllAnnual() {
  const classFromInput = document.getElementById('student-class')?.value || '';
  const classFromSelect = document.getElementById('class-select')?.value || '';
  const className = normalizeClass(classFromInput || classFromSelect || (selectedStudent?.classes || selectedStudent?.classe || selectedStudent?.class || ''));

  if (!className) {
    toast('Veuillez sÃ©lectionner un Ã©lÃ¨ve ou une classe pour gÃ©nÃ©rer les bulletins annuels', 'error');
    return;
  }

  const studentId = selectedStudent?._id || null;
  toast('GÃ©nÃ©ration des bulletins annuels en cours...', '');

  try {
    const basePath = primaryBulletinsClassPath(className);
    const classSnap = await db.ref(basePath).once('value');
    if (!classSnap.exists()) {
      toast('Aucun bulletin trouvÃ© pour la classe ' + className, 'error');
      return;
    }

    const promises = [];
    classSnap.forEach(child => {
      const sid = child.key;
      if (!studentId || studentId === sid) {
        promises.push(generateAnnual(sid, className));
      }
    });

    const results = await Promise.all(promises);

    toast('âœ… Bulletins annuels gÃ©nÃ©rÃ©s avec succÃ¨s !', 'success');

    if (studentId) {
      // Afficher le bulletin annuel de l'Ã©lÃ¨ve sÃ©lectionnÃ© dans Notes
      const annualData = results.find(r => r && r.studentId === studentId);
      if (annualData) {
        displayAnnualData(annualData);
      }
      // Aller Ã  l'Ã©tape Notes (panel 3) pour voir le dÃ©tail
      goStep(3);
      showPage('form');
    } else {
      // Recharger le palmarÃ¨s pour voir le classement annuel
      await loadPalmares();
      showPage('palmares');
    }

  } catch (e) {
    console.error(e);
    toast('Erreur lors de la gÃ©nÃ©ration des bulletins annuels', 'error');
  }
}

function displayAnnualData(annualData, allClassStudents = []) {
  // CrÃ©er un tableau rÃ©capitulatif annuel
  let summaryHTML = `
    <div style="background: rgba(200,168,75,.1); border: 1px solid rgba(200,168,75,.3); border-radius: 10px; padding: 20px; margin-bottom: 20px;">
      <h3 style="color: var(--gold); margin-bottom: 15px; text-align: center;">ðŸ“Š RÃ‰CAPITULATIF ANNUEL - ${annualData.studentName}</h3>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
        <div style="text-align: center; padding: 10px; background: rgba(255,255,255,.05); border-radius: 8px;">
          <div style="font-size: 12px; color: rgba(255,255,255,.6); margin-bottom: 5px;">Trimestre 1</div>
          <div style="font-size: 18px; font-weight: bold; color: var(--gold);">${formatDecimal(annualData.trimestre1.total)}/1000</div>
          <div style="font-size: 14px; color: rgba(255,255,255,.8);">Pourcentage: ${annualData.trimestre1.percentage}%</div>
          <div style="font-size: 12px; color: rgba(255,255,255,.7); margin-top:6px;">Rang: ${annualData.trimestre1.place}</div>
        </div>
        <div style="text-align: center; padding: 10px; background: rgba(255,255,255,.05); border-radius: 8px;">
          <div style="font-size: 12px; color: rgba(255,255,255,.6); margin-bottom: 5px;">Trimestre 2</div>
          <div style="font-size: 18px; font-weight: bold; color: var(--gold);">${formatDecimal(annualData.trimestre2.total)}/1000</div>
          <div style="font-size: 14px; color: rgba(255,255,255,.8);">Pourcentage: ${annualData.trimestre2.percentage}%</div>
          <div style="font-size: 12px; color: rgba(255,255,255,.7); margin-top:6px;">Rang: ${annualData.trimestre2.place}</div>
        </div>
        <div style="text-align: center; padding: 10px; background: rgba(255,255,255,.05); border-radius: 8px;">
          <div style="font-size: 12px; color: rgba(255,255,255,.6); margin-bottom: 5px;">Trimestre 3</div>
          <div style="font-size: 18px; font-weight: bold; color: var(--gold);">${formatDecimal(annualData.trimestre3.total)}/1000</div>
          <div style="font-size: 14px; color: rgba(255,255,255,.8);">Pourcentage: ${annualData.trimestre3.percentage}%</div>
          <div style="font-size: 12px; color: rgba(255,255,255,.7); margin-top:6px;">Rang: ${annualData.trimestre3.place}</div>
        </div>
        <div style="text-align: center; padding: 10px; background: linear-gradient(135deg, rgba(200,168,75,.2), rgba(200,168,75,.1)); border-radius: 8px; border: 2px solid var(--gold);">
          <div style="font-size: 12px; color: rgba(255,255,255,.6); margin-bottom: 5px;">TOTAL ANNUEL</div>
          <div style="font-size: 24px; font-weight: bold; color: var(--gold);">${formatDecimal(Number(annualData.annuel.total))}/3000</div>
          <div style="font-size: 16px; color: rgba(255,255,255,.9);">${annualData.annuel.percentage}%</div>
          <div style="font-size: 12px; color: rgba(255,255,255,.7); margin-top: 5px;">Moyenne: ${formatDecimal(Number(annualData.annuel.average))}</div>
          <div style="font-size: 12px; color: rgba(255,255,255,.7); margin-top: 5px;">Rang: ${annualData.place || annualData.rank || 'N/A'}</div>
        </div>
      </div>
    </div>
  `;

  // Ajouter le classement de classe si disponible
  if (allClassStudents.length > 0) {
    const topStudents = allClassStudents.slice(0, 10); // Top 10 Ã©lÃ¨ves
    const rankingHTML = `
      <div style="background: rgba(59,130,246,.1); border: 1px solid rgba(59,130,246,.3); border-radius: 10px; padding: 20px; margin-bottom: 20px;">
        <h3 style="color: #3b82f6; margin-bottom: 15px; text-align: center;">ðŸ† CLASSEMENT ANNUEL DE LA CLASSE</h3>
        <div style="max-height: 300px; overflow-y: auto;">
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="background: rgba(59,130,246,.2);">
                <th style="padding: 8px; text-align: center; color: #3b82f6; font-weight: bold;">Rang</th>
                <th style="padding: 8px; text-align: left; color: #3b82f6; font-weight: bold;">Ã‰lÃ¨ve</th>
                <th style="padding: 8px; text-align: center; color: #3b82f6; font-weight: bold;">Total/3000</th>
                <th style="padding: 8px; text-align: center; color: #3b82f6; font-weight: bold;">%</th>
              </tr>
            </thead>
            <tbody>
              ${topStudents.map(student => `
                <tr style="border-bottom: 1px solid rgba(59,130,246,.2); ${student.studentId === annualData.studentId ? 'background: rgba(200,168,75,.1);' : ''}">
                  <td style="padding: 8px; text-align: center; font-weight: bold; color: ${student.studentId === annualData.studentId ? 'rgba(200,168,75,1)' : 'rgba(255,255,255,.8)'};">${student.rank}</td>
                  <td style="padding: 8px; color: ${student.studentId === annualData.studentId ? 'rgba(200,168,75,1)' : 'rgba(255,255,255,.8)'}; font-weight: ${student.studentId === annualData.studentId ? 'bold' : 'normal'};">${student.studentName}</td>
                  <td style="padding: 8px; text-align: center; color: ${student.studentId === annualData.studentId ? 'rgba(200,168,75,1)' : 'rgba(255,255,255,.8)'};">${formatDecimal(Number(student.annuel.total))}</td>
                  <td style="padding: 8px; text-align: center; color: ${student.studentId === annualData.studentId ? 'rgba(200,168,75,1)' : 'rgba(255,255,255,.8)'};">${student.annuel.percentage}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    summaryHTML += rankingHTML;

    // Ajouter le bouton d'enregistrement
    summaryHTML += `
      <div style="text-align: center; margin-top: 20px;">
        <button onclick="saveAnnualBulletins('${annualData.studentId}')" class="btn btn-gold" style="padding: 12px 24px; font-size: 16px;">
          ðŸ’¾ Enregistrer Bulletins Annuels
        </button>
        <p style="color: rgba(255,255,255,.6); font-size: 12px; margin-top: 10px;">
          Cette action enregistrera les totaux annuels et les classements pour tous les Ã©lÃ¨ves de la classe
        </p>
      </div>
    `;
  }

  // InsÃ©rer le rÃ©capitulatif au dÃ©but de la section notes
  const notesPanel = document.getElementById('panel-3');
  const existingSummary = notesPanel.querySelector('.annual-summary');
  if (existingSummary) {
    existingSummary.remove();
  }

  const summaryDiv = document.createElement('div');
  summaryDiv.className = 'annual-summary';
  summaryDiv.innerHTML = summaryHTML;

  const card = notesPanel.querySelector('.card');
  if (card) {
    card.insertBefore(summaryDiv, card.querySelector('.table-wrap'));
  }
}

async function assignPlaces(){
  if(!rankedStudents.length){toast('Aucun Ã©lÃ¨ve Ã  classer','error');return;}

  const totalStudents = rankedStudents.length;
  const selectedTrim = (document.getElementById('trimester-select') && document.getElementById('trimester-select').value) || 'annuel';

  rankedStudents.sort((a, b) => b.percentage - a.percentage);
  assignRankWithTies(rankedStudents);

  const updates = {};
  rankedStudents.forEach(s => {
    const className = normalizeClass(s.class);
    const basePath = primaryBulletinPath(className,s.id,s);

    updates[`students/${s.id}/rank`] = s.rank;
    updates[`students/${s.id}/rankLabel`] = s.rankLabel;

    updates[`${basePath}/place`] = s.rankLabel;
    updates[`${basePath}/placeNum`] = s.rank;

    if (selectedTrim === '1') {
      updates[`${basePath}/trim1Place`] = s.rankLabel;
      updates[`${basePath}/trim1Pct`] = s.percentage;
    } else if (selectedTrim === '2') {
      updates[`${basePath}/trim2Place`] = s.rankLabel;
      updates[`${basePath}/trim2Pct`] = s.percentage;
    } else if (selectedTrim === '3') {
      updates[`${basePath}/trim3Place`] = s.rankLabel;
      updates[`${basePath}/trim3Pct`] = s.percentage;
    } else if (selectedTrim === 'annuel') {
      updates[`${basePath}/annualPlace`] = s.rankLabel;
      updates[`${basePath}/annualPct`] = s.percentage;
      updates[`${basePath}/annualPctFinal`] = s.percentage;
    }
  });

  await db.ref().update(updates);
  await loadPalmares();
  toast('âœ… Rangs appliquÃ©s et sauvegardÃ©s !','success');
}

// ===== ZIP =====
function confirmDownloadZip(){showModal('ðŸ“¦','TÃ©lÃ©charger ZIP','GÃ©nÃ©rer un ZIP avec tous les bulletins HTML ?',[{label:'TÃ©lÃ©charger',cls:'btn-gold',action:downloadZip},{label:'Annuler',cls:'btn-ghost',action:null}]);}
async function downloadZip(){
  const className = normalizeClass(document.getElementById('class-select')?.value || currentTeacher?.classe || currentTeacher?.class || '');
  if(!allBulletins.length){
    toast('Chargement des bulletins pour export ZIP...', '');
    await loadPalmares();
    if(!allBulletins.length){
      // fallback: chercher classe manuellement
      if(!className){
        toast('Classe non dÃ©finie pour ZIP', 'error');
        return;
      }
      const bulletinsSnap = await db.ref(primaryBulletinsClassPath(className)).once('value');
      if(!bulletinsSnap.exists()){
        toast('Aucun bulletin trouvÃ© pour cette classe', 'error');
        return;
      }
      allBulletins = [];
      bulletinsSnap.forEach(child => {
        allBulletins.push({ studentId: child.key, ...child.val() });
      });
    }
  }

  if(!allBulletins.length && !rankedStudents.length){toast('Aucun bulletin Ã  exporter','error');return;}
  toast('GÃ©nÃ©ration ZIP...','');
  const zip=new JSZip(),folder=zip.folder('bulletins_eden');

  // Use palmarÃ¨s list first (rankedStudents), otherwise fallback on allBulletins.
  let filteredBulletins = [];
  if (rankedStudents && rankedStudents.length) {
    for (const s of rankedStudents) {
      const className = normalizeClass(s.class || '');
      if (!className || !s.id) continue;
      const bSnap = await db.ref(primaryBulletinPath(className,s.id,s)).once('value');
      if (bSnap.exists()) {
        const b = bSnap.val();
        filteredBulletins.push({
          ...b,
          studentId: s.id,
          studentName: s.name,
          class: s.class,
          branch: s.branch,
          place: s.rankLabel || s.rank || b.place || ''
        });
      }
    }
  }

  if (!filteredBulletins.length && allBulletins.length) {
    filteredBulletins = allBulletins;
  }

  if (!filteredBulletins.length) {
    const className = normalizeClass(document.getElementById('class-select')?.value || currentTeacher?.classe || currentTeacher?.class || '');
    if (className) {
      const bulletinsSnap = await db.ref(primaryBulletinsClassPath(className)).once('value');
      if (bulletinsSnap.exists()) {
        bulletinsSnap.forEach(child => {
          filteredBulletins.push({ studentId: child.key, ...child.val() });
        });
      }
    }
  }

  if (!filteredBulletins.length){toast('Aucun bulletin trouvÃ© pour la crÃ©ation du ZIP','error');return;}

  const map={};
  filteredBulletins.forEach(b=>{
    const k = b.studentId || b.studentName;
    if (!k) return;
    if (!map[k] || (Number(b.annualPct || b.percentage || 0) > Number(map[k].annualPct || map[k].percentage || 0))) {
      map[k] = b;
    }
  });
  const list=Object.values(map).sort((a,b)=>Number(b.annualPct || b.percentage || 0)-Number(a.annualPct || a.percentage || 0));
  list.forEach((b,i)=>{
    b.place = i+1; // Assign place
    const mockData={rows:b.scores||[],tri:[0,0,0],totalAnnual:b.annualTotal||0,annualPct:b.annualPct||0,maxGrand:b.maxGrand||3000};
    if(b.scores)b.scores.forEach(r=>{mockData.tri[0]+=r.t1?.total||0;mockData.tri[1]+=r.t2?.total||0;mockData.tri[2]+=r.t3?.total||0;});
    const inner=buildBulletinHtml({studentName:b.studentName,branch:b.branch,class:b.class,teacher:b.teacherName,date:b.bulletinDate,remarqueDelib:b.remarqueDelib,conduite:b.conduite,data:mockData,place:b.place,trim1Place:b.trim1Place,trim2Place:b.trim2Place,trim3Place:b.trim3Place});
    const full=`<!DOCTYPE html><html><head>
<link rel="icon" type="image/png" sizes="32x32" href="/asset/img/logo_eden.png">
    <link rel="apple-touch-icon" href="/asset/img/logo_eden.png">
    <meta name="theme-color" content="#1e3a5f">
    <script type="application/ld+json" id="site-organization-schema">
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Eden Family School",
      "url": "https://edensmart-c7019.web.app/",
      "logo": "https://edensmart-c7019.web.app/asset/img/logo_eden.png",
      "image": "https://edensmart-c7019.web.app/asset/img/logo_eden.png"
    }
    <\/script>

    <meta charset="UTF-8"><title>Bulletin - ${b.studentName}</title><style>@page{size:A4 portrait;margin:0;}html,body{width:210mm;height:297mm;margin:0;padding:0;}.bul-print{width:210mm;min-height:297mm;padding:10mm;margin:auto;background:white;box-sizing:border-box;font-family:Arial,sans-serif;font-size:8pt;line-height:1;color:#000;overflow:hidden;display:flex;flex-direction:column;}*{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}@media print{body{margin:0;padding:0;}.bul-print{width:210mm;min-height:297mm;page-break-after:always;}}.bul-header{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #1e3a5f;padding-bottom:3mm;margin-bottom:3mm;}.bul-logo{width:16mm;height:16mm;object-fit:contain;}.bul-school-info{text-align:center;flex:1;padding:0 2mm;}.bul-year{font-size:10pt;font-weight:900;color:#1e3a5f;}.bul-school-name{font-size:11pt;font-weight:900;color:#1e3a5f;line-height:1;}.bul-school-name span{color:#c8a84b;}.bul-tagline{font-size:7pt;color:#c8a84b;font-style:italic;font-weight:700;}.bul-doc-title{font-size:9pt;font-weight:900;color:#1e3a5f;letter-spacing:1px;margin-top:1mm;text-decoration:underline;text-underline-offset:1px;}.bul-info-row{display:flex;gap:1.5mm;margin-bottom:1.5mm;flex-wrap:wrap;}.bul-info-box{display:flex;align-items:stretch;border:1pt solid #1e3a5f;border-radius:2pt;overflow:hidden;flex:1;min-width:65mm;}.bul-info-box.wide{flex:2;}.bul-info-lbl{background:#1e3a5f;color:#fff;font-weight:900;font-size:6.5pt;padding:1.5mm 2mm;white-space:nowrap;display:flex;align-items:center;letter-spacing:.3px;}.bul-info-val{padding:1.5mm 2mm;font-weight:700;font-size:7pt;display:flex;align-items:center;min-width:25mm;border-left:1pt solid #c8a84b;}.bul-section-title{font-size:6.5pt;font-weight:900;color:#1e3a5f;background:#e8e8e8;padding:1mm 2mm;margin:1.5mm 0 1mm 0;border-left:2pt solid #c8a84b;letter-spacing:.3px;}.bul-tbl1,.bul-grade-tbl{width:100%;border-collapse:collapse;font-size:6.5pt;margin-bottom:1.5mm;}.bul-tbl2{width:100%;border-collapse:collapse;font-size:7.5pt;margin-bottom:1.5mm;}.bul-tbl1 th,.bul-tbl1 td,.bul-tbl2 th,.bul-tbl2 td,.bul-grade-tbl th,.bul-grade-tbl td{border:0.5pt solid #c8a84b;padding:1mm 1mm;text-align:center;vertical-align:middle;}.bul-tbl1 thead tr:first-child th,.bul-tbl2 thead th,.bul-grade-tbl thead th{background:#1e3a5f!important;color:#fff!important;font-weight:900;}.bul-tbl1 thead tr:last-child th{background:#c8a84b!important;color:#1f2937!important;font-weight:900;font-size:5.5pt;}.bul-tbl1 td:first-child,.bul-tbl2 td:first-child{text-align:left;padding-left:2mm;font-weight:700;color:#1e3a5f;}.bul-tbl1 tbody tr:nth-child(even) td,.bul-tbl2 tbody tr:nth-child(even) td{background:#fdf8ed;}.bul-tbl1 .grand-row td,.bul-tbl2 .grand-row td{background:#1e3a5f!important;color:#fff!important;font-weight:900;}.bul-tbl1 .pct-row td{background:#e8c97a!important;font-weight:900;color:#1f2937!important;}.bul-grade-wrap{border:1pt solid #1e3a5f;border-radius:2pt;overflow:hidden;margin-bottom:1.5mm;}.bul-grade-row-label{background:#e8e8e8!important;font-weight:900;color:#1e3a5f!important;text-align:left!important;padding-left:1.5mm!important;}.bul-grade-d1{background:#c8a84b!important;color:#fff!important;font-weight:900;}.bul-grade-c2{background:#1d4ed8!important;color:#fff!important;font-weight:900;}.bul-grade-c3{background:#1e3a5f!important;color:#fff!important;font-weight:900;}.bul-grade-c4{background:#065f46!important;color:#fff!important;font-weight:900;}.bul-grade-c5{background:#d97706!important;color:#fff!important;font-weight:900;}.bul-grade-p6{background:#7c3aed!important;color:#fff!important;font-weight:900;}.bul-grade-p7{background:#db2777!important;color:#fff!important;font-weight:900;}.bul-grade-p8{background:#dc2626!important;color:#fff!important;font-weight:900;}.bul-grade-p9{background:#374151!important;color:#fff!important;font-weight:900;}.bul-footer-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:1.5mm;margin-bottom:1.5mm;flex-shrink:0;}.bul-footer-box{border:1pt solid #1e3a5f;border-radius:2pt;overflow:hidden;}.bul-footer-lbl{background:#1e3a5f;color:#fff;font-size:7pt;font-weight:900;padding:1.2mm 1.5mm;letter-spacing:.2px;}.bul-footer-val{padding:1.2mm 1.5mm;font-size:7.5pt;font-weight:700;min-height:8mm;}.bul-decision-row{display:flex;gap:1.5mm;margin-bottom:1.5mm;flex-wrap:wrap;}.bul-decision-box{flex:1;border:1pt solid #c8a84b;border-radius:2pt;padding:1mm 1.5mm;text-align:center;min-width:30mm;}.bul-decision-lbl{background:#1e3a5f;color:#fff;font-size:6.5pt;font-weight:900;padding:1mm 1.5mm;}.bul-decision-val{padding:1mm 1.5mm;font-size:7pt;font-weight:900;color:#1e3a5f;min-height:8mm;}.bul-sig-row{display:flex;gap:2mm;margin-bottom:1mm;}.bul-sig-box{flex:1;border:1pt solid #c8a84b;border-radius:2pt;padding:1.5mm 1.5mm 6mm 1.5mm;font-size:5.5pt;font-weight:700;color:#1e3a5f;}.bul-watermark{text-align:center;font-size:5pt;color:#999;font-style:italic;margin-top:1.5mm;border-top:0.5pt solid #e8c97a;padding-top:1mm;}
</style></head><body>${inner}</body></html>`;
    folder.file(`${String(i+1).padStart(2,'0')}_${(b.studentName||'eleve').replace(/[^a-z0-9]/gi,'_')}.html`,full);
  });
  const blob=await zip.generateAsync({type:'blob'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=`${teacherName(currentTeacher || {}).replace(/[^a-z0-9]/gi, '_')}_${className}.zip`;document.body.appendChild(a);a.click();document.body.removeChild(a);URL.revokeObjectURL(url);
  toast('âœ… ZIP tÃ©lÃ©chargÃ© !','success');
}

// ===== TEACHER FIELDS =====
function fillTeacherFields(){
  if(!currentTeacher)return;
  document.getElementById('teacher-name').value=teacherName(currentTeacher);
  // Updated to use 'branche' from new Firebase structure, with fallbacks
  document.getElementById('student-branch').value=currentTeacher.branche||currentTeacher.branch||currentTeacher.branchName||currentTeacher.schoolBranch||'';
  // Updated to use 'classe' from new Firebase structure, with fallbacks
  const teacherClasseRaw=currentTeacher.classe||currentTeacher.class||currentTeacher.classes||'';
  const teacherClass=Array.isArray(teacherClasseRaw)?(teacherClasseRaw[0]||''):(teacherClasseRaw||'');
  document.getElementById('student-class').value=teacherClass.toString();
  document.getElementById('school-year').value=primaryYear();
}

// ===== BOOT =====
async function boot(){
  buildScoresTable();recalculate();
  document.getElementById('bul-date').value=new Date().toISOString().split('T')[0];
  currentStep=1;renderStepper();document.getElementById('panel-1').classList.add('visible');
  auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(()=>{});
  auth.onAuthStateChanged(async user=>{
    const raw=sessionStorage.getItem('eden_user_data');
    const su=raw?JSON.parse(raw):null;
    const uid=(user&&user.uid)||(su&&su.uid)||null;
    const email=(user&&user.email)||(su&&su.email)||'';
    currentTeacher=await loadUserProfile(uid,email);
    if(!currentTeacher){toast('Profil enseignant introuvable','error');return;}
    applyTeacherBulletinType(currentTeacher);
    buildScoresTable();recalculate();
    await loadPrimaryAcademicYear();
    db.ref('schoolSettings/activeAcademicYear').off('value',window.__primaryYearWatcher);
    window.__primaryYearWatcher=snap=>{const y=String(snap.val()||'').trim();if(y&&y!==activePrimaryAcademicYear&&y.includes('-')){activePrimaryAcademicYear=y;const yearInput=document.getElementById('school-year');if(yearInput)yearInput.value=y;if(selectedStudent){loadStudentScores(selectedStudent._id||selectedStudent.id,selectedStudent.classes||selectedStudent.classe||selectedStudent.class).then(()=>{if(currentTrim)syncTrimModificationMode(currentTrim);});}}};
    db.ref('schoolSettings/activeAcademicYear').on('value',window.__primaryYearWatcher);
    fillTeacherFields();await loadStudents();
    toast('âœ“ Profil chargÃ© â€” '+teacherName(currentTeacher),'success');
  });
}
boot();

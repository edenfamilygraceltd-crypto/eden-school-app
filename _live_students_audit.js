
const admin=require('firebase-admin');
const key=require('./serviceAccountKey.json');
admin.initializeApp({credential:admin.credential.cert(key),databaseURL:'https://edensmart-app-default-rtdb.firebaseio.com'});
const norm=v=>String(v??'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
(async()=>{
 const db=admin.database();
 const [ss,cs]=await Promise.all([db.ref('students').once('value'),db.ref('classes').once('value')]);
 const students=[]; ss.forEach(x=>students.push({id:x.key,...(x.val()||{})}));
 const classes=[]; cs.forEach(x=>classes.push({id:x.key,...(x.val()||{})}));
 const targets=classes.filter(c=>/N2/.test(norm(c.name||c.className||c.class||c.classe||c.id)));
 const getClass=s=>{let v=s.class??s.classe??s.classes??s.className??s.class_name??s.classroom??s.assignedClass??s.classAssigned??s.classeAffectee??s.classId??''; if(Array.isArray(v))v=v[0]??'';if(v&&typeof v==='object')v=v.name||v.className||v.class||v.classe||v.id||'';return String(v??'')};
 const getBranch=s=>s.branch||s.branche||s.branchName||s.schoolBranch||'';
 const activeYear='2026-2027';
 const normYear=v=>norm(v).replace(/[^0-9]/g,'');
 const report={database:'edensmart-app',totalStudents:students.length,totalClasses:classes.length,n2ClassRecords:targets.map(c=>({id:c.id,name:c.name||c.className||c.class||c.classe||'',branch:getBranch(c),year:c.academicYear||c.schoolYear||c.year||''})),byClassBranch:{},missingClass:0,conflictingAliases:[],unknownClassRefs:[],duplicatesByIdentity:[]};
 const identity=new Map();
 for(const s of students){
  const cls=getClass(s), br=getBranch(s), yr=s.academicYear||s.anneeAcademique||s.schoolYear||s.year||'';
  if(!cls){report.missingClass++;continue;}
  const key=norm(cls)+'|'+norm(br);
  if(/N2/.test(norm(cls))||/N2/.test(norm(s.className||''))||/N2/.test(norm(s.classroom||''))){
   report.byClassBranch[key]=(report.byClassBranch[key]||0)+1;
   const aliases=[s.class,s.classe,s.classes,s.className,s.class_name,s.classroom,s.assignedClass,s.classAssigned,s.classeAffectee,s.classId].map(v=>Array.isArray(v)?v.join(','):v&&typeof v==='object'?JSON.stringify(v):String(v??'')).filter(Boolean);
   const uniq=[...new Set(aliases.map(norm))];
   if(uniq.length>1) report.conflictingAliases.push({id:s.id,name:s.name||s.fullName||s.nomPrenom||'',branch:br,year:yr,canonical:cls,aliases});
   const matched=classes.filter(c=>[c.id,c.classId,c.name,c.className,c.class,c.classe].some(v=>v&&norm(v)===norm(cls)));
   if(!matched.length)report.unknownClassRefs.push({id:s.id,name:s.name||s.fullName||'',branch:br,class:cls});
  }
  const ident=norm(s.reference||s.codeUnique||s.registrationReference||s.name||s.fullName||s.nomPrenom||'');
  if(ident){if(!identity.has(ident))identity.set(ident,[]);identity.get(ident).push({id:s.id,name:s.name||s.fullName||s.nomPrenom||'',class:cls,branch:br});}
 }
 report.duplicatesByIdentity=[...identity.values()].filter(v=>v.length>1).slice(0,30);
 console.log(JSON.stringify(report,null,2));
 await admin.app().delete();
})().catch(e=>{console.error(e.message);process.exit(1)});

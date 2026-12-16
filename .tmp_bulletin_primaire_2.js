
/* Bulletin annuel primaire : remarque synchronisÃ©e depuis la dÃ©libÃ©ration officielle */
(function(){
 const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
 async function getPrimaryDeliberationRemark(studentId,className,branch,year){
   if(!studentId||!className||!branch||!year)return 'DÃ‰LIBÃ‰RÃ‰(E) ENCORE';
   try{
     const path='deliberations/'+year+'/'+key(branch)+'/'+className+'/'+studentId;
     const snap=await db.ref(path).once('value');
     if(!snap.exists())return 'DÃ‰LIBÃ‰RÃ‰(E) ENCORE';
     const d=snap.val()||{};
     if(d.decision==='ADMIS'||(d.decision==='REPECHAGE'&&d.repechageResult==='REUSSI'))return 'PROMU(E)';
     if(d.decision==='REDOUBLE'||(d.decision==='REPECHAGE'&&d.repechageResult==='ECHEC'))return 'REDOUBLÃ‰(E)';
     return 'DÃ‰LIBÃ‰RÃ‰(E) ENCORE';
   }catch(e){console.warn('Lecture de la dÃ©libÃ©ration annuelle impossible',e);return 'DÃ‰LIBÃ‰RÃ‰(E) ENCORE'}
 }
 const originalGenerateAnnual=window.generateAnnual;
 window.generateAnnual=async function(studentId,className){
   const annual=await originalGenerateAnnual(studentId,className);
   if(!annual)return annual;
   const source=(await db.ref(primaryBulletinPath(className,studentId,allStudents.find(s=>String(s._id||s.id)===String(studentId))||selectedStudent)).once('value')).val()||{};
   const year=String(source.schoolYear||source.academicYear||source.anneeAcademique||document.getElementById('school-year')?.value||getSchoolYear()||'');
   const remark=await getPrimaryDeliberationRemark(studentId,className,source.branch||source.branche,year);
   annual.remarqueDelib=remark;annual.deliberationYear=year;
   await db.ref(primaryAnnualBulletinPath(className,studentId,allStudents.find(s=>String(s._id||s.id)===String(studentId))||selectedStudent)).update({remarqueDelib:remark,deliberationYear:year});
   return annual;
 };
 const originalSaveAnnual=window.saveAnnualBulletins;
 window.saveAnnualBulletins=async function(studentId){
   await originalSaveAnnual(studentId);
   try{
     const student=allStudents.find(s=>String(s._id||s.id)===String(studentId));
     const cls=normalizeClass(student?.classes||student?.classe||student?.class||'');
     if(!cls)return;
     const year=String(document.getElementById('school-year')?.value||getSchoolYear()||'');
     const source=(await db.ref(primaryBulletinPath(cls,studentId,student)).once('value')).val()||{};
     const remark=await getPrimaryDeliberationRemark(studentId,cls,source.branch||source.branche,year);
     await db.ref(primaryAnnualBulletinPath(cls,studentId,student)).update({remarqueDelib:remark,deliberationYear:year});
     if(typeof showAnnualBulletin==='function')await showAnnualBulletin();
   }catch(e){console.error('Synchronisation remarque bulletin annuel',e)}
 };
})();

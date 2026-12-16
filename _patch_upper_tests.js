const fs=require('fs');let f='primary-tests.js',s=fs.readFileSync(f,'utf8');
const old='const SUBJECTS_PRIMARY=SUBJECTS.map((s,i)=>({key:\'subject_\'+i,name:s.name,testMax:Number(s.testMax),examMax:Number(s.exMax)}));';
if(s.split(old).length!==2)throw Error('subject config declaration not unique');s=s.replace(old,"const subjectsPrimary=()=>SUBJECTS.map((s,i)=>({key:'subject_'+i,name:s.name,testMax:Number(s.testMax),examMax:Number(s.exMax)}));");
s=s.replace(/SUBJECTS_PRIMARY/g,'subjectsPrimary()');
const oldMax="const maxFor=(sub,type)=>type==='tests'?Number(sub.testMax)/2:sub.examMax;";
if(s.split(oldMax).length!==2)throw Error('maxFor not unique');s=s.replace(oldMax,"const maxFor=(sub,type)=>isUpperLevelTeacher()?Number(type==='tests'?sub.testMax:sub.examMax):(type==='tests'?Number(sub.testMax)/2:sub.examMax);");
const oldPath="const basePath=(type,cls,trim)=>'primary_tests/'+pathSegment(branchForClass(cls)||teacherBranch())+'/'+pathSegment(currentYear())+'/'+pathSegment(cls)+'/T'+trim;";
if(s.split(oldPath).length!==2)throw Error('basePath not unique');s=s.replace(oldPath,"const basePath=(type,cls,trim)=>(isUpperLevelTeacher()?'primary_upper_tests':'primary_tests')+'/'+pathSegment(branchForClass(cls)||teacherBranch())+'/'+pathSegment(currentYear())+'/'+pathSegment(cls)+'/T'+trim;");
fs.writeFileSync(f,s,'utf8');console.log('Updated tests/exam module to use dynamic level subjects, max scores and separate storage.');

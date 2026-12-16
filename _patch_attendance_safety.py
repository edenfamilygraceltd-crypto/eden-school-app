from pathlib import Path
import shutil, datetime, sys
p=Path(r"C:\Users\graph\Documents\directeur portaille\secretary.html")
s=p.read_text(encoding="utf-8")
backup=p.with_name(p.name+".before-attendance-safety-"+datetime.datetime.now().strftime("%Y%m%d-%H%M%S")+".bak")
shutil.copy2(p,backup)
s=s.replace('<h5 class="mb-1"><i class="bi bi-calendar2-check-fill me-2"></i>Teacher Attendance</h5>','<h5 class="mb-1"><i class="bi bi-calendar2-check-fill me-2"></i>Présence des enseignants</h5>',1)
s=s.replace('Fiche hebdomadaire de présence des enseignants — basée sur la configuration de la période comptable.','Pointage quotidien et fiche hebdomadaire — horaires et accès adaptés à chaque branche.',1)
old="""        const teacher = teacherAttendanceVisibleTeachers().find(function(t) {
          return String(t.uid || t.id || t.email || '').trim() === teacherId;
        });
        if (!teacher) {
          showNotification('Cet enseignant ne fait pas partie de la branche autorisée.', 'danger');
          return;
        }
        if (!database) {"""
new="""        const teacher = teacherAttendanceVisibleTeachers().find(function(t) {
          return String(t.uid || t.id || t.email || '').trim() === teacherId;
        });
        if (!teacher) {
          showNotification('Cet enseignant ne fait pas partie de la branche autorisée.', 'danger');
          return;
        }
        const firebaseTeacherId = String(teacher.uid || teacher.id || '').trim();
        if (!firebaseTeacherId || /[.#$\\\\[\\\\]\\/]/.test(firebaseTeacherId)) {
          showNotification('Cet enseignant ne possède pas d’identifiant Firebase valide. Corrigez sa fiche avant le pointage.', 'danger');
          return;
        }
        if (!database) {"""
if s.count(old)!=1: raise SystemExit("teacher validation insertion marker mismatch")
s=s.replace(old,new,1)
s=s.replace("const dayRef = database.ref('teacher_attendance/' + teacherId + '/' + date);","const dayRef = database.ref('teacher_attendance/' + firebaseTeacherId + '/' + date);",1)
s=s.replace("timestamp: now.getTime(),\n            teacherName: teacherAttendanceTeacherName(teacher),","timestamp: firebase.database.ServerValue.TIMESTAMP,\n            clientTimestamp: now.getTime(),\n            teacherName: teacherAttendanceTeacherName(teacher),",1)
s=s.replace("if (!window.teacherAttendanceFirebaseRecords[teacherId]) window.teacherAttendanceFirebaseRecords[teacherId] = {};\n          if (!window.teacherAttendanceFirebaseRecords[teacherId][date]) window.teacherAttendanceFirebaseRecords[teacherId][date] = {};\n          window.teacherAttendanceFirebaseRecords[teacherId][date][type] = event;","if (!window.teacherAttendanceFirebaseRecords[firebaseTeacherId]) window.teacherAttendanceFirebaseRecords[firebaseTeacherId] = {};\n          if (!window.teacherAttendanceFirebaseRecords[firebaseTeacherId][date]) window.teacherAttendanceFirebaseRecords[firebaseTeacherId][date] = {};\n          window.teacherAttendanceFirebaseRecords[firebaseTeacherId][date][type] = Object.assign({}, event, { timestamp: now.getTime() });",1)
p.write_text(s,encoding="utf-8")
print("SAFETY_PATCH_OK")
print("BACKUP="+str(backup))

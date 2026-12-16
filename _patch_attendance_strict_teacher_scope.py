from pathlib import Path
import shutil,datetime
p=Path(r"C:\Users\graph\Documents\directeur portaille\secretary.html")
s=p.read_text(encoding="utf-8")
b=p.with_name(p.name+".before-attendance-strict-teacher-scope-"+datetime.datetime.now().strftime("%Y%m%d-%H%M%S")+".bak")
shutil.copy2(p,b)
old="""      function teacherAttendanceVisibleTeachers() {
        const branch = teacherAttendanceNormalizeBranch(document.getElementById('teacherAttendanceBranch') && document.getElementById('teacherAttendanceBranch').value || '');
        return (teachersData || [])
          .filter(function(t) { return String(t && t.role || 'teacher').toLowerCase() === 'teacher'; })
          .filter(function(t) {
            if (!branch) return true;
            return teacherAttendanceNormalizeBranch(t.branch || t.branche || t.branchName || t.schoolBranch) === branch;
          })
          .sort(function(a, b) { return teacherAttendanceTeacherName(a).localeCompare(teacherAttendanceTeacherName(b), 'fr', { sensitivity: 'base' }); });
      }"""
new="""      function teacherAttendanceVisibleTeachers() {
        const accountRole = String(window.teacherAttendanceAccountRole || '').toLowerCase();
        const branchScopedAccount = typeof secretaryRoleIsBranchScoped === 'function' && secretaryRoleIsBranchScoped(accountRole);
        const branch = branchScopedAccount
          ? teacherAttendanceNormalizeBranch(window.teacherAttendanceAccountBranch || '')
          : teacherAttendanceNormalizeBranch(document.getElementById('teacherAttendanceBranch') && document.getElementById('teacherAttendanceBranch').value || '');
        // A branch-scoped account without a branch must see no teacher records, never all branches.
        if (branchScopedAccount && !branch) return [];
        return (teachersData || [])
          .filter(function(t) { return String(t && t.role || 'teacher').toLowerCase() === 'teacher'; })
          .filter(function(t) {
            if (!branch) return true;
            return teacherAttendanceNormalizeBranch(t.branch || t.branche || t.branchName || t.schoolBranch) === branch;
          })
          .sort(function(a, b) { return teacherAttendanceTeacherName(a).localeCompare(teacherAttendanceTeacherName(b), 'fr', { sensitivity: 'base' }); });
      }"""
assert s.count(old)==1
s=s.replace(old,new,1)
p.write_text(s,encoding="utf-8")
print("STRICT_TEACHER_SCOPE_OK")
print("BACKUP="+str(b))

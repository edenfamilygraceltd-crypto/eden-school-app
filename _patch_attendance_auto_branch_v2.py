from pathlib import Path
import shutil,datetime
p=Path(r"C:\Users\graph\Documents\directeur portaille\secretary.html")
s=p.read_text(encoding="utf-8")
b=p.with_name(p.name+".before-attendance-auto-branch-"+datetime.datetime.now().strftime("%Y%m%d-%H%M%S")+".bak")
shutil.copy2(p,b)
repls=[
('''<div class="col-md-4">
                        <label class="form-label fw-semibold">Branche</label>
                        <select id="teacherAttendanceBranch"''','''<div class="col-md-4" id="teacherAttendanceBranchFilterWrap">
                        <label class="form-label fw-semibold">Branche</label>
                        <select id="teacherAttendanceBranch"'''),
('''</select>
                      </div>
                      <div class="col-md-5">
                        <label class="form-label fw-semibold">Semaine</label>''','''</select>
                        <div id="teacherAttendanceBranchFixed" class="form-control bg-light fw-semibold" style="display:none;" aria-live="polite"></div>
                      </div>
                      <div class="col-md-5">
                        <label class="form-label fw-semibold">Semaine</label>'''),
('''          const u=snap.val()||{};
          // Use the authenticated account's own branch; never inherit another account's browser selection.
          accountSectionConfig=secretaryNormalizeStudentSection(u.section||u.sectionName||u.schoolSection||u.branchSection||u.branch||u.branche||'');
          accountBranchConfig=secretaryNormalizeBranch(u.branchConfig||u.branch||u.branche||u.branchName||u.schoolBranch||u.school_branch||'');''','''          const u=snap.val()||{};
          // Attendance is scoped from the authenticated Firebase account, never from a manually selected branch.
          window.teacherAttendanceAccountRole = String(u.role || u.userRole || u.type || '').trim();
          window.teacherAttendanceAccountBranch = secretaryNormalizeBranch(u.branchConfig||u.branch||u.branche||u.branchName||u.schoolBranch||u.school_branch||'');
          accountSectionConfig=secretaryNormalizeStudentSection(u.section||u.sectionName||u.schoolSection||u.branchSection||u.branch||u.branche||'');
          accountBranchConfig=window.teacherAttendanceAccountBranch;'''),
('''      function populateTeacherAttendanceBranches() {
        const select = document.getElementById('teacherAttendanceBranch');
        if (!select) return;
        const current = teacherAttendanceNormalizeBranch(select.value || '');
        const lockedBranch = typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '';
        const branches = new Set();''','''      function populateTeacherAttendanceBranches() {
        const select = document.getElementById('teacherAttendanceBranch');
        if (!select) return;
        const current = teacherAttendanceNormalizeBranch(select.value || '');
        const accountRole = String(window.teacherAttendanceAccountRole || '').toLowerCase();
        const branchScopedAccount = typeof secretaryRoleIsBranchScoped === 'function' && secretaryRoleIsBranchScoped(accountRole);
        const lockedBranch = branchScopedAccount
          ? teacherAttendanceNormalizeBranch(window.teacherAttendanceAccountBranch || '')
          : (typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '');
        const fixedDisplay = document.getElementById('teacherAttendanceBranchFixed');
        const branchWrap = document.getElementById('teacherAttendanceBranchFilterWrap');
        const branches = new Set();'''),
('''        select.innerHTML = (lockedBranch ? '' : '<option value="">Toutes les branches</option>') + ordered.map(function(b) {
          return '<option value="' + teacherAttendanceEscapeHtml(b) + '">' + teacherAttendanceEscapeHtml(teacherAttendanceBranchLabel(b)) + '</option>';
        }).join('');
        if (lockedBranch) {
          select.value = lockedBranch;
          select.disabled = true;
        } else {
          select.disabled = false;
          if (current && ordered.indexOf(current) >= 0) select.value = current;
        }
        populateTeacherAttendancePointageTeachers();''','''        select.innerHTML = (lockedBranch || branchScopedAccount ? '' : '<option value="">Toutes les branches</option>') + ordered.map(function(b) {
          return '<option value="' + teacherAttendanceEscapeHtml(b) + '">' + teacherAttendanceEscapeHtml(teacherAttendanceBranchLabel(b)) + '</option>';
        }).join('');
        if (branchScopedAccount) {
          select.value = lockedBranch || '';
          select.disabled = true;
          if (branchWrap) branchWrap.style.display = 'none';
          if (fixedDisplay) {
            fixedDisplay.style.display = 'block';
            fixedDisplay.textContent = lockedBranch ? teacherAttendanceBranchLabel(lockedBranch) : 'Branche non définie sur votre compte';
          }
        } else if (lockedBranch) {
          select.value = lockedBranch;
          select.disabled = true;
          if (branchWrap) branchWrap.style.display = '';
          if (fixedDisplay) fixedDisplay.style.display = 'none';
        } else {
          select.disabled = false;
          if (branchWrap) branchWrap.style.display = '';
          if (fixedDisplay) fixedDisplay.style.display = 'none';
          if (current && ordered.indexOf(current) >= 0) select.value = current;
        }
        populateTeacherAttendancePointageTeachers();'''),
('''        const teachers = teacherAttendanceVisibleTeachers();
        const nowDate = new Date();''','''        const branchScopedAccount = typeof secretaryRoleIsBranchScoped === 'function' && secretaryRoleIsBranchScoped(window.teacherAttendanceAccountRole || '');
        if (branchScopedAccount && !teacherAttendanceNormalizeBranch(window.teacherAttendanceAccountBranch || '')) {
          rowsEl.innerHTML = '<tr><td colspan="7" class="text-center text-danger py-4">Aucune branche n’est associée à votre compte. Contactez la direction pour corriger votre profil.</td></tr>';
          ['teacherAttendanceDashOnTime','teacherAttendanceDashLate','teacherAttendanceDashAbsent','teacherAttendanceDashDepartures'].forEach(function(id) { const el=document.getElementById(id); if(el) el.textContent='0'; });
          const hintEl = document.getElementById('teacherAttendanceScheduleHint');
          if (hintEl) hintEl.textContent = 'Pointage désactivé : branche du compte non définie.';
          return;
        }
        const teachers = teacherAttendanceVisibleTeachers();
        const nowDate = new Date();'''),
('''        const lockedBranch = typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '';
        if (lockedBranch && branch !== lockedBranch) {''','''        const branchScopedAccount = typeof secretaryRoleIsBranchScoped === 'function' && secretaryRoleIsBranchScoped(window.teacherAttendanceAccountRole || '');
        const lockedBranch = branchScopedAccount
          ? teacherAttendanceNormalizeBranch(window.teacherAttendanceAccountBranch || '')
          : (typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '');
        if (branchScopedAccount && !lockedBranch) {
          showNotification('Pointage bloqué : aucune branche n’est associée à votre compte.', 'danger');
          return;
        }
        if (lockedBranch && branch !== lockedBranch) {'''),
('''accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=secretaryNormalizeBranch(localStorage.getItem(branchConfigStorageKey)||''); enforceSecretaryBranchLock(); return;''','''accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=''; window.teacherAttendanceAccountRole=''; window.teacherAttendanceAccountBranch=''; try { localStorage.removeItem(branchConfigStorageKey); } catch (_) {} enforceSecretaryBranchLock(); return;'''),
('''} catch(e) { console.warn('Cannot load account branch:',e); accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=''; localStorage.removeItem(branchConfigStorageKey); }''','''} catch(e) { console.warn('Cannot load account branch:',e); accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=''; window.teacherAttendanceAccountRole=''; window.teacherAttendanceAccountBranch=''; localStorage.removeItem(branchConfigStorageKey); }''')
]
for old,new in repls:
    n=s.count(old)
    if n!=1: raise SystemExit("replacement marker mismatch count="+str(n)+" marker="+old[:100])
    s=s.replace(old,new,1)
p.write_text(s,encoding="utf-8")
print("AUTO_BRANCH_PATCH_OK")
print("BACKUP="+str(b))

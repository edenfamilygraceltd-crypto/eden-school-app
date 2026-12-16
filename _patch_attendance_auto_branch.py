from pathlib import Path
import shutil,datetime
p=Path(r"C:\Users\graph\Documents\directeur portaille\secretary.html")
s=p.read_text(encoding="utf-8")
b=p.with_name(p.name+".before-attendance-auto-branch-"+datetime.datetime.now().strftime("%Y%m%d-%H%M%S")+".bak")
shutil.copy2(p,b)

old='<div class="col-md-4">\n                        <label class="form-label fw-semibold">Branche</label>\n                        <select id="teacherAttendanceBranch" class="form-select" onchange="populateTeacherAttendancePointageTeachers(); renderTeacherAttendanceDashboard(); renderTeacherAttendanceSheet()">'
new='<div class="col-md-4" id="teacherAttendanceBranchFilterWrap">\n                        <label class="form-label fw-semibold">Branche</label>\n                        <select id="teacherAttendanceBranch" class="form-select" onchange="populateTeacherAttendancePointageTeachers(); renderTeacherAttendanceDashboard(); renderTeacherAttendanceSheet()">'
assert s.count(old)==1, "branch filter wrap marker"
s=s.replace(old,new,1)
old2='''                        </select>
                      </div>
                      <div class="col-md-5">
                        <label class="form-label fw-semibold" for="teacherAttendancePointageTeacher">'''
new2='''                        </select>
                        <div id="teacherAttendanceBranchFixed" class="form-control bg-light fw-semibold" style="display:none;" aria-live="polite"></div>
                      </div>
                      <div class="col-md-5">
                        <label class="form-label fw-semibold" for="teacherAttendancePointageTeacher">'''
assert s.count(old2)==1, "branch fixed display marker"
s=s.replace(old2,new2,1)

old3='''          const u=snap.val()||{};
          // Use the authenticated account's own branch; never inherit another account's browser selection.
          accountSectionConfig=secretaryNormalizeStudentSection(u.section||u.sectionName||u.schoolSection||u.branchSection||u.branch||u.branche||'');
          accountBranchConfig=secretaryNormalizeBranch(u.branchConfig||u.branch||u.branche||u.branchName||u.schoolBranch||u.school_branch||'');'''
new3='''          const u=snap.val()||{};
          // Use the authenticated account's own profile for attendance scoping.
          window.teacherAttendanceAccountRole = String(u.role || u.userRole || u.type || '').trim();
          window.teacherAttendanceAccountBranch = secretaryNormalizeBranch(u.branchConfig||u.branch||u.branche||u.branchName||u.schoolBranch||u.school_branch||'');
          // Use the authenticated account's own branch; never inherit another account's browser selection.
          accountSectionConfig=secretaryNormalizeStudentSection(u.section||u.sectionName||u.schoolSection||u.branchSection||u.branch||u.branche||'');
          accountBranchConfig=window.teacherAttendanceAccountBranch;'''
assert s.count(old3)==1, "account profile marker"
s=s.replace(old3,new3,1)

old4='''      function populateTeacherAttendanceBranches() {
        const select = document.getElementById('teacherAttendanceBranch');
        if (!select) return;
        const current = teacherAttendanceNormalizeBranch(select.value || '');
        const lockedBranch = typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '';
        const branches = new Set();'''
new4='''      function populateTeacherAttendanceBranches() {
        const select = document.getElementById('teacherAttendanceBranch');
        if (!select) return;
        const current = teacherAttendanceNormalizeBranch(select.value || '');
        const accountRole = String(window.teacherAttendanceAccountRole || '').toLowerCase();
        const branchScopedAccount = typeof secretaryRoleIsBranchScoped === 'function' && secretaryRoleIsBranchScoped(accountRole);
        // Branch-scoped accounts always use the branch stored on their authenticated Firebase profile.
        // Never fall back to a browser-local selection: missing profile branch means no attendance access.
        const lockedBranch = branchScopedAccount
          ? teacherAttendanceNormalizeBranch(window.teacherAttendanceAccountBranch || '')
          : (typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '');
        const fixedDisplay = document.getElementById('teacherAttendanceBranchFixed');
        const branchWrap = document.getElementById('teacherAttendanceBranchFilterWrap');
        const branches = new Set();'''
assert s.count(old4)==1, "populate start marker"
s=s.replace(old4,new4,1)

old5='''        select.innerHTML = (lockedBranch ? '' : '<option value="">Toutes les branches</option>') + ordered.map(function(b) {
          return '<option value="' + teacherAttendanceEscapeHtml(b) + '">' + teacherAttendanceEscapeHtml(teacherAttendanceBranchLabel(b)) + '</option>';
        }).join('');
        if (lockedBranch) {
          select.value = lockedBranch;
          select.disabled = true;
        } else {
          select.disabled = false;
          if (current && ordered.indexOf(current) >= 0) select.value = current;
        }
        populateTeacherAttendancePointageTeachers();'''
new5='''        select.innerHTML = (lockedBranch || branchScopedAccount ? '' : '<option value="">Toutes les branches</option>') + ordered.map(function(b) {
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
        populateTeacherAttendancePointageTeachers();'''
assert s.count(old5)==1, "populate end marker"
s=s.replace(old5,new5,1)

old6='''        const teachers = teacherAttendanceVisibleTeachers();
        const nowDate = new Date();'''
new6='''        const branchScopedAccount = typeof secretaryRoleIsBranchScoped === 'function' && secretaryRoleIsBranchScoped(window.teacherAttendanceAccountRole || '');
        if (branchScopedAccount && !teacherAttendanceNormalizeBranch(window.teacherAttendanceAccountBranch || '')) {
          rowsEl.innerHTML = '<tr><td colspan="7" class="text-center text-danger py-4">Aucune branche n’est associée à votre compte. Contactez la direction pour corriger votre profil.</td></tr>';
          ['teacherAttendanceDashOnTime','teacherAttendanceDashLate','teacherAttendanceDashAbsent','teacherAttendanceDashDepartures'].forEach(function(id) { const el=document.getElementById(id); if(el) el.textContent='0'; });
          const hintEl = document.getElementById('teacherAttendanceScheduleHint');
          if (hintEl) hintEl.textContent = 'Pointage désactivé : branche du compte non définie.';
          return;
        }
        const teachers = teacherAttendanceVisibleTeachers();
        const nowDate = new Date();'''
assert s.count(old6)==1, "dashboard scope marker"
s=s.replace(old6,new6,1)

old7='''        const lockedBranch = typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '';
        if (lockedBranch && branch !== lockedBranch) {'''
new7='''        const branchScopedAccount = typeof secretaryRoleIsBranchScoped === 'function' && secretaryRoleIsBranchScoped(window.teacherAttendanceAccountRole || '');
        const lockedBranch = branchScopedAccount
          ? teacherAttendanceNormalizeBranch(window.teacherAttendanceAccountBranch || '')
          : (typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '');
        if (branchScopedAccount && !lockedBranch) {
          showNotification('Pointage bloqué : aucune branche n’est associée à votre compte.', 'danger');
          return;
        }
        if (lockedBranch && branch !== lockedBranch) {'''
assert s.count(old7)==1, "write scope marker"
s=s.replace(old7,new7,1)

# Missing branch profile should not accidentally inherit old localStorage in auth init path.
old8="accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=secretaryNormalizeBranch(localStorage.getItem(branchConfigStorageKey)||''); enforceSecretaryBranchLock(); return;"
new8="accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=''; window.teacherAttendanceAccountRole=''; window.teacherAttendanceAccountBranch=''; try { localStorage.removeItem(branchConfigStorageKey); } catch (_) {} enforceSecretaryBranchLock(); return;"
assert s.count(old8)==1, "missing auth profile fallback marker"
s=s.replace(old8,new8,1)

old9="} catch(e) { console.warn('Cannot load account branch:',e); accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=''; localStorage.removeItem(branchConfigStorageKey); }"
new9="} catch(e) { console.warn('Cannot load account branch:',e); accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=''; window.teacherAttendanceAccountRole=''; window.teacherAttendanceAccountBranch=''; localStorage.removeItem(branchConfigStorageKey); }"
assert s.count(old9)==1, "catch profile marker"
s=s.replace(old9,new9,1)

p.write_text(s,encoding="utf-8")
print("AUTO_BRANCH_PATCH_OK")
print("BACKUP="+str(b))

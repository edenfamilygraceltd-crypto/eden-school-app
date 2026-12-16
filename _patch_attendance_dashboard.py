from pathlib import Path
import shutil, datetime, sys
p = Path(r"C:\Users\graph\Documents\directeur portaille\secretary.html")
s = p.read_text(encoding="utf-8")
stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
backup = p.with_name(p.name + ".before-attendance-dashboard-" + stamp + ".bak")
shutil.copy2(p, backup)

old_branch = '<select id="teacherAttendanceBranch" class="form-select" onchange="renderTeacherAttendanceSheet()">'
new_branch = '<select id="teacherAttendanceBranch" class="form-select" onchange="populateTeacherAttendancePointageTeachers(); renderTeacherAttendanceDashboard(); renderTeacherAttendanceSheet()">'
if s.count(old_branch) != 1:
    raise SystemExit(f"branch select occurrence mismatch: {s.count(old_branch)}")
s = s.replace(old_branch, new_branch, 1)

old_mount = '                  <div id="teacherAttendanceSheet"></div>'
new_mount = r'''                  <div class="card border-0 shadow-sm mb-4" style="border-radius:16px;">
                    <div class="card-header bg-white border-0 pt-3 pb-1">
                      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div>
                          <h5 class="mb-1"><i class="bi bi-fingerprint me-2 text-primary"></i>Pointage quotidien</h5>
                          <div class="small text-muted">Terminal central du secrétariat — aucun téléphone personnel requis pour les enseignants.</div>
                        </div>
                        <span class="badge rounded-pill text-bg-light border">Horaires par branche</span>
                      </div>
                    </div>
                    <div class="card-body">
                      <div class="row g-2 mb-3">
                        <div class="col-6 col-xl-3"><div class="p-3 rounded-3 h-100" style="background:#eef8f1;"><div class="small text-muted">Présents à l'heure</div><div class="fs-3 fw-bold text-success" id="teacherAttendanceDashOnTime">0</div></div></div>
                        <div class="col-6 col-xl-3"><div class="p-3 rounded-3 h-100" style="background:#fff6e8;"><div class="small text-muted">En retard</div><div class="fs-3 fw-bold text-warning" id="teacherAttendanceDashLate">0</div></div></div>
                        <div class="col-6 col-xl-3"><div class="p-3 rounded-3 h-100" style="background:#fff0f0;"><div class="small text-muted">Absents</div><div class="fs-3 fw-bold text-danger" id="teacherAttendanceDashAbsent">0</div></div></div>
                        <div class="col-6 col-xl-3"><div class="p-3 rounded-3 h-100" style="background:#eef4ff;"><div class="small text-muted">Départs enregistrés</div><div class="fs-3 fw-bold text-primary" id="teacherAttendanceDashDepartures">0</div></div></div>
                      </div>
                      <div class="row g-3 align-items-end p-3 rounded-3 mb-3" style="background:#f7f9fc;">
                        <div class="col-md-3">
                          <label class="form-label fw-semibold" for="teacherAttendanceDashboardDate">Date du tableau</label>
                          <input type="date" id="teacherAttendanceDashboardDate" class="form-control" onchange="renderTeacherAttendanceDashboard()">
                        </div>
                        <div class="col-md-5">
                          <label class="form-label fw-semibold" for="teacherAttendancePointageTeacher">Enseignant à pointer</label>
                          <select id="teacherAttendancePointageTeacher" class="form-select">
                            <option value="">Choisir un enseignant…</option>
                          </select>
                        </div>
                        <div class="col-md-4 d-flex gap-2">
                          <button type="button" class="btn btn-success flex-fill" onclick="recordTeacherAttendanceEvent('arrival')"><i class="bi bi-box-arrow-in-right me-1"></i>Arrivée</button>
                          <button type="button" class="btn btn-primary flex-fill" onclick="recordTeacherAttendanceEvent('departure')"><i class="bi bi-box-arrow-right me-1"></i>Départ</button>
                        </div>
                        <div class="col-12 small text-muted" id="teacherAttendanceScheduleHint">Sélectionnez une branche pour afficher ses horaires.</div>
                      </div>
                      <div class="table-responsive">
                        <table class="table table-hover align-middle mb-0">
                          <thead class="table-light"><tr><th>Enseignant</th><th>Arrivée</th><th>Statut</th><th>Départ</th><th>Statut du départ</th></tr></thead>
                          <tbody id="teacherAttendanceDashboardRows"><tr><td colspan="5" class="text-center text-muted py-4">Chargement du tableau…</td></tr></tbody>
                        </table>
                      </div>
                      <div class="small text-muted mt-3"><i class="bi bi-info-circle me-1"></i>Le téléphone du secrétariat sert de terminal commun. L'empreinte Android du secrétaire peut protéger l'accès au terminal, mais Android ne transmet pas au site l'identité biométrique de chaque enseignant.</div>
                    </div>
                  </div>
                  <div id="teacherAttendanceSheet"></div>'''
if s.count(old_mount) != 1:
    raise SystemExit(f"dashboard mount occurrence mismatch: {s.count(old_mount)}")
s = s.replace(old_mount, new_mount, 1)

old_populate = r'''      function populateTeacherAttendanceBranches() {
        const select = document.getElementById('teacherAttendanceBranch');
        if (!select) return;
        const current = teacherAttendanceNormalizeBranch(select.value || '');
        const branches = new Set();
        (teachersData || []).forEach(function(t) {
          const b = teacherAttendanceNormalizeBranch(t && (t.branch || t.branche || t.branchName || t.schoolBranch) || '');
          if (b) branches.add(b);
        });
        (typeof SECRETARY_BRANCHES !== 'undefined' ? SECRETARY_BRANCHES : []).forEach(function(b) { branches.add(teacherAttendanceNormalizeBranch(b)); });
        const ordered = Array.from(branches).filter(Boolean).sort(function(a, b) { return teacherAttendanceBranchLabel(a).localeCompare(teacherAttendanceBranchLabel(b), 'fr'); });
        select.innerHTML = '<option value="">Toutes les branches</option>' + ordered.map(function(b) {
          return '<option value="' + b + '">' + teacherAttendanceBranchLabel(b) + '</option>';
        }).join('');
        if (current && ordered.indexOf(current) >= 0) select.value = current;
      }'''
new_populate = r'''      function populateTeacherAttendanceBranches() {
        const select = document.getElementById('teacherAttendanceBranch');
        if (!select) return;
        const current = teacherAttendanceNormalizeBranch(select.value || '');
        const lockedBranch = typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '';
        const branches = new Set();
        (teachersData || []).forEach(function(t) {
          const b = teacherAttendanceNormalizeBranch(t && (t.branch || t.branche || t.branchName || t.schoolBranch) || '');
          if (b && (!lockedBranch || b === lockedBranch)) branches.add(b);
        });
        if (!lockedBranch) {
          (typeof SECRETARY_BRANCHES !== 'undefined' ? SECRETARY_BRANCHES : []).forEach(function(b) { branches.add(teacherAttendanceNormalizeBranch(b)); });
        } else {
          branches.add(lockedBranch);
        }
        const ordered = Array.from(branches).filter(Boolean).sort(function(a, b) { return teacherAttendanceBranchLabel(a).localeCompare(teacherAttendanceBranchLabel(b), 'fr'); });
        select.innerHTML = (lockedBranch ? '' : '<option value="">Toutes les branches</option>') + ordered.map(function(b) {
          return '<option value="' + teacherAttendanceEscapeHtml(b) + '">' + teacherAttendanceEscapeHtml(teacherAttendanceBranchLabel(b)) + '</option>';
        }).join('');
        if (lockedBranch) {
          select.value = lockedBranch;
          select.disabled = true;
        } else {
          select.disabled = false;
          if (current && ordered.indexOf(current) >= 0) select.value = current;
        }
        populateTeacherAttendancePointageTeachers();
      }'''
if s.count(old_populate) != 1:
    raise SystemExit(f"populate function occurrence mismatch: {s.count(old_populate)}")
s = s.replace(old_populate, new_populate, 1)

marker = '      async function initTeacherAttendance(forceReload) {'
dashboard_js = r'''      function teacherAttendanceBranchSchedule(branch, dateValue) {
        const b = teacherAttendanceNormalizeBranch(branch);
        const date = teacherAttendanceParseDate(dateValue || teacherAttendanceIsoDate(new Date()));
        const day = date ? date.getDay() : new Date().getDay();
        return {
          arrival: b === 'kacyiru' ? '07:30' : '07:00',
          lateAfter: '07:50',
          departure: (day === 2 || day === 5) ? '15:00' : '13:00'
        };
      }

      function teacherAttendanceTodayIso() {
        return teacherAttendanceIsoDate(new Date());
      }

      function teacherAttendanceMinutes(value) {
        const match = String(value || '').match(/^(\\d{1,2}):(\\d{2})/);
        return match ? Number(match[1]) * 60 + Number(match[2]) : null;
      }

      function teacherAttendanceEventTime(event) {
        return event && event.time ? String(event.time).slice(0, 5) : '';
      }

      function teacherAttendanceBadge(label, color) {
        const classes = { success: 'bg-success', warning: 'bg-warning text-dark', danger: 'bg-danger', secondary: 'bg-secondary', primary: 'bg-primary', info: 'bg-info text-dark' };
        return '<span class="badge ' + (classes[color] || classes.secondary) + '">' + teacherAttendanceEscapeHtml(label) + '</span>';
      }

      function populateTeacherAttendancePointageTeachers() {
        const select = document.getElementById('teacherAttendancePointageTeacher');
        if (!select) return;
        const previous = select.value;
        const teachers = teacherAttendanceVisibleTeachers();
        select.innerHTML = '<option value="">Choisir un enseignant…</option>' + teachers.map(function(t) {
          const id = String(t.uid || t.id || t.email || '').trim();
          return '<option value="' + teacherAttendanceEscapeHtml(id) + '">' + teacherAttendanceEscapeHtml(teacherAttendanceTeacherName(t)) + '</option>';
        }).join('');
        if (teachers.some(function(t) { return String(t.uid || t.id || t.email || '').trim() === previous; })) select.value = previous;
      }

      function teacherAttendanceGetDayRecord(teacher, date) {
        const teacherId = String(teacher && (teacher.uid || teacher.id || teacher.email) || '').trim();
        return window.teacherAttendanceFirebaseRecords && window.teacherAttendanceFirebaseRecords[teacherId] &&
          window.teacherAttendanceFirebaseRecords[teacherId][date] || {};
      }

      function teacherAttendanceDailyStatus(teacher, date, now) {
        const branch = teacher && (teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch) || '';
        const schedule = teacherAttendanceBranchSchedule(branch, date);
        const record = teacherAttendanceGetDayRecord(teacher, date);
        const arrival = teacherAttendanceEventTime(record.arrival);
        const departure = teacherAttendanceEventTime(record.departure);
        const arrivalMinutes = teacherAttendanceMinutes(arrival);
        const cutoff = teacherAttendanceMinutes(schedule.lateAfter);
        const today = teacherAttendanceTodayIso();
        let arrivalLabel = 'Absent';
        let arrivalColor = 'danger';
        if (arrival) {
          arrivalLabel = arrivalMinutes !== null && arrivalMinutes >= cutoff ? 'En retard' : 'Présent à l’heure';
          arrivalColor = arrivalLabel === 'En retard' ? 'warning' : 'success';
        } else if (date === today && now < cutoff) {
          arrivalLabel = 'En attente';
          arrivalColor = 'secondary';
        }
        let departureLabel = 'Non enregistré';
        let departureColor = 'secondary';
        if (departure) {
          const departureMinutes = teacherAttendanceMinutes(departure);
          departureLabel = departureMinutes !== null && departureMinutes < teacherAttendanceMinutes(schedule.departure) ? 'Départ anticipé' : 'Départ enregistré';
          departureColor = departureLabel === 'Départ anticipé' ? 'warning' : 'primary';
        } else if (date === today && now < teacherAttendanceMinutes(schedule.departure)) {
          departureLabel = 'En service';
          departureColor = 'info';
        }
        return { arrival: arrival, departure: departure, arrivalLabel: arrivalLabel, arrivalColor: arrivalColor, departureLabel: departureLabel, departureColor: departureColor, schedule: schedule, record: record };
      }

      function renderTeacherAttendanceDashboard() {
        const rowsEl = document.getElementById('teacherAttendanceDashboardRows');
        if (!rowsEl) return;
        const branch = teacherAttendanceNormalizeBranch(document.getElementById('teacherAttendanceBranch')?.value || '');
        const dateEl = document.getElementById('teacherAttendanceDashboardDate');
        const date = dateEl && dateEl.value || teacherAttendanceTodayIso();
        if (dateEl && !dateEl.value) dateEl.value = date;
        const teachers = teacherAttendanceVisibleTeachers();
        const nowDate = new Date();
        const now = nowDate.getHours() * 60 + nowDate.getMinutes();
        const statuses = teachers.map(function(t) { return { teacher: t, status: teacherAttendanceDailyStatus(t, date, now) }; });
        const onTime = statuses.filter(function(x) { return x.status.arrivalLabel === 'Présent à l’heure'; }).length;
        const late = statuses.filter(function(x) { return x.status.arrivalLabel === 'En retard'; }).length;
        const absent = statuses.filter(function(x) { return x.status.arrivalLabel === 'Absent'; }).length;
        const departures = statuses.filter(function(x) { return !!x.status.departure; }).length;
        const setCount = function(id, value) { const el = document.getElementById(id); if (el) el.textContent = String(value); };
        setCount('teacherAttendanceDashOnTime', onTime);
        setCount('teacherAttendanceDashLate', late);
        setCount('teacherAttendanceDashAbsent', absent);
        setCount('teacherAttendanceDashDepartures', departures);
        const hint = document.getElementById('teacherAttendanceScheduleHint');
        if (hint) {
          const sampleBranch = branch || (teachers[0] && (teachers[0].branch || teachers[0].branche || teachers[0].branchName || teachers[0].schoolBranch)) || '';
          const schedule = teacherAttendanceBranchSchedule(sampleBranch, date);
          hint.textContent = (sampleBranch ? teacherAttendanceBranchLabel(sampleBranch) + ' — ' : '') +
            'Arrivée attendue : ' + schedule.arrival + ' • Retard à partir de ' + schedule.lateAfter +
            ' • Départ attendu : ' + schedule.departure + (branch ? '' : ' • Choisissez une branche pour appliquer les horaires correspondants.');
        }
        if (!statuses.length) {
          rowsEl.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Aucun enseignant dans cette branche.</td></tr>';
          return;
        }
        rowsEl.innerHTML = statuses.map(function(item) {
          const st = item.status;
          return '<tr><td class="fw-semibold">' + teacherAttendanceEscapeHtml(teacherAttendanceTeacherName(item.teacher)) +
            '</td><td>' + teacherAttendanceEscapeHtml(st.arrival || '—') + '</td><td>' + teacherAttendanceBadge(st.arrivalLabel, st.arrivalColor) +
            '</td><td>' + teacherAttendanceEscapeHtml(st.departure || '—') + '</td><td>' + teacherAttendanceBadge(st.departureLabel, st.departureColor) + '</td></tr>';
        }).join('');
      }

      async function recordTeacherAttendanceEvent(type) {
        const select = document.getElementById('teacherAttendancePointageTeacher');
        const teacherId = select && select.value || '';
        if (!teacherId) {
          showNotification('Sélectionnez d’abord un enseignant.', 'warning');
          return;
        }
        const teacher = teacherAttendanceVisibleTeachers().find(function(t) {
          return String(t.uid || t.id || t.email || '').trim() === teacherId;
        });
        if (!teacher) {
          showNotification('Cet enseignant ne fait pas partie de la branche autorisée.', 'danger');
          return;
        }
        if (!database) {
          showNotification('Connexion à la base de données indisponible.', 'danger');
          return;
        }
        const branch = teacherAttendanceNormalizeBranch(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || '');
        const lockedBranch = typeof getSecretaryLockedBranch === 'function' ? teacherAttendanceNormalizeBranch(getSecretaryLockedBranch()) : '';
        if (lockedBranch && branch !== lockedBranch) {
          showNotification('Accès refusé : cet enseignant appartient à une autre branche.', 'danger');
          return;
        }
        const now = new Date();
        const date = teacherAttendanceIsoDate(now);
        const time = teacherAttendancePad(now.getHours()) + ':' + teacherAttendancePad(now.getMinutes());
        const dayRef = database.ref('teacher_attendance/' + teacherId + '/' + date);
        try {
          const snapshot = await dayRef.once('value');
          const record = snapshot.val() || {};
          if (type === 'departure' && !record.arrival) {
            showNotification('Enregistrez d’abord l’arrivée de cet enseignant.', 'warning');
            return;
          }
          if (record[type]) {
            showNotification(type === 'arrival' ? 'L’arrivée est déjà enregistrée pour aujourd’hui.' : 'Le départ est déjà enregistré pour aujourd’hui.', 'warning');
            return;
          }
          const event = {
            time: time,
            timestamp: now.getTime(),
            teacherName: teacherAttendanceTeacherName(teacher),
            branch: branch,
            source: 'secretary_terminal',
            markedBy: currentUser && currentUser.uid || '',
            markedByEmail: currentUser && currentUser.email || ''
          };
          await dayRef.child(type).set(event);
          if (!window.teacherAttendanceFirebaseRecords) window.teacherAttendanceFirebaseRecords = {};
          if (!window.teacherAttendanceFirebaseRecords[teacherId]) window.teacherAttendanceFirebaseRecords[teacherId] = {};
          if (!window.teacherAttendanceFirebaseRecords[teacherId][date]) window.teacherAttendanceFirebaseRecords[teacherId][date] = {};
          window.teacherAttendanceFirebaseRecords[teacherId][date][type] = event;
          renderTeacherAttendanceDashboard();
          renderTeacherAttendanceSheet();
          showNotification((type === 'arrival' ? 'Arrivée' : 'Départ') + ' enregistré(e) à ' + time + ' pour ' + teacherAttendanceTeacherName(teacher) + '.', 'success');
        } catch (error) {
          console.error('Teacher attendance pointage failed:', error);
          showNotification('Impossible d’enregistrer le pointage : ' + (error.message || error), 'danger');
        }
      }

'''
if s.count(marker) != 1:
    raise SystemExit(f"JS insertion marker mismatch: {s.count(marker)}")
s = s.replace(marker, dashboard_js + marker, 1)

old_init_render = '          populateTeacherAttendanceBranches();\n          const weekSelect = document.getElementById(\'teacherAttendanceWeek\');'
new_init_render = '          populateTeacherAttendanceBranches();\n          renderTeacherAttendanceDashboard();\n          const weekSelect = document.getElementById(\'teacherAttendanceWeek\');'
if s.count(old_init_render) != 1:
    raise SystemExit(f"init render marker mismatch: {s.count(old_init_render)}")
s = s.replace(old_init_render, new_init_render, 1)

old_listener = '            if (window.teacherAttendanceState && window.teacherAttendanceState.initialized) renderTeacherAttendanceSheet();'
new_listener = '            if (window.teacherAttendanceState && window.teacherAttendanceState.initialized) { renderTeacherAttendanceDashboard(); renderTeacherAttendanceSheet(); }'
if s.count(old_listener) != 1:
    raise SystemExit(f"firebase listener marker mismatch: {s.count(old_listener)}")
s = s.replace(old_listener, new_listener, 1)

old_render_tail = '        sheet.innerHTML =\n          \'<div class="teacher-attendance-sheet">\' +'
new_render_tail = '        renderTeacherAttendanceDashboard();\n        sheet.innerHTML =\n          \'<div class="teacher-attendance-sheet">\' +'
if s.count(old_render_tail) != 1:
    raise SystemExit(f"sheet render marker mismatch: {s.count(old_render_tail)}")
s = s.replace(old_render_tail, new_render_tail, 1)

p.write_text(s, encoding="utf-8")
print("PATCH_OK")
print("BACKUP=" + str(backup))
print("BYTES=" + str(p.stat().st_size))

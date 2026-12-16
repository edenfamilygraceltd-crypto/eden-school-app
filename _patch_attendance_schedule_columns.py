from pathlib import Path
import shutil,datetime
f=Path(r"C:\Users\graph\Documents\directeur portaille\secretary.html")
s=f.read_text(encoding="utf-8")
b=f.with_name(f.name+".before-attendance-schedule-columns-"+datetime.datetime.now().strftime("%Y%m%d-%H%M%S")+".bak")
shutil.copy2(f,b)
old='<thead class="table-light"><tr><th>Enseignant</th><th>Arrivée</th><th>Statut</th><th>Départ</th><th>Statut du départ</th></tr></thead>'
new='<thead class="table-light"><tr><th>Enseignant</th><th>Arrivée attendue</th><th>Arrivée</th><th>Statut</th><th>Départ</th><th>Départ attendu</th><th>Statut du départ</th></tr></thead>'
assert s.count(old)==1
s=s.replace(old,new,1)
s=s.replace('<td colspan="5" class="text-center text-muted py-4">Chargement du tableau…</td>','<td colspan="7" class="text-center text-muted py-4">Chargement du tableau…</td>',1)
s=s.replace('<td colspan="5" class="text-center text-muted py-4">Aucun enseignant dans cette branche.</td>','<td colspan="7" class="text-center text-muted py-4">Aucun enseignant dans cette branche.</td>',1)
old2="""          return '<tr><td class="fw-semibold">' + teacherAttendanceEscapeHtml(teacherAttendanceTeacherName(item.teacher)) +
            '</td><td>' + teacherAttendanceEscapeHtml(st.arrival || '—') + '</td><td>' + teacherAttendanceBadge(st.arrivalLabel, st.arrivalColor) +
            '</td><td>' + teacherAttendanceEscapeHtml(st.departure || '—') + '</td><td>' + teacherAttendanceBadge(st.departureLabel, st.departureColor) + '</td></tr>';"""
new2="""          return '<tr><td class="fw-semibold">' + teacherAttendanceEscapeHtml(teacherAttendanceTeacherName(item.teacher)) +
            '</td><td>' + teacherAttendanceEscapeHtml(st.schedule.arrival) + '</td><td>' + teacherAttendanceEscapeHtml(st.arrival || '—') +
            '</td><td>' + teacherAttendanceBadge(st.arrivalLabel, st.arrivalColor) +
            '</td><td>' + teacherAttendanceEscapeHtml(st.departure || '—') + '</td><td>' + teacherAttendanceEscapeHtml(st.schedule.departure) +
            '</td><td>' + teacherAttendanceBadge(st.departureLabel, st.departureColor) + '</td></tr>';"""
assert s.count(old2)==1
s=s.replace(old2,new2,1)
f.write_text(s,encoding="utf-8")
print("SCHEDULE_COLUMNS_OK")
print("BACKUP="+str(b))

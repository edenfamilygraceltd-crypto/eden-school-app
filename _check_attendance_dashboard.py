from pathlib import Path
import re, subprocess, sys
root=Path(r"C:\Users\graph\Documents\directeur portaille")
p=root/"secretary.html"
s=p.read_text(encoding="utf-8")
scripts=[]
for attrs, body in re.findall(r"<script\b([^>]*)>([\s\S]*?)</script\s*>", s, re.I):
    if re.search(r"\bsrc\s*=", attrs, re.I): continue
    if re.search(r'application/(?:ld\+)?json', attrs, re.I): continue
    if body.strip(): scripts.append(body)
out=root/"_attendance_dashboard_syntax_check.js"
out.write_text("\n;\n".join(scripts),encoding="utf-8")
r=subprocess.run(["node","--check",str(out)],capture_output=True,text=True)
print("INLINE_SCRIPT_COUNT="+str(len(scripts)))
print("NODE_CHECK_EXIT="+str(r.returncode))
if r.stdout: print(r.stdout)
if r.stderr: print(r.stderr)
for token in ["teacherAttendanceBranchSchedule","recordTeacherAttendanceEvent","teacherAttendanceDashOnTime","teacherAttendanceDashLate","teacherAttendanceDashAbsent","teacherAttendanceDashDepartures","teacherAttendancePointageTeacher"]:
    print(token+"="+str(s.count(token)))
if r.returncode: sys.exit(r.returncode)

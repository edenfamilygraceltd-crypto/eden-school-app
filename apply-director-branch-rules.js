const fs = require('fs');
const file = 'database.rules.json';
const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
const rules = doc.rules || (doc.rules = {});
const role = "root.child('users').child(auth.uid).child('role').val()";
const roleExists = "root.child('users').child(auth.uid).child('role').exists()";
const userBranch = "(root.child('users').child(auth.uid).child('branch').val() || root.child('users').child(auth.uid).child('branche').val())";
const isDirector = "(" + [
  "director", "Director", "DIRECTOR", "directeur", "Directeur", "DIRECTEUR",
  "admin", "Admin", "administrateur", "Administrateur"
].map(value => role + " === '" + value + "'").join(" || ") + ")";
const isBranchScoped = "(" + [
  "director", "Director", "DIRECTOR", "directeur", "Directeur", "DIRECTEUR",
  "admin", "Admin", "administrateur", "Administrateur",
  "teacher", "Teacher", "enseignant", "Enseignant",
  "secretary", "Secretary", "secretaire", "Secrétaire",
  "accountant", "Accountant", "comptable", "Comptable"
].map(value => role + " === '" + value + "'").join(" || ") + ")";
const isGlobalAdmin = "(" + [
  "IT Admin", "itadmin", "it_admin", "superadmin", "Super Admin"
].map(value => role + " === '" + value + "'").join(" || ") + ")";
const queryRead = "auth != null && (" + isGlobalAdmin + " || (" + isBranchScoped +
  " && (query.orderByChild === 'branch' || query.orderByChild === 'branche' || query.orderByChild === 'directorBranch') && query.equalTo === " + userBranch + "))";
const recordRead = "auth != null && (" + isGlobalAdmin + " || (" + isBranchScoped +
  " && (data.child('branch').val() === " + userBranch + " || data.child('branche').val() === " + userBranch +
  " || data.child('directorBranch').val() === " + userBranch + ")))";
const recordWrite = "auth != null && (" + isGlobalAdmin + " || (" + isBranchScoped +
  " && ((!data.exists() && (newData.child('branch').val() === " + userBranch + " || newData.child('branche').val() === " + userBranch +
  " || newData.child('directorBranch').val() === " + userBranch + ")) || (data.exists() && (data.child('branch').val() === " + userBranch +
  " || data.child('branche').val() === " + userBranch + " || data.child('directorBranch').val() === " + userBranch +
  ") && (!newData.exists() || newData.child('branch').val() === " + userBranch + " || newData.child('branche').val() === " + userBranch +
  " || newData.child('directorBranch').val() === " + userBranch + "))))))";
const branchAccess = "auth != null && (" + isGlobalAdmin + " || (" + isBranchScoped + " && " + userBranch + " === $branch))";
const branchReadAccess = "auth != null && (" + isGlobalAdmin + " || (" + isBranchScoped +
  " && (" + userBranch + " === $branch || ($branch === 'gisozi' && ((query.orderByChild === 'directorBranch' && query.equalTo === " + userBranch +
  ") || ((query.orderByChild === 'studentClass' || query.orderByChild === 'class' || query.orderByChild === 'classe') && ((" +
  userBranch + " === 'gisozi_maternelle' && query.startAt === 'N' && query.endAt === 'N\\uf8ff') || (" +
  userBranch + " === 'gisozi_primaire' && query.startAt === 'P' && query.endAt === 'P\\uf8ff')))))))";

function mergeIndex(node, fields) {
  const current = Array.isArray(node['.indexOn']) ? node['.indexOn'] : [];
  node['.indexOn'] = Array.from(new Set(current.concat(fields)));
}
function scopedCollection(name) {
  const node = rules[name] || (rules[name] = {});
  node['.read'] = queryRead;
  mergeIndex(node, ['branch', 'branche']);
  node['$recordId'] = node['$recordId'] || {};
  node['$recordId']['.read'] = recordRead;
  node['$recordId']['.write'] = recordWrite;
}

['students', 'teachers', 'secretaries', 'accountants', 'payments', 'expenses',
 'classes', 'feesConfiguration', 'gallery', 'messages', 'reports',
 'studentFees', 'feesPayments', 'coachingPayments', 'transportPayments',
 'registrationPayments', 'dailyExpenses'].forEach(scopedCollection);
['students', 'teachers', 'secretaries', 'accountants', 'payments', 'expenses',
 'classes', 'feesConfiguration', 'gallery', 'messages', 'reports', 'studentFees',
 'feesPayments', 'coachingPayments', 'transportPayments', 'registrationPayments',
 'dailyExpenses'].forEach(name => mergeIndex(rules[name], ['directorBranch']));

// Users: allow a director to read their own profile directly, but all collection
// reads must carry the assigned branch query. Directors cannot change their own branch.
const users = rules.users || (rules.users = {});
users['.read'] = "auth != null && ((" + isDirector + " && ((query.orderByChild === 'branch' || query.orderByChild === 'branche' || query.orderByChild === 'directorBranch') && query.equalTo === " + userBranch + ")) || (!" + isDirector + " && (" + roleExists + " || (query.orderByChild === 'email' && query.equalTo === auth.token.email))))";
mergeIndex(users, ['branch', 'branche', 'directorBranch', 'email']);
users['$uid'] = users['$uid'] || {};
users['$uid']['.read'] = "auth != null && (auth.uid === $uid || (" + isDirector +
  " && (data.child('branch').val() === " + userBranch + " || data.child('branche').val() === " + userBranch + ")) || (!" + isDirector + " && " + roleExists + "))";
users['$uid']['.write'] = "auth != null && ((" + isDirector +
  " && ((!data.exists() && (newData.child('branch').val() === " + userBranch +
  " || newData.child('branche').val() === " + userBranch +
  ") && (newData.child('role').val() === 'teacher' || newData.child('role').val() === 'secretary' || newData.child('role').val() === 'accountant' || newData.child('role').val() === 'enseignant' || newData.child('role').val() === 'secretaire' || newData.child('role').val() === 'comptable')) || (data.exists() && (data.child('branch').val() === " + userBranch +
  " || data.child('branche').val() === " + userBranch +
  ") && (!newData.exists() ? (data.child('role').val() !== 'director' && data.child('role').val() !== 'Director' && data.child('role').val() !== 'directeur' && data.child('role').val() !== 'Directeur' && data.child('role').val() !== 'DIRECTEUR' && data.child('role').val() !== 'admin' && data.child('role').val() !== 'Admin') : ((newData.child('branch').val() === " + userBranch +
  " || newData.child('branche').val() === " + userBranch +
  ") && newData.child('role').val() === data.child('role').val()))))) || (!" + isDirector + " && " + roleExists + "))";

// Activities already had a stricter create shape for non-director users.
// Directors can create only branch-tagged records and can only read their branch query.
const activities = rules.activities || (rules.activities = {});
activities['.read'] = queryRead;
mergeIndex(activities, ['branch', 'branche', 'directorBranch', 'timestamp']);
activities['$activityId'] = activities['$activityId'] || {};
activities['$activityId']['.read'] = recordRead;
activities['$activityId']['.write'] = "auth != null && ((!"+ isDirector + " && " + roleExists +
  " && newData.hasChildren(['description','timestamp']) && !data.exists()) || (" + isDirector +
  " && (newData.child('branch').val() === " + userBranch + " || newData.child('branche').val() === " + userBranch + ")))";

// Existing branch-partitioned data had a broad child read that bypassed the
// branch parent rule. Replace it with the same branch gate.
const branches = rules.branches || (rules.branches = {});
branches['$branch'] = branches['$branch'] || {};
branches['$branch']['.read'] = branchReadAccess;
branches['$branch']['.write'] = branchAccess;
branches['$branch']['students'] = branches['$branch']['students'] || {};
branches['$branch']['students']['$studentId'] = branches['$branch']['students']['$studentId'] || {};
branches['$branch']['students']['$studentId']['.read'] = branchReadAccess;
branches['$branch']['students']['$studentId']['.write'] = branchAccess;

// No nested child write may bypass the assigned branch gate.
function secureNestedBranchWrites(node) {
  if (!node || typeof node !== 'object') return;
  Object.keys(node).forEach(key => {
    if (key === '.write' && typeof node[key] === 'string' && node[key] !== branchAccess &&
        !node[key].includes('=== $branch')) {
      const prior = node[key];
      if (prior === 'auth != null') node[key] = branchAccess;
      else if (prior.startsWith('auth != null && ')) node[key] = branchAccess + ' && (' + prior.slice('auth != null && '.length) + ')';
    } else if (node[key] && typeof node[key] === 'object') {
      secureNestedBranchWrites(node[key]);
    }
  });
}
secureNestedBranchWrites(branches['$branch']);
mergeIndex(branches['$branch']['students'], ['directorBranch', 'branch', 'branche', 'studentClass', 'class', 'classe']);
branches['$branch']['expenses'] = branches['$branch']['expenses'] || {};
mergeIndex(branches['$branch']['expenses'], ['directorBranch', 'branch', 'branche']);
branches['$branch']['payments'] = branches['$branch']['payments'] || {};
['fees', 'coaching', 'transport', 'registration'].forEach(type => {
  branches['$branch']['payments'][type] = branches['$branch']['payments'][type] || {};
  mergeIndex(branches['$branch']['payments'][type], ['directorBranch', 'branch', 'branche', 'studentClass']);
});

// Lesson preparation reads: teachers keep their own teacherUid query;
// directors may query only their assigned branch.
const lessons = rules.lesson_preparations || (rules.lesson_preparations = {});
lessons['.read'] = "auth != null && ((" + isDirector +
  " && (query.orderByChild === 'branch' || query.orderByChild === 'branche' || query.orderByChild === 'directorBranch') && query.equalTo === " + userBranch +
  ") || (!" + isDirector + " && " + roleExists + " && query.orderByChild === 'teacherUid' && query.equalTo === auth.uid))";
mergeIndex(lessons, ['teacherUid', 'branch', 'branche', 'directorBranch', 'class']);
lessons['$recordId'] = lessons['$recordId'] || {};
lessons['$recordId']['.read'] = recordRead;

// Branch-aware documents and direct records.
const docs = rules.academic_documents || (rules.academic_documents = {});
docs['.read'] = queryRead;
docs['.write'] = recordWrite;
mergeIndex(docs, ['branch', 'branche', 'directorBranch', 'type', 'uploadedAt']);
docs['$documentId'] = docs['$documentId'] || {};
docs['$documentId']['.read'] = recordRead;
docs['$documentId']['.write'] = recordWrite;

// Conversations and notifications must carry the same branch as the director.
const conversations = rules.conversations || (rules.conversations = {});
conversations['$conversationId'] = conversations['$conversationId'] || {};
conversations['$conversationId']['.read'] = recordRead;
conversations['$conversationId']['.write'] = recordWrite;

const notifications = rules.notifications || (rules.notifications = {});
notifications['$notificationId'] = notifications['$notificationId'] || {};
const priorNotificationRead = notifications['$notificationId']['.read'] || 'auth != null';
notifications['$notificationId']['.read'] = "auth != null && ((!" + isDirector + " && " + roleExists +
  " && (" + priorNotificationRead.replace(/^auth != null && /, '') + ")) || (" + isDirector +
  " && (data.child('branch').val() === " + userBranch + " || data.child('branche').val() === " + userBranch +
  " || data.child('directorBranch').val() === " + userBranch + ")))";
mergeIndex(notifications, ['branch', 'branche', 'directorBranch', 'createdAt', 'teacherId', 'targetRole', 'to']);
notifications['$notificationId']['.read'] = "auth != null && ((" + isDirector +
  " && (data.child('branch').val() === " + userBranch + " || data.child('branche').val() === " + userBranch +
  " || data.child('directorBranch').val() === " + userBranch + ")) || (!" + isDirector + " && " + roleExists +
  " && (data.child('to').val() === auth.uid || data.child('teacherId').val() === auth.uid || data.child('recipientId').val() === auth.uid || " + role + " === 'admin' || (" + role + " === 'teacher' && data.child('targetRole').val() === 'teacher'))))";

// Directors may read attendance only for teachers in their own branch.
// Keep the existing role-based permissions for non-director staff.
const attendance = rules.teacher_attendance || (rules.teacher_attendance = {});
attendance['$teacherId'] = attendance['$teacherId'] || {};
const priorAttendanceRead = attendance['$teacherId']['.read'] || 'auth != null';
const priorAttendanceWrite = attendance['$teacherId']['.write'] || 'auth != null';
attendance['$teacherId']['.read'] = "auth != null && ((" + isDirector +
  " && (root.child('teachers').child($teacherId).child('branch').val() === " + userBranch +
  " || root.child('teachers').child($teacherId).child('branche').val() === " + userBranch +
  ")) || (!" + isDirector + " && " + roleExists + " && (" + priorAttendanceRead.replace(/^auth != null && /, '') + ")))";
attendance['$teacherId']['.write'] = "auth != null && ((" + isDirector +
  " && (root.child('teachers').child($teacherId).child('branch').val() === " + userBranch +
  " || root.child('teachers').child($teacherId).child('branche').val() === " + userBranch +
  ")) || (!" + isDirector + " && " + roleExists + " && (" + priorAttendanceWrite.replace(/^auth != null && /, '') + ")))";

// A director may read/update only their own director profile. Branch identity is immutable.
rules.directors = rules.directors || {};
rules.directors['$uid'] = rules.directors['$uid'] || {};
rules.directors['$uid']['.read'] = 'auth != null && auth.uid === $uid';
rules.directors['$uid']['.write'] = "auth != null && auth.uid === $uid && data.exists() && (data.child('branch').val() === " + userBranch + " || data.child('branche').val() === " + userBranch + ") && newData.exists() && (newData.child('branch').val() === " + userBranch + " || newData.child('branche').val() === " + userBranch + ") && newData.child('role').val() === data.child('role').val()";

// Keep global school-year metadata readable; it contains no branch roster or finance data.
rules.schoolSettings = rules.schoolSettings || {};
rules.schoolSettings.activeAcademicYear = rules.schoolSettings.activeAcademicYear || {};
rules.schoolSettings.activeAcademicYear['.read'] = 'auth != null';

// Branch-specific announcements: non-director users keep existing access.
if (rules.global && rules.global.announcements) {
  rules.global.announcements['.read'] = queryRead;
  rules.global.announcements['.write'] = recordWrite;
  rules.global.announcements['$announcementId'] = rules.global.announcements['$announcementId'] || {};
  rules.global.announcements['$announcementId']['.read'] = recordRead;
  rules.global.announcements['$announcementId']['.write'] = recordWrite;
}

fs.writeFileSync(file, JSON.stringify(doc, null, 2) + '\n', 'utf8');
console.log('Director branch rules applied. Collections:', [
  'users','students','teachers','secretaries','accountants','payments','expenses',
  'classes','feesConfiguration','activities','gallery','messages','reports',
  'academic_documents','lesson_preparations','conversations','notifications','teacher_attendance'
].join(', '));

const fs = require('fs');
const path = 'C:/Users/graph/Documents/directeur portaille/secretary.html';
let s = fs.readFileSync(path, 'utf8');
function replaceBetween(start, end, replacement, label) {
  const a = s.indexOf(start), b = s.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error('Cannot locate block: ' + label);
  s = s.slice(0, a) + replacement + 'nn' + s.slice(b);
}
replaceBetween(
'      function secretaryStudentMatchesClass(student, className, branchName) {',
'      async function repairSecretaryClassAliasesFromCanonical()',
String.raw`      function secretaryStudentMatchesClass(student, className, branchName) {
        const selectedValue = String(className ?? '').trim();
        const targetName = normalizeKey(selectedValue);
        if (!targetName) return false;
        const classRecords = (Array.isArray(allClassesData) && allClassesData.length) ? allClassesData : (Array.isArray(classesData) ? classesData : []);
        const matchingTargets = classRecords.filter(record => {
          const recordId = String(record.id || record.classId || '').trim();
          const recordName = normalizeKey(record.name || record.className || record.class || record.classe || '');
          return normalizeKey(recordId) === targetName || recordName === targetName;
        });
        if (!matchingTargets.length) return false;
        const targetIds = new Set(matchingTargets.flatMap(record => [record.id, record.classId].filter(Boolean).map(String)));
        const targetBranches = new Set(matchingTargets.map(record =>
          secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '')
        ).filter(Boolean));
        const requestedBranch = secretaryNormalizeBranch(branchName || '');
        const effectiveBranches = requestedBranch ? new Set([requestedBranch]) : targetBranches;
        const studentBranch = secretaryStudentBranch(student);
        const references = secretaryStudentClassReferences(student);
        return references.some(reference => {
          if (reference.explicitId) {
            return reference.records.some(record => {
              const sameId = [record.id, record.classId].some(id => id && targetIds.has(String(id)));
              if (!sameId) return false;
              const recordBranch = secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '');
              if (effectiveBranches.size && recordBranch && !effectiveBranches.has(recordBranch)) return false;
              if (studentBranch && effectiveBranches.size && !effectiveBranches.has(studentBranch)) return false;
              return true;
            });
          }
          const refName = normalizeKey(reference.value);
          const targetNames = new Set(matchingTargets.map(record =>
            normalizeKey(record.name || record.className || record.class || record.classe || '')
          ));
          if (!targetNames.has(refName)) return false;
          const sameNameTargets = classRecords.filter(record =>
            normalizeKey(record.name || record.className || record.class || record.classe || '') === refName
          );
          const branchesForName = new Set(sameNameTargets.map(record =>
            secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '')
          ).filter(Boolean));
          if (studentBranch) {
            if (effectiveBranches.size && !effectiveBranches.has(studentBranch)) return false;
            return !branchesForName.size || branchesForName.has(studentBranch);
          }
          if (branchesForName.size > 1) return false;
          if (effectiveBranches.size && branchesForName.size === 1) return effectiveBranches.has([...branchesForName][0]);
          return true;
        });
      }`,
'secretaryStudentMatchesClass'
);
replaceBetween(
'      function populateClassFilter() {',
'      function onStudentFilterBranchChange()',
String.raw`      function populateClassFilter() {
        const select = document.getElementById('classFilter');
        if (!select) return;
        const previousValue = select.value || '';
        const previousLabel = select.selectedOptions?.[0]?.dataset?.className || previousValue;
        const branchFilter = getSecretaryStudentListBranchFilter();
        const sectionFilter = getSecretaryStudentListSectionFilter();
        const lockedBranch = secretaryNormalizeBranch(
          typeof getSecretaryLockedBranch === 'function' ? getSecretaryLockedBranch() :
          (typeof selectedBranchConfig !== 'undefined' ? selectedBranchConfig : '')
        );
        let source = Array.isArray(classesData) ? classesData.slice() : [];
        if (!source.length && Array.isArray(allClassesData)) source = allClassesData.slice();
        const effectiveBranch = branchFilter || lockedBranch;
        if (effectiveBranch) source = source.filter(record =>
          secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '') === effectiveBranch
        );
        if (sectionFilter) source = source.filter(record => secretarySectionForClassRecord(record) === sectionFilter);
        const seen = new Set();
        const records = source.map(record => ({
          record,
          name: String(record.name || record.className || record.class || record.classe || '').trim(),
          id: String(record.id || record.classId || '').trim(),
          branch: secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '')
        })).filter(item => item.name).filter(item => {
          const key = item.id ? 'id:' + item.id : 'name:' + normalizeKey(item.name) + '|branch:' + item.branch;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }).sort((a,b) => a.name.localeCompare(b.name) || a.branch.localeCompare(b.branch));
        const nameCounts = new Map();
        records.forEach(item => {
          const key = normalizeKey(item.name);
          nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
        });
        let options = '<option value="">Toutes les classes</option>';
        records.forEach(item => {
          const value = item.id || item.name;
          const label = nameCounts.get(normalizeKey(item.name)) > 1 && item.branch
            ? item.name + ' — ' + formatBranchLabel(item.branch) : item.name;
          const safeValue = value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
          const safeLabel = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const safeName = item.name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
          options += '<option value="' + safeValue + '" data-class-name="' + safeName + '">' + safeLabel + '</option>';
        });
        select.innerHTML = options;
        const pending = window.__secretaryPendingClassFilter;
        let restored = false;
        if (previousValue && [...select.options].some(option => option.value === previousValue)) {
          select.value = previousValue; restored = true;
        } else if (previousLabel) {
          const match = [...select.options].find(option =>
            normalizeKey(option.dataset.className || option.textContent) === normalizeKey(previousLabel)
          );
          if (match) { select.value = match.value; restored = true; }
        }
        if (!restored && pending?.id) {
          const match = records.find(item => item.id === String(pending.id));
          if (match) { select.value = match.id || match.name; restored = true; }
        }
        if (!restored) select.value = '';
        window.__secretaryPendingClassFilter = null;
        select.disabled = records.length === 0;
        select.title = records.length ? 'Choisir une classe pour filtrer les élèves' :
          'Aucune classe disponible pour cette branche et cette année';
      }`,
'populateClassFilter'
);
const old = "        const classFilter = document.getElementById('classFilter').value;";
const neu = "        const classSelect = document.getElementById('classFilter');\\n        const classFilter = classSelect?.value || '';\\n        const selectedClassName = classSelect?.selectedOptions?.[0]?.dataset?.className || classFilter;";
if (!s.includes(old)) throw new Error('Cannot locate class selection');
s = s.replace(old, neu);
if (!s.includes('          const selected = normList(classFilter);')) throw new Error('Cannot locate registration comparison');
s = s.replace('          const selected = normList(classFilter);', '          const selected = normList(selectedClassName);');
fs.writeFileSync(path, s, 'utf8');
console.log('PATCH_OK');


      // Configuration Firebase
      const firebaseConfig = {
        apiKey: "AIzaSyApUFNELOfgIe7rWEek9GLS9EIphNW09-A",
        authDomain: "edensmart-app.firebaseapp.com",
        databaseURL: "https://edensmart-app-default-rtdb.firebaseio.com",
        projectId: "edensmart-app",
        storageBucket: "edensmart-app.firebasestorage.app",
        messagingSenderId: "1093120876724",
        appId: "1:1093120876724:web:bc37448cadd18d651c77e1",
        measurementId: "G-1FL70PZZSW"
      };

      firebase.initializeApp(firebaseConfig);
      const auth = firebase.auth();
      const database = firebase.database();
      const storage = firebase.storage();
      // NOTE: Firestore n'est pas utilisé pour les bulletins, on lit/écrit tout en Realtime Database.

      // Variables globales
      var currentLanguage = localStorage.getItem('secretaryLanguage') || 'fr';
      var ACTIVE_SCHOOL_YEAR_KEY = 'eden_active_school_year';
      let currentUser = null;
      let accountBranchConfig = '';
      let accountSectionConfig = '';
      let studentsData = [];
      // Copie intégrale des fiches Firebase avant les filtres d'affichage.
      let allStudentsData = [];
      let accountCanViewAllStudents = false;
      let _studentsListenerRef = null;
      let _studentsValueListener = null;
      let _studentsLoadGeneration = 0;
      let _studentsReconciledWithClassesUid = '';
      let teachersData = [];
      let assignmentsData = [];
      let testsData = [];
      let currentBulletinsCache = {}; // Cache for secretary bulletins {bulletinKey: bulletinData}
      let currentBulletinHistoryEntries = []; // Raw loaded bulletin entries with firebase path metadata
      let isBulkPrintInProgress = false;
      let examsData = [];
      let vacationWorksData = [];
      let booksData = [];
      let inscriptionsData = [];
      let messagesData = [];
      let activitiesData = [];
      let usersData = [];
      let filteredUsers = [];
      var currentUserId = null;
      let filteredStudents = [];
      let filteredTeachers = [];
      let filteredBooks = [];
      let classesData = [];
      // Single source of truth for classes: Firebase /classes.
      // classesData contains only classes of the active academic year.
      let allClassesData = [];
      let sectionsData = [];
      let currentClassStudents = [];
      let selectedClassName = null;
      let currentDetailTeacherId = null;
      let selectedClassStudentIds = [];
      const secretaryStudentSelection = new Set();
      let secretaryStudentBulkMode = '';
      let secretaryStudentBulkBusy = false;
      let currentSelectedTeacherForAssignment = null;
      let selectedBranchConfig = normalizeKey(localStorage.getItem('secretaryBranchConfig') || '');
      const branchConfigStorageKey = 'secretaryBranchConfig';
      const SECRETARY_BRANCHES = ['gisozi', 'kacyiru', 'kimisagara'];
      let _applyBranchConfigTimer = null;
      let _bulletinHistoryGeneration = 0;
      const BULLETIN_HISTORY_CACHE_TTL_MS = 60000;
      let _studentsSnapshotCache = { timestamp: 0, data: [] };
      const _bulletinPathSnapshotCache = new Map();

      let _studentsListenerAttached = false;
      let _classesListenerAttached = false;
      let _teachersListenerAttached = false;
      let _assignmentsListenerAttached = false;
      let _testsListenerAttached = false;
      let _examsListenerAttached = false;
      let _vacationWorksListenerAttached = false;
      let _booksListenerAttached = false;
      let _inscriptionsListenerAttached = false;
      let _messagesListenerAttached = false;
      let _activitiesListenerAttached = false;
      let _usersListenerAttached = false;

      function detachAllListeners() {
        if (!database) return;
        if (_studentsListenerAttached) { database.ref('students').off(); _studentsListenerAttached = false; }
        if (_classesListenerAttached) { database.ref('classes').off(); _classesListenerAttached = false; }
        if (_teachersListenerAttached) { database.ref('users').off(); _teachersListenerAttached = false; }
        if (_assignmentsListenerAttached) { database.ref('assignments').off(); _assignmentsListenerAttached = false; }
        if (_testsListenerAttached) { database.ref('tests').off(); _testsListenerAttached = false; }
        if (_examsListenerAttached) { database.ref('exams').off(); _examsListenerAttached = false; }
        if (_vacationWorksListenerAttached) { database.ref('vacationWorks').off(); _vacationWorksListenerAttached = false; }
        if (_booksListenerAttached) { database.ref('books').off(); _booksListenerAttached = false; }
        if (_inscriptionsListenerAttached) { database.ref('inscriptions-scolaires').off(); _inscriptionsListenerAttached = false; }
        if (_messagesListenerAttached) { database.ref('messages').off(); _messagesListenerAttached = false; }
        if (_activitiesListenerAttached) { database.ref('activities').off(); _activitiesListenerAttached = false; }
        if (_usersListenerAttached) { database.ref('users').off(); _usersListenerAttached = false; }
      }

      // Variables pour l'importation des fichiers
      let importedStudentsData = [];
      let filteredImportedStudents = [];

      // Les classes doivent maintenant être chargées depuis /classes dans Firebase.
      // ALL_CLASSES n'est plus utilisé en production.
      let reportsData = {};
      let teacherIdMigrationDone = false;

      let currentLang = 'fr';

      // En mode "SESSION", on évite qu'une autre connexion déconnecte l'utilisateur de cet onglet
      auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).then(() => {
        auth.onAuthStateChanged((user) => {
          if (user) {
            currentUser = user;
            document.getElementById('currentUser').textContent = user.email || 'Secrétaire';
            loadSecretaryAccountBranch().then(() => loadActiveSecretarySchoolYear()).then(() => loadAllData());
            loadMessages();
            loadActivities();
            loadUsers();
            renderUsers();
            setTimeout(() => { populateEnrolledBranchFilter(); renderEnrolledStudents(); }, 250);
          } else {
            window.location.href = 'Auth.html';
          }
        });
      }).catch((err) => {
        console.warn('setPersistence(Session) impossible, fallback local:', err);
        auth.onAuthStateChanged((user) => {
          if (user) {
            currentUser = user;
            document.getElementById('currentUser').textContent = user.email || 'Secrétaire';
            loadSecretaryAccountBranch().then(() => loadActiveSecretarySchoolYear()).then(() => loadAllData());
            loadMessages();
            loadActivities();
            loadUsers();
            renderUsers();
            setTimeout(() => { populateEnrolledBranchFilter(); renderEnrolledStudents(); }, 250);
          } else {
            window.location.href = 'Auth.html';
          }
        });
      });

      // Chargement des données
      function loadAllData() {
        // Les élèves sont chargés une seule fois après réception des classes Firebase,
        // pour éviter de traiter toute la base des élèves deux fois au démarrage.
        loadAssignments();
        loadTests();
        loadExams();
        loadVacationWorks();
        loadBooks();
        loadInscriptions();
        loadClasses();
        loadSections();
        loadTeachersFromUsers();
        initializeSecretaryBranchFilter();
      }

      function loadSections() {
        if (!database || window.__secretarySectionsListenerAttached) return;
        window.__secretarySectionsListenerAttached = true;
        database.ref('sections').on('value', (snapshot) => {
          sectionsData = [];
          snapshot.forEach(child => {
            sectionsData.push({ id: child.key, ...child.val() });
          });
          console.log('sections loaded', sectionsData.length);
          // refresh section radio group if visible
          const currentBranch = document.querySelector('input[name="branche"]:checked')?.value;
          if (currentBranch) handleSecretaryBranchSelection(currentBranch);
        });
      }

      // ═══ INITIALISATION FILTRE BRANCHE SECRÉTAIRE ═══
      async function loadSecretaryAccountBranch() {
        try {
          if (!currentUser?.uid || !database) {
            accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=secretaryNormalizeBranch(localStorage.getItem(branchConfigStorageKey)||''); enforceSecretaryBranchLock(); return;
          }
          const snap=await database.ref('users/'+currentUser.uid).once('value');
          const u=snap.val()||{};
          // Use the authenticated account's own branch; never inherit another account's browser selection.
          accountSectionConfig=secretaryNormalizeStudentSection(u.section||u.sectionName||u.schoolSection||u.branchSection||u.branch||u.branche||'');
          accountBranchConfig=secretaryNormalizeBranch(u.branchConfig||u.branch||u.branche||u.branchName||u.schoolBranch||u.school_branch||'');
          selectedBranchConfig=accountBranchConfig;
          if(accountBranchConfig) localStorage.setItem(branchConfigStorageKey,accountBranchConfig);
          else localStorage.removeItem(branchConfigStorageKey);
          enforceSecretaryBranchLock();
        } catch(e) { console.warn('Cannot load account branch:',e); accountBranchConfig=''; accountSectionConfig=''; selectedBranchConfig=''; localStorage.removeItem(branchConfigStorageKey); }
      }

      function getSecretaryLockedBranch() { return accountCanViewAllStudents ? '' : secretaryNormalizeBranch(accountBranchConfig || selectedBranchConfig || ''); }
      function getSecretaryLockedStudentSection() { return accountCanViewAllStudents ? '' : secretaryNormalizeStudentSection(accountSectionConfig || ''); }
      function secretaryRoleCanViewAllStudents(role) {
        const normalizedRole = String(role || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        return ['director', 'directrice', 'admin', 'administrator', 'schooladmin', 'schooladministrator', 'headteacher', 'headmistress', 'dos']
          .includes(normalizedRole);
      }
      function secretaryRoleIsBranchScoped(role) {
        const normalizedRole = String(role || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        return normalizedRole.includes('secretary') || normalizedRole.includes('secretaire') || normalizedRole.includes('secretariat');
      }
      function enforceSecretaryBranchLock() {
        const branch=getSecretaryLockedBranch();
        const ids=['profileBranchConfig','branchFilter','classStudentsBranchFilter','studentBranch','teacherBranch','classBranch','uploadPhotoBranche','uploadPhotoBrancheLinkMode','uploadVideoBrancheLinkMode'];
        ids.forEach(id=>{ const el=document.getElementById(id); if(!el||!branch)return; if(el.tagName==='SELECT'){ const opt=[...el.options].find(o=>normalizeKey(o.value)===branch); if(opt)el.value=opt.value; el.disabled=true; } else if(el.tagName==='INPUT'){el.value=branch;el.disabled=true;} });
        document.querySelectorAll('input[name="branche"]').forEach(r=>{if(branch){r.checked=normalizeKey(r.value)===branch;r.disabled=true;}});
      }

      function isStudentPendingDeliberationAssignment(student) {
        if(!student)return false;
        const status=String(student.promotionStatus||student.deliberationStatus||'').trim().toUpperCase();
        if(status==='ASSIGNED_NEW_STUDENT'||status==='PROMOTED')return false;
        if(status==='WAITING_CLASS_ASSIGNMENT')return true;
        if(student.isNewStudent===true||student.newStudent===true)return true;
        const cls=getSecretaryStudentClass(student);
        return !cls;
      }

      function initializeSecretaryBranchFilter() {
        console.log('🔀 Initializing secretary branch filter...');
        console.log('   selectedBranchConfig:', selectedBranchConfig);

        // Rebuild bulletin class filter using secretary branch configuration
        if (typeof onHistoryBranchChange === 'function') {
          onHistoryBranchChange();
        }
        
        // Le verrou de branche est réservé aux comptes réellement affectés à une branche.
        // Pour un directeur/administrateur, le filtre doit rester libre et pouvoir afficher tout.
        applyBranchConfig();
      }

      function secretaryStudentClassReferences(student) {
        const classRecords = (Array.isArray(allClassesData) && allClassesData.length)
          ? allClassesData
          : (Array.isArray(classesData) ? classesData : []);
        const values = [];
        const add = value => {
          if (Array.isArray(value)) { value.forEach(add); return; }
          if (value && typeof value === 'object') {
            ['name','className','class','classe','id','classId'].forEach(key => add(value[key]));
            return;
          }
          String(value ?? '').split(',').map(part => part.trim()).filter(Boolean).forEach(part => {
            if (!values.some(existing => normalizeKey(existing) === normalizeKey(part))) values.push(part);
          });
        };

        // Une fiche élève ne doit appartenir qu'à UNE classe active.
        // Les anciens fichiers peuvent conserver une ancienne classe dans className,
        // classroom, assignedClass ou classId après une promotion. Ne jamais additionner
        // ces alias historiques quand un champ canonique est renseigné.
        function addToList(value, target) {
          if (Array.isArray(value)) { value.forEach(item => addToList(item, target)); return; }
          if (value && typeof value === 'object') {
            ['name','className','class','classe','id','classId'].forEach(key => addToList(value[key], target));
            return;
          }
          String(value ?? '').split(',').map(part => part.trim()).filter(Boolean).forEach(part => {
            if (!target.some(existing => normalizeKey(existing) === normalizeKey(part))) target.push(part);
          });
        }
        // Le champ canonique "class" est prioritaire; ne fusionner les alias que si vide.
        const canonicalSource = student?.class || student?.classe || student?.classes;
        if (canonicalSource !== undefined && canonicalSource !== null && String(canonicalSource).trim() !== '') {
          addToList(canonicalSource, values);
        } else {
          ['className','class_name','classroom','assignedClass','assignedClasses','classAssigned','classeAffectee','classeAffectée','classeDemandee']
            .forEach(key => add(student?.[key]));
          if (!values.length) {
            ['classId','classID','classeId','classeID'].forEach(key => add(student?.[key]));
          }
        }

        return values.map(value => {
          const byId = classRecords.filter(record =>
            [record.id,record.classId].some(id => id && normalizeKey(id) === normalizeKey(value))
          );
          const records = byId.length ? byId : classRecords.filter(record =>
            normalizeKey(record.name || record.className || record.class || record.classe || '') === normalizeKey(value)
          );
          return { value, records, explicitId: byId.length > 0 };
        });
      }

      // Écrit tous les alias de classe à partir d'une source canonique.
      // Utiliser ce helper dans chaque flux qui change l'affectation d'un élève.
      function secretaryAddCanonicalClassUpdates(updates, studentId, className, branchName, schoolYear) {
        const sid = String(studentId || '').trim();
        const name = String(className || '').trim();
        if (!sid || !name) throw new Error('Identifiant élève et classe obligatoires pour synchroniser l’affectation.');
        const branch = secretaryNormalizeBranch(branchName || '');
        const records = (Array.isArray(classesData) ? classesData : []).concat(
          (Array.isArray(allClassesData) ? allClassesData : []).filter(x => !(classesData || []).some(c => c.id === x.id))
        );
        const target = records.find(record =>
          normalizeKey(record.name || record.className || record.class || record.classe || '') === normalizeKey(name) &&
          (!branch || secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '') === branch)
        );
        const classId = target ? (target.id || target.classId || name) : name;
        [
          'class','classe','classes','className','class_name','classroom','classAssigned','assignedClass',
          'assignedClasses','classeAffectee','classeAffectée','classeDemandee'
        ].forEach(field => {
          updates['students/' + sid + '/' + field] =
            (field === 'classes' || field === 'assignedClasses') ? [name] : name;
        });
        ['classId','classID','classeId','classeID'].forEach(field => {
          updates['students/' + sid + '/' + field] = classId;
        });
        if (branch) {
          ['branch','branche','branchName','schoolBranch'].forEach(field => {
            updates['students/' + sid + '/' + field] = branch;
          });
        }
        if (schoolYear) {
          ['academicYear','anneeAcademique','schoolYear','year'].forEach(field => {
            updates['students/' + sid + '/' + field] = schoolYear;
          });
        }
        updates['students/' + sid + '/updatedAt'] = new Date().toISOString();
      }

      function secretaryNormalizeStudentSection(value) {
        const token = normalizeKey(value).replace(/[_-]+/g, ' ');
        if (/\b(creche|crèche|nursery)\b/.test(token)) return 'creche';
        if (/\b(maternelle|preschool|kindergarten)\b/.test(token)) return 'maternelle';
        if (/\b(primaire|primary|elementary)\b/.test(token)) return 'primaire';
        return '';
      }

      function secretarySectionForClassRecord(record) {
        const section = secretaryNormalizeStudentSection(
          record?.level || record?.levelName || record?.section || record?.sectionName || record?.schoolSection || record?.branch || record?.branche || ''
        );
        if (section) return section;
        const className = String(record?.name || record?.className || record?.class || record?.classe || '').trim();
        if (/^N\d/i.test(className)) return 'maternelle';
        if (/^P\d/i.test(className)) return 'primaire';
        return '';
      }

      function secretarySectionForStudent(student) {
        const sectionRecords = Array.isArray(sectionsData) ? sectionsData : [];
        const classReferences = secretaryStudentClassReferences(student);
        const classRecords = classReferences.flatMap(reference => reference.records);
        const rawSection = student?.section || student?.sectionName || student?.schoolSection || student?.niveauScolaire || '';
        const matchingSection = sectionRecords.find(section =>
          [section.id, section.name, section.section, section.sectionName]
            .some(value => value && normalizeKey(value) === normalizeKey(rawSection))
        );
        const candidates = [
          rawSection,
          matchingSection?.name,
          matchingSection?.section,
          matchingSection?.sectionName,
          student?.branch,
          student?.branche,
          student?.branchName,
          student?.schoolBranch
        ];
        for (const value of candidates) {
          const section = secretaryNormalizeStudentSection(value);
          if (section) return section;
        }

        for (const record of classRecords) {
          const section = secretarySectionForClassRecord(record);
          if (section) return section;
        }
        return '';
      }

      function secretaryStudentBranch(student) {
        const classRecords = (Array.isArray(allClassesData) && allClassesData.length)
          ? allClassesData
          : (Array.isArray(classesData) ? classesData : []);
        const rawBranch = student?.branch || student?.branche || student?.branchName ||
          student?.schoolBranch || student?.school_branch || student?.branchId || '';
        const rawKey = normalizeKey(rawBranch);
        const knownBranch = secretaryNormalizeBranch(rawBranch);

        // Certains anciens dossiers stockent par erreur le nom ou l'ID de la classe
        // dans le champ branch. Ne pas traiter "N1A" ou un ID de classe comme une branche.
        const branchAliases = new Set(['kacyiru', 'gisozi', 'kimisagara']);
        if (rawBranch && branchAliases.has(knownBranch)) return knownBranch;

        if (rawBranch) {
          const sectionRecord = (Array.isArray(sectionsData) ? sectionsData : []).find(record =>
            [record.id, record.name, record.section, record.sectionName]
              .some(value => value && normalizeKey(value) === rawKey)
          );
          const sectionBranch = sectionRecord?.branch || sectionRecord?.branche || sectionRecord?.branchName || sectionRecord?.schoolBranch;
          if (sectionBranch) return secretaryNormalizeBranch(sectionBranch);

          // Résoudre le champ branch contre l'ID ET le nom de la classe.
          const classRecord = classRecords.find(record =>
            [record.id, record.classId, record.name, record.className, record.class, record.classe]
              .some(value => value && normalizeKey(value) === rawKey)
          );
          const classBranch = classRecord?.branch || classRecord?.branche || classRecord?.branchName || classRecord?.schoolBranch;
          if (classBranch) return secretaryNormalizeBranch(classBranch);
        }

        const references = secretaryStudentClassReferences(student);
        const explicitBranches = new Set();
        references.filter(reference => reference.explicitId).forEach(reference => reference.records.forEach(record => {
          const branch = secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '');
          if (branch) explicitBranches.add(branch);
        }));
        if (explicitBranches.size === 1) return [...explicitBranches][0];
        if (explicitBranches.size > 1) return '';

        const branches = new Set();
        references.forEach(reference => reference.records.forEach(record => {
          const branch = secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '');
          if (branch) branches.add(branch);
        }));
        if (branches.size === 1) return [...branches][0];
        if (branches.size > 1) return '';

        // Dernier recours : garder une vraie valeur de branche explicite inconnue
        // (ex. une nouvelle branche), mais ne jamais retourner un nom de classe connu.
        if (rawBranch) {
          const isClassValue = classRecords.some(record =>
            [record.id, record.classId, record.name, record.className, record.class, record.classe]
              .some(value => value && normalizeKey(value) === rawKey)
          );
          if (!isClassValue) return knownBranch;
        }
        return '';
      }

      function secretaryStudentClassNames(student) {
        const names = [];
        secretaryStudentClassReferences(student).forEach(reference => {
          const name = reference.records[0]
            ? (reference.records[0].name || reference.records[0].className || reference.records[0].class || reference.records[0].classe || reference.value)
            : reference.value;
          if (!names.some(existing => normalizeKey(existing) === normalizeKey(name))) names.push(String(name).trim());
        });
        return names.filter(Boolean);
      }

      function secretaryStudentMatchesClass(student, className, branchName) {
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
      }

      async function repairSecretaryClassAliasesFromCanonical() {
        if (!database) return showNotification('Firebase n’est pas initialisé.', 'danger');
        if (!confirm(
          'CORRIGER LES ALIAS DE CLASSE CONTRADICTOIRES ?\n\n' +
          'Le système utilisera le champ canonique « class » (ou, s’il est vide, « classe/classes ») uniquement pour les fiches de l’année active ou sans année. ' +
          'Il synchronisera className, classroom, assignedClass, classId, la branche et les champs d’année active. ' +
          'Aucun élève ne sera supprimé et aucune inscription historique ne sera modifiée. Les fiches ambiguës seront ignorées.\n\nContinuer ?'
        )) return;
        try {
          const [studentsSnapshot, classesSnapshot] = await Promise.all([
            database.ref('students').once('value'),
            database.ref('classes').once('value')
          ]);
          const allStudents = [];
          studentsSnapshot.forEach(child => allStudents.push({ id: child.key, ...(child.val() || {}) }));
          const classRecords = [];
          classesSnapshot.forEach(child => classRecords.push({ id: child.key, ...(child.val() || {}) }));
          const activeYear = normalizeSecretarySchoolYear(getActiveSecretarySchoolYear());
          const classNameFor = value => {
            if (value === undefined || value === null || value === '') return '';
            if (Array.isArray(value)) return value.map(classNameFor).filter(Boolean).join(', ');
            if (typeof value === 'object') return classNameFor(value.name || value.className || value.class || value.classe || value.id || value.classId || '');
            const raw = String(value).trim();
            const byId = classRecords.find(c => [c.id, c.classId].some(id => id && normalizeKey(id) === normalizeKey(raw)));
            if (byId) return String(byId.name || byId.className || byId.class || byId.classe || raw).trim();
            const byName = classRecords.find(c => normalizeKey(c.name || c.className || c.class || c.classe || '') === normalizeKey(raw));
            return byName ? String(byName.name || byName.className || byName.class || byName.classe || raw).trim() : raw;
          };
          const aliasFields = ['class','classe','classes','className','class_name','classroom','classAssigned','assignedClass','assignedClasses','classeAffectee','classeAffectée','classeDemandee','classId','classID','classeId','classeID'];
          const updates = {};
          const repairedIds = new Set();
          let skippedAmbiguous = 0;
          allStudents.forEach(student => {
            const year = normalizeSecretarySchoolYear(student.academicYear || student.anneeAcademique || student.schoolYear || student.year || '');
            const canonicalRaw = student.class || student.classe || student.classes || '';
            const canonicalName = classNameFor(canonicalRaw);
            if (!canonicalName || canonicalName.includes(',')) { skippedAmbiguous++; return; }
            const branch = secretaryNormalizeBranch(student.branch || student.branche || student.branchName || student.schoolBranch || '');
            let candidates = classRecords.filter(c =>
              normalizeKey(c.name || c.className || c.class || c.classe || '') === normalizeKey(canonicalName)
            );
            const activeYearCandidates = candidates.filter(c =>
              normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '') === activeYear
            );
            candidates = activeYearCandidates.length ? activeYearCandidates : candidates.filter(c =>
              !normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '')
            );
            // Utiliser la branche comme désambiguïsation si elle correspond à une classe.
            // Si elle ne correspond à aucune classe de ce nom, une classe unique permet de
            // corriger la branche périmée; plusieurs candidates restent ignorées par sécurité.
            const branchCandidates = candidates.filter(c =>
              branch && secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || '') === branch
            );
            if (branchCandidates.length) candidates = branchCandidates;
            if (candidates.length !== 1) { skippedAmbiguous++; return; }
            const aliasNames = [...new Set(aliasFields.map(field => classNameFor(student[field])).filter(Boolean).map(normalizeKey))];
            const aliasMismatch = aliasNames.some(name => name !== normalizeKey(canonicalName));
            const target = candidates[0];
            const targetBranch = secretaryNormalizeBranch(target.branch || target.branche || target.branchName || target.schoolBranch || '');
            const branchMismatch = !!targetBranch && branch !== targetBranch;
            const targetYear = normalizeSecretarySchoolYear(target.academicYear || target.anneeAcademique || target.schoolYear || target.year || '');
            const legacyPromotionYearMismatch = !!year && year !== activeYear &&
              String(student.promotionStatus || '').toUpperCase() === 'PROMOTED' &&
              normalizeSecretarySchoolYear(student.lastPromotion?.year || '') === year &&
              (!targetYear || targetYear === activeYear);
            // Les autres dossiers d'anciennes années sont conservés. On ne répare l'année
            // d'une promotion historique que si lastPromotion confirme l'année source et que
            // la classe de destination existe bien dans l'année active.
            if (year && year !== activeYear && !legacyPromotionYearMismatch) return;
            const yearMissing = !year;
            if (!aliasMismatch && !branchMismatch && !yearMissing && !legacyPromotionYearMismatch) return;
            const canonicalClassId = target.id || target.classId || canonicalName;
            aliasFields.forEach(field => {
              const value = (field === 'classes' || field === 'assignedClasses') ? [canonicalName] :
                (['classId','classID','classeId','classeID'].includes(field) ? canonicalClassId : canonicalName);
              updates['students/' + student.id + '/' + field] = value;
            });
            if (targetBranch) {
              ['branch','branche','branchName','schoolBranch'].forEach(field => {
                updates['students/' + student.id + '/' + field] = targetBranch;
              });
            }
            ['academicYear','anneeAcademique','schoolYear','year'].forEach(field => {
              updates['students/' + student.id + '/' + field] = activeYear;
            });
            updates['students/' + student.id + '/updatedAt'] = new Date().toISOString();
            repairedIds.add(student.id);
          });
          if (!repairedIds.size) {
            showNotification('Aucun alias contradictoire corrigible trouvé. ' + skippedAmbiguous + ' fiche(s) ambiguë(s) ont été ignorées sans modification.', 'info', 7000);
            return;
          }
          // Sauvegarder les fiches exactes avant la réparation; si la sauvegarde échoue,
          // aucune modification de données n'est effectuée.
          const backupRef = database.ref('secretaryDataIntegrityBackups/' + activeYear).push();
          const beforeStudents = {};
          allStudents.filter(student => repairedIds.has(student.id)).forEach(student => {
            beforeStudents[student.id] = student;
          });
          await backupRef.set({
            createdAt: new Date().toISOString(),
            createdBy: currentUser?.email || currentUser?.uid || '',
            activeYear,
            reason: 'BACKUP_BEFORE_CLASS_ALIAS_REPAIR',
            studentCount: repairedIds.size,
            students: beforeStudents
          });
          await database.ref().update(updates);
          showNotification(repairedIds.size + ' fiche(s) réparée(s). Sauvegarde de sécurité : ' + backupRef.key + '. ' + skippedAmbiguous + ' fiche(s) ambiguë(s) laissée(s) intacte(s). Relance de l’audit…', 'success', 8000);
          const auditModal = document.getElementById('secretaryClassIntegrityAuditModal');
          if (auditModal) bootstrap.Modal.getInstance(auditModal)?.hide();
          auditModal?.remove();
          document.body.classList.remove('modal-open');
          document.querySelectorAll('.modal-backdrop').forEach(backdrop => backdrop.remove());
          await runSecretaryClassIntegrityAudit();
        } catch (error) {
          console.error('repairSecretaryClassAliasesFromCanonical', error);
          showNotification('Échec de la correction des alias : ' + (error.message || error), 'danger');
        }
      }

      async function runSecretaryClassIntegrityAudit(button) {
        if (!database) {
          showNotification('Firebase n’est pas initialisé.', 'danger');
          return;
        }
        const originalText = button?.innerHTML;
        if (button) { button.disabled = true; button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Audit en cours…'; }
        try {
          const [studentsSnapshot, classesSnapshot, enrollmentsSnapshot] = await Promise.all([
            database.ref('students').once('value'),
            database.ref('classes').once('value'),
            database.ref('inscriptions-scolaires').once('value')
          ]);
          const classRecords = [];
          classesSnapshot.forEach(child => classRecords.push({ id: child.key, ...(child.val() || {}) }));
          const students = [];
          studentsSnapshot.forEach(child => students.push({ id: child.key, ...(child.val() || {}) }));
          const enrollments = [];
          enrollmentsSnapshot.forEach(child => enrollments.push({ id: child.key, ...(child.val() || {}) }));
          const activeYear = normalizeSecretarySchoolYear(getActiveSecretarySchoolYear());
          const branchScope = secretaryNormalizeBranch(accountBranchConfig || '');
          const classNameFor = value => {
            if (value === undefined || value === null || value === '') return '';
            if (Array.isArray(value)) return value.map(classNameFor).filter(Boolean).join(', ');
            if (typeof value === 'object') return classNameFor(value.name || value.className || value.class || value.classe || value.id || value.classId || '');
            const raw = String(value).trim();
            const byId = classRecords.find(c => [c.id, c.classId].some(id => id && normalizeKey(id) === normalizeKey(raw)));
            if (byId) return String(byId.name || byId.className || byId.class || byId.classe || raw).trim();
            const byName = classRecords.find(c => normalizeKey(c.name || c.className || c.class || c.classe || '') === normalizeKey(raw));
            return byName ? String(byName.name || byName.className || byName.class || byName.classe || raw).trim() : raw;
          };
          const yearOf = s => normalizeSecretarySchoolYear(s.academicYear || s.anneeAcademique || s.schoolYear || s.year || '');
          const branchOf = s => {
            const raw = secretaryNormalizeBranch(s.branch || s.branche || s.branchName || s.schoolBranch || '');
            if (raw) return raw;
            const canonical = classNameFor(s.class || s.classe || s.classes || '');
            let matchingRecords = classRecords.filter(c =>
              normalizeKey(c.name || c.className || c.class || c.classe || '') === normalizeKey(canonical) &&
              (!yearOf(s) || !normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '') ||
                normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '') === yearOf(s))
            );
            const yearMatches = matchingRecords.filter(c =>
              normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '') === (yearOf(s) || activeYear)
            );
            matchingRecords = yearMatches.length ? yearMatches : matchingRecords.filter(c =>
              !normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '')
            );
            return matchingRecords.length === 1
              ? secretaryNormalizeBranch(matchingRecords[0].branch || matchingRecords[0].branche || matchingRecords[0].branchName || matchingRecords[0].schoolBranch || '')
              : '';
          };
          const classAliasFields = ['class','classe','classes','className','class_name','classroom','classAssigned','assignedClass','assignedClasses','classeAffectee','classeAffectée','classeDemandee','classId','classID','classeId','classeID'];
          const rows = [];
          const branchCounts = new Map();
          const classCounts = new Map();
          let noYear = 0, otherYear = 0, noBranch = 0, noClass = 0;
          let activeYearCount = 0, branchVisibleCount = 0;
          students.forEach(s => {
            const year = yearOf(s);
            const branch = branchOf(s);
            const canonical = classNameFor(s.class || s.classe || s.classes || '');
            const aliasValues = classAliasFields.map(field => ({ field, value: classNameFor(s[field]) }))
              .filter(x => x.value);
            const distinctAliases = [...new Map(aliasValues.map(x => [normalizeKey(x.value), x.value])).values()];
            const canonicalKey = normalizeKey(canonical);
            const stale = distinctAliases.filter(value => normalizeKey(value) !== canonicalKey);
            const active = !year || year === activeYear;
            if (!year) noYear++;
            if (year && year !== activeYear) otherYear++;
            if (active) {
              activeYearCount++;
              if (!branch) noBranch++;
              if (!canonical) noClass++;
              const bKey = branch || 'BRANCHE NON RENSEIGNÉE';
              branchCounts.set(bKey, (branchCounts.get(bKey) || 0) + 1);
              if (branchScope ? branch === branchScope : true) branchVisibleCount++;
              if (canonical) {
                const key = (branch || 'SANS BRANCHE') + '|' + canonical;
                classCounts.set(key, (classCounts.get(key) || 0) + 1);
              }
            }
            let canonicalRecords = classRecords.filter(c =>
              normalizeKey(c.name || c.className || c.class || c.classe || '') === canonicalKey
            );
            const activeCanonicalRecords = canonicalRecords.filter(c =>
              normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '') === activeYear
            );
            canonicalRecords = activeCanonicalRecords.length ? activeCanonicalRecords : canonicalRecords.filter(c =>
              !normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '')
            );
            const branchMatches = canonicalRecords.filter(c =>
              branch && secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || '') === branch
            );
            if (branchMatches.length) canonicalRecords = branchMatches;
            const canonicalRecord = canonicalRecords.length === 1 ? canonicalRecords[0] : null;
            const canonicalBranch = canonicalRecord ? secretaryNormalizeBranch(canonicalRecord.branch || canonicalRecord.branche || canonicalRecord.branchName || '') : '';
            const issues = [];
            if (stale.length > 0) issues.push('Alias de classe contradictoires');
            if (!canonical) issues.push('Classe manquante');
            else if (!canonicalRecord) issues.push('Classe absente de /classes');
            if (!branch) issues.push('Branche manquante');
            if (branch && canonicalBranch && branch !== canonicalBranch) issues.push('Branche différente de celle de la classe');
            if (year && year !== activeYear) issues.push('Année différente de l’année active');
            if (issues.length) rows.push({
              id: s.id, name: s.name || [s.firstName || s.prenom || '', s.lastName || s.nom || ''].join(' ').trim() || '(sans nom)',
              canonical: canonical || '—', aliases: distinctAliases.join(' / ') || '—',
              branch: branch || '—', year: year || 'Non renseignée', issues: issues.join('; ')
            });
          });
          const enrollmentKeys = new Map();
          let activeEnrollments = 0, unlinkedEnrollments = 0, duplicateEnrollmentPairs = 0;
          const studentIds = new Set(students.map(s => String(s.id)));
          enrollments.forEach(e => {
            const sid = String(e.studentId || e.studentUid || e.student_id || e.eleveId || e.eleve_id || '').trim();
            const ey = normalizeSecretarySchoolYear(e.academicYear || e.anneeAcademique || e.schoolYear || e.anneeScolaire || e.year || e.annee || '');
            if (ey && ey !== activeYear) return;
            activeEnrollments++;
            if (!sid || !studentIds.has(sid)) unlinkedEnrollments++;
            if (sid) {
              const key = sid + '|' + (ey || activeYear);
              enrollmentKeys.set(key, (enrollmentKeys.get(key) || 0) + 1);
            }
          });
          enrollmentKeys.forEach(count => { if (count > 1) duplicateEnrollmentPairs += count - 1; });
          const esc = value => String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
          const sortedBranches = [...branchCounts.entries()].sort((a,b) => a[0].localeCompare(b[0], 'fr'));
          const sortedClasses = [...classCounts.entries()].sort((a,b) => a[0].localeCompare(b[0], 'fr'));
          const issueRows = rows.slice().sort((a,b) => a.name.localeCompare(b.name, 'fr')).slice(0, 150);
          document.getElementById('secretaryClassIntegrityAuditModal')?.remove();
          const tableRows = issueRows.map(r => '<tr><td><strong>' + esc(r.name) + '</strong><br><small class="text-muted">' + esc(r.id) + '</small></td><td>' + esc(r.canonical) + '</td><td>' + esc(r.aliases) + '</td><td>' + esc(r.branch) + '</td><td>' + esc(r.year) + '</td><td><span class="text-danger">' + esc(r.issues) + '</span></td></tr>').join('');
          const html = '<div class="modal fade" id="secretaryClassIntegrityAuditModal" tabindex="-1"><div class="modal-dialog modal-xl modal-dialog-scrollable"><div class="modal-content">' +
            '<div class="modal-header bg-primary text-white"><div><h5 class="modal-title"><i class="bi bi-shield-check me-2"></i>Audit d’intégrité — élèves, classes et inscriptions</h5><small>Lecture seule : aucune donnée Firebase n’a été modifiée.</small></div><button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div>' +
            '<div class="modal-body"><div class="row g-2 mb-3">' +
            '<div class="col-md-3"><div class="border rounded p-2"><small>Fiches dans /students</small><h4>' + students.length + '</h4></div></div>' +
            '<div class="col-md-3"><div class="border rounded p-2"><small>Année active (' + esc(activeYear) + ')</small><h4>' + activeYearCount + '</h4><small>dont sans année : ' + noYear + '</small></div></div>' +
            '<div class="col-md-3"><div class="border rounded p-2"><small>Visibles selon branche du compte</small><h4>' + branchVisibleCount + '</h4><small>Portée : ' + esc(branchScope || 'toutes les branches') + '</small></div></div>' +
            '<div class="col-md-3"><div class="border rounded p-2"><small>Fiches avec alertes</small><h4 class="' + (rows.length ? 'text-danger' : 'text-success') + '">' + rows.length + '</h4></div></div></div>' +
            '<div class="alert alert-warning"><strong>Filtrage effectif :</strong> ' + students.length + ' fiches au total; ' + otherYear + ' hors année active; ' + noBranch + ' sans branche parmi les fiches actives; ' + noClass + ' sans classe; ' + activeEnrollments + ' inscriptions pour l’année active/sans année, dont ' + unlinkedEnrollments + ' non liées à une fiche et ' + duplicateEnrollmentPairs + ' inscriptions surnuméraires pour un même élève/année.</div>' +
            '<h6>Effectifs par branche (année active ou sans année)</h6><div class="table-responsive mb-3"><table class="table table-sm"><thead><tr><th>Branche</th><th>Fiches</th></tr></thead><tbody>' + sortedBranches.map(x => '<tr><td>' + esc(x[0]) + '</td><td>' + x[1] + '</td></tr>').join('') + '</tbody></table></div>' +
            '<h6>Effectifs par classe canonique</h6><div class="table-responsive mb-3" style="max-height:220px;overflow:auto"><table class="table table-sm"><thead><tr><th>Branche | Classe</th><th>Fiches</th></tr></thead><tbody>' + sortedClasses.map(x => '<tr><td>' + esc(x[0].replace('|',' | ')) + '</td><td>' + x[1] + '</td></tr>').join('') + '</tbody></table></div>' +
            '<h6>Alertes de données (maximum 150 affichées)</h6><div class="table-responsive"><table class="table table-sm table-hover"><thead><tr><th>Élève / ID</th><th>Classe canonique</th><th>Alias trouvés</th><th>Branche</th><th>Année</th><th>Problème</th></tr></thead><tbody>' + (tableRows || '<tr><td colspan="6" class="text-success">Aucune anomalie détectée dans les champs contrôlés.</td></tr>') + '</tbody></table></div>' +
            (rows.length > 150 ? '<div class="small text-muted">Affichage limité aux 150 premières alertes; le nombre total est ' + rows.length + '.</div>' : '') +
            '</div><div class="modal-footer"><button type="button" class="btn btn-outline-warning" onclick="repairSecretaryClassAliasesFromCanonical()"><i class="bi bi-wrench-adjustable-circle me-1"></i> Corriger les alias sûrs</button><button class="btn btn-secondary" data-bs-dismiss="modal">Fermer</button></div></div></div></div>';
          document.body.insertAdjacentHTML('beforeend', html);
          bootstrap.Modal.getOrCreateInstance(document.getElementById('secretaryClassIntegrityAuditModal')).show();
          console.info('[AUDIT CLASSES/EFFECTIFS]', { total: students.length, activeYear, activeYearCount, otherYear, noYear, noBranch, noClass, branchScope, branchVisibleCount, enrollmentCount: activeEnrollments, unlinkedEnrollments, duplicateEnrollmentPairs, alerts: rows });
        } catch (error) {
          console.error('runSecretaryClassIntegrityAudit', error);
          showNotification('Échec de l’audit : ' + (error.message || error), 'danger');
        } finally {
          if (button) { button.disabled = false; button.innerHTML = originalText || '<i class="bi bi-shield-check me-1"></i> Audit classes/effectifs'; }
        }
      }

      function loadStudents(currentUID) {
        // Remove previous listeners so stale callbacks cannot overwrite another account's state.
        if (_studentsListenerRef && _studentsValueListener) _studentsListenerRef.off('value', _studentsValueListener);
        const loadGeneration = ++_studentsLoadGeneration;
        const studentsRef = database.ref('students');
        const studentsListener = (snapshot) => {
          if (loadGeneration !== _studentsLoadGeneration) return;
          studentsData = [];
          console.log('👨‍🎓 Loading students from /students...');

          snapshot.forEach(child => {
            const student = { id: child.key, ...child.val() };

            // Keep a canonical full name even if data was saved as first/last name fields.
            if (!student.name || !student.name.trim()) {
              const firstName = (student.firstName || student.prenom || '').toString().trim();
              const lastName = (student.lastName || student.nom || '').toString().trim();
              student.name = `${firstName} ${lastName}`.trim();
            }

            // ═══ NORMALIZE VALUES ═══
            student.branch = secretaryStudentBranch(student);
            
            // Une seule classe active par fiche. Priorité au champ canonique "class",
            // puis "classe", "classes", et enfin les alias hérités si les champs principaux sont vides.
            // Ne jamais fusionner les alias historiques : cela plaçait un élève dans plusieurs classes.
            const classRecordsForStudents = (Array.isArray(classesData) && classesData.length)
              ? classesData
              : (Array.isArray(allClassesData) ? allClassesData : []);
            const firstClassValue = value => {
              if (Array.isArray(value)) return value.length ? firstClassValue(value[0]) : '';
              if (value && typeof value === 'object') {
                return firstClassValue(value.name || value.className || value.class || value.classe || value.id || value.classId || '');
              }
              return String(value ?? '').split(',').map(v => v.trim()).find(Boolean) || '';
            };
            let canonicalClassValue = [
              student.class, student.classe, student.classes, student.className, student.class_name,
              student.classroom, student.assignedClass, student.classAssigned, student.classeAffectee
            ].map(firstClassValue).find(Boolean) || '';
            let canonicalClassRecord = classRecordsForStudents.find(record =>
              [record.id, record.classId].some(value => value && normalizeKey(value) === normalizeKey(canonicalClassValue))
            );
            if (!canonicalClassRecord) {
              canonicalClassRecord = classRecordsForStudents.find(record =>
                normalizeKey(record.name || record.className || record.class || record.classe || '') === normalizeKey(canonicalClassValue)
              );
            }
            if (!canonicalClassValue) {
              const storedClassId = student.classId || student.classID || student.classeId || student.classeID || '';
              canonicalClassRecord = classRecordsForStudents.find(record =>
                [record.id, record.classId].some(value => value && normalizeKey(value) === normalizeKey(storedClassId))
              );
              canonicalClassValue = canonicalClassRecord
                ? String(canonicalClassRecord.name || canonicalClassRecord.className || canonicalClassRecord.class || canonicalClassRecord.classe || '')
                : String(storedClassId || '');
            } else if (canonicalClassRecord) {
              canonicalClassValue = String(canonicalClassRecord.name || canonicalClassRecord.className || canonicalClassRecord.class || canonicalClassRecord.classe || canonicalClassValue).trim();
            }
            student.class = canonicalClassValue;
            student.classe = canonicalClassValue;
            student.classes = canonicalClassValue ? [canonicalClassValue] : [];

            // ═══ VALIDATION - Log warnings but still include student ═══
            if (!student.name || !student.name.trim()) {
              console.warn('⚠️ Student missing name:', student.id);
            }
            if (!student.branch || !student.branch.trim()) {
              console.warn('⚠️ Student missing branch:', student.name, student.id);
              student.branch = ''; // Set default
            }
            if (!student.classes || student.classes.length === 0) {
              console.warn('⚠️ Student missing class:', student.name, student.id);
              student.classes = []; // Set default
            }

            // Ensure teacherId exists
            if (student.teacherId === undefined) {
              student.teacherId = null;
            }

            studentsData.push(student);
          });

          // Conserver toutes les fiches : les filtres ne doivent pas les supprimer de la liste générale.
          allStudentsData = studentsData.slice();
          const activeYear = getActiveSecretarySchoolYear();
          const studentsBeforeYearFilter = studentsData.length;
          let studentsExcludedOtherYears = 0;
          studentsData = studentsData.filter(student => {
            const studentYear = normalizeSecretarySchoolYear(student.academicYear || student.anneeAcademique || student.schoolYear || student.year || '');
            // Les fiches sans année sont conservées pour éviter une disparition silencieuse.
            // Les fiches explicitement rattachées à une autre année restent exclues.
            const keep = !studentYear || studentYear === activeYear;
            if (!keep) studentsExcludedOtherYears++;
            return keep;
          });
          console.log('[AUDIT EFFECTIFS] /students:', studentsBeforeYearFilter,
            '| année active:', activeYear, '| exclues année différente:', studentsExcludedOtherYears,
            '| après filtre année:', studentsData.length);

          // Un compte limité à une branche ne doit voir que cette branche.
          // Le journal montre exactement combien de fiches sont exclues par cette règle.
          const accountBranchScope = secretaryNormalizeBranch(accountBranchConfig || '');
          if (accountBranchScope) {
            const beforeBranchScope = studentsData.length;
            let missingBranchCount = 0;
            studentsData = studentsData.filter(student => {
              const studentBranch = secretaryStudentBranch(student);
              if (!studentBranch) {
                // Les classes peuvent arriver après /students depuis Firebase.
                // Garder provisoirement ces fiches en mémoire; filterStudents()
                // les masquera tant que leur branche n'est pas identifiable.
                missingBranchCount++;
                return true;
              }
              return studentBranch === accountBranchScope;
            });
            console.log('[AUDIT EFFECTIFS] branche du compte:', accountBranchScope,
              '| conservées pour filtrage:', studentsData.length, '/', beforeBranchScope,
              '| en attente de résolution de branche:', missingBranchCount,
              '| exclues autre branche:', beforeBranchScope - studentsData.length - missingBranchCount);
          }
          console.log('[AUDIT EFFECTIFS] total final pour ce compte:', studentsData.length,
            '| compte:', currentUser?.email || 'utilisateur non identifié');

          const studentCount = getSecretaryRealEnrolledStudents().length;
          const statsStudentsEl = document.getElementById('statsStudents');
          if (statsStudentsEl) statsStudentsEl.innerText = studentCount;

          const homeStatsEl = document.getElementById('homeStatsStudents');
          if (homeStatsEl) homeStatsEl.innerText = studentCount;

          function finalizeStudentRender(studentsToRender) {
            filteredStudents = studentsToRender;
            renderStudents();
            populateBranchFilter();
            populateClassFilter();
            populateTeacherSelects();
            populateStudentSelects();
            populateEnrolledBranchFilter();
            renderEnrolledStudents();
            applyBranchConfig();
          }

          if (currentUID) {
            database.ref('users/' + currentUID).once('value').then(teacherSnap => {
              if (loadGeneration !== _studentsLoadGeneration) return;
              const teacher = teacherSnap.val();

              if (loadGeneration !== _studentsLoadGeneration) return;
              if (!teacher) {
                console.warn('User data not found for UID', currentUID, '- refusing to show an unscoped student list');
                finalizeStudentRender([]);
                return;
              }

              const userRole = teacher.role || teacher.userRole || teacher.type || '';
              if (secretaryRoleCanViewAllStudents(userRole)) {
                // La direction et l'administration voient les fiches de toutes les branches.
                accountCanViewAllStudents = true;
                studentsData = allStudentsData.slice();
                accountBranchConfig = '';
                accountSectionConfig = '';
                selectedBranchConfig = '';
                try { localStorage.removeItem(branchConfigStorageKey); } catch (_) {}
                ['searchStudent', 'classFilter', 'branchFilter', 'studentSectionFilter'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
                const statsStudentsEl = document.getElementById('statsStudents');
                if (statsStudentsEl) statsStudentsEl.innerText = studentsData.length;
                const homeStatsEl = document.getElementById('homeStatsStudents');
                if (homeStatsEl) homeStatsEl.innerText = studentsData.length;
                console.log('[VISIBILITÉ ÉLÈVES] Toutes les fiches Firebase affichées :', studentsData.length);
                finalizeStudentRender(studentsData);
                return;
              }

              // Un compte secrétariat reste limité à la branche définie dans son profil.
              if (secretaryRoleIsBranchScoped(userRole)) {
                accountCanViewAllStudents = false;
                accountBranchConfig = secretaryNormalizeBranch(
                  teacher.branchConfig || teacher.branch || teacher.branche || teacher.branchName ||
                  teacher.schoolBranch || teacher.school_branch || accountBranchConfig
                );
                selectedBranchConfig = accountBranchConfig;
                if (accountBranchConfig) localStorage.setItem(branchConfigStorageKey, accountBranchConfig);
                else localStorage.removeItem(branchConfigStorageKey);

                const activeYear = normalizeSecretarySchoolYear(getActiveSecretarySchoolYear());
                studentsData = allStudentsData.filter(student => {
                  const studentYear = normalizeSecretarySchoolYear(
                    student.academicYear || student.anneeAcademique || student.schoolYear || student.year || ''
                  );
                  if (studentYear && studentYear !== activeYear) return false;
                  const studentBranch = secretaryStudentBranch(student);
                  // Ne pas éliminer définitivement les anciennes fiches avant le chargement des classes.
                  // Le filtre d'affichage, lui, bloque toujours les fiches sans branche identifiable.
                  return !accountBranchConfig || !studentBranch || studentBranch === accountBranchConfig;
                });
                const studentCount = getSecretaryRealEnrolledStudents().length;
                const statsStudentsEl = document.getElementById('statsStudents');
                if (statsStudentsEl) statsStudentsEl.innerText = studentCount;
                const homeStatsEl = document.getElementById('homeStatsStudents');
                if (homeStatsEl) homeStatsEl.innerText = studentCount;
                enforceSecretaryBranchLock();
                finalizeStudentRender(studentsData);
                return;
              } else {
                accountCanViewAllStudents = false;
              }

              const teacherBranch = secretaryNormalizeBranch(teacher.branch || teacher.branche || teacher.branchName || '');
              const teacherClassesRaw = teacher.classes || '';
              const teacherClasses = Array.isArray(teacherClassesRaw)
                ? teacherClassesRaw.map(c => c.toString().trim()).filter(Boolean)
                : teacherClassesRaw.toString().split(',').map(c => c.trim()).filter(Boolean);

              const filtered = studentsData.filter(s => {
                if (!s) return false;

                const studentBranch = secretaryStudentBranch(s);

                const studentTeacherId = (s.teacherId || '').trim();

                const matchUID = studentTeacherId === currentUID;
                const matchBranch = teacherBranch ? studentBranch === teacherBranch : true;
                const matchClass = !teacherClasses.length ||
                  teacherClasses.some(className => secretaryStudentMatchesClass(s, className, teacherBranch));

                const match = matchUID && matchBranch && matchClass;

                return match;
              });

              if (filtered.length === 0) {
                console.warn('Aucun élève assigné trouvé pour cet enseignant !');
              }

              finalizeStudentRender(filtered);
            }).catch(err => {
              if (loadGeneration !== _studentsLoadGeneration) return;
              console.error('Error reading user profile:', err);
              finalizeStudentRender([]);
            });
          } else {
            finalizeStudentRender(studentsData);
          }

          // données de bulletins simulées, calculées un peu après le chargement
          setTimeout(initReportsData, 1000);
        };
        _studentsListenerRef = studentsRef;
        _studentsValueListener = studentsListener;
        _studentsListenerAttached = true;
        studentsRef.on('value', studentsListener);
      }

      function refreshSecretaryClassViews() {
        populateClassesList();
        renderAcademicManagementClasses();
        populateStudentClassesSelect();
        populateSecretaryEnrollmentClassSelect();
        populateTeacherClassesSelect();
        populateClassSelect('assignmentClass');
        populateClassSelect('testClass');
        populateClassSelect('examClass');
        populateClassSelect('vacationClass');
        populateClassSelect('bookClass');
        populateClassSelect('audioBookClass');
        populateReportClassesSelect();
        populateImportClassSelect();
        // Les classes Firebase peuvent arriver après le chargement initial des élèves.
        // Rafraîchir aussi les filtres de la section Élèves pour afficher les classes réelles.
        populateBranchFilter();
        populateClassFilter();
        applyBranchConfig();
        // Recharger le filtre ?l?ves apr?s r?ception des classes r?elles depuis Firebase.
        populateClassFilter();

        // Si l'utilisateur avait une recherche par classe active, la réappliquer
        // après le rafraîchissement pour éviter que la liste ne revienne à "tous".
        if (typeof filterStudents === 'function') {
          filterStudents();
        }
      }

      function loadClasses() {
        console.log('loadClasses called - single source /classes');
        if (!database) {
          console.warn('loadClasses: database is not initialized yet');
          return;
        }

        if (_classesListenerAttached) database.ref('classes').off('value', window.__secretaryClassesListener);
        const listener = (snapshot) => {
          const activeYear = getActiveSecretarySchoolYear();

          // Mémoriser la classe actuellement recherchée avant de remplacer classesData.
          // Si la classe est renommée dans Gestion Académique, on pourra sélectionner
          // automatiquement son nouveau nom au lieu de perdre le filtre.
          const currentClassFilter = document.getElementById('classFilter')?.value || '';
          if (currentClassFilter && Array.isArray(classesData)) {
            const currentRecord = classesData.find(c =>
              normalizeKey(c.name || c.className || c.class || c.classe || c.id || '') === normalizeKey(currentClassFilter)
            );
            window.__secretaryPendingClassFilter = {
              id: currentRecord?.id || '',
              name: currentClassFilter
            };
          }

          const updates = {};
          allClassesData = [];

          snapshot.forEach(child => {
            const raw = child.val() || {};
            const record = { id: child.key, ...raw };
            const recordYear = normalizeSecretarySchoolYear(
              record.academicYear || record.anneeAcademique || record.schoolYear || record.year || ''
            );

            // Old classes without a year belong to the current active year and are
            // backfilled once so every module uses the same class record.
            if (!recordYear && activeYear) {
              record.academicYear = activeYear;
              record.schoolYear = activeYear;
              updates['classes/' + child.key + '/academicYear'] = activeYear;
              updates['classes/' + child.key + '/schoolYear'] = activeYear;
            }
            allClassesData.push(record);
          });

          // Une seule source de vérité : classes créées dans Gestion Académique.
          // On retire aussi les doublons techniques (même année + même branche + même nom).
          const seenClassKeys = new Set();
          classesData = allClassesData.filter(c => {
            const y = normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '');
            if (y && y !== activeYear) return false;
            const name = normalizeKey(c.name || c.className || c.class || c.classe || c.id || '');
            const branch = secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || '');
            const key = [y || activeYear || '', branch, name].join('|');
            if (!name || seenClassKeys.has(key)) return false;
            seenClassKeys.add(key);
            return true;
          });

          window.getSecretaryClassesForBranch = function(branchValue) {
            const branch = secretaryNormalizeBranch(branchValue || '');
            if (!branch) return Array.isArray(classesData) ? classesData.slice() : [];
            return (Array.isArray(classesData) ? classesData : []).filter(c => {
              return secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || '') === branch;
            });
          };

          if (Object.keys(updates).length) database.ref().update(updates).catch(e => console.warn('Class year backfill failed:', e));

          console.log('classesData loaded from /classes:', classesData.length, 'active year:', activeYear);
          refreshSecretaryClassViews();
          if (currentUser?.uid && _studentsReconciledWithClassesUid !== currentUser.uid) {
            _studentsReconciledWithClassesUid = currentUser.uid;
            loadStudents(currentUser.uid);
          }
        };

        window.__secretaryClassesListener = listener;
        _classesListenerAttached = true;
        database.ref('classes').on('value', listener);
      }

      function loadTeachersFromUsers() {
        if (!database || _teachersListenerAttached) return;
        _teachersListenerAttached = true;
        // ═══ FIX TEACHERS DISPLAY (FROM users) ═══
        // Fetch from /users
        // Display ONLY users where: role === "teacher"
        // Ensure: user.uid exists
        console.log('👨‍🏫 Loading teachers from /users...');

        database.ref('users').on('value', (snapshot) => {
          teachersData = [];
          console.log('📊 Users snapshot received, processing...');

          snapshot.forEach(child => {
            const user = { id: child.key, uid: child.key, ...child.val() };

            // ═══ FILTER: role === "teacher" ═══
            if (user.role === 'teacher') {
              // ═══ SAFE CHECKS ═══
              // Ensure uid exists
              if (!user.uid) {
                console.warn('   ⚠️  Teacher missing uid:', user.name);
                user.uid = user.id; // Fallback to id
              }

              // ═══ NORMALIZE VALUES ═══
              user.branch = (user.branch || "").toLowerCase().trim();
              
              // Handle class: convert from classes array to single class
              if (Array.isArray(user.classes) && user.classes.length > 0) {
                user.class = user.classes[0].toString().trim();
              } else if (typeof user.classes === 'string' && user.classes.trim()) {
                user.class = user.classes.split(',')[0].trim();
              } else {
                user.class = user.class || ""; // Use existing class field if available
              }
              
              // Keep classes for backward compatibility but prefer single class
              user.classes = [user.class].filter(Boolean);

              // Normalize status: prefer user.status and fallback to user.active boolean
              const statusRaw = (user.status || '').toString().toLowerCase().trim();
              if (statusRaw === 'active' || statusRaw === 'actif') {
                user.status = 'active';
              } else if (statusRaw === 'inactive' || statusRaw === 'inactif') {
                user.status = 'inactive';
              } else if (user.active === true) {
                user.status = 'active';
              } else if (user.active === false) {
                user.status = 'inactive';
              } else {
                user.status = 'inactive';
              }

              teachersData.push(user);
            }
          });

          filteredTeachers = [...teachersData];
          console.log('📈 Total teachers loaded:', teachersData.length);
          console.log('All teachers:', teachersData);

          // ═══ UI DISPLAY FIX ═══
          // Clear container before rendering
          // Check container exists
          // Avoid null errors
          const statsTeachersEl = document.getElementById('statsTeachers');
          if (statsTeachersEl) statsTeachersEl.innerText = teachersData.length;

          const homeStatsEl = document.getElementById('homeStatsTeachers');
          if (homeStatsEl) homeStatsEl.innerText = teachersData.length;

          renderTeachers();
          populateTeacherSelects();
          applyBranchConfig();
          
          // Only populate report teacher select if the element exists
          if (document.getElementById('reportTeacherSelect')) {
            populateTeacherSelectForReports();
          }

          // Migration one-shot: align students.teacherId with teacher uid
          if (!teacherIdMigrationDone && teachersData.length > 0) {
            teacherIdMigrationDone = true;
            migrateStudentTeacherIdsToUid(false);
          }
        });
      }

      // Convert legacy students.teacherId (teacher node id) to teacher uid
      async function migrateStudentTeacherIdsToUid(showToast = true) {
        try {
          if (!teachersData || teachersData.length === 0) {
            if (showToast) showNotification('Migration: enseignants non chargés.', 'warning');
            return;
          }

          const teacherIdToUid = new Map();
          teachersData.forEach(t => {
            if (t && t.id) teacherIdToUid.set(t.id, (t.uid || t.id).toString().trim());
          });

          const studentsSnap = await database.ref('students').once('value');
          if (!studentsSnap.exists()) {
            if (showToast) showNotification('Migration: aucun élève trouvé.', 'info');
            return;
          }

          let scanned = 0;
          let changed = 0;
          const updates = {};

          studentsSnap.forEach(child => {
            scanned++;
            const s = child.val() || {};
            const currentTeacherId = (s.teacherId || '').toString().trim();
            if (!currentTeacherId) return;

            const mappedUid = teacherIdToUid.get(currentTeacherId);
            if (mappedUid && mappedUid !== currentTeacherId) {
              updates[`students/${child.key}/teacherId`] = mappedUid;
              changed++;
            }
          });

          if (changed > 0) {
            await database.ref().update(updates);
            console.log(`Migration teacherId -> uid: ${changed}/${scanned} updated`);
            if (showToast) showNotification(`Migration terminée: ${changed} élève(s) corrigé(s).`, 'success');
          } else {
            console.log(`Migration teacherId -> uid: no change (${scanned} scanned)`);
            if (showToast) showNotification('Migration terminée: aucune correction nécessaire.', 'info');
          }
        } catch (error) {
          console.error('Migration teacherId -> uid failed:', error);
          if (showToast) showNotification('Erreur migration: ' + error.message, 'danger');
        }
      }

      function loadAssignments() {
        if (!database || _assignmentsListenerAttached) return;
        _assignmentsListenerAttached = true;
        database.ref('assignments').on('value', (snapshot) => {
          assignmentsData = [];
          snapshot.forEach(child => {
            assignmentsData.push({ id: child.key, ...child.val() });
          });
          renderAssignments();
          updateDashboardCounters();
        });
      }

      function loadTests() {
        if (!database || _testsListenerAttached) return;
        _testsListenerAttached = true;
        database.ref('tests').on('value', (snapshot) => {
          testsData = [];
          snapshot.forEach(child => {
            testsData.push({ id: child.key, ...child.val() });
          });
          renderTests();
        });
      }

      function loadExams() {
        if (!database || _examsListenerAttached) return;
        _examsListenerAttached = true;
        database.ref('exams').on('value', (snapshot) => {
          examsData = [];
          snapshot.forEach(child => {
            examsData.push({ id: child.key, ...child.val() });
          });
          renderExams();
        });
      }

      function loadVacationWorks() {
        if (!database || _vacationWorksListenerAttached) return;
        _vacationWorksListenerAttached = true;
        database.ref('vacationWorks').on('value', (snapshot) => {
          vacationWorksData = [];
          snapshot.forEach(child => {
            vacationWorksData.push({ id: child.key, ...child.val() });
          });
          renderVacationWorks();
        });
      }

      function loadBooks() {
        if (!database || _booksListenerAttached) return;
        _booksListenerAttached = true;
        database.ref('books').on('value', (snapshot) => {
          booksData = [];
          snapshot.forEach(child => {
            booksData.push({ id: child.key, ...child.val() });
          });
          filteredBooks = [...booksData];
          renderBooks();
          updateDashboardCounters();
        });
      }

      function loadInscriptions() {
        if (!database || _inscriptionsListenerAttached) return;
        _inscriptionsListenerAttached = true;
        database.ref('inscriptions-scolaires').on('value', (snapshot) => {
          inscriptionsData = [];
          snapshot.forEach(child => {
            inscriptionsData.push({ id: child.key, ...child.val() });
          });
          const statsInscriptionsEl = document.getElementById('statsInscriptions');
          if (statsInscriptionsEl) statsInscriptionsEl.innerText = inscriptionsData.length;
          const homeStatsInscriptionsEl = document.getElementById('homeStatsInscriptions');
          if (homeStatsInscriptionsEl) homeStatsInscriptionsEl.innerText = inscriptionsData.length;
          
          populateEnrolledBranchFilter();
          renderEnrolledStudents();
          updateSecretaryRealEnrollmentCount();
        });
      }

      function loadMessages() {
        if (!database || _messagesListenerAttached) return;
        _messagesListenerAttached = true;
        database.ref('messages').orderByChild('timestamp').on('value', (snapshot) => {
          messagesData = [];
          snapshot.forEach(child => {
            messagesData.push({ id: child.key, ...child.val() });
          });
          const unread = messagesData.filter(m => !m.read && m.receiverId === currentUser?.uid).length;
          document.getElementById('homeStatsMessages').innerText = unread;
          renderConversations();
        });
      }

      function loadActivities() {
        if (!database || _activitiesListenerAttached) return;
        _activitiesListenerAttached = true;
        database.ref('activities').orderByChild('timestamp').limitToLast(50).on('value', (snapshot) => {
          activitiesData = [];
          snapshot.forEach(child => {
            const value = child.val();
            if (value && typeof value === 'object') activitiesData.push({ id: child.key, ...value });
            else if (value !== null && value !== undefined) activitiesData.push({ id: child.key, description: String(value) });
          });
          renderActivities();
        });
      }

      function loadUsers() {
        if (_usersListenerAttached) return;
        _usersListenerAttached = true;
        database.ref('users').on('value', (snapshot) => {
          usersData = [];
          snapshot.forEach(child => {
            usersData.push({ id: child.key, ...child.val() });
          });
          populateRecipientSelect();
          filteredUsers = [...usersData];
          renderUsers();
          // Le profil de la secrétaire détermine la branche visible dans les inscriptions.
          populateEnrolledBranchFilter();
          renderEnrolledStudents();
        });
      }

      function filterUsers() {
        const searchTerm = document.getElementById('searchUser')?.value.toLowerCase() || '';
        filteredUsers = usersData.filter(user => {
          return (
            (user.name && user.name.toLowerCase().includes(searchTerm)) ||
            (user.email && user.email.toLowerCase().includes(searchTerm)) ||
            (user.role && user.role.toLowerCase().includes(searchTerm))
          );
        });
        renderUsers();
      }

      function renderUsers() {
        const tbody = document.getElementById('usersTable');
        if (!tbody) return;
        
        if (filteredUsers.length === 0) {
          tbody.innerHTML = `
            <tr>
              <td colspan="6" class="text-center text-muted py-5">
                <i class="bi bi-inbox" style="font-size: 2rem; opacity: 0.3;"></i>
                <p class="mt-2">Aucun utilisateur trouvé</p>
              </td>
            </tr>`;
          return;
        }
        
        let html = '';
        filteredUsers.forEach(user => {
          const roleColors = {
            'director': 'bg-danger',
            'directeur': 'bg-danger',
            'accountant': 'bg-warning',
            'comptable': 'bg-warning',
            'secretary': 'bg-info',
            'secrétaire': 'bg-info',
            'teacher': 'bg-success',
            'enseignant': 'bg-success'
          };
          const roleBg = roleColors[user.role?.toLowerCase()] || 'bg-secondary';
          const dateCreated = user.dateCreated ? new Date(user.dateCreated).toLocaleDateString('fr-FR') : 'N/A';
          const status = user.status === 'active' ? 'Actif' : 'Inactif';
          const statusColor = user.status === 'active' ? 'text-success' : 'text-danger';
          
          html += `
            <tr>
              <td><strong>${user.name || 'Non assigné'}</strong></td>
              <td>${user.email || 'N/A'}</td>
              <td><span class="badge ${roleBg}">${user.role || 'Aucun'}</span></td>
              <td><span class="${statusColor}">●</span> ${status}</td>
              <td><small>${dateCreated}</small></td>
              <td>
                <button class="btn btn-sm btn-outline-primary" onclick="editUser('${user.id}')" title="Modifier">
                  <i class="bi bi-pencil"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger" onclick="deleteUserPrompt('${user.id}')" title="Supprimer">
                  <i class="bi bi-trash"></i>
                </button>
              </td>
            </tr>`;
        });
        tbody.innerHTML = html;
      }

      function updateUserBulletinTypeVisibility() {
        const isTeacher = document.getElementById('userRole').value === 'teacher';
        document.getElementById('userBulletinTypeWrap').style.display = isTeacher ? 'block' : 'none';
      }

      document.addEventListener('DOMContentLoaded', () => {
        const roleSelect = document.getElementById('userRole');
        if (roleSelect) roleSelect.addEventListener('change', updateUserBulletinTypeVisibility);
      });

      function openAddUserModal() {
        currentUserId = null;
        document.getElementById('userForm').reset();
        document.getElementById('userBulletinType').value = 'lower';
        updateUserBulletinTypeVisibility();
        document.getElementById('userModalTitle').textContent = 'Nouvel Utilisateur';
        document.getElementById('userPassword').style.display = 'block';
        document.getElementById('userPasswordLabel').textContent = 'Mot de passe *';
        document.getElementById('deleteUserBtn').style.display = 'none';
        const modal = new bootstrap.Modal(document.getElementById('userModal'));
        modal.show();
      }

      function editUser(id) {
        const user = usersData.find(u => u.id === id);
        if (!user) return;
        
        currentUserId = id;
        document.getElementById('userModalTitle').textContent = 'Éditer Utilisateur';
        document.getElementById('userName').value = user.name || '';
        document.getElementById('userEmail').value = user.email || '';
        document.getElementById('userRole').value = user.role || '';
        const savedBulletinType = String(user.bulletinType || user.reportCardType || '').toLowerCase();
        document.getElementById('userBulletinType').value = savedBulletinType === 'upper' || savedBulletinType === 'upper_level' ? 'upper' : 'lower';
        updateUserBulletinTypeVisibility();
        document.getElementById('userStatus').value = user.status || 'active';
        document.getElementById('userPassword').value = '';
        document.getElementById('userPassword').style.display = 'none';
        document.getElementById('userPasswordLabel').textContent = 'Nouveau mot de passe (laisser vide pour ne pas changer)';
        document.getElementById('deleteUserBtn').style.display = 'inline-block';
        
        const modal = new bootstrap.Modal(document.getElementById('userModal'));
        modal.show();
      }

      async function saveUser() {
        const form = document.getElementById('userForm');
        if (!form.checkValidity()) {
          form.reportValidity();
          return;
        }

        const userData = {
          name: document.getElementById('userName').value,
          email: document.getElementById('userEmail').value,
          role: document.getElementById('userRole').value,
          status: document.getElementById('userStatus').value,
          ...(document.getElementById('userRole').value === 'teacher' ? { bulletinType: document.getElementById('userBulletinType').value, reportCardType: document.getElementById('userBulletinType').value } : {}),
          updatedAt: new Date().toISOString()
        };

        try {
          if (currentUserId) {
            if (document.getElementById('userPassword').value) {
              userData.password = document.getElementById('userPassword').value;
            }
            await database.ref('users/' + currentUserId).update(userData);
            alert('Utilisateur mis à jour avec succès!');
          } else {
            if (!document.getElementById('userPassword').value) {
              alert('Le mot de passe est requis pour un nouvel utilisateur!');
              return;
            }
            userData.password = document.getElementById('userPassword').value;
            userData.dateCreated = new Date().toISOString();
            await database.ref('users').push(userData);
            alert('Utilisateur créé avec succès!');
          }
          
          bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
          loadUsers();
        } catch (error) {
          console.error('Erreur sauvegarde utilisateur:', error);
          alert('Erreur: ' + error.message);
        }
      }

      // ===== CORBEILLE SECRÉTAIRE =====
      const secretaryTrashRef = database.ref('trash');
      async function moveToSecretaryTrash(collection,recordId,options={}){
        if(!collection||!recordId)throw new Error('Identifiant manquant.');
        const ref=database.ref(String(collection).replace(/^\/+|\/+$/g,''));
        const snap=await ref.child(recordId).once('value');
        if(!snap.exists())return false;
        const v=snap.val()||{};
        const item={
          originalPath:String(collection).replace(/^\/+|\/+$/g,'')+'/'+recordId,
          originalId:String(recordId),
          originalData:v,
          deletedAt:Date.now(),
          deletedBy:currentUser?.email||'Secrétariat',
          deletedByUid:currentUser?.uid||'',
          reason:options.reason||'Suppression depuis Secretary',
          source:options.source||'secretary',
          label:options.label||v.name||v.studentName||v.title||String(recordId)
        };
        await secretaryTrashRef.push(item);
        await ref.child(recordId).remove();
        return true;
      }
      async function restoreSecretaryTrash(trashId){
        const snap=await secretaryTrashRef.child(trashId).once('value');
        if(!snap.exists())throw new Error('Élément introuvable dans la Corbeille.');
        const item=snap.val()||{},parts=String(item.originalPath||'').split('/').filter(Boolean);
        if(parts.length<2)throw new Error('Emplacement d’origine invalide.');
        let ref=database.ref(parts[0]);
        for(let i=1;i<parts.length-1;i++)ref=ref.child(parts[i]);
        await ref.child(parts[parts.length-1]).set(item.originalData);
        await secretaryTrashRef.child(trashId).remove();
      }
      async function permanentlyDeleteSecretaryTrash(trashId){
        if(!trashId)return;
        if(!confirm('Supprimer définitivement cet élément ? Cette action est irréversible.'))return;
        await secretaryTrashRef.child(trashId).remove();
        loadSecretaryTrash();
      }
      async function emptySecretaryTrash(){
        const snap=await secretaryTrashRef.once('value');
        if(!snap.exists()){showNotification('La Corbeille est déjà vide.','info');return;}
        if(!confirm('Vider définitivement toute la Corbeille ? Cette action est irréversible.'))return;
        await secretaryTrashRef.remove();
        loadSecretaryTrash();
        showNotification('Corbeille vidée.','success');
      }
      async function loadSecretaryTrash(){
        const body=document.getElementById('secretaryTrashTableBody');if(!body)return;
        body.innerHTML='<tr><td colspan="6" class="text-center py-4"><i class="bi bi-arrow-repeat spin me-2"></i>Chargement...</td></tr>';
        try{
          const snap=await secretaryTrashRef.once('value'),rows=[];
          snap.forEach(ch=>{const x=ch.val()||{};rows.push({id:ch.key,...x});});
          rows.sort((a,b)=>(b.deletedAt||0)-(a.deletedAt||0));
          if(!rows.length){body.innerHTML='<tr><td colspan="5" class="text-center text-muted py-5"><i class="bi bi-trash3 fs-2 d-block mb-2"></i>La Corbeille est vide.</td></tr>';return;}
          body.innerHTML=rows.map(x=>{
            const label=String(x.label||x.originalId).replace(/[&<>"']/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch];});
            const path=String(x.originalPath||'');
            const source=String(x.source||'system');
            const reason=String(x.reason||'-');
            const date=x.deletedAt?new Date(x.deletedAt).toLocaleString('fr-FR'):'-';
            return '<tr><td><strong>'+label+'</strong><br><small class="text-muted">'+path+'</small></td><td>'+source+'</td><td>'+date+'</td><td>'+reason+'</td><td class="text-nowrap"><button class="btn btn-sm btn-outline-success me-1" onclick="restoreSecretaryTrash(\''+x.id+'\').then(loadSecretaryTrash)"><i class="bi bi-arrow-counterclockwise"></i></button><button class="btn btn-sm btn-outline-danger" onclick="permanentlyDeleteSecretaryTrash(\''+x.id+'\')"><i class="bi bi-x-circle"></i></button></td></tr>';
          }).join('');
        }catch(e){console.error(e);body.innerHTML='<tr><td colspan="5" class="text-center text-danger py-4">Impossible de charger la Corbeille : '+(e.message||e)+'</td></tr>';}
      }

      function deleteUserPrompt(id) {
        if (!confirm('Êtes-vous sûr de vouloir supprimer cet utilisateur?')) return;
        deleteUser(id);
      }

      async function deleteUser(id) {
        try {
          const u=usersData.find(x=>x.id===id)||{};
          await moveToSecretaryTrash('users',id,{source:'users',reason:'Suppression d’un utilisateur',label:u.name||u.email||id});
          showNotification('Utilisateur placé dans la Corbeille.','success');
          loadUsers();
        } catch (error) {
          console.error('Erreur suppression utilisateur:', error);
          alert('Erreur: ' + error.message);
        }
      }

      // Fonctions d'affichage
      function renderStudents() {
        const tbody = document.getElementById('studentsTable');
        if (!tbody) return;
        // Cellule locale à renderStudents : évite le ReferenceError "cell is not defined".
        const cell = (value, allowHtml = false) => {
          const content = value == null ? '' : String(value);
          const safeContent = allowHtml ? content : content.replace(/[&<>"']/g, ch => ({
            '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
          })[ch]);
          return '<td>' + safeContent + '</td>';
        };
        const table = tbody.closest('table');
        if (table) {
          table.style.borderCollapse = 'collapse';
          table.querySelectorAll('thead th').forEach(th => {
            th.style.backgroundColor = '#D9EAF7';
            th.style.color = '#17365D';
            th.style.fontWeight = '700';
            th.style.border = '1px solid #7EA6C9';
            th.style.verticalAlign = 'middle';
          });
        }
        
        console.log('🎨 renderStudents() called');
        console.log('   studentsData total:', studentsData.length);
        console.log('   filteredStudents:', filteredStudents.length);
        
        if (filteredStudents.length === 0) {
          if (studentsData.length === 0) {
            tbody.innerHTML = `<tr><td colspan="10" class="text-center text-danger"><strong>❌ AUCUN ÉLÈVE CHARGÉ</strong><br><small>Vérifiez Firebase /students ou la console pour les erreurs</small></td></tr>`;
          } else {
            tbody.innerHTML = `<tr><td colspan="10" class="text-center">Aucun élève ne correspond aux filtres (${studentsData.length} élè ve(s) au total)</td></tr>`;
          }
          updateSecretaryStudentSelectionUI();
          return;
        }
        let html = '';
        filteredStudents.forEach((s, index) => {
          // Firebase push IDs are used in action buttons; encode them before embedding in HTML.
          const safeId = encodeURIComponent(String(s.id || s.uid || s.studentId || ''));
          const selectable = !!s.id && !s._registrationOnly;
          const checked = selectable && secretaryStudentSelection.has(String(s.id));
          const teacher = teachersData.find(t => t.uid === s.teacherId || t.id === s.teacherId);
          const teacherName = teacher ? teacher.name : 'Non assigné';
          const teacherBadge = teacher ? `<span class="badge bg-success">${teacherName}</span>` : `<span class="badge bg-secondary">Non assigné</span>`;
          
          // Display branch and class with warning if missing
          const studentClasses = secretaryStudentClassNames(s);
          const classDisplay = studentClasses.length > 0 ? studentClasses.join(', ') : '<span class="badge bg-danger">SANS CLASSE</span>';
          
          html += `<tr>
            <td class="text-center"><input type="checkbox" class="form-check-input secretary-student-select" data-student-id="${safeId}" ${checked ? 'checked' : ''} ${selectable ? 'onchange="toggleSecretaryStudentSelection(this.dataset.studentId, this.checked)"' : 'disabled aria-label="Inscription sans fiche élève modifiable"'}></td>
            <td style="background:#D9EAF7;color:#17365D;font-weight:700;text-align:center">${index + 1}</td>
            ${cell(s.name || s.fullName || s.nomPrenom || s.nomComplet)}
            ${cell(classDisplay, true)}
            ${cell(s.gender || s.sexe || s.sex)}
            ${cell(s.parent || s.parentName || s.chefNomPrenom)}
            ${cell(s.phone || s.parentPhone || s.chefTelephone)}
            <td style="background:${teacherName !== 'Non assigné' ? (index % 2 ? '#F5F9FC' : '#FFFFFF') : '#FFF2CC'}">${teacherBadge}</td>
            ${cell(s.dateAdded ? new Date(s.dateAdded).toLocaleDateString('fr-FR') : '')}
            <td>
              ${s.id ? `<button class="btn btn-sm btn-outline-info" onclick="viewStudentProfile('${safeId}')"><i class="bi bi-eye"></i></button>
              <button class="btn btn-sm btn-outline-primary" onclick="editStudent('${safeId}')"><i class="bi bi-pencil"></i></button>
              <button class="btn btn-sm btn-outline-danger" onclick="deleteStudent('${safeId}')"><i class="bi bi-trash"></i></button>` : '<span class="text-muted">Inscription</span>'}
            </td>
          </tr>`;
        });
        tbody.innerHTML = html;
        updateSecretaryStudentSelectionUI();
      }

      function updateSecretaryStudentSelectionUI() {
        const existingIds = new Set(studentsData.filter(student => student.id && !student._registrationOnly).map(student => String(student.id)));
        secretaryStudentSelection.forEach(id => {
          if (!existingIds.has(id)) secretaryStudentSelection.delete(id);
        });
        const toolbar = document.getElementById('secretaryStudentBulkToolbar');
        const count = document.getElementById('secretaryStudentBulkCount');
        const master = document.getElementById('secretaryStudentSelectVisible');
        const visible = Array.from(document.querySelectorAll('#studentsTable .secretary-student-select:not(:disabled)'));
        const selectedVisible = visible.filter(checkbox => checkbox.checked).length;
        if (toolbar) toolbar.classList.toggle('d-none', secretaryStudentSelection.size === 0);
        if (count) count.textContent = secretaryStudentSelection.size + ' élève' + (secretaryStudentSelection.size === 1 ? '' : 's') + ' sélectionné' + (secretaryStudentSelection.size === 1 ? '' : 's');
        if (master) {
          master.checked = visible.length > 0 && selectedVisible === visible.length;
          master.indeterminate = selectedVisible > 0 && selectedVisible < visible.length;
          master.disabled = visible.length === 0;
        }
      }

      function toggleSecretaryStudentSelection(encodedId, checked) {
        const id = decodeURIComponent(String(encodedId || ''));
        if (!studentsData.some(student => String(student.id) === id && !student._registrationOnly)) return;
        if (checked) secretaryStudentSelection.add(id);
        else secretaryStudentSelection.delete(id);
        renderStudents();
      }

      function toggleVisibleSecretaryStudentSelection(checked) {
        filteredStudents.forEach(student => {
          if (!student.id || student._registrationOnly) return;
          const id = String(student.id);
          if (checked) secretaryStudentSelection.add(id);
          else secretaryStudentSelection.delete(id);
        });
        renderStudents();
      }

      function clearSecretaryStudentSelection() {
        secretaryStudentSelection.clear();
        renderStudents();
      }

      // ══════════════════════════════════════════════════════════════════════════════
      // TEACHER ATTENDANCE — FICHE HEBDOMADAIRE
      // La période (année, trimestre, dates) est lue depuis settings/termConfig,
      // la même configuration utilisée par la partie Comptable.
      // ══════════════════════════════════════════════════════════════════════════════
      function teacherAttendancePad(n) { return String(n).padStart(2, '0'); }

      function teacherAttendanceIsoDate(date) {
        const d = new Date(date);
        if (Number.isNaN(d.getTime())) return '';
        return d.getFullYear() + '-' + teacherAttendancePad(d.getMonth() + 1) + '-' + teacherAttendancePad(d.getDate());
      }

      function teacherAttendanceParseDate(value) {
        if (!value) return null;
        const parts = String(value).split('-').map(Number);
        if (parts.length === 3 && parts.every(Number.isFinite)) {
          const d = new Date(parts[0], parts[1] - 1, parts[2]);
          if (!Number.isNaN(d.getTime())) return d;
        }
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? null : d;
      }

      function teacherAttendanceMonday(date) {
        const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        const day = d.getDay();
        const delta = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + delta);
        return d;
      }

      function teacherAttendanceFormatDate(value) {
        const d = teacherAttendanceParseDate(value);
        return d ? d.toLocaleDateString('fr-FR') : '—';
      }

      function teacherAttendanceFormatRange(start, end) {
        const a = teacherAttendanceParseDate(start);
        const b = teacherAttendanceParseDate(end);
        if (!a || !b) return '—';
        return teacherAttendanceFormatDate(start) + ' – ' + teacherAttendanceFormatDate(end);
      }

      function teacherAttendanceDayName(value) {
        const d = teacherAttendanceParseDate(value);
        return d ? d.toLocaleDateString('fr-FR', { weekday: 'long' }).replace(/^./, function(c) { return c.toUpperCase(); }) : '—';
      }

      function teacherAttendanceBranchLabel(branch) {
        if (!branch) return 'Toutes les branches';
        try { return typeof secretaryBranchLabel === 'function' ? secretaryBranchLabel(branch) : String(branch); }
        catch (_) { return String(branch); }
      }

      function teacherAttendanceTeacherName(teacher) {
        return String(teacher && (teacher.name || teacher.displayName || teacher.nom || teacher.fullName) || 'Nom non renseigné').trim();
      }

      function teacherAttendanceNormalizeBranch(value) {
        try { return typeof secretaryNormalizeBranch === 'function' ? secretaryNormalizeBranch(value) : String(value || '').trim().toLowerCase(); }
        catch (_) { return String(value || '').trim().toLowerCase(); }
      }

      function teacherAttendanceBuildWeeks(startDate, endDate) {
        const configuredStart = teacherAttendanceParseDate(startDate);
        let start = configuredStart || teacherAttendanceParseDate('2026-09-07');
        let end = teacherAttendanceParseDate(endDate);
        const monday = teacherAttendanceMonday(start);
        if (!end || end < monday) {
          end = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (20 * 7) - 1);
        }
        const weeks = [];
        let cursor = new Date(monday);
        let guard = 0;
        while (cursor <= end && guard < 80) {
          let weekStart = new Date(cursor);
          let weekEnd = new Date(cursor);
          weekEnd.setDate(weekEnd.getDate() + 4);
          if (weekStart < start) weekStart = new Date(start);
          if (weekEnd > end) weekEnd = new Date(end);
          if (weekStart <= weekEnd) {
            const startIso = teacherAttendanceIsoDate(weekStart);
            const endIso = teacherAttendanceIsoDate(weekEnd);
            weeks.push({
              id: startIso,
              start: startIso,
              end: endIso,
              label: teacherAttendanceFormatRange(startIso, endIso)
            });
          }
          cursor.setDate(cursor.getDate() + 7);
          guard++;
        }
        return weeks;
      }

      function teacherAttendanceVisibleTeachers() {
        const branch = teacherAttendanceNormalizeBranch(document.getElementById('teacherAttendanceBranch') && document.getElementById('teacherAttendanceBranch').value || '');
        return (teachersData || [])
          .filter(function(t) { return String(t && t.role || 'teacher').toLowerCase() === 'teacher'; })
          .filter(function(t) {
            if (!branch) return true;
            return teacherAttendanceNormalizeBranch(t.branch || t.branche || t.branchName || t.schoolBranch) === branch;
          })
          .sort(function(a, b) { return teacherAttendanceTeacherName(a).localeCompare(teacherAttendanceTeacherName(b), 'fr', { sensitivity: 'base' }); });
      }

      function populateTeacherAttendanceBranches() {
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
      }

      async function initTeacherAttendance(forceReload) {
        const sheet = document.getElementById('teacherAttendanceSheet');
        if (!sheet) return;
        if (!window.teacherAttendanceState) {
          window.teacherAttendanceState = { initialized: false, academicYear: '', trimester: '', startDate: '2026-09-07', endDate: '', weeks: [] };
        }
        const state = window.teacherAttendanceState;
        if (!window.teacherAttendanceFirebaseListenerAttached && typeof database !== 'undefined' && database) {
          window.teacherAttendanceFirebaseListenerAttached = true;
          database.ref('teacher_attendance').on('value', function(snapshot) {
            window.teacherAttendanceFirebaseRecords = snapshot.val() || {};
            if (window.teacherAttendanceState && window.teacherAttendanceState.initialized) renderTeacherAttendanceSheet();
          }, function(error) {
            console.warn('Could not load mobile teacher attendance:', error);
          });
        }
        try {
          if (forceReload || !state.initialized) {
            let config = {};
            try {
              const snap = await database.ref('settings/termConfig').once('value');
              config = snap.exists() ? (snap.val() || {}) : {};
            } catch (configError) {
              console.warn('Teacher Attendance: impossible de lire settings/termConfig', configError);
            }
            state.academicYear = String(config.academicYear || (typeof getActiveSecretarySchoolYear === 'function' ? getActiveSecretarySchoolYear() : '') || '2026-2027');
            state.trimester = String(config.trimester || config.trimestre || '1');
            const configuredStart = String(config.startDate || '').slice(0, 10);
            state.startDate = (!configuredStart || configuredStart > '2026-09-07') ? '2026-09-07' : configuredStart;
            state.endDate = String(config.endDate || '').slice(0, 10);
            state.weeks = teacherAttendanceBuildWeeks(state.startDate, state.endDate);
            state.initialized = true;
          }
          populateTeacherAttendanceBranches();
          const weekSelect = document.getElementById('teacherAttendanceWeek');
          if (weekSelect) {
            const existing = weekSelect.value;
            weekSelect.innerHTML = state.weeks.length
              ? state.weeks.map(function(w, i) { return '<option value="' + w.id + '">Semaine ' + (i + 1) + ' — ' + w.label + '</option>'; }).join('')
              : '<option value="">Aucune semaine disponible</option>';
            if (state.weeks.some(function(w) { return w.id === existing; })) {
              weekSelect.value = existing;
            } else if (state.weeks.length) {
              const previousMonday = teacherAttendanceMonday(new Date());
              previousMonday.setDate(previousMonday.getDate() - 7);
              const previousId = teacherAttendanceIsoDate(previousMonday);
              const preferred = state.weeks.find(function(w) { return w.id === previousId; }) || state.weeks[0];
              weekSelect.value = preferred.id;
            }
          }
          renderTeacherAttendanceSheet();
        } catch (error) {
          console.error('Teacher Attendance initialization error:', error);
          sheet.innerHTML = '<div class="alert alert-danger">Impossible de charger la fiche de présence : ' + (error.message || error) + '</div>';
        }
      }

      function teacherAttendanceMoveWeek(delta) {
        const select = document.getElementById('teacherAttendanceWeek');
        if (!select || !select.options.length) return;
        const next = select.selectedIndex + Number(delta || 0);
        if (next < 0 || next >= select.options.length) return;
        select.selectedIndex = next;
        renderTeacherAttendanceSheet();
      }


      function teacherAttendanceTermLabel(value) {
        const v = String(value || '');
        if (v === 'vacances') return 'Vacances';
        if (v === '1' || v === '2' || v === '3') return 'Trimestre ' + v;
        return v || '—';
      }

      function teacherAttendanceEscapeHtml(value) {
        return String(value == null ? '' : value)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      }

      function teacherAttendanceTimesStorageKey(weekId) {
        const state = window.teacherAttendanceState || {};
        return 'teacherAttendanceTimes_' + String(state.academicYear || 'unknown') + '_' + String(weekId || 'week');
      }

      function teacherAttendanceReadTimes(weekId) {
        try {
          const raw = localStorage.getItem(teacherAttendanceTimesStorageKey(weekId));
          const parsed = raw ? JSON.parse(raw) : {};
          return parsed && typeof parsed === 'object' ? parsed : {};
        } catch (e) {
          return {};
        }
      }

      function teacherAttendanceSaveTime(input) {
        if (!input) return;
        const weekId = document.getElementById('teacherAttendanceWeek')?.value || '';
        const rowKey = input.getAttribute('data-attendance-key') || '';
        if (!weekId || !rowKey) return;
        const times = teacherAttendanceReadTimes(weekId);
        if (!times[rowKey]) times[rowKey] = {};
        times[rowKey][input.classList.contains('attendance-exit-time') ? 'exit' : 'entry'] = String(input.value || '').trim();
        localStorage.setItem(teacherAttendanceTimesStorageKey(weekId), JSON.stringify(times));
        // Sync manual secretary edits with the mobile attendance app through Firebase.
        try {
          const decoded = decodeURIComponent(rowKey);
          const separator = decoded.indexOf('|');
          if (separator > 0 && typeof database !== 'undefined' && database) {
            const date = decoded.slice(0, separator);
            const teacherId = decoded.slice(separator + 1);
            const field = input.classList.contains('attendance-exit-time') ? 'departure' : 'arrival';
            const ref = database.ref('teacher_attendance/' + teacherId + '/' + date + '/' + field);
            const entered = String(input.value || '').trim();
            if (!entered) {
              ref.remove();
            } else {
              const teacher = (teachersData || []).find(function(t) { return String(t.uid || t.id || '') === teacherId; });
              ref.update({
                time: entered,
                timestamp: Date.now(),
                teacherName: teacherAttendanceTeacherName(teacher || {}),
                source: 'secretary_web'
              }).catch(function(error) { console.warn('Teacher attendance sync failed:', error); });
            }
          }
        } catch (syncError) {
          console.warn('Could not sync secretary attendance edit to Firebase:', syncError);
        }
      }

      function teacherAttendanceGetTimeValue(weekId, rowKey, type) {
        const times = teacherAttendanceReadTimes(weekId);
        // Prefer Firebase values so records made by the Android app appear in the secretary sheet.
        try {
          const decoded = decodeURIComponent(rowKey);
          const separator = decoded.indexOf('|');
          if (separator > 0) {
            const date = decoded.slice(0, separator);
            const teacherId = decoded.slice(separator + 1);
            const record = window.teacherAttendanceFirebaseRecords &&
              window.teacherAttendanceFirebaseRecords[teacherId] &&
              window.teacherAttendanceFirebaseRecords[teacherId][date];
            const event = record && record[type === 'exit' ? 'departure' : 'arrival'];
            if (event && event.time) return String(event.time).slice(0, 5);
          }
        } catch (_) {}
        if (times[rowKey] && times[rowKey][type]) return String(times[rowKey][type]);
        const className = type === 'exit' ? 'attendance-exit-time' : 'attendance-entry-time';
        const nodes = document.querySelectorAll('.' + className + '[data-attendance-key]');
        for (let i = 0; i < nodes.length; i++) {
          if (nodes[i].getAttribute('data-attendance-key') === rowKey) return String(nodes[i].value || '').trim();
        }
        return '';
      }

      function teacherAttendanceRowsHtml(teachers, week) {
        const start = teacherAttendanceParseDate(week.start);
        const end = teacherAttendanceParseDate(week.end);
        if (!start || !end) return '';
        const rows = [];
        const cursor = new Date(start);
        let n = 1;
        while (cursor <= end) {
          const day = cursor.getDay();
          if (day >= 1 && day <= 5) {
            const date = teacherAttendanceIsoDate(cursor);
            teachers.forEach(function(teacher) {
              const teacherId = String(teacher.uid || teacher.id || teacher.email || teacher.name || '').trim();
              const rowKey = encodeURIComponent(date + '|' + teacherId);
              const name = teacherAttendanceEscapeHtml(teacherAttendanceTeacherName(teacher));
              const branch = teacherAttendanceEscapeHtml(teacherAttendanceBranchLabel(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || ''));
              const entryValue = teacherAttendanceGetTimeValue(week.id, rowKey, 'entry');
              const exitValue = teacherAttendanceGetTimeValue(week.id, rowKey, 'exit');
              const firebaseDay = window.teacherAttendanceFirebaseRecords && window.teacherAttendanceFirebaseRecords[teacherId] && window.teacherAttendanceFirebaseRecords[teacherId][date] || {};
              const observationText = teacherAttendanceEscapeHtml(firebaseDay.observation || '');
              const arrivalSignature = firebaseDay.arrival && firebaseDay.arrival.signatureText ? firebaseDay.arrival.signatureText : (firebaseDay.arrival && firebaseDay.arrival.source === 'efs_app' ? 'Scann\u00e9 par EFS APP' : 'Signature');
              const departureSignature = firebaseDay.departure && firebaseDay.departure.signatureText ? firebaseDay.departure.signatureText : (firebaseDay.departure && firebaseDay.departure.source === 'efs_app' ? 'Scann\u00e9 par EFS APP' : 'Signature');
              const entryField = '<input type="time" class="attendance-time-input attendance-entry-time" data-attendance-key="' + rowKey + '" value="' + teacherAttendanceEscapeHtml(entryValue) + '" aria-label="Heure d\'entrée" onchange="teacherAttendanceSaveTime(this)">';
              const exitField = '<input type="time" class="attendance-time-input attendance-exit-time" data-attendance-key="' + rowKey + '" value="' + teacherAttendanceEscapeHtml(exitValue) + '" aria-label="Heure de sortie" onchange="teacherAttendanceSaveTime(this)">';
              rows.push(
                '<tr>' +
                  '<td class="text-center">' + n++ + '</td>' +
                  '<td>' + teacherAttendanceFormatDate(date) + '</td>' +
                  '<td>' + teacherAttendanceDayName(date) + '</td>' +
                  '<td class="fw-semibold">' + name + '</td>' +
                  '<td>' + branch + '</td>' +
                  '<td class="text-center"><div class="attendance-time-only">' + entryField + '</div></td>' +
                  '<td class="text-center"><div class="attendance-signature"><span class="attendance-signature-line"></span><span class="attendance-signature-label">' + teacherAttendanceEscapeHtml(arrivalSignature) + '</span></div></td>' +
                  '<td class="text-center"><div class="attendance-time-only">' + exitField + '</div></td>' +
                  '<td class="text-center"><div class="attendance-signature"><span class="attendance-signature-line"></span><span class="attendance-signature-label">' + teacherAttendanceEscapeHtml(departureSignature) + '</span></div></td>' +
                  '<td class="text-center"><span class="observation-line">' + observationText + '</span></td>' +
                '</tr>'
              );
            });
          }
          cursor.setDate(cursor.getDate() + 1);
        }
        return rows.join('');
      }

      function renderTeacherAttendanceSheet() {
        const state = window.teacherAttendanceState || {};
        const sheet = document.getElementById('teacherAttendanceSheet');
        const weekId = document.getElementById('teacherAttendanceWeek') && document.getElementById('teacherAttendanceWeek').value || '';
        const week = (state.weeks || []).find(function(w) { return w.id === weekId; });
        if (!sheet || !week) {
          if (sheet) sheet.innerHTML = '<div class="alert alert-info mb-0">Sélectionnez une semaine pour afficher la fiche.</div>';
          return;
        }
        const teachers = teacherAttendanceVisibleTeachers();
        const branch = teacherAttendanceNormalizeBranch(document.getElementById('teacherAttendanceBranch') && document.getElementById('teacherAttendanceBranch').value || '');
        const branchLabel = teacherAttendanceBranchLabel(branch);
        const termLabel = 'Année scolaire ' + (state.academicYear || '—') + ' • ' + teacherAttendanceTermLabel(state.trimester);
        const countEl = document.getElementById('teacherAttendanceCount');
        const termEl = document.getElementById('teacherAttendanceTermLabel');
        const weekEl = document.getElementById('teacherAttendanceWeekLabel');
        if (countEl) countEl.textContent = teachers.length + (teachers.length === 1 ? ' enseignant' : ' enseignants');
        if (termEl) termEl.textContent = termLabel;
        if (weekEl) weekEl.textContent = 'Semaine : ' + week.label;
        if (!teachers.length) {
          sheet.innerHTML = '<div class="alert alert-warning mb-0">Aucun enseignant trouvé pour ' + teacherAttendanceEscapeHtml(branchLabel) + '. Les enseignants sont chargés automatiquement depuis <code>/users</code> avec le rôle <code>teacher</code>.</div>';
          return;
        }
        sheet.innerHTML =
          '<div class="teacher-attendance-sheet">' +
            '<div class="teacher-attendance-sheet-head">' +
              '<div class="d-flex align-items-center gap-3">' +
                '<img src="asset/img/logo_eden.png" alt="Eden Family School" style="width:58px;height:58px;object-fit:contain;">' +
                '<div>' +
                  '<div class="fw-bold" style="font-size:1.08rem;">EDEN FAMILY SCHOOL</div>' +
                  '<div class="fw-semibold">FICHE HEBDOMADAIRE DE PRÉSENCE DES ENSEIGNANTS</div>' +
                  '<div class="small text-muted">' + teacherAttendanceEscapeHtml(termLabel) + ' • ' + teacherAttendanceEscapeHtml(branchLabel) + ' • ' + teacherAttendanceEscapeHtml(week.label) + '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="table-responsive">' +
              '<table class="table teacher-attendance-table mb-0">' +
                '<thead>' +
                  '<tr>' +
                    '<th rowspan="2">N°</th>' +
                    '<th rowspan="2">Date</th>' +
                    '<th rowspan="2">Jour</th>' +
                    '<th rowspan="2">Nom de l\'enseignant</th>' +
                    '<th rowspan="2">Branche</th>' +
                    '<th colspan="2">Entrée</th>' +
                    '<th colspan="2">Sortie</th>' +
                    '<th rowspan="2">Observation (Autorité)</th>' +
                  '</tr>' +
                  '<tr>' +
                    '<th>Heure</th><th>Signature</th>' +
                    '<th>Heure</th><th>Signature</th>' +
                  '</tr>' +
                '</thead>' +
                '<tbody>' + teacherAttendanceRowsHtml(teachers, week) + '</tbody>' +
              '</table>' +
            '</div>' +
            '<div class="px-4 pt-2 small text-muted" style="font-style:italic;">Observation : réservée exclusivement à la Direction / au Responsable autorisé.</div>' +
            '<div class="p-4 teacher-attendance-signature">' +
              '<div class="teacher-attendance-signature-box">' +
                '<div class="fw-bold mb-2">Directeur / Responsable</div>' +
                '<div style="height:48px;border-bottom:1px solid #64748b;"></div>' +
                '<div class="small text-muted mt-2">Nom et signature</div>' +
                '<div class="small mt-3">Date : ____________________</div>' +
              '</div>' +
            '</div>' +
          '</div>';
      }

      async function exportTeacherAttendancePDF() {
        const state = window.teacherAttendanceState || {};
        const weekId = document.getElementById('teacherAttendanceWeek') && document.getElementById('teacherAttendanceWeek').value || '';
        const week = (state.weeks || []).find(function(w) { return w.id === weekId; });
        if (!week) {
          showNotification('Sélectionnez une semaine avant l’export PDF.', 'warning');
          return;
        }
        const teachers = teacherAttendanceVisibleTeachers();
        if (!teachers.length) {
          showNotification('Aucun enseignant à exporter pour cette branche.', 'warning');
          return;
        }
        if (typeof html2pdf === 'undefined') {
          showNotification('La bibliothèque PDF n’est pas disponible.', 'danger');
          return;
        }
        const branch = teacherAttendanceNormalizeBranch(document.getElementById('teacherAttendanceBranch') && document.getElementById('teacherAttendanceBranch').value || '');
        const branchLabel = teacherAttendanceBranchLabel(branch);
        const termLabel = 'Année scolaire ' + (state.academicYear || '—') + ' • ' + teacherAttendanceTermLabel(state.trimester);
        const rows = teacherAttendanceRowsHtml(teachers, week)
          .replace(/class="text-center"/g, 'style="padding:4px 5px;text-align:center;vertical-align:middle;line-height:1.15;border:1px solid #d7dee6;"')
          .replace(/<td>/g, '<td style="padding:4px 5px;text-align:center;vertical-align:middle;line-height:1.15;white-space:nowrap;border:1px solid #d7dee6;">')
          .replace(/class="fw-semibold"/g, 'style="font-weight:700;text-align:left;vertical-align:middle;padding:4px 6px;line-height:1.15;"')
          .replace(/<div class="attendance-block">/g, '<div style="text-align:center;line-height:1.05;">')
          .replace(/<div class="attendance-time-row">/g, '<div style="font-size:8px;font-weight:700;color:#475569;margin-bottom:3px;text-align:center;">')
          .replace(/<input type="time" class="attendance-time-input attendance-entry-time"[^>]*value="([^"]*)"[^>]*>/g, function(_, value) { return '<span style="display:inline-block;min-width:42px;height:15px;border-bottom:1px solid #64748b;vertical-align:middle;">' + (value || '____') + '</span>'; })
          .replace(/<input type="time" class="attendance-time-input attendance-exit-time"[^>]*value="([^"]*)"[^>]*>/g, function(_, value) { return '<span style="display:inline-block;min-width:42px;height:15px;border-bottom:1px solid #64748b;vertical-align:middle;">' + (value || '____') + '</span>'; })
          .replace(/<div class="attendance-signature">/g, '<div style="margin-top:4px;text-align:center;">')
          .replace(/<span class="attendance-signature-line"><\/span>/g, '<span style="display:inline-block;width:62px;height:14px;border-bottom:1px solid #64748b;"></span>')
          .replace(/<span class="attendance-signature-label">Signature<\/span>/g, '<span style="display:block;font-size:7px;color:#64748b;font-weight:600;margin-top:2px;">Signature</span>')
          .replace(/<span class="observation-line">([\s\S]*?)<\/span>/g, function(_, value) { return '<span style="display:block;width:100%;min-height:16px;border-bottom:1px solid #64748b;">' + (value || '') + '</span>'; });
        const printContainer = document.createElement('div');
        printContainer.style.width = '100%';
        printContainer.style.background = '#fff';
        printContainer.style.padding = '0';
        printContainer.innerHTML =
          '<div style="font-family:Arial,sans-serif;color:#111827;">' +
            '<div style="display:flex;align-items:center;gap:12px;border-bottom:2px solid #0f3d72;padding-bottom:4px;">' +
              '<img src="asset/img/logo_eden.png" alt="Eden Family School" style="width:54px;height:54px;object-fit:contain;">' +
              '<div>' +
                '<div style="font-size:18px;font-weight:800;color:#0f3d72;">EDEN FAMILY SCHOOL</div>' +
                '<div style="font-size:14px;font-weight:700;margin-top:3px;">FICHE HEBDOMADAIRE DE PRÉSENCE DES ENSEIGNANTS</div>' +
                '<div style="font-size:11px;color:#475569;margin-top:5px;">' + teacherAttendanceEscapeHtml(termLabel) + ' • ' + teacherAttendanceEscapeHtml(branchLabel) + '</div>' +
                '<div style="font-size:11px;color:#475569;">Semaine : ' + teacherAttendanceEscapeHtml(week.label) + '</div>' +
              '</div>' +
            '</div>' +
            '<table style="width:100%;table-layout:fixed;border-collapse:collapse;margin-top:8px;font-size:9px;">' +
              '<colgroup>' +
                '<col style="width:4%;"><col style="width:8%;"><col style="width:8%;"><col style="width:21%;"><col style="width:8%;"><col style="width:9%;"><col style="width:9%;"><col style="width:9%;"><col style="width:9%;"><col style="width:15%;">' +
              '</colgroup>' +
              '<thead style="display:table-header-group;">' +
                '<tr>' +
                  '<th rowspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:center;vertical-align:middle;">N°</th>' +
                  '<th rowspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:center;vertical-align:middle;">Date</th>' +
                  '<th rowspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:center;vertical-align:middle;">Jour</th>' +
                  '<th rowspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:left;vertical-align:middle;">Nom de l\'enseignant</th>' +
                  '<th rowspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:center;vertical-align:middle;">Branche</th>' +
                  '<th colspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:center;vertical-align:middle;">Entrée</th>' +
                  '<th colspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:center;vertical-align:middle;">Sortie</th>' +
                  '<th rowspan="2" style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:4px;text-align:center;vertical-align:middle;">Observation<br><span style="font-size:7px;">Autorité</span></th>' +
                '</tr>' +
                '<tr>' +
                  '<th style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:3px;text-align:center;">Heure</th>' +
                  '<th style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:3px;text-align:center;">Signature</th>' +
                  '<th style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:3px;text-align:center;">Heure</th>' +
                  '<th style="background:#0f3d72;color:#fff;border:1px solid #0f3d72;padding:3px;text-align:center;">Signature</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody>' + rows + '</tbody>' +
            '</table>' +
            '<div style="font-size:8px;color:#64748b;margin-top:7px;font-style:italic;">Observation : réservée exclusivement à la Direction / au Responsable autorisé.</div>' +
            '<div style="margin-top:18px;border-top:1px dashed #64748b;padding-top:10px;display:flex;justify-content:flex-end;page-break-inside:avoid;">' +
              '<div style="width:300px;text-align:center;">' +
                '<div style="font-size:12px;font-weight:700;margin-bottom:10px;">Directeur / Responsable</div>' +
                '<div style="height:44px;border-bottom:1px solid #374151;"></div>' +
                '<div style="font-size:10px;color:#64748b;margin-top:5px;">Nom et signature</div>' +
                '<div style="font-size:10px;margin-top:10px;">Date : ____________________</div>' +
              '</div>' +
            '</div>' +
          '</div>';
        document.body.appendChild(printContainer);
        try {
          const filename = 'Fiche_Presence_Enseignants_' + (branch || 'toutes-branches') + '_' + week.start + '.pdf';
          const options = {
            margin: [2, 4, 4, 4],
            filename: filename,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 1.6, useCORS: true, backgroundColor: '#ffffff', windowWidth: 1400 },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape', compress: true },
            pagebreak: { mode: ['css', 'legacy'] }
          };
          await html2pdf().set(options).from(printContainer).save();
          showNotification('Fiche PDF exportée : ' + week.label, 'success');
        } catch (error) {
          console.error('Teacher Attendance PDF error:', error);
          showNotification('Erreur export PDF : ' + (error.message || error), 'danger');
        } finally {
          printContainer.remove();
        }
      }


      function exportTeacherAttendanceXLSX() {
        const state = window.teacherAttendanceState || {};
        const weekId = document.getElementById('teacherAttendanceWeek')?.value || '';
        const week = (state.weeks || []).find(function(w) { return w.id === weekId; });
        if (!week) { showNotification('Sélectionnez une semaine avant l’export Excel.', 'warning'); return; }
        if (typeof XLSX === 'undefined') { showNotification('La bibliothèque Excel n’est pas disponible.', 'danger'); return; }
        const teachers = teacherAttendanceVisibleTeachers();
        if (!teachers.length) { showNotification('Aucun enseignant à exporter.', 'warning'); return; }
        const branch = teacherAttendanceNormalizeBranch(document.getElementById('teacherAttendanceBranch')?.value || '');
        const rows = [['N°','Date','Jour','Enseignant','Branche','Heure d’entrée','Heure de sortie','Observation de la Direction','Statut']];
        const start = teacherAttendanceParseDate(week.start);
        const end = teacherAttendanceParseDate(week.end);
        let n = 1;
        const cursor = new Date(start);
        while (cursor <= end) {
          const day = cursor.getDay();
          if (day >= 1 && day <= 5) {
            const date = teacherAttendanceIsoDate(cursor);
            teachers.forEach(function(teacher) {
              const teacherId = String(teacher.uid || teacher.id || teacher.email || teacher.name || '').trim();
              const rowKey = encodeURIComponent(date + '|' + teacherId);
              const firebaseDay = window.teacherAttendanceFirebaseRecords && window.teacherAttendanceFirebaseRecords[teacherId] && window.teacherAttendanceFirebaseRecords[teacherId][date] || {};
              const arrival = teacherAttendanceGetTimeValue(week.id, rowKey, 'entry');
              const departure = teacherAttendanceGetTimeValue(week.id, rowKey, 'exit');
              const status = !arrival ? 'Non pointé' : arrival >= '07:50' ? 'En retard' : 'À l’heure';
              rows.push([n++, date, teacherAttendanceDayName(date), teacherAttendanceTeacherName(teacher),
                teacherAttendanceBranchLabel(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || ''),
                arrival, departure, String(firebaseDay.observation || ''), status]);
            });
          }
          cursor.setDate(cursor.getDate() + 1);
        }
        try {
          const sheet = XLSX.utils.aoa_to_sheet(rows);
          sheet['!cols'] = [{wch:6},{wch:13},{wch:15},{wch:28},{wch:18},{wch:15},{wch:15},{wch:48},{wch:15}];
          const workbook = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(workbook, sheet, 'Attendance');
          const branchPart = branch || 'toutes-branches';
          XLSX.writeFile(workbook, 'Attendance_' + branchPart + '_' + week.start + '.xlsx');
          showNotification('Fichier Excel téléchargé : ' + week.label, 'success');
        } catch (error) {
          console.error('Teacher Attendance XLSX error:', error);
          showNotification('Erreur export Excel : ' + (error.message || error), 'danger');
        }
      }

      function renderTeachers() {
        const container = document.getElementById('teachersCards');

        // ═══ UI DISPLAY FIX ═══
        // Clear container before rendering
        // Check container exists
        if (!container) {
          console.error('❌ teachersCards container not found');
          return;
        }

        console.log('🎨 Rendering teachers, count:', filteredTeachers.length);

        if (filteredTeachers.length === 0) {
          container.innerHTML = '<p class="text-muted text-center">Aucun enseignant trouvé</p>';
          console.warn('⚠️  No teachers to render');
          return;
        }

        let html = '';
        filteredTeachers.forEach(teacher => {
          // ═══ FIX STUDENT COUNT ═══
          // Use uid for filtering students
          // Handle UID mismatch safely
          const teacherUid = teacher.uid || teacher.id;
          if (!teacherUid) {
            console.warn('⚠️  Teacher missing uid/id:', teacher.name);
          }

          // ═══ COUNT ASSIGNED STUDENTS ═══
          const teacherBranch = (teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || '').toString().trim().toLowerCase();
          const assignedStudents = studentsData.filter(student => {
            // Safe check for student data
            if (!student || !student.teacherId) return false;

            // Match teacherId with teacher uid/id
            const teacherMatch = student.teacherId === teacherUid || student.teacherId === teacher.id;
            
            // Match branch
            const studentBranch = (student.branch || student.branche || student.branchName || student.schoolBranch || '').toString().trim().toLowerCase();
            const branchMatch = teacherBranch ? studentBranch === teacherBranch : true;
            
            return teacherMatch && branchMatch;
          });

          const studentCount = assignedStudents.length;
          console.log('   👨‍🏫 Teacher:', teacher.name, 'UID:', teacherUid, 'Students:', studentCount);

          html += `
            <div class="col-md-6 col-lg-4 mb-3">
              <div class="card teacher-card h-100 shadow-sm" style="transition: transform 0.2s, box-shadow 0.2s; cursor: pointer;" onclick="viewTeacherDetail('${teacherUid}')">
                <div class="card-body p-3">
                  <div class="d-flex align-items-center mb-2">
                    <div class="bg-light rounded-circle p-2 me-2">
                      <i class="bi bi-person-fill-gear fs-4"></i>
                    </div>
                    <div>
                      <h6 class="mb-0">${teacher.name || 'Nom inconnu'}</h6>
                      <small class="text-muted">${teacher.email || ''}</small>
                    </div>
                  </div>
                  <div class="small">
                    <div><i class="bi bi-telephone me-1"></i> ${teacher.phone || 'N/A'}</div>
                    <div><i class="bi bi-book me-1"></i> ${teacher.subject || 'Matière non renseignée'}</div>
                    <div><i class="bi bi-people-fill me-1"></i> ${studentCount} élève(s)</div>
                    <div><span class="badge ${teacher.status === 'active' ? 'bg-success' : 'bg-secondary'}">${teacher.status === 'active' ? 'Actif' : 'Inactif'}</span></div>
                  </div>
                </div>
                <div class="card-footer bg-transparent p-2 text-end">
                  <button class="btn btn-sm btn-outline-primary" onclick="event.stopPropagation(); viewTeacherDetail('${teacherUid}')">Voir détails</button>
                </div>
              </div>
            </div>
          `;
        });

        container.innerHTML = html;
        console.log('✅ Teachers rendered successfully');
      }

      function renderAssignments() {
        const container = document.getElementById('assignmentsList');
        if (!container) return;
        const visibleAssignments = assignmentsData.filter(secretaryRecordMatchesActiveYear);
        if (visibleAssignments.length === 0) {
          container.innerHTML = `<div class="academic-empty-state">
            <i class="bi bi-inbox"></i>
            <p>Aucun devoir assigné pour l'année scolaire active</p>
          </div>`;
          return;
        }
        let html = '<div class="academic-cards-grid">';
        visibleAssignments.forEach(a => {
          const dueDateObj = a.dueDate ? new Date(a.dueDate) : null;
          html += `<div class="academic-card">
            <div class="academic-card-icon">
              <i class="bi bi-clipboard-check"></i>
            </div>
            <div class="academic-card-content">
              <div class="academic-card-title">${a.title || 'Devoir sans titre'}</div>
              ${a.description ? `<p class="academic-card-description">${a.description}</p>` : ''}
              <div class="academic-card-meta">
                <span class="academic-badge class"><i class="bi bi-building-fill"></i> ${a.classes}</span>
                <span class="academic-badge subject"><i class="bi bi-book"></i> ${a.subject}</span>
                ${dueDateObj ? `<span class="academic-badge date"><i class="bi bi-calendar"></i> ${dueDateObj.toLocaleDateString('fr-FR')}</span>` : ''}
              </div>
            </div>
            <div class="academic-card-actions">
              ${a.fileUrl ? `<a href="${a.fileUrl}" target="_blank" class="academic-card-action-btn"><i class="bi bi-download"></i> Fichier</a>` : ''}
              <button class="academic-card-action-btn" onclick="editAssignment('${a.id}')"><i class="bi bi-pencil"></i> Éditer</button>
              <button class="academic-card-action-btn danger" onclick="deleteAssignment('${a.id}')"><i class="bi bi-trash"></i> Supprimer</button>
            </div>
          </div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      }

      function renderTests() {
        const container = document.getElementById('testsList');
        if (!container) return;
        const visibleTests = testsData.filter(secretaryRecordMatchesActiveYear);
        if (visibleTests.length === 0) {
          container.innerHTML = `<div class="academic-empty-state">
            <i class="bi bi-file-text"></i>
            <p>Aucun test pour l'année scolaire active</p>
          </div>`;
          return;
        }
        let html = '<div class="academic-cards-grid">';
        visibleTests.forEach(t => {
          const dateObj = t.date ? new Date(t.date) : null;
          html += `<div class="academic-card">
            <div class="academic-card-icon">
              <i class="bi bi-file-text"></i>
            </div>
            <div class="academic-card-content">
              <div class="academic-card-title">${t.title || 'Test sans titre'}</div>
              ${t.description ? `<p class="academic-card-description">${t.description}</p>` : ''}
              <div class="academic-card-meta">
                <span class="academic-badge class"><i class="bi bi-building-fill"></i> ${t.classes}</span>
                <span class="academic-badge subject"><i class="bi bi-book"></i> ${t.subject}</span>
                ${dateObj ? `<span class="academic-badge date"><i class="bi bi-calendar"></i> ${dateObj.toLocaleDateString('fr-FR')}</span>` : ''}
              </div>
            </div>
            <div class="academic-card-actions">
              ${t.fileUrl ? `<a href="${t.fileUrl}" target="_blank" class="academic-card-action-btn"><i class="bi bi-download"></i> Fichier</a>` : ''}
              <button class="academic-card-action-btn" onclick="editTest('${t.id}')"><i class="bi bi-pencil"></i> Éditer</button>
              <button class="academic-card-action-btn danger" onclick="deleteTest('${t.id}')"><i class="bi bi-trash"></i> Supprimer</button>
            </div>
          </div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      }

      function renderExams() {
        const container = document.getElementById('examsList');
        if (!container) return;
        const visibleExams = examsData.filter(secretaryRecordMatchesActiveYear);
        if (visibleExams.length === 0) {
          container.innerHTML = `<div class="academic-empty-state">
            <i class="bi bi-pen"></i>
            <p>Aucun examen pour l'année scolaire active</p>
          </div>`;
          return;
        }
        let html = '<div class="academic-cards-grid">';
        visibleExams.forEach(e => {
          const dateObj = e.date ? new Date(e.date) : null;
          html += `<div class="academic-card">
            <div class="academic-card-icon">
              <i class="bi bi-pen"></i>
            </div>
            <div class="academic-card-content">
              <div class="academic-card-title">${e.title || 'Examen sans titre'}</div>
              ${e.description ? `<p class="academic-card-description">${e.description}</p>` : ''}
              <div class="academic-card-meta">
                <span class="academic-badge class"><i class="bi bi-building-fill"></i> ${e.classes}</span>
                <span class="academic-badge subject"><i class="bi bi-book"></i> ${e.subject}</span>
                ${dateObj ? `<span class="academic-badge date"><i class="bi bi-calendar"></i> ${dateObj.toLocaleDateString('fr-FR')}</span>` : ''}
                ${e.room ? `<span class="academic-badge"><i class="bi bi-door-closed"></i> Salle ${e.room}</span>` : ''}
                ${e.duration ? `<span class="academic-badge"><i class="bi bi-hourglass"></i> ${e.duration} min</span>` : ''}
              </div>
            </div>
            <div class="academic-card-actions">
              ${e.fileUrl ? `<a href="${e.fileUrl}" target="_blank" class="academic-card-action-btn"><i class="bi bi-download"></i> Fichier</a>` : ''}
              <button class="academic-card-action-btn" onclick="editExam('${e.id}')"><i class="bi bi-pencil"></i> Éditer</button>
              <button class="academic-card-action-btn danger" onclick="deleteExam('${e.id}')"><i class="bi bi-trash"></i> Supprimer</button>
            </div>
          </div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      }

      function renderVacationWorks() {
        const container = document.getElementById('vacationList');
        if (!container) return;
        const visibleVacationWorks = vacationWorksData.filter(secretaryRecordMatchesActiveYear);
        if (visibleVacationWorks.length === 0) {
          container.innerHTML = `<div class="academic-empty-state">
            <i class="bi bi-sun"></i>
            <p>Aucun travail de vacances pour l'année scolaire active</p>
          </div>`;
          return;
        }
        let html = '<div class="academic-cards-grid">';
        visibleVacationWorks.forEach(v => {
          const deadlineObj = v.deadline ? new Date(v.deadline) : null;
          html += `<div class="academic-card">
            <div class="academic-card-icon">
              <i class="bi bi-sun"></i>
            </div>
            <div class="academic-card-content">
              <div class="academic-card-title">${v.title || 'Travail sans titre'}</div>
              ${v.description ? `<p class="academic-card-description">${v.description}</p>` : ''}
              <div class="academic-card-meta">
                <span class="academic-badge class"><i class="bi bi-building-fill"></i> ${v.classes}</span>
                <span class="academic-badge subject"><i class="bi bi-book"></i> ${v.subject}</span>
                ${v.type ? `<span class="academic-badge"><i class="bi bi-tag"></i> ${v.type}</span>` : ''}
                ${v.period ? `<span class="academic-badge"><i class="bi bi-calendar-event"></i> ${v.period}</span>` : ''}
                ${deadlineObj ? `<span class="academic-badge date"><i class="bi bi-alarm"></i> ${deadlineObj.toLocaleDateString('fr-FR')}</span>` : ''}
              </div>
            </div>
            <div class="academic-card-actions">
              ${v.fileUrl ? `<a href="${v.fileUrl}" target="_blank" class="academic-card-action-btn"><i class="bi bi-download"></i> Fichier</a>` : ''}
              <button class="academic-card-action-btn" onclick="editVacationWork('${v.id}')"><i class="bi bi-pencil"></i> Éditer</button>
              <button class="academic-card-action-btn danger" onclick="deleteVacationWork('${v.id}')"><i class="bi bi-trash"></i> Supprimer</button>
            </div>
          </div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      }

      function renderBooks() {
        const container = document.getElementById('libraryBooks');
        if (!container) return;
        if (filteredBooks.length === 0) {
          container.innerHTML = '<p class="text-muted">Aucun livre.</p>';
          return;
        }
        let html = '';
        filteredBooks.forEach(b => {
          html += `<div class="col-md-4">
            <div class="book-card">
              <img src="${b.coverUrl || 'https://via.placeholder.com/150'}" class="book-cover" alt="couverture">
              <h6>${b.title}</h6>
              <p>${b.author}</p>
              <p><small>${b.category || ''}</small></p>
              ${b.fileUrl ? `<a href="${b.fileUrl}" target="_blank" class="btn btn-sm btn-primary">Lire</a>` : ''}
            </div>
          </div>`;
        });
        container.innerHTML = html;
      }

      function getActivityText(a) {
        if (!a || typeof a !== 'object') return 'Activité enregistrée';
        const candidates = [a.description, a.message, a.action, a.activity, a.title, a.text, a.details, a.label, a.event, a.type];
        const value = candidates.find(v => v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim().toLowerCase() !== 'undefined');
        if (value) return String(value).trim();
        if (a.userName || a.email) return `Activité de ${a.userName || a.email}`;
        if (a.entity || a.entityName) return `Activité : ${a.entity || a.entityName}`;
        return 'Activité enregistrée';
      }

      function getActivityTimestamp(a) {
        if (!a || typeof a !== 'object') return null;
        const candidates = [a.timestamp, a.createdAt, a.date, a.created_at, a.time, a.updatedAt];
        for (const value of candidates) {
          if (value && typeof value === 'object' && value.seconds) return new Date(value.seconds * 1000);
          if (typeof value === 'number' && !isNaN(value)) return new Date(value < 10000000000 ? value * 1000 : value);
          if (typeof value === 'string' && value.trim()) {
            const d = new Date(value);
            if (!isNaN(d.getTime())) return d;
          }
        }
        return null;
      }

      function renderActivities() {
        const container = document.getElementById('activitiesList');
        if (!container) return;
        if (!Array.isArray(activitiesData) || activitiesData.length === 0) {
          container.innerHTML = '<div class="alert alert-light border mb-0">Aucune activité.</div>';
          return;
        }
        const rows = [...activitiesData].sort((a, b) => (getActivityTimestamp(b)?.getTime() || 0) - (getActivityTimestamp(a)?.getTime() || 0)).slice(0, 50);
        let html = '<div class="list-group">';
        rows.forEach((a, index) => {
          const text = getActivityText(a);
          const date = getActivityTimestamp(a);
          const dateLabel = date ? date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' }) : 'Date non disponible';
          const rawAction = String(a.type || a.action || '').toLowerCase();
          const icon = (rawAction.includes('delete') || rawAction.includes('supprim')) ? 'bi-trash3' : 'bi-check2-circle';
          const actor = a.userName || a.email || a.createdByName || a.createdBy || '';
          html += `<div class="list-group-item activity-item" data-activity-index="${index}"><div class="d-flex align-items-start gap-3"><div class="activity-icon"><i class="bi ${icon}"></i></div><div class="flex-grow-1"><div class="fw-semibold">${escapeHtml(text)}</div><div class="small text-muted mt-1"><i class="bi bi-clock me-1"></i>${escapeHtml(dateLabel)}${actor ? ` · ${escapeHtml(String(actor))}` : ''}</div></div></div></div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      }

      function renderConversations() {
        const convList = document.getElementById('conversationsList');
        if (!convList) return;
        const userIds = new Set();
        messagesData.forEach(m => {
          if (m.senderId === currentUser?.uid) userIds.add(m.receiverId);
          if (m.receiverId === currentUser?.uid) userIds.add(m.senderId);
        });
        let html = '';
        userIds.forEach(uid => {
          const user = usersData.find(u => u.id === uid) || { email: uid, name: uid };
          const lastMsg = messagesData
            .filter(m => (m.senderId === uid || m.receiverId === uid))
            .sort((a, b) => b.timestamp - a.timestamp)[0];
          const unread = messagesData.filter(m => m.senderId === uid && m.receiverId === currentUser?.uid && !m.read).length;
          const timeLabel = lastMsg?.timestamp
            ? new Date(lastMsg.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
            : '';
          html += `
            <button class="list-group-item list-group-item-action border-0 px-3 py-2"
                    onclick="loadConversation('${uid}')" style="text-align:left;">
              <div class="d-flex align-items-center gap-2">
                <div style="width:38px;height:38px;border-radius:50%;background:var(--secondary);
                            display:flex;align-items:center;justify-content:center;
                            color:#fff;font-weight:700;flex-shrink:0;font-size:.85rem;">
                  ${(user.name || user.email || uid).charAt(0).toUpperCase()}
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="d-flex justify-content-between">
                    <strong class="text-truncate" style="font-size:.88rem;">
                      ${user.name || user.email || uid}
                    </strong>
                    <small class="text-muted ms-2">${timeLabel}</small>
                  </div>
                  <div class="text-muted text-truncate" style="font-size:.78rem;">
                    ${lastMsg?.content || ''}
                  </div>
                </div>
                ${unread > 0 ? `<span class="badge bg-primary rounded-pill">${unread}</span>` : ''}
              </div>
            </button>`;
        });
        convList.innerHTML = html || '<div class="text-center text-muted p-4 small">Aucune conversation</div>';
      }

      function filterConversations() {
        const searchValue = (document.getElementById('conversationSearch')?.value || '').toLowerCase().trim();
        const convList = document.getElementById('conversationsList');
        if (!convList) return;

        const conversationUsers = Array.from(new Set(messagesData.flatMap(m => {
          if (m.senderId === currentUser?.uid) return [m.receiverId];
          if (m.receiverId === currentUser?.uid) return [m.senderId];
          return [];
        })));

        let html = '';

        conversationUsers.forEach(uid => {
          const user = usersData.find(u => u.id === uid) || { email: uid, name: uid };
          const userLabel = `${user.name || ''} ${user.email || ''}`.toLowerCase();
          if (searchValue && !userLabel.includes(searchValue)) return;

          const lastMsg = messagesData
            .filter(m => (m.senderId === uid || m.receiverId === uid))
            .sort((a, b) => b.timestamp - a.timestamp)[0];
          const unread = messagesData.filter(m => m.senderId === uid && m.receiverId === currentUser?.uid && !m.read).length;
          const timeLabel = lastMsg?.timestamp
            ? new Date(lastMsg.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
            : '';

          html += `
            <button class="list-group-item list-group-item-action border-0 px-3 py-2"
                    onclick="loadConversation('${uid}')" style="text-align:left;">
              <div class="d-flex align-items-center gap-2">
                <div style="width:38px;height:38px;border-radius:50%;background:var(--secondary);
                            display:flex;align-items:center;justify-content:center;
                            color:#fff;font-weight:700;flex-shrink:0;font-size:.85rem;">
                  ${(user.name || user.email || uid).charAt(0).toUpperCase()}
                </div>
                <div style="flex:1;min-width:0;">
                  <div class="d-flex justify-content-between">
                    <strong class="text-truncate" style="font-size:.88rem;">
                      ${user.name || user.email || uid}
                    </strong>
                    <small class="text-muted ms-2">${timeLabel}</small>
                  </div>
                  <div class="text-muted text-truncate" style="font-size:.78rem;">
                    ${lastMsg?.content || ''}
                  </div>
                </div>
                ${unread > 0 ? `<span class="badge bg-primary rounded-pill">${unread}</span>` : ''}
              </div>
            </button>`;
        });

        convList.innerHTML = html || '<div class="text-center text-muted p-4 small">Aucune conversation</div>';
      }

      function loadConversation(otherUserId) {
        const thread = document.getElementById('messageThread');
        const filtered = messagesData
          .filter(m => (m.senderId === currentUser?.uid && m.receiverId === otherUserId) ||
                       (m.senderId === otherUserId && m.receiverId === currentUser?.uid))
          .sort((a, b) => a.timestamp - b.timestamp);
        let html = '';
        filtered.forEach(m => {
          const isMine = m.senderId === currentUser?.uid;
          const time = m.timestamp
            ? new Date(m.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
            : '';
          html += `
            <div style="display:flex;justify-content:${isMine ? 'flex-end' : 'flex-start'};margin-bottom:10px;">
              <div style="max-width:70%;padding:9px 14px;border-radius:${isMine ? '14px 14px 4px 14px' : '14px 14px 14px 4px'};
                          background:${isMine ? 'var(--secondary)' : '#fff'};
                          color:${isMine ? '#fff' : 'var(--dark)'};
                          box-shadow:0 1px 4px rgba(0,0,0,.1);font-size:.88rem;">
                ${m.content}
                <div style="font-size:.7rem;opacity:.65;margin-top:4px;text-align:right;">${time}</div>
              </div>
            </div>`;
        });
        thread.innerHTML = html || '<div class="text-center text-muted mt-4 small">Aucun message</div>';
        thread.scrollTop = thread.scrollHeight;
        document.getElementById('newMessageText').dataset.recipient = otherUserId;
        filtered.filter(m => m.senderId === otherUserId && !m.read).forEach(m => {
          database.ref('messages/' + m.id).update({ read: true });
        });
      }

      function sendMessage() {
        const recipientId = document.getElementById('newMessageText').dataset.recipient;
        const content = document.getElementById('newMessageText').value;
        if (!recipientId || !content) return;
        const msg = {
          senderId: currentUser.uid,
          receiverId: recipientId,
          content: content,
          timestamp: Date.now(),
          read: false
        };
        database.ref('messages').push(msg).then(() => {
          document.getElementById('newMessageText').value = '';
          showNotification('Message envoyé', 'success');
        });
      }

      function populateRecipientSelect() {
        const select = document.getElementById('messageRecipient');
        if (!select) return;
        let html = '<option value="">Sélectionner</option>';
        usersData.filter(u => u.id !== currentUser?.uid).forEach(u => {
          html += `<option value="${u.id}">${u.email || u.id}</option>`;
        });
        select.innerHTML = html;
      }

      function openNewMessageModal() {
        const modal = new bootstrap.Modal(document.getElementById('newMessageModal'));
        modal.show();
      }

      document.getElementById('newMessageForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const recipient = document.getElementById('messageRecipient').value;
        const content = document.getElementById('messageContent').value;
        if (!recipient || !content) return;
        const msg = {
          senderId: currentUser.uid,
          receiverId: recipient,
          content: content,
          timestamp: Date.now(),
          read: false
        };
        database.ref('messages').push(msg).then(() => {
          bootstrap.Modal.getInstance(document.getElementById('newMessageModal')).hide();
          showNotification('Message envoyé', 'success');
        });
      });

      // Fonctions pour les profils
      function viewStudentProfile(id) {
        const student = studentsData.find(s => s.id === id);
        if (!student) return;
        // Afficher une modal simple
        alert(JSON.stringify(student, null, 2));
      }

      function viewTeacherDetail(id) {
        const teacher = teachersData.find(t => t.uid === id || t.id === id);
        if (!teacher) return;
        currentDetailTeacherId = teacher.uid || id;
        document.getElementById('detailTeacherName').textContent = teacher.name || 'Nom inconnu';
        document.getElementById('detailTeacherEmail').textContent = teacher.email || '';

        // classes assignées
        const assigned = teacher.classes ? (Array.isArray(teacher.classes) ? teacher.classes : (''+teacher.classes).split(',').map(s=>s.trim())) : [];
        const teacherBranch = normalizeKey(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || '');
        const branchClasses = typeof window.getSecretaryClassesForBranch === 'function'
          ? window.getSecretaryClassesForBranch(teacherBranch)
          : (classesData || []).filter(c => normalizeKey(c.branch || c.branche || c.branchName || c.schoolBranch || '') === teacherBranch);
        const select = document.getElementById('detailTeacherClasses');
        if (select) {
          let opts = '';
          if (!branchClasses.length) {
            opts = '<option value="">Aucune classe créée pour cette branche</option>';
          } else {
            branchClasses.sort((a,b)=> (a.name||'').localeCompare(b.name||'')).forEach(c => {
              const className = c.name || c.className || c.class || c.classe || c.id;
              opts += `<option value="${className}" ${assigned.includes(className) ? 'selected' : ''}>${className} (${c.level || 'N/A'})</option>`;
            });
          }
          select.innerHTML = opts;
        }

        const studentCount = studentsData.filter(s => {
          const studentBranch = normalizeKey(s.branch || s.branche || s.branchName || s.schoolBranch || '');
          return s.teacherId === currentDetailTeacherId && studentBranch === teacherBranch;
        }).length;
        document.getElementById('detailStudentCount').textContent = studentCount;

        const validAssigned = assigned.filter(name => branchClasses.some(c => {
          const cn = c.name || c.className || c.class || c.classe || c.id;
          return normalizeKey(cn) === normalizeKey(name);
        }));
        updateClassSelectorForDetail([...new Set(validAssigned)]);
        const modal = new bootstrap.Modal(document.getElementById('teacherDetailModal'));
        modal.show();
      }

      function updateClassSelectorForDetail(assignedClasses) {
        const selector = document.getElementById('detailClassSelector');
        if (!assignedClasses || assignedClasses.length === 0) {
          selector.innerHTML = '<option value="">Aucune classe assignée</option>';
          document.getElementById('detailStudentsList').innerHTML = '<p class="text-muted">Sélectionnez une classe pour voir les élèves</p>';
          return;
        }
        let options = '<option value="">-- Choisir une classe --</option>';
        assignedClasses.forEach(c => {
          options += `<option value="${c}">${c}</option>`;
        });
        selector.innerHTML = options;
        if (assignedClasses.length > 0) {
          selector.value = assignedClasses[0];
          loadStudentsForDetailClass();
        }
      }

      function loadStudentsForDetailClass() {
        const className = document.getElementById('detailClassSelector').value;
        const container = document.getElementById('detailStudentsList');
        const infoElement = document.getElementById('classAssignmentInfo');

        if (!className) {
          container.innerHTML = '<p class="text-muted">Sélectionnez une classe pour voir les élèves</p>';
          infoElement.textContent = 'Sélectionnez une classe pour voir les détails d\'assignation';
          const percentEl = document.getElementById('detailProgressPercent'); if (percentEl) percentEl.textContent = '0%';
          const bar = document.getElementById('detailProgressBar'); if (bar) { bar.style.width = '0%'; bar.setAttribute('aria-valuenow', '0'); }
          const progressText = document.getElementById('detailProgressText'); if (progressText) progressText.textContent = '0 élève attribué sur 0';
          const missingCount = document.getElementById('detailMissingCount'); if (missingCount) missingCount.textContent = '0';
          const unassignedList = document.getElementById('detailUnassignedStudents'); if (unassignedList) unassignedList.innerHTML = '<span class="text-muted">Choisissez une classe pour afficher les élèves sans enseignant.</span>';
          return;
        }

        const teacher = teachersData.find(t => t.uid === currentDetailTeacherId || t.id === currentDetailTeacherId);
        if (!teacher) {
          container.innerHTML = '<p class="text-danger">Enseignant non trouvé</p>';
          return;
        }

        const teacherBranch = secretaryNormalizeBranch(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || '');
        // Utiliser le même filtre strict que la liste officielle de la classe :
        // classe + branche doivent correspondre ensemble. Ne pas fusionner les alias historiques.
        const classStudents = studentsData.filter(s => {
          if (isStudentPendingDeliberationAssignment(s)) return false;
          if (!secretaryStudentMatchesClass(s, className, teacherBranch)) return false;
          const studentBranch = secretaryStudentBranch(s);
          return !teacherBranch || studentBranch === teacherBranch;
        });
        const assignedToThisTeacher = classStudents.filter(s => s.teacherId === currentDetailTeacherId).length;
        const totalStudents = classStudents.length;

        // Update assignment info
        if (totalStudents > 0) {
          const percentage = Math.round((assignedToThisTeacher / totalStudents) * 100);
          infoElement.innerHTML = `<strong>${className}:</strong> ${assignedToThisTeacher}/${totalStudents} élèves assignés (${percentage}%)`;
        } else {
          infoElement.textContent = `Classe ${className}: Aucun élève trouvé`;
        }

        if (classStudents.length === 0) {
          container.innerHTML = '<p class="text-muted">Aucun élève dans cette classe</p>';
          const percentEl = document.getElementById('detailProgressPercent'); if (percentEl) percentEl.textContent = '0%';
          const bar = document.getElementById('detailProgressBar'); if (bar) { bar.style.width = '0%'; bar.setAttribute('aria-valuenow', '0'); }
          const progressText = document.getElementById('detailProgressText'); if (progressText) progressText.textContent = '0 élève attribué sur 0';
          const missingCount = document.getElementById('detailMissingCount'); if (missingCount) missingCount.textContent = '0';
          const unassignedList = document.getElementById('detailUnassignedStudents'); if (unassignedList) unassignedList.innerHTML = '<span class="text-muted">Aucun élève à afficher.</span>';
        } else {
          let html = '<div class="student-assignment-list">';
          classStudents.forEach(s => {
            const isAssigned = String(s.teacherId || '') === String(currentDetailTeacherId || '');
            const assignedTeacher = s.teacherId ? teachersData.find(t => String(t.uid || t.id) === String(s.teacherId)) : null;
            const hasAnyTeacher = Boolean(s.teacherId || s.teacherName);
            const statusLabel = isAssigned ? 'Assigné à cet enseignant' : (hasAnyTeacher ? 'Assigné à ' + (assignedTeacher?.name || s.teacherName || 'un autre enseignant') : 'Non assigné');
            const statusBgColor = isAssigned ? 'bg-success-subtle' : (hasAnyTeacher ? 'bg-info-subtle' : 'bg-warning-subtle');
            
            html += `
              <div class="list-group-item d-flex justify-content-between align-items-center py-2 ${statusBgColor}" style="border-left: 3px solid ${isAssigned ? '#198754' : '#ccc'};">
                <div style="flex: 1;">
                  <label style="margin: 0; cursor: pointer; display: flex; align-items: center; gap: 8px;">
                    <input type="checkbox" class="student-checkbox" data-student-id="${s.id}" ${isAssigned ? 'checked' : ''} />
                    <span>${s.name}</span>
                    <span class="badge ${isAssigned ? 'bg-success' : 'bg-secondary'} ms-2">${statusLabel}</span>
                  </label>
                </div>
              </div>`;
          });
          html += '</div>';
          container.innerHTML = html;
          
          // Add event listeners to checkboxes
          document.querySelectorAll('.student-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
              const studentId = e.target.dataset.studentId;
              const shouldAssign = e.target.checked;
              if (shouldAssign) {
                assignStudentToTeacher(studentId, currentDetailTeacherId);
              } else {
                unassignStudentFromTeacher(studentId);
              }
            });
          });
          
          const assignedCount = classStudents.filter(s => Boolean(s.teacherId || s.teacherName)).length;
          const unassignedStudents = classStudents.filter(s => !s.teacherId && !s.teacherName);
          const percent = classStudents.length ? Math.round((assignedCount / classStudents.length) * 100) : 0;
          const percentEl = document.getElementById('detailProgressPercent');
          const bar = document.getElementById('detailProgressBar');
          const progressText = document.getElementById('detailProgressText');
          const missingCount = document.getElementById('detailMissingCount');
          const unassignedList = document.getElementById('detailUnassignedStudents');
          if (percentEl) percentEl.textContent = percent + '%';
          if (bar) {
            bar.style.width = percent + '%';
            bar.setAttribute('aria-valuenow', String(percent));
            bar.classList.toggle('bg-danger', percent < 50);
            bar.classList.toggle('bg-warning', percent >= 50 && percent < 100);
            bar.classList.toggle('bg-success', percent === 100);
          }
          if (progressText) progressText.textContent = `${assignedCount} élève(s) attribué(s) sur ${classStudents.length}`;
          if (missingCount) missingCount.textContent = String(unassignedStudents.length);
          if (unassignedList) {
            if (!unassignedStudents.length) {
              unassignedList.innerHTML = '<span class="text-success"><i class="bi bi-check-circle me-1"></i>Tous les élèves de cette classe ont un enseignant.</span>';
            } else {
              unassignedList.innerHTML = unassignedStudents.map((student, index) => {
                const name = String(student.name || student.fullName || student.nomPrenom || 'Élève sans nom').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
                return `<div class="d-flex align-items-center gap-2 py-1 border-bottom"><span class="text-muted">${index + 1}.</span><i class="bi bi-person-x text-warning"></i><span>${name}</span></div>`;
              }).join('');
            }
          }
        }
      }

      async function removeAllStudentsFromTeacher() {
        const button = document.getElementById('removeAllStudentsButton');
        const spinner = document.getElementById('removeAllStudentsSpinner');

        if (button) button.disabled = true;
        if (spinner) spinner.classList.remove('d-none');

        try {
          const teacher = teachersData.find(t => t.uid === currentDetailTeacherId || t.id === currentDetailTeacherId);
          if (!teacher) {
            throw new Error('Enseignant introuvable');
          }
          const teacherUid = teacher.uid || teacher.id;
          if (!teacherUid) {
            throw new Error('Identifiant enseignant manquant');
          }

          const className = document.getElementById('detailClassSelector').value;
          const classToUse = className || (Array.isArray(teacher.classes) ? teacher.classes[0] : (teacher.classes || '').toString().trim());
          const branchToUse = (teacher.branch || '').toString().toLowerCase().trim();

          let studentsToRemove = studentsData.filter(s => s.teacherId === teacherUid);

          studentsToRemove = studentsToRemove.filter(s => {
            const sBranch = (s.branch || '').toString().toLowerCase().trim();
            const sClasses = Array.isArray(s.classes) ? s.classes : (s.classes || '').toString().split(',').map(c => c.trim());
            const sClassMatch = classToUse ? sClasses.some(sc => sc.toString().toLowerCase().trim() === classToUse.toString().toLowerCase().trim()) : true;
            const sBranchMatch = branchToUse ? sBranch === branchToUse : true;
            return sClassMatch && sBranchMatch;
          });

          const total = studentsToRemove.length;
          if (total === 0) {
            showNotification('Aucun élève à retirer pour cet enseignant', 'info');
            return;
          }

          const confirmRemove = confirm(`Vous allez retirer ${total} élève(s). Continuer ?`);
          if (!confirmRemove) {
            return;
          }

          const updates = studentsToRemove.map(student => {
            return database.ref('students/' + student.id).update({
              teacherId: null,
              teacherName: null
            });
          });

          await Promise.all(updates);

          await database.ref('logs/removals').push({
            teacherId: teacherUid,
            teacherName: teacher.name || '',
            removedStudentsCount: total,
            date: new Date().toISOString()
          });

          showNotification('Tous les élèves ont été retirés', 'success');

          // Actualiser l'interface
          await loadStudents(currentUser?.uid);
          loadTeachersFromUsers();
          loadStudentsForDetailClass();

        } catch (err) {
          console.error('Erreur removeAllStudentsFromTeacher:', err);
          showNotification('Erreur: ' + (err.message || err), 'danger');
        } finally {
          if (button) button.disabled = false;
          if (spinner) spinner.classList.add('d-none');
        }
      }

      function updateTeacherClasses() {
        if (!currentDetailTeacherId) return;
        const selected = Array.from(document.getElementById('detailTeacherClasses').selectedOptions).map(o => o.value);
        const classesArray = selected;
        database.ref('users/' + currentDetailTeacherId).update({ classes: classesArray })
          .then(() => {
            updateClassSelectorForDetail(selected);
            showNotification('Classes mises à jour', 'success');
          })
          .catch(err => showNotification('Erreur: ' + err.message, 'danger'));
      }

      async function assignClassStudentsToTeacher() {
        if (!currentDetailTeacherId) return showNotification('Aucun enseignant sélectionné', 'warning');
        const className = document.getElementById('detailClassSelector').value;
        if (!className) return showNotification('Choisissez une classe d\'abord', 'warning');

        const teacher = teachersData.find(t => t.uid === currentDetailTeacherId || t.id === currentDetailTeacherId);
        if (!teacher) return showNotification('Enseignant non trouvé', 'danger');

        // Get teacher's branch for filtering
        const teacherBranch = normalizeKey(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch);

        // Filter students by both class name AND branch to avoid mixing students from different branches with same class name
        const classRecords = Array.isArray(classesData) ? classesData : [];
        const selectedClassRecord = classRecords.find(c => normalizeKey(c.name || c.className || c.class || c.classe || c.id) === normalizeKey(className));
        const studentsToAssign = studentsData.filter(s => {
          const values = [];
          const add = value => {
            if (Array.isArray(value)) value.forEach(add);
            else if (value && typeof value === 'object') ['name','className','class','classe','id'].forEach(k => add(value[k]));
            else if (value != null && String(value).trim()) values.push(String(value).trim());
          };
          ['class','classe','className','class_name','classroom','classId','classID','classeId','classeID','classes','assignedClass','assignedClasses'].forEach(k => add(s[k]));
          const keys = new Set(values.map(normalizeKey));
          values.forEach(value => {
            const record = classRecords.find(c => normalizeKey(c.id || '') === normalizeKey(value));
            if (record) keys.add(normalizeKey(record.name || record.className || record.class || record.classe || ''));
          });
          if (!keys.has(normalizeKey(className))) return false;
          let studentBranch = normalizeKey(s.branch || s.branche || s.branchName || s.schoolBranch || '');
          if (!studentBranch) studentBranch = normalizeKey(selectedClassRecord?.branch || selectedClassRecord?.branche || selectedClassRecord?.branchName || selectedClassRecord?.schoolBranch || '');
          return !teacherBranch || studentBranch === teacherBranch;
        });

        if (!studentsToAssign.length) {
          const branchInfo = teacherBranch ? ` dans la branche ${teacherBranch}` : '';
          return showNotification(`Aucun élève trouvé pour la classe ${className}${branchInfo}`, 'warning');
        }

        // Assign all students individually
        const updates = {};
        const linkedTeacherId = currentDetailTeacherId;
        const teacherName = teacher ? teacher.name : 'Unknown';
        
        studentsToAssign.forEach(s => {
          updates[`students/${s.id}/teacherId`] = linkedTeacherId;
          updates[`students/${s.id}/teacherName`] = teacherName;
        });

        // Also add this class to teacher's assigned classes if not already there
        const currentClasses = teacher.classes ? (Array.isArray(teacher.classes) ? teacher.classes : (''+teacher.classes).split(',').map(s=>s.trim())) : [];
        if (!currentClasses.includes(className)) {
          currentClasses.push(className);
          updates[`users/${currentDetailTeacherId}/classes`] = currentClasses;
        }

        try {
          await database.ref().update(updates);
          showNotification(`Classe ${className} assignée à l'enseignant (${studentsToAssign.length} élève(s))`, 'success');
          loadStudentsForDetailClass();
          // Refresh teacher data
          loadTeachersFromUsers();
        } catch (err) {
          showNotification('Erreur: ' + err.message, 'danger');
        }
      }

      async function assignStudentToTeacher(studentId, teacherId) {
        try {
          const teacher = teachersData.find(t => t.uid === teacherId || t.id === teacherId);
          if (!teacher) {
            showNotification('Enseignant non trouvé', 'danger');
            return;
          }

          const student = studentsData.find(s => s.id === studentId);
          if (!student) {
            showNotification('Élève non trouvé', 'danger');
            return;
          }

          // Validate class/branch match with normalization
          const teacherClass = normalizeKey(teacher.class || teacher.classes || teacher.classe);
          const teacherBranch = normalizeKey(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch);
          const studentClass = normalizeKey(student.class || student.classes || student.classe);
          const studentBranch = normalizeKey(student.branch || student.branche || student.branchName || student.schoolBranch);

          if (studentClass !== teacherClass || studentBranch !== teacherBranch) {
            showNotification(`Refusé: ${student.name} n'a pas la même classe/branche (${studentBranch}) que l'enseignant (${teacherBranch})`, 'warning');
            return;
          }

          const linkedTeacherId = teacher.uid || teacher.id;
          const teacherName = teacher.name || 'Unknown';

          await database.ref('students/' + studentId).update({
            teacherId: linkedTeacherId,
            teacherName: teacherName
          });

          // Update local data
          student.teacherId = linkedTeacherId;
          student.teacherName = teacherName;

          showNotification(`Élève ${student.name} assigné à ${teacherName}`, 'success');
        } catch (err) {
          showNotification('Erreur: ' + err.message, 'danger');
        }
      }

      async function unassignStudentFromTeacher(studentId) {
        try {
          await database.ref('students/' + studentId).update({ 
            teacherId: null,
            teacherName: null
          });
          
          // Update local data
          const student = studentsData.find(s => s.id === studentId);
          if (student) {
            student.teacherId = null;
            student.teacherName = null;
          }
          showNotification('Élève désassigné', 'success');
        } catch (err) {
          showNotification('Erreur: ' + err.message, 'danger');
        }
      }

      // Simuler des données de bulletins pour la démonstration
      function initReportsData() {
        studentsData.forEach(s => {
          reportsData[s.id] = {
            academic: Math.random() > 0.3,
            conduct: Math.random() > 0.4
          };
        });
      }

      // Populates the Secretary enrollment class selector without breaking the form.
      function populateSecretaryEnrollmentClassSelect() {
        const select = document.getElementById('secretaryEnrollmentClass');
        if (!select) return;

        const lockedBranch = typeof getSecretaryLockedBranch === 'function'
          ? getSecretaryLockedBranch()
          : normalizeKey(typeof selectedBranchConfig !== 'undefined' ? selectedBranchConfig : '');

        const source = Array.isArray(classesData) ? classesData : [];
        const filtered = source.filter(c => {
          if (!lockedBranch) return true;
          const branch = normalizeKey(c.branch || c.branche || c.branchName || c.schoolBranch || '');
          return branch === lockedBranch;
        }).sort((a,b) => String(a.name || '').localeCompare(String(b.name || '')));

        if (!filtered.length) {
          select.innerHTML = '<option value="">Aucune classe disponible pour cette branche</option>';
          select.disabled = true;
          return;
        }

        select.disabled = false;
        let options = '<option value="">Aucune classe à attribuer ensuite</option>';
        filtered.forEach(c => {
          const name = String(c.name || c.className || c.id || '').trim();
          if (!name) return;
          const level = c.level ? ' (' + c.level + ')' : '';
          options += '<option value="' + name.replace(/"/g, '&quot;') + '">' + name + level + '</option>';
        });
        select.innerHTML = options;
      }

      // Récupère les données familiales réelles enregistrées dans students / inscriptions-scolaires.
      // Les champs de l'inscription sont prioritaires pour le chef de famille et le conjoint.
      function getSecretaryFamilyData(student, inscription) {
        const st = student || {};
        const code = st.reference || st.codeUnique || st.registrationCode || '';
        const name = String(st.name || st.fullName || st.nomPrenom || '').trim().toLowerCase();
        const linked = inscription || (inscriptionsData || []).find(i =>
          (st.id && String(i.studentId || '') === String(st.id)) ||
          (code && String(i.codeUnique || i.reference || i.registrationCode || '') === String(code)) ||
          (name && String(i.nomPrenom || i.name || '').trim().toLowerCase() === name)
        ) || {};
        const pick = (...values) => {
          for (const value of values) {
            if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
          }
          return '';
        };
        return {
          chef: pick(linked.chefNomPrenom, st.chefNomPrenom, st.chefFamille, st.familyHeadName, st.parentName, st.parent, st.guardianName),
          chefPhone: pick(linked.chefTelephone, st.chefTelephone, st.chefFamilleTelephone, st.parentPhone, st.phone, st.telephone),
          conjoint: pick(linked.conjointNomPrenom, st.conjointNomPrenom, st.spouseName, st.conjoint, st.motherName, st.mereNomPrenom),
          conjointPhone: pick(linked.conjointTelephone, st.conjointTelephone, st.spousePhone, st.motherPhone, st.mereTelephone),
          chefPiece: pick(linked.chefPieceIdentite, st.chefPieceIdentite, st.chefFamillePieceIdentite),
          conjointPiece: pick(linked.conjointPieceIdentite, st.conjointPieceIdentite, st.spouseIdentityNumber)
        };
      }

      function getSecretaryStudentExportClassName(item) {
        const student = item.student || {};
        const inscription = item.inscription || {};
        const values = [];
        const add = value => {
          if (Array.isArray(value)) value.forEach(add);
          else if (value && typeof value === 'object') {
            ['name', 'className', 'class', 'classe', 'id'].forEach(key => add(value[key]));
          } else if (value != null && String(value).trim()) {
            values.push(String(value).trim());
          }
        };
        const keys = ['class', 'classe', 'className', 'class_name', 'classroom', 'classId', 'classID', 'classeId', 'classeID', 'classes', 'assignedClass', 'assignedClasses'];
        keys.forEach(key => { add(student[key]); add(inscription[key]); });
        const normalize = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
        const classRecords = Array.isArray(classesData) ? classesData : [];
        for (const value of values) {
          const match = classRecords.find(record =>
            normalize(record.id) === normalize(value) ||
            normalize(record.name || record.className || record.class || record.classe) === normalize(value)
          );
          if (match) return String(match.name || match.className || match.class || match.classe || value).trim();
        }
        return values[0] || 'Sans classe';
      }

      function getSecretaryStudentExportRecord(item, index, className, mode, selectedFields) {
        const student = item.student || {};
        const inscription = item.inscription || findSecretaryClassInscription(student);
        const resolvedClassName = className || getSecretaryStudentExportClassName(item);
        if (mode === 'all') {
          return getSecretaryCompleteExportRecord(student, inscription, {
            'N°': index + 1,
            'Classe exportée': resolvedClassName
          });
        }

        const completeRecord = getSecretaryCompleteExportRecord(student, inscription, {}, false);
        if (mode === 'custom') {
          const record = { 'N°': index + 1 };
          selectedFields.forEach(field => {
            record[field] = field === 'Classe' ? resolvedClassName : completeRecord[field] ?? '';
          });
          return record;
        }

        return {
          'N°': index + 1,
          'Nom complet élève': completeRecord['Nom complet élève'],
          'Classe': resolvedClassName,
          'Sexe': completeRecord['Sexe']
        };
      }

      // Prépare un export exhaustif : toutes les propriétés réellement enregistrées sur la fiche élève et l'inscription.
      // Les champs imbriqués sont aplatis pour être lisibles dans Excel; aucune donnée source n'est volontairement supprimée.
      function flattenSecretaryExportObject(value, prefix, out) {
        if (value === undefined || value === null) return;
        if (value instanceof Date) { out[prefix] = value.toISOString(); return; }
        if (Array.isArray(value)) {
          if (!value.length) { out[prefix] = ''; return; }
          if (value.every(x => x === null || typeof x !== 'object')) { out[prefix] = value.map(x => x == null ? '' : String(x)).join(' | '); return; }
          value.forEach((item, index) => flattenSecretaryExportObject(item, prefix + '[' + (index + 1) + ']', out));
          return;
        }
        if (typeof value === 'object') {
          const entries = Object.entries(value);
          if (!entries.length) { out[prefix] = ''; return; }
          entries.forEach(([key, item]) => flattenSecretaryExportObject(item, prefix ? prefix + ' / ' + key : key, out));
          return;
        }
        out[prefix || 'Valeur'] = String(value);
      }

      function normalizeSecretaryExportGender(value) {
        const gender = String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase();
        if (/^(m|male|masculin|garcon|boy|homme)\b/.test(gender)) return 'Garçon';
        if (/^(f|female|feminin|fille|girl|femme)\b/.test(gender)) return 'Fille';
        return '';
      }

      function getSecretaryCompleteExportRecord(student, inscription, meta = {}, includeRaw = true) {
        const st = student || {};
        const ins = inscription || {};
        const family = getSecretaryFamilyData(st, ins);
        const row = { ...meta };
        // Colonnes faciles à retrouver, en plus de toutes les propriétés brutes ci-dessous.
        Object.assign(row, {
          'Nom complet élève': st.name || st.fullName || st.nomPrenom || ins.nomPrenom || ins.name || '',
          'Référence élève': st.reference || st.codeUnique || st.registrationCode || ins.reference || ins.codeUnique || '',
          'Date de naissance': st.dob || st.dateNaissance || st.birthDate || ins.dateNaissance || ins.dob || '',
          'Sexe': normalizeSecretaryExportGender(st.gender || st.sexe || st.sex || ins.gender || ins.sexe || ''),
          'Branche': st.branch || st.branche || st.branchName || ins.branche || ins.branch || '',
          'Classe': st.class || st.classe || st.classes || ins.classe || ins.class || '',
          'Année académique': st.academicYear || st.anneeAcademique || ins.anneeAcademique || ins.academicYear || '',
          'Chef de famille (Papa/Maman)': family.chef,
          'Téléphone chef de famille': family.chefPhone,
          'Conjoint(e) / autre parent': family.conjoint,
          'Téléphone conjoint(e)': family.conjointPhone,
          'Pièce identité chef de famille': family.chefPiece,
          'Pièce identité conjoint(e)': family.conjointPiece,
          'Adresse / résidence': st.address || st.adresse || st.residence || st.location || ins.adresse || ins.address || ins.residence || '',
          'Transport / bus': st.bus || st.transport || st.busRoute || ins.bus || ins.transport || '',
          'Identifiant fiche élève': st.id || '',
          'Identifiant inscription': ins.id || '',
          'Statut inscription': ins.status || ins.statut || ins.approvalStatus || '',
          'Statut fiche élève': st.status || st.statut || '',
          'Date inscription': ins.dateInscription || ins.registrationDate || ins.dateCreated || ins.createdAt || ins.date || '',
          'Approuvé par': ins.confirmedBy || ins.authorizedBy || ins.approvedBy || '',
          'Origine inscription': ins.origin || ins.source || ins.registrationSource || ''
        });
        if (!includeRaw) return row;
        Object.entries(st).forEach(([key, value]) => flattenSecretaryExportObject(value, 'FICHE ÉLÈVE / ' + key, row));
        Object.entries(ins).forEach(([key, value]) => flattenSecretaryExportObject(value, 'INSCRIPTION / ' + key, row));
        Object.keys(row).forEach(key => {
          if (/(sexe|gender|sex)/i.test(key)) row[key] = normalizeSecretaryExportGender(row[key]);
        });
        return row;
      }

      function findSecretaryExportStudent(inscription, nameHint = '') {
        const ins = inscription || {};
        const candidates = studentsData || [];
        const byId = ins.studentId && candidates.find(st => String(st.id || '') === String(ins.studentId));
        if (byId) return byId;
        const code = String(ins.codeUnique || ins.reference || ins.registrationCode || '').trim();
        if (code) {
          const byCode = candidates.find(st => [st.reference, st.codeUnique, st.registrationCode].some(v => String(v || '').trim() === code));
          if (byCode) return byCode;
        }
        const name = String(nameHint || ins.nomPrenom || ins.name || '').trim().toLowerCase();
        return candidates.find(st => String(st.name || st.fullName || st.nomPrenom || '').trim().toLowerCase() === name) || getApprovedStudentProfile(ins) || {};
      }

      // Associe la fiche à l'inscription correspondante par identifiant, puis code unique.
      // Le nom n'est utilisé que si une seule inscription correspond exactement.
      function findSecretaryClassInscription(student) {
        const st = student || {};
        const records = Array.isArray(inscriptionsData) ? inscriptionsData : [];
        const same = (a,b) => String(a ?? '').trim() !== '' && String(a ?? '').trim() === String(b ?? '').trim();
        if (st.id) {
          const found = records.find(ins => same(ins.studentId, st.id) || same(ins.eleveId, st.id));
          if (found) return found;
        }
        const codes = [st.reference, st.codeUnique, st.registrationCode].filter(Boolean);
        const byCode = records.find(ins => codes.some(code =>
          [ins.reference, ins.codeUnique, ins.registrationCode].some(value => same(value, code))
        ));
        if (byCode) return byCode;
        const name = String(st.name || st.fullName || st.nomPrenom || '').trim().toLocaleLowerCase();
        if (name) {
          const matches = records.filter(ins =>
            String(ins.nomPrenom || ins.name || ins.fullName || '').trim().toLocaleLowerCase() === name
          );
          if (matches.length === 1) return matches[0];
        }
        return {};
      }

      // Export exhaustif de tous les élèves, toutes classes confondues, comme dans « Élèves inscrits ».
      // Les fiches élèves sont prioritaires; les inscriptions sans fiche correspondante sont ajoutées pour ne perdre aucun dossier.
      function getSecretaryAllStudentsExportData() {
        const students = Array.isArray(studentsData) ? studentsData : [];
        const enrollments = Array.isArray(inscriptionsData) ? inscriptionsData : [];
        const normalize = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
        const usedEnrollmentIds = new Set();
        let rows = students.map(student => {
          const inscription = findSecretaryClassInscription(student) || {};
          if (inscription.id) usedEnrollmentIds.add(String(inscription.id));
          return { student, inscription };
        });
        const findMatchingStudent = inscription => {
          const id = String(inscription.studentId || inscription.eleveId || inscription.student_id || '');
          if (id) {
            const found = students.find(st => String(st.id || st.studentId || '') === id);
            if (found) return found;
          }
          const code = String(inscription.codeUnique || inscription.reference || inscription.registrationCode || '').trim();
          if (code) {
            const found = students.find(st => [st.reference, st.codeUnique, st.registrationCode].some(v => String(v || '').trim() === code));
            if (found) return found;
          }
          const name = normalize(inscription.nomPrenom || inscription.name || inscription.fullName || '');
          if (name) {
            const matches = students.filter(st => normalize(st.name || st.fullName || st.nomPrenom || st.nom || '') === name);
            if (matches.length === 1) return matches[0];
          }
          return null;
        };
        enrollments.forEach(inscription => {
          if (inscription.id && usedEnrollmentIds.has(String(inscription.id))) return;
          if (findMatchingStudent(inscription)) return;
          const profile = getApprovedStudentProfile(inscription) || {};
          const student = Object.keys(profile).length ? profile : {
            name: inscription.nomPrenom || inscription.name || inscription.fullName || inscription.nom || '',
            id: inscription.studentId || inscription.eleveId || ''
          };
          rows.push({ student, inscription });
          if (inscription.id) usedEnrollmentIds.add(String(inscription.id));
        });
        const classSelect = document.getElementById('classFilter');
        const branchSelect = document.getElementById('branchFilter');
        const selectedClass = String(classSelect?.value || '').trim();
        const selectedBranch = String(branchSelect?.value || '').trim();
        const classRecords = Array.isArray(classesData) ? classesData : [];
        const classKeysForRow = item => {
          const values = [];
          const add = value => {
            if (Array.isArray(value)) value.forEach(add);
            else if (value && typeof value === 'object') ['name','className','class','classe','id'].forEach(k => add(value[k]));
            else if (value != null && String(value).trim()) values.push(String(value).trim());
          };
          const st=item.student||{}, ins=item.inscription||{};
          ['class','classe','className','class_name','classroom','classId','classID','classeId','classeID','classes','assignedClass','assignedClasses'].forEach(k=>{add(st[k]);add(ins[k]);});
          for (const v of [...values]) {
            const match=classRecords.find(c=>normalize(c.id||'')===normalize(v));
            if(match)add(match.name||match.className||match.class||match.classe||'');
          }
          return new Set(values.map(normalize));
        };
        const branchKeyForRow = item => {
          const st=item.student||{}, ins=item.inscription||{};
          const raw=[st.branch,st.branche,st.branchName,st.schoolBranch,st.branchId,ins.branch,ins.branche,ins.branchName].find(v=>String(v||'').trim())||'';
          if(String(raw).trim()){
            const byId=classRecords.find(c=>normalize(c.id||'')===normalize(raw));
            return normalize(byId?(byId.branch||byId.branche||byId.branchName||byId.schoolBranch||raw):raw);
          }
          const ck=classKeysForRow(item);
          const bs=[...new Set(classRecords.filter(c=>ck.has(normalize(c.name||c.className||c.class||c.classe||c.id||''))).map(c=>normalize(c.branch||c.branche||c.branchName||c.schoolBranch||'')).filter(Boolean))];
          return bs.length===1?bs[0]:'';
        };
        if(selectedClass||selectedBranch){
          rows=rows.filter(item=>
            (!selectedClass||classKeysForRow(item).has(normalize(selectedClass))) &&
            (!selectedBranch||branchKeyForRow(item)===normalize(selectedBranch))
          );
        }
        if (!rows.length) {
          showNotification('Aucun élève chargé. Actualisez la liste des élèves avant l’export.', 'warning');
          return null;
        }
        rows.sort((a, b) => String(a.student?.name || a.student?.fullName || a.student?.nomPrenom || a.inscription?.nomPrenom || '').localeCompare(String(b.student?.name || b.student?.fullName || b.student?.nomPrenom || b.inscription?.nomPrenom || '')));
        return {
          className: String(document.getElementById('classFilter')?.value || '').trim() || 'Toutes les classes',
          branchName: String(document.getElementById('branchFilter')?.value || '').trim()
            ? String(document.getElementById('branchFilter')?.selectedOptions?.[0]?.textContent || document.getElementById('branchFilter')?.value || '').trim()
            : 'Toutes les branches',
          academicYear: typeof getActiveSecretarySchoolYear === 'function' ? getActiveSecretarySchoolYear() : '',
          rows
        };
      }

      // Ancienne fonction conservée pour les autres appels internes éventuels.
      function getSecretarySelectedClassExportData() {
        const classSelect = document.getElementById('classFilter');
        const branchSelect = document.getElementById('branchFilter');
        const className = String(classSelect?.value || '').trim();
        const branchName = String(branchSelect?.value || '').trim();
        if (!className) {
          showNotification('Sélectionnez d’abord une classe dans le filtre « Classe ».', 'warning');
          return null;
        }

        const normalize = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
        const classKey = normalize(className);
        const branchKey = normalize(branchName);
        const source = Array.isArray(studentsData) ? studentsData : [];
        const classRecords = Array.isArray(classesData) ? classesData : [];

        // Collect all class representations; student records can store class/classes,
        // a class ID, or legacy French/English field names.
        const getStudentClassKeys = student => {
          const values = [];
          const add = value => {
            if (Array.isArray(value)) value.forEach(add);
            else if (value && typeof value === 'object') {
              add(value.name); add(value.className); add(value.class); add(value.classe); add(value.id);
            } else if (value !== undefined && value !== null && String(value).trim()) values.push(String(value).trim());
          };
          ['class','classe','className','class_name','classroom','classId','classID','classeId','classeID','classes','assignedClass','assignedClasses'].forEach(key => add(student?.[key]));
          // Resolve stored class IDs through the authoritative Academic Management records.
          for (const value of [...values]) {
            const matched = classRecords.find(c => String(c.id || '') === value);
            if (matched) add(matched.name || matched.className || matched.class || matched.classe);
          }
          return new Set(values.map(normalize));
        };
        const getStudentBranch = student => {
          const raw = student?.branch ?? student?.branche ?? student?.branchName ?? student?.schoolBranch ?? student?.branchId ?? '';
          if (String(raw).trim()) {
            const byId = classRecords.find(c => String(c.id || '') === String(raw));
            return normalize(byId ? (byId.branch || byId.branche || byId.branchName || byId.schoolBranch || raw) : raw);
          }
          // If the student has no branch field, infer it only when their class maps unambiguously.
          const studentClasses = getStudentClassKeys(student);
          const matches = classRecords.filter(c => studentClasses.has(normalize(c.name || c.className || c.class || c.classe || c.id || '')));
          const branches = [...new Set(matches.map(c => normalize(c.branch || c.branche || c.branchName || c.schoolBranch || '')).filter(Boolean))];
          return branches.length === 1 ? branches[0] : '';
        };

        const rows = source.filter(student => {
          const studentClasses = getStudentClassKeys(student);
          if (!studentClasses.has(classKey)) return false;
          const studentBranch = getStudentBranch(student);
          // Do not accidentally exclude legacy student records that have no branch value.
          // When a branch is recorded, however, respect the selected branch filter.
          if (branchKey && studentBranch && studentBranch !== branchKey) return false;
          return true;
        }).sort((a,b) => String(a.name || a.fullName || a.nomPrenom || a.nom || '').localeCompare(String(b.name || b.fullName || b.nomPrenom || b.nom || '')));

        if (!rows.length) {
          console.warn('[Export élèves] Aucun résultat pour la classe sélectionnée.', {
            selectedClass: className,
            selectedBranch: branchName,
            loadedStudents: source.length,
            sampleClassValues: source.slice(0, 20).map(s => ({
              id: s.id || s.studentId || '',
              class: s.class || s.classe || s.className || s.classId || '',
              classes: Array.isArray(s.classes) ? s.classes : (s.classes || ''),
              branch: s.branch || s.branche || s.branchName || s.schoolBranch || ''
            }))
          });
          showNotification('Aucun élève trouvé pour cette classe dans les élèves chargés. Vérifiez la classe, la branche et l’année scolaire active.', 'warning');
          return null;
        }

        const firstBranch = getStudentBranch(rows[0]);
        return {
          className,
          branchName: branchName || firstBranch || '',
          academicYear: typeof getActiveSecretarySchoolYear === 'function' ? getActiveSecretarySchoolYear() : '',
          rows
        };
      }

      let secretaryStudentExportPending = null;

      function renderSecretaryStudentExportSelection(data) {
        const container = document.getElementById('secretaryStudentExportSelection');
        container.replaceChildren();
        const groups = secretaryStudentExportGroups(data);
        [...groups.keys()].sort(delibCompareClasses).forEach(className => {
          const groupItems = groups.get(className);
          const section = document.createElement('section');
          section.className = 'mb-2';
          const header = document.createElement('div');
          header.className = 'd-flex align-items-center gap-2 border-bottom pb-1 mb-1';
          const classCheckbox = document.createElement('input');
          classCheckbox.type = 'checkbox';
          classCheckbox.className = 'form-check-input m-0 secretary-student-export-class';
          classCheckbox.checked = true;
          classCheckbox.setAttribute('aria-label', 'Sélectionner toute la classe ' + className);
          const classLabel = document.createElement('strong');
          classLabel.textContent = className + ' (' + groupItems.length + ')';
          header.append(classCheckbox, classLabel);
          section.appendChild(header);

          groupItems.forEach(item => {
            const rowIndex = data.rows.indexOf(item);
            const student = item.student || {};
            const name = student.name || student.fullName || student.nomPrenom ||
              item.inscription?.nomPrenom || item.inscription?.name || 'Élève sans nom';
            const label = document.createElement('label');
            label.className = 'form-check d-flex align-items-center gap-2 ms-3 py-1';
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = 'form-check-input m-0 secretary-student-export-student';
            checkbox.dataset.rowIndex = String(rowIndex);
            checkbox.dataset.className = className;
            checkbox.checked = true;
            const text = document.createElement('span');
            text.className = 'form-check-label';
            text.textContent = name;
            label.append(checkbox, text);
            section.appendChild(label);
          });

          classCheckbox.addEventListener('change', () => {
            section.querySelectorAll('.secretary-student-export-student').forEach(checkbox => {
              checkbox.checked = classCheckbox.checked;
            });
            updateSecretaryStudentExportSelectionState();
          });
          container.appendChild(section);
        });
        container.querySelectorAll('.secretary-student-export-student').forEach(checkbox => {
          checkbox.addEventListener('change', updateSecretaryStudentExportSelectionState);
        });
      }

      function updateSecretaryStudentExportSelectionState() {
        document.querySelectorAll('#secretaryStudentExportSelection section').forEach(section => {
          const classCheckbox = section.querySelector('.secretary-student-export-class');
          const students = [...section.querySelectorAll('.secretary-student-export-student')];
          const checkedCount = students.filter(checkbox => checkbox.checked).length;
          classCheckbox.checked = checkedCount === students.length;
          classCheckbox.indeterminate = checkedCount > 0 && checkedCount < students.length;
        });
      }

      function setSecretaryStudentExportSelection(selected) {
        document.querySelectorAll('.secretary-student-export-student').forEach(checkbox => {
          checkbox.checked = selected;
        });
        updateSecretaryStudentExportSelectionState();
      }

      function openSecretaryStudentExportOptions(format, groupByClass) {
        const data = getSecretaryAllStudentsExportData();
        if (!data) return;
        secretaryStudentExportPending = {
          data,
          format,
          groupByClass,
          returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null
        };
        renderSecretaryStudentExportSelection(data);

        const fieldContainer = document.getElementById('secretaryStudentExportFields');
        fieldContainer.replaceChildren();
        const fieldNames = Object.keys(getSecretaryCompleteExportRecord({}, {}, {}, false))
          .filter(field => field !== 'N°' && field !== 'Classe exportée');
        fieldNames.forEach((field, index) => {
          const wrapper = document.createElement('div');
          wrapper.className = 'col-sm-6 col-md-4';
          const label = document.createElement('label');
          label.className = 'form-check';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.className = 'form-check-input secretary-student-export-field';
          checkbox.value = field;
          checkbox.id = 'secretaryStudentExportField' + index;
          const text = document.createElement('span');
          text.className = 'form-check-label';
          text.textContent = field;
          label.append(checkbox, text);
          wrapper.appendChild(label);
          fieldContainer.appendChild(wrapper);
        });

        document.getElementById('secretaryStudentExportTitle').textContent =
          'Préparer la liste ' + (format === 'pdf' ? 'PDF' : 'Excel');
        document.querySelectorAll('input[name="secretaryStudentExportMode"]').forEach(input => {
          input.checked = input.value === 'short';
          input.onchange = updateSecretaryStudentExportFieldAvailability;
        });
        updateSecretaryStudentExportFieldAvailability();
        bootstrap.Modal.getOrCreateInstance(document.getElementById('secretaryStudentExportModal')).show();
      }

      function updateSecretaryStudentExportFieldAvailability() {
        const customSelected = document.getElementById('secretaryStudentExportCustom').checked;
        const fieldContainer = document.getElementById('secretaryStudentExportFields');
        fieldContainer.classList.toggle('opacity-50', !customSelected);
        fieldContainer.querySelectorAll('input').forEach(input => { input.disabled = !customSelected; });
      }

      async function confirmSecretaryStudentExport() {
        if (!secretaryStudentExportPending) return;
        const mode = document.querySelector('input[name="secretaryStudentExportMode"]:checked')?.value || 'short';
        const selectedFields = [...document.querySelectorAll('.secretary-student-export-field:checked')].map(input => input.value);
        if (mode === 'custom' && !selectedFields.length) {
          showNotification('Sélectionnez au moins une information à télécharger.', 'warning');
          return;
        }
        const pending = {
          ...secretaryStudentExportPending,
          data: {
            ...secretaryStudentExportPending.data,
            rows: secretaryStudentExportPending.data.rows
          }
        };
        const selectedRowIndexes = new Set(
          [...document.querySelectorAll('.secretary-student-export-student:checked')]
            .map(checkbox => Number(checkbox.dataset.rowIndex))
        );
        pending.data = {
          ...pending.data,
          rows: pending.data.rows.filter((item, index) => selectedRowIndexes.has(index))
        };
        if (!pending.data.rows.length) {
          showNotification('Sélectionnez au moins un élève à télécharger.', 'warning');
          return;
        }
        secretaryStudentExportPending = null;
        const modalElement = document.getElementById('secretaryStudentExportModal');
        const activeElement = document.activeElement;
        if (activeElement instanceof HTMLElement && modalElement.contains(activeElement)) activeElement.blur();
        if (pending.returnFocus?.isConnected) {
          modalElement.addEventListener('hidden.bs.modal', () => pending.returnFocus.focus(), { once: true });
        }
        bootstrap.Modal.getOrCreateInstance(modalElement).hide();
        if (pending.format === 'pdf') {
          await performSecretaryStudentsPDF(pending, mode, selectedFields);
        } else {
          performSecretaryStudentsExcel(pending, mode, selectedFields);
        }
      }

      function exportSecretaryStudentsByClassExcel() {
        openSecretaryStudentExportOptions('excel', false);
      }

      function exportSecretaryStudentsExcelOneSheetPerClass() {
        openSecretaryStudentExportOptions('excel', true);
      }

      function exportSecretaryStudentsByClassPDF() {
        openSecretaryStudentExportOptions('pdf', false);
      }

      function exportSecretaryStudentsPDFByClass() {
        openSecretaryStudentExportOptions('pdf', true);
      }

      function secretaryExportCellValue(value) {
        if (value == null) return '';
        if (typeof value === 'object') {
          try { return JSON.stringify(value); } catch (error) { console.warn('Valeur exportée non sérialisable.', error); return String(value); }
        }
        return String(value);
      }

      function secretaryStudentExportGroups(data) {
        const groups = new Map();
        data.rows.forEach(item => {
          const className = getSecretaryStudentExportClassName(item);
          if (!groups.has(className)) groups.set(className, []);
          groups.get(className).push(item);
        });
        return groups;
      }

      function performSecretaryStudentsExcel(pending, mode, selectedFields) {
        if (typeof XLSX === 'undefined') {
          showNotification('La bibliothèque Excel n’est pas disponible.', 'danger');
          return;
        }
        try {
          const { data, groupByClass } = pending;
          const groups = secretaryStudentExportGroups(data);
          const workbook = XLSX.utils.book_new();
          const usedSheetNames = new Set();
          const classes = groupByClass ? [...groups.keys()].sort(delibCompareClasses) : [null];
          classes.forEach(className => {
            const items = className === null
              ? [...data.rows].sort((a, b) => {
                  const classOrder = delibCompareClasses(getSecretaryStudentExportClassName(a), getSecretaryStudentExportClassName(b));
                  if (classOrder) return classOrder;
                  const nameA = a.student?.name || a.student?.fullName || a.student?.nomPrenom || a.inscription?.nomPrenom || '';
                  const nameB = b.student?.name || b.student?.fullName || b.student?.nomPrenom || b.inscription?.nomPrenom || '';
                  return String(nameA).localeCompare(String(nameB));
                })
              : groups.get(className);
            const rows = items.map((item, index) => {
              const resolvedClassName = className || getSecretaryStudentExportClassName(item);
              const record = getSecretaryStudentExportRecord(item, index, resolvedClassName, mode, selectedFields);
              return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, secretaryExportCellValue(value)]));
            });
            const worksheet = XLSX.utils.json_to_sheet(rows);
            worksheet['!cols'] = Object.keys(rows[0] || {}).map(key => ({ wch: Math.min(Math.max(key.length + 4, 12), 32) }));
            let sheetName = (className || 'Eleves - ' + data.className).replace(/[\\\/?*\[\]:]/g, '_').slice(0, 31) || 'Eleves';
            const baseName = sheetName;
            let suffix = 2;
            while (usedSheetNames.has(sheetName.toLocaleLowerCase())) {
              const suffixText = ' (' + suffix++ + ')';
              sheetName = baseName.slice(0, 31 - suffixText.length) + suffixText;
            }
            usedSheetNames.add(sheetName.toLocaleLowerCase());
            XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
          });
          const filename = (groupByClass ? 'Eleves_par_classe_' : 'Eleves_') +
            data.className.replace(/[^a-z0-9_-]+/gi, '_') + '.xlsx';
          XLSX.writeFile(workbook, filename);
          showNotification('Liste Excel téléchargée avec les informations choisies.', 'success');
        } catch (error) {
          console.error('Erreur export Excel élèves:', error);
          showNotification('Erreur lors de la création du fichier Excel : ' + (error?.message || 'erreur inconnue'), 'danger');
        }
      }

      function secretaryNormalizeText(value) {
        return String(value == null ? '' : value)
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().trim();
      }

      function secretaryExportIsBranch(data, branchName) {
        const isBranch = value => secretaryNormalizeText(value).includes(branchName);
        try {
          const lockedBranch = typeof getSecretaryLockedBranch === 'function'
            ? getSecretaryLockedBranch()
            : '';
          if (isBranch(lockedBranch)) return true;

          const filterName = secretaryNormalizeText(data?.branchName);
          if (filterName && filterName !== 'toutes les branches') {
            return isBranch(filterName);
          }

          const rows = data?.rows || [];
          if (!rows.length) return false;
          const classRecords = Array.isArray(classesData) ? classesData : [];
          return rows.every(item => {
            const student = item.student || {};
            const inscription = item.inscription || {};
            const branchValues = [
              student.branch, student.branche, student.branchName, student.schoolBranch,
              student.branchId, student.section, inscription.branche, inscription.branch,
              inscription.branchName
            ].filter(value => String(value ?? '').trim());
            if (branchValues.some(isBranch)) return true;

            const studentClass = secretaryNormalizeText(getSecretaryStudentExportClassName(item));
            const classRecord = studentClass ? classRecords.find(record => [
                record.name, record.className, record.class, record.classe, record.id
              ].some(value => secretaryNormalizeText(value) === studentClass))
              : null;
            const matchingBranchRecord = branchValues
              .map(value => classRecords.find(record => String(record.id || '') === String(value)))
              .find(Boolean);
            const records = [classRecord, matchingBranchRecord].filter(Boolean);
            return records.some(record => [
              record.branch, record.branche, record.branchName, record.schoolBranch
            ].some(isBranch));
          });
        } catch (error) {
          console.warn('Détection de la branche '+branchName+' impossible :', error);
          return false;
        }
      }

      function secretaryExportIsKacyiru(data) {
        return secretaryExportIsBranch(data, 'kacyiru');
      }

      function secretaryExportIsKimisagara(data) {
        return secretaryExportIsBranch(data, 'kimisagara');
      }

      function secretaryStudentExportImageLoads(url) {
        return new Promise(resolve => {
          const image = new Image();
          image.onload = () => resolve(true);
          image.onerror = () => {
            console.warn('Image de signature introuvable pour l’export PDF.');
            resolve(false);
          };
          image.crossOrigin = 'anonymous';
          image.src = url;
        });
      }

      function secretaryCropImageWhitespace(dataUrl) {
        return new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => {
            const sourceCanvas = document.createElement('canvas');
            sourceCanvas.width = image.naturalWidth;
            sourceCanvas.height = image.naturalHeight;
            const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true });
            if (!sourceContext) {
              reject(new Error('Impossible de préparer l’image de signature.'));
              return;
            }
            sourceContext.drawImage(image, 0, 0);
            const pixels = sourceContext.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height).data;
            let left = sourceCanvas.width, top = sourceCanvas.height, right = -1, bottom = -1;
            for (let y = 0; y < sourceCanvas.height; y++) {
              for (let x = 0; x < sourceCanvas.width; x++) {
                const pixel = (y * sourceCanvas.width + x) * 4;
                if (pixels[pixel + 3] > 16 && Math.min(pixels[pixel], pixels[pixel + 1], pixels[pixel + 2]) < 245) {
                  left = Math.min(left, x);
                  top = Math.min(top, y);
                  right = Math.max(right, x);
                  bottom = Math.max(bottom, y);
                }
              }
            }
            if (right < left || bottom < top) {
              resolve(dataUrl);
              return;
            }
            const padding = Math.ceil(Math.max(right - left + 1, bottom - top + 1) * 0.025);
            left = Math.max(0, left - padding);
            top = Math.max(0, top - padding);
            right = Math.min(sourceCanvas.width - 1, right + padding);
            bottom = Math.min(sourceCanvas.height - 1, bottom + padding);
            const width = right - left + 1;
            const height = bottom - top + 1;
            const croppedCanvas = document.createElement('canvas');
            croppedCanvas.width = width;
            croppedCanvas.height = height;
            const croppedContext = croppedCanvas.getContext('2d');
            if (!croppedContext) {
              reject(new Error('Impossible de recadrer l’image de signature.'));
              return;
            }
            croppedContext.drawImage(image, left, top, width, height, 0, 0, width, height);
            resolve(croppedCanvas.toDataURL('image/png'));
          };
          image.onerror = () => reject(new Error('Impossible de charger l’image de signature de Kimisagara.'));
          image.src = dataUrl;
        });
      }

      async function performSecretaryStudentsPDF(pending, mode, selectedFields) {
        const JsPDF = window.jspdf?.jsPDF || window.jsPDF;
        if (typeof JsPDF !== 'function') {
          showNotification('La bibliothèque PDF n’est pas disponible. Rechargez la page puis réessayez.', 'danger');
          return;
        }
        const { data, groupByClass } = pending;
        const groups = secretaryStudentExportGroups(data);
        const classes = [...groups.keys()].sort(delibCompareClasses);
        const firstRecord = data.rows[0]
          ? getSecretaryStudentExportRecord(data.rows[0], 0, getSecretaryStudentExportClassName(data.rows[0]), mode, selectedFields)
          : {};
        const columnCount = Object.keys(firstRecord).length;
        const orientation = mode !== 'all' && columnCount > 4 ? 'landscape' : 'portrait';
        const doc = new JsPDF({ unit: 'mm', format: 'a4', orientation, compress: true });
        const pageWidth = doc.internal.pageSize.getWidth();
        const margin = 8;
        const safeText = value => String(secretaryExportCellValue(value) ?? '').replace(/\s+/g, ' ').trim();
        const branchName = safeText(data.branchName || 'Toutes les branches');
        const academicYear = safeText(data.academicYear || '');
        const generatedDate = new Date().toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });
        const loadImageData = async url => {
          try {
            const response = await fetch(url);
            if (!response.ok) return null;
            const blob = await response.blob();
            return await new Promise(resolve => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(blob);
            });
          } catch (_) { return null; }
        };
        const logoEden = await loadImageData(new URL('asset/img/logo_eden.png', window.location.href).href);
        const logoRwanda = await loadImageData(new URL('asset/img/logo_rwanda.png', window.location.href).href);
        const signatureBranch = secretaryExportIsKacyiru(data)
          ? { image: 'asset/img/SIGNATURE_Serge_transparent.png', school: 'Direction de Eden Family School Kacyiru', label: 'Signature Serge' }
          : secretaryExportIsKimisagara(data)
            ? { image: 'asset/img/SIGNATURE_MASUDI.png', school: 'Direction de Eden Family School Kimisagara', label: 'Signature Masudi' }
            : null;
        const showSignature = !!signatureBranch;
        let signature = signatureBranch ? await loadImageData(new URL(signatureBranch.image, window.location.href).href) : null;
        if (signature && signatureBranch.label === 'Signature Masudi') {
          signature = await secretaryCropImageWhitespace(signature);
        }
        const drawSignature = () => {
          const pageHeight = doc.internal.pageSize.getHeight();
          const isKimisagaraSignature = signatureBranch.label === 'Signature Masudi';
          const signatureTop = isKimisagaraSignature ? pageHeight - 45 : pageHeight - 32;
          doc.setDrawColor(203, 213, 225);
          doc.line(margin, isKimisagaraSignature ? pageHeight - 49 : pageHeight - 37, pageWidth - margin, isKimisagaraSignature ? pageHeight - 49 : pageHeight - 37);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(30, 58, 95);
          doc.text(signatureBranch.school, pageWidth / 2, isKimisagaraSignature ? pageHeight - 47 : pageHeight - 35, { align: 'center' });
          if (signature) {
            try {
              if (isKimisagaraSignature) {
                const imageSize = doc.getImageProperties(signature);
                const scale = Math.min(52 / imageSize.width, 28 / imageSize.height);
                const imageWidth = imageSize.width * scale;
                const imageHeight = imageSize.height * scale;
                doc.addImage(signature, 'PNG', pageWidth / 2 - imageWidth / 2, signatureTop + (28 - imageHeight) / 2, imageWidth, imageHeight, undefined, 'FAST');
              } else {
                doc.addImage(signature, 'PNG', pageWidth / 2 - 23, pageHeight - 32, 46, 15, undefined, 'FAST');
              }
            } catch (_) {}
          }
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(70, 80, 95);
          doc.text(signatureBranch.label, pageWidth / 2, pageHeight - 14, { align: 'center' });
        };
        const drawHeader = () => {
          const top = 7;
          if (logoEden) { try { doc.addImage(logoEden, 'PNG', margin, top, 17, 17, undefined, 'FAST'); } catch (_) {} }
          if (logoRwanda) { try { doc.addImage(logoRwanda, 'PNG', pageWidth - margin - 17, top, 17, 17, undefined, 'FAST'); } catch (_) {} }
          doc.setTextColor(30, 58, 95);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
          doc.text('EDEN FAMILY SCHOOL', pageWidth / 2, 13, { align: 'center' });
          doc.setFontSize(10); doc.text('LISTE DES ÉLÈVES', pageWidth / 2, 19, { align: 'center' });
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(70, 80, 95);
          doc.text(`${branchName} | Année : ${academicYear}`, pageWidth / 2, 24, { align: 'center' });
          doc.setDrawColor(30, 58, 95); doc.setLineWidth(0.7); doc.line(margin, 28, pageWidth - margin, 28);
        };
        drawHeader();
        let firstTable = true;
        for (const className of classes) {
          const items = groups.get(className) || [];
          const records = items.map((item, index) => getSecretaryStudentExportRecord(item, index, className, mode, selectedFields));
          if (!records.length) continue;
          const keys = Object.keys(records[0]);
          let head, body;
          if (mode === 'all') {
            head = [['Élève', 'Classe', 'Information', 'Donnée']];
            body = records.flatMap(record => Object.entries(record).filter(([key]) => key !== 'N°').map(([key, value]) => [safeText(record['Nom complet élève'] || record['Nom complet Élève'] || ''), safeText(className), safeText(key), safeText(value)]));
          } else {
            head = [keys];
            body = records.map(record => keys.map(key => safeText(record[key])));
          }
          if (!firstTable) {
            const y = doc.lastAutoTable?.finalY || 40;
            if (y > doc.internal.pageSize.getHeight() - 35) doc.addPage();
          }
          let startY = firstTable ? 33 : (doc.lastAutoTable?.finalY || 33) + 8;
          if (startY > doc.internal.pageSize.getHeight() - 25) { doc.addPage(); startY = 14; }
          doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(30, 58, 95);
          doc.text(`Classe : ${className} (${items.length} élève(s))`, margin, startY);
          doc.autoTable({
            head, body,
            startY: startY + 3,
            margin: { left: margin, right: margin, top: 12, bottom: signatureBranch?.label === 'Signature Masudi' ? 55 : (showSignature ? 38 : 13) },
            tableWidth: 'auto',
            theme: 'grid',
            styles: { font: 'helvetica', fontSize: mode === 'short' ? 8 : (columnCount > 7 ? 5.8 : 7), cellPadding: 1.8, overflow: 'linebreak', valign: 'top', lineColor: [190, 198, 207], lineWidth: 0.15, minCellHeight: 6 },
            headStyles: { fillColor: [232, 237, 242], textColor: [31, 41, 55], fontStyle: 'bold', fontSize: mode === 'short' ? 8 : (columnCount > 7 ? 5.8 : 7), valign: 'middle' },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            horizontalPageBreak: true,
            horizontalPageBreakRepeat: [0],
            rowPageBreak: 'avoid',
            showHead: 'everyPage',
            didDrawPage: () => {
              // L'en-tête institutionnel est volontairement réservé à la première page.
              // Les pages suivantes gardent le tableau et le pied de page uniquement.
              const page = doc.internal.getNumberOfPages();
              const pageHeight = doc.internal.pageSize.getHeight();
              doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(90, 100, 110);
              doc.text(`Liste des élèves | ${branchName} | ${academicYear}`, margin, pageHeight - 5);
              doc.text(`Page ${page}`, pageWidth - margin, pageHeight - 5, { align: 'right' });
              if (showSignature) drawSignature();
            }
          });
          firstTable = false;
        }
        if (firstTable) {
          doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
          doc.text('Aucun élève trouvé pour cette sélection.', margin, 40);
        }
        if (firstTable && showSignature) drawSignature();
        const filenameBase = safeText(data.className || branchName || 'Toutes_les_branches').replace(/[^a-z0-9_-]+/gi, '_');
        doc.save((groupByClass ? 'Eleves_par_classe_' : 'Eleves_') + filenameBase + '.pdf');
        showNotification('PDF généré avec un tableau adapté à la page, sans débordement horizontal.', 'success');
      }

      // Fonction générique pour remplir les sélecteurs de classes
      function populateClassSelect(selectId) {
        const select = document.getElementById(selectId);
        if (!select) return;
        if (!classesData || classesData.length === 0) {
          select.innerHTML = '<option value="">Please create classes first in Academic Management</option>';
          select.disabled = true;
          return;
        }
        select.disabled = false;
        let options = '<option value="">Sélectionner une classe</option>';
        classesData.sort((a,b)=> (a.name||'').localeCompare(b.name||'')).forEach(c => {
          options += `<option value="${c.name}">${c.name} (${c.level || 'N/A'})</option>`;
        });
        select.innerHTML = options;
      }

      // Remplir le sélecteur de classes pour les enseignants (primaire uniquement)
      function populateTeacherClassesSelect() {
        const select = document.getElementById('teacherClasses');
        if (!select) return;
        if (!classesData || classesData.length === 0) {
          select.innerHTML = '<option value="">Please create classes first in Academic Management</option>';
          select.disabled = true;
          return;
        }
        select.disabled = false;
        let options = '';
        classesData.sort((a,b)=> (a.name||'').localeCompare(b.name||'')).forEach(c => {
          options += `<option value="${c.name}">${c.name} (${c.level || 'N/A'})</option>`;
        });
        select.innerHTML = options;
      }

      // Gestion des enseignants (lier aux élèves)
      function populateTeacherSelects() {
        const select = document.getElementById('studentTeacher');
        if (!select) return;
        const normalize = value => typeof normalizeKey === 'function'
          ? normalizeKey(value || '')
          : String(value || '').normalize('NFKC').trim().toLowerCase();
        const branchSelect = document.getElementById('studentBranch');
        const classSelect = document.getElementById('studentClasses');
        let wantedBranch = normalize(branchSelect?.value || '');
        const selectedClass = normalize(classSelect?.value || '');
        if (!wantedBranch && selectedClass) {
          const record = (Array.isArray(classesData) ? classesData : []).find(c =>
            normalize(c.name || c.className || c.class || c.classe || c.id) === selectedClass
          );
          wantedBranch = normalize(record?.branch || record?.branche || record?.branchName || record?.schoolBranch || '');
        }
        if (!wantedBranch) wantedBranch = normalize(document.getElementById('branchFilter')?.value || '');
        const previousValue = select.value;
        const activeTeachers = (Array.isArray(teachersData) ? teachersData : []).filter(teacher => {
          const active = !teacher.status || normalize(teacher.status) === 'active';
          const teacherBranch = normalize(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || '');
          return active && (!wantedBranch || teacherBranch === wantedBranch);
        });
        select.innerHTML = '<option value="">Aucun</option>' + activeTeachers.map(teacher => {
          const id = teacher.uid || teacher.id;
          if (!id) return '';
          const label = String(teacher.name || teacher.displayName || teacher.email || 'Enseignant')
            .replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
          return `<option value="${id}">${label}</option>`;
        }).join('');
        if (activeTeachers.some(t => String(t.uid || t.id) === previousValue)) select.value = previousValue;
        select.title = wantedBranch && !activeTeachers.length
          ? 'Aucun enseignant actif enregistré pour cette branche'
          : (wantedBranch ? 'Enseignants de la branche sélectionnée' : 'Enseignants actifs');
      }

      function populateTeacherSelectForReports() {
        const select = document.getElementById('reportTeacherSelect');

        // ═══ UI DISPLAY FIX ═══
        // Check container exists
        if (!select) {
          console.error('❌ reportTeacherSelect not found');
          return;
        }

        console.log('📋 Populating report teacher select');
        console.log('   All teachers:', teachersData.length);

        let options = '<option value="">Choisir un enseignant</option>';

        // ═══ FILTER ACTIVE TEACHERS ═══
        const activeTeachers = teachersData.filter(teacher => {
          const isActive = teacher.status === 'active';
          console.log('   👨‍🏫 Teacher:', teacher.name, 'Status:', teacher.status, 'Match active:', isActive);
          return isActive;
        });

        console.log('   Found', activeTeachers.length, 'active teachers');

        if (activeTeachers.length === 0) {
          options += '<option value="" disabled>Aucun enseignant actif</option>';
          console.warn('⚠️  No active teachers found');
        } else {
          activeTeachers.forEach(teacher => {
            // ═══ ENSURE UID EXISTS ═══
            const teacherId = teacher.uid || teacher.id;
            if (!teacherId) {
              console.warn('⚠️  Teacher missing uid/id:', teacher.name);
              return;
            }

            options += `<option value="${teacherId}">${teacher.name || 'Nom inconnu'}</option>`;
            console.log('   ✅ Added teacher option:', teacher.name, 'ID:', teacherId);
          });
        }

        select.innerHTML = options;
        console.log('✅ Report teacher select populated with', activeTeachers.length, 'teachers');
      }

      function populateStudentSelects() {
        const select = document.getElementById('reportStudentSelect');
        if (!select) return;
        let options = '<option value="">Choisir un élève</option>';
        studentsData.forEach(s => {
          options += `<option value="${s.id}">${s.name} (${s.classes})</option>`;
        });
        select.innerHTML = options;
      }

      function loadReportTeachersForClass() {
        const classSelect = document.getElementById('reportClassesSelect');
        const teacherSelect = document.getElementById('reportTeacherSelect');

        // Check if elements exist
        if (!classSelect || !teacherSelect) {
          console.warn('⚠️ Report class/teacher selects not found, skipping loadReportTeachersForClass');
          return;
        }

        const className = classSelect.value;

        console.log('👨‍🏫 Loading teachers for class:', className);

        let options = '<option value="">Choisir un enseignant</option>';

        if (!className) {
          // ═══ NO CLASS FILTER - SHOW ALL ACTIVE TEACHERS ═══
          console.log('⏭️  No class selected, showing all active teachers');
          console.log('   Filtering', teachersData.length, 'teachers for status = active');

          const activeTeachers = teachersData.filter(teacher => teacher.status === 'active');
          console.log('   Found', activeTeachers.length, 'active teachers');
          console.log('Filtered teachers:', activeTeachers);
          activeTeachers.forEach(teacher => {
            const teacherId = teacher.uid || teacher.id;
            if (!teacherId) {
              console.warn('⚠️  Teacher missing uid/id:', teacher.name);
              return;
            }

            options += `<option value="${teacherId}">${teacher.name || 'Nom inconnu'}</option>`;
            console.log('   ✅ Added teacher (no filter):', teacher.name);
          });
        } else {
          // ═══ FILTER BY CLASS ═══
          console.log('🎓 Filtering teachers by class:', className);

          const classTeachers = teachersData.filter(teacher => {
            if (teacher.status !== 'active') {
              console.log('   ⏭️  Teacher', teacher.name, 'status is', teacher.status, '(not active)');
              return false;
            }

            // ═══ HANDLE classes TYPES ═══
            const teacherClasses = Array.isArray(teacher.classes)
              ? teacher.classes.map(c => c.toString().toLowerCase().trim())
              : (teacher.classes || "").toString().toLowerCase().split(',').map(c => c.trim()).filter(Boolean);

            console.log('   👨‍🏫 Teacher:', teacher.name, 'Classes:', teacherClasses);

            if (teacherClasses.length === 0) {
              console.log('   ⏭️  Teacher has no classes:', teacher.name);
              return false;
            }

            // ═══ CASE SENSITIVITY FIX ═══
            const classMatch = teacherClasses.some(tc =>
              tc === className.toLowerCase().trim()
            );

            if (classMatch) {
              console.log('   ✅ Teacher matches class:', teacher.name);
            }

            return classMatch;
          });

          console.log('Filtered teachers for class:', classTeachers);

          if (classTeachers.length === 0) {
            options += '<option value="" disabled>Aucun enseignant pour cette classe</option>';
            console.warn('⚠️  No teachers found for class:', className);
          } else {
            classTeachers.forEach(teacher => {
              const teacherId = teacher.uid || teacher.id;
              if (!teacherId) {
                console.warn('⚠️  Teacher missing uid/id:', teacher.name);
                return;
              }

              options += `<option value="${teacherId}">${teacher.name || 'Nom inconnu'}</option>`;
              console.log('   ✅ Added teacher for class:', teacher.name);
            });
          }
        }

        select.innerHTML = options;
        teacherSelect.onchange = loadStudentsForTeacher;
        console.log('✅ Teachers loaded for class selection');
      }

      // Classes management
      function populateStudentClassesSelect() {
        const select = document.getElementById('studentClasses');
        if (!select) return;
        const all = Array.isArray(classesData) ? classesData : [];
        const branchScope = getSecretaryLockedBranch();
        const availableClasses = all.filter(c => {
          const branch = secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || '');
          return !branchScope || branch === branchScope;
        });
        if (!availableClasses.length) {
          select.innerHTML = '<option value="">Aucune classe disponible pour cette branche — vérifiez Gestion Académique</option>';
          select.disabled = true;
          return;
        }

        select.disabled = false;
        const seen = new Set();
        let options = '<option value="">Sélectionner une classe</option>';
        availableClasses.slice().sort((a,b) => String(a.name || a.className || '').localeCompare(String(b.name || b.className || ''), 'fr'))
          .forEach(c => {
            const name = c.name || c.className || c.class || c.classe || '';
            options += `<option value="${name}">${name} (${c.level || c.niveau || 'N/A'})</option>`;
          });
        select.innerHTML = options;
      }

      function populateReportClassesSelect() {
        const select = document.getElementById('reportClassesSelect');
        const historySelect = document.getElementById('historyClassSelect');
        
        if (!classesData || classesData.length === 0) {
          if (select) {
            select.innerHTML = '<option value="">Please create classes first in Academic Management</option>';
            select.disabled = true;
          }
          if (historySelect) {
            historySelect.innerHTML = '<option value="">Aucune classe disponible</option>';
            historySelect.disabled = true;
          }
          return;
        }
        
        if (select) {
          select.disabled = false;
          let options = '<option value="">Choisir une classe</option>';
          classesData.sort((a,b)=> (a.name||'').localeCompare(b.name||'')).forEach(c => {
            options += `<option value="${c.name}">${c.name} (${c.level || 'N/A'})</option>`;
          });
          select.innerHTML = options;
          select.onchange = loadReportTeachersForClass;
          loadReportTeachersForClass();
        }
        
        if (historySelect) {
          historySelect.disabled = false;
          if (typeof onHistoryBranchChange === 'function') {
            onHistoryBranchChange();
          }
        }
      }

      function populateClassesList() {
        const container = document.getElementById('classesList');
        if (!container) return;
        if (!classesData || classesData.length === 0) {
          console.warn('⚠️ Aucune classe trouvée dans classesData');
          container.innerHTML = '<div class="text-muted">Aucune classe définie</div>';
          return;
        }
        console.log('✅ Chargement de %d classe(s):', classesData.length, classesData);
        let html = '';
        classesData
          .filter(c => {
            if (!selectedBranchConfig) return true;
            const branch = normalizeKey(c.branch || c.branche);
            return branch === selectedBranchConfig;
          })
          .forEach(c => {
            // Compter les élèves et enseignants
            const classNameKey = normalizeKey(c.name || c.class || c.classe || '');
            const classBranchKey = normalizeKey(c.branch || c.branche || c.branchName || c.schoolBranch || '');
            const studentCount = studentsData.filter(s => {
              if (isStudentPendingDeliberationAssignment(s)) return false;
              // Même règle canonique que la liste des élèves : une fiche ne compte
              // que dans sa classe actuelle, jamais dans les alias historiques.
              return secretaryStudentMatchesClass(s, c.name || c.class || c.classe || '', c.branch || c.branche || '');
            }).length;
            const teacherCount = teachersData.filter(t => {
              if (!t.classes) return false;
              const classes = Array.isArray(t.classes) ? t.classes : ('' + t.classes).split(',').map(s => s.trim());
              return classes.includes(c.name);
            }).length;

            html += `<div class="card mb-2" style="border-left: 4px solid #0d6efd;">
              <div class="card-body p-3">
                <div class="d-flex justify-content-between align-items-start">
                  <div class="flex-grow-1">
                    <h6 class="mb-1 fw-bold">${c.name}</h6>
                    <small class="text-muted d-block">Niveau: ${c.level || 'N/A'}</small>
                    <small class="text-muted d-block">Capacité: ${c.capacity || '--'}</small>
                    <div class="mt-2">
                      <span class="badge bg-info me-2"><i class="bi bi-people"></i> ${studentCount} élève(s)</span>
                      <span class="badge bg-success"><i class="bi bi-person-badge"></i> ${teacherCount} enseignant(s)</span>
                    </div>
                  </div>
                  <div class="d-flex gap-2 flex-column" style="min-width: 100px;">
                    <button class="btn btn-sm btn-primary" onclick="selectClassForView('${c.name}', '${(c.branch||'').replace(/'/g,'\\\'')}')" title="Voir les détails">
                      <i class="bi bi-eye"></i> Voir
                    </button>
                    <button class="btn btn-sm btn-warning" onclick="editClass('${c.id}', '${c.name}')" title="Éditer la classe">
                      <i class="bi bi-pencil"></i> Éditer
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="deleteClass('${c.id}')" title="Supprimer la classe">
                      <i class="bi bi-trash"></i> Supprimer
                    </button>
                  </div>
                </div>
              </div>
            </div>`;
          });
        container.innerHTML = html;
      }

      function openAddClassModal() {
        document.getElementById('classForm').reset();
        document.getElementById('classId').value = '';
        document.getElementById('classModalTitle').textContent = 'Créer une classe';
        const modal = new bootstrap.Modal(document.getElementById('classModal'));
        modal.show();
      }

      // Secretary branch/section handlers (mirrors comptable.html behavior)
      function handleSecretaryBranchSelection(branchValue) {
        // show/hide section radio labels
        const group = document.getElementById('insBranchSectionGroup');
        if (!group) return;
        // hide all static and dynamic
        document.querySelectorAll('.reg-branch-section').forEach(el => el.style.display = 'none');
        document.querySelectorAll('.reg-branch-section.dynamic').forEach(el => el.remove());
        // show branch-specific
        if (branchValue === 'kacyiru') {
          group.style.display = 'block';
          document.querySelectorAll('.kacyiru-section').forEach(el => el.style.display = 'inline-block');
          // add dynamic sections from DB
          sectionsData.filter(s => s.branch === 'kacyiru').forEach(s => {
            const label = document.createElement('label');
            label.className = 'form-check-label reg-branch-section dynamic';
            label.style.display = 'inline-block';
            label.innerHTML = `<input class="form-check-input" type="radio" name="insBranchSection" value="${s.id}" onchange="handleSecretaryBranchSectionChange()"> ${s.name}`;
            group.querySelector('.d-flex').appendChild(label);
          });
        } else if (branchValue === 'gisozi') {
          group.style.display = 'block';
          document.querySelectorAll('.gisozi-section').forEach(el => el.style.display = 'inline-block');
          sectionsData.filter(s => s.branch === 'gisozi').forEach(s => {
            const label = document.createElement('label');
            label.className = 'form-check-label reg-branch-section dynamic';
            label.style.display = 'inline-block';
            label.innerHTML = `<input class="form-check-input" type="radio" name="insBranchSection" value="${s.id}" onchange="handleSecretaryBranchSectionChange()"> ${s.name}`;
            group.querySelector('.d-flex').appendChild(label);
          });
        } else {
          group.style.display = 'none';
        }
        // reset selection
        const radios = document.getElementsByName('insBranchSection');
        radios.forEach(r => r.checked = false);
        // clear classes until a section is chosen
        populateStudentClassesSelect();
      }

      function handleSecretaryBranchSectionChange() {
        const sel = document.querySelector('input[name="insBranchSection"]:checked');
        if (!sel) return;
        const sectionValue = sel.value;
        // If creche, ensure age tranche options will be shown when creating classes
        // For now, refresh available classes to those matching section branch
        // We keep classesData as-is but client will filter by branch when rendering lists
        populateStudentClassesSelect();
      }

      function editClass(id, name) {
        const classData = classesData.find(c => c.id === id);
        if (!classData) return;
        document.getElementById('classId').value = classData.id;
        document.getElementById('className').value = classData.name || '';
        document.getElementById('classLevel').value = classData.level || '';
        document.getElementById('classBranch').value = classData.branch || '';
        document.getElementById('classCapacity').value = classData.capacity || '';
        document.getElementById('classModalTitle').textContent = 'Modifier la classe: ' + name;
        const modal = new bootstrap.Modal(document.getElementById('classModal'));
        modal.show();
      }

      async function cascadeSecretaryClassRename(classId, oldName, newData) {
        const oldKey = normalizeKey(oldName);
        const newName = String(newData.name || '').trim();
        const branchKey = secretaryNormalizeBranch(newData.branch || '');
        const year = getActiveSecretarySchoolYear();
        if (!oldKey || !newName) return;
        const knownClasses = (Array.isArray(allClassesData) && allClassesData.length) ? allClassesData : classesData;
        const oldNamePeers = knownClasses.filter(record => String(record.id || '') !== String(classId) &&
          normalizeKey(record.name || record.className || record.class || record.classe || '') === oldKey);
        const oldNameBranches = new Set(oldNamePeers
          .map(record => secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || ''))
          .filter(Boolean));
        oldNameBranches.add(branchKey);
        const oldNameIsBranchUnique = oldNameBranches.size === 1 &&
          oldNamePeers.every(record => secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '') === branchKey);

        const updates = {};
        const [studentsSnap, usersSnap, inscriptionsSnap] = await Promise.all([
          database.ref('students').once('value'),
          database.ref('users').once('value'),
          database.ref('inscriptions-scolaires').once('value')
        ]);

        studentsSnap.forEach(child => {
          const s = child.val() || {};
          const sBranch = secretaryStudentBranch(s);
          const sYear = normalizeSecretarySchoolYear(s.academicYear || s.anneeAcademique || s.schoolYear || s.year || '');
          if (sYear && year && sYear !== year) return;

          const fields = ['class','classe','className','class_name','classroom','assignedClass','assignedClasses','classAssigned','classeAffectee','classeAffectée','classeDemandee','classes'];
          const references = secretaryStudentClassReferences(s);
          const hasClassId = ['classId','classID','classeId','classeID'].some(field =>
            [s[field]].flat().some(value => value && [classId,newData.classId].some(id => id && normalizeKey(value) === normalizeKey(id)))
          );
          const hasOldName = references.some(reference => normalizeKey(reference.value) === oldKey);
          const belongsToRenamedClass = hasClassId ||
            (hasOldName && (sBranch === branchKey || (!sBranch && oldNameIsBranchUnique)));
          if (!belongsToRenamedClass) return;

          // Le renommage est atomique : tous les alias d'une fiche qui appartient
          // à cette classe reçoivent le même nom et le même ID. Ne jamais réécrire
          // un tableau "classes" d'un élève d'une autre branche.
          fields.forEach(field => {
            updates['students/' + child.key + '/' + field] =
              (field === 'classes' || field === 'assignedClasses') ? [newName] : newName;
          });
          ['classId','classID','classeId','classeID'].forEach(field => {
            updates['students/' + child.key + '/' + field] = classId;
          });
          updates['students/' + child.key + '/academicYear'] = s.academicYear || year;
          if (newData.level) {
            ['level','niveau','classLevel'].forEach(field => {
              if (s[field] !== undefined) updates['students/' + child.key + '/' + field] = newData.level;
            });
          }
          if (branchKey) {
            ['branch','branche','branchName','schoolBranch'].forEach(field => {
              updates['students/' + child.key + '/' + field] = branchKey;
            });
          }
        });

        usersSnap.forEach(child => {
          const u = child.val() || {};
          if (u.role !== 'teacher') return;
          const teacherBranch = secretaryNormalizeBranch(u.branch || u.branche || u.branchName || u.schoolBranch || '');
          if (teacherBranch && teacherBranch !== branchKey) return;
          if (!teacherBranch && !oldNameIsBranchUnique) return;
          if (Array.isArray(u.classes)) {
            const arr = u.classes.map(v => normalizeKey(v) === oldKey ? newName : v);
            if (JSON.stringify(arr) !== JSON.stringify(u.classes)) updates['users/' + child.key + '/classes'] = arr;
          } else if (normalizeKey(u.classes) === oldKey) {
            updates['users/' + child.key + '/classes'] = newName;
          } else if (typeof u.classes === 'string' && u.classes.split(',').some(v => normalizeKey(v) === oldKey)) {
            updates['users/' + child.key + '/classes'] = u.classes.split(',').map(v => normalizeKey(v) === oldKey ? newName : v.trim()).filter(Boolean).join(', ');
          }
        });

        inscriptionsSnap.forEach(child => {
          const i = child.val() || {};
          const iBranch = secretaryNormalizeBranch(i.branch || i.branche || i.branchName || i.schoolBranch || '');
          const iYear = normalizeSecretarySchoolYear(i.academicYear || i.anneeAcademique || i.schoolYear || i.year || '');
          const hasClassId = [i.classId,i.classID,i.classeId,i.classeID].some(value =>
            value && [classId,newData.classId].some(id => id && normalizeKey(value) === normalizeKey(id))
          );
          if (iBranch && iBranch !== branchKey && !hasClassId) return;
          if (!iBranch && !hasClassId && !oldNameIsBranchUnique) return;
          if (iYear && year && iYear !== year) return;
          ['class','classe','assignedClass','classAssigned','classeAffectee'].forEach(field => {
            if (normalizeKey(i[field]) === oldKey) updates['inscriptions-scolaires/' + child.key + '/' + field] = newName;
          });
        });

        if (Object.keys(updates).length) await database.ref().update(updates);
      }

      document.getElementById('classForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('classId').value;
        const existing = id ? classesData.find(c => c.id === id) : null;
        const data = {
          name: document.getElementById('className').value.trim(),
          level: document.getElementById('classLevel').value,
          branch: getSecretaryLockedBranch() || document.getElementById('classBranch').value,
          capacity: Number(document.getElementById('classCapacity').value) || 0,
          academicYear: getActiveSecretarySchoolYear(),
          schoolYear: getActiveSecretarySchoolYear(),
          updatedAt: new Date().toISOString()
        };
        if (!data.name || !data.level || !data.branch) {
          showNotification('Veuillez remplir le nom, le niveau et la branche de la classe.', 'warning');
          return;
        }

        try {
          if (id) {
            await database.ref('classes/' + id).update(data);
            if (existing) {
              await cascadeSecretaryClassRename(id, existing.name, data);
            }
          } else {
            const classRef = database.ref('classes').push();
            const classId = classRef.key;
            data.dateCreated = new Date().toISOString();
            data.classId = classId;
            await classRef.set(data);
          }

          bootstrap.Modal.getInstance(document.getElementById('classModal'))?.hide();
          showNotification('Classe enregistrée et synchronisée dans tout le système.', 'success');
          // /classes is listened to in real time; all selectors/lists refresh automatically.
        } catch (error) {
          console.error('Erreur synchronisation classe:', error);
          showNotification('Erreur lors de l’enregistrement de la classe : ' + (error.message || error), 'danger');
        }
      });

      function openAddSectionModal() {
        document.getElementById('addSectionForm').reset();
        const modal = new bootstrap.Modal(document.getElementById('addSectionModal'));
        modal.show();
      }

      function toggleSectionAgeTranches(value) {
        const el = document.getElementById('sectionAgeTranches');
        if (!el) return;
        el.style.display = (value === 'Crèche') ? 'block' : 'none';
      }

      async function saveNewSection() {
        const branch = document.getElementById('newSectionBranch').value;
        const name = document.getElementById('newSectionName').value.trim();
        const level = document.getElementById('newSectionLevel').value;
        if (!branch || !name || !level) return showNotification('Remplissez tous les champs requis', 'warning');
        const ageTranches = [];
        if (level === 'Crèche') {
          if (document.getElementById('age_3_6').checked) ageTranches.push('3-6');
          if (document.getElementById('age_6_12').checked) ageTranches.push('6-12');
          if (document.getElementById('age_12_24').checked) ageTranches.push('12-24');
          if (ageTranches.length === 0) return showNotification('Sélectionnez au moins une tranche d\'âge pour la Crèche', 'warning');
        }

        try {
          const ref = database.ref('sections').push();
          const id = ref.key;
          const data = { id, branch, name, level, ageTranches, dateCreated: new Date().toISOString() };
          await ref.set(data);
          bootstrap.Modal.getInstance(document.getElementById('addSectionModal')).hide();
          showNotification('Section créée', 'success');
          // refresh sections and UI
          loadSections();
          // re-evaluate branch selection to show new section
          const currentBranch = document.querySelector('input[name="branche"]:checked')?.value;
          if (currentBranch) handleSecretaryBranchSelection(currentBranch);
        } catch (err) {
          console.error(err);
          showNotification('Erreur: ' + err.message, 'danger');
        }
      }

      function renderAcademicManagementClasses() {
        const container = document.getElementById('academicManagementClassesList'); if (!container) return;
        const source = Array.isArray(allClassesData) && allClassesData.length ? allClassesData : (classesData || []);
        const rows = source.slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'fr', { numeric: true }));
        if (!rows.length) { container.innerHTML = '<div class="text-muted">Aucune classe trouvée dans Firebase (/classes).</div>'; return; }
        let html = '<div class="table-responsive"><table class="table table-sm table-hover align-middle"><thead><tr><th>ID Firebase</th><th>Classe</th><th>Niveau</th><th>Branche</th><th>Année</th><th>Action</th></tr></thead><tbody>';
        rows.forEach(c => { const id = String(c.id || c.classId || ''); const name = String(c.name || c.className || c.class || c.classe || '--'); const year = normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '') || 'Année non définie'; const safeId = id.replace(/'/g, '\\u0027'); html += '<tr><td><code>' + id + '</code></td><td>' + name + '</td><td>' + (c.level || '--') + '</td><td>' + secretaryBranchLabel(getSecretaryClassBranch(c)) + '</td><td>' + year + '</td><td>' + (id ? '<button type="button" class="btn btn-sm btn-outline-danger" onclick="deleteClass(\'' + safeId + '\')"><i class="bi bi-trash"></i> Supprimer</button>' : '<span class="text-muted">ID absent</span>') + '</td></tr>'; });
        html += '</tbody></table></div>'; container.innerHTML = html;
      }
      async function saveAcademicManagementClass(event) {
        event.preventDefault();

        const name = document.getElementById('amClassName').value.trim();
        const level = document.getElementById('amClassLevel').value;
        const branch = document.getElementById('amClassBranch').value;

        if (!name || !level || !branch) {
          showNotification('Please fill name, level and branch.', 'warning');
          return;
        }

        const classRef = database.ref('classes').push();
        const classId = classRef.key;
        await classRef.set({
          classId,
          name,
          level,
          branch,
          dateCreated: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });

        document.getElementById('academicManagementClassForm').reset();
        showNotification('Class saved in /classes with unique ID.', 'success');
      }

      const academicManagementClassForm = document.getElementById('academicManagementClassForm');
      if (academicManagementClassForm) {
        academicManagementClassForm.addEventListener('submit', saveAcademicManagementClass);
      }

      let selectedClassBranch = '';
      function normalizeKey(v){return (v||'').toString().trim().toLowerCase();}
      function selectClassForView(name, branch) {
        selectedClassName = name;
        selectedClassBranch = branch || '';
        document.getElementById('selectedClassName').textContent = `${name} (${branch || 'branche inconnue'})`;
        console.log('🔍 Affichage de la classe:', name, 'branche:', branch);
        console.log('📊 Données disponibles - Élèves:', studentsData.length, 'Enseignants:', teachersData.length, 'Bulletins:', Object.keys(reportsData).length);
        loadStudentsForClass(name, branch);
        loadTeachersForClass(name, branch);
        loadReportsForClass(name);
      }

      function deleteClass(id) {
        if (!confirm('Supprimer cette classe ?')) return;
        moveToSecretaryTrash('classes',id,{source:'classes',reason:'Suppression d’une classe'}).then(()=>{showNotification('Classe placée dans la Corbeille.','success');loadClasses();}).catch(e=>showNotification('Erreur : '+e.message,'danger'));
      }

      function deleteSelectedClassFromDetails() {
        if (!selectedClassName) {
          showNotification('Aucune classe sélectionnée', 'warning');
          return;
        }

        const target = (classesData || []).find(c => {
          const sameName = normalizeKey(c.name || c.class || c.classe) === normalizeKey(selectedClassName);
          const targetBranch = normalizeKey(selectedClassBranch || '');
          const rowBranch = normalizeKey(c.branch || c.branche || '');
          if (!sameName) return false;
          if (!targetBranch) return true;
          return !rowBranch || rowBranch === targetBranch;
        });

        if (!target || !target.id) {
          showNotification('Classe introuvable dans la base', 'error');
          return;
        }

        deleteClass(target.id);
      }

      function loadStudentsForClass(className, branchName) {
        const container = document.getElementById('classStudentsList');
        if (!container) {
          console.error('❌ Conteneur classStudentsList non trouvé');
          return;
        }
        const normalizedBranch = normalizeKey(branchName);

        console.log('📚 Recherche élèves pour classe:', className, 'branche:', branchName);
        console.log('   Total élèves dans studentsData:', studentsData.length);
        
        currentClassStudents = studentsData.filter(s => {
          if (isStudentPendingDeliberationAssignment(s)) return false;
          const studentBranch = secretaryStudentBranch(s);
          const classMatch = secretaryStudentMatchesClass(s, className, branchName);
          // Une classe homonyme d'une autre branche ne doit jamais récupérer cet élève.
          // secretaryStudentBranch() tente de déduire la branche depuis une référence de classe unique.
          // Si la branche reste vide ou ambiguë, on exclut l'élève plutôt que de l'afficher dans plusieurs branches.
          const branchMatch = normalizedBranch
            ? studentBranch === secretaryNormalizeBranch(normalizedBranch)
            : true;
          return classMatch && branchMatch;
        });
        
        console.log('📊 Élèves trouvés pour cette classe:', currentClassStudents.length);
        currentClassStudents.forEach(s => console.log('   ✅', s.name, 'Classe:', s.class, 'Branche:', s.branch || 'SANS BRANCHE'));
        
        // Populate branch filter
        populateClassStudentsBranchFilter();
        
        // Render students (initially all)
        renderClassStudents();
      }

      function populateClassStudentsBranchFilter() {
        const select = document.getElementById('classStudentsBranchFilter');
        if (!select) return;
        const branches = [...new Set(currentClassStudents.map(s => s.branch || s.branche || s.branchName || s.schoolBranch || '').map(b => normalizeKey(b)).filter(Boolean))].sort();
        let options = '<option value="">Toutes les branches</option>';
        branches.forEach(b => options += `<option value="${b}">${b}</option>`);
        select.innerHTML = options;
        if (accountBranchConfig) { select.value = accountBranchConfig; select.disabled = true; }
      }

      function filterClassStudentsByBranch() {
        renderClassStudents();
      }

      function renderClassStudents() {
        const container = document.getElementById('classStudentsList');
        const branchFilter = document.getElementById('classStudentsBranchFilter').value;
        
        let filteredStudents = currentClassStudents;
        
        // First, apply branch filter if selected
        if (branchFilter) {
          filteredStudents = filteredStudents.filter(s => {
            const studentBranch = secretaryStudentBranch(s);
            return studentBranch === secretaryNormalizeBranch(branchFilter);
          });
        }

        // Then, if a teacher is selected, additionally filter by teacher branch.
        // Legacy students with no branch are kept visible rather than hidden.
        if (currentSelectedTeacherForAssignment) {
          const teacher = teachersData.find(t => t.uid === currentSelectedTeacherForAssignment || t.id === currentSelectedTeacherForAssignment);
          if (teacher && teacher.branch && teacher.branch.trim()) {
            filteredStudents = filteredStudents.filter(s => {
              const studentBranch = secretaryStudentBranch(s);
              return !studentBranch || studentBranch === secretaryNormalizeBranch(teacher.branch);
            });
          }
        }
        
        if (filteredStudents.length === 0) {
          container.innerHTML = '<div class="alert alert-warning p-2"><i class="bi bi-exclamation-triangle"></i> Aucun élève trouvé avec ce filtre</div>';
          return;
        }
        
        let html = '<div class="list-group list-group-flush">';
        filteredStudents.forEach(s => {
          const isChecked = selectedClassStudentIds.includes(s.id) ? 'checked' : '';
          html += `<div class="list-group-item class-student-row">
            <div class="d-flex align-items-start gap-2">
              <input type="checkbox" class="form-check-input mt-1" value="${s.id}" ${isChecked} onchange="toggleClassStudentSelection('${s.id}')">
              <div class="flex-grow-1">
                <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
                  <div><strong>${s.name || 'N/A'}</strong><br>
                    <small class="text-muted"><i class="bi bi-person"></i> Parent: ${s.parent || s.chefNomPrenom || 'N/A'} · ${s.phone || s.chefTelephone || 'Pas de téléphone'}</small>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline-primary" onclick="openStudentTransferModal('${s.id}')"><i class="bi bi-arrow-left-right me-1"></i> Transférer</button>
                </div>
              </div>
            </div>
          </div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      }

      // Ouvre le transfert depuis la liste des élèves d'une classe.
      function openStudentTransferModal(studentId) {
        const student = (studentsData || []).find(s => s.id === studentId);
        if (!student) {
          showNotification('Élève introuvable', 'warning');
          return;
        }
        const modalEl = document.getElementById('studentTransferModal');
        const idEl = document.getElementById('transferStudentId');
        const branchEl = document.getElementById('transferBranch');
        const classEl = document.getElementById('transferClass');
        const yearEl = document.getElementById('transferAcademicYear');
        const reasonEl = document.getElementById('transferReason');
        const labelEl = document.getElementById('studentTransferStudentLabel');
        if (!modalEl || !idEl || !branchEl || !classEl || !yearEl) return;

        const allowedBranches = getSecretaryTransferBranches();
        const currentBranch = getSecretaryClassBranch(student);
        const currentClass = getSecretaryStudentClass(student);
        const currentYear = student.academicYear || student.anneeAcademique || student.schoolYear || '';

        idEl.value = student.id;
        if (labelEl) labelEl.textContent = (student.name || 'Élève') + ' · Classe actuelle : ' + (currentClass || '--') + ' · Branche : ' + (currentBranch || '--');
        if (reasonEl) reasonEl.value = '';

        branchEl.innerHTML = allowedBranches.map(b => '<option value="' + b + '">' + secretaryBranchLabel(b) + '</option>').join('');
        branchEl.value = allowedBranches.includes(currentBranch) ? currentBranch : (allowedBranches[0] || '');
        branchEl.onchange = function(){ populateTransferClassSelect(currentClass); };
        populateTransferClassSelect(currentClass);
        yearEl.innerHTML = getSecretaryYearOptions(currentYear);

        bootstrap.Modal.getOrCreateInstance(modalEl).show();
      }

      function populateTransferClassSelect(preferredClass = '') {
        const branchEl = document.getElementById('transferBranch');
        const classEl = document.getElementById('transferClass');
        if (!branchEl || !classEl) return;
        const branch = secretaryNormalizeBranch(branchEl.value || '');
        classEl.innerHTML = getSecretaryClassOptions(branch, preferredClass);
        classEl.disabled = !classEl.options.length || (classEl.options.length === 1 && !classEl.options[0].value);
      }

      async function confirmStudentTransfer() {
        const studentId = document.getElementById('transferStudentId')?.value;
        const newBranch = secretaryNormalizeBranch(document.getElementById('transferBranch')?.value || '');
        const newClass = (document.getElementById('transferClass')?.value || '').trim();
        const academicYear = (document.getElementById('transferAcademicYear')?.value || '').trim();
        const reason = (document.getElementById('transferReason')?.value || '').trim();
        const student = (studentsData || []).find(s => s.id === studentId);

        if (!student) return showNotification('Élève introuvable', 'danger');
        const allowedBranches = getSecretaryTransferBranches().map(secretaryNormalizeBranch);
        if (!newBranch || !newClass || !academicYear) {
          return showNotification('Branche, classe et année académique sont obligatoires.', 'warning');
        }
        if (allowedBranches.length && !allowedBranches.includes(newBranch)) {
          return showNotification('Branche de destination invalide.', 'danger');
        }

        const targetClass = (classesData || []).find(c =>
          secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || '') === newBranch &&
          secretaryNormalizeBranch(c.name || c.className || c.class || c.classe || c.id || '') === secretaryNormalizeBranch(newClass)
        );
        if (!targetClass) return showNotification('La classe choisie n’existe pas dans cette branche.', 'danger');

        const oldBranch = getSecretaryClassBranch(student);
        const oldClass = getSecretaryStudentClass(student);
        if (oldBranch === newBranch && secretaryNormalizeBranch(oldClass) === secretaryNormalizeBranch(newClass)) {
          return showNotification('L’élève est déjà dans cette classe et cette branche.', 'info');
        }

        if (!window.confirm(
          'Confirmer le transfert de ' + (student.name || 'cet élève') + ' ?\n\n' +
          (oldClass || '--') + ' (' + (oldBranch || '--') + ') → ' + newClass + ' (' + newBranch + ')\n' +
          'Année : ' + academicYear
        )) return;

        const now = new Date().toISOString();
        const updates = {};
        secretaryAddCanonicalClassUpdates(updates, studentId, newClass, newBranch, academicYear);

        const transferRef = database.ref('studentTransfers').push();
        updates['studentTransfers/' + transferRef.key] = {
          studentId: studentId,
          studentName: student.name || '',
          fromBranch: oldBranch,
          fromClass: oldClass,
          toBranch: newBranch,
          toClass: newClass,
          academicYear: academicYear,
          reason: reason,
          transferredAt: now,
          transferredBy: currentUserId || currentUser?.uid || ''
        };

        const linked = (inscriptionsData || []).filter(i =>
          i.studentId === studentId ||
          ((i.nomPrenom || '').trim().toLowerCase() === (student.name || '').trim().toLowerCase() &&
           (!i.dateNaissance || !student.dob || i.dateNaissance === student.dob))
        );
        linked.forEach(i => {
          const history = Array.isArray(i.transferHistory) ? i.transferHistory : [];
          const base = 'inscriptions-scolaires/' + i.id + '/';
          updates[base + 'studentId'] = studentId;
          updates[base + 'branche'] = newBranch;
          updates[base + 'branch'] = newBranch;
          updates[base + 'classe'] = newClass;
          updates[base + 'class'] = newClass;
          updates[base + 'anneeAcademique'] = academicYear;
          updates[base + 'academicYear'] = academicYear;
          updates[base + 'transferHistory'] = history.concat([{
            from: { branch: oldBranch, class: oldClass, academicYear: student.academicYear || student.anneeAcademique || '' },
            to: { branch: newBranch, class: newClass, academicYear: academicYear },
            reason: reason,
            date: now,
            by: currentUser?.email || 'Secrétariat'
          }]);
        });

        try {
          await database.ref().update(updates);
          bootstrap.Modal.getOrCreateInstance(document.getElementById('studentTransferModal')).hide();
          showNotification('Transfert réussi : ' + (student.name || 'élève') + ' → ' + newClass + ' (' + newBranch + ')', 'success');
          selectedClassStudentIds = selectedClassStudentIds.filter(id => id !== studentId);
          if (selectedClassName) loadStudentsForClass(selectedClassName, selectedClassBranch);
          renderEnrolledStudents();
        } catch (error) {
          console.error('Erreur transfert élève:', error);
          showNotification('Erreur lors du transfert : ' + (error.message || error), 'danger');
        }
      }

      function getSelectedSecretaryStudents() {
        return Array.from(secretaryStudentSelection)
          .map(id => studentsData.find(student => String(student.id) === id && !student._registrationOnly))
          .filter(Boolean);
      }

      function openSecretaryStudentBulkModal(mode) {
        const selected = getSelectedSecretaryStudents();
        if (!selected.length) {
          showNotification('Sélectionnez au moins une fiche élève.', 'warning');
          return;
        }
        if (mode !== 'class' && mode !== 'transfer') return;

        const branches = Array.from(new Set(selected
          .map(student => secretaryNormalizeBranch(student.branch || student.branche || student.branchName || student.schoolBranch || ''))
          .filter(Boolean)));
        if (mode === 'class' && branches.length !== 1) {
          showNotification('Pour changer uniquement la classe, sélectionnez des élèves de la même branche. Utilisez « Transférer » pour changer de branche.', 'warning');
          return;
        }

        secretaryStudentBulkMode = mode;
        const title = document.getElementById('secretaryStudentBulkTitle');
        const summary = document.getElementById('secretaryStudentBulkSummary');
        const branchWrap = document.getElementById('secretaryStudentBulkBranchWrap');
        const yearWrap = document.getElementById('secretaryStudentBulkYearWrap');
        const reasonWrap = document.getElementById('secretaryStudentBulkReasonWrap');
        const branchSelect = document.getElementById('secretaryStudentBulkBranch');
        const yearSelect = document.getElementById('secretaryStudentBulkYear');
        const reasonInput = document.getElementById('secretaryStudentBulkReason');
        const error = document.getElementById('secretaryStudentBulkError');
        if (!title || !summary || !branchWrap || !yearWrap || !reasonWrap || !branchSelect || !yearSelect || !reasonInput || !error) {
          showNotification('Le formulaire d’action groupée est indisponible.', 'danger');
          return;
        }

        title.textContent = mode === 'class' ? 'Changer la classe' : 'Transférer les élèves';
        summary.textContent = mode === 'class'
          ? 'Nouvelle classe pour ' + selected.length + ' élève(s) de la branche ' + secretaryBranchLabel(branches[0]) + '.'
          : 'Nouvelle branche et classe pour ' + selected.length + ' élève(s). Le transfert sera ajouté à leur historique.';
        branchWrap.classList.toggle('d-none', mode === 'class');
        yearWrap.classList.toggle('d-none', mode === 'class');
        reasonWrap.classList.toggle('d-none', mode !== 'transfer');
        reasonInput.value = '';
        error.textContent = '';

        const allowedBranches = getSecretaryTransferBranches().map(secretaryNormalizeBranch);
        const defaultBranch = mode === 'class'
          ? branches[0]
          : (branches.length === 1 && allowedBranches.includes(branches[0])
            ? branches[0]
            : (allowedBranches.includes(getSecretaryProfileBranch()) ? getSecretaryProfileBranch() : allowedBranches[0]));
        branchSelect.innerHTML = (mode === 'class' ? [defaultBranch] : allowedBranches)
          .map(branch => '<option value="' + branch + '">' + secretaryBranchLabel(branch) + '</option>')
          .join('');
        branchSelect.value = defaultBranch || '';

        const activeYear = getActiveSecretarySchoolYear();
        yearSelect.innerHTML = getSecretaryYearOptions(activeYear);
        yearSelect.value = activeYear;
        populateSecretaryStudentBulkClassSelect();
        bootstrap.Modal.getOrCreateInstance(document.getElementById('secretaryStudentBulkModal')).show();
      }

      function populateSecretaryStudentBulkClassSelect() {
        const branch = secretaryNormalizeBranch(document.getElementById('secretaryStudentBulkBranch')?.value || '');
        const year = String(document.getElementById('secretaryStudentBulkYear')?.value || '').trim();
        const classSelect = document.getElementById('secretaryStudentBulkClass');
        if (!classSelect) return;
        const previous = classSelect.value;
        const rows = getSecretaryClassesForYear(year, branch).filter(record => getSecretaryClassBranch(record) === branch);
        classSelect.innerHTML = '<option value="">-- Classe --</option>';
        rows.forEach(record => {
          const name = String(record.name || record.className || record.class || record.classe || '').trim();
          if (!name) return;
          const option = document.createElement('option');
          option.value = name;
          option.textContent = name + (record.level ? ' · ' + record.level : '');
          classSelect.appendChild(option);
        });
        classSelect.value = rows.some(record =>
          normalizeKey(record.name || record.className || record.class || record.classe || '') === normalizeKey(previous)
        ) ? previous : '';
        classSelect.disabled = classSelect.options.length <= 1;
      }

      function appendSecretaryBulkEnrollmentClassUpdates(updates, studentIds, className, classId, branchName, classLevel, activeYear, enrollmentRecords) {
        const activeYearKey = normalizeSecretarySchoolYear(activeYear);
        const linkedByStudent = new Map(studentIds.map(id => [String(id), []]));
        enrollmentRecords.forEach(record => {
          const enrollment = record.data || {};
          const linkedId = String(enrollment.studentId || enrollment.studentUid || enrollment.student_id || enrollment.eleveId || enrollment.eleve_id || '').trim();
          if (linkedByStudent.has(linkedId)) {
            linkedByStudent.get(linkedId).push({
              id: record.id,
              enrollment,
              yearKey: normalizeSecretarySchoolYear(enrollment.academicYear || enrollment.schoolYear || enrollment.anneeScolaire || enrollment.anneeAcademique || enrollment.year || enrollment.annee || '')
            });
          }
        });

        studentIds.forEach(id => {
          const linked = linkedByStudent.get(String(id)) || [];
          const active = linked.filter(item => item.yearKey && item.yearKey === activeYearKey);
          const dated = linked.filter(item => item.yearKey);
          const legacy = linked.filter(item => !item.yearKey);
          const targets = active.length ? active : (!dated.length && legacy.length === 1 ? legacy : []);
          if (!targets.length && linked.length) {
            console.warn('Classe groupée mise à jour sans modifier les inscriptions ambiguës.', { studentId: id, activeYear: activeYearKey, linked: linked.map(item => ({ id: item.id, year: item.yearKey || 'sans année' })) });
          }
          targets.forEach(item => {
            const base = 'inscriptions-scolaires/' + item.id + '/';
            ['class','classe','classes','className','class_name','classroom','classAssigned','assignedClass','classeAffectee','classeDemandee'].forEach(field => {
              updates[base + field] = field === 'classes' ? [className] : className;
            });
            updates[base + 'assignedClasses'] = [className];
            ['classId','classID','classeId','classeID'].forEach(field => { updates[base + field] = classId; });
            ['branch','branche','branchName','schoolBranch'].forEach(field => { updates[base + field] = branchName; });
            ['level','niveau','classLevel'].forEach(field => { updates[base + field] = classLevel; });
            updates[base + 'updatedAt'] = new Date().toISOString();
          });
        });
      }

      async function confirmSecretaryStudentBulkAction() {
        if (secretaryStudentBulkBusy) return;
        const selected = getSelectedSecretaryStudents();
        if (!selected.length) {
          showNotification('Aucune fiche élève valide n’est sélectionnée.', 'warning');
          return;
        }
        const branch = secretaryNormalizeBranch(document.getElementById('secretaryStudentBulkBranch')?.value || '');
        const className = String(document.getElementById('secretaryStudentBulkClass')?.value || '').trim();
        const academicYear = String(document.getElementById('secretaryStudentBulkYear')?.value || '').trim();
        const reason = String(document.getElementById('secretaryStudentBulkReason')?.value || '').trim();
        const error = document.getElementById('secretaryStudentBulkError');
        const confirmButton = document.getElementById('secretaryStudentBulkConfirm');
        if (error) error.textContent = '';
        if (!branch || !className || !academicYear) {
          if (error) error.textContent = 'Branche, classe et année académique sont obligatoires.';
          return;
        }
        if (secretaryStudentBulkMode === 'class') {
          const sourceBranches = new Set(selected.map(student =>
            secretaryNormalizeBranch(student.branch || student.branche || student.branchName || student.schoolBranch || '')
          ));
          if (sourceBranches.size !== 1 || !sourceBranches.has(branch)) {
            if (error) error.textContent = 'Le changement de classe doit rester dans la branche actuelle de tous les élèves sélectionnés.';
            return;
          }
        } else if (secretaryStudentBulkMode === 'transfer' && !getSecretaryTransferBranches().map(secretaryNormalizeBranch).includes(branch)) {
          if (error) error.textContent = 'La branche de destination est invalide.';
          return;
        } else if (secretaryStudentBulkMode !== 'transfer') {
          if (error) error.textContent = 'Type d’action groupée invalide.';
          return;
        }

        const targetClass = getSecretaryClassesForYear(academicYear, branch).find(record =>
          getSecretaryClassBranch(record) === branch &&
          normalizeKey(record.name || record.className || record.class || record.classe || '') === normalizeKey(className)
        );
        if (!targetClass) {
          if (error) error.textContent = 'La classe choisie n’existe pas pour cette branche et cette année.';
          return;
        }

        const changed = selected.filter(student =>
          getSecretaryClassBranch(student) !== branch ||
          normalizeKey(getSecretaryStudentClass(student)) !== normalizeKey(className) ||
          normalizeSecretarySchoolYear(student.academicYear || student.anneeAcademique || student.schoolYear || student.year || '') !== normalizeSecretarySchoolYear(academicYear)
        );
        if (!changed.length) {
          if (error) error.textContent = 'Les élèves sélectionnés sont déjà dans cette branche, cette classe et cette année.';
          return;
        }
        const isTransfer = secretaryStudentBulkMode === 'transfer';
        const actionLabel = isTransfer ? 'transférer' : 'changer la classe de';
        if (!window.confirm(
          'Confirmer l’action pour ' + changed.length + ' élève(s) ?\n\n' +
          'Vous allez ' + actionLabel + ' :\n' +
          changed.map(student => (student.name || 'Élève') + ' — ' + (getSecretaryStudentClass(student) || '--') + ' (' + (getSecretaryClassBranch(student) || '--') + ')').join('\n') +
          '\n\nDestination : ' + className + ' (' + branch + ')\nAnnée : ' + academicYear +
          (isTransfer ? '\nMotif : ' + (reason || 'Non précisé') : '')
        )) return;

        secretaryStudentBulkBusy = true;
        if (confirmButton) confirmButton.disabled = true;
        let updateSucceeded = false;
        try {
          const updates = {};
          const classLevel = targetClass.level || targetClass.niveau || '';
          changed.forEach(student => {
            const id = String(student.id);
            const oldBranch = getSecretaryClassBranch(student);
            const oldClass = getSecretaryStudentClass(student);
            secretaryAddCanonicalClassUpdates(updates, id, className, branch, academicYear);
            ['level','niveau','classLevel'].forEach(field => { updates['students/' + id + '/' + field] = classLevel; });
            if (isTransfer) {
              const transferRef = database.ref('studentTransfers').push();
              updates['studentTransfers/' + transferRef.key] = {
                studentId: id,
                studentName: student.name || '',
                fromBranch: oldBranch,
                fromClass: oldClass,
                toBranch: branch,
                toClass: className,
                academicYear,
                reason,
                transferredAt: new Date().toISOString(),
                transferredBy: currentUserId || currentUser?.uid || ''
              };
            }
          });

          const enrollmentSnapshot = await database.ref('inscriptions-scolaires').once('value');
          const enrollmentRecords = [];
          enrollmentSnapshot.forEach(child => enrollmentRecords.push({ id: child.key, data: child.val() || {} }));
          if (isTransfer) {
            changed.forEach(student => {
              const id = String(student.id);
              const linked = enrollmentRecords.filter(enrollment => {
                const linkedId = String(enrollment.data.studentId || enrollment.data.studentUid || enrollment.data.student_id || enrollment.data.eleveId || enrollment.data.eleve_id || '').trim();
                const sameName = String(enrollment.data.nomPrenom || enrollment.data.name || '').trim().toLowerCase() === String(student.name || '').trim().toLowerCase();
                const birthMatches = !enrollment.data.dateNaissance || !student.dob || enrollment.data.dateNaissance === student.dob;
                return linkedId === id || (sameName && birthMatches);
              });
              linked.forEach(enrollment => {
                const base = 'inscriptions-scolaires/' + enrollment.id + '/';
                const history = Array.isArray(enrollment.data.transferHistory) ? enrollment.data.transferHistory : [];
                updates[base + 'studentId'] = id;
                updates[base + 'branche'] = branch;
                updates[base + 'branch'] = branch;
                updates[base + 'classe'] = className;
                updates[base + 'class'] = className;
                updates[base + 'anneeAcademique'] = academicYear;
                updates[base + 'academicYear'] = academicYear;
                updates[base + 'transferHistory'] = history.concat([{
                  from: { branch: getSecretaryClassBranch(student), class: getSecretaryStudentClass(student), academicYear: student.academicYear || student.anneeAcademique || '' },
                  to: { branch, class: className, academicYear },
                  reason,
                  date: new Date().toISOString(),
                  by: currentUser?.email || 'Secrétariat'
                }]);
              });
            });
          } else {
            appendSecretaryBulkEnrollmentClassUpdates(
              updates,
              changed.map(student => String(student.id)),
              className,
              targetClass.id || targetClass.classId || className,
              branch,
              classLevel,
              academicYear,
              enrollmentRecords
            );
          }

          await database.ref().update(updates);
          updateSucceeded = true;
        } catch (bulkError) {
          console.error('Erreur action groupée élèves:', bulkError);
          if (error) error.textContent = 'Échec de l’action : ' + (bulkError?.message || bulkError);
          showNotification('Échec de l’action groupée : ' + (bulkError?.message || bulkError), 'danger');
        } finally {
          secretaryStudentBulkBusy = false;
          if (confirmButton) confirmButton.disabled = false;
        }
        if (!updateSucceeded) return;
        secretaryStudentSelection.clear();
        bootstrap.Modal.getOrCreateInstance(document.getElementById('secretaryStudentBulkModal')).hide();
        showNotification(isTransfer
          ? changed.length + ' élève(s) transféré(s), historique enregistré.'
          : 'Classe modifiée pour ' + changed.length + ' élève(s).', 'success');
        try {
          loadStudents(currentUser?.uid);
          renderEnrolledStudents();
        } catch (refreshError) {
          console.error('Action groupée enregistrée, mais actualisation de la liste impossible:', refreshError);
          showNotification('Les modifications sont enregistrées, mais la liste n’a pas pu être actualisée. Rechargez la page.', 'warning');
        }
      }

      async function deleteSelectedSecretaryStudents() {
        if (secretaryStudentBulkBusy) return;
        const selected = getSelectedSecretaryStudents();
        if (!selected.length) {
          showNotification('Sélectionnez au moins une fiche élève à placer dans la Corbeille.', 'warning');
          return;
        }
        if (!window.confirm(
          'Placer ' + selected.length + ' fiche(s) élève(s) dans la Corbeille ?\n\n' +
          selected.map(student => student.name || student.id).join('\n') +
          '\n\nLes fiches pourront être restaurées depuis la Corbeille.'
        )) return;

        secretaryStudentBulkBusy = true;
        try {
          let moved = 0;
          const failures = [];
          for (const student of selected) {
            try {
              const didMove = await moveToSecretaryTrash('students', student.id, {
                source: 'students-bulk',
                reason: 'Suppression groupée depuis la gestion des élèves',
                label: student.name || student.id
              });
              if (!didMove) throw new Error('Fiche élève introuvable.');
              secretaryStudentSelection.delete(String(student.id));
              moved++;
            } catch (deleteError) {
              failures.push((student.name || student.id) + ': ' + (deleteError?.message || deleteError));
              console.error('Erreur suppression groupée élève:', student.id, deleteError);
            }
          }
          showNotification(
            moved + ' fiche(s) placée(s) dans la Corbeille.' + (failures.length ? ' Échecs : ' + failures.slice(0, 3).join(' · ') : ''),
            failures.length ? (moved ? 'warning' : 'danger') : 'success'
          );
          try {
            loadStudents(currentUser?.uid);
          } catch (refreshError) {
            console.error('Suppression groupée effectuée, mais actualisation de la liste impossible:', refreshError);
            showNotification('La suppression est effectuée, mais la liste n’a pas pu être actualisée. Rechargez la page.', 'warning');
          }
        } finally {
          secretaryStudentBulkBusy = false;
        }
      }

      function toggleClassStudentSelection(studentId) {
        const index = selectedClassStudentIds.indexOf(studentId);
        if (index > -1) {
          selectedClassStudentIds.splice(index, 1);
        } else {
          selectedClassStudentIds.push(studentId);
        }
      }

      function assignSelectedStudentsToTeacher(teacherId) {
        if (!teacherId) {
          showNotification('Aucun enseignant sélectionné', 'warning');
          return;
        }
        if (selectedClassStudentIds.length === 0) {
          showNotification('Aucun élève sélectionné', 'warning');
          return;
        }

        const teacher = teachersData.find(t => t.uid === teacherId || t.id === teacherId);
        if (!teacher) {
          showNotification('Enseignant non trouvé', 'danger');
          return;
        }

        const teacherName = teacher.name || 'Unknown';
        const teacherBranch = secretaryNormalizeBranch(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch || '');
        const targetClassName = String(selectedClassName || '').trim();
        const targetBranch = secretaryNormalizeBranch(selectedClassBranch || '');
        const teacherClassValues = [];
        const addTeacherClass = value => {
          if (Array.isArray(value)) { value.forEach(addTeacherClass); return; }
          if (value && typeof value === 'object') {
            addTeacherClass(value.name || value.className || value.class || value.classe || value.id || '');
            return;
          }
          String(value || '').split(',').map(v => v.trim()).filter(Boolean).forEach(v => {
            if (!teacherClassValues.some(existing => normalizeKey(existing) === normalizeKey(v))) teacherClassValues.push(v);
          });
        };
        ['class','classes','classe','className','class_name','classroom'].forEach(key => addTeacherClass(teacher[key]));
        const teacherCanTeachTargetClass = !teacherClassValues.length ||
          teacherClassValues.some(value => normalizeKey(value) === normalizeKey(targetClassName));

        // Compter les élèves déjà assignés à cet enseignant dans la branche concernée.
        const alreadyAssignedCount = studentsData.filter(s =>
          String(s.teacherId || '') === String(teacherId) &&
          (!teacherBranch || secretaryStudentBranch(s) === teacherBranch)
        ).length;

        // Valider chaque élève contre la classe et la branche réellement ouvertes,
        // pas contre une ancienne valeur d'alias ni contre une classe homonyme.
        const invalidStudents = [];
        const validStudents = [];
        selectedClassStudentIds.forEach(studentId => {
          const student = studentsData.find(s => String(s.id) === String(studentId));
          if (!student || !targetClassName ||
              !secretaryStudentMatchesClass(student, targetClassName, targetBranch) ||
              (targetBranch && secretaryStudentBranch(student) !== targetBranch) ||
              (teacherBranch && targetBranch && teacherBranch !== targetBranch) ||
              !teacherCanTeachTargetClass) {
            invalidStudents.push(student?.name || 'Élève introuvable');
          } else {
            validStudents.push(String(studentId));
          }
        });

        if (invalidStudents.length > 0) {
          showNotification(`Refusé: ${invalidStudents.join(', ')} n'ont pas la même classe/branche que l'enseignant (${teacherBranch})`, 'warning');
          return;
        }

        if (validStudents.length === 0) {
          showNotification('Aucun élève valide à assigner', 'warning');
          return;
        }

        const updates = {};
        validStudents.forEach(studentId => {
          updates[`students/${studentId}/teacherId`] = teacherId;
          updates[`students/${studentId}/teacherName`] = teacherName;
        });

        database.ref().update(updates)
          .then(() => {
            const newTotal = alreadyAssignedCount + validStudents.length;
            showNotification(`${validStudents.length} élève(s) assigné(s) à ${teacherName} (${newTotal} élèves au total)`, 'success');
            selectedClassStudentIds = [];
            renderClassStudents();
            loadTeachersForClass(selectedClassName, selectedClassBranch); // Refresh teacher list to show updated counts
          })
          .catch(err => showNotification('Erreur: ' + err.message, 'danger'));
      }

      function loadTeachersForClass(className, branchName) {
        const container = document.getElementById('classTeachersList');

        // ═══ UI DISPLAY FIX ═══
        // Clear container before rendering
        // Check container exists
        if (!container) {
          console.error('❌ Conteneur classTeachersList non trouvé');
          return;
        }

        console.log('👨‍🏫 Recherche enseignants pour classe:', className);
        console.log('   Total enseignants dans teachersData:', teachersData.length);

        if (!className) {
          container.innerHTML = '<div class="alert alert-info p-2"><i class="bi bi-info-circle"></i> Veuillez sélectionner une classe</div>';
          return;
        }

        // ═══ FILTER TEACHERS BY CLASS ═══
        const targetClass = normalizeKey(className);
        const targetBranch = normalizeKey(branchName || selectedClassBranch || '');
        const teachers = teachersData.filter(teacher => {
          if (!teacher.uid) {
            console.warn('⚠️  Teacher missing uid:', teacher.name);
            return false;
          }

          const teacherClass = normalizeKey(teacher.class || teacher.classes || teacher.classe);
          const teacherBranch = normalizeKey(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch);
          const classMatch = teacherClass === targetClass;
          const branchMatch = targetBranch ? teacherBranch === targetBranch : true;

          console.log('   👨‍🏫 Teacher:', teacher.name, 'Class:', teacherClass, 'Branch:', teacherBranch, 'Target Class:', className, 'Target Branch:', targetBranch, 'Match:', classMatch && branchMatch);

          return classMatch && branchMatch;
        });

        console.log('📊 Enseignants trouvés pour classe', className + ':', teachers.length);

        if (teachers.length === 0) {
          container.innerHTML = '<div class="alert alert-warning p-2"><i class="bi bi-exclamation-triangle"></i> Aucun enseignant assigné à cette classe</div>';
          return;
        }

        // ═══ RENDER TEACHERS ═══
        let html = '<ul class="list-group list-group-flush">';
        teachers.forEach(teacher => {
          const teacherClass = teacher.class || 'N/A';
          const teacherBranch = teacher.branch || 'N/A';
          const displayName = `${teacher.name || 'N/A'} (${teacherClass} - ${teacherBranch})`;
          const isSelected = currentSelectedTeacherForAssignment === teacher.uid || currentSelectedTeacherForAssignment === teacher.id;
          const selectionClass = isSelected ? 'active' : '';

          // Count assigned students for this teacher (filtered by branch)
          const teacherBranchNormalized = normalizeKey(teacher.branch || teacher.branche || teacher.branchName || teacher.schoolBranch);
          const assignedCount = studentsData.filter(s => {
            const studentBranchNormalized = normalizeKey(s.branch || s.branche || s.branchName || s.schoolBranch);
            return (s.teacherId === teacher.uid || s.teacherId === teacher.id) && studentBranchNormalized === teacherBranchNormalized;
          }).length;

          html += `<li class="list-group-item ${selectionClass}">
            <div class="d-flex align-items-center justify-content-between">
              <div class="flex-grow-1">
                <strong>${displayName}</strong><br>
                <small class="text-muted"><i class="bi bi-book"></i> ${teacher.subject || 'Matière non spécifiée'}</small><br>
                <small class="text-success"><i class="bi bi-people"></i> ${assignedCount} élève(s) assigné(s)</small>
              </div>
              <div class="text-end">
                <button class="btn btn-sm btn-outline-primary ms-2" onclick="selectTeacherForAssignment('${teacher.uid || teacher.id}', '${displayName.replace(/'/g, "\\'")}')">
                  <i class="bi bi-hand-index"></i> Sélectionner
                </button>
              </div>
            </div>
          </li>`;
        });
        html += '</ul>';
        container.innerHTML = html;
      }

      function selectTeacherForAssignment(teacherId, teacherName) {
        currentSelectedTeacherForAssignment = teacherId;
        showNotification(`Enseignant sélectionné: ${teacherName}`, 'info');
        // Reload teachers to show selection highlight
        const className = selectedClassName;
        if (className) {
          loadTeachersForClass(className);
        }
      }

      function loadReportsForClass(className) {
        const container = document.getElementById('classReportsList');
        if (!container) {
          console.error('❌ Conteneur classReportsList non trouvé');
          return;
        }
        console.log('📄 Recherche bulletins pour classe:', className);
        console.log('   Données bulletins disponibles:', Object.keys(reportsData).length);
        
        const students = studentsData.filter(s => (s.class || '').toString().toUpperCase() === className.toUpperCase());
        console.log('📊 Élèves trouvés pour bulletins:', students.length);
        
        if (students.length === 0) {
          container.innerHTML = '<div class="alert alert-warning p-2"><i class="bi bi-exclamation-triangle"></i> Aucun élève dans cette classe</div>';
          return;
        }
        let html = '<div class="list-group">';
        students.forEach(s => {
          const academicExists = reportsData[s.id]?.academic || false;
          const conductExists = reportsData[s.id]?.conduct || false;
          console.log('   📋', s.name, '- Académique:', academicExists, 'Conduite:', conductExists);
          html += `<div class="list-group-item">
            <div class="d-flex justify-content-between align-items-center">
              <span><strong>${s.name}</strong></span>
              <div>
                <span class="badge ${academicExists ? 'bg-success' : 'bg-secondary'} me-1" title="Bulletin académique">
                  <i class="bi bi-file-pdf-fill"></i> A
                </span>
                <span class="badge ${conductExists ? 'bg-success' : 'bg-secondary'}" title="Bulletin de conduite">
                  <i class="bi bi-file-pdf-fill"></i> C
                </span>
              </div>
            </div>
          </div>`;
        });
        html += '</div>';
        container.innerHTML = html;
      }

      function loadStudentsForTeacher() {
        const teacherSelect = document.getElementById('reportTeacherSelect');
        const studentSelect = document.getElementById('reportStudentSelect');

        if (!teacherSelect || !studentSelect) {
          console.warn('⚠️ Report teacher/student selects not found, skipping loadStudentsForTeacher');
          return;
        }

        const teacherId = teacherSelect.value;

        console.log('👨‍🏫 Loading students for teacher:', teacherId);

        if (!studentSelect) {
          console.error('❌ reportStudentSelect element not found');
          return;
        }

        if (!teacherId) {
          console.log('⏭️  No teacher selected, populating all students');
          populateStudentSelects();
          return;
        }

        // ═══ FIX STUDENTS DISPLAY (ASSIGNED TO TEACHER) ═══
        // Fetch from /students
        // Filter students where: student.teacherId === teacher.uid
        // Normalize values: branch (lowercase), classes (string or array)

        const teacher = teachersData.find(t => t.uid === teacherId || t.id === teacherId);
        console.log('👤 Found teacher:', teacher ? teacher.name : 'NOT FOUND');

        if (!teacher) {
          console.warn('⚠️  Teacher not found in teachersData:', teacherId);
          select.innerHTML = '<option value="">Enseignant non trouvé</option>';
          return;
        }

        // ═══ ADD SAFE CHECKS ═══
        const teacherBranch = (teacher.branch || "").toLowerCase().trim();
        const teacherClasses = teacher.classes || [];

        console.log('🏫 Teacher branch:', teacherBranch, 'Classes:', teacherClasses);

        // ═══ FILTER STUDENTS ═══
        const assignedStudents = studentsData.filter(student => {
          // ═══ CHECK DATA STRUCTURE ═══
          // students: { id, name, branch, classes, teacherId }
          if (!student.id || !student.name) {
            console.warn('⚠️  Student missing id or name:', student);
            return false;
          }

          // ═══ NORMALIZE STUDENT VALUES ═══
          const studentBranch = (student.branch || "").toLowerCase().trim();
          const studentClasses = Array.isArray(student.classes)
            ? student.classes.map(c => c.toString().trim()).filter(Boolean)
            : (student.classes || "").toString().split(',').map(c => c.trim()).filter(Boolean);

          // ═══ MATCHING LOGIC ═══
          // student.teacherId === teacher.uid
          const teacherMatch = student.teacherId === teacher.uid || student.teacherId === teacher.id;
          console.log('   👨‍🎓 Student:', student.name,
                     'teacherId:', student.teacherId,
                     'teacher.uid:', teacher.uid,
                     'Match:', teacherMatch);

          if (!teacherMatch) return false;

          // ═══ HANDLE classes TYPES ═══
          // If teacher.classes exists:
          // - Array → use includes()
          // - String → compare directly
          // - Empty → allow all students in branch
          if (teacherClasses.length === 0) {
            // No class restriction, allow all students assigned to this teacher
            console.log('   ✅ Student assigned (no class filter):', student.name);
            return true;
          }

          // Check if student class matches teacher classes
          const classMatch = studentClasses.some(studentClass =>
            teacherClasses.some(teacherClass =>
              studentClass.toLowerCase().trim() === teacherClass.toLowerCase().trim()
            )
          );

          console.log('   🎓 Student classes:', studentClasses, 'Teacher classes:', teacherClasses, 'Class match:', classMatch);

          return classMatch;
        });

        console.log('📊 Found', assignedStudents.length, 'students for teacher', teacher.name);

        // ═══ UI DISPLAY FIX ═══
        // Clear container before rendering
        let options = '<option value="">Choisir un élève</option>';

        if (assignedStudents.length === 0) {
          options += '<option value="" disabled>Aucun élève assigné</option>';
          console.warn('⚠️  No students assigned to teacher:', teacher.name);
        } else {
          assignedStudents.forEach(student => {
            const displayClasses = Array.isArray(student.classes)
              ? student.classes.join(', ')
              : (student.classes || 'N/A');
            options += `<option value="${student.id}">${student.name} (${displayClasses})</option>`;
            console.log('   ✅ Added student:', student.name, 'Classes:', displayClasses);
          });
        }

        select.innerHTML = options;
      }

      // === FONCTIONS HISTORIQUE BULLETINS (NOUVEAU SYSTÈME) ===
      
      // Helper: Get selected section (MATERNELLE or PRIMAIRE)
      function getSelectedBulletinSection() {
        const section = document.querySelector('input[name="section"]:checked')?.value || 'MATERNELLE';
        return section;
      }
      
      // Helper: Get bulletin collection name based on section
      function getBulletinCollectionName(section) {
        return section === 'PRIMAIRE' ? 'bulletins_primaire' : 'bulletins_maternelle';
      }

      function normalizeClassKeyForBulletin(value) {
        return (value || '')
          .toString()
          .trim()
          .toUpperCase()
          .replace(/\s+/g, '')
          .replace(/[^A-Z0-9_]/g, '');
      }

      function normalizeClassWithoutBranchSuffixForBulletin(value) {
        return normalizeClassKeyForBulletin(value).replace(/_(KA|GI|KI)$/i, '');
      }

      function getPrimaryHistoryClassFallbacks() {
        return ['P1A', 'P1B', 'P1C', 'P2A', 'P2B', 'P3', 'P4', 'P5'];
      }

      function getNurseryHistoryClassFallbacks(branchKey = '') {
        const b = normalizeKey(branchKey || '');
        if (b === 'kacyiru') return ['N1A', 'N1B', 'N2', 'N3'];
        if (b === 'kimisagara') return ['N1', 'N2', 'N3'];
        if (b === 'gisozi') return ['N1', 'N2', 'N3'];
        return ['N1', 'N1A', 'N1B', 'N2', 'N3'];
      }

      function getHistoryClassesFromDatabase(branchKey = '') {
        const wantedBranch = normalizeKey(branchKey || '');
        const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

        // ══ ALL KNOWN PRIMAIRE CLASSES ══
        const ALL_PRIMAIRE_CLASSES = ['P1A', 'P1B', 'P1C', 'P2A', 'P2B', 'P3', 'P4', 'P5'];

        // ══ ALL KNOWN MATERNELLE CLASSES ══
        const ALL_MATERNELLE_CLASSES = ['N1', 'N1A', 'N1B', 'N2', 'N3'];

        const normalizedSet = new Set();

        // Add from Firebase /classes node filtered by branch
        const rows = Array.isArray(classesData) ? classesData : [];
        rows
          .map(c => {
            const className = (c?.name || c?.class || c?.classe || '').toString().trim();
            const branch = normalizeToSecretaryBranch(c?.branch || c?.branche || '');
            return { className, branch };
          })
          .filter(c => !!c.className)
          .filter(c => {
            if (!wantedBranch) return true;
            if (!c.branch) return true;
            return c.branch === wantedBranch;
          })
          .forEach(c => {
            normalizedSet.add(normalizeClassWithoutBranchSuffixForBulletin(c.className));
          });

        // Always add primaire classes when branch is gisozi or no branch filter
        if (!wantedBranch || wantedBranch === 'gisozi') {
          ALL_PRIMAIRE_CLASSES.forEach(cls => {
            normalizedSet.add(normalizeClassWithoutBranchSuffixForBulletin(cls));
          });
        }

        // Always add maternelle classes based on branch
        if (!wantedBranch || wantedBranch === 'kacyiru') {
          ['N1A', 'N1B', 'N2', 'N3'].forEach(cls => {
            normalizedSet.add(normalizeClassWithoutBranchSuffixForBulletin(cls));
          });
        }
        if (!wantedBranch || wantedBranch === 'kimisagara') {
          ['N1', 'N2', 'N3'].forEach(cls => {
            normalizedSet.add(normalizeClassWithoutBranchSuffixForBulletin(cls));
          });
        }
        if (!wantedBranch || wantedBranch === 'gisozi') {
          ['N1', 'N1A', 'N1B', 'N2', 'N3'].forEach(cls => {
            normalizedSet.add(normalizeClassWithoutBranchSuffixForBulletin(cls));
          });
        }

        return Array.from(normalizedSet)
          .filter(Boolean)
          .sort((a, b) => collator.compare(a, b));
      }

      function normalizeBranchForBulletin(value) {
        const raw = normalizeKey(value);
        // Accept misspelled data like "kimisagar" and normalize to canonical key.
        if (raw.includes('kimisagar')) return 'kimisagara';
        if (raw.includes('gisozi')) return 'gisozi';
        if (raw.includes('kacyiru')) return 'kacyiru';
        if (raw.includes('primaire')) return 'primaire';
        return raw;
      }

      function isBranchCompatibleForBulletin(configBranch, studentBranch) {
        const wanted = normalizeBranchForBulletin(configBranch);
        const current = normalizeBranchForBulletin(studentBranch);
        if (!wanted) return true;
        if (wanted === current) return true;
        // Gisozi dashboard can contain nursery + primary data depending on legacy records.
        if (wanted === 'gisozi' && current === 'primaire') return true;
        return false;
      }

      function normalizeTrimesterForBulletin(value) {
        const raw = (value || '').toString().trim().toUpperCase();
        if (!raw) return '';
        const compact = raw.replace(/\s+/g, '');
        if (/^T?1$/.test(compact) || compact.includes('TRIM1') || compact.includes('TRIMESTRE1')) return '1';
        if (/^T?2$/.test(compact) || compact.includes('TRIM2') || compact.includes('TRIMESTRE2')) return '2';
        if (/^T?3$/.test(compact) || compact.includes('TRIM3') || compact.includes('TRIMESTRE3')) return '3';
        if (compact === 'BN' || compact.includes('ANNUEL') || compact.includes('ANNUAL')) return 'BN';
        if (raw === '1' || raw === 'T1' || raw === 'TRIM1' || raw === 'TRIMESTRE1') return '1';
        if (raw === '2' || raw === 'T2' || raw === 'TRIM2' || raw === 'TRIMESTRE2') return '2';
        if (raw === '3' || raw === 'T3' || raw === 'TRIM3' || raw === 'TRIMESTRE3') return '3';
        if (raw === 'BN' || raw === 'ANNUEL' || raw === 'ANNUAL') return 'BN';
        return raw;
      }

      function formatTrimesterLabelForDisplay(value) {
        const tri = normalizeTrimesterForBulletin(value);
        if (tri === '1') return 'T1';
        if (tri === '2') return 'T2';
        if (tri === '3') return 'T3';
        if (tri === 'BN') return 'BN';
        return tri || 'N/A';
      }

      function normalizeToSecretaryBranch(value) {
        const b = normalizeBranchForBulletin(value);
        if (b === 'primaire') return 'gisozi';
        return b;
      }

      function inferBulletinBranchFromPath(path) {
        const p = normalizeKey(path || '');
        if (!p) return '';
        if (p.includes('kimisagara')) return 'kimisagara';
        if (p.includes('kacyiru')) return 'kacyiru';
        if (p.includes('gisozi')) return 'gisozi';
        if (p.includes('primaire')) return 'gisozi';
        return '';
      }

      function getBulletinBranchKey(entry, studentsById) {
        const directBranch = normalizeToSecretaryBranch(entry?.branch || entry?.schoolBranch || entry?.branche || '');
        if (SECRETARY_BRANCHES.includes(directBranch)) return directBranch;

        const sid = (entry?.studentId || entry?.studentUid || '').toString().trim();
        if (sid && studentsById && studentsById.has(sid)) {
          const st = studentsById.get(sid) || {};
          const studentBranch = normalizeToSecretaryBranch(st.branch || st.schoolBranch || st.branche || '');
          if (SECRETARY_BRANCHES.includes(studentBranch)) return studentBranch;
        }

        return inferBulletinBranchFromPath(entry?._basePath || entry?._firebasePath || '');
      }

      function getBulletinCollectionCandidates(branch, className) {
        const normalizedBranch = normalizeBranchForBulletin(branch);
        const classToken = normalizeClassWithoutBranchSuffixForBulletin(className).toLowerCase();
        if (!classToken) return [];

        const paths = new Set();

        // ══ PRIMAIRE EXPLICIT PATHS (p1a, p1b, p1c, p2a, p2b, p3, p4, p5) ══
        const PRIMAIRE_CLASSES = ['p1a', 'p1b', 'p1c', 'p2a', 'p2b', 'p3', 'p4', 'p5'];
        if (PRIMAIRE_CLASSES.includes(classToken)) {
          paths.add(`bulletins_primaire_${classToken}`);
        }

        // ══ MATERNELLE EXPLICIT PATHS ══
        const MATERNELLE_CLASSES = ['n1', 'n1a', 'n1b', 'n2', 'n3'];
        if (MATERNELLE_CLASSES.includes(classToken)) {
          paths.add(`bulletins_maternelle_${classToken}`);
        }

        // ══ BRANCH-SPECIFIC PATHS ══
        if (normalizedBranch === 'kacyiru') {
          paths.add(`bulletins_maternelle_${classToken}`);
          paths.add(`bulletins_kacyiru_${classToken}`);
        }
        if (normalizedBranch === 'kimisagara') {
          paths.add(`bulletins_kimisagara_${classToken}`);
          paths.add(`bulletins/maternelle/kimisagara/${classToken}`);
        }
        if (normalizedBranch === 'gisozi') {
          paths.add(`bulletins_gisozi_${classToken}`);
          paths.add(`bulletins_primaire_${classToken}`);
        }
        if (normalizedBranch === 'primaire') {
          paths.add(`bulletins_primaire_${classToken}`);
        }

        // ══ GENERIC FALLBACKS ══
        paths.add(`bulletins_primaire_${classToken}`);
        paths.add(`bulletins_maternelle_${classToken}`);
        if (normalizedBranch) {
          paths.add(`bulletins_${normalizedBranch}_${classToken}`);
        }

        return Array.from(paths);
      }

      function getBulletinTimestamp(entry) {
        const candidates = [entry?.updatedAt, entry?.publishedAt, entry?.createdAt, entry?.date];
        for (const c of candidates) {
          if (typeof c === 'number' && !Number.isNaN(c)) return c;
          if (typeof c === 'string' && c.trim()) {
            const parsed = Date.parse(c);
            if (!Number.isNaN(parsed)) return parsed;
          }
        }
        return 0;
      }

      function getBulletinBusinessKey(entry) {
        const sid = (entry?.studentId || entry?.studentUid || entry?.id || '').toString().trim();
        const classKey = normalizeClassWithoutBranchSuffixForBulletin(entry?.class || entry?.classe || '');
        const tri = normalizeTrimesterForBulletin(entry?.trimester || entry?.trimestre || '');
        const year = (entry?.annee || entry?.schoolYear || '').toString().trim();
        return `${sid}|${classKey}|${tri}|${year}`;
      }

      async function getStudentsSnapshotCached(forceRefresh = false) {
        const now = Date.now();
        if (!forceRefresh && _studentsSnapshotCache.timestamp && (now - _studentsSnapshotCache.timestamp) < BULLETIN_HISTORY_CACHE_TTL_MS) {
          return _studentsSnapshotCache.data.slice();
        }

        const studentsSnapshot = await database.ref('students').once('value');
        const students = [];
        studentsSnapshot.forEach(doc => {
          students.push({ id: doc.key, ...doc.val() });
        });

        _studentsSnapshotCache = {
          timestamp: now,
          data: students
        };

        return students.slice();
      }

      async function getBulletinEntriesByPathCached(path, forceRefresh = false) {
        const now = Date.now();
        const cached = _bulletinPathSnapshotCache.get(path);

        if (!forceRefresh && cached && (now - cached.timestamp) < BULLETIN_HISTORY_CACHE_TTL_MS) {
          return cached.entries.slice();
        }

        const snapshot = await database.ref(path).once('value');
        const entries = [];

        const isVisibleBulletinEntry = (data) => {
          if (!data || typeof data !== 'object') return false;
          const status = (data.status || '').toString().trim().toLowerCase();
          // The secretary must see drafts saved from Android as well as published bulletins.
          // Only explicitly archived/deleted records are hidden from this operational list.
          return !['archived', 'deleted', 'trash', 'rejected'].includes(status);
        };

        snapshot.forEach(doc => {
          const data = doc.val();
          if (isVisibleBulletinEntry(data)) {
            entries.push({
              id: doc.key,
              _basePath: path,
              _firebasePath: `${path}/${doc.key}`,
              ...data
            });
          }
        });

        _bulletinPathSnapshotCache.set(path, {
          timestamp: now,
          entries
        });

        return entries.slice();
      }

      function buildBulletinDuplicateReport() {
        const entries = Array.isArray(currentBulletinHistoryEntries) ? currentBulletinHistoryEntries : [];
        const groups = new Map();

        entries.forEach(entry => {
          const key = `${entry?._basePath || ''}|${getBulletinBusinessKey(entry)}`;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(entry);
        });

        const duplicateGroups = [];
        const removableEntries = [];

        groups.forEach((items, key) => {
          if (items.length <= 1) return;
          const sorted = items.slice().sort((a, b) => getBulletinTimestamp(b) - getBulletinTimestamp(a));
          const keep = sorted[0];
          const toRemove = sorted.slice(1).filter(item => !!item._firebasePath);
          if (toRemove.length > 0) {
            duplicateGroups.push({ key, keep, remove: toRemove });
            removableEntries.push(...toRemove);
          }
        });

        return {
          entries,
          duplicateGroups,
          removableEntries,
          duplicateGroupCount: duplicateGroups.length,
          removableCount: removableEntries.length
        };
      }

      function analyzeBulletinDuplicates() {
        const report = buildBulletinDuplicateReport();
        if (!report.entries.length) {
          showNotification('Aucune donnee bulletin chargee. Cliquez d\'abord sur Actualiser.', 'warning');
          return;
        }

        if (!report.removableCount) {
          showNotification('Analyse terminee: aucun doublon supprimable detecte.', 'success');
          return;
        }

        showNotification(
          `Analyse terminee: ${report.duplicateGroupCount} groupes de doublons, ${report.removableCount} enregistrements supprimables.`,
          'warning',
          7000
        );
      }

      async function removeBulletinDuplicates() {
        const report = buildBulletinDuplicateReport();
        if (!report.entries.length) {
          showNotification('Aucune donnee bulletin chargee. Cliquez d\'abord sur Actualiser.', 'warning');
          return;
        }

        if (!report.removableCount) {
          showNotification('Aucun doublon supprimable detecte.', 'success');
          return;
        }

        const confirmed = confirm(
          `Supprimer ${report.removableCount} doublons detectes dans ${report.duplicateGroupCount} groupes ?\n\n` +
          `Seul le plus recent bulletin de chaque groupe sera conserve.`
        );
        if (!confirmed) return;

        let deleted = 0;
        let failed = 0;

        for (const entry of report.removableEntries) {
          try {
            const pathParts=String(entry._firebasePath||'').split('/').filter(Boolean); const rid=pathParts.pop(); const coll=pathParts.join('/'); await moveToSecretaryTrash(coll,rid,{source:'bulletin-duplicates',reason:'Bulletin en double détecté',label:entry.studentName||entry._firebasePath});
            deleted++;
          } catch (error) {
            failed++;
            console.error('Erreur suppression doublon:', entry._firebasePath, error);
          }
        }

        if (failed > 0) {
          showNotification(`Suppression terminee: ${deleted} supprimes, ${failed} echecs.`, 'warning', 7000);
        } else {
          showNotification(`Suppression terminee: ${deleted} doublons supprimes.`, 'success');
        }

        await loadBulletinHistory(true);
      }
      
      // Helper: Filter students by school level
      function filterStudentsBySchool(students, section) {
        const wantedLevel = section === 'PRIMAIRE' ? 'primary' : 'nursery';

        return students.filter(s => {
          const branch = (s.branch || '').toString().trim().toLowerCase();
          const levelRaw = (s.level || s.degre || s.section || s.levelName || s.sectionName || '').toString().trim().toLowerCase();

          const isGisoziBranch = ['gisozi', 'gisozi_primaire', 'gisozi_maternelle'].includes(branch);

          // Accept both English/French labels and legacy branch-specific values.
          const isPrimary = ['primary', 'primaire'].includes(levelRaw) || branch === 'gisozi_primaire';
          const isNursery = ['nursery', 'maternelle'].includes(levelRaw) || branch === 'gisozi_maternelle';

          return isGisoziBranch && (wantedLevel === 'primary' ? isPrimary : isNursery);
        });
      }
      
      function onHistoryBranchChange() {
        const branch = normalizeKey(selectedBranchConfig || '');
        const classSelect = document.getElementById('historyClassSelect');
        if (!classSelect) return;

        // Get all classes for current branch
        const classes = getHistoryClassesFromDatabase(branch);

        // Build grouped options: PRIMAIRE first, then MATERNELLE
        const primaireClasses = classes.filter(c => /^p\d/i.test(c));
        const maternelleClasses = classes.filter(c => /^n\d/i.test(c));
        const otherClasses = classes.filter(c => !/^[pn]\d/i.test(c));

        let options = '<option value="">Toutes les classes</option>';

        if (primaireClasses.length > 0) {
          options += '<optgroup label="── PRIMAIRE ──">';
          primaireClasses.forEach(cls => {
            options += `<option value="${cls.toUpperCase()}">${cls.toUpperCase()}</option>`;
          });
          options += '</optgroup>';
        }

        if (maternelleClasses.length > 0) {
          options += '<optgroup label="── MATERNELLE ──">';
          maternelleClasses.forEach(cls => {
            options += `<option value="${cls.toUpperCase()}">${cls.toUpperCase()}</option>`;
          });
          options += '</optgroup>';
        }

        if (otherClasses.length > 0) {
          options += '<optgroup label="── AUTRES ──">';
          otherClasses.forEach(cls => {
            options += `<option value="${cls.toUpperCase()}">${cls.toUpperCase()}</option>`;
          });
          options += '</optgroup>';
        }

        classSelect.innerHTML = options;

        // Reload bulletin history with new class list
        loadBulletinHistory();
      }

      function secretaryBulletinMatchesActiveYear(b){
        const active=getActiveSecretarySchoolYear();
        const raw=b?.academicYear||b?.anneeAcademique||b?.anneeScolaire||b?.schoolYear||'';
        const normalized=normalizeSecretarySchoolYear(raw);
        if(normalized) return normalized===active;
        const yearNum=String(b?.annee||'').trim();
        if(/^\d{4}$/.test(yearNum)) return yearNum===String(active).slice(0,4);
        return secretaryRecordAcademicYear(b)===active;
      }

      async function loadBulletinHistory(forceRefresh = false) {
        // Increment generation: any previous in-flight call will see its token is stale and abort
        const myGen = ++_bulletinHistoryGeneration;

        const branch = normalizeKey(selectedBranchConfig || '');
        const className = document.getElementById('historyClassSelect')?.value || '';
        const trimesterFilter = document.getElementById('historyTrimesterSelect')?.value || '';
        const container = document.getElementById('bulletinHistoryList');

        // Helper: check if this call is still the latest
        const isStale = () => myGen !== _bulletinHistoryGeneration;
        
        try {
          // 1. FETCH STUDENTS from Realtime Database (cached)
          const allStudents = await getStudentsSnapshotCached(forceRefresh);
          const studentsById = new Map(allStudents.map(s => [String(s.id), s]));
          let students = allStudents.filter(s => secretaryRecordAcademicYear(s) === getActiveSecretarySchoolYear());
          
          // Keep global student cache for preview/download helpers
          studentsData = allStudents;

          if (isStale()) return;
          
          // Filter students by branch if selected
          if (branch) {
            students = students.filter(s => {
              const studentBranch = s.branch || s.schoolBranch || '';
              return isBranchCompatibleForBulletin(branch, studentBranch);
            });
          }
          
          // Filter students by class if selected
          if (className) {
            const wantedClass = normalizeClassWithoutBranchSuffixForBulletin(className);
            students = students.filter(s => {
              const studentClassRaw = s.class || s.classes || s.classe || '';
              return normalizeClassWithoutBranchSuffixForBulletin(studentClassRaw) === wantedClass;
            });
          }
          
          // 2. QUERY BULLETINS FROM COMPATIBLE COLLECTIONS (legacy + new paths)
          let bulletinsArray = [];
          const candidateCollectionPaths = new Set();
          const branchUniverse = branch ? [branch] : SECRETARY_BRANCHES.slice();
          // When no class selected, scan ALL known classes including all primaire
          const ALL_KNOWN_CLASSES = [
            'P1A','P1B','P1C','P2A','P2B','P3','P4','P5',
            'N1','N1A','N1B','N2','N3'
          ];
          const classUniverse = className
            ? [className]
            : (branch
                ? getHistoryClassesFromDatabase(branch)
                : [
                    ...getHistoryClassesFromDatabase(''),
                    ...ALL_KNOWN_CLASSES.map(c => normalizeClassWithoutBranchSuffixForBulletin(c))
                  ].filter((v, i, a) => a.indexOf(v) === i));

          branchUniverse.forEach(br => {
            classUniverse.forEach(cls => {
              getBulletinCollectionCandidates(br, cls).forEach(path => candidateCollectionPaths.add(path));
            });
          });

          const pathResults = await Promise.all(
            Array.from(candidateCollectionPaths).map(path => getBulletinEntriesByPathCached(path, forceRefresh))
          );
          if (isStale()) return;

          bulletinsArray = pathResults.flat();

          // 2b. Only bulletins belonging to the active school year are shown.
          bulletinsArray = bulletinsArray.filter(secretaryBulletinMatchesActiveYear);

          // 3. Filter bulletins by selected branch (strict)
          if (branch) {
            bulletinsArray = bulletinsArray.filter(b => getBulletinBranchKey(b, studentsById) === branch);
          }

          // 3b. Filter bulletins by selected class if needed
          if (className) {
            const wantedClass = normalizeClassWithoutBranchSuffixForBulletin(className);
            bulletinsArray = bulletinsArray.filter(b => {
              const sid = (b.studentId || b.studentUid || '').toString().trim();
              const student = sid ? studentsById.get(sid) : null;
              const bulletinClassRaw = b.class || b.classe || (student ? (student.class || student.classes || student.classe) : '');
              return normalizeClassWithoutBranchSuffixForBulletin(bulletinClassRaw) === wantedClass;
            });
          }
          
          // 3c. Filter bulletins by trimester if selected
          if (trimesterFilter) {
            bulletinsArray = bulletinsArray.filter(b => {
              return normalizeTrimesterForBulletin(b.trimester || b.trimestre) === normalizeTrimesterForBulletin(trimesterFilter);
            });
          }

          // Keep raw entries for duplicate analysis/removal actions.
          currentBulletinHistoryEntries = bulletinsArray.slice();

          // Deduplicate visual list across mirrored collections while keeping newest version.
          const dedupByBusinessKey = new Map();
          bulletinsArray.forEach(entry => {
            const key = getBulletinBusinessKey(entry);
            const existing = dedupByBusinessKey.get(key);
            if (!existing || getBulletinTimestamp(entry) > getBulletinTimestamp(existing)) {
              dedupByBusinessKey.set(key, entry);
            }
          });

          bulletinsArray = Array.from(dedupByBusinessKey.values());
          
          // 4. SORT BULLETINS ALPHABETICALLY
          bulletinsArray.sort((a, b) => {
            const aName = (a.studentName || a.name || '').toString();
            const bName = (b.studentName || b.name || '').toString();
            return aName.localeCompare(bName);
          });

          if (isStale()) return;
          
          // Update counters
          document.getElementById('totalStudents').textContent = students.length;
          document.getElementById('totalBulletins').textContent = bulletinsArray.length;
          
          // 5. DISPLAY HISTORY
          let html = '';
          
          // Clear and rebuild cache
          currentBulletinsCache = {};
          
          if (bulletinsArray.length === 0) {
            html = '<div class="col-12"><div class="alert alert-info text-center">Aucun bulletin publié trouvé.</div></div>';
          } else {
            bulletinsArray.forEach((bulletin, index) => {
              const cacheKeyBase = `${bulletin.studentId || bulletin.studentUid || ''}_${bulletin.trimester || bulletin.trimestre || ''}_${bulletin.class || bulletin.classe || ''}_${bulletin.annee || ''}`
                .toString()
                .replace(/[^a-z0-9_]/gi, '_')
                .replace(/_+/g, '_')
                .replace(/^_+|_+$/g, '') || `bulletin_${index}`;
              let finalCacheKey = cacheKeyBase;
              let suffix = 0;
              while (currentBulletinsCache[finalCacheKey]) {
                suffix += 1;
                finalCacheKey = `${cacheKeyBase}_${suffix}`;
              }
              currentBulletinsCache[finalCacheKey] = bulletin;
              
              const sid = (bulletin.studentId || bulletin.studentUid || '').toString().trim();
              const student = sid ? studentsById.get(sid) : null;
              const studentName = bulletin.studentName || bulletin.name || (student ? (student.name || student.nom) : 'Élève inconnu');
              const studentClass = bulletin.class || bulletin.classe || (student ? (student.class || student.classes || student.classe) : 'Classe inconnue');
              const trimestre = formatTrimesterLabelForDisplay(bulletin.trimester || bulletin.trimestre);
              const annee = bulletin.annee || new Date().getFullYear();
              const pubDate = bulletin.publishedAt ? new Date(bulletin.publishedAt).toLocaleDateString('fr-FR') : 'N/A';
              
              // Calculate general average
              const average = calculateGeneralAverageSecretary(bulletin);
              
              html += `
                <div class="col-md-6 col-lg-4">
                  <div class="card h-100 shadow-sm">
                    <div class="card-body d-flex flex-column">
                      <div class="d-flex align-items-center mb-2">
                        <i class="bi bi-file-earmark-text-fill text-success fs-4 me-2"></i>
                        <h6 class="card-title mb-0 flex-grow-1">${studentName}</h6>
                      </div>
                      <p class="card-text small text-muted mb-1">
                        <strong>Classe:</strong> ${studentClass}<br>
                        <strong>Trimestre:</strong> ${trimestre} | <strong>Année:</strong> ${annee}<br>
                        <strong>Moyenne générale:</strong> ${average}<br>
                        <strong>Publié:</strong> ${pubDate}
                      </p>
                      <div class="mt-auto">
                        <div class="btn-group w-100" role="group">
                          <button class="btn btn-sm btn-outline-primary" onclick="previewBulletinFromCache('${finalCacheKey}')">
                            <i class="bi bi-eye me-1"></i> Aperçu
                          </button>
                          <button class="btn btn-sm btn-outline-success" onclick="downloadBulletinPDFFromCache('${finalCacheKey}')">
                            <i class="bi bi-download me-1"></i> PDF
                          </button>
                          <button class="btn btn-sm btn-outline-warning" onclick="printBulletinFromCache('${finalCacheKey}')">
                            <i class="bi bi-printer-fill me-1"></i> Imprimer
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>`;
            });
          }
          
          container.innerHTML = html;
          
        } catch (error) {
          console.error('Erreur lors du chargement de l\'historique:', error);
          container.innerHTML = '<div class="col-12"><div class="alert alert-danger text-center">Erreur lors du chargement de l\'historique.</div></div>';
          showNotification('Erreur lors du chargement: ' + error.message, 'error');
        }
      }
      
      // Calculate general average from bulletin notes (secretary version)
      function calculateGeneralAverageSecretary(bulletin) {
        const notes = bulletin.notes || {};
        let total = 0;
        let count = 0;
        
        Object.values(notes).forEach(subject => {
          if (subject.tj !== undefined && subject.tj !== null) {
            total += parseFloat(subject.tj);
            count++;
          }
        });
        
        const average = count > 0 ? (total / count).toFixed(2) : '0.00';
        return average;
      }

      function getBulletinClassToken(bulletin, student) {
        const classRaw = bulletin?.class || bulletin?.classe || student?.class || student?.classes || student?.classe || '';
        return normalizeClassWithoutBranchSuffixForBulletin(classRaw);
      }

      function isPrimaryBulletinForSecretary(bulletin, student) {
        // 1. Check Firebase collection path (most reliable)
        const path = (bulletin?._basePath || bulletin?._firebasePath || '').toString().toLowerCase();
        if (path.includes('bulletins_primaire_')) return true;

        // 2. Check class token against known primaire classes
        const classToken = getBulletinClassToken(bulletin, student).toUpperCase();
        const PRIMAIRE_CLASSES = ['P1A','P1B','P1C','P2A','P2B','P3','P4','P5'];
        if (PRIMAIRE_CLASSES.includes(classToken)) return true;

        // 3. Check if class starts with P followed by a digit
        if (/^P\d/.test(classToken)) return true;

        // 4. Check explicit field on bulletin
        const section = (bulletin?.section || bulletin?.level || bulletin?.levelName || '').toString().toLowerCase();
        if (section.includes('primaire') || section.includes('primary')) return true;

        return false;
      }

      function getPrimaryBulletinLevelForSecretary(bulletin, student) {
        const explicitLevel = [
          bulletin?.reportCardType,
          bulletin?.bulletinType,
          bulletin?.level,
          bulletin?.levelName,
          student?.reportCardType,
          student?.bulletinType,
          student?.level,
          student?.levelName
        ].map(v => String(v || '').trim().toLowerCase().replace(/[\s-]+/g, '_')).find(Boolean);

        if (explicitLevel === 'upper' || explicitLevel === 'upper_level') return 'upper';
        if (explicitLevel === 'lower' || explicitLevel === 'lower_level') return 'lower';

        const teacherId = String(bulletin?.teacherId || student?.teacherId || '').trim();
        if (teacherId && Array.isArray(teachersData)) {
          const assignedTeacher = teachersData.find(t =>
            String(t.uid || t.id || '') === teacherId ||
            String(t.email || '') === teacherId
          );
          if (assignedTeacher) {
            const teacherType = String(assignedTeacher.bulletinType || assignedTeacher.reportCardType || '')
              .trim().toLowerCase().replace(/[\s-]+/g, '_');
            if (teacherType === 'upper' || teacherType === 'upper_level') return 'upper';
            if (teacherType === 'lower' || teacherType === 'lower_level') return 'lower';
          }
        }

        const classValue = bulletin?.class || bulletin?.classe ||
          student?.class || student?.classes || student?.classe || '';
        const className = String(Array.isArray(classValue) ? classValue.join(',') : classValue).toUpperCase();
        if (/(^|[^A-Z0-9])P[456](A|B|C)?([^A-Z0-9]|$)/.test(className)) return 'upper';
        if (/(^|[^A-Z0-9])P[123](A|B|C)?([^A-Z0-9]|$)/.test(className)) return 'lower';

        return 'lower';
      }

      function buildPrimaryBulletinHtmlForSecretary(bulletin, student) {
        const esc = (value) => String(value ?? '—').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        const studentName = bulletin.studentName || bulletin.name || student?.name || student?.nom || 'Élève inconnu';
        const branch = bulletin.branch || student?.branch || student?.schoolBranch || '—';
        const classRaw = bulletin.class || bulletin.classe || student?.class || student?.classes || student?.classe || '—';
        const className = Array.isArray(classRaw) ? classRaw.join(', ') : classRaw;
        const primaryLevel = getPrimaryBulletinLevelForSecretary(bulletin, student);
        const isUpperLevel = primaryLevel === 'upper';
        const lowerSubjectConfig = [
          ['MATHEMATIQUES', 100, 100],
          ['ENGLISH', 100, 100],
          ['KINYARWANDA', 60, 60],
          ['FRANÇAIS', 50, 50],
          ['SCIENCE ET I.C.T', 80, 80],
          ['ET. SOCI ET RELIG', 80, 80],
          ['ART ET CULTURE', 20, 20],
          ['EDUCATION PHYS', 10, 10]
        ];
        const upperSubjectConfig = [
          ['MATHEMATICS', 200, 100],
          ['KINYARWANDA', 200, 100],
          ['ENGLISH', 200, 100],
          ['FRENCH', 200, 100],
          ['S.T.E', 200, 100],
          ['S.R.E', 200, 100],
          ['ART', 60, 30],
          ['P.E.D', 40, 20]
        ];
        const subjectConfig = isUpperLevel ? upperSubjectConfig : lowerSubjectConfig;
        const teacher = bulletin.teacherName || bulletin.teacher || '—';
        const schoolYear = (bulletin.annee || bulletin.schoolYear || '2026-2027').toString().replace('-', '–');
        const rows = Array.isArray(bulletin.scores) ? bulletin.scores : [];
        const bulletinTrimester = normalizeTrimesterForBulletin(bulletin.trimester || bulletin.trimestre || '');
        const isAnnualBulletin = bulletinTrimester === 'BN';
        const teacherVisible = bulletinTrimester === '3' || isAnnualBulletin;
        const teacherDisplay = teacherVisible ? teacher : '—';
        const studentId = (bulletin.studentId || bulletin.studentUid || student?.id || student?._id || '').toString().trim();
        const fallback3rdComment = (() => {
          if (!isAnnualBulletin || !studentId || !currentBulletinsCache) return '';
          for (const cached of Object.values(currentBulletinsCache)) {
            const cachedId = (cached.studentId || cached.studentUid || '').toString().trim();
            if (cachedId === studentId && normalizeTrimesterForBulletin(cached.trimester || cached.trimestre || '') === '3') {
              return cached.appreciation || cached.commentaire || cached.comment || '';
            }
          }
          return '';
        })();
        const comment = isAnnualBulletin
          ? (fallback3rdComment || bulletin.appreciation || bulletin.commentaire || bulletin.comment || '—')
          : (bulletin.appreciation || bulletin.commentaire || bulletin.comment || '—');
        const fmt = value => value === null || value === undefined || value === '' ? '—' : esc(value);
        const subjectAliases = isUpperLevel ? {
          'mathematiques': 'MATHEMATICS',
          'mathematics': 'MATHEMATICS',
          'math': 'MATHEMATICS',
          'kinyarwanda': 'KINYARWANDA',
          'anglais': 'ENGLISH',
          'english': 'ENGLISH',
          'francais': 'FRENCH',
          'french': 'FRENCH',
          'science et i.c.t': 'S.T.E',
          'science': 'S.T.E',
          's.t.e': 'S.T.E',
          'et. soci et relig': 'S.R.E',
          'religion': 'S.R.E',
          's.r.e': 'S.R.E',
          'art et culture': 'ART',
          'art': 'ART',
          'education phys': 'P.E.D',
          'education physique': 'P.E.D',
          'p.e.d': 'P.E.D',
          'eps': 'P.E.D',
          'physique': 'P.E.D'
        } : {
          'mathematiques': 'MATHEMATIQUES',
          'mathematics': 'MATHEMATIQUES',
          'math': 'MATHEMATIQUES',
          'kinyarwanda': 'KINYARWANDA',
          'anglais': 'ENGLISH',
          'english': 'ENGLISH',
          'francais': 'FRANÇAIS',
          'french': 'FRANÇAIS',
          'science et i.c.t': 'SCIENCE ET I.C.T',
          'science': 'SCIENCE ET I.C.T',
          's.t.e': 'SCIENCE ET I.C.T',
          'et. soci et relig': 'ET. SOCI ET RELIG',
          'religion': 'ET. SOCI ET RELIG',
          's.r.e': 'ET. SOCI ET RELIG',
          'art et culture': 'ART ET CULTURE',
          'art': 'ART ET CULTURE',
          'education phys': 'EDUCATION PHYS',
          'education physique': 'EDUCATION PHYS',
          'p.e.d': 'EDUCATION PHYS',
          'eps': 'EDUCATION PHYS',
          'physique': 'EDUCATION PHYS'
        };
        const normalizeSubjectKey = value => String(value || '')
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .toLowerCase().replace(/\s+/g, ' ').trim();
        const getSubjectConfig = subjectName => {
          const normalized = normalizeSubjectKey(subjectName);
          const canonical = subjectAliases[normalized] || String(subjectName || 'Matière').toUpperCase();
          const found = subjectConfig.find(item => item[0] === canonical);
          return {
            name: found ? found[0] : canonical,
            testMax: found ? found[1] : null,
            exMax: found ? found[2] : null
          };
        };
        const scoreCell = (period, key, max) => {
          const periodData = period && typeof period === 'object' ? period : {};
          const value = periodData[key];
          if (value === null || value === undefined || value === '') return '—';
          return esc(value) + (max !== undefined && max !== '' ? `<small class="pri-max"> / ${esc(max)}</small>` : '');
        };
        const scoreRows = rows.map(row => {
          const subject = getSubjectConfig(row.subject || row.name || 'Matière');
          const testMax = subject.testMax ?? row.maxTest;
          const exMax = subject.exMax ?? row.maxEx;
          return `
          <tr>
            <td class="pri-subject">${esc(subject.name)}</td>
            <td>${scoreCell(row.t1, 'test', testMax)}</td><td>${scoreCell(row.t1, 'ex', exMax)}</td>
            <td>${scoreCell(row.t2, 'test', testMax)}</td><td>${scoreCell(row.t2, 'ex', exMax)}</td>
            <td>${scoreCell(row.t3, 'test', testMax)}</td><td>${scoreCell(row.t3, 'ex', exMax)}</td>
          </tr>`;
        }).join('');
        const average = bulletin.average ?? bulletin.annualPct ?? bulletin.percentage ?? calculateGeneralAverageSecretary(bulletin);
        const averageText = average === null || average === undefined || average === '' ? '—' : (String(average).includes('%') ? average : `${average}%`);

        return `
          <style>
            .pri-bul{position:relative;isolation:isolate;box-sizing:border-box;width:100%;max-width:820px;min-height:1080px;margin:0 auto;padding:22px 25px 18px;background:#fff;border:1px solid #d9dfeb;border-radius:14px;overflow:hidden;font-family:Arial,sans-serif;color:#172b4d}
            .pri-bul *{box-sizing:border-box}.pri-watermark{position:absolute;z-index:-1;inset:0;opacity:.045;background:url('asset/img/logo_eden.png') center 48%/310px auto no-repeat}
            .pri-hd{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #123f83;padding-bottom:12px;margin-bottom:13px}
            .pri-brand{display:flex;align-items:center;gap:12px}.pri-logo{width:66px;height:66px;border:2px solid #d6b94e;border-radius:50%;padding:4px;object-fit:contain}
            .pri-title{font-size:25px;line-height:1.1;font-weight:900;color:#123f83;letter-spacing:.4px}.pri-tag{font-size:13px;color:#b28b1e;font-style:italic;margin-top:5px}
            .pri-doc{font-size:16px;font-weight:800;color:#123f83;text-align:right}.pri-year{font-size:14px;color:#344767;margin-top:5px}
            .pri-info{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:12px 0 16px}
            .pri-info div{border:1px solid #d7deea;border-radius:6px;padding:8px 10px;font-size:14px;min-height:36px;line-height:1.35}.pri-info b{color:#123f83;margin-right:5px}
            .pri-table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:13px;line-height:1.3}
            .pri-table th,.pri-table td{border:1px solid #cbd4e2;padding:9px 5px;text-align:center;vertical-align:middle}
            .pri-table thead th{background:#123f83;color:#fff;font-weight:800}
            .pri-table thead tr:first-child th{background:#0e3470;font-size:12px}
            .pri-table .pri-subject{text-align:left;font-weight:700;width:27%;padding-left:8px}
            .pri-table tbody tr:nth-child(even){background:#f4f7fc}.pri-max{color:#78859a;font-size:10px}
            .pri-average{display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding:10px 12px;background:#fff8dc;border:1px solid #dfc45e;border-radius:7px;font-size:15px;font-weight:800}
            .pri-comment-title{margin-top:15px;padding:9px 12px;background:#123f83;color:#fff;font-weight:800;font-size:14px;border-radius:7px 7px 0 0}
            .pri-comment{min-height:66px;padding:12px;border:1px solid #d4dce8;border-top:0;border-radius:0 0 7px 7px;color:#26364f;font-size:14px;line-height:1.55;white-space:pre-wrap}
            .pri-signs{display:grid;grid-template-columns:1fr 1fr 1fr;margin-top:18px;border:1px solid #cbd4e2;border-radius:9px;overflow:hidden}
            .pri-sign{min-height:74px;padding:10px 6px;text-align:center;font-size:12px;font-weight:700;color:#123f83;border-right:1px solid #cbd4e2}
            .pri-sign:last-child{border-right:0}.pri-sign-line{margin-top:26px;color:#66748a;font-weight:400}
            .pri-legal{margin-top:12px;padding:10px 12px;background:linear-gradient(110deg,#123f83,#1261b5);border-radius:8px;color:#fff;text-align:center;font-size:11px;font-weight:700;line-height:1.6}
            .pri-legal p{margin:0}
            @media print{.pri-bul{border:0;border-radius:0;min-height:0;max-width:none;padding:8mm 7mm}.pri-table{font-size:11px}.pri-table th,.pri-table td{padding:7px 3px}.pri-max{font-size:9px}.pri-bul{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
          </style>
          <div class="pri-bul">
            <div class="pri-watermark"></div>
            <header class="pri-hd">
              <div class="pri-brand"><img class="pri-logo" src="asset/img/logo_eden.png" alt="Logo Eden Family School"><div><div class="pri-title">EDEN FAMILY SCHOOL</div><div class="pri-tag">Learning by doing</div></div></div>
              <div><div class="pri-doc">BULLETIN ACADÉMIQUE</div><div class="pri-year">${isUpperLevel ? 'UPPER LEVEL' : 'LOWER LEVEL'} • ${esc(schoolYear)}</div></div>
            </header>
            <section class="pri-info">
              <div><b>NOM :</b>${esc(studentName)}</div><div><b>CLASSE :</b>${esc(className)}</div>
              <div><b>ENSEIGNANT(E) :</b>${esc(teacherDisplay)}</div><div><b>BRANCHE :</b>${esc(branch)}</div>
            </section>
            <table class="pri-table">
              <thead>
                <tr><th rowspan="2" class="pri-subject">MATIÈRES</th><th colspan="2">1er TRIMESTRE</th><th colspan="2">2e TRIMESTRE</th><th colspan="2">3e TRIMESTRE</th></tr>
                <tr><th>TRAVAUX</th><th>EXAMEN</th><th>TRAVAUX</th><th>EXAMEN</th><th>TRAVAUX</th><th>EXAMEN</th></tr>
              </thead>
              <tbody>${scoreRows || '<tr><td colspan="7">Aucune note académique enregistrée</td></tr>'}</tbody>
            </table>
            ${isAnnualBulletin ? `<div class="pri-average"><span>MOYENNE GÉNÉRALE</span><span>${esc(averageText)}</span></div>` : ''}
            <div class="pri-comment-title">COMMENTAIRE DE L'ENSEIGNANT</div>
            <div class="pri-comment">${esc(comment)}</div>
            <section class="pri-signs">
              <div class="pri-sign">Signature de l'enseignant<div class="pri-sign-line">……………………………</div></div>
              <div class="pri-sign">Sceau de l'école</div>
              <div class="pri-sign">Direction<br>Nom et signature<div class="pri-sign-line">……………………………</div></div>
            </section>
            <footer class="pri-legal"><p>Note importante : le bulletin est sans valeur s'il est raturé ou surchargé.</p><p>Interdiction formelle de reproduire ce bulletin sous peine des sanctions prévues par la loi.</p></footer>
          </div>
        `;
      }
      
      // Applique au document imprimé exactement les mêmes positions inline que dans l'aperçu.
      function applyConductPreviewLayout(root) {
        const page = root.matches?.('#bulCond') ? root : root.querySelector?.('#bulCond');
        if (!page) return;
        page.style.setProperty('position', 'relative', 'important');
        page.style.setProperty('padding', '0', 'important');
        const info = page.querySelector(':scope > .bul-info-grid');
        if (info) Object.entries({
          position:'absolute', top:'94mm', left:'30mm', right:'30mm', width:'150mm',
          height:'9mm', display:'grid', gridTemplateColumns:'minmax(0, 1fr) minmax(0, 1fr)',
          gap:'1mm', margin:'0', zIndex:'10'
        }).forEach(([k,v]) => info.style.setProperty(k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),v,'important'));
        const box = page.querySelector(':scope > .bul-cond-container');
        if (box) Object.entries({position:'absolute',top:'105mm',left:'30mm',right:'30mm',width:'150mm',margin:'0',padding:'0',zIndex:'10'})
          .forEach(([k,v]) => box.style.setProperty(k.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),v,'important'));
        const table = page.querySelector('#bulCondTable');
        if (table) {
          table.style.setProperty('width','100%','important');
          table.style.setProperty('table-layout','fixed','important');
          table.querySelectorAll('th:first-child,td:first-child').forEach(c=>c.style.setProperty('width','70%','important'));
          table.querySelectorAll('th:last-child,td:last-child').forEach(c=>c.style.setProperty('width','30%','important'));
        }
      }

      // Preview bulletin from cache
      async function previewBulletinFromCache(cacheKey) {
        try {
          const bulletin = currentBulletinsCache[cacheKey];
          if (!bulletin) {
            showNotification('Bulletin non trouvé dans le cache', 'error');
            return;
          }

          // Secretary can view all bulletins regardless of status
          // if (bulletin.status !== 'published') { ... }
          
          const sid = (bulletin.studentId || bulletin.studentUid || '').toString().trim();
          let student = sid ? studentsData.find(s => s.id === sid) : null;
          
          if (!student) {
            showNotification('Élève non trouvé pour ce bulletin', 'warning');
          }
          
          const previewContent = document.getElementById('previewContent');
          await loadBulletinData(bulletin, student);
          const printArea = document.getElementById('printArea');
          if (!printArea) throw new Error('Zone bulletin introuvable (#printArea).');
          previewContent.innerHTML = printArea.innerHTML;

          // Forcer le placement dans le DOM de l'aperçu : les règles CSS seules
          // étaient écrasées par les styles du bulletin déjà chargés.
          const conduitePage = previewContent.querySelector('#bulCond');
          if (conduitePage) {
            conduitePage.style.setProperty('position', 'relative', 'important');
            conduitePage.style.setProperty('padding', '0', 'important');
            const infoConduite = conduitePage.querySelector(':scope > .bul-info-grid');
            if (infoConduite) {
              Object.entries({
                position: 'absolute', top: '94mm', left: '30mm', right: '30mm',
                width: '150mm', height: '9mm', display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '1mm',
                margin: '0', zIndex: '10'
              }).forEach(([key, value]) => infoConduite.style.setProperty(
                key.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), value, 'important'
              ));
            }
            const tableauConduite = conduitePage.querySelector(':scope > .bul-cond-container');
            if (tableauConduite) {
              Object.entries({
                position: 'absolute', top: '105mm', left: '30mm', right: '30mm',
                width: '150mm', margin: '0', padding: '0', zIndex: '10'
              }).forEach(([key, value]) => tableauConduite.style.setProperty(
                key.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), value, 'important'
              ));
            }
            const table = conduitePage.querySelector('#bulCondTable');
            if (table) {
              table.style.setProperty('width', '100%', 'important');
              table.style.setProperty('table-layout', 'fixed', 'important');
              table.querySelectorAll('th:first-child, td:first-child').forEach(cell => cell.style.setProperty('width', '70%', 'important'));
              table.querySelectorAll('th:last-child, td:last-child').forEach(cell => cell.style.setProperty('width', '30%', 'important'));
            }
          }

          // Show preview
          document.getElementById('previewArea').style.display = 'block';
          
        } catch (error) {
          console.error('Erreur lors de l\'aperçu:', error);
          showNotification('Erreur lors de l\'aperçu: ' + error.message, 'error');
        }
      }
      
      // Close preview
      function closePreview() {
        document.getElementById('previewArea').style.display = 'none';
      }
      
      // Print bulletin from cache
      async function printBulletinFromCache(cacheKey) {
        try {
          const bulletin = currentBulletinsCache[cacheKey];
          if (!bulletin) { showNotification('Bulletin non trouvé', 'error'); return; }

          const sid = (bulletin.studentId || bulletin.studentUid || '').toString().trim();
          const student = sid ? studentsData.find(s => s.id === sid) : null;
          const isPrimary = isPrimaryBulletinForSecretary(bulletin, student);

          await loadBulletinData(bulletin, student);
          const printArea = document.getElementById('printArea');
          if (!printArea) throw new Error('Zone bulletin introuvable (#printArea).');
          const printCopy = document.createElement('div');
          printCopy.innerHTML = printArea.innerHTML;
          applyConductPreviewLayout(printCopy);
          const bodyHtml = printCopy.innerHTML;

          // Récupérer TOUS les styles de la page courante
          const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
            .map(el => el.outerHTML).join('\n');

          const printWindow = window.open('', '_blank');
          if (!printWindow) { showNotification('Impossible d\'ouvrir la fenêtre', 'danger'); return; }

          printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
<link rel="icon" type="image/png" sizes="32x32" href="/asset/img/logo_eden.png">
    <link rel="apple-touch-icon" href="/asset/img/logo_eden.png">
    <meta name="theme-color" content="#1e3a5f">
    <script type="application/ld+json" id="site-organization-schema">
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Eden Family School",
      "url": "https://edensmart-c7019.web.app/",
      "logo": "https://edensmart-c7019.web.app/asset/img/logo_eden.png",
      "image": "https://edensmart-c7019.web.app/asset/img/logo_eden.png"
    }
    <\/script>

    
  <meta charset="UTF-8">
  <title>Bulletin</title>
  ${styles}
  <style>
    body { margin: 0; background: white; }
    #printArea { display: block !important; }
    *, *::before, *::after { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    @media print {
      @page { size: A4 portrait; margin: 0 !important; }
    }
  </style>
<style id="student-search-visibility-fix">
  .student-filter-toolbar {
    display:flex !important; flex-wrap:wrap !important; align-items:center !important; gap:10px !important;
    width:100%; min-width:0;
  }
  .student-filter-toolbar .student-search-box {
    flex:1 1 300px !important; width:auto !important; min-width:260px !important;
    max-width:none !important; margin:0 !important;
  }
  .student-filter-toolbar .student-search-box input {
    display:block !important; width:100% !important; min-width:0 !important; box-sizing:border-box !important;
  }
  .student-filter-toolbar > select { flex:1 1 175px; min-width:160px; max-width:260px; }
  @media (max-width:600px) {
    .student-filter-toolbar .student-search-box { flex-basis:100% !important; min-width:100% !important; }
    .student-filter-toolbar > select { flex:1 1 100%; max-width:none; }
  }
</style>
</head>
<body>
  <div id="printArea" style="display:block;">
    ${bodyHtml}
  </div>
</body>
</html>`);

          printWindow.document.close();

          // Attendre que les styles se chargent avant d'imprimer
          setTimeout(() => {
            printWindow.focus();
            printWindow.print();
          }, 1000);
        } catch (error) {
          showNotification('Erreur impression: ' + error.message, 'error');
        }
      }
      
      // Load the PDF renderer on demand if the initial CDN request was blocked or delayed.
      async function ensureBulletinPdfLibrary() {
        if (typeof window.html2pdf === 'function') return window.html2pdf;
        const sources = [
          'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
          'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js'
        ];
        for (const src of sources) {
          try {
            await new Promise((resolve, reject) => {
              const script = document.createElement('script');
              script.src = src;
              script.async = true;
              script.onload = resolve;
              script.onerror = () => { script.remove(); reject(new Error('Chargement PDF impossible depuis ' + src)); };
              document.head.appendChild(script);
            });
            if (typeof window.html2pdf === 'function') return window.html2pdf;
          } catch (error) { console.warn('PDF renderer unavailable:', src, error); }
        }
        throw new Error('Le moteur PDF ne peut pas être chargé. Vérifiez la connexion Internet puis réessayez.');
      }

      // Download bulletin PDF from cache — use the SAME rendered bulletin as printing.
      async function downloadBulletinPDFFromCache(cacheKey) {
        let pdfRoot = null;
        let temporaryRoot = false;
        let previous = {};
        try {
          const bulletin = currentBulletinsCache[cacheKey];
          if (!bulletin) { showNotification('Bulletin non trouvé', 'error'); return; }
          const sid = (bulletin.studentId || bulletin.studentUid || '').toString().trim();
          const student = sid ? studentsData.find(s => String(s.id || s._id || s.studentId || '') === sid) : null;
          if (!student) { showNotification('Élève non trouvé pour ce bulletin (ID : ' + (sid || 'manquant') + ')', 'warning'); return; }
          const html2pdfFactory = await ensureBulletinPdfLibrary();
          // Always render through the exact same engine used by PRINT.
          await loadBulletinData(bulletin, student);
          const sourcePrintArea = document.getElementById('printArea');
          if (!sourcePrintArea) throw new Error('Zone bulletin introuvable (#printArea).');
          if (!sourcePrintArea.innerHTML.trim()) throw new Error('Le bulletin est vide après rendu.');
          pdfRoot = document.createElement('div');
          pdfRoot.id = 'bulletinPdfExportRoot';
          pdfRoot.className = 'bulletin-pdf-export-root';
          pdfRoot.innerHTML = sourcePrintArea.innerHTML;
          document.body.appendChild(pdfRoot);
          temporaryRoot = true;

          // Le PDF reprend les mêmes réglages de placement que l'aperçu.
          applyConductPreviewLayout(pdfRoot);
          pdfRoot.querySelectorAll('.bul-page').forEach(page => {
            page.style.setProperty('display', 'flex', 'important');
            page.style.setProperty('visibility', 'visible', 'important');
            page.style.setProperty('opacity', '1', 'important');
            page.style.setProperty('box-sizing', 'border-box', 'important');
            page.style.setProperty('width', '210mm', 'important');
            page.style.setProperty('height', '297mm', 'important');
            page.style.setProperty('min-height', '297mm', 'important');
            page.style.setProperty('max-height', '297mm', 'important');
            page.style.setProperty('background-color', '#ffffff', 'important');
          });
          // Résoudre les fonds d'image en URL absolue pour html2canvas.
          const academicPage = pdfRoot.querySelector('#bulAcad');
          if (academicPage) academicPage.style.setProperty(
            'background-image', `url("${new URL('asset/img/13.png', document.baseURI).href}")`, 'important'
          );
          const conductPage = pdfRoot.querySelector('#bulCond');
          if (conductPage) conductPage.style.setProperty(
            'background-image', `url("${new URL('asset/img/12.png', document.baseURI).href}")`, 'important'
          );


          previous = {
            display: pdfRoot.style.display,
            position: pdfRoot.style.position,
            top: pdfRoot.style.top,
            left: pdfRoot.style.left,
            width: pdfRoot.style.width,
            minWidth: pdfRoot.style.minWidth,
            zIndex: pdfRoot.style.zIndex,
            background: pdfRoot.style.background,
            margin: pdfRoot.style.margin,
            overflow: pdfRoot.style.overflow
          };

          // IMPORTANT: never use a negative z-index or display:none while html2canvas is rendering.
          // The element stays in the DOM and uses the same dimensions/styles as the print version.
          pdfRoot.style.setProperty('display', 'block', 'important');
          pdfRoot.style.position = 'absolute';
          pdfRoot.style.top = '0';
          pdfRoot.style.left = '0';
          pdfRoot.style.width = '210mm';
          pdfRoot.style.minWidth = '210mm';
          pdfRoot.style.zIndex = '2147483000';
          pdfRoot.style.background = '#fff';
          pdfRoot.style.margin = '0';
          pdfRoot.style.overflow = 'visible';

          // Attendre explicitement les deux fonds A4 et les images du bulletin.
          if (document.fonts?.ready) await document.fonts.ready;
          const imageUrls = [
            new URL('asset/img/13.png', document.baseURI).href,
            new URL('asset/img/12.png', document.baseURI).href
          ];
          await Promise.all(imageUrls.map(src => new Promise(resolve => {
            const image = new Image();
            image.onload = resolve;
            image.onerror = resolve;
            image.src = src;
          })));
          await Promise.all(Array.from(pdfRoot.querySelectorAll('img')).map(img => {
            if (img.complete) return Promise.resolve();
            return new Promise(resolve => { img.onload = resolve; img.onerror = resolve; });
          }));
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          await new Promise(resolve => setTimeout(resolve, 250));

          showNotification('Génération du PDF fidèle au bulletin imprimé...', 'info');
          const safeName = (bulletin.studentName || student.name || 'eleve').toString().replace(/[^a-z0-9À-ÿ_-]/gi, '_');
          const options = {
            margin: 0,
            filename: 'bulletin_' + safeName + '.pdf',
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
              scale: 2,
              useCORS: true,
              allowTaint: true,
              logging: false,
              backgroundColor: '#ffffff',
              scrollX: 0,
              scrollY: 0,
              windowWidth: 794,
              onclone: (clonedDoc) => {
                const cloned = clonedDoc.getElementById('bulletinPdfExportRoot');
                if (cloned) {
                  cloned.style.setProperty('display', 'block', 'important');
                  cloned.style.position = 'static';
                  cloned.style.left = '0';
                  cloned.style.top = '0';
                  cloned.style.zIndex = 'auto';
                  cloned.style.width = '210mm';
                  cloned.style.minWidth = '210mm';
                  cloned.style.background = '#fff';
                }
              }
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
            pagebreak: { mode: ['css', 'legacy'] }
          };
          await html2pdfFactory().set(options).from(pdfRoot).save();
          showNotification("PDF téléchargé avec le même rendu que l’impression.", 'success');
        } catch (error) {
          console.error('Erreur PDF:', error);
          showNotification('Erreur PDF: ' + (error?.message || error), 'error');
        } finally {
          if (pdfRoot && !temporaryRoot) {
            try {
              pdfRoot.style.display = previous.display || '';
              pdfRoot.style.position = previous.position || '';
              pdfRoot.style.top = previous.top || '';
              pdfRoot.style.left = previous.left || '';
              pdfRoot.style.width = previous.width || '';
              pdfRoot.style.minWidth = previous.minWidth || '';
              pdfRoot.style.zIndex = previous.zIndex || '';
              pdfRoot.style.background = previous.background || '';
              pdfRoot.style.margin = previous.margin || '';
              pdfRoot.style.overflow = previous.overflow || '';
            } catch (_) {}
          }
          if (temporaryRoot && pdfRoot?.parentNode) pdfRoot.remove();
        }
      }
      
      // Preview bulletin

      function openPrintAllTypeModal() {
        if (isBulkPrintInProgress) {
          showNotification('Une impression groupée est déjà en cours...', 'info');
          return;
        }

        const className = document.getElementById('historyClassSelect')?.value || '';
        if (!className) {
          showNotification('Veuillez d\'abord sélectionner une classe', 'warning');
          return;
        }

        const modalEl = document.getElementById('printAllTypeModal');
        if (!modalEl) {
          showNotification('Fenêtre de choix introuvable', 'error');
          return;
        }

        const modal = new bootstrap.Modal(modalEl);
        modal.show();
      }

      async function downloadClassBulletinReport() {
        const className = (document.getElementById('historyClassSelect')?.value || '').toString().trim();
        if (!className) {
          showNotification('Veuillez sélectionner une classe pour télécharger le rapport.', 'warning');
          return;
        }

        const allCachedBulletins = Object.values(currentBulletinsCache || {});
        if (!allCachedBulletins.length) {
          showNotification('Aucun bulletin chargé. Cliquez sur Actualiser d\'abord.', 'warning');
          return;
        }

        const wantedClass = normalizeClassWithoutBranchSuffixForBulletin(className);
        const selectedClassBulletins = allCachedBulletins.filter(b => {
          const bClassRaw = b.class || b.classe || '';
          return normalizeClassWithoutBranchSuffixForBulletin(bClassRaw) === wantedClass;
        });

        if (!selectedClassBulletins.length) {
          showNotification('Aucun bulletin trouvé pour la classe sélectionnée.', 'warning');
          return;
        }

        const parsePct = (value) => {
          if (value === null || value === undefined || value === '') return null;
          const n = parseFloat(String(value).replace(',', '.').replace('%', ''));
          return Number.isNaN(n) ? null : n;
        };

        const renderProgressSvg = (vals, width = 300, height = 120, color = '#0d6efd') => {
          const points = [0, 1, 2].map((idx) => {
            const v = vals[idx] === null || vals[idx] === undefined ? 0 : vals[idx];
            const x = 24 + idx * ((width - 48) / 2);
            const y = 16 + (100 - Math.max(0, Math.min(100, v))) * ((height - 32) / 100);
            return { x, y, v };
          });

          const polyline = points.map(p => `${p.x},${p.y}`).join(' ');
          const dots = points.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="${color}" />`).join('');
          const labels = ['T1', 'T2', 'T3'].map((t, i) => `<text x="${points[i].x}" y="${height - 6}" text-anchor="middle" font-size="11" fill="#666">${t}</text>`).join('');
          const values = points.map((p, i) => `<text x="${p.x}" y="${Math.max(12, p.y - 8)}" text-anchor="middle" font-size="10" fill="#333">${vals[i] ?? '—'}</text>`).join('');

          return `
            <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
              <rect x="0" y="0" width="${width}" height="${height}" fill="#fff" />
              <line x1="24" y1="16" x2="24" y2="${height - 20}" stroke="#bbb" stroke-width="1" />
              <line x1="24" y1="${height - 20}" x2="${width - 20}" y2="${height - 20}" stroke="#bbb" stroke-width="1" />
              <polyline points="${polyline}" fill="none" stroke="${color}" stroke-width="2.5" />
              ${dots}
              ${labels}
              ${values}
            </svg>
          `;
        };

        const studentsByKey = new Map();
        selectedClassBulletins.forEach((b) => {
          const sid = (b.studentId || b.studentUid || '').toString().trim();
          const student = sid ? studentsData.find(s => s.id === sid) : null;
          const studentName = b.studentName || b.name || student?.name || student?.nom || 'Élève inconnu';
          const year = (b.annee || b.schoolYear || '').toString();
          const key = `${sid || studentName}|${year}`;
          const tri = normalizeTrimesterForBulletin(b.trimester || b.trimestre);
          const pct = parsePct(b.percentage || b.annualPct || b.average);

          if (!studentsByKey.has(key)) {
            studentsByKey.set(key, {
              studentName,
              branch: b.branch || student?.branch || student?.schoolBranch || selectedBranchConfig || '',
              className: b.class || b.classe || student?.class || student?.classes || student?.classe || className,
              year,
              place: b.place || b.placeNum || '',
              conduite: b.conduite || '',
              t1: null,
              t2: null,
              t3: null,
              bulletinCount: 0
            });
          }

          const row = studentsByKey.get(key);
          row.bulletinCount += 1;
          if (tri === '1') row.t1 = pct;
          if (tri === '2') row.t2 = pct;
          if (tri === '3') row.t3 = pct;
        });

        const studentRows = Array.from(studentsByKey.values()).sort((a, b) => a.studentName.localeCompare(b.studentName));

        const avg = (arr) => {
          const clean = arr.filter(v => typeof v === 'number' && !Number.isNaN(v));
          if (!clean.length) return null;
          return Math.round((clean.reduce((s, v) => s + v, 0) / clean.length) * 10) / 10;
        };

        const classAvgT1 = avg(studentRows.map(s => s.t1));
        const classAvgT2 = avg(studentRows.map(s => s.t2));
        const classAvgT3 = avg(studentRows.map(s => s.t3));

        const reportContainer = document.createElement('div');
        reportContainer.style.position = 'fixed';
        reportContainer.style.left = '-9999px';
        reportContainer.style.top = '0';
        reportContainer.style.width = '210mm';
        reportContainer.style.background = '#fff';
        reportContainer.style.padding = '12mm';
        reportContainer.style.fontFamily = 'Arial, sans-serif';
        reportContainer.style.color = '#1f2937';

        const nowText = new Date().toLocaleString('fr-FR');
        const classChart = renderProgressSvg([classAvgT1, classAvgT2, classAvgT3], 520, 180, '#198754');

        const tableRows = studentRows.map((s) => {
          const spark = renderProgressSvg([s.t1, s.t2, s.t3], 220, 80, '#0d6efd');
          return `
            <tr>
              <td style="border:1px solid #ddd;padding:6px;vertical-align:top;">${s.studentName}</td>
              <td style="border:1px solid #ddd;padding:6px;text-align:center;">${s.t1 ?? '—'}</td>
              <td style="border:1px solid #ddd;padding:6px;text-align:center;">${s.t2 ?? '—'}</td>
              <td style="border:1px solid #ddd;padding:6px;text-align:center;">${s.t3 ?? '—'}</td>
              <td style="border:1px solid #ddd;padding:6px;text-align:center;">${s.place || '—'}</td>
              <td style="border:1px solid #ddd;padding:6px;text-align:center;">${s.conduite || '—'}</td>
              <td style="border:1px solid #ddd;padding:4px;">${spark}</td>
            </tr>
          `;
        }).join('');

        reportContainer.innerHTML = `
          <div style="border-bottom:2px solid #0d6efd;padding-bottom:8px;margin-bottom:10px;">
            <h2 style="margin:0;color:#0d6efd;">Rapport des Bulletins par Classe</h2>
            <div style="font-size:12px;color:#555;">Classe: <b>${className}</b> | Généré le: ${nowText}</div>
            <div style="font-size:12px;color:#555;">Bulletins: <b>${selectedClassBulletins.length}</b> | Élèves: <b>${studentRows.length}</b></div>
          </div>

          <div style="margin-bottom:12px;">
            <h3 style="margin:0 0 3px 0;font-size:16px;color:#198754;">Progression moyenne de la classe (T1/T2/T3)</h3>
            ${classChart}
          </div>

          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="border:1px solid #ddd;padding:6px;text-align:left;">Élève</th>
                <th style="border:1px solid #ddd;padding:6px;">T1</th>
                <th style="border:1px solid #ddd;padding:6px;">T2</th>
                <th style="border:1px solid #ddd;padding:6px;">T3</th>
                <th style="border:1px solid #ddd;padding:6px;">Place</th>
                <th style="border:1px solid #ddd;padding:6px;">Conduite</th>
                <th style="border:1px solid #ddd;padding:6px;">Progression</th>
              </tr>
            </thead>
            <tbody>${tableRows || '<tr><td colspan="7" style="border:1px solid #ddd;padding:8px;text-align:center;">Aucune donnée</td></tr>'}</tbody>
          </table>
        `;

        document.body.appendChild(reportContainer);

        try {
          showNotification('Génération du rapport PDF...', 'info');

          const safeClass = className.replace(/[^a-z0-9]/gi, '_');
          const options = {
            margin: [5, 5, 5, 5],
            filename: `rapport_bulletins_${safeClass}.pdf`,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
              scale: 2,
              useCORS: true,
              allowTaint: true,
              logging: false,
              backgroundColor: '#ffffff',
              windowWidth: 1200
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['css', 'legacy'] }
          };

          await html2pdf().set(options).from(reportContainer).save();
          showNotification(`Rapport PDF téléchargé: ${selectedClassBulletins.length} bulletin(s).`, 'success');
        } finally {
          reportContainer.remove();
        }
      }

      function normalizeBulletinSubjectName(subject) {
        if (!subject) return '';
        return subject.toString().trim().toLowerCase()
          .replace(/é/g, 'e')
          .replace(/è/g, 'e')
          .replace(/ê/g, 'e')
          .replace(/à/g, 'a')
          .replace(/â/g, 'a')
          .replace(/ù/g, 'u')
          .replace(/ü/g, 'u')
          .replace(/ç/g, 'c')
          .replace(/[^a-z0-9 ]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      }

      function getMissingBulletinGradesReport() {
        const bulletins = Object.values(currentBulletinsCache || {});
        if (!bulletins.length) return [];

        const requiredSubjects = ['etude du milieu', 'pre mathematique', 'premathematique', 'premathe', 'francais', 'francais langage'];
        const trimesterKeys = ['1', '2', '3'];
        const studentsByKey = new Map();

        bulletins.forEach(bulletin => {
          const sid = (bulletin.studentId || bulletin.studentUid || '').toString().trim();
          const studentName = bulletin.studentName || bulletin.name || 'Élève inconnu';
          const studentClass = bulletin.class || bulletin.classe || '—';
          const branch = bulletin.branch || bulletin?.schoolBranch || bulletin?.branche || '';
          const trimester = normalizeTrimesterForBulletin(bulletin.trimester || bulletin.trimestre || '');
          if (!trimester) return;

          const key = sid || `${studentName}|${studentClass}`;
          const entry = studentsByKey.get(key) || {
            sid,
            studentName,
            studentClass,
            branch,
            trimesters: {},
            missingItems: new Set()
          };

          entry.trimesters[trimester] = bulletin;
          studentsByKey.set(key, entry);
        });

        const report = [];

        studentsByKey.forEach(entry => {
          const presentTrimesters = new Set(Object.keys(entry.trimesters));
          trimesterKeys.forEach(tri => {
            if (!presentTrimesters.has(tri)) {
              entry.missingItems.add(`Trimestre ${tri} manquant`);
            }
          });

          Object.entries(entry.trimesters).forEach(([tri, bulletin]) => {
            const notes = bulletin.skills || bulletin.notes || {};
            const normalizedNoteKeys = Object.keys(notes || {}).map(normalizeBulletinSubjectName);

            requiredSubjects.forEach(subject => {
              const normalized = normalizeBulletinSubjectName(subject);
              if (!normalizedNoteKeys.includes(normalized)) {
                const display = subject === 'pre mathematique' || subject === 'premathematique' || subject === 'premathe'
                  ? 'Pré-mathématique'
                  : subject === 'etude du milieu'
                    ? 'Étude du milieu'
                    : subject === 'francais langage'
                      ? 'Français langage'
                      : subject === 'francais'
                        ? 'Français'
                        : subject;
                entry.missingItems.add(`T${tri} ${display} manquant`);
              }
            });

            Object.entries(notes || {}).forEach(([subject, data]) => {
              const normalized = normalizeBulletinSubjectName(subject);
              if (['etude du milieu', 'pre mathematique', 'premathematique', 'premathe'].includes(normalized)) {
                const value = typeof data === 'object' && data !== null ? data.tj : data;
                if (value === undefined || value === null || `${value}`.trim() === '') {
                  entry.missingItems.add(`T${tri} Pré-mathématique / Étude du milieu manquant`);
                }
              }
              if (typeof data === 'object' && data !== null) {
                const tjMissing = data.tj === undefined || data.tj === null || `${data.tj}`.toString().trim() === '';
                const exMissing = (data.ex === undefined && data.exam === undefined) || `${data.ex ?? data.exam}`.toString().trim() === '';
                if (tjMissing) {
                  entry.missingItems.add(`T${tri} ${subject} TJ manquant`);
                }
                if (exMissing) {
                  entry.missingItems.add(`T${tri} ${subject} EX manquant`);
                }
              }
            });
          });

          if (entry.missingItems.size > 0) {
            report.push({
              sid: entry.sid,
              studentName: entry.studentName,
              studentClass: entry.studentClass,
              branch: entry.branch,
              teacherName: bulletin.teacherName || bulletin.teacher || bulletin.enseignant || '—',
              missingItems: Array.from(entry.missingItems).sort()
            });
          }
        });

        return report;
      }

      function renderMissingBulletinGradesReport(report) {
        const container = document.getElementById('missingGradesReport');
        if (!container) return;

        if (!report.length) {
          container.innerHTML = '<div class="alert alert-success">Aucun élève avec notes manquantes détecté dans les bulletins chargés.</div>';
          return;
        }

        let html = `
          <div class="card mb-3">
            <div class="card-header bg-warning text-dark">
              <strong>Élèves avec notes manquantes</strong> — ${report.length} élève(s)
            </div>
            <div class="card-body p-0">
              <div class="table-responsive">
                <table class="table table-sm mb-0 align-middle">
                  <thead>
                    <tr>
                      <th>Élève</th>
                      <th>Classe</th>
                      <th>Branche</th>
                      <th>Points manquants</th>
                    </tr>
                  </thead>
                  <tbody>
        `;

        report.forEach(item => {
          html += `
            <tr>
              <td>${item.studentName}</td>
              <td>${item.studentClass}</td>
              <td>${item.branch || '—'}</td>
              <td><small>${item.missingItems.join('<br>')}</small></td>
            </tr>
          `;
        });

        html += `
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `;

        container.innerHTML = html;
      }

      function showMissingBulletinGradesReport() {
        const report = getMissingBulletinGradesReport();
        renderMissingBulletinGradesReport(report);
        if (!report.length) {
          showNotification('Aucun bulletin incomplet détecté pour les bulletins chargés.', 'success');
        } else {
          showNotification(`${report.length} élève(s) avec notes manquantes affichés.`, 'warning');
        }
      }

      let missingNotesReportCache = [];
      let missingNotesFilteredReport = [];

      function analyzeMissingNotes() {
        const report = getMissingBulletinGradesReport();
        missingNotesReportCache = report;
        missingNotesFilteredReport = report.slice();
        populateMissingNotesClassFilter(report);
        renderMissingNotesTable(missingNotesFilteredReport);
        const summaryText = report.length
          ? `${report.length} élève(s) avec notes manquantes détecté(s).`
          : 'Aucun bulletin incomplet détecté.';
        const panel = document.getElementById('missingNotesPanel');
        if (panel) panel.style.display = 'block';
        document.getElementById('missingNotesSummary').textContent = summaryText;
        showNotification(summaryText, report.length ? 'warning' : 'success');
      }

      function populateMissingNotesClassFilter(report) {
        const select = document.getElementById('missingNotesClassFilter');
        if (!select) return;
        const classes = Array.from(new Set(report.map(item => item.studentClass || '').filter(Boolean))).sort();
        select.innerHTML = '<option value="">Toutes les classes</option>';
        classes.forEach(className => {
          const option = document.createElement('option');
          option.value = className;
          option.textContent = className;
          select.appendChild(option);
        });
      }

      function renderMissingNotesTable(report) {
        const container = document.getElementById('missingNotesTableContainer');
        if (!container) return;
        if (!report.length) {
          container.innerHTML = '<div class="alert alert-info">Aucun élève avec notes manquantes trouvé.</div>';
          return;
        }

        let html = `
          <table class="table table-sm table-striped align-middle mb-0">
            <thead>
              <tr>
                <th>Élève</th>
                <th>Classe</th>
                <th>Branche</th>
                <th>Enseignant</th>
                <th>Points manquants</th>
              </tr>
            </thead>
            <tbody>
        `;

        report.forEach(item => {
          html += `
            <tr>
              <td>${item.studentName}</td>
              <td>${item.studentClass}</td>
              <td>${item.branch || '—'}</td>
              <td>${item.teacherName || '—'}</td>
              <td><small>${item.missingItems.join('<br>')}</small></td>
            </tr>
          `;
        });

        html += `
            </tbody>
          </table>
        `;
        container.innerHTML = html;
      }

      function filterMissingNotesTable() {
        const query = (document.getElementById('missingNotesSearch')?.value || '').toString().trim().toLowerCase();
        const selectedClass = (document.getElementById('missingNotesClassFilter')?.value || '').toString();
        missingNotesFilteredReport = missingNotesReportCache.filter(item => {
          const matchesClass = !selectedClass || item.studentClass === selectedClass;
          const searchable = [item.studentName, item.studentClass, item.branch, item.teacherName, ...(item.missingItems || [])].join(' ').toLowerCase();
          const matchesText = !query || searchable.includes(query);
          return matchesClass && matchesText;
        });
        renderMissingNotesTable(missingNotesFilteredReport);
        document.getElementById('missingNotesSummary').textContent = `${missingNotesFilteredReport.length} élève(s) affiché(s).`;
      }

      function downloadMissingNotesReport() {
        const report = missingNotesFilteredReport.length ? missingNotesFilteredReport : missingNotesReportCache;
        if (!report.length) {
          showNotification('Aucune donnée de notes manquantes à exporter.', 'warning');
          return;
        }

        const headers = ['Élève', 'Classe', 'Branche', 'Enseignant', 'Points manquants'];
        const rows = report.map(item => ({
          'Élève': item.studentName,
          'Classe': item.studentClass,
          'Branche': item.branch || '',
          'Enseignant': item.teacherName || '',
          'Points manquants': item.missingItems.join(' ; ')
        }));
        downloadCsv('notes_manquantes_secretariat.csv', headers, rows);
      }

      async function downloadMissingNotesPdfReport() {
        const report = missingNotesFilteredReport.length ? missingNotesFilteredReport : missingNotesReportCache;
        if (!report.length) {
          showNotification('Aucune donnée de notes manquantes à exporter.', 'warning');
          return;
        }

        const safeDate = new Date().toISOString().slice(0, 10);
        const filename = `notes_manquantes_${safeDate}.pdf`;
        const printContainer = document.createElement('div');
        printContainer.style.padding = '20px';
        printContainer.innerHTML = `
          <div style="font-family:Arial,Helvetica,sans-serif;color:#000;">
            <h2 style="margin-bottom:0.5rem;">Rapport Notes manquantes</h2>
            <p style="margin-top:0;margin-bottom:1rem;font-size:0.95rem;color:#333;">${report.length} élément(s) détecté(s).</p>
            <div style="overflow-x:auto;">
              <table style="width:100%;border-collapse:collapse;font-size:11px;">
                <thead>
                  <tr>
                    <th style="border:1px solid #ccc;padding:8px;text-align:left;background:#f5f5f5;">Élève</th>
                    <th style="border:1px solid #ccc;padding:8px;text-align:left;background:#f5f5f5;">Classe</th>
                    <th style="border:1px solid #ccc;padding:8px;text-align:left;background:#f5f5f5;">Branche</th>
                    <th style="border:1px solid #ccc;padding:8px;text-align:left;background:#f5f5f5;">Enseignant</th>
                    <th style="border:1px solid #ccc;padding:8px;text-align:left;background:#f5f5f5;">Points manquants</th>
                  </tr>
                </thead>
                <tbody>
                  ${report.map(item => `
                    <tr>
                      <td style="border:1px solid #ccc;padding:8px;vertical-align:top;">${item.studentName}</td>
                      <td style="border:1px solid #ccc;padding:8px;vertical-align:top;">${item.studentClass}</td>
                      <td style="border:1px solid #ccc;padding:8px;vertical-align:top;">${item.branch || '—'}</td>
                      <td style="border:1px solid #ccc;padding:8px;vertical-align:top;">${item.teacherName || '—'}</td>
                      <td style="border:1px solid #ccc;padding:8px;vertical-align:top;">${item.missingItems.join('<br>')}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `;

        document.body.appendChild(printContainer);
        try {
          await html2pdf().set({
            margin: [5, 5, 5, 5],
            filename,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, allowTaint: true, backgroundColor: '#ffffff' },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['css', 'legacy'] }
          }).from(printContainer).save();
          showNotification('PDF des notes manquantes téléchargé.', 'success');
        } catch (error) {
          console.error('Erreur PDF notes manquantes:', error);
          showNotification('Erreur lors de la génération du PDF.', 'error');
        } finally {
          printContainer.remove();
        }
      }

      function downloadCsv(filename, headers, rows) {
        const escapeField = value => `"${String(value || '').replace(/"/g, '""')}"`;
        const csvRows = [headers.map(escapeField).join(',')];
        rows.forEach(row => {
          csvRows.push(headers.map(header => escapeField(row[header])).join(','));
        });
        const blob = new Blob([csvRows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }

      function alertTeacherForMissingNotes() {
        const report = missingNotesFilteredReport.length ? missingNotesFilteredReport : missingNotesReportCache;
        if (!report.length) {
          showNotification('Aucune alerte de notes manquantes disponible.', 'info');
          return;
        }

        const teachersMap = new Map();
        report.forEach(item => {
          const teacher = item.teacherName || 'Enseignant inconnu';
          if (!teachersMap.has(teacher)) {
            teachersMap.set(teacher, []);
          }
          teachersMap.get(teacher).push(item.studentName);
        });

        const teacherSummary = Array.from(teachersMap.entries())
          .map(([teacher, students]) => `${teacher} (${students.length})`)
          .join(' — ');
        showNotification(`Alerte enseignants : ${teacherSummary}`, 'info');
      }

      async function printAllBulletinsByType(type) {
        if (isBulkPrintInProgress) {
          showNotification('Une impression groupée est déjà en cours...', 'info');
          return;
        }

        isBulkPrintInProgress = true;

        const printAllBtn = document.getElementById('printAllBtn');
        const academicBtn = document.querySelector('#printAllTypeModal button[onclick*="academic"]');
        const conductBtn = document.querySelector('#printAllTypeModal button[onclick*="conduct"]');

        const oldMainBtnHtml = printAllBtn ? printAllBtn.innerHTML : '';
        if (printAllBtn) {
          printAllBtn.disabled = true;
          printAllBtn.innerHTML = '<i class="bi bi-hourglass-split"></i> Préparation...';
        }
        if (academicBtn) academicBtn.disabled = true;
        if (conductBtn) conductBtn.disabled = true;

        const modalEl = document.getElementById('printAllTypeModal');
        if (modalEl) {
          const modalInstance = bootstrap.Modal.getInstance(modalEl);
          if (modalInstance) modalInstance.hide();
        }

        const className = document.getElementById('historyClassSelect')?.value || '';
        if (!className) {
          showNotification('Veuillez sélectionner une classe avant impression', 'warning');
          return;
        }

        const allCachedBulletins = Object.values(currentBulletinsCache || {});
        if (!allCachedBulletins.length) {
          showNotification('Aucun bulletin disponible pour impression', 'warning');
          return;
        }

        // Filter strictly to selected class
        const selectedClassBulletins = allCachedBulletins.filter(b => {
          const bClass = (b.class || b.classe || '').toString().trim().toUpperCase();
          return bClass === className.toString().trim().toUpperCase();
        });

        if (!selectedClassBulletins.length) {
          showNotification('Aucun bulletin trouvé pour la classe sélectionnée', 'warning');
          return;
        }

        const sectionId = type === 'conduct' ? 'bulCond' : 'bulAcad';
        const sectionLabel = type === 'conduct' ? 'conduite' : 'académique';

        try {
          showNotification(`Préparation impression ${sectionLabel}...`, 'info');

          // Ouvrir la fenêtre ICI — synchroniquement avant tout await
          // (les navigateurs bloquent window.open après un await)
          const printWindow = window.open('', '_blank');
          if (!printWindow) {
            showNotification('Impossible d\'ouvrir la fenêtre d\'impression. Autorisez les popups pour ce site.', 'danger');
            return;
          }

          // Use same page styles as current view/preview
          const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
            .map(el => el.outerHTML)
            .join('\n');

          const pagesHtmlParts = [];

          for (let i = 0; i < selectedClassBulletins.length; i++) {
            const bulletin = selectedClassBulletins[i];
            const sid = (bulletin.studentId || bulletin.studentUid || '').toString().trim();
            const student = sid ? studentsData.find(s => s.id === sid) : null;
            const isPrimary = isPrimaryBulletinForSecretary(bulletin, student);

            if (isPrimary) {
              pagesHtmlParts.push(`<div class="bulk-print-item">${buildPrimaryBulletinHtmlForSecretary(bulletin, student)}</div>`);
              continue;
            }

            if (!student) continue;

            await loadBulletinData(bulletin, student);

            const section = document.getElementById(sectionId);
            if (!section) {
              throw new Error(`Section ${sectionId} introuvable dans #printArea`);
            }

            // Clone node to avoid carrying live DOM side-effects/duplicate runtime state
            const sectionClone = section.cloneNode(true);
            // Conserver les identifiants pour que les mêmes règles CSS que l’aperçu s’appliquent à l’impression.
            // Chaque bulletin est isolé dans sa propre page d’impression.
            sectionClone.id = sectionId;
            applyConductPreviewLayout(sectionClone);

            pagesHtmlParts.push(`<div class="bulk-print-item">${sectionClone.outerHTML}</div>`);
          }

          const pagesHtml = pagesHtmlParts.join('');

          if (!pagesHtml.trim()) {
            showNotification('Aucun bulletin valide à imprimer', 'warning');
            printWindow.close();
            return;
          }

          printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
<link rel="icon" type="image/png" sizes="32x32" href="/asset/img/logo_eden.png">
    <link rel="apple-touch-icon" href="/asset/img/logo_eden.png">
    <meta name="theme-color" content="#1e3a5f">
    <script type="application/ld+json" id="site-organization-schema">
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Eden Family School",
      "url": "https://edensmart-c7019.web.app/",
      "logo": "https://edensmart-c7019.web.app/asset/img/logo_eden.png",
      "image": "https://edensmart-c7019.web.app/asset/img/logo_eden.png"
    }
    <\/script>

    
  <meta charset="UTF-8">
  <title>Impression groupée (${sectionLabel})</title>
  ${styles}
  <style>
    body { margin: 0; background: #fff; }
    .bulk-print-item { page-break-after: always; break-after: page; }
    .bulk-print-item:last-child { page-break-after: auto; break-after: auto; }
    #printArea, #printArea * { visibility: visible; }
    *, *::before, *::after { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    @media print {
      @page { size: A4 portrait; margin: 0 !important; }
    }
  /* SECRETARY UI ? Eden unified visual language, inspired by index.html */
:root{--eden-navy:#10244d;--eden-blue:#1c3c74;--eden-gold:#c9a227;--eden-green:#2e7d46;--eden-cream:#f7f5ef;--eden-text:#1c2333;--eden-line:#e3ddc9;--eden-shadow:0 12px 32px rgba(16,36,77,.10)}
body{background:linear-gradient(135deg,var(--eden-cream) 0%,#eef2f7 100%)!important;color:var(--eden-text)}
.navbar{background:rgba(255,255,255,.94)!important;border-color:rgba(227,221,201,.75)!important;box-shadow:0 8px 28px rgba(16,36,77,.08)!important}.navbar-brand{background:linear-gradient(135deg,var(--eden-navy),var(--eden-blue))!important;-webkit-background-clip:text!important;background-clip:text!important}.main-container{background:rgba(255,255,255,.96)!important;border-color:rgba(227,221,201,.75)!important;box-shadow:var(--eden-shadow)!important}.sidebar{background:linear-gradient(160deg,var(--eden-navy),var(--eden-blue))!important;box-shadow:0 16px 34px rgba(16,36,77,.18)!important}.sidebar .list-group-item{border-color:rgba(255,255,255,.11)!important;background:rgba(255,255,255,.065)!important}.sidebar .list-group-item:hover{background:rgba(255,255,255,.13)!important}.sidebar .list-group-item.active{color:var(--eden-navy)!important;background:#fff!important;box-shadow:0 8px 22px rgba(16,36,77,.18)!important}
.card{border-color:rgba(227,221,201,.82)!important;box-shadow:0 8px 26px rgba(16,36,77,.075)!important}.card-header{background:linear-gradient(135deg,var(--eden-navy),var(--eden-blue))!important;color:#fff!important}.card-header h5,.card-header h6{color:#fff!important}.section-head{background:linear-gradient(135deg,rgba(16,36,77,.055),rgba(201,162,39,.10))!important;border-color:rgba(201,162,39,.24)!important}.btn-primary{background:linear-gradient(135deg,var(--eden-navy),var(--eden-blue))!important;border-color:var(--eden-navy)!important;box-shadow:0 7px 18px rgba(16,36,77,.20)!important}.btn-secondary{background:#fff!important;color:var(--eden-blue)!important;border:1px solid var(--eden-line)!important}.btn-outline-primary{color:var(--eden-blue)!important;border-color:var(--eden-blue)!important}.btn-outline-primary:hover{background:var(--eden-blue)!important;color:#fff!important}.form-control,.form-select{border-color:#d8d9df!important}.form-control:focus,.form-select:focus{border-color:var(--eden-gold)!important;box-shadow:0 0 0 3px rgba(201,162,39,.13)!important}.table{border-color:rgba(227,221,201,.9)!important}.table thead{background:linear-gradient(135deg,var(--eden-navy),var(--eden-blue))!important;color:#fff!important}.table tbody tr{transition:transform .2s ease,background .2s ease,box-shadow .2s ease}.table tbody tr:hover{background:rgba(16,36,77,.035)!important;transform:translateY(-1px)}.badge.bg-success,.text-bg-success{background:var(--eden-green)!important}.badge.bg-warning,.text-bg-warning{background:var(--eden-gold)!important;color:#fff!important}.badge.bg-primary,.text-bg-primary{background:var(--eden-blue)!important}
.enrolled-status-legend{display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:10px 13px;border:1px solid var(--eden-line);border-radius:11px;background:linear-gradient(90deg,#fff,rgba(247,245,239,.8));font-size:.82rem;color:#596579}.enrolled-status-legend span{display:inline-flex;align-items:center;gap:7px}.enrolled-status-legend .ms-auto{margin-left:auto!important}.enrolled-dot{font-size:.48rem}.enrolled-dot.pending{color:var(--eden-gold)}.enrolled-dot.approved{color:var(--eden-green)}.enrolled-row{position:relative;overflow:hidden;border-left:4px solid transparent!important;animation:edenRowIn .38s ease both}.enrolled-row.approved{background:linear-gradient(90deg,rgba(46,125,70,.075),rgba(255,255,255,.96))!important;border-left-color:var(--eden-green)!important}.enrolled-row.approved:hover{box-shadow:0 8px 22px rgba(46,125,70,.13)!important}.enrolled-profile{display:flex;align-items:center;gap:10px}.enrolled-profile-icon{width:34px;height:34px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;background:rgba(16,36,77,.08);color:var(--eden-blue)}.enrolled-row.approved .enrolled-profile-icon{background:rgba(46,125,70,.13);color:var(--eden-green)}.enrolled-approved-label{font-size:.72rem;font-weight:700;color:var(--eden-green);display:inline-flex;align-items:center;gap:4px;margin-left:4px}.enrolled-action-group{display:flex;gap:5px;flex-wrap:wrap}.enrolled-doc-btn{border-radius:8px!important}@keyframes edenRowIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.enrolled-row{animation:none!important}.table tbody tr{transition:none!important}}
</style>
<style id="student-search-visibility-fix">
  .student-filter-toolbar {
    display:flex !important; flex-wrap:wrap !important; align-items:center !important; gap:10px !important;
    width:100%; min-width:0;
  }
  .student-filter-toolbar .student-search-box {
    flex:1 1 300px !important; width:auto !important; min-width:260px !important;
    max-width:none !important; margin:0 !important;
  }
  .student-filter-toolbar .student-search-box input {
    display:block !important; width:100% !important; min-width:0 !important; box-sizing:border-box !important;
  }
  .student-filter-toolbar > select { flex:1 1 175px; min-width:160px; max-width:260px; }
  @media (max-width:600px) {
    .student-filter-toolbar .student-search-box { flex-basis:100% !important; min-width:100% !important; }
    .student-filter-toolbar > select { flex:1 1 100%; max-width:none; }
  }
</style>
</head>
<body>
  <div id="printArea" style="display:block;">
    ${pagesHtml}
  </div>
</body>
</html>`);

          printWindow.document.close();

          // Wait for external styles/images to be ready before printing
          const waitForReady = () => new Promise((resolve) => {
            const doc = printWindow.document;

            const finalize = () => {
              const images = Array.from(doc.images || []);
              if (!images.length) {
                resolve();
                return;
              }
              Promise.all(images.map((img) => {
                if (img.complete) return Promise.resolve();
                return new Promise((res) => {
                  img.addEventListener('load', () => res(), { once: true });
                  img.addEventListener('error', () => res(), { once: true });
                });
              })).then(() => resolve());
            };

            if (doc.readyState === 'complete') {
              finalize();
            } else {
              printWindow.addEventListener('load', finalize, { once: true });
              setTimeout(finalize, 1500);
            }
          });

          await waitForReady();

          setTimeout(() => {
            printWindow.focus();
            printWindow.print();
          }, 200);

          showNotification(`Impression ${sectionLabel} prête pour ${selectedClassBulletins.length} bulletin(s)`, 'success');
        } catch (error) {
          console.error('Erreur impression groupée:', error);
          showNotification('Erreur impression groupée: ' + error.message, 'error');
        } finally {
          isBulkPrintInProgress = false;
          if (printAllBtn) {
            printAllBtn.disabled = false;
            printAllBtn.innerHTML = oldMainBtnHtml || '<i class="bi bi-printer-fill"></i> Print All';
          }
          if (academicBtn) academicBtn.disabled = false;
          if (conductBtn) conductBtn.disabled = false;
        }
      }

      // Load bulletin data into #printArea (reused function)
      async function loadBulletinData(bulletin, student) {
        if (!bulletin || !student) {
          console.error('Bulletin ou élève manquant');
          return;
        }

        const printAreaRoot = document.getElementById('printArea');
        if (!printAreaRoot) {
          console.error('❌ #printArea is missing from DOM during loadBulletinData. Move #printArea outside hidden containers and keep it always mounted in body.');
          return;
        }

        // Primary bulletins use the structured `scores[]` schema, not the nursery `skills{}` schema.
        // Render them with the dedicated primary template so preview, print and PDF show the real marks.
        if (typeof isPrimaryBulletinForSecretary === 'function' && isPrimaryBulletinForSecretary(bulletin, student)) {
          printAreaRoot.innerHTML = buildPrimaryBulletinHtmlForSecretary(bulletin, student);
          return;
        }

        // Secretary can preview saved drafts and published bulletins.
        const elements = {
          bulNom: document.getElementById('bulNom'),
          bulDegre: document.getElementById('bulDegre'),
          bulEns: document.getElementById('bulEns'),
          bulClasse: document.getElementById('bulClasse'),
          bulBranche: document.getElementById('bulBranche'),
          bulAnnee2: document.getElementById('bulAnnee2'),
          bulCommentaire: document.getElementById('bulCommentaire'),
          bulSubjectsBody: document.getElementById('bulSubjectsBody'),
          bulCondBody: document.getElementById('bulCondBody'),
          generalAverage: document.getElementById('generalAverage'),
          missingPointsAlert: document.getElementById('missingPointsAlert')
        };

        // ── Student info ──
        const studentName = bulletin.studentName || bulletin.name || student.name || student.nom || '—';
        const degre = student.degre || student.degree || bulletin.degree || 'Maternelle';
        const teacherName = bulletin.teacherName || bulletin.teacher || '—';
        const classRaw = bulletin.class || bulletin.classe || student.class || student.classes || student.classe || '—';
        const className = Array.isArray(classRaw) ? classRaw.join(', ') : (classRaw || '—');
        const branchName = bulletin.branch || student.branch || student.schoolBranch || '—';

        if (elements.bulNom) elements.bulNom.textContent = studentName;
        if (elements.bulDegre) elements.bulDegre.textContent = degre;
        if (elements.bulEns) elements.bulEns.textContent = teacherName;
        if (elements.bulClasse) elements.bulClasse.textContent = className;
        if (elements.bulBranche) elements.bulBranche.textContent = branchName;
        const bulCondNom = document.getElementById('bulCondNom');
        const bulCondClasse = document.getElementById('bulCondClasse');
        if (bulCondNom) bulCondNom.textContent = studentName;
        if (bulCondClasse) bulCondClasse.textContent = className;
        if (elements.bulNom) {
          console.log('✅ bulNom populated:', elements.bulNom.textContent);
        } else {
          console.error('❌ bulNom element is null. Check #printArea structure in HTML.');
        }

        // ── School year ──
        if (elements.bulAnnee2) {
          const annee = (bulletin.annee || bulletin.schoolYear || '2025-2026').toString();
          elements.bulAnnee2.textContent = annee.replace('-', '–');
        }

        // ── Helper: convert any value to letter grade ──
        function toLetterGrade(val) {
          if (val === null || val === undefined || val === '') return null;
          const str = val.toString().trim().toUpperCase();
          if (str === 'E' || str === 'EXCELLENTS' || str === 'EXCELLENT') return 'E';
          if (str === 'TB' || str === 'TRÈS BIEN' || str === 'TRES BIEN') return 'TB';
          if (str === 'B' || str === 'BIEN') return 'B';
          if (str === 'EFFORT' || str === 'EF' || str === 'À AMÉLIORER' || str === 'A AMELIORER') return 'Effort';
          const n = parseFloat(val);
          if (isNaN(n)) return null;
          if (n >= 70) return 'E';
          if (n >= 60) return 'TB';
          if (n >= 50) return 'B';
          return 'Effort';
        }

        // ── Helper: letter grade → display text ──
        function gradeDisplayText(grade) {
          if (!grade) return '';
          if (grade === 'E') return 'Excellents(E)';
          if (grade === 'TB') return 'Très Bien(TB)';
          if (grade === 'B') return 'Bien(B)';
          if (grade === 'Effort') return 'À améliorer';
          return grade;
        }

        // ── Helper: letter grade → CSS class ──
        function gradeCssClass(grade) {
          if (grade === 'E') return 'bul-e';
          if (grade === 'TB') return 'bul-tb';
          if (grade === 'B') return 'bul-b';
          if (grade === 'Effort') return 'bul-ef';
          return 'bul-nd';
        }

        // ── Load all trimestres for this student from Firebase ──
        const skills = bulletin.skills || bulletin.notes || {};
        const currentTrimester = normalizeTrimesterForBulletin(bulletin.trimester || bulletin.trimestre || '1') || '1';

        // La moyenne générale est réservée au bulletin annuel (BN), jamais aux bulletins trimestriels.
        const academicPage = document.getElementById('bulAcad');
        if (academicPage) academicPage.classList.toggle('annual-bulletin', currentTrimester === 'BN');

        // Try to load all 3 trimestres from Firebase
        const allTrimBulletins = { [currentTrimester]: bulletin };

        try {
          const branchLower = normalizeBranchForBulletin(bulletin.branch || student?.branch || student?.schoolBranch || selectedBranchConfig || 'maternelle');
          const clsKey = normalizeClassWithoutBranchSuffixForBulletin(className);
          const collectionCandidates = getBulletinCollectionCandidates(branchLower, clsKey);
          const studentId = (bulletin.studentId || student?.id || student?._id || '').toString();

          for (const collectionPath of collectionCandidates) {
            const snap = await database.ref(collectionPath).once('value');
            if (!snap.exists()) continue;

            snap.forEach(child => {
              const b = child.val();
              if (!b) return;

              const bStudentId = (b.studentId || '').toString();
              if (studentId && bStudentId !== studentId) return;

              const tri = normalizeTrimesterForBulletin(b.trimester || b.trimestre || '');
              if (!tri) return;

              const existing = allTrimBulletins[tri];
              if (!existing || getBulletinTimestamp(b) >= getBulletinTimestamp(existing)) {
                allTrimBulletins[tri] = b;
              }
            });
          }
        } catch(e) {
          console.warn('Could not load all trimestres:', e);
        }

        // ── Collect all subjects across all trimestres ──
        const SUBJECT_ORDER = [
          'Pre-mathématique',
          'Français',
          'Étude du milieu',
          'Français langage',
          'Art& Culture',
          'Activité Physique et Motrice'
        ];

        const allSubjects = new Set();
        // Add subjects in official order first
        SUBJECT_ORDER.forEach(s => allSubjects.add(s));
        // Then add any additional subjects from the bulletin data
        Object.values(allTrimBulletins).forEach(b => {
          const s = b.skills || b.notes || {};
          Object.keys(s).forEach(subj => {
            if (subj.toLowerCase() !== 'application') allSubjects.add(subj);
          });
        });

        // ── Build subjects table body ──
        if (elements.bulSubjectsBody) {
          let html = '';

          allSubjects.forEach(subject => {
            // Get TJ and EX for each trimester
            const getTJ = (tri) => {
              const b = allTrimBulletins[tri];
              if (!b) return null;
              const s = b.skills || b.notes || {};
              const subjectData = s[subject];
              if (!subjectData) return null;
              const val = typeof subjectData === 'object' ? subjectData.tj : subjectData;
              return toLetterGrade(val);
            };

            const getEX = (tri) => {
              const b = allTrimBulletins[tri];
              if (!b) return null;
              const s = b.skills || b.notes || {};
              const subjectData = s[subject];
              if (!subjectData) return null;
              const val = typeof subjectData === 'object' ? (subjectData.ex !== undefined ? subjectData.ex : subjectData.exam) : null;
              return toLetterGrade(val);
            };

            // Build cell HTML for a grade
            const makeCell = (grade) => {
              if (!grade) return `<div class="bul-cell"><span class="bul-nd">—</span></div>`;
              return `<div class="bul-cell"><span class="${gradeCssClass(grade)}">${gradeDisplayText(grade)}</span></div>`;
            };

            html += `
              <div class="bul-branch-row">
                <div class="bul-branch-name">${subject}</div>
                <div class="bul-branch-tri">
                  ${makeCell(getTJ('1'))}${makeCell(getEX('1'))}
                </div>
                <div class="bul-branch-tri">
                  ${makeCell(getTJ('2'))}${makeCell(getEX('2'))}
                </div>
                <div class="bul-branch-tri">
                  ${makeCell(getTJ('3'))}${makeCell(getEX('3'))}
                </div>
              </div>`;
          });

          elements.bulSubjectsBody.innerHTML = html;
          console.log('✅ bulSubjectsBody populated. Subject rows:', allSubjects.size);
        } else {
          console.error('❌ bulSubjectsBody element is null. Check #printArea structure in HTML.');
        }

        // ── Application row: calculate from all subjects for each trimester ──
        const calcApp = (tri) => {
          const b = allTrimBulletins[tri];
          if (!b) return null;
          const s = b.skills || b.notes || {};
          let tjSum = 0, tjCount = 0, exSum = 0, exCount = 0;
          Object.entries(s).forEach(([subj, data]) => {
            if (subj.toLowerCase() === 'application') return;
            if (typeof data === 'object' && data !== null) {
              const tj = parseFloat(data.tj);
              const ex = parseFloat(data.ex !== undefined ? data.ex : data.exam);
              if (!isNaN(tj)) { tjSum += tj; tjCount++; }
              if (!isNaN(ex)) { exSum += ex; exCount++; }
            }
          });
          // If already stored as letter grades, compute dominant grade
          let letterGrades = [];
          Object.entries(s).forEach(([subj, data]) => {
            if (subj.toLowerCase() === 'application') return;
            if (typeof data === 'object' && data !== null) {
              const g = toLetterGrade(data.tj);
              if (g) letterGrades.push(g);
            }
          });
          
          if (tjCount > 0) {
            return toLetterGrade(tjSum / tjCount);
          }
          if (letterGrades.length > 0) {
            // Return most common grade
            const freq = {};
            letterGrades.forEach(g => freq[g] = (freq[g] || 0) + 1);
            return Object.entries(freq).sort((a,b) => b[1]-a[1])[0][0];
          }
          // Check if applicationGrade stored directly
          return toLetterGrade(b.applicationGrade) || null;
        };

        const setAppCell = (elId, grade) => {
          const el = document.getElementById(elId);
          if (!el) return;
          if (grade) {
            el.innerHTML = `<span class="${gradeCssClass(grade)}" style="font-weight:900;">${gradeDisplayText(grade)}</span>`;
          } else {
            el.innerHTML = '<span class="bul-nd">—</span>';
          }
        };

        setAppCell('appT1', calcApp('1'));
        setAppCell('appT2', calcApp('2'));
        setAppCell('appT3', calcApp('3'));

        // ── Conduct page ──
        const CONDUCT_LABELS = [
          'Respect des enseignants et des camarades',
          'Politesse et bonnes manières',
          'Obéissance aux consignes',
          'Discipline en classe',
          'Ponctualité et assiduité',
          'Propreté et hygiène personnelle',
          'Participation aux activités',
          'Esprit de partage et de collaboration'
        ];

        const conductTable = document.getElementById('bulCondTable');
        const conductHead = document.getElementById('bulCondHead');
        const isAnnualConduct = `${bulletin.trimester || bulletin.trimestre || ''}`.toUpperCase() === 'BN';

        const normalizeConductValue = (raw) => {
          if (raw === null || raw === undefined || raw === '') return '';
          const value = raw.toString().trim().toUpperCase();
          if (['E','TB','B','EF'].includes(value)) return value;
          if (value === 'EFFORT' || value === 'À AMÉLIORER' || value === 'A AMELIORER') return 'EF';
          return value;
        };

        const renderConductCell = (raw) => {
          const grade = normalizeConductValue(raw);
          if (!grade) return '<span class="bul-nd">—</span>';
          const cssClass = grade === 'E' ? 'bul-e' : grade === 'TB' ? 'bul-tb' : grade === 'B' ? 'bul-b' : grade === 'EF' ? 'bul-ef' : 'bul-nd';
          const label = grade === 'E' ? 'Excellents(E)' : grade === 'TB' ? 'Très Bien(TB)' : grade === 'B' ? 'Bien(B)' : grade === 'EF' ? 'Effort' : grade;
          return `<span class="${cssClass}" style="font-weight:900;font-size:.9rem;">${label}</span>`;
        };

        if (conductHead) {
          conductHead.innerHTML = isAnnualConduct
            ? '<tr><th>Conduite de l\'enfant</th><th>T1</th><th>T2</th><th>T3</th></tr>'
            : '<tr><th>Conduite de l\'enfant</th><th>Note / Mention</th></tr>';
        }
        if (conductTable) {
          conductTable.classList.toggle('cond-tbl-annual', isAnnualConduct);
        }

        if (elements.bulCondBody) {
          let conductHtml = '';

          if (isAnnualConduct) {
            CONDUCT_LABELS.forEach((label, idx) => {
              const t1 = renderConductCell(allTrimBulletins['1']?.conduct?.['c'+idx] || allTrimBulletins['1']?.conduite?.['c'+idx]);
              const t2 = renderConductCell(allTrimBulletins['2']?.conduct?.['c'+idx] || allTrimBulletins['2']?.conduite?.['c'+idx]);
              const t3 = renderConductCell(allTrimBulletins['3']?.conduct?.['c'+idx] || allTrimBulletins['3']?.conduite?.['c'+idx]);
              conductHtml += `<tr><td>${label}</td><td class="text-center">${t1}</td><td class="text-center">${t2}</td><td class="text-center">${t3}</td></tr>`;
            });
          } else {
            const conduct = bulletin.conduct || bulletin.conduite || {};
            if (typeof conduct === 'object' && Object.keys(conduct).length > 0) {
              CONDUCT_LABELS.forEach((label, idx) => {
                const rawGrade = conduct['c' + idx] || conduct[idx] || '';
                conductHtml += `<tr><td>${label}</td><td style="text-align:center;">${renderConductCell(rawGrade)}</td></tr>`;
              });
            } else {
              CONDUCT_LABELS.forEach(label => {
                conductHtml += `<tr><td>${label}</td><td style="text-align:center;">—</td></tr>`;
              });
            }
          }

          elements.bulCondBody.innerHTML = conductHtml;
          console.log('✅ bulCondBody populated. Conduct rows:', CONDUCT_LABELS.length);
        } else {
          console.error('❌ bulCondBody element is null. Check #printArea structure in HTML.');
        }

        // ── Comment ──
        if (elements.bulCommentaire) {
          // Pour les bulletins annuels (BN), privilégier le commentaire du 3e trimestre
          const isAnnual = (currentTrimester === 'BN' || `${bulletin.trimester || bulletin.trimestre || ''}`.toUpperCase() === 'BN');
          if (isAnnual) {
            elements.bulCommentaire.textContent =
              (allTrimBulletins['3'] && (allTrimBulletins['3'].appreciation || allTrimBulletins['3'].commentaire || allTrimBulletins['3'].comment)) ||
              bulletin.appreciation || bulletin.commentaire || bulletin.comment || ' ';
          } else {
            elements.bulCommentaire.textContent = bulletin.appreciation || bulletin.commentaire || bulletin.comment || ' ';
          }
        }

        // ── General average and missing points alert ──
        if (elements.generalAverage) {
          const trimKeys = ['1', '2', '3'];
          const trimesterAverages = [];
          const missingPoints = [];
          const conductLabels = [
            'Respect des enseignants et des camarades',
            'Politesse et bonnes manières',
            'Obéissance aux consignes',
            'Discipline en classe',
            'Ponctualité et assiduité',
            'Propreté et hygiène personnelle',
            'Participation aux activités',
            'Esprit de partage et de collaboration'
          ];

          trimKeys.forEach((tri) => {
            const b = allTrimBulletins[tri];
            if (!b) {
              missingPoints.push(`Trimestre ${tri} manquant`);
              return;
            }

            const subjectData = b.skills || b.notes || {};
            let triTotal = 0;
            let triCount = 0;

            Object.entries(subjectData).forEach(([subj, data]) => {
              if (subj.toLowerCase() === 'application') return;
              if (typeof data !== 'object' || data === null) return;

              const tj = data.tj;
              const ex = data.ex !== undefined ? data.ex : data.exam;
              const hasTj = tj !== undefined && tj !== null && tj !== '' && !isNaN(parseFloat(tj));
              const hasEx = ex !== undefined && ex !== null && ex !== '' && !isNaN(parseFloat(ex));

              if (hasTj) {
                triTotal += parseFloat(tj);
                triCount++;
              } else {
                missingPoints.push(`T${tri} ${subj} TJ`);
              }

              if (hasEx) {
                triTotal += parseFloat(ex);
                triCount++;
              } else {
                missingPoints.push(`T${tri} ${subj} EX`);
              }
            });

            const conductData = b.conduct || b.conduite || {};
            if (!conductData || typeof conductData !== 'object' || !Object.keys(conductData).length) {
              missingPoints.push(`T${tri} conduite manquante`);
            } else {
              conductLabels.forEach((label, idx) => {
                const rawValue = conductData[`c${idx}`] ?? conductData[idx] ?? '';
                if (rawValue === null || rawValue === undefined || `${rawValue}`.toString().trim() === '') {
                  missingPoints.push(`T${tri} conduite : ${label}`);
                }
              });
            }

            if (triCount > 0) {
              trimesterAverages.push(triTotal / triCount);
            }
          });

          const annualAverage = trimesterAverages.length > 0
            ? (trimesterAverages.reduce((acc, value) => acc + value, 0) / trimesterAverages.length).toFixed(1) + '%'
            : '—';

          elements.generalAverage.textContent = annualAverage;

          const detailsEl = document.getElementById('generalAverageDetails');
          const missingAlert = document.getElementById('missingPointsAlert');
          if (detailsEl) {
            detailsEl.style.display = 'none';
            detailsEl.innerHTML = '';
          }

          if (missingAlert) {
            if (missingPoints.length > 0) {
              const teacherId = student?.teacherId || bulletin.teacherId || '';
              const buttonHtml = teacherId
                ? ' <button type="button" class="btn btn-sm btn-warning ms-2" id="alertTeacherMissingPointsBtn">Alerter l\'enseignant</button>'
                : '';

              showBulletinAlert(
                `<strong>${missingPoints.length}</strong> point(s) manquant(s) dans ce bulletin.${buttonHtml}`,
                'warning'
              );

              if (teacherId) {
                setTimeout(() => {
                  const btn = document.getElementById('alertTeacherMissingPointsBtn');
                  if (btn) {
                    btn.onclick = () => alertTeacherMissingPoints(
                      teacherId,
                      studentName,
                      missingPoints.length,
                      missingPoints,
                      branchName,
                      className
                    );
                  }
                }, 0);
              }
            } else {
              hideBulletinAlert();
            }
          }
        }
      }

      async function alertTeacherMissingPoints(teacherId, studentName, missingCount, missingPoints = [], branchName = '', className = '') {
        if (!teacherId) {
          showNotification('Impossible d\'alerter l\'enseignant : identifiant manquant.', 'warning');
          return;
        }

        try {
          const notificationRef = database.ref('notifications').push();
          const title = `Bulletin incomplet : ${studentName}`;
          const body = `Le bulletin de ${studentName} comporte ${missingCount} point(s) manquant(s).` +
            (missingPoints.length ? `\nPoints manquants:\n- ${missingPoints.join('\n- ')}` : '');

          await notificationRef.set({
            id: notificationRef.key,
            to: teacherId,
            teacherId,
            toRole: 'teacher',
            type: 'alert',
            branch: branchName || '',
            class: className || '',
            title,
            body,
            createdAt: Date.now(),
            read: false,
            from: {
              id: currentUser?.uid || '',
              name: currentUser?.email || 'Secrétariat'
            }
          });

          showNotification('Alerte envoyée à l\'enseignant.', 'success');
        } catch (error) {
          console.error('Erreur envoi alerte enseignant:', error);
          showNotification('Erreur lors de l\'envoi de l\'alerte.', 'danger');
        }
      }


      // Academic year is determined by the real enrollment date.
      // 09/09/2025-01/06/2026 => 2025-2026; 02/06/2026-25/07/2027 => 2026-2027; after 25/07/2027 => 2027-2028.
      function getAcademicYearForEnrollmentDate(dateValue) {
        const date = dateValue instanceof Date ? new Date(dateValue.getTime()) : new Date(dateValue || Date.now());
        if (Number.isNaN(date.getTime())) return '2026-2027';
        const ymd = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
        if (ymd < '2025-09-09') return '2024-2025';
        if (ymd <= '2026-06-01') return '2025-2026';
        if (ymd <= '2027-07-25') return '2026-2027';
        return '2027-2028';
      }

      async function submitSecretaryInscription() {
        const form = document.getElementById('inscriptionFormSecretary');
        if (!form.checkValidity()) {
          form.reportValidity();
          return;
        }

        const formData = {
          nomPrenom: document.getElementById('nomPrenomSec').value,
          dateNaissance: document.getElementById('dateNaissanceSec').value,
          ecoleProvenance: document.getElementById('ecoleProvenanceSec').value,
          sexe: document.querySelector('input[name="sexe"]:checked')?.value,
          section: document.querySelector('input[name="section"]:checked')?.value,
          niveau: document.querySelector('input[name="section"]:checked')?.value === 'MATERNELLE' ? document.getElementById('niveauMaternelleSec').value : document.getElementById('niveauPrimaireSec').value,
          sdmsCode: document.getElementById('sdmsCodeSec').value || null,
          branche: (document.querySelector('input[name="insBranchSection"]:checked')?.value) || document.querySelector('input[name="branche"]:checked')?.value,
          transport: document.querySelector('input[name="transport"]:checked')?.value,
          chefNomPrenom: document.getElementById('chefNomPrenomSec').value,
          chefTelephone: document.getElementById('chefTelephoneSec').value,
          chefPieceIdentite: document.getElementById('chefPieceIdentiteSec').value,
          conjointNomPrenom: document.getElementById('conjointNomPrenomSec').value || null,
          conjointTelephone: document.getElementById('conjointTelephoneSec').value || null,
          conjointPieceIdentite: document.getElementById('conjointPieceIdentiteSec').value || null,
          ville: document.getElementById('villeSec').value,
          secteur: document.getElementById('secteurSec').value,
          umurenge: document.getElementById('umurengeSec').value,
          akagari: document.getElementById('akagariSec').value,
          umudugudu: document.getElementById('umuduguduSec').value,
          codeUnique: generateStudentCodeSec(),
          dateInscription: new Date().toISOString(),
          timestamp: Date.now(),
          statut: 'En attente de validation',
          classe: document.getElementById('secretaryEnrollmentClass')?.value || '',
          anneeAcademique: getAcademicYearForEnrollmentDate(new Date()),
          source: 'secretary'
        };

        try {
          const inscriptionRef = database.ref('inscriptions-scolaires').push();

          const studentData = {
            name: formData.nomPrenom,
            class: formData.classe || formData.niveau,
            classes: formData.classe || formData.niveau || '',
            academicYear: formData.anneeAcademique,
            gender: formData.sexe === 'GARÇON' ? 'Masculin' : 'Féminin',
            dob: formData.dateNaissance,
            parent: formData.chefNomPrenom,
            phone: formData.chefTelephone,
            parentEmail: '',
            address: `${formData.ville}, ${formData.secteur}, ${formData.umurenge}, ${formData.akagari}, ${formData.umudugudu}`,
            dateAdded: new Date().toISOString(),
            status: 'Actif',
            teacherId: null,
            source: 'secretary'
          };
          // If a section id was chosen, store branch as that section id for clarity
          const chosenSection = document.querySelector('input[name="insBranchSection"]:checked')?.value;
          studentData.branch = formData.branche || '';
          studentData.section = chosenSection || formData.section || '';
          const createdStudentRef = database.ref('students').push();
          formData.studentId = createdStudentRef.key;
          const registrationUpdates = {};
          registrationUpdates[`students/${createdStudentRef.key}`] = studentData;
          registrationUpdates[`inscriptions-scolaires/${inscriptionRef.key}`] = formData;
          await database.ref().update(registrationUpdates);

          showNotification(`Inscription enregistrée et élève créé! Code: ${formData.codeUnique}`, 'success');
          document.getElementById('inscriptionFormSecretary').reset();
        } catch (error) {
          showNotification('Erreur: ' + error.message, 'danger');
        }
      }

      function generateStudentCodeSec() {
        return 'INS-' + Date.now();
      }

      // Upload de fichier pour les devoirs
      document.getElementById('assignmentForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('assignmentFile').files[0];
        let fileUrl = document.getElementById('assignmentFileUrl').value;

        if (file) {
          const storageRef = storage.ref('assignments/' + Date.now() + '_' + file.name);
          await storageRef.put(file);
          fileUrl = await storageRef.getDownloadURL();
        }

        const data = {
          title: document.getElementById('assignmentTitle').value,
          classes: document.getElementById('assignmentClass').value,
          subject: document.getElementById('assignmentSubject').value,
          description: document.getElementById('assignmentDesc').value,
          dueDate: document.getElementById('assignmentDueDate').value,
          fileUrl: fileUrl,
          academicYear: getActiveSecretarySchoolYear(),
          updatedAt: new Date().toISOString()
        };

        const id = document.getElementById('assignmentId').value;
        if (id) {
          await database.ref('assignments/' + id).update(data);
        } else {
          data.dateAdded = new Date().toISOString();
          data.createdBy = currentUser.email;
          const newRef = await database.ref('assignments').push(data);

          // Mirror to activites/devoirs for public site
          try {
            const classesName = data.classes;
            const branch = (classesData.find(c => c.name === classesName) || {}).branch || '';
            const activite = {
              titre: data.title,
              branche: branch,
              classe: classesName,
              date: data.dueDate || '',
              description: data.description || '',
              fichierUrl: data.fileUrl || ''
            };
            await database.ref('activites/devoirs').push(activite);
          } catch (mirrorErr) {
            console.warn('Mirror push failed:', mirrorErr);
          }
        }
        bootstrap.Modal.getInstance(document.getElementById('assignmentModal')).hide();
        showNotification('Devoir enregistré', 'success');
      });

      // Soumission formulaire Test
      document.getElementById('testForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('testFile').files[0];
        let fileUrl = '';
        
        if (file) {
          const storageRef = storage.ref('tests/' + Date.now() + '_' + file.name);
          await storageRef.put(file);
          fileUrl = await storageRef.getDownloadURL();
        }
        
        const data = {
          title: document.getElementById('testTitle').value,
          classes: document.getElementById('testClass').value,
          subject: document.getElementById('testSubject').value,
          description: document.getElementById('testDesc').value,
          date: document.getElementById('testDate').value,
          fileUrl: fileUrl,
          academicYear: getActiveSecretarySchoolYear(),
          createdAt: new Date().toISOString(),
          createdBy: currentUser.email
        };
        
        const id = document.getElementById('testId').value;
        if (id) {
          await database.ref('tests/' + id).update(data);
        } else {
          const newRef = await database.ref('tests').push(data);
          try {
            const classesName = data.classes;
            const branch = (classesData.find(c => c.name === classesName) || {}).branch || '';
            const activite = {
              titre: data.title,
              branche: branch,
              classe: classesName,
              date: data.date || '',
              description: data.description || '',
              fichierUrl: data.fileUrl || ''
            };
            await database.ref('activites/exercices').push(activite);
          } catch (mirrorErr) {
            console.warn('Mirror push failed:', mirrorErr);
          }
        }
        
        bootstrap.Modal.getInstance(document.getElementById('testModal')).hide();
        showNotification('Test enregistré', 'success');
        loadTests();
      });

      // Soumission formulaire Examen
      document.getElementById('examForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('examFile').files[0];
        let fileUrl = '';
        
        if (file) {
          const storageRef = storage.ref('exams/' + Date.now() + '_' + file.name);
          await storageRef.put(file);
          fileUrl = await storageRef.getDownloadURL();
        }
        
        const data = {
          title: document.getElementById('examTitle').value,
          classes: document.getElementById('examClass').value,
          subject: document.getElementById('examSubject').value,
          description: document.getElementById('examDesc').value,
          date: document.getElementById('examDate').value,
          room: document.getElementById('examRoom').value,
          duration: document.getElementById('examDuration').value,
          fileUrl: fileUrl,
          academicYear: getActiveSecretarySchoolYear(),
          createdAt: new Date().toISOString(),
          createdBy: currentUser.email
        };
        
        const id = document.getElementById('examId').value;
        if (id) {
          await database.ref('exams/' + id).update(data);
        } else {
          const newRef = await database.ref('exams').push(data);
          try {
            const classesName = data.classes;
            const branch = (classesData.find(c => c.name === classesName) || {}).branch || '';
            const activite = {
              titre: data.title,
              branche: branch,
              classe: classesName,
              date: data.date || '',
              description: data.description || '',
              fichierUrl: data.fileUrl || ''
            };
            await database.ref('activites/examens').push(activite);
          } catch (mirrorErr) {
            console.warn('Mirror push failed:', mirrorErr);
          }
        }
        
        bootstrap.Modal.getInstance(document.getElementById('examModal')).hide();
        showNotification('Examen enregistré', 'success');
        loadExams();
      });

      // Soumission formulaire Travaux de Vacances
      document.getElementById('vacationForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('vacationFile').files[0];
        let fileUrl = '';
        
        if (file) {
          const storageRef = storage.ref('vacationWorks/' + Date.now() + '_' + file.name);
          await storageRef.put(file);
          fileUrl = await storageRef.getDownloadURL();
        }
        
        const data = {
          title: document.getElementById('vacationTitle').value,
          classes: document.getElementById('vacationClass').value,
          subject: document.getElementById('vacationSubject').value,
          description: document.getElementById('vacationDesc').value,
          period: document.getElementById('vacationPeriod').value,
          deadline: document.getElementById('vacationDeadline').value,
          type: document.getElementById('vacationType').value,
          fileUrl: fileUrl,
          academicYear: getActiveSecretarySchoolYear(),
          createdAt: new Date().toISOString(),
          createdBy: currentUser.email
        };
        
        const id = document.getElementById('vacationId').value;
        if (id) {
          await database.ref('vacationWorks/' + id).update(data);
        } else {
          const newRef = await database.ref('vacationWorks').push(data);
          try {
            const classesName = data.classes;
            const branch = (classesData.find(c => c.name === classesName) || {}).branch || '';
            const activite = {
              titre: data.title,
              branche: branch,
              classe: classesName,
              date: data.deadline || data.period || '',
              description: data.description || '',
              fichierUrl: data.fileUrl || ''
            };
            await database.ref('activites/vacances').push(activite);
          } catch (mirrorErr) {
            console.warn('Mirror push failed:', mirrorErr);
          }
        }
        
        bootstrap.Modal.getInstance(document.getElementById('vacationModal')).hide();
        showNotification('Travail de vacances enregistré', 'success');
        loadVacationWorks();
      });

      // Upload pour les livres
      document.getElementById('bookForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('bookFile').files[0];
        const coverFile = document.getElementById('bookCoverFile').files[0];
        let fileUrl = '';
        let coverUrl = '';

        if (file) {
          const storageRef = storage.ref('books/' + Date.now() + '_' + file.name);
          await storageRef.put(file);
          fileUrl = await storageRef.getDownloadURL();
        }
        if (coverFile) {
          const coverRef = storage.ref('covers/' + Date.now() + '_' + coverFile.name);
          await coverRef.put(coverFile);
          coverUrl = await coverRef.getDownloadURL();
        }

        const data = {
          title: document.getElementById('bookTitle').value,
          author: document.getElementById('bookAuthor').value,
          category: document.getElementById('bookCategory').value,
          classes: document.getElementById('bookClass').value,
          description: document.getElementById('bookDescription').value,
          fileUrl: fileUrl,
          coverUrl: coverUrl,
          type: 'text',
          updatedAt: new Date().toISOString()
        };

        const id = document.getElementById('bookId').value;
        if (id) {
          await database.ref('books/' + id).update(data);
        } else {
          data.dateAdded = new Date().toISOString();
          data.createdBy = currentUser.email;
          await database.ref('books').push(data);
        }
        bootstrap.Modal.getInstance(document.getElementById('bookModal')).hide();
        showNotification('Livre enregistré', 'success');
      });

      // Upload pour livres audio
      document.getElementById('audioBookForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const file = document.getElementById('audioBookFile').files[0];
        const coverFile = document.getElementById('audioBookCoverFile').files[0];
        let fileUrl = '';
        let coverUrl = '';

        if (file) {
          const storageRef = storage.ref('audiobooks/' + Date.now() + '_' + file.name);
          await storageRef.put(file);
          fileUrl = await storageRef.getDownloadURL();
        }
        if (coverFile) {
          const coverRef = storage.ref('covers/' + Date.now() + '_' + coverFile.name);
          await coverRef.put(coverFile);
          coverUrl = await coverRef.getDownloadURL();
        }

        const data = {
          title: document.getElementById('audioBookTitle').value,
          author: document.getElementById('audioBookAuthor').value,
          category: document.getElementById('audioBookCategory').value,
          classes: document.getElementById('audioBookClass').value,
          duration: document.getElementById('audioBookDuration').value,
          description: document.getElementById('audioBookDescription').value,
          fileUrl: fileUrl,
          coverUrl: coverUrl,
          type: 'audio',
          updatedAt: new Date().toISOString()
        };

        const id = document.getElementById('audioBookId').value;
        if (id) {
          await database.ref('books/' + id).update(data);
        } else {
          data.dateAdded = new Date().toISOString();
          data.createdBy = currentUser.email;
          await database.ref('books').push(data);
        }
        bootstrap.Modal.getInstance(document.getElementById('audioBookModal')).hide();
        showNotification('Livre audio enregistré', 'success');
      });

      // Fonctions de filtre
      function getSecretaryStudentListBranchFilter() {
        const lockedBranch = typeof getSecretaryLockedBranch === 'function'
          ? getSecretaryLockedBranch()
          : secretaryNormalizeBranch(accountBranchConfig || '');
        if (lockedBranch) return secretaryNormalizeBranch(lockedBranch);

        const branchSelect = document.getElementById('branchFilter');
        if (branchSelect) return secretaryNormalizeBranch(branchSelect.value || '');
        return secretaryNormalizeBranch(selectedBranchConfig || '');
      }

      function getSecretaryStudentListSectionFilter() {
        const lockedSection = typeof getSecretaryLockedStudentSection === 'function'
          ? getSecretaryLockedStudentSection()
          : '';
        if (lockedSection) return lockedSection;
        const select = document.getElementById('studentSectionFilter');
        return secretaryNormalizeStudentSection(select?.value || '');
      }

      function normalizeSecretaryStudentSearchValue(value) {
        return String(value ?? '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[_-]+/g, ' ')
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();
      }

      function secretaryStudentMatchesSearch(student, searchTerm) {
        const query = normalizeSecretaryStudentSearchValue(searchTerm);
        if (!query) return true;

        const values = [];
        const addValues = value => {
          if (value === null || value === undefined) return;
          if (Array.isArray(value)) {
            value.forEach(addValues);
          } else if (typeof value === 'object') {
            Object.values(value).forEach(addValues);
          } else {
            values.push(String(value));
          }
        };
        addValues(student);

        const branch = secretaryStudentBranch(student);
        if (branch) values.push(branch, formatBranchLabel(branch));
        const section = secretarySectionForStudent(student);
        if (section) values.push(section);
        secretaryStudentClassReferences(student).forEach(reference => {
          values.push(reference.value);
          reference.records.forEach(record => {
            values.push(record.name, record.className, record.class, record.classe, record.level, record.section);
          });
        });

        const searchableText = normalizeSecretaryStudentSearchValue(values.filter(Boolean).join(' '));
        return query.split(/\s+/).every(token => searchableText.includes(token));
      }

      function filterStudents() {
        const searchTerm = document.getElementById('searchStudent').value;
        const classSelect = document.getElementById('classFilter');
        const classFilter = classSelect?.value || '';
        const selectedClassName = classSelect?.selectedOptions?.[0]?.dataset?.className || classFilter;
        const branchFilter = getSecretaryStudentListBranchFilter();
        const sectionFilter = getSecretaryStudentListSectionFilter();
        filteredStudents = studentsData.filter(s => {
          if (!secretaryStudentMatchesSearch(s, searchTerm)) return false;
          
          const studentBranch = secretaryStudentBranch(s);
          if (branchFilter && studentBranch !== branchFilter) return false;
          if (sectionFilter && secretarySectionForStudent(s) !== sectionFilter) return false;
          if (classFilter && !secretaryStudentMatchesClass(s, classFilter, branchFilter)) return false;
          return true;
        });

        // Ajouter à la liste de la classe les inscriptions enregistrées même si elles
        // n'ont pas encore créé de profil dans /students. Cela évite de perdre les élèves.
        if (classFilter && studentViewFilter !== 'promoted_n3' && Array.isArray(inscriptionsData)) {
          const normList = value => normalizeKey(String(value ?? '').trim());
          const selected = normList(selectedClassName);
          const seen = new Set(filteredStudents.map(s => normList(s.name || s.fullName || s.nomPrenom || s.nomComplet)).filter(Boolean));
          inscriptionsData.forEach(reg => {
            if (!reg) return;
            let regClass = '';
            try {
              regClass = typeof getInscriptionClassForSecretary === 'function'
                ? getInscriptionClassForSecretary(reg)
                : (reg.classe || reg.class || reg.className || reg.classAssigned || reg.niveau || '');
            } catch (_) {
              regClass = '';
            }
            if (!regClass) regClass = reg.regAssignedClass || reg.assignedClass || reg.classeAffectee || reg.classAssigned || reg.classAssignedName || reg.className || reg.class_name || reg.classe || reg.class || reg.classes || reg.studentClass || reg.currentClass || reg.niveau || reg.level || '';
            if (regClass && typeof regClass === 'object') regClass = regClass.name || regClass.className || regClass.class || regClass.classe || regClass.id || '';
            if (normList(regClass) !== selected) return;
            const regBranch = normalizeKey(
              (typeof getInscriptionBranchForSecretary === 'function'
                ? getInscriptionBranchForSecretary(reg)
                : (reg.branch || reg.branche || reg.branchName || reg.schoolBranch || '')) || ''
            );
            if (selectedBranchConfig && regBranch && regBranch !== selectedBranchConfig) return;
            if (branchFilter && regBranch && regBranch !== branchFilter) return;
            const regName = String(reg.nomPrenom || reg.name || reg.fullName || reg.studentName || reg.nomEnfant || '').trim();
            if (!regName) return;
            const nameKey = normList(regName);
            const reference = String(reg.reference || reg.codeUnique || reg.registrationReference || reg.id || '');
            const sameReference = filteredStudents.some(s => reference && reference === String(s.reference || s.codeUnique || s.registrationReference || s.id || ''));
            const sameNameStudent = filteredStudents.find(s => normList(s.name || s.fullName || s.nomPrenom || s.nomComplet) === nameKey);
            const regParent = reg.chefNomPrenom || reg.parentName || reg.parent || reg.regParentName || reg.headOfFamilyName || '';
            const regPhone = reg.chefTelephone || reg.parentPhone || reg.phone || reg.regParentPhone || reg.headOfFamilyPhone || '';
            if (sameReference || seen.has(nameKey)) {
              // Si le profil existe déjà, compléter ses champs vides avec l'inscription liée.
              if (sameNameStudent) {
                if (!sameNameStudent.parent && regParent) sameNameStudent.parent = regParent;
                if (!sameNameStudent.parentName && regParent) sameNameStudent.parentName = regParent;
                if (!sameNameStudent.phone && regPhone) sameNameStudent.phone = regPhone;
                if (!sameNameStudent.parentPhone && regPhone) sameNameStudent.parentPhone = regPhone;
                if (!sameNameStudent.gender && (reg.sexe || reg.gender || reg.sex || reg.regChildGender)) sameNameStudent.gender = reg.sexe || reg.gender || reg.sex || reg.regChildGender;
              }
              return;
            }
            const searchable = [regName, regParent, regPhone, regClass].join(' ').toLowerCase();
            if (searchTerm && !searchable.includes(searchTerm)) return;
            filteredStudents.push({
              id: '',
              _registrationOnly: true,
              name: regName,
              classes: [regClass],
              class: regClass,
              gender: reg.sexe || reg.gender || reg.sex || reg.regChildGender || '',
              parent: regParent,
              parentName: regParent,
              phone: regPhone,
              parentPhone: regPhone,
              teacherId: '',
              dateAdded: reg.dateInscription || reg.registrationDate || reg.createdDate || '',
              branch: reg.branch || reg.branche || reg.branchName || reg.schoolBranch || '',
              reference,
              _sourceRegistration: reg
            });
            seen.add(nameKey);
          });
        }
        renderStudents();
        updateDashboardCounters();
      }

      function populateClassFilter() {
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
      }

      function onStudentFilterBranchChange() {
        const classFilter = document.getElementById('classFilter');
        if (classFilter) classFilter.value = '';
        populateStudentSectionFilter();
        populateClassFilter();
        filterStudents();
        updateDashboardCounters();
      }

      function onStudentFilterSectionChange() {
        const classFilter = document.getElementById('classFilter');
        if (classFilter) classFilter.value = '';
        populateClassFilter();
        filterStudents();
        updateDashboardCounters();
      }

      function populateStudentSectionFilter() {
        const select = document.getElementById('studentSectionFilter');
        if (!select) return;

        const lockedSection = typeof getSecretaryLockedStudentSection === 'function'
          ? getSecretaryLockedStudentSection()
          : '';
        const previousValue = lockedSection || secretaryNormalizeStudentSection(select.value);
        const branch = getSecretaryStudentListBranchFilter();
        const classes = Array.isArray(classesData) ? classesData : [];
        const students = Array.isArray(studentsData) ? studentsData : [];
        const sections = new Set();
        if (lockedSection) sections.add(lockedSection);

        classes.forEach(record => {
          const recordBranch = secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || '');
          if (branch && recordBranch !== branch) return;
          const section = secretarySectionForClassRecord(record);
          if (section) sections.add(section);
        });
        students.forEach(student => {
          if (branch && secretaryStudentBranch(student) !== branch) return;
          const section = secretarySectionForStudent(student);
          if (section) sections.add(section);
        });

        const labels = { creche: 'Crèche', maternelle: 'Maternelle', primaire: 'Primaire' };
        const orderedSections = ['creche', 'maternelle', 'primaire'].filter(section => sections.has(section));
        select.innerHTML = '<option value="">Toutes les sections</option>' +
          orderedSections.map(section => `<option value="${section}">${labels[section]}</option>`).join('');
        select.style.display = lockedSection || orderedSections.length > 1 ? '' : 'none';
        select.disabled = !!lockedSection;
        select.value = lockedSection || (orderedSections.includes(previousValue) ? previousValue : '');
      }

      function populateBranchFilter() {
        const select = document.getElementById('branchFilter');
        if (!select) return;

        // Conserver la branche choisie pendant les rafraîchissements Firebase.
        const previousValue = normalizeKey(select.value || '');
        const branches = getAllKnownBranches();
        let options = '<option value="">Toutes les branches</option>';
        branches.forEach(b => options += `<option value="${b}">${formatBranchLabel(b)}</option>`);
        select.innerHTML = options;

        const lockedBranch = typeof getSecretaryLockedBranch === 'function'
          ? getSecretaryLockedBranch()
          : secretaryNormalizeBranch(accountBranchConfig || '');
        if (lockedBranch) {
          select.value = lockedBranch;
          select.disabled = true;
        } else {
          select.disabled = false;
          if (previousValue && branches.some(b => normalizeKey(b) === previousValue)) {
            const matching = branches.find(b => normalizeKey(b) === previousValue);
            select.value = matching;
          } else {
            select.value = '';
          }
        }
        populateStudentSectionFilter();
      }

      function filterTeachers() {
        const searchTerm = document.getElementById('searchTeacher').value.toLowerCase();
        filteredTeachers = teachersData.filter(t => {
          const matchesSearch = (t.name && t.name.toLowerCase().includes(searchTerm)) ||
                                (t.email && t.email.toLowerCase().includes(searchTerm)) ||
                                (t.phone && t.phone.includes(searchTerm));
          if (!matchesSearch) return false;
          if (selectedBranchConfig) {
            const teacherBranch = normalizeKey(t.branch || t.branche || t.branchName || t.schoolBranch);
            return teacherBranch === selectedBranchConfig;
          }
          return true;
        });
        renderTeachers();
      }

      function filterBooks() {
        const searchTerm = document.getElementById('searchBook').value.toLowerCase();
        const filterType = document.getElementById('bookFilter').value;
        filteredBooks = booksData.filter(b => {
          const matchSearch = (b.title && b.title.toLowerCase().includes(searchTerm)) ||
                              (b.author && b.author.toLowerCase().includes(searchTerm));
          if (!matchSearch) return false;
          if (filterType === 'text' && b.type !== 'text') return false;
          if (filterType === 'audio' && b.type !== 'audio') return false;
          if (filterType === 'available' && b.status !== 'Disponible') return false;
          if (selectedBranchConfig) {
            const bookBranch = normalizeKey(b.branch || b.branchConfig || b.dedicatedBranch || getBranchForClass(b.class || b.bookClass || b.audioBookClass));
            if (!bookBranch || bookBranch !== selectedBranchConfig) return false;
          }
          return true;
        });
        renderBooks();
      }

      function getBranchForClass(className) {
        const normalized = normalizeKey(className);
        if (!normalized) return '';
        const classRecords = (Array.isArray(allClassesData) && allClassesData.length) ? allClassesData : classesData;
        const matches = classRecords.filter(record =>
          [record.id,record.classId,record.name,record.className,record.class,record.classe]
            .some(value => value && normalizeKey(value) === normalized)
        );
        const branches = [...new Set(matches
          .map(record => secretaryNormalizeBranch(record.branch || record.branche || record.branchName || record.schoolBranch || ''))
          .filter(Boolean))];
        return branches.length === 1 ? branches[0] : '';
      }

      function getBranchForItem(item) {
        if (!item) return '';
        const branchField = normalizeKey(item.branch || item.branche || item.branchName || item.schoolBranch);
        if (branchField) return branchField;
        if (item.class) return getBranchForClass(item.class);
        if (item.classes) {
          const classes = Array.isArray(item.classes) ? item.classes : item.classes.toString().split(',').map(c => c.trim());
          for (const cls of classes) {
            const branch = getBranchForClass(cls);
            if (branch) return branch;
          }
        }
        if (item.bookClass) return getBranchForClass(item.bookClass);
        if (item.audioBookClass) return getBranchForClass(item.audioBookClass);
        return '';
      }

      function getAllKnownBranches() {
        return SECRETARY_BRANCHES.slice();
      }

      function formatBranchLabel(branch) {
        const key = normalizeKey(branch);
        if (!key) return '';
        if (key === 'gisozi') return 'Gisozi';
        if (key === 'kacyiru') return 'Kacyiru';
        if (key === 'kimisagara') return 'Kimisagara';
        return key.charAt(0).toUpperCase() + key.slice(1);
      }

      // Le compteur général ne dépend pas des filtres d'année ni de la complétude des anciennes fiches.
      function getSecretaryRealEnrolledStudents(branchFilter = getSecretaryStudentListBranchFilter()) {
        const allowedBranches = !accountCanViewAllStudents && typeof getSecretaryAllowedEnrollmentBranches === 'function'
          ? getSecretaryAllowedEnrollmentBranches()
          : [];
        const sourceStudents = accountCanViewAllStudents && Array.isArray(allStudentsData)
          ? allStudentsData
          : (Array.isArray(studentsData) ? studentsData : []);
        const targetBranch = secretaryNormalizeBranch(branchFilter || '');
        const targetSection = getSecretaryStudentListSectionFilter();
        const searchTerm = document.getElementById('searchStudent')?.value || '';

        return sourceStudents.filter(student => {
          if (!student) return false;

          const status = String(student.status || student.statut || '').trim().toLowerCase();
          if (['inactive', 'inactif', 'deleted', 'supprime', 'supprimé', 'archived', 'archive'].includes(status)) return false;

          const branch = typeof secretaryStudentBranch === 'function'
            ? secretaryStudentBranch(student)
            : secretaryNormalizeBranch(student.branch || student.branche || student.branchName || student.schoolBranch || '');
          if (targetBranch && branch !== targetBranch) return false;
          if (targetSection && secretarySectionForStudent(student) !== targetSection) return false;
          if (!secretaryStudentMatchesSearch(student, searchTerm)) return false;
          // Un élève sans branche ne doit pas être compté dans le total d'un compte limité.
          return !allowedBranches.length || (!!branch && allowedBranches.includes(branch));
        });
      }

      function getBranchMatchedCount(dataArray, accessor) {
        const normalizeBranch = value => typeof secretaryNormalizeBranch === 'function'
          ? secretaryNormalizeBranch(value || '')
          : normalizeKey(value || '');
        const selectedBranch = normalizeBranch(selectedBranchConfig || '');
        if (!selectedBranch) return Array.isArray(dataArray) ? dataArray.length : 0;
        return (Array.isArray(dataArray) ? dataArray : []).filter(item => {
          const branch = normalizeBranch(accessor(item));
          return !!branch && branch === selectedBranch;
        }).length;
      }

      function updateDashboardCounters() {
        // Employer la même normalisation que les filtres d'élèves (y compris les alias
        // historiques tels que « Kacyiru-Maternelle ») pour éviter que le compteur baisse
        // après la modification d'une fiche dont le nom de branche varie.
        const studentCount = typeof getSecretaryRealEnrolledStudents === 'function'
          ? getSecretaryRealEnrolledStudents().length
          : getBranchMatchedCount(studentsData, s =>
              typeof secretaryStudentBranch === 'function'
                ? secretaryStudentBranch(s)
                : (s.branch || s.branche || s.branchName || s.schoolBranch));
        const teacherCount = getBranchMatchedCount(teachersData, t => t.branch || t.branche || t.branchName || t.schoolBranch);
        const bookCount = getBranchMatchedCount(booksData, b => getBranchForItem(b));
        const assignmentCount = getBranchMatchedCount(assignmentsData, a => getBranchForItem(a));
        const inscriptionCount = getBranchMatchedCount(inscriptionsData, i => i.branch || i.branche || i.branchName || i.schoolBranch);

        const statsStudentsEl = document.getElementById('statsStudents');
        if (statsStudentsEl) statsStudentsEl.innerText = studentCount;
        const homeStudentsEl = document.getElementById('homeStatsStudents');
        if (homeStudentsEl) homeStudentsEl.innerText = studentCount;

        const statsTeachersEl = document.getElementById('statsTeachers');
        if (statsTeachersEl) statsTeachersEl.innerText = teacherCount;
        const homeTeachersEl = document.getElementById('homeStatsTeachers');
        if (homeTeachersEl) homeTeachersEl.innerText = teacherCount;

        const statsBooksEl = document.getElementById('statsBooks');
        if (statsBooksEl) statsBooksEl.innerText = bookCount;
        const homeBooksEl = document.getElementById('homeStatsBooks');
        if (homeBooksEl) homeBooksEl.innerText = bookCount;

        const statsAssignmentsEl = document.getElementById('statsAssignments');
        if (statsAssignmentsEl) statsAssignmentsEl.innerText = assignmentCount;
        const homeAssignmentsEl = document.getElementById('homeStatsAssignments');
        if (homeAssignmentsEl) homeAssignmentsEl.innerText = assignmentCount;

        const statsInscriptionsEl = document.getElementById('statsInscriptions');
        if (statsInscriptionsEl) statsInscriptionsEl.innerText = inscriptionCount;
        const homeInscriptionsEl = document.getElementById('homeStatsInscriptions');
        if (homeInscriptionsEl) homeInscriptionsEl.innerText = inscriptionCount;
      }

      function populateBranchConfigOptions() {
        const select = document.getElementById('profileBranchConfig');
        if (!select) return;
        const branches = getAllKnownBranches();
        let options = '<option value="">Toutes les branches</option>';
        branches.forEach(branch => {
          options += `<option value="${branch}">${formatBranchLabel(branch)}</option>`;
        });
        select.innerHTML = options;
        select.value = normalizeKey(accountBranchConfig || selectedBranchConfig || '');
        if (accountBranchConfig) select.disabled = true;
      }

      function applyBranchConfig() {
        // Debounce: coalesce rapid successive calls (e.g. from multiple Firebase listeners)
        clearTimeout(_applyBranchConfigTimer);
        _applyBranchConfigTimer = setTimeout(_doApplyBranchConfig, 80);
      }

      function _doApplyBranchConfig() {
        if (accountBranchConfig) selectedBranchConfig = accountBranchConfig;
        enforceSecretaryBranchLock();
        if (document.getElementById('profileBranchConfig')) {
          populateBranchConfigOptions();
        }
        if (document.getElementById('branchFilter')) {
          populateBranchFilter();
          // Seule la branche liée au compte lui-même est imposée.
          // Une préférence locale/ancien filtre ne doit pas cacher les autres élèves.
          if (accountBranchConfig) {
            document.getElementById('branchFilter').value = accountBranchConfig;
          } else {
            document.getElementById('branchFilter').value = '';
          }
        }
        if (document.getElementById('classFilter') && !accountBranchConfig) {
          document.getElementById('classFilter').value = '';
        }
        // Reconstruire le s?lecteur apr?s avoir fix? la branche de ce compte.
        if (document.getElementById('classFilter')) populateClassFilter();
        filterStudents();
        filterTeachers();
        if (document.getElementById('classesList')) {
          populateClassesList();
        }
        if (document.getElementById('academicManagementClassesList')) {
          renderAcademicManagementClasses();
        }
        filterBooks();
        populateEnrolledBranchFilter();
        renderEnrolledStudents();
        updateDashboardCounters();
      }

      function setBranchConfig(branch) {
        selectedBranchConfig = normalizeKey(branch);
        localStorage.setItem(branchConfigStorageKey, selectedBranchConfig);
        applyBranchConfig();
      }





      // Ouverture des modals
      function openAddStudentModal() {
        document.getElementById('studentForm').reset();
        document.getElementById('studentId').value = '';
        const studentBranchSelect = document.getElementById('studentBranch');
        if (studentBranchSelect) studentBranchSelect.value = getSecretaryLockedBranch() || '';
        populateStudentClassesSelect();
        populateTeacherSelects();
        const modal = new bootstrap.Modal(document.getElementById('studentModal'));
        modal.show();
      }

      function openAddTeacherModal() {
        document.getElementById('teacherForm').reset();
        document.getElementById('teacherId').value = '';
        const modal = new bootstrap.Modal(document.getElementById('teacherModal'));
        modal.show();
      }

      function openAddAssignmentModal() {
        document.getElementById('assignmentForm').reset();
        document.getElementById('assignmentId').value = '';
        document.getElementById('assignmentFileUrl').value = '';
        const modal = new bootstrap.Modal(document.getElementById('assignmentModal'));
        modal.show();
      }

      function editAssignment(id) {
        const assignment = assignmentsData.find(a => a.id === id);
        if (!assignment) return;
        
        document.getElementById('assignmentId').value = id;
        document.getElementById('assignmentTitle').value = assignment.title;
        document.getElementById('assignmentDesc').value = assignment.description || '';
        document.getElementById('assignmentClass').value = assignment.classes;
        document.getElementById('assignmentSubject').value = assignment.subject;
        document.getElementById('assignmentDueDate').value = assignment.dueDate || '';
        document.getElementById('assignmentFileUrl').value = assignment.fileUrl || '';
        
        const modal = new bootstrap.Modal(document.getElementById('assignmentModal'));
        modal.show();
      }

      function deleteAssignment(id) {
        if (!confirm('Êtes-vous sûr de vouloir supprimer ce devoir?')) return;
        const ref = database.ref('assignments/' + id);
        ref.remove().then(() => {
          assignmentsData = assignmentsData.filter(a => a.id !== id);
          renderAssignments();
          showNotification('Devoir supprimé', 'success');
        }).catch(err => {
          console.error('Erreur:', err);
          showNotification('Erreur lors de la suppression', 'danger');
        });
      }

      function openAddTestModal() {
        document.getElementById('testForm').reset();
        document.getElementById('testId').value = '';
        populateClassSelect('testClass');
        const modal = new bootstrap.Modal(document.getElementById('testModal'));
        modal.show();
      }

      function openAddExamModal() {
        document.getElementById('examForm').reset();
        document.getElementById('examId').value = '';
        populateClassSelect('examClass');
        const modal = new bootstrap.Modal(document.getElementById('examModal'));
        modal.show();
      }

      function openAddVacationWorkModal() {
        document.getElementById('vacationForm').reset();
        document.getElementById('vacationId').value = '';
        populateClassSelect('vacationClass');
        const modal = new bootstrap.Modal(document.getElementById('vacationModal'));
        modal.show();
      }

      function editTest(id) {
        const test = testsData.find(t => t.id === id);
        if (!test) return;
        document.getElementById('testId').value = test.id;
        document.getElementById('testTitle').value = test.title || '';
        document.getElementById('testClass').value = test.classes || '';
        document.getElementById('testSubject').value = test.subject || '';
        document.getElementById('testDate').value = test.date ? new Date(test.date).toISOString().slice(0, 16) : '';
        document.getElementById('testDesc').value = test.description || '';
        const modal = new bootstrap.Modal(document.getElementById('testModal'));
        modal.show();
      }

      function editExam(id) {
        const exam = examsData.find(e => e.id === id);
        if (!exam) return;
        document.getElementById('examId').value = exam.id;
        document.getElementById('examTitle').value = exam.title || '';
        document.getElementById('examClass').value = exam.classes || '';
        document.getElementById('examSubject').value = exam.subject || '';
        document.getElementById('examDate').value = exam.date ? new Date(exam.date).toISOString().slice(0, 16) : '';
        document.getElementById('examRoom').value = exam.room || '';
        document.getElementById('examDuration').value = exam.duration || '';
        document.getElementById('examDesc').value = exam.description || '';
        const modal = new bootstrap.Modal(document.getElementById('examModal'));
        modal.show();
      }

      function editVacationWork(id) {
        const work = vacationWorksData.find(v => v.id === id);
        if (!work) return;
        document.getElementById('vacationId').value = work.id;
        document.getElementById('vacationTitle').value = work.title || '';
        document.getElementById('vacationClass').value = work.classes || '';
        document.getElementById('vacationSubject').value = work.subject || '';
        document.getElementById('vacationPeriod').value = work.period || '';
        document.getElementById('vacationDeadline').value = work.deadline || '';
        document.getElementById('vacationType').value = work.type || '';
        document.getElementById('vacationDesc').value = work.description || '';
        const modal = new bootstrap.Modal(document.getElementById('vacationModal'));
        modal.show();
      }

      function deleteTest(id) {
        if (!confirm('Supprimer ce test ?')) return;
        database.ref('tests/' + id).remove().then(() => {
          showNotification('Test supprimé', 'success');
        });
      }

      function deleteExam(id) {
        if (!confirm('Supprimer cet examen ?')) return;
        database.ref('exams/' + id).remove().then(() => {
          showNotification('Examen supprimé', 'success');
        });
      }

      function deleteVacationWork(id) {
        if (!confirm('Supprimer ce travail de vacances ?')) return;
        database.ref('vacationWorks/' + id).remove().then(() => {
          showNotification('Travail de vacances supprimé', 'success');
        });
      }

      function openAddBookModal() {
        document.getElementById('bookForm').reset();
        document.getElementById('bookId').value = '';
        const modal = new bootstrap.Modal(document.getElementById('bookModal'));
        modal.show();
      }

      function openAddAudioBookModal() {
        document.getElementById('audioBookForm').reset();
        document.getElementById('audioBookId').value = '';
        const modal = new bootstrap.Modal(document.getElementById('audioBookModal'));
        modal.show();
      }

      function editStudent(id) {
        const student = studentsData.find(s => s.id === id);
        if (!student) return;
        populateStudentClassesSelect();
        populateTeacherSelects();
        const fallbackName = `${(student.firstName || student.prenom || '').toString().trim()} ${(student.lastName || student.nom || '').toString().trim()}`.trim();
        document.getElementById('studentId').value = student.id;
        document.getElementById('studentName').value = student.name || fallbackName || '';
        document.getElementById('studentBranch').value = getSecretaryLockedBranch() || student.branch || '';
        document.getElementById('studentClasses').value = Array.isArray(student.classes) ? (student.classes[0] || '') : (student.classes || student.class || student.classe || '');
        populateTeacherSelects();
        document.getElementById('studentGender').value = student.gender || '';
        document.getElementById('studentDob').value = student.dob || '';
        document.getElementById('studentParent').value = student.parent || '';
        document.getElementById('studentPhone').value = student.phone || '';
        document.getElementById('studentEmail').value = student.parentEmail || '';
        document.getElementById('studentTeacher').value = student.teacherId || '';
        const modal = new bootstrap.Modal(document.getElementById('studentModal'));
        modal.show();
      }

      document.getElementById('studentForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('studentId').value;
        const fullName = (document.getElementById('studentName').value || '').trim();
        if (!fullName) {
          showNotification('Le nom complet de l\'eleve est requis.', 'warning');
          return;
        }

        const nameParts = fullName.split(/\s+/).filter(Boolean);
        const firstName = nameParts[0] || '';
        const lastName = nameParts.slice(1).join(' ');

        const selectedClassName = document.getElementById('studentClasses').value;
        if (!selectedClassName) {
          showNotification('Veuillez sélectionner une classe dans la liste déroulante', 'warning');
          return;
        }
        const selectedBranchName = secretaryNormalizeBranch(
          getSecretaryLockedBranch() || document.getElementById('studentBranch').value || ''
        );
        const selectedClass = classesData.find(c =>
          String(c.name || c.className || c.class || c.classe || '').trim().toUpperCase() === selectedClassName.trim().toUpperCase() &&
          (!selectedBranchName || secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || '') === selectedBranchName)
        );
        if (!selectedClass) {
          showNotification("La classe sélectionnée n’existe pas dans /classes. Veuillez créer la classe dans Gestion Académique.", 'danger');
          return;
        }
        const studentBeforeSave = id ? studentsData.find(student => String(student.id) === String(id)) : null;
        const previousClassNames = new Set(
          [studentBeforeSave?.classes, studentBeforeSave?.class, studentBeforeSave?.classe, studentBeforeSave?.className, studentBeforeSave?.class_name]
            .flatMap(value => Array.isArray(value) ? value : String(value || '').split(','))
            .map(value => normalizeKey(value))
            .filter(Boolean)
        );
        const newClassName = String(selectedClass.name || selectedClass.className || selectedClass.class || selectedClass.classe || selectedClassName).trim();
        const classLevel = selectedClass.level || selectedClass.niveau || '';
        const currentActiveYear = getActiveSecretarySchoolYear();
        const data = {
          name: fullName,
          firstName: firstName,
          lastName: lastName,
          prenom: firstName,
          nom: lastName,
          branch: getSecretaryLockedBranch() || selectedClass.branch || selectedClass.branche || document.getElementById('studentBranch').value,
          branche: getSecretaryLockedBranch() || selectedClass.branch || selectedClass.branche || document.getElementById('studentBranch').value,
          branchName: getSecretaryLockedBranch() || selectedClass.branch || selectedClass.branche || document.getElementById('studentBranch').value,
          schoolBranch: getSecretaryLockedBranch() || selectedClass.branch || selectedClass.branche || document.getElementById('studentBranch').value,
          classes: newClassName,
          class: newClassName,
          classe: newClassName,
          className: newClassName,
          class_name: newClassName,
          classroom: newClassName,
          classAssigned: newClassName,
          assignedClass: newClassName,
          assignedClasses: [newClassName],
          classeAffectee: newClassName,
          classeAffectée: newClassName,
          classeDemandee: newClassName,
          classId: selectedClass.id || selectedClass.classId || newClassName,
          classID: selectedClass.id || selectedClass.classId || newClassName,
          classeId: selectedClass.id || selectedClass.classId || newClassName,
          classeID: selectedClass.id || selectedClass.classId || newClassName,
          level: classLevel,
          niveau: classLevel,
          classLevel,
          academicYear: currentActiveYear,
          anneeAcademique: currentActiveYear,
          schoolYear: currentActiveYear,
          year: currentActiveYear,
          gender: document.getElementById('studentGender').value,
          dob: document.getElementById('studentDob').value,
          parent: document.getElementById('studentParent').value,
          phone: document.getElementById('studentPhone').value,
          parentEmail: document.getElementById('studentEmail').value,
          teacherId: document.getElementById('studentTeacher').value || null,
          updatedAt: new Date().toISOString()
        };

        try {
          if (id) {
            // Écrire la fiche élève et les inscriptions actives liées dans une seule opération
            // afin d'éviter qu'une classe affichée soit différente de celle réellement enregistrée.
            const updates = {};
            Object.keys(data).forEach(key => {
              updates['students/' + id + '/' + key] = data[key];
            });
            updates['students/' + id + '/classes'] = [newClassName];
            updates['students/' + id + '/assignedClasses'] = [newClassName];
            ['class', 'classe', 'className', 'class_name', 'classroom', 'classAssigned', 'assignedClass', 'classeAffectee', 'classeDemandee'].forEach(key => {
              updates['students/' + id + '/' + key] = newClassName;
            });
            const canonicalClassId = selectedClass.id || selectedClass.classId || newClassName;
            ['classId', 'classID', 'classeId', 'classeID'].forEach(key => {
              updates['students/' + id + '/' + key] = canonicalClassId;
            });
            ['branch', 'branche', 'branchName', 'schoolBranch'].forEach(key => {
              updates['students/' + id + '/' + key] = data.branch;
            });

            const activeYear = String(typeof getActiveSecretarySchoolYear === 'function' ? getActiveSecretarySchoolYear() : '').trim();
            const activeYearKey = typeof normalizeSecretarySchoolYear === 'function' ? normalizeSecretarySchoolYear(activeYear) : activeYear;
            const enrollmentSnapshot = await database.ref('inscriptions-scolaires').once('value');
            const linkedEnrollments = [];
            enrollmentSnapshot.forEach(child => {
              const enrollment = child.val() || {};
              const linkedId = String(enrollment.studentId || enrollment.studentUid || enrollment.student_id || enrollment.eleveId || enrollment.eleve_id || '').trim();
              if (linkedId !== String(id)) return;
              const enrollmentYear = String(enrollment.academicYear || enrollment.schoolYear || enrollment.anneeScolaire || enrollment.anneeAcademique || enrollment.year || enrollment.annee || '').trim();
              const enrollmentYearKey = typeof normalizeSecretarySchoolYear === 'function' ? normalizeSecretarySchoolYear(enrollmentYear) : enrollmentYear;
              linkedEnrollments.push({ key: child.key, enrollment, yearKey: enrollmentYearKey });
            });
            // Priorité aux inscriptions explicitement de l'année active.
            // Une inscription sans année n'est mise à jour que si elle est l'unique
            // enregistrement lié et qu'aucune inscription datée n'existe : protection de l'historique.
            const activeEnrollments = linkedEnrollments.filter(item => item.yearKey && item.yearKey === activeYearKey);
            const datedEnrollments = linkedEnrollments.filter(item => item.yearKey);
            const legacyEnrollments = linkedEnrollments.filter(item => !item.yearKey);
            const enrollmentTargets = activeEnrollments.length
              ? activeEnrollments
              : (!datedEnrollments.length && legacyEnrollments.length === 1 ? legacyEnrollments : []);
            if (!enrollmentTargets.length && linkedEnrollments.length) {
              console.warn('Classe de la fiche élève mise à jour; aucune inscription n’a été modifiée car la période est ambiguë.', {
                studentId: id, activeYear: activeYearKey, linkedEnrollments: linkedEnrollments.map(item => ({ id: item.key, year: item.yearKey || 'sans année' }))
              });
            }
            enrollmentTargets.forEach(item => {
              const base = 'inscriptions-scolaires/' + item.key + '/';
              ['class', 'classe', 'classes', 'className', 'class_name', 'classroom', 'classAssigned', 'assignedClass', 'classeAffectee', 'classeDemandee'].forEach(key => {
                updates[base + key] = key === 'classes' ? [newClassName] : newClassName;
              });
              updates[base + 'assignedClasses'] = [newClassName];
              const canonicalClassId = selectedClass.id || selectedClass.classId || newClassName;
              ['classId', 'classID', 'classeId', 'classeID'].forEach(key => { updates[base + key] = canonicalClassId; });
              ['branch', 'branche', 'branchName', 'schoolBranch'].forEach(key => { updates[base + key] = data.branch; });
              ['level', 'niveau', 'classLevel'].forEach(key => { updates[base + key] = classLevel; });
              updates[base + 'updatedAt'] = data.updatedAt;
            });

            await database.ref().update(updates);

            const student = studentsData.find(item => String(item.id) === String(id));
            if (student) Object.assign(student, data, { classes: [newClassName], class: newClassName, classe: newClassName, className: newClassName, class_name: newClassName });
            const classFilter = document.getElementById('classFilter');
            if (classFilter && previousClassNames.has(normalizeKey(classFilter.value))) {
              populateClassFilter();
              classFilter.value = newClassName;
            }
            filteredStudents = [...studentsData];
            filterStudents();
            // Rafraîchir les deux compteurs immédiatement après l'enregistrement,
            // sans attendre le prochain cycle des écouteurs Firebase.
            updateDashboardCounters();
          } else {
            data.classes = [newClassName];
            data.dateAdded = new Date().toISOString();
            const newStudentRef = database.ref('students').push();
            await newStudentRef.set(data);
          }

          bootstrap.Modal.getInstance(document.getElementById('studentModal'))?.hide();
          showNotification('Élève enregistré. La classe et les inscriptions liées ont été synchronisées.', 'success');
        } catch (error) {
          console.error('Erreur enregistrement/synchronisation de l’élève:', error);
          showNotification('Échec de l’enregistrement : aucune confirmation de mise à jour n’a été donnée. Vérifiez la connexion et les droits Firebase, puis réessayez. ' + (error?.message || ''), 'danger');
        }
      });

      function generateTeacherAttendanceCode() {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const bytes = new Uint8Array(8);
        if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
        else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        return 'EFS-' + Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
      }
      function editTeacher(id) {
        const teacher = teachersData.find(t => t.uid === id || t.id === id);
        if (!teacher) return;
        document.getElementById('teacherId').value = teacher.uid || teacher.id;
        document.getElementById('teacherName').value = teacher.name || '';
        document.getElementById('teacherEmail').value = teacher.email || '';
        document.getElementById('teacherCode').value = teacher.teacherCode || teacher.codeEnseignant || '';
        document.getElementById('teacherPhone').value = teacher.phone || '';
        document.getElementById('teacherSubject').value = teacher.subject || '';
        // set multi-select values
        const select = document.getElementById('teacherClasses');
        if (select) {
          const vals = teacher.classes ? (Array.isArray(teacher.classes) ? teacher.classes : (''+teacher.classes).split(',').map(s=>s.trim())) : [];
          Array.from(select.options).forEach(opt => {
            opt.selected = vals.includes(opt.value);
          });
        }
        document.getElementById('teacherBranch').value = teacher.branch || '';
        document.getElementById('teacherStatus').value = teacher.status || 'active';
        const modal = new bootstrap.Modal(document.getElementById('teacherModal'));
        modal.show();
      }

      document.getElementById('teacherForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('teacherId').value;
        let teacherCode = (document.getElementById('teacherCode').value || '').trim().toUpperCase();
        if (!teacherCode) teacherCode = generateTeacherAttendanceCode();
        const duplicateCode = (teachersData || []).find(t => String(t.teacherCode || t.codeEnseignant || '').trim().toUpperCase() === teacherCode && String(t.uid || t.id || '') !== String(id || ''));
        if (duplicateCode) {
          showNotification('This attendance code is already assigned to another teacher. Choose a different code.', 'warning');
          document.getElementById('teacherCode').focus();
          return;
        }
        document.getElementById('teacherCode').value = teacherCode;
        const branch = getSecretaryLockedBranch() || document.getElementById('teacherBranch').value;
        if (!branch) {
          showNotification("Veuillez sélectionner une branche pour l’enseignant.", 'warning');
          return;
        }
        const selected = Array.from(document.getElementById('teacherClasses').selectedOptions).map(o => o.value).filter(Boolean);
        if (!selected.length) {
          showNotification('Veuillez sélectionner au moins une classe dans la liste déroulante.', 'warning');
          return;
        }
        const validClasses = selected.filter(clsName => classesData.some(c => (c.name||'').toString().toUpperCase() === clsName.toString().toUpperCase()));
        if (validClasses.length !== selected.length) {
          showNotification('Une ou plusieurs classes sélectionnées sont invalides. Veuillez utiliser uniquement des classes existantes de /classes.', 'danger');
          return;
        }
        const classLevels = [...new Set(classesData
          .filter(c => validClasses.includes(c.name))
          .map(c => c.level || ''))];

        const teacherData = {
          name: document.getElementById('teacherName').value,
          email: document.getElementById('teacherEmail').value,
          phone: document.getElementById('teacherPhone').value,
          teacherCode: teacherCode,
          subject: document.getElementById('teacherSubject').value,
          branch: (branch || '').toString().trim().toLowerCase(),
          classes: validClasses,
          level: classLevels.join(', '),
          role: 'teacher',
          status: document.getElementById('teacherStatus').value,
          updatedAt: new Date().toISOString()
        };

        if (id) {
          // Update existing teacher in users/{uid} and keep /teachers in sync
          database.ref('users/' + id).update(teacherData);
          database.ref('teachers/' + id).update(teacherData);
        } else {
          // Create new teacher record in both /users and /teachers
          teacherData.dateAdded = new Date().toISOString();
          const newTeacherRef = database.ref('users').push();
          teacherData.uid = newTeacherRef.key;
          newTeacherRef.set(teacherData);
          database.ref('teachers/' + newTeacherRef.key).set(teacherData);
        }

        bootstrap.Modal.getInstance(document.getElementById('teacherModal')).hide();
        showNotification('Teacher saved. Attendance code: ' + teacherCode + ' - give it directly to that teacher.', 'success');
      });

      function deleteStudent(id) {
        if (!confirm('Supprimer cet élève ? Il sera placé dans la Corbeille.')) return;
        const st=studentsData.find(x=>x.id===id)||{};
        moveToSecretaryTrash('students',id,{source:'students',reason:'Suppression d’un élève',label:st.name||id})
          .then(()=>{showNotification('Élève placé dans la Corbeille.','success');loadStudents(currentUser?.uid);})
          .catch(e=>showNotification('Erreur : '+e.message,'danger'));
      }

      function deleteTeacher(id) {
        if (confirm('Supprimer cet enseignant ?')) {
          database.ref('users/' + id).remove();
          database.ref('teachers/' + id).remove();
        }
      }

      // ========== FONCTIONS D'IMPORTATION D'ÉLÈVES (avec conversion forcée en string) ==========

      // Compatibilité avec les anciennes versions du formulaire d'importation.
      // Cette remise à zéro est volontairement défensive : aucun état de conflit
      // n'est actuellement utilisé par l'import Excel/Word.
      function resetImportConflictState() {
        const preview = document.getElementById('importPreviewContainer');
        if (preview) preview.querySelectorAll('.import-conflict, .conflict-warning, [data-import-conflict]').forEach(el => {
          el.classList.remove('import-conflict', 'conflict-warning');
          el.removeAttribute('data-import-conflict');
        });
        const confirm = document.getElementById('confirmImportBtn');
        if (confirm) confirm.disabled = true;
      }
      window.resetImportConflictState = resetImportConflictState;

      function openImportFileModal() {
        document.getElementById('importFileInput').value = '';
        document.getElementById('importFileInfo').textContent = 'Aucun fichier sélectionné';
        document.getElementById('importPreviewContainer').style.display = 'none';
        document.getElementById('confirmImportBtn').disabled = true;
        const importBranchSelect = document.getElementById('importBranchSelect');
        if (importBranchSelect) importBranchSelect.value = '';
        populateImportClassSelect();
        populateImportAcademicYearSelect();
        importedStudentsData = [];
        filteredImportedStudents = [];
        const modal = new bootstrap.Modal(document.getElementById('importFileModal'));
        modal.show();
      }

      function populateImportAcademicYearSelect() {
        const yearSelect = document.getElementById('importAcademicYearSelect');
        if (!yearSelect) return;
        
        const currentYear = new Date().getFullYear();
        let options = '<option value="">-- Choisir une année académique --</option>';
        
        // Générer les années académiques (currentYear-1 à currentYear+4)
        for (let i = -1; i <= 4; i++) {
          const year = currentYear + i;
          const nextYear = year + 1;
          const yearLabel = `${year}-${nextYear}`;
          options += `<option value="${yearLabel}">${yearLabel}</option>`;
        }
        
        yearSelect.innerHTML = options;
        // Pré-sélectionner l'année en cours
        const currentYearLabel = `${currentYear}-${currentYear + 1}`;
        yearSelect.value = currentYearLabel;
      }

      function secretaryNormalizeBranch(value){
        let b=(value||'').toString().trim().toLowerCase().replace(/[\s-]+/g,'_');
        // Accept canonical keys and full branch labels saved by enrollment forms.
        if(b.includes('kacyiru')) return 'kacyiru';
        if(b.includes('kimisagara')) return 'kimisagara';
        if(b.includes('gisozi')) return 'gisozi';
        if(b==='gisozi_maternelle'||b==='gisozi_primaire') return 'gisozi';
        return b;
      }
      function getSecretaryClassBranch(c){return secretaryNormalizeBranch(c?.branch||c?.branche||c?.branchName||'');}
      function getSecretaryStudentClass(st){const v=st?.assignedClass||st?.classAssigned||st?.regAssignedClass||st?.classeAffectee||st?.classeAffectée||st?.classAssignedName||st?.currentClassName||st?.studentClassName||st?.class||st?.classe||st?.classes||'';const selected=Array.isArray(v)?(v[0]||''):v;return selected&&typeof selected==='object'?(selected.name||selected.className||selected.class||selected.classe||selected.id||''):String(selected||'').trim();}
      function getSecretaryProfile(){return (usersData||[]).find(u=>u.id===currentUser?.uid)||null;}
      function getSecretaryProfileBranch(){const u=getSecretaryProfile();return secretaryNormalizeBranch(u?.branch||u?.branche||u?.branchName||u?.schoolBranch||'');}
      function getSecretaryTransferBranches(){return SECRETARY_BRANCHES.slice();}
      function getSecretaryAllowedEnrollmentBranches(){
        const u=getSecretaryProfile();
        const role=(u?.role||u?.userRole||'').toString().toLowerCase();
        const profileBranch=getSecretaryProfileBranch();
        if(['secretary','secretaire','secretariat'].includes(role)&&profileBranch) return [profileBranch];
        if(selectedBranchConfig) return [secretaryNormalizeBranch(selectedBranchConfig)];
        return SECRETARY_BRANCHES.slice();
      }
      function getInscriptionBranchForSecretary(i){
        const st=findStudentForInscription(i);
        const raw=i?.branche||i?.branch||i?.branchName||i?.schoolBranch||st?.branch||st?.branche||'';
        return secretaryNormalizeBranch(raw);
      }
      function getInscriptionClassForSecretary(i){
        const approved=isInscriptionApprovedForSecretary(i),st=getApprovedStudentProfile(i);
        if(approved&&st)return getSecretaryStudentClass(st)||i?.classe||i?.class||i?.niveau||'--';
        return i?.assignedClass||i?.classAssigned||i?.regAssignedClass||i?.classeAffectee||i?.classeAffectée||i?.classAssignedName||i?.currentClassName||i?.studentClassName||i?.classe||i?.class||i?.niveauMaternelle||i?.niveauPrimaire||i?.niveau||'--';
      }
      function getInscriptionYearForSecretary(i){
        const st=getApprovedStudentProfile(i);
        return (st?.academicYear||st?.anneeAcademique||i?.academicYear||i?.anneeAcademique||'?');
      }
      function isInscriptionApprovedForSecretary(i){
        const a=String(i?.statut||'').trim().toLowerCase(),b=String(i?.status||'').trim().toLowerCase();
        if(['confirmé','confirme','approuvé','approuve','approved','confirmed'].includes(a)||['approuve','approved','confirmed'].includes(b)) return true;
        const st=getApprovedStudentProfile(i);
        const linkedFromAccountant=!!(st&&i&&String(st.fromInscriptionRequest||'')===String(i.id||''));
        const activeStudent=!!(st&&['active','actif'].includes(String(st.status||'').trim().toLowerCase()));
        const assignedClass=!!(st&&(st.assignedClass||st.classAssigned||st.classeAffectee||st.classeAffectée||st.class));
        return linkedFromAccountant||(activeStudent&&assignedClass&&!!i?.studentId);
      }
      function getApprovedStudentProfile(i){
        if(!i)return null;
        if(i.studentId){const st=studentsData.find(s=>s.id===i.studentId);if(st)return st;}
        const code=i.codeUnique||i.reference||i.registrationCode;
        if(code){const st=studentsData.find(s=>(s.reference||s.codeUnique||s.registrationCode)===code);if(st)return st;}
        const name=(i.nomPrenom||i.name||'').trim().toLowerCase();
        if(!name)return null;
        return studentsData.find(s=>(s.name||'').trim().toLowerCase()===name)||null;
      }
      function secretaryBranchLabel(b){return formatBranchLabel(secretaryNormalizeBranch(b));}
      function populateEnrolledBranchFilter(){
        const e=document.getElementById('enrolledBranchFilter');if(!e)return;
        const allowed=getSecretaryAllowedEnrollmentBranches();
        const current=secretaryNormalizeBranch(e.value);
        e.innerHTML=allowed.length===1
          ? `<option value="${allowed[0]}">${secretaryBranchLabel(allowed[0])} ? votre branche</option>`
          : '<option value="">Toutes les branches</option>'+allowed.map(b=>`<option value="${b}">${secretaryBranchLabel(b)}</option>`).join('');
        if(current&&allowed.includes(current))e.value=current;else if(allowed.length===1)e.value=allowed[0];else e.value='';
      }
      function findStudentForInscription(insc){
        if(!insc)return null;
        if(insc.studentId){const x=studentsData.find(s=>s.id===insc.studentId);if(x)return x;}
        const code=insc.codeUnique||insc.registrationCode||insc.reference;
        if(code){const x=studentsData.find(s=>s.registrationCode===code||s.codeUnique===code||s.reference===code);if(x)return x;}
        const name=(insc.nomPrenom||insc.name||'').trim().toLowerCase();
        return studentsData.find(s=>(s.name||'').trim().toLowerCase()===name&&(!insc.dateNaissance||!s.dob||insc.dateNaissance===s.dob))||null;
      }
      function getSecretaryYearOptions(current){const now=new Date().getFullYear();let h='<option value="">-- Ann\u00e9e --</option>';for(let i=-1;i<=4;i++){const y=`${now+i}-${now+i+1}`;h+=`<option value="${y}" ${current===y?'selected':''}>${y}</option>`}return h;}
      function getSecretaryClassesForYear(year, branch) {
        const requestedYear = normalizeSecretarySchoolYear(year || '');
        const requestedBranch = secretaryNormalizeBranch(branch || '');
        const source = Array.isArray(allClassesData) && allClassesData.length ? allClassesData : (classesData || []);
        let rows = source.filter(c => {
          const classYear = normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '');
          const classBranch = getSecretaryClassBranch(c);
          if (requestedYear && classYear && classYear !== requestedYear) return false;
          if (requestedYear && !classYear && requestedYear !== getActiveSecretarySchoolYear()) return false;
          if (requestedBranch && classBranch && classBranch !== requestedBranch) return false;
          return !!String(c.name || c.className || c.class || c.classe || '').trim();
        });
        const seen = new Set();
        rows = rows.filter(c => { const name = normalizeKey(c.name || c.className || c.class || c.classe || ''); const key = [normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || requestedYear), getSecretaryClassBranch(c), name].join('|'); if (!name || seen.has(key)) return false; seen.add(key); return true; });
        return rows.sort((a, b) => String(a.name || a.className || a.class || a.classe || '').localeCompare(String(b.name || b.className || b.class || b.classe || ''), 'fr', { numeric: true }));
      }
      function getSecretaryClassOptions(branch, current, year) {
        const b = secretaryNormalizeBranch(branch || '');
        const rows = year ? getSecretaryClassesForYear(year, b) : (classesData || []).filter(c => { const cb = getSecretaryClassBranch(c); return !b || !cb || cb === b; });
        let html = '<option value="">-- Classe --</option>';
        rows.forEach(c => { const name = String(c.name || c.className || c.class || c.classe || '').trim(); if (!name) return; html += '<option value="' + name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;') + '" ' + (normalizeKey(name) === normalizeKey(current) ? 'selected' : '') + '>' + name + (c.level ? ' · ' + c.level : '') + '</option>'; });
        if (!year && current && !rows.some(c => normalizeKey(c.name || c.className || c.class || c.classe) === normalizeKey(current))) html += '<option value="' + current + '" selected>' + current + ' · actuel</option>';
        return html;
      }
      function secretaryAcademicYearFromDate(value){
        const d=value instanceof Date?new Date(value.getTime()):new Date(value||'');
        if(Number.isNaN(d.getTime())) return '';
        const y=d.getFullYear(), start=d.getMonth()>=7?y:y-1;
        return String(start)+'-'+String(start+1);
      }
      function secretaryRecordAcademicYear(record){
        const raw=record?.academicYear||record?.anneeAcademique||record?.anneeScolaire||record?.schoolYear||record?.year||'';
        const normalized=normalizeSecretarySchoolYear(raw);
        return normalized||secretaryAcademicYearFromDate(record?.date||record?.dueDate||record?.paymentDate||record?.dateCreated||record?.createdAt||record?.timestamp);
      }
      function secretaryRecordMatchesActiveYear(record){
        return secretaryRecordAcademicYear(record)===getActiveSecretarySchoolYear();
      }

      function secretaryEnrollmentOrigins(inscription,student){
        const origins=new Set();
        const source=String(inscription?.source||inscription?.origine||inscription?.createdFrom||'').toLowerCase().trim();
        if(['registrationformmodal','portail parents','portail-parents','index','index.html','public','public-form'].some(x=>source.includes(x))) origins.add('index');
        if(['secretary','secretaire','secrétariat','secretariat'].some(x=>source.includes(x))) origins.add('secretary');
        const requestId=String(student?.fromInscriptionRequest||'').trim();
        if(requestId) origins.add('comptable');
        if(source.includes('comptable')||source.includes('accountant')||inscription?.approvedBy||inscription?.confirmedByComptable) origins.add('comptable');
        if(!origins.size&&student?.createdBy){
          const creator=String(student.createdBy).toLowerCase();
          if(creator.includes('comptable')||creator.includes('accountant')) origins.add('comptable');
          if(creator.includes('secretary')||creator.includes('secretaire')||creator.includes('secr')) origins.add('secretary');
        }
        return origins.size?origins:new Set(['unknown']);
      }
      function secretaryEnrollmentOriginMatches(inscription,student,filter){
        if(filter==='all'||!filter)return true;
        const origins=secretaryEnrollmentOrigins(inscription,student);
        if(filter==='comptable_index')return origins.has('comptable')||origins.has('index');
        return origins.has(filter);
      }
      function secretaryEnrollmentOriginLabel(filter){
        return ({comptable_index:'Comptable + index.html',index:'Index.html uniquement',comptable:'Comptable uniquement',secretary:'Secrétariat uniquement',all:'Toutes les origines'})[filter]||'Comptable + index.html';
      }

      function getSecretaryRealEnrolledStudents(){
        const activeYear=normalizeSecretarySchoolYear(getActiveSecretarySchoolYear());
        const allowed=getSecretaryAllowedEnrollmentBranches();

        // Compter les fiches élèves réellement chargées, sans déduplication par
        // référence : plusieurs fiches légitimes peuvent partager une ancienne référence.
        // Cela évite que le total du tableau de bord baisse artificiellement.
        const sourceStudents = Array.isArray(allStudentsData) && allStudentsData.length ? allStudentsData : (studentsData||[]);
        return sourceStudents.filter(st=>{
          if(!st)return false;

          const status=String(st.status||st.statut||'').trim().toLowerCase();
          if(['inactive','inactif','deleted','supprime','supprimé','archived','archive'].includes(status))return false;

          const rawYear=st.academicYear||st.anneeAcademique||st.schoolYear||st.year||'';
          const year=normalizeSecretarySchoolYear(rawYear);
          // Le compteur général inclut aussi les élèves d'autres années scolaires.
          // Le filtre d'année reste appliqué séparément à la liste de travail.

          const rawClass=[st.class,st.classe,st.classes,st.className,st.class_name,st.classroom,
            st.assignedClass,st.classAssigned,st.classeAffectee,st['classeAffectée'],st.classeDemandee,
            st.classId,st.classID,st.classeId,st.classeID]
            .find(value=>value!==undefined&&value!==null&&(Array.isArray(value)?value.length>0:String(value).trim()!==''));
          const classValue=Array.isArray(rawClass)?rawClass[0]:rawClass;
          const classLabel=classValue&&typeof classValue==='object'
            ? (classValue.name||classValue.className||classValue.class||classValue.classe||classValue.id||classValue.classId||'')
            : (classValue||'');

          const classRecords=Array.isArray(classesData)?classesData:[];
          const classRecord=classRecords.find(cl=>[cl.id,cl.classId,cl.name,cl.className,cl.class,cl.classe]
            .some(value=>value&&normalizeKey(value)===normalizeKey(classValue&&typeof classValue==='object'
              ? (classValue.id||classValue.classId||classValue.name||classValue.className||classValue.class||classValue.classe||'')
              : classValue||'')));
          const rawBranch=st.branch||st.branche||st.branchName||st.schoolBranch||
            classRecord?.branch||classRecord?.branche||classRecord?.branchName||classRecord?.schoolBranch||'';
          const branch=secretaryNormalizeBranch(rawBranch);
          // Ne pas éliminer les élèves si l'ancienne fiche n'a pas de branche.
          if(allowed.length && branch && !allowed.includes(branch))return false;

          // Une fiche enregistrée compte même si un ancien champ classe ou nom manque.
          // Chaque fiche active est comptée une fois par enregistrement chargé.
          // Ne pas fusionner les élèves sur la seule base d'une référence partagée.
          return true;
        });
      }
      function updateSecretaryRealEnrollmentCount(){
        const realCount=getSecretaryRealEnrolledStudents().length;
        const ids=['statsStudents','homeStatsStudents','secretaryRealEnrolledCount'];
        ids.forEach(id=>{const el=document.getElementById(id);if(el)el.innerText=String(realCount);});
        return realCount;
      }

      function renderEnrolledStudents(){
        const tbody=document.getElementById('enrolledStudentsTable');if(!tbody)return;
        populateEnrolledBranchFilter();
        const allowed=getSecretaryAllowedEnrollmentBranches();
        const branchFilter=secretaryNormalizeBranch(document.getElementById('enrolledBranchFilter')?.value||'');
        const q=(document.getElementById('searchEnrolled')?.value||'').toLowerCase().trim();
        const statusFilter=document.getElementById('enrolledStatusFilter')?.value||'';
        const originFilter=document.getElementById('enrolledExportOriginFilter')?.value||'all';
        const yearFilter=document.getElementById('enrolledAcademicYearFilter')?.value||getActiveSecretarySchoolYear();
        const years=[...new Set((inscriptionsData||[]).map(i=>getInscriptionYearForSecretary(i)).filter(y=>y&&y!=='?'))].sort().reverse();
        const yearSel=document.getElementById('enrolledAcademicYearFilter');
        if(yearSel){const old=yearSel.value;yearSel.innerHTML='<option value="">Toutes les ann\u00e9es</option><option value="__none__">Ann\u00e9e non attribu\u00e9e</option>'+years.map(y=>`<option value="${y}">${y}</option>`).join('');if(old)yearSel.value=old;}
        const rows=(inscriptionsData||[]).filter(i=>{
          const branch=getInscriptionBranchForSecretary(i);
          if(!branch||!allowed.includes(branch))return false;
          if(branchFilter&&branch!==branchFilter)return false;
          const approved=isInscriptionApprovedForSecretary(i);
          if(statusFilter==='authorized'&&!approved)return false;
          if(statusFilter==='pending'&&approved)return false;
          const st=getApprovedStudentProfile(i);
          if(!secretaryEnrollmentOriginMatches(i,st,originFilter))return false;
          const year=getInscriptionYearForSecretary(i);
          if(yearFilter&&(yearFilter==='__none__'?year!=='?':year!==yearFilter))return false;
          const hay=[st?.reference,i.nomPrenom,i.name,st?.name,i.chefNomPrenom,i.chefTelephone,i.codeUnique,i.reference,branch,getInscriptionClassForSecretary(i),year].join(' ').toLowerCase();
          return !q||hay.includes(q);
        });
        // Fallback: include active students stored directly in /students.
        // Some legacy/migrated admissions do not have a usable inscription link.
        (studentsData||[]).forEach(st=>{
          if(!st)return;
          const stStatus=(st.status||'').toString().trim().toLowerCase();
          if(['inactive','inactif','deleted','supprime'].includes(stStatus))return;
          const branch=secretaryNormalizeBranch(st.branch||st.branche||st.branchName||'');
          const year=(st.academicYear||st.anneeAcademique||'').toString().trim();
          if(!branch||!allowed.includes(branch)||!year)return;
          if(branchFilter&&branch!==branchFilter)return;
          if(yearFilter&&(yearFilter==='__none__'?year!=='?':year!==yearFilter))return;
          if(statusFilter==='pending')return;
          const linked=(inscriptionsData||[]).find(i=>i.studentId===st.id);
          if(!secretaryEnrollmentOriginMatches(linked,st,originFilter))return;
          const approved=linked?isInscriptionApprovedForSecretary(linked):true;
          const cls=getSecretaryStudentClass(st)||linked?.classe||linked?.class||linked?.niveau||'--';
          const reference=st.reference||st.codeUnique||linked?.reference||linked?.codeUnique||st.id;
          const key=st.id||reference;
          if(rows.some(r=>(r.st?.id||r.i?.studentId||r.reference)===key))return;
          const hay=[reference,st.name,st.parent,st.parentPhone,branch,cls,year].join(' ').toLowerCase();
          if(q&&!hay.includes(q))return;
          rows.push({i:linked||{},st,approved,branch,year,cls,name:st.name||'Élève sans nom',reference,parent:st.parent||linked?.chefNomPrenom||'?',phone:st.parentPhone||st.phone||linked?.chefTelephone||''});
        });

        if(!rows.length){tbody.innerHTML='<tr><td colspan="8" class="text-center text-muted py-5"><i class="bi bi-inbox fs-3 d-block mb-2"></i>Aucune inscription dans votre branche.</td></tr>';return;}
        tbody.innerHTML=rows.map((i,index)=>{
          const st=getApprovedStudentProfile(i),approved=isInscriptionApprovedForSecretary(i),branch=getInscriptionBranchForSecretary(i),cls=getInscriptionClassForSecretary(i),year=getInscriptionYearForSecretary(i),name=st?.name||i.nomPrenom||'\u00c9l\u00e8ve sans nom',parent=st?.parent||i.chefNomPrenom||'?',phone=st?.parentPhone||i.chefTelephone||'';
          const status=approved?'<span class="badge bg-success"><i class="bi bi-check-circle-fill me-1"></i>Approuv\u00e9</span><span class="enrolled-approved-label"><i class="bi bi-patch-check-fill"></i>Comptabilit\u00e9</span>':'<span class="badge bg-warning"><i class="bi bi-hourglass-split me-1"></i>En attente</span>';
          const profile=st?`<button class="btn btn-sm btn-outline-primary" onclick="viewStudentProfile('${st.id}')" title="Voir le profil"><i class="bi bi-person-vcard"></i></button>`:'';
          const transfer=st?`<button class="btn btn-sm btn-outline-primary" onclick="openStudentTransferModal('${st.id}')" title="Transf\u00e9rer"><i class="bi bi-arrow-left-right"></i></button>`:'';
          const enrollmentId=String(i.id||'');
          const studentId=String(st?.id||i.studentId||'');
          const deleteButton=`<button class="btn btn-sm btn-outline-danger" onclick='deleteSecretaryEnrolledStudent(${JSON.stringify(enrollmentId)},${JSON.stringify(studentId)})' title="Placer dans la Corbeille"><i class="bi bi-trash3"></i></button>`;
          return `<tr class="enrolled-row ${approved?'approved':''}" style="animation-delay:${Math.min(index,12)*.025}s"><td><div class="enrolled-profile"><span class="enrolled-profile-icon"><i class="bi ${approved?'bi-patch-check-fill':'bi-person'}"></i></span><div><strong>${name}</strong><br><small class="text-muted">${st?.reference||i.codeUnique||i.reference||i.id}</small></div></div></td><td><span class="badge" style="background:var(--eden-primary);color:#fff">${secretaryBranchLabel(branch)}</span></td><td><strong>${cls}</strong></td><td>${parent}<br><small class="text-muted">${phone}</small></td><td>${year}</td><td>${status}</td><td>${i.confirmedBy||i.authorizedBy||i.approvedBy||'?'}</td><td class="text-nowrap"><div class="enrolled-action-group">${profile}<button class="btn btn-sm btn-primary" onclick="openEnrollmentAssignment('${i.id}')" title="Classe et ann\u00e9e"><i class="bi bi-pencil-square"></i></button>${transfer}${deleteButton}</div></td></tr>`;
        }).join('');
      }

      async function deleteSecretaryEnrolledStudent(enrollmentId, studentId){
        if(!enrollmentId){showNotification('Identifiant de l’inscription introuvable.','warning');return;}
        const inscription=(inscriptionsData||[]).find(x=>String(x.id||'')===String(enrollmentId));
        const student=(studentsData||[]).find(x=>String(x.id||'')===String(studentId||inscription?.studentId||''));
        const label=student?.name||inscription?.nomPrenom||inscription?.name||'cet élève';
        if(!confirm('Placer « '+label+' » dans la Corbeille ?\\n\\nL’inscription sera retirée de la liste. Les données associées seront conservées dans la Corbeille pour pouvoir être restaurées.'))return;
        try{
          const moved=await moveToSecretaryTrash('inscriptions-scolaires',String(enrollmentId),{source:'enrolled-students',reason:'Suppression depuis Élèves inscrits',label:label});
          if(!moved)throw new Error('Inscription introuvable dans Firebase. Aucun enregistrement n’a été supprimé.');
          // Déplacer aussi la fiche élève seulement si aucune autre inscription ne la référence.
          if(student?.id){
            const hasOtherEnrollment=(inscriptionsData||[]).some(x=>String(x.id||'')!==String(enrollmentId)&&String(x.studentId||'')===String(student.id));
            if(!hasOtherEnrollment){
              await moveToSecretaryTrash('students',String(student.id),{source:'enrolled-students',reason:'Fiche élève liée à une inscription supprimée',label:label});
              studentsData=(studentsData||[]).filter(x=>String(x.id||'')!==String(student.id));
              filteredStudents=(filteredStudents||[]).filter(x=>String(x.id||'')!==String(student.id));
            }
          }
          inscriptionsData=(inscriptionsData||[]).filter(x=>String(x.id||'')!==String(enrollmentId));
          renderEnrolledStudents();
          updateDashboardCounters();
          showNotification('« '+label+' » a été placé dans la Corbeille. Vous pourrez le restaurer depuis les paramètres de la Corbeille.','success');
        }catch(e){console.error('Suppression élève inscrit vers Corbeille:',e);showNotification('Erreur : '+(e.message||e),'danger');}
      }

      async function exportSecretaryEnrolledStudents(){
        const table=document.getElementById('enrolledStudentsTable');
        if(!table){showNotification('Liste des élèves inscrits introuvable.','warning');return;}
        if(typeof html2pdf!=='function'){showNotification('La bibliothèque PDF n’est pas disponible.','danger');return;}
        const trs=[...table.querySelectorAll('tr')].filter(tr=>tr.querySelector('td')&&!tr.innerText.includes('Aucune inscription'));
        if(!trs.length){showNotification('Aucun élève inscrit à exporter avec les filtres actuels.','warning');return;}
        const year=document.getElementById('enrolledAcademicYearFilter')?.value||getActiveSecretarySchoolYear();
        const branch=document.getElementById('enrolledBranchFilter')?.value||'';
        const originFilter=document.getElementById('enrolledExportOriginFilter')?.value||'comptable_index';
        const safe=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
        const records=trs.map((tr,i)=>{
          const td=[...tr.querySelectorAll('td')];
          const name=(td[0]?.innerText||'').split(/\r?\n/)[0].trim();
          const ref=(td[0]?.innerText||'').split(/\r?\n/)[1]?.trim()||'';
          const ins=(inscriptionsData||[]).find(x=>(ref&&[x.codeUnique,x.reference,x.registrationCode].some(v=>String(v||'').trim()===ref))||String(x.nomPrenom||x.name||'').trim().toLowerCase()===name.toLowerCase())||{};
          const st=findSecretaryExportStudent(ins,name);
          return getSecretaryCompleteExportRecord(st,ins,{'N°':i+1,'Nom affiché':name,'Branche affichée':td[1]?.innerText||'','Classe affichée':td[2]?.innerText||'','Année affichée':td[4]?.innerText||'','Statut affiché':td[5]?.innerText||''});
        });
        const root=document.createElement('div');
        root.style.cssText='background:#fff;color:#111;padding:18px;width:100%;font-family:Arial,sans-serif;font-size:9px;';
        root.innerHTML='<div style="text-align:center;border-bottom:2px solid #222;padding-bottom:10px;margin-bottom:14px"><h2 style="margin:0;font-size:18px">EDEN FAMILY SCHOOL</h2><strong style="font-size:14px">DOSSIERS COMPLETS DES ÉLÈVES INSCRITS</strong><div style="margin-top:5px">Année : '+safe(year)+' | Branche : '+safe(branch?secretaryBranchLabel(branch):'Toutes les branches')+' | Origine : '+safe(secretaryEnrollmentOriginLabel(originFilter))+'</div><div>Les champs ci-dessous proviennent des données enregistrées dans la fiche élève et dans l’inscription.</div></div>';
        records.forEach((record,index)=>{
          const entries=Object.entries(record).filter(([key,value])=>value!==undefined&&value!==null&&String(value).trim()!=='');
          const section=document.createElement('section');
          section.style.cssText='margin:0 0 14px;page-break-inside:avoid;border:1px solid #555;padding:8px;';
          const title=document.createElement('h3');
          title.textContent=(index+1)+'. '+(record['Nom complet élève']||record['Nom affiché']||'Élève sans nom');
          title.style.cssText='margin:0 0 6px;font-size:12px;background:#e9eef5;padding:6px;';
          section.appendChild(title);
          const tableEl=document.createElement('table');
          tableEl.style.cssText='width:100%;border-collapse:collapse;font-size:8px;';
          tableEl.innerHTML='<tbody>'+entries.map(([key,value])=>'<tr><th style="width:32%;text-align:left;border:1px solid #aaa;padding:3px;background:#f6f7f9">'+safe(key)+'</th><td style="border:1px solid #aaa;padding:3px;word-break:break-word">'+safe(value)+'</td></tr>').join('')+'</tbody>';
          section.appendChild(tableEl);root.appendChild(section);
        });
        const footer=document.createElement('div');footer.textContent='Total : '+records.length+' élève(s)';footer.style.cssText='margin-top:10px;font-weight:bold;text-align:right;';root.appendChild(footer);
        document.body.appendChild(root);
        try{
          await html2pdf().set({margin:7,filename:'Dossiers_Complets_Eleves_'+(year||'Toutes_annees')+'.pdf',image:{type:'jpeg',quality:0.98},html2canvas:{scale:1.5,useCORS:true,backgroundColor:'#ffffff'},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:{mode:['css','legacy']}}).from(root).save();
          showNotification(records.length+' dossier(s) complet(s) exporté(s) en PDF.','success');
        }catch(e){console.error('Export PDF dossiers complets:',e);showNotification('Erreur export PDF : '+e.message,'danger');}
        finally{root.remove();}
      }

      // ========== DÉTECTION DES DOUBLONS ÉLÈVES / INSCRIPTIONS ==========
      let secretaryDuplicateState={records:[],groups:[],selected:new Set(),branch:'',year:getActiveSecretarySchoolYear()};
      function secretaryDuplicateNormalize(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}
      function secretaryDuplicatePhone(v){const d=String(v??'').replace(/\D/g,'');return d.length>=9?d.slice(-9):d;}
      function secretaryDuplicateValue(v){const s=secretaryDuplicateNormalize(v);return s&&s!=='-'&&s!=='?'&&s!=='na'&&s!=='n a'?s:'';}
      function secretaryDuplicateYear(v){return normalizeSecretarySchoolYear(v)||String(v||'').trim()||'?';}
      function secretaryDuplicateScope(r){return ''; } // L’analyse « Toutes les années » peut détecter un même élève même si sa branche ou son année diffère.
      function secretaryDuplicateRecordFromInscription(i){const st=getApprovedStudentProfile(i);return {source:'inscriptions-scolaires',sourceLabel:'Inscription',id:i?.id||'',name:i?.nomPrenom||i?.name||st?.name||'',branch:getInscriptionBranchForSecretary(i),class:getInscriptionClassForSecretary(i),parent:i?.chefNomPrenom||st?.parent||'',phone:i?.chefTelephone||st?.parentPhone||st?.phone||'',dob:i?.dateNaissance||i?.dob||st?.dob||'',year:getInscriptionYearForSecretary(i),reference:i?.codeUnique||i?.reference||st?.reference||'',studentId:i?.studentId||'',createdAt:i?.dateCreated||i?.dateAdded||i?.createdAt||i?.date||'',raw:i};}
      function secretaryDuplicateRecordFromStudent(st){return {source:'students',sourceLabel:'Fiche élève',id:st?.id||'',name:st?.name||st?.nomPrenom||'',branch:secretaryNormalizeBranch(st?.branch||st?.branche||st?.branchName||''),class:getSecretaryStudentClass(st),parent:st?.parent||st?.parentName||'',phone:st?.parentPhone||st?.phone||'',dob:st?.dob||st?.dateNaissance||st?.birthDate||'',year:st?.academicYear||st?.anneeAcademique||'',reference:st?.reference||st?.codeUnique||'',studentId:st?.id||'',createdAt:st?.dateAdded||st?.createdAt||st?.dateCreated||'',raw:st};}
      function secretaryDuplicateNameSimilarity(a,b){
        const left=secretaryDuplicateValue(a),right=secretaryDuplicateValue(b);
        if(!left||!right)return 0;
        if(left===right)return 1;
        const lt=left.split(' ').filter(Boolean),rt=right.split(' ').filter(Boolean);
        const lset=new Set(lt),rset=new Set(rt);
        let common=0;lset.forEach(t=>{if(rset.has(t))common++;});
        const dice=(2*common)/Math.max(1,lset.size+rset.size);
        const compactA=left.replace(/\s/g,''),compactB=right.replace(/\s/g,'');
        if(Math.min(compactA.length,compactB.length)<4)return dice;
        let prev=Array.from({length:compactB.length+1},(_,i)=>i);
        for(let i=1;i<=compactA.length;i++){
          const cur=[i];
          for(let j=1;j<=compactB.length;j++)cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(compactA[i-1]===compactB[j-1]?0:1));
          prev=cur;
        }
        const edit=1-prev[compactB.length]/Math.max(compactA.length,compactB.length);
        return Math.max(dice,edit);
      }
      function secretaryDuplicateCompare(a,b){
        const reasons=[];
        const refA=secretaryDuplicateValue(a.reference),refB=secretaryDuplicateValue(b.reference);
        const generatedRef=v=>!v||String(v).startsWith('-Oo')||String(v).startsWith('-Op')||String(v).length>28;
        const sameRef=!generatedRef(a.reference)&&!generatedRef(b.reference)&&refA===refB;
        const nameScore=secretaryDuplicateNameSimilarity(a.name,b.name);
        const phoneA=secretaryDuplicatePhone(a.phone),phoneB=secretaryDuplicatePhone(b.phone);
        const samePhone=phoneA.length>=9&&phoneA===phoneB;
        const dobA=secretaryDuplicateValue(a.dob),dobB=secretaryDuplicateValue(b.dob);
        const sameDob=!!dobA&&dobA===dobB;
        const parentA=secretaryDuplicateValue(a.parent),parentB=secretaryDuplicateValue(b.parent);
        const sameParent=!!parentA&&parentA===parentB;
        const classA=secretaryDuplicateValue(a.class),classB=secretaryDuplicateValue(b.class);
        const sameClass=!!classA&&classA===classB;
        const branchA=secretaryDuplicateValue(a.branch),branchB=secretaryDuplicateValue(b.branch);
        const sameBranch=!branchA||!branchB||branchA===branchB;
        if(sameRef)reasons.push('Même référence');
        if(samePhone&&nameScore>=0.68)reasons.push('Même téléphone + nom proche');
        if(samePhone&&sameParent)reasons.push('Même téléphone + parent');
        if(sameDob&&nameScore>=0.58)reasons.push('Même date de naissance + nom proche');
        if(sameParent&&nameScore>=0.72)reasons.push('Même parent + nom proche');
        if(nameScore>=0.91&&sameClass&&(samePhone||sameParent||sameDob))reasons.push('Nom très proche + classe + autre indice');
        if(nameScore>=0.97&&sameClass&&sameBranch)reasons.push('Nom exact + même classe (à vérifier)');
        const duplicate=sameRef||(samePhone&&nameScore>=0.68)||(sameDob&&nameScore>=0.58)||(sameParent&&nameScore>=0.72)||(nameScore>=0.91&&sameClass&&(samePhone||sameParent||sameDob))||(nameScore>=0.97&&sameClass&&sameBranch);
        return {duplicate,reasons,nameScore,samePhone,sameDob,sameParent,sameClass,sameRef};
      }
      function secretaryDuplicateKeys(r){
        const name=secretaryDuplicateValue(r.name),parent=secretaryDuplicateValue(r.parent),phone=secretaryDuplicatePhone(r.phone),dob=secretaryDuplicateValue(r.dob),ref=secretaryDuplicateValue(r.reference),keys=[];
        if(ref&&!String(r.reference).startsWith('-Oo')&&!String(r.reference).startsWith('-Op')&&String(r.reference).length<28)keys.push({k:'REF|'+ref,label:'Même référence'});
        if(name&&phone.length>=9)keys.push({k:'NAMEPHONE|'+name+'|'+phone,label:'Même nom + téléphone'});
        if(name&&dob)keys.push({k:'NAMEDOB|'+name+'|'+dob,label:'Même nom + date de naissance'});
        if(name&&parent)keys.push({k:'PARENT|'+parent+'|'+name,label:'Même nom + parent'});
        return keys;
      }
      function secretaryDuplicateGroups(records){
        const n=records.length,parent=Array.from({length:n},(_,i)=>i),rank=Array(n).fill(0);
        const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
        const union=(a,b)=>{a=find(a);b=find(b);if(a===b)return;if(rank[a]<rank[b])parent[a]=b;else{parent[b]=a;if(rank[a]===rank[b])rank[a]++;}};
        const keyMap=new Map();
        records.forEach((r,i)=>secretaryDuplicateKeys(r).forEach(({k})=>{if(!keyMap.has(k))keyMap.set(k,[]);keyMap.get(k).push(i);}));
        keyMap.forEach(ids=>ids.slice(1).forEach(id=>union(ids[0],id)));
        // Compare uniquement les candidats partageant un indice : plus rapide sur les grandes bases.
        const candidatePairs=new Set();
        const buckets=new Map();
        records.forEach((r,i)=>{
          const phone=secretaryDuplicatePhone(r.phone),dob=secretaryDuplicateValue(r.dob),parentName=secretaryDuplicateValue(r.parent),ref=secretaryDuplicateValue(r.reference);
          const values=[];
          if(phone.length>=9)values.push('P|'+phone);
          if(dob)values.push('D|'+dob);
          if(parentName)values.push('F|'+parentName);
          if(ref&&!String(r.reference).startsWith('-Oo')&&!String(r.reference).startsWith('-Op')&&String(r.reference).length<28)values.push('R|'+ref);
          const name=secretaryDuplicateValue(r.name),className=secretaryDuplicateValue(r.class);
          if(name&&className)values.push('N|'+name+'|'+className+'|'+secretaryDuplicateValue(r.branch));
          values.forEach(key=>{if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(i);});
        });
        buckets.forEach(ids=>{
          if(ids.length<2)return;
          for(let a=0;a<ids.length;a++)for(let b=a+1;b<ids.length;b++)candidatePairs.add(ids[a]+'|'+ids[b]);
        });
        candidatePairs.forEach(pair=>{
          const [i,j]=pair.split('|').map(Number);
          const match=secretaryDuplicateCompare(records[i],records[j]);
          if(match.duplicate)union(i,j);
        });
        const groupsMap=new Map();
        for(let i=0;i<n;i++){const root=find(i);if(!groupsMap.has(root))groupsMap.set(root,[]);groupsMap.get(root).push(i);}
        const groups=[];
        groupsMap.forEach(indices=>{
          if(indices.length<2)return;
          const rows=indices.map(i=>records[i]);
          const reasons=new Set();
          for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
            const match=secretaryDuplicateCompare(rows[i],rows[j]);
            match.reasons.forEach(reason=>reasons.add(reason));
            if(match.nameScore>=0.78&&match.samePhone)reasons.add('Nom similaire + téléphone concordant');
          }
          rows.sort((a,b)=>{
            const al=a.studentId?1:0,bl=b.studentId?1:0;
            if(al!==bl)return bl-al;
            return String(a.createdAt||'').localeCompare(String(b.createdAt||''));
          });
          groups.push({records:rows,reasons:[...reasons]});
        });
        return groups.sort((a,b)=>b.records.length-a.records.length);
      }
      function secretaryDuplicateEscape(v){return String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));}
      function secretaryDuplicatePopulateFilters(studentRecords=studentsData,inscriptionRecords=inscriptionsData){const branchEl=document.getElementById('secretaryDuplicateBranchFilter'),yearEl=document.getElementById('secretaryDuplicateYearFilter');if(!branchEl||!yearEl)return;const allowed=getSecretaryAllowedEnrollmentBranches();const oldB=branchEl.value,oldY=yearEl.value;branchEl.innerHTML='<option value="">Toutes les branches autorisées</option>'+allowed.map(b=>'<option value="'+secretaryDuplicateEscape(b)+'">'+secretaryDuplicateEscape(secretaryBranchLabel(b))+'</option>').join('');branchEl.value=allowed.includes(oldB)?oldB:'';const ys=new Set([getActiveSecretarySchoolYear()]);(inscriptionRecords||[]).forEach(i=>{const y=getInscriptionYearForSecretary(i);if(y&&y!=='?')ys.add(y);});(studentRecords||[]).forEach(s=>{const y=secretaryDuplicateYear(s.academicYear||s.anneeAcademique);if(y&&y!=='?')ys.add(y);});const sorted=[...ys].sort((a,b)=>b.localeCompare(a));yearEl.innerHTML='<option value="">Toutes les années</option>'+sorted.map(y=>'<option value="'+secretaryDuplicateEscape(y)+'">'+secretaryDuplicateEscape(y)+(y===getActiveSecretarySchoolYear()?' — active':'')+'</option>').join('');yearEl.value=sorted.includes(oldY)?oldY:'';}
      function secretaryDuplicateIsAllowed(r,branchFilter,yearFilter){const b=secretaryNormalizeBranch(r.branch),y=secretaryDuplicateYear(r.year),allowed=getSecretaryAllowedEnrollmentBranches();if(b&&!allowed.includes(b))return false;if(branchFilter&&b!==secretaryNormalizeBranch(branchFilter))return false;if(yearFilter&&y!==yearFilter)return false;const status=String(r.raw?.status||r.raw?.statut||'').toLowerCase();return !['inactive','inactif','deleted','supprime','supprimé','archived','archive'].includes(status);}
      function secretaryDuplicateRender(){const body=document.getElementById('secretaryDuplicateTableBody');if(!body)return;const groups=secretaryDuplicateState.groups,selected=secretaryDuplicateState.selected,rows=[];groups.forEach((g,gi)=>g.records.forEach((r,ri)=>rows.push({r,gi,ri,reasons:g.reasons})));if(!rows.length){body.innerHTML='<tr><td colspan="11" class="text-center text-success py-5"><i class="bi bi-check-circle fs-3 d-block mb-2"></i>Aucun doublon détecté avec les critères actuels.</td></tr>';return;}body.innerHTML=rows.map(({r,gi,ri,reasons})=>{const key=r.source+'|'+r.id,checked=selected.has(key),isKeep=ri===0,ref=secretaryDuplicateEscape(r.reference||r.id),reason=secretaryDuplicateEscape(reasons.join(', '));const linked=r.source==='students'?((inscriptionsData||[]).filter(i=>i.studentId===r.id).length):0;const src=JSON.stringify(String(r.source||'')),rid=JSON.stringify(String(r.id||''));return `<tr><td><input class="form-check-input secretary-duplicate-check" type="checkbox" ${checked?'checked':''} onchange='toggleSecretaryDuplicateSelection(${src},${rid},this.checked)'></td><td><span class="badge bg-secondary">G${gi+1}</span> ${isKeep?'<span class="badge bg-light text-dark ms-1">Conserver suggéré</span>':''}</td><td><strong>${secretaryDuplicateEscape(r.name||'Élève sans nom')}</strong></td><td>${secretaryDuplicateEscape(r.sourceLabel)}${linked?' <small class="text-muted">('+linked+' inscription(s) liée(s))</small>':''}</td><td>${secretaryDuplicateEscape(secretaryBranchLabel(r.branch))}</td><td>${secretaryDuplicateEscape(r.class||'--')}</td><td>${secretaryDuplicateEscape(r.parent||'?')}<br><small class="text-muted">${secretaryDuplicateEscape(r.phone||'')}</small></td><td>${secretaryDuplicateEscape(secretaryDuplicateYear(r.year))}</td><td><small>${ref}</small></td><td><span class="badge ${reasons.some(x=>x.includes('téléphone')||x.includes('référence')||x.includes('naissance'))?'bg-danger':'bg-warning text-dark'}">${reason}</span></td><td><button class="btn btn-sm btn-outline-danger" title="Effacer cet enregistrement" onclick='deleteOneSecretaryDuplicate(${src},${rid})'><i class="bi bi-trash3"></i></button></td></tr>`;}).join('');}

      async function openSecretaryDuplicatesFromStudents(){switchSection('duplicates');const branch=document.getElementById('secretaryDuplicateBranchFilter'),year=document.getElementById('secretaryDuplicateYearFilter');if(branch)branch.value='';if(year)year.value='';await analyzeSecretaryStudentDuplicates();}

      // Entrées explicites pour les boutons d'analyse de la section Élèves.
      // Elles affichent les erreurs dans l'interface au lieu de laisser un clic sans retour visible.
      async function runSecretaryDuplicateAnalysis(button){
        const original = button ? button.innerHTML : '';
        if (button) { button.disabled = true; button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Analyse...'; }
        try {
          await analyzeSecretaryStudentDuplicates();
        } catch (error) {
          console.error('Erreur pendant l’analyse des doublons élèves :', error);
          const body = document.getElementById('secretaryDuplicateTableBody');
          if (body) body.innerHTML = '<tr><td colspan="11" class="text-center text-danger py-4">L’analyse a échoué : '+secretaryDuplicateEscape(error && error.message ? error.message : error)+'. Vérifiez la connexion et les autorisations, puis réessayez.</td></tr>';
          if (typeof showNotification === 'function') showNotification('Échec de l’analyse des doublons : '+(error && error.message ? error.message : error), 'danger');
        } finally {
          if (button) { button.disabled = false; button.innerHTML = original; }
        }
      }

      async function runSecretaryDuplicateAnalysisFromStudents(button){
        const original = button ? button.innerHTML : '';
        if (button) { button.disabled = true; button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Analyse...'; }
        try {
          await openSecretaryDuplicatesFromStudents();
        } catch (error) {
          console.error('Erreur du bouton d’analyse des doublons élèves :', error);
          const body = document.getElementById('secretaryDuplicateTableBody');
          if (body) body.innerHTML = '<tr><td colspan="11" class="text-center text-danger py-4">L’analyse a échoué : '+secretaryDuplicateEscape(error && error.message ? error.message : error)+'. Vérifiez la connexion et les autorisations, puis réessayez.</td></tr>';
          if (typeof showNotification === 'function') showNotification('Échec de l’analyse des doublons : '+(error && error.message ? error.message : error), 'danger');
        } finally {
          if (button) { button.disabled = false; button.innerHTML = original; }
        }
      }

      async function runSecretaryStudentImportAnalysis(button){
        const buttons = ['analyzeImportBtnTop', 'analyzeImportBtn']
          .map(id => document.getElementById(id)).filter(Boolean);
        const originals = new Map(buttons.map(btn => [btn, btn.innerHTML]));
        buttons.forEach(btn => { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Analyse en cours…'; });
        try {
          await analyzeImportedStudents();
        } catch (error) {
          console.error('Erreur du bouton Analyser dans l’import des élèves :', error);
          const summary = document.getElementById('importAnalysisSummary');
          if (summary) { summary.className = 'alert alert-danger py-2 small'; summary.textContent = 'L’analyse a échoué : '+(error && error.message ? error.message : error)+'. Vérifiez la connexion, la branche et l’année académique, puis réessayez.'; }
          const confirmButton = document.getElementById('confirmImportBtn');
          if (confirmButton) confirmButton.disabled = true;
          if (typeof showNotification === 'function') showNotification('Échec de l’analyse des élèves : '+(error && error.message ? error.message : error), 'danger');
        } finally {
          buttons.forEach(btn => {
            btn.innerHTML = originals.get(btn) || '<i class="bi bi-search me-1"></i>Analyser';
            btn.disabled = !Array.isArray(importedStudentsData) || importedStudentsData.length === 0;
          });
        }
      }

      function updateSecretaryDuplicateSelectedCount(){const el=document.getElementById('secretaryDuplicateSelectedCount');if(el)el.textContent=String(secretaryDuplicateState.selected.size);const master=document.getElementById('secretaryDuplicateMasterCheck');if(master){const checks=[...document.querySelectorAll('.secretary-duplicate-check')];master.checked=checks.length>0&&checks.every(c=>c.checked);master.indeterminate=checks.some(c=>c.checked)&&!master.checked;}}
      function selectAllSecretaryDuplicates(checked){
        secretaryDuplicateState.selected=new Set();
        if(checked)secretaryDuplicateState.groups.forEach(group=>group.records.slice(1).forEach(r=>secretaryDuplicateState.selected.add(r.source+'|'+r.id)));
        secretaryDuplicateRender();
        updateSecretaryDuplicateSelectedCount();
      }
      function toggleSecretaryDuplicateSelection(source,id,checked){const key=source+'|'+id;if(checked)secretaryDuplicateState.selected.add(key);else secretaryDuplicateState.selected.delete(key);updateSecretaryDuplicateSelectedCount();}
      let secretaryDuplicateAnalysisPromise=null;
      let secretaryDuplicateAnalysisQueued=false;
      async function analyzeSecretaryStudentDuplicates(){
        secretaryDuplicateAnalysisQueued=true;
        if(secretaryDuplicateAnalysisPromise)return secretaryDuplicateAnalysisPromise;
        secretaryDuplicateAnalysisPromise=(async()=>{
          let result;
          do{
            secretaryDuplicateAnalysisQueued=false;
            result=await analyzeSecretaryStudentDuplicatesOnce();
          }while(secretaryDuplicateAnalysisQueued);
          return result;
        })();
        try{return await secretaryDuplicateAnalysisPromise;}
        finally{secretaryDuplicateAnalysisPromise=null;}
      }
      async function analyzeSecretaryStudentDuplicatesOnce(){
        const body=document.getElementById('secretaryDuplicateTableBody');
        const status=document.getElementById('secretaryDuplicateAnalysisStatus');
        const startedAt=Date.now();
        if(body)body.innerHTML='<tr><td colspan="11" class="text-center py-5"><i class="bi bi-arrow-repeat spin me-2"></i>Lecture complète de la base et recherche des doublons...</td></tr>';
        if(status)status.textContent='Lecture des fiches élèves et des inscriptions dans toutes les branches autorisées…';
        let allStudentRecords=[],allInscriptionRecords=[];
        try{
          const [studentSnap,inscriptionSnap]=await Promise.all([
            database.ref('students').once('value'),
            database.ref('inscriptions-scolaires').once('value')
          ]);
          studentSnap.forEach(child=>allStudentRecords.push({...((child.val())||{}),id:child.key}));
          inscriptionSnap.forEach(child=>allInscriptionRecords.push({...((child.val())||{}),id:child.key}));
        }catch(err){
          console.error('Impossible de relire les fiches et inscriptions pour la détection des doublons:',err);
          if(body)body.innerHTML='<tr><td colspan="11" class="text-center text-danger py-4">Impossible de lire toute la base des élèves et des inscriptions. Vérifiez la connexion et les autorisations.</td></tr>';
          if(status)status.textContent='Analyse interrompue : la base complète n’a pas pu être lue. Vérifiez la connexion et les autorisations, puis réessayez.';
          throw err;
        }
        secretaryDuplicatePopulateFilters(allStudentRecords,allInscriptionRecords);
        const branch=document.getElementById('secretaryDuplicateBranchFilter')?.value||'';
        const year=document.getElementById('secretaryDuplicateYearFilter')?.value||'';
        const inscriptionRecords=allInscriptionRecords.map(secretaryDuplicateRecordFromInscription).filter(r=>secretaryDuplicateIsAllowed(r,branch,year));
        const studentRecords=allStudentRecords.map(secretaryDuplicateRecordFromStudent).filter(r=>secretaryDuplicateIsAllowed(r,branch,year));
        if(status)status.textContent='Comparaison de '+studentRecords.length+' fiche(s) élève et '+inscriptionRecords.length+' inscription(s)…';
        const inscriptionGroups=secretaryDuplicateGroups(inscriptionRecords);
        const studentGroups=secretaryDuplicateGroups(studentRecords);
        secretaryDuplicateState.groups=[...inscriptionGroups,...studentGroups].map(g=>({records:g.records,reasons:g.reasons}));
        secretaryDuplicateState.records=secretaryDuplicateState.groups.flatMap(g=>g.records);
        const validKeys=new Set(secretaryDuplicateState.records.map(r=>r.source+'|'+r.id));
        secretaryDuplicateState.selected=new Set([...secretaryDuplicateState.selected].filter(k=>validKeys.has(k)));
        const groupCount=document.getElementById('secretaryDuplicateGroupCount');
        const recordCount=document.getElementById('secretaryDuplicateRecordCount');
        const inscriptionBadge=document.getElementById('secretaryDuplicateInscriptionBadge');
        const studentBadge=document.getElementById('secretaryDuplicateStudentBadge');
        if(groupCount)groupCount.textContent=String(secretaryDuplicateState.groups.length);
        if(recordCount)recordCount.textContent=String(secretaryDuplicateState.records.length);
        if(inscriptionBadge)inscriptionBadge.textContent="Doublons d'inscriptions : "+inscriptionGroups.reduce((n,g)=>n+g.records.length,0);
        if(studentBadge)studentBadge.textContent='Doublons de fiches élèves : '+studentGroups.reduce((n,g)=>n+g.records.length,0);
        secretaryDuplicateRender();
        updateSecretaryDuplicateSelectedCount();
        if(status){
          const scope=[branch?secretaryBranchLabel(branch):'toutes les branches autorisées',year||'toutes les années'].join(' · ');
          status.textContent='Analyse terminée en '+((Date.now()-startedAt)/1000).toFixed(1)+' s : '+studentRecords.length+' fiche(s) élève et '+inscriptionRecords.length+' inscription(s) examinées · '+scope+'.';
        }
        return secretaryDuplicateState;
      }
      async function deleteOneSecretaryDuplicate(source,id){const key=source+'|'+id;const r=secretaryDuplicateState.records.find(x=>x.source===source&&x.id===id);if(!r)return;if(!confirm('Effacer « '+(r.name||'Élève')+' » ? L’enregistrement sera placé dans la Corbeille et pourra être restauré.'))return;try{await moveToSecretaryTrash(source,id,{source:'secretary-duplicates',reason:'Doublon d’élève / inscription détecté par l’analyse',label:r.name||id});secretaryDuplicateState.selected.delete(key);if(source==='students')studentsData=(studentsData||[]).filter(s=>s.id!==id);else inscriptionsData=(inscriptionsData||[]).filter(i=>i.id!==id);renderEnrolledStudents();await analyzeSecretaryStudentDuplicates();showNotification('Doublon placé dans la Corbeille.','success');}catch(e){console.error('Erreur suppression doublon:',e);showNotification('Erreur : '+e.message,'danger');}}
      async function deleteSelectedSecretaryDuplicates(){const keys=[...secretaryDuplicateState.selected];if(!keys.length){showNotification('Sélectionnez au moins un doublon à effacer.','warning');return;}const removesEveryRecord=secretaryDuplicateState.groups.some(group=>group.records.length>0&&group.records.every(r=>secretaryDuplicateState.selected.has(r.source+'|'+r.id)));if(removesEveryRecord){showNotification('Action bloquée : gardez au moins une fiche dans chaque groupe de doublons.','danger');return;}const labels=keys.map(k=>secretaryDuplicateState.records.find(r=>r.source+'|'+r.id===k)?.name).filter(Boolean);if(!confirm('Effacer '+keys.length+' enregistrement(s) sélectionné(s) ?\n\nIls seront déplacés dans la Corbeille et pourront être restaurés.\n\nVérifiez que vous avez conservé au moins un enregistrement de chaque groupe.'))return;let ok=0,errors=0;for(const key of keys){const [source,...idParts]=key.split('|'),id=idParts.join('|');try{const r=secretaryDuplicateState.records.find(x=>x.source===source&&x.id===id);if(!r)continue;const moved=await moveToSecretaryTrash(source,id,{source:'secretary-duplicates',reason:'Doublon d’élève / inscription sélectionné dans Secretary',label:r.name||id});if(moved){ok++;secretaryDuplicateState.selected.delete(key);if(source==='students')studentsData=(studentsData||[]).filter(s=>s.id!==id);else inscriptionsData=(inscriptionsData||[]).filter(i=>i.id!==id);}}catch(e){errors++;console.error('Suppression doublon',source,id,e);}}renderEnrolledStudents();await analyzeSecretaryStudentDuplicates();showNotification(ok+' enregistrement(s) placé(s) dans la Corbeille.'+(errors?' '+errors+' erreur(s).':''),errors?'warning':'success');}
      async function exportSecretaryDuplicatesExcel(){if(typeof XLSX==='undefined'){showNotification('La bibliothèque Excel n’est pas disponible.','danger');return;}if(!secretaryDuplicateState.records.length)await analyzeSecretaryStudentDuplicates();const records=secretaryDuplicateState.records;if(!records.length){showNotification('Aucun doublon à exporter.','info');return;}const rows=records.map((r,i)=>{const family=getSecretaryFamilyData(r.raw||{},r.source==='inscriptions-scolaires'?(r.raw||{}):null);return {Groupe:'G'+(secretaryDuplicateState.groups.findIndex(g=>g.records.some(x=>x.source===r.source&&x.id===r.id))+1),Nom:r.name||'',Source:r.sourceLabel||r.source,Branche:secretaryBranchLabel(r.branch),Classe:r.class||'','Chef de famille (Papa/Maman)':family.chef||r.parent||'','Téléphone chef':family.chefPhone||r.phone||'','Conjoint(e) / autre parent':family.conjoint||'','Téléphone conjoint(e)':family.conjointPhone||'',Date_de_naissance:r.dob||'',Année:secretaryDuplicateYear(r.year),Détection:(secretaryDuplicateState.groups.find(g=>g.records.some(x=>x.source===r.source&&x.id===r.id))?.reasons||[]).join(' | ')};});const summary=secretaryDuplicateState.groups.map((g,i)=>({Groupe:'G'+(i+1),Nom:g.records[0]?.name||'',Nombre:g.records.length,Source:g.records[0]?.sourceLabel||'',Branche:secretaryBranchLabel(g.records[0]?.branch||''),Classe:g.records[0]?.class||'',Année:secretaryDuplicateYear(g.records[0]?.year),Détection:g.reasons.join(' | '),Conserver_suggéré:'—'}));const wb=XLSX.utils.book_new();const ws=XLSX.utils.json_to_sheet(rows);const sw=XLSX.utils.json_to_sheet(summary);ws['!cols']=[{wch:9},{wch:32},{wch:18},{wch:16},{wch:13},{wch:26},{wch:16},{wch:16},{wch:13},{wch:28},{wch:24},{wch:38}];sw['!cols']=[{wch:9},{wch:32},{wch:12},{wch:18},{wch:16},{wch:13},{wch:13},{wch:38},{wch:30}];XLSX.utils.book_append_sheet(wb,ws,'Doublons');XLSX.utils.book_append_sheet(wb,sw,'Groupes');const year=document.getElementById('secretaryDuplicateYearFilter')?.value||getActiveSecretarySchoolYear();const stamp=new Date().toISOString().slice(0,10);XLSX.writeFile(wb,'Doublons_Eleves_'+year+'_'+stamp+'.xlsx');showNotification(records.length+' enregistrement(s) exporté(s) vers Excel.','success');}

      async function exportSecretaryEnrolledStudentsExcel(){
        const table=document.getElementById('enrolledStudentsTable');
        if(!table){showNotification('Liste des élèves inscrits introuvable.','warning');return;}
        if(typeof XLSX==='undefined'){showNotification('La bibliothèque Excel n’est pas disponible.','danger');return;}
        const trs=[...table.querySelectorAll('tr')].filter(tr=>tr.querySelector('td')&&!tr.innerText.includes('Aucune inscription'));
        if(!trs.length){showNotification('Aucun élève inscrit à exporter avec les filtres actuels.','warning');return;}
        const year=document.getElementById('enrolledAcademicYearFilter')?.value||getActiveSecretarySchoolYear();
        const branch=document.getElementById('enrolledBranchFilter')?.value||'';
        const originFilter=document.getElementById('enrolledExportOriginFilter')?.value||'comptable_index';
        const rows=[];
        trs.forEach((tr,i)=>{
          const td=[...tr.querySelectorAll('td')];
          const name=(td[0]?.innerText||'').split(/\r?\n/)[0].trim();
          const ref=(td[0]?.innerText||'').split(/\r?\n/)[1]?.trim()||'';
          let inscription=(inscriptionsData||[]).find(x =>
            (ref && [x.codeUnique,x.reference,x.registrationCode].some(v=>String(v||'').trim()===ref)) ||
            String(x.nomPrenom||x.name||'').trim().toLowerCase()===name.toLowerCase()
          ) || {};
          const student=findSecretaryExportStudent(inscription,name);
          rows.push(getSecretaryCompleteExportRecord(student,inscription,{
            'N°':i+1,
            'Nom affiché':name,
            'Branche affichée':(td[1]?.innerText||'').replace(/\s+/g,' ').trim(),
            'Classe affichée':(td[2]?.innerText||'').replace(/\s+/g,' ').trim(),
            'Année affichée':(td[4]?.innerText||'').replace(/\s+/g,' ').trim(),
            'Statut affiché':(td[5]?.innerText||'').replace(/\s+/g,' ').trim(),
            'Responsable validation affiché':(td[6]?.innerText||'').replace(/\s+/g,' ').trim()
          }));
        });
        const wb=XLSX.utils.book_new();
        const ws=XLSX.utils.json_to_sheet(rows);
        ws['!cols']=Object.keys(rows[0]||{}).map(key=>({wch:Math.min(36,Math.max(14,key.length+2))}));
        ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:rows.length,c:Math.max(0,Object.keys(rows[0]||{}).length-1)}})};
        XLSX.utils.book_append_sheet(wb,ws,'Toutes les informations');
        XLSX.writeFile(wb,'Eleves_Inscrits_Detail_Complet_'+(year||'Toutes_annees')+'_'+(originFilter||'toutes_origines')+'.xlsx');
        showNotification(rows.length+' élève(s) exporté(s) avec les champs enregistrés de la fiche et de l’inscription.','success');
      }

      function onEnrollmentBranchChange(id,branch){const i=inscriptionsData.find(x=>x.id===id),el=document.getElementById(`enrollClass-${id}`);if(el)el.innerHTML=getSecretaryClassOptions(branch,(i?.classe||i?.class||i?.niveauMaternelle||i?.niveauPrimaire||''));}
      function openEnrollmentAssignment(id){
        const i=(inscriptionsData||[]).find(x=>x.id===id);if(!i)return;
        document.getElementById('enrollmentAssignmentModal')?.remove();
        const st=getApprovedStudentProfile(i),allowed=getSecretaryAllowedEnrollmentBranches();
        const branch=getInscriptionBranchForSecretary(i),cls=getInscriptionClassForSecretary(i),year=getInscriptionYearForSecretary(i);
        const branches=allowed.length?allowed:SECRETARY_BRANCHES;
        const html=`<div class="modal fade" id="enrollmentAssignmentModal" tabindex="-1" aria-hidden="true"><div class="modal-dialog modal-dialog-centered"><div class="modal-content border-0" style="border-radius:18px;overflow:hidden"><div class="modal-header"><div><div class="small text-uppercase fw-bold" style="color:var(--eden-accent)">AFFECTATION SCOLAIRE</div><h5 class="modal-title mb-1">Classe et ann\u00e9e acad\u00e9mique</h5><small class="text-muted">${st?.name||i.nomPrenom||'\u00c9l\u00e8ve'}</small></div><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div><div class="modal-body"><input type="hidden" id="assignmentRegistrationId" value="${id}"><div class="row g-3"><div class="col-md-6"><label class="form-label">Branche *</label><select id="assignmentBranch" class="form-select">${branches.map(b=>`<option value="${b}">${secretaryBranchLabel(b)}</option>`).join('')}</select></div><div class="col-md-6"><label class="form-label">Classe *</label><select id="assignmentClass" class="form-select"></select></div><div class="col-12"><label class="form-label">Ann\u00e9e acad\u00e9mique *</label><select id="assignmentAcademicYear" class="form-select">${getSecretaryYearOptions(year)}</select></div></div><div id="assignmentMessage" class="small mt-3" style="display:none"></div></div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Annuler</button><button type="button" class="btn btn-primary" onclick="saveEnrollmentAssignment()"><i class="bi bi-check2-circle me-1"></i>Enregistrer</button></div></div></div></div>`;
        document.body.insertAdjacentHTML('beforeend',html);
        const be=document.getElementById('assignmentBranch');be.value=branches.includes(branch)?branch:branches[0];
        populateAssignmentClasses(be.value,cls);
        be.onchange=()=>populateAssignmentClasses(be.value,'');
        const modalEl=document.getElementById('enrollmentAssignmentModal');new bootstrap.Modal(modalEl).show();
      }
      function populateAssignmentClasses(branch,current=''){const e=document.getElementById('assignmentClass');if(!e)return;e.innerHTML=getSecretaryClassOptions(branch,current);}
      async function saveEnrollmentAssignment(){
        const id=document.getElementById('assignmentRegistrationId')?.value,b=secretaryNormalizeBranch(document.getElementById('assignmentBranch')?.value||''),c=document.getElementById('assignmentClass')?.value||'',y=document.getElementById('assignmentAcademicYear')?.value||'';
        const allowed=getSecretaryAllowedEnrollmentBranches(),msg=document.getElementById('assignmentMessage');
        if(!b||!c||!y){if(msg){msg.textContent='Branche, classe et année académique sont obligatoires.';msg.className='small mt-3 text-danger';msg.style.display='block';}return;}
        if(!allowed.includes(b)){if(msg){msg.textContent='Cette branche n\u2019est pas autoris\u00e9e pour ce compte secrétaire.';msg.className='small mt-3 text-danger';msg.style.display='block';}return;}
        try{const i=inscriptionsData.find(x=>x.id===id),st=findStudentForInscription(i),data={branche:b,branch:b,classe:c,class:c,anneeAcademique:y,academicYear:y,assignedAt:new Date().toISOString(),assignedBy:currentUser?.email||'Secr?tariat'};await database.ref(`inscriptions-scolaires/${id}`).update(data);if(st?.id)await database.ref(`students/${st.id}`).update({branch:b,class:c,classes:c,academicYear:y,anneeAcademique:y,updatedAt:new Date().toISOString()});showNotification(`\u00c9l\u00e8ve affect\u00e9 ? ${c} ? ${b} ? ${y}`,'success');bootstrap.Modal.getInstance(document.getElementById('enrollmentAssignmentModal'))?.hide();renderEnrolledStudents();}catch(e){if(msg){msg.textContent='Erreur lors de l?affectation : '+e.message;msg.className='small mt-3 text-danger';msg.style.display='block';}}}


      function generateAcademicYearOptions(currentYear) {
        const year = new Date().getFullYear();
        let options = '';
        for (let i = -1; i <= 4; i++) {
          const y = year + i;
          const nextY = y + 1;
          const label = `${y}-${nextY}`;
          const selected = currentYear === label ? 'selected' : '';
          options += `<option value="${label}" ${selected}>${label}</option>`;
        }
        return options;
      }

      function saveAcademicYearForInscription(inscriptionId, academicYear) {
        if (!academicYear) {
          alert('Veuillez sélectionner une année académique');
          return;
        }
        
        database.ref('inscriptions-scolaires/' + inscriptionId).update({ anneeAcademique: academicYear })
          .then(() => {
            showNotification(`Année académique ${academicYear} assignée avec succès`, 'success');
            renderEnrolledStudents();
          })
          .catch(err => {
            console.error('Erreur:', err);
            showNotification('Erreur lors de l\'assignation', 'danger');
          });
      }

      function authorizeInscription(inscriptionId) {
        const result = prompt('Entrez votre nom pour confirmer l\'autorisation:');
        if (!result) return;

        database.ref('inscriptions-scolaires/' + inscriptionId).update({
          authorizedBy: result,
          authorizedDate: new Date().toISOString()
        })
          .then(() => {
            showNotification('Inscription autorisée', 'success');
            renderEnrolledStudents();
          })
          .catch(err => showNotification('Erreur: ' + err.message, 'danger'));
      }

      function viewInscriptionDetails(inscriptionId) {
        const insc = inscriptionsData.find(i => i.id === inscriptionId);
        if (!insc) return;
        
        alert(`Détails de l'inscription:\n\nEnfant: ${insc.nomPrenom}\nClasse: ${insc.niveauMaternelle || insc.niveauPrimaire || '—'}\nBranche: ${insc.branche}\nParent: ${insc.chefNomPrenom}\nTéléphone: ${insc.chefTelephone}\nEmail: ${insc.chefEmail || '—'}\nAnnée académique: ${insc.anneeAcademique || '—'}`);
      }

      function populateImportClassSelect() {
        const classSelect = document.getElementById('importClassSelect');
        if (!classSelect) return;
        const branchSelect = document.getElementById('importBranchSelect');
        const selectedBranch = secretaryNormalizeBranch(branchSelect?.value || '');
        const previousValue = classSelect.value;
        const sourceClasses = Array.isArray(classesData) ? classesData : [];
        const branchClasses = selectedBranch ? sourceClasses.filter(c => {
          const classBranch = secretaryNormalizeBranch(c.branch || c.branche || c.branchName || c.schoolBranch || c.school_branch || '');
          return classBranch !== '' && classBranch === selectedBranch;
        }) : [];
        let options = selectedBranch
          ? '<option value="">-- Aucune classe (à assigner manuellement) --</option>'
          : '<option value="">-- Choisissez d’abord une branche --</option>';
        branchClasses.slice().sort((a, b) =>
          String(a.name || a.className || a.class || a.classe || a.id || '').localeCompare(
            String(b.name || b.className || b.class || b.classe || b.id || ''), 'fr'
          )
        ).forEach(c => {
          const name = String(c.name || c.className || c.class || c.classe || c.id || '').trim();
          if (!name) return;
          const value = name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const label = (name + (c.level ? ' (' + c.level + ')' : '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          options += '<option value="' + value + '">' + label + '</option>';
        });
        classSelect.innerHTML = options;
        classSelect.disabled = !selectedBranch || branchClasses.length === 0;
        if (previousValue && branchClasses.some(c =>
          normalizeImportedStudentValue(c.name || c.className || c.class || c.classe || c.id) === normalizeImportedStudentValue(previousValue)
        )) classSelect.value = previousValue;
        if (selectedBranch && branchClasses.length === 0) {
          classSelect.options[0].textContent = '-- Aucune classe enregistrée pour cette branche --';
        }
        classSelect.onchange = function() {
          const confirmButton = document.getElementById('confirmImportBtn');
          if (confirmButton) confirmButton.disabled = true;
          const summary = document.getElementById('importAnalysisSummary');
          if (summary && importedStudentsData.length) {
            summary.className = 'alert alert-info py-2 small';
            summary.textContent = 'Classe modifiée : cliquez sur « Analyser » pour actualiser le contrôle complet.';
          }
          const report = document.getElementById('importFullAuditReport');
          if (report) report.innerHTML = '';
        };
      }

      // Écouter les changements de branche pour recharger les classes
      if (document.getElementById('importBranchSelect')) {
        document.getElementById('importBranchSelect').addEventListener('change', function() {
          populateImportClassSelect();
          if (importedStudentsData.length && document.getElementById('importPreviewContainer')?.style.display !== 'none') {
            const confirmButton = document.getElementById('confirmImportBtn');
            if (confirmButton) confirmButton.disabled = true;
            const summary = document.getElementById('importAnalysisSummary');
            if (summary) { summary.className = 'alert alert-info py-2 small'; summary.textContent = 'Branche modifiée : cliquez sur « Analyser » pour actualiser le contrôle complet.'; }
            const report = document.getElementById('importFullAuditReport');
            if (report) report.innerHTML = '';
          }
        });
      }

      async function previewImportFile() {
        const fileInput = document.getElementById('importFileInput');
        const file = fileInput.files[0];
        
        if (!file) {
          document.getElementById('importFileInfo').textContent = 'Aucun fichier sélectionné';
          document.getElementById('importPreviewContainer').style.display = 'none';
          document.getElementById('confirmImportBtn').disabled = true;
          ['analyzeImportBtnTop', 'analyzeImportBtn'].forEach(id => { const btn = document.getElementById(id); if (btn) btn.disabled = true; });
          return;
        }

        try {
          // Diagnostic: vérifier que importStudentFile existe
          console.log('🔍 Type de importStudentFile:', typeof importStudentFile);
          console.log('📁 Fichier:', file.name, 'Taille:', file.size);
          
          // Utiliser les utilitaires avancés d'importation
          const result = await importStudentFile(file);
          
          // Diagnostic: afficher le résultat complet
          console.log('📊 Résultat de l\'import:', result);
          console.log('✅ Élèves valides:', result.students.length);
          console.log('❌ Lignes invalides:', result.invalidRows.length);
          if (result.invalidRows.length > 0) {
            console.log('   Détails des lignes invalides:', result.invalidRows);
          }

          if (!result.success) {
            document.getElementById('importFileInfo').textContent = result.message;
            document.getElementById('importPreviewContainer').style.display = 'none';
            document.getElementById('confirmImportBtn').disabled = true;
            ['analyzeImportBtnTop', 'analyzeImportBtn'].forEach(id => { const btn = document.getElementById(id); if (btn) btn.disabled = true; });
            return;
          }

          // Traiter les données valides
          importedStudentsData = result.students.map((student, idx) => ({
            index: idx + 1, name: student.fullName, classes: student.classes || 'À assigner',
            parent: student.parent || '', phone: student.phone || '', dob: student.birthDate || '',
            gender: student.gender || '', email: student.email || '',
            matchId: '', matchName: '', matchType: '', importAction: 'add'
          }));

          if (importedStudentsData.length === 0) {
            document.getElementById('importFileInfo').textContent = 'Aucune donnée valide trouvée dans le fichier.';
            document.getElementById('importPreviewContainer').style.display = 'none';
            document.getElementById('confirmImportBtn').disabled = true;
            return;
          }

          // Afficher l'aperçu
          filteredImportedStudents = importedStudentsData.slice(0, 50);
          displayImportPreview(filteredImportedStudents);
          
          // Message d'information
          let infoMsg = `<strong>${importedStudentsData.length}</strong> élève(s) analysé(s)`;
          // Les correspondances avec les élèves déjà enregistrés sont calculées à l'étape « Analyser ».
          // Ne pas appeler findImportStudentMatch ici : cette fonction n'existe pas dans ce module.
          const repeatedNames = importedStudentsData.filter((item,index,all) => all.some((other,otherIndex) => otherIndex < index && importNameSimilarity(item.name, other.name) >= 0.8)).length;
          if (repeatedNames > 0) infoMsg += `<br><small class="text-warning">⚠️ ${repeatedNames} nom(s) ressemblant(s) à d'autres lignes du fichier. Vérifiez les classes et dates de naissance avant de confirmer.</small>`;
          if (result.invalidRows && result.invalidRows.length > 0) {
            infoMsg += `<br><small class="text-warning">⚠️ ${result.invalidRows.length} ligne(s) ignorée(s) (données manquantes ou invalides)</small>`;
          }
          document.getElementById('importFileInfo').innerHTML = infoMsg;

          // Afficher les avertissements
          if (result.invalidRows && result.invalidRows.length > 0) {
            const warnings = result.invalidRows.slice(0, 5).map(row => 
              `<strong>Ligne ${row.row}:</strong> ${row.reason}`
            );
            if (result.invalidRows.length > 5) {
              warnings.push(`... et ${result.invalidRows.length - 5} autre(s) erreur(s)`);
            }
            document.getElementById('warningsList').innerHTML = warnings.map(w => `<li>${w}</li>`).join('');
            document.getElementById('importWarnings').style.display = 'block';
          } else {
            document.getElementById('importWarnings').style.display = 'none';
          }

          document.getElementById('importPreviewContainer').style.display = 'block';
          document.getElementById('confirmImportBtn').disabled = true;
          // Les boutons sont visibles et activés dès qu'un fichier a été lu avec succès.
          ['analyzeImportBtnTop', 'analyzeImportBtn'].forEach(id => { const btn = document.getElementById(id); if (btn) btn.disabled = false; });
          const summary = document.getElementById('importAnalysisSummary');
          if (summary) { summary.className = 'alert alert-info py-2 small'; summary.textContent = 'Fichier lu. Cliquez sur « Analyser » pour contrôler les correspondances, les classes et les enseignants.'; }
          const report = document.getElementById('importFullAuditReport');
          if (report) report.innerHTML = '';
          document.getElementById('confirmImportBtn').disabled = true;

        } catch (error) {
          console.error('Erreur lors du traitement du fichier:', error);
          document.getElementById('importFileInfo').textContent = 'Erreur: ' + error.message;
          document.getElementById('importPreviewContainer').style.display = 'none';
          document.getElementById('confirmImportBtn').disabled = true;
          ['analyzeImportBtnTop', 'analyzeImportBtn'].forEach(id => { const btn = document.getElementById(id); if (btn) btn.disabled = true; });
        }
      }

      function normalizeImportedStudentValue(value) {
        return String(value == null ? '' : value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      }

      function secretaryImportNameSimilarity(a, b) {
        const left = normalizeImportedStudentValue(a);
        const right = normalizeImportedStudentValue(b);
        if (!left || !right) return 0;
        if (left === right) return 1;
        const tokens = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
        const lt = tokens(a), rt = tokens(b);
        const rightSet = new Set(rt);
        const common = lt.filter(t => rightSet.has(t)).length;
        const tokenScore = (lt.length + rt.length) ? (2 * common / (lt.length + rt.length)) : 0;
        let previous = Array.from({length: left.length + 1}, (_, i) => i);
        for (let j = 1; j <= right.length; j++) {
          const current = [j];
          for (let i = 1; i <= left.length; i++) {
            current[i] = Math.min(current[i - 1] + 1, previous[i] + 1, previous[i - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
          }
          previous = current;
        }
        const editScore = 1 - previous[left.length] / Math.max(left.length, right.length, 1);
        return Math.max(editScore, tokenScore);
      }

      function getImportedStudentMatch(student, existingStudents, selectedBranch, selectedClass) {
        const name = String(student.name || student.fullName || student.nomPrenom || '').trim();
        const phone = normalizeImportedStudentValue(student.phone || student.telephone || student.parentPhone || '');
        const parent = normalizeImportedStudentValue(student.parent || student.parentName || student.nomParent || student.chefNomPrenom || '');
        const dob = normalizeImportedStudentValue(student.dob || student.birthDate || student.dateNaissance || '');
        const branch = typeof secretaryNormalizeBranch === 'function' ? secretaryNormalizeBranch(selectedBranch) : normalizeImportedStudentValue(selectedBranch);
        const wantedClass = normalizeImportedStudentValue(selectedClass || student.classes || student.class || student.classe || '');
        if (!normalizeImportedStudentValue(name)) return null;
        let best = null;
        for (const existing of existingStudents || []) {
          const oldBranchValue = existing.branch || existing.branche || existing.branchName || existing.schoolBranch || '';
          const oldBranch = typeof secretaryNormalizeBranch === 'function' ? secretaryNormalizeBranch(oldBranchValue) : normalizeImportedStudentValue(oldBranchValue);
          if (branch && oldBranch && oldBranch !== branch) continue;
          const oldName = existing.name || existing.fullName || existing.nomPrenom || existing.nom || existing.studentName || '';
          const similarity = secretaryImportNameSimilarity(name, oldName);
          const oldPhone = normalizeImportedStudentValue(existing.phone || existing.telephone || existing.parentPhone || existing.chefTelephone || '');
          const oldParent = normalizeImportedStudentValue(existing.parent || existing.parentName || existing.nomParent || existing.chefNomPrenom || '');
          const oldDob = normalizeImportedStudentValue(existing.dob || existing.birthDate || existing.dateNaissance || '');
          const oldClassValue = existing.class || existing.classe || existing.classes || existing.className || existing.classeDemandee || existing.niveauPrimaire || existing.niveauMaternelle || '';
          const oldClass = normalizeImportedStudentValue(Array.isArray(oldClassValue) ? oldClassValue.join(' ') : oldClassValue);
          const samePhone = !!phone && !!oldPhone && phone === oldPhone;
          const sameParent = !!parent && !!oldParent && parent === oldParent;
          const sameDob = !!dob && !!oldDob && dob === oldDob;
          const sameClass = !!wantedClass && !!oldClass && (wantedClass === oldClass || wantedClass.includes(oldClass) || oldClass.includes(wantedClass));
          let score = 0;
          if (similarity === 1) score += 58;
          else if (similarity >= 0.90) score += 52;
          else if (similarity >= 0.78) score += 42;
          else if (similarity >= 0.65) score += 30;
          else if (similarity >= 0.55) score += 18;
          if (samePhone) score += 22;
          if (sameParent) score += 14;
          if (sameDob) score += 14;
          if (sameClass) score += 20;
          if (branch && oldBranch && branch === oldBranch) score += 8;
          if (wantedClass && oldClass && !sameClass) score -= 8;
          if (similarity < 0.55 && !samePhone) continue;
          if (score < 35) continue;
          const candidate = {...existing, _matchScore:score, _matchSimilarity:Math.round(similarity * 100), _matchExactName:similarity === 1, _matchSameClass:sameClass, _matchClassName:Array.isArray(oldClassValue) ? oldClassValue.join(', ') : String(oldClassValue || ''), _matchSource:existing._matchSource || 'students'};
          if (!best || candidate._matchScore > best._matchScore) best = candidate;
        }
        return best;
      }

      // Recherche toutes les fiches plausibles, pas seulement la première portant un nom proche.
      // Les candidats sont classés selon plusieurs champs : nom, identifiant, téléphone,
      // parent/tuteur, date de naissance, classe, branche, année, courriel et sexe.
      function getImportedStudentMatches(student, records, selectedBranch, selectedClass, selectedYear) {
        const norm = normalizeImportedStudentValue;
        const name = String(student.name || student.fullName || student.nomPrenom || student.nom || '').trim();
        const phone = norm(student.phone || student.telephone || student.parentPhone || student.chefTelephone || '');
        const parent = norm(student.parent || student.parentName || student.nomParent || student.chefNomPrenom || '');
        const dob = norm(student.dob || student.birthDate || student.dateNaissance || '');
        const email = norm(student.email || student.parentEmail || student.chefEmail || '');
        const gender = norm(student.gender || student.sexe || student.sex || '');
        const code = norm(student.studentCode || student.codeEleve || student.matricule || student.registrationCode || student.admissionNumber || '');
        const branch = typeof secretaryNormalizeBranch === 'function' ? secretaryNormalizeBranch(selectedBranch) : norm(selectedBranch);
        const year = normalizeSecretarySchoolYear(selectedYear || student.academicYear || student.anneeAcademique || student.schoolYear || student.year || '');
        const wantedClassValue = selectedClass || student.classes || student.class || student.classe || '';
        const wantedClass = norm(Array.isArray(wantedClassValue) ? wantedClassValue.join(' ') : wantedClassValue);
        if (!norm(name)) return [];
        const candidates = [];
        for (const existing of records || []) {
          const oldBranchValue = existing.branch || existing.branche || existing.branchName || existing.schoolBranch || '';
          const oldBranch = typeof secretaryNormalizeBranch === 'function' ? secretaryNormalizeBranch(oldBranchValue) : norm(oldBranchValue);
          const oldYear = normalizeSecretarySchoolYear(existing.academicYear || existing.anneeAcademique || existing.schoolYear || existing.year || '');
          // Recherche globale : ne pas ignorer un élève parce qu'il est dans une autre branche/classe.
          const sameBranch = !!branch && !!oldBranch && oldBranch === branch;
          const differentBranch = !!branch && !!oldBranch && oldBranch !== branch;
          const oldName = existing.name || existing.fullName || existing.nomPrenom || existing.nom || existing.studentName || '';
          const similarity = secretaryImportNameSimilarity(name, oldName);
          const oldPhone = norm(existing.phone || existing.telephone || existing.parentPhone || existing.chefTelephone || '');
          const oldParent = norm(existing.parent || existing.parentName || existing.nomParent || existing.chefNomPrenom || '');
          const oldDob = norm(existing.dob || existing.birthDate || existing.dateNaissance || '');
          const oldEmail = norm(existing.email || existing.parentEmail || existing.chefEmail || '');
          const oldGender = norm(existing.gender || existing.sexe || existing.sex || '');
          const oldCode = norm(existing.studentCode || existing.codeEleve || existing.matricule || existing.registrationCode || existing.admissionNumber || '');
          const oldClassValue = existing.class || existing.classe || existing.classes || existing.className || existing.classeDemandee || existing.niveauPrimaire || existing.niveauMaternelle || '';
          const oldClassText = Array.isArray(oldClassValue) ? oldClassValue.join(', ') : String(oldClassValue || '');
          const oldClass = norm(oldClassText);
          const samePhone = !!phone && !!oldPhone && phone === oldPhone;
          const sameParent = !!parent && !!oldParent && parent === oldParent;
          const sameDob = !!dob && !!oldDob && dob === oldDob;
          const sameEmail = !!email && !!oldEmail && email === oldEmail;
          const sameCode = !!code && !!oldCode && code === oldCode;
          const sameGender = !!gender && !!oldGender && gender === oldGender;
          const sameYear = !!year && !!oldYear && year === oldYear;
          const sameClass = !!wantedClass && !!oldClass && (wantedClass === oldClass || wantedClass.includes(oldClass) || oldClass.includes(wantedClass));
          let score = 0;
          if (similarity === 1) score += 58;
          else if (similarity >= 0.90) score += 52;
          else if (similarity >= 0.78) score += 42;
          else if (similarity >= 0.65) score += 30;
          else if (similarity >= 0.55) score += 18;
          if (sameCode) score += 35;
          if (samePhone) score += 22;
          if (sameParent) score += 14;
          if (sameDob) score += 14;
          if (sameEmail) score += 12;
          if (sameClass) score += 20;
          if (sameGender) score += 2;
          if (sameBranch) score += 8;
          if (differentBranch) score -= 12;
          if (year && oldYear && sameYear) score += 4;
          if (year && oldYear && !sameYear) score -= 4;
          if (wantedClass && oldClass && !sameClass) score -= 8;
          if (phone && oldPhone && !samePhone) score -= 8;
          if (parent && oldParent && !sameParent) score -= 6;
          if (dob && oldDob && !sameDob) score -= 12;
          if (similarity < 0.55 && !samePhone && !sameCode) continue;
          if (score < 35) continue;
          candidates.push({
            ...existing,
            _matchScore: score,
            _matchSimilarity: Math.round(similarity * 100),
            _matchExactName: similarity === 1,
            _matchSameClass: sameClass,
            _matchSameBranch: sameBranch,
            _matchDifferentBranch: differentBranch,
            _matchClassName: oldClassText,
            _matchSource: existing._matchSource || 'students',
            _matchFieldAgreement: {name: similarity === 1, code: sameCode, phone: samePhone, parent: sameParent, dob: sameDob, email: sameEmail, gender: sameGender, class: sameClass, branch: sameBranch, year: sameYear}
          });
        }
        candidates.sort((a, b) => b._matchScore - a._matchScore);
        return candidates.slice(0, 5);
      }

      function secretaryImportAuditNormalize(value) {
        return normalizeImportedStudentValue(value || '');
      }

      function secretaryImportStudentName(student) {
        return student && (student.name || student.fullName || student.nomPrenom || student.nom || student.studentName || '');
      }

      function secretaryImportStudentClasses(student) {
        const raw = student && (student.classes || student.class || student.classe || student.niveauPrimaire || student.niveauMaternelle || student.className || '');
        return (Array.isArray(raw) ? raw : String(raw || '').split(/[,;|]/)).map(v => String(v || '').trim()).filter(Boolean);
      }

      function secretaryImportBranch(student) {
        return student && (student.branch || student.branche || student.branchName || student.schoolBranch || '');
      }

      function secretaryImportYear(student) {
        return normalizeSecretarySchoolYear(student && (student.academicYear || student.anneeAcademique || student.schoolYear || student.year || ''));
      }

      function secretaryImportRenderAudit(items, counts, classIssues, missingTeachers, absentFromFile, branch, year) {
        const box = document.getElementById('importFullAuditReport');
        if (!box) return;
        const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        const cards = [
          ['Élèves contrôlés', counts.total, 'primary'],
          ['Absents du fichier', absentFromFile.length, 'warning'],
          ['Classes inexistantes / non définies', classIssues.length, 'danger'],
          ['Sans enseignant assigné', missingTeachers.length, 'warning']
        ];
        const allRows = [];
        absentFromFile.forEach(s => allRows.push({name: secretaryImportStudentName(s), cls: secretaryImportStudentClasses(s).join(', ') || 'Aucune classe', issue: 'Élève existant absent du fichier importé', branch: secretaryImportBranch(s)}));
        classIssues.forEach(x => allRows.push({name: x.name, cls: x.cls, issue: x.issue, branch: x.branch}));
        missingTeachers.forEach(x => allRows.push({name: x.name, cls: x.cls, issue: 'Aucun enseignant assigné à la classe / à l’élève', branch: x.branch}));
        const unique = new Map();
        allRows.forEach(r => unique.set([secretaryImportAuditNormalize(r.name), secretaryImportAuditNormalize(r.cls), r.issue].join('|'), r));
        const rows = [...unique.values()];
        const cardHtml = cards.map(c => '<div class="col-6 col-lg-3"><div class="border rounded p-2 h-100"><div class="small text-muted">'+esc(c[0])+'</div><div class="fs-4 fw-bold text-'+c[2]+'">'+c[1]+'</div></div></div>').join('');
        const table = rows.length ? '<div class="table-responsive mt-3" style="max-height:340px;overflow:auto"><table class="table table-sm table-bordered table-striped align-middle"><thead class="table-light"><tr><th>Élève</th><th>Classe(s)</th><th>Branche</th><th>Problème détecté</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name || 'Nom manquant')+'</td><td>'+esc(r.cls)+'</td><td>'+esc(r.branch || '—')+'</td><td><span class="badge bg-warning text-dark">'+esc(r.issue)+'</span></td></tr>').join('')+'</tbody></table></div>' : '<div class="alert alert-success mt-3 mb-0">Aucune anomalie parmi les contrôles demandés pour cette branche et cette année.</div>';
        box.innerHTML = '<div class="border rounded p-3"><h6 class="fw-bold mb-2"><i class="bi bi-clipboard2-check me-1"></i>Analyse complète des listes enregistrées</h6><div class="small text-muted mb-3">Branche : '+esc(branch)+' · Année : '+esc(year)+' · Les lignes signalées sont à vérifier/corriger dans Gestion académique et les affectations.</div><div class="row g-2">'+cardHtml+'</div>'+table+'</div>';
        window.__lastSecretaryStudentImportAudit = {branch, year, counts, absentFromFile: absentFromFile.map(secretaryImportStudentName), classIssues, missingTeachers, issueCount: rows.length};
      }

      async function analyzeImportedStudents() {
        if (!importedStudentsData.length) { showNotification('Sélectionnez d’abord un fichier contenant des élèves.', 'warning'); return; }
        const branch = document.getElementById('importBranchSelect').value;
        const year = document.getElementById('importAcademicYearSelect')?.value || getActiveSecretarySchoolYear();
        if (!branch) { showNotification('Choisissez une branche avant de lancer l’analyse.', 'warning'); return; }
        const button = document.getElementById('analyzeImportBtn');
        const summary = document.getElementById('importAnalysisSummary');
        const confirmButton = document.getElementById('confirmImportBtn');
        if (button) { button.disabled = true; button.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Analyse complète...'; }
        if (confirmButton) confirmButton.disabled = true;
        try {
          const [studentsSnap, classesSnap, usersSnap, enrollmentsSnap] = await Promise.all([
            database.ref('students').once('value'),
            database.ref('classes').once('value'),
            database.ref('users').once('value'),
            database.ref('inscriptions-scolaires').once('value')
          ]);
          const existingStudents = [];
          studentsSnap.forEach(child => existingStudents.push({ id: child.key, ...(child.val() || {}) }));
          const allClasses = [];
          classesSnap.forEach(child => allClasses.push({ id: child.key, ...(child.val() || {}) }));
          const allUsers = [];
          usersSnap.forEach(child => { const u = child.val() || {}; if (u.role === 'teacher') allUsers.push({id:child.key, uid:child.key, ...u}); });
          const allEnrollments = [];
          enrollmentsSnap.forEach(child => allEnrollments.push({id:child.key, ...(child.val() || {})}));

          let exact = 0, possible = 0, newCount = 0, enrollmentMatches = 0;
          importedStudentsData.forEach(student => {
            const wantedClass = document.getElementById('importClassSelect')?.value || student.classes || student.class || student.classe || '';
            const matches = getImportedStudentMatches(student, existingStudents, branch, wantedClass, year);
            const enrollmentCandidates = getImportedStudentMatches(student, allEnrollments, branch, wantedClass, year);
            const match = matches[0] || null;
            const enrollmentMatch = enrollmentCandidates[0] || null;
            student.matchCandidates = matches;
            student.enrollmentCandidates = enrollmentCandidates;
            student.matchId = match ? String(match.id || '') : '';
            student.matchName = match ? (match.name || match.fullName || match.nomPrenom || match.nom || 'Élève existant') : '';
            student.matchClass = match ? (match._matchClassName || '') : '';
            student.matchScore = match ? Math.min(100, match._matchScore) : 0;
            student.matchSimilarity = match ? match._matchSimilarity : 0;
            student.matchType = match ? (match._matchExactName ? 'Nom exact' : 'Nom similaire') + (match._matchSameClass ? ' · classe identique' : (student.matchClass ? ' · classe différente' : '')) + ' · confiance ' + student.matchScore + '%' : '';
            student.enrollmentMatch = enrollmentMatch ? {
              id: String(enrollmentMatch.id || ''),
              name: enrollmentMatch.name || enrollmentMatch.nomPrenom || enrollmentMatch.nom || enrollmentMatch.fullName || 'Inscription existante',
              className: enrollmentMatch.classe || enrollmentMatch.class || enrollmentMatch.classes || enrollmentMatch.classeDemandee || '',
              parent: enrollmentMatch.parent || enrollmentMatch.parentName || enrollmentMatch.nomParent || enrollmentMatch.chefNomPrenom || '',
              phone: enrollmentMatch.phone || enrollmentMatch.telephone || enrollmentMatch.parentPhone || enrollmentMatch.chefTelephone || '',
              dob: enrollmentMatch.dob || enrollmentMatch.birthDate || enrollmentMatch.dateNaissance || '',
              branch: enrollmentMatch.branch || enrollmentMatch.branche || enrollmentMatch.branchName || '',
              year: enrollmentMatch.academicYear || enrollmentMatch.anneeAcademique || enrollmentMatch.schoolYear || enrollmentMatch.year || '',
              score: Math.min(100, enrollmentMatch._matchScore)
            } : null;
            const nextScore = matches[1] ? matches[1]._matchScore : 0;
            const matchEvidence = match && match._matchFieldAgreement || {};
            const hasIndependentIdentityEvidence = !!match && (matchEvidence.code || matchEvidence.phone || (match._matchExactName && (matchEvidence.parent || matchEvidence.dob) && match._matchSameClass));
            const unambiguousStrongMatch = !!match && !match._matchDifferentBranch && hasIndependentIdentityEvidence && match._matchScore >= 65 && (!nextScore || match._matchScore - nextScore >= 12);
            if (!match && enrollmentMatch) enrollmentMatches++;
            student.importAction = student._actionChosen ? student.importAction : (unambiguousStrongMatch ? 'update' : (match || enrollmentMatch ? 'skip' : 'add'));
            if (match && match._matchExactName) exact++;
            else if (match) possible++;
            else if (!enrollmentMatch) newCount++;
          });
          displayImportPreview(importedStudentsData);

          const branchKey = secretaryImportAuditNormalize(branch);
          const yearKey = normalizeSecretarySchoolYear(year || '');
          const inScope = s => {
            const b = secretaryImportAuditNormalize(secretaryImportBranch(s));
            const y = secretaryImportYear(s);
            return (!b || b === branchKey) && (!y || !yearKey || y === yearKey);
          };
          const scopeStudents = existingStudents.filter(inScope);
          const scopeEnrollments = allEnrollments.filter(inScope);
          // Merge student profiles and enrollment-only pupils so the audit doesn't hide records.
          const allRecords = [];
          const seen = new Set();
          const addRecord = (record, source) => {
            const name = secretaryImportStudentName(record);
            const linkedStudentId = String(record.studentId || record.student_id || record.eleveId || record.studentKey || record.idEleve || '');
            const id = source === 'Inscription' && linkedStudentId ? linkedStudentId : String(record.id || linkedStudentId || record.code || '');
            const key = id ? 'id:'+id : 'name:'+secretaryImportAuditNormalize(name);
            if (!name && !id) return;
            if (seen.has(key)) {
              const old = allRecords.find(x => x._auditKey === key);
              if (old) { old._sources.push(source); old._raws.push(record); }
              return;
            }
            seen.add(key); allRecords.push({...record, _auditKey:key, _sources:[source], _raws:[record]});
          };
          scopeStudents.forEach(s => addRecord(s, 'Fiche élève'));
          scopeEnrollments.forEach(s => addRecord(s, 'Inscription'));
          const selectedImportClassForAudit = document.getElementById('importClassSelect')?.value || '';
          const absentFromFile = allRecords.filter(systemRecord => {
            const name = secretaryImportStudentName(systemRecord);
            if (!name) return false;
            // Une différence mineure d'orthographe ne doit pas créer un faux élève « absent ».
            return !importedStudentsData.some(imported =>
              getImportedStudentMatches(imported, [systemRecord], branch, selectedImportClassForAudit, year)[0]
            );
          });
          const validClasses = allClasses.filter(c => {
            const cy = normalizeSecretarySchoolYear(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '');
            const cb = secretaryImportAuditNormalize(c.branch || c.branche || c.branchName || c.schoolBranch || '');
            return (!cy || !yearKey || cy === yearKey) && (!cb || cb === branchKey);
          });
          const classMap = new Map(validClasses.map(c => [secretaryImportAuditNormalize(c.name || c.className || c.class || c.classe || c.id), c]));
          const teacherIds = new Set(allUsers.flatMap(t => [String(t.id || ''), String(t.uid || '')]).filter(Boolean));
          const teacherClasses = new Set();
          allUsers.forEach(t => {
            const tb = secretaryImportAuditNormalize(t.branch || t.branche || '');
            if (tb && tb !== branchKey) return;
            const raw = Array.isArray(t.classes) ? t.classes : String(t.classes || t.class || '').split(/[,;|]/);
            raw.forEach(c => { const k = secretaryImportAuditNormalize(c); if (k) teacherClasses.add(k); });
          });
          const classIssues = [];
          const missingTeachers = [];
          const audited = new Set();
          allRecords.forEach(s => {
            const name = secretaryImportStudentName(s) || 'Nom manquant';
            const classes = secretaryImportStudentClasses(s);
            const studentBranch = secretaryImportBranch(s);
            const key = secretaryImportAuditNormalize(name)+'|'+classes.map(secretaryImportAuditNormalize).join(',');
            if (audited.has(key)) return; audited.add(key);
            if (!classes.length) classIssues.push({name, cls:'—', branch:studentBranch, issue:'Aucune classe assignée'});
            classes.forEach(cls => {
              const classKey = secretaryImportAuditNormalize(cls);
              const classRecord = classMap.get(classKey);
              if (!classRecord) classIssues.push({name, cls, branch:studentBranch, issue:'Classe inexistante ou non définie pour la branche/année'});
              const directTeacher = String(s.teacherId || s.teacherUid || s.assignedTeacherId || '');
              const directValid = directTeacher && teacherIds.has(directTeacher);
              const recordTeacher = classRecord && (classRecord.teacherId || classRecord.teacherUid || classRecord.assignedTeacherId || classRecord.teacher);
              const classTeacherValid = recordTeacher && (teacherIds.has(String(recordTeacher)) || allUsers.some(t => secretaryImportAuditNormalize(t.name || t.displayName) === secretaryImportAuditNormalize(recordTeacher)));
              if (!directValid && !classTeacherValid && !teacherClasses.has(classKey)) missingTeachers.push({name, cls, branch:studentBranch});
            });
          });
          // Contrôler aussi les lignes du fichier avant leur sauvegarde.
          const selectedImportClass = document.getElementById('importClassSelect')?.value || '';
          importedStudentsData.forEach(student => {
            const name = student.name || 'Nom manquant';
            const chosenClass = String(selectedImportClass || student.classes || '').trim();
            const studentClasses = chosenClass && chosenClass !== 'À assigner' ? [chosenClass] : [];
            if (!studentClasses.length) {
              classIssues.push({name, cls:'—', branch, issue:'Aucune classe assignée dans le fichier / formulaire'});
              missingTeachers.push({name, cls:'—', branch});
              return;
            }
            studentClasses.forEach(cls => {
              const key = secretaryImportAuditNormalize(cls);
              const classRecord = classMap.get(key);
              if (!classRecord) classIssues.push({name, cls, branch, issue:'Classe importée inexistante ou non définie pour la branche/année'});
              const teacherRef = classRecord && (classRecord.teacherId || classRecord.teacherUid || classRecord.assignedTeacherId || classRecord.teacher);
              const teacherAssigned = !!teacherRef && (teacherIds.has(String(teacherRef)) || allUsers.some(t => secretaryImportAuditNormalize(t.name || t.displayName) === secretaryImportAuditNormalize(teacherRef)));
              if (!teacherAssigned && !teacherClasses.has(key)) missingTeachers.push({name, cls, branch});
            });
          });
          const counts = {total: allRecords.length};
          secretaryImportRenderAudit([], counts, classIssues, missingTeachers, absentFromFile, branch, yearKey || year);
          const issues = absentFromFile.length + classIssues.length + missingTeachers.length;
          if (summary) {
            summary.className = 'alert ' + (possible || issues ? 'alert-warning' : 'alert-success') + ' py-2 small';
            summary.textContent = importedStudentsData.length + ' élève(s) du fichier analysé(s) intégralement — ' + exact + ' nom(s) exact(s), ' + possible + ' correspondance(s) probable(s) par nom/classe/parent/téléphone/date de naissance, ' + newCount + ' nouveau/nouveaux élève(s), ' + enrollmentMatches + ' inscription(s) correspondante(s) sans fiche élève liée. Contrôle système : ' + allRecords.length + ' enregistrement(s), ' + absentFromFile.length + ' absent(s) du fichier, ' + classIssues.length + ' problème(s) de classe, ' + missingTeachers.length + ' sans enseignant. Vérifiez la correspondance avant de choisir une action pour chaque ligne.';
          }
          if (confirmButton) confirmButton.disabled = false;
        } catch (error) {
          console.error('Erreur d’analyse complète des élèves importés :', error);
          if (summary) { summary.className = 'alert alert-danger py-2 small'; summary.textContent = 'Échec de l’analyse complète : ' + (error.message || error); }
          if (confirmButton) confirmButton.disabled = true;
        } finally {
          if (button) { button.disabled = false; button.innerHTML = '<i class="bi bi-search me-1"></i>Analyser'; }
        }
      }

      function secretaryImportSystemRecordCard(record, index, sourceLabel) {
        const esc = value => String(value == null || value === '' ? '—' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        const name = secretaryImportStudentName(record) || 'Nom non renseigné';
        const classValue = record._matchClassName || secretaryImportStudentClasses(record).join(', ') || record.classeDemandee || '';
        const parent = record.parent || record.parentName || record.nomParent || record.chefNomPrenom || '';
        const phone = record.phone || record.telephone || record.parentPhone || record.chefTelephone || '';
        const dob = record.dob || record.birthDate || record.dateNaissance || '';
        const gender = record.gender || record.sexe || record.sex || '';
        const branch = secretaryImportBranch(record);
        const year = record.academicYear || record.anneeAcademique || record.schoolYear || record.year || '';
        const email = record.email || record.parentEmail || record.chefEmail || '';
        const code = record.studentCode || record.codeEleve || record.matricule || record.registrationCode || record.admissionNumber || '';
        const agreement = record._matchFieldAgreement || {};
        const checks = [
          ['Nom', agreement.name], ['Classe', agreement.class], ['Parent', agreement.parent],
          ['Téléphone', agreement.phone], ['Naissance', agreement.dob], ['Courriel', agreement.email],
          ['Code', agreement.code], ['Sexe', agreement.gender], ['Branche', agreement.branch], ['Année', agreement.year]
        ].filter(item => item[1] !== undefined).map(item => '<span class="badge '+(item[1] ? 'bg-success' : 'bg-secondary')+' me-1 mb-1">'+esc(item[0])+': '+(item[1] ? 'OK' : 'différent/non confirmé')+'</span>').join('');
        return '<div class="border rounded p-2 mb-2 bg-light" style="min-width:270px">' +
          '<div class="d-flex justify-content-between align-items-start gap-2"><strong>' + esc(index === 0 ? 'Meilleure correspondance' : 'Autre correspondance '+(index+1)) + ': ' + esc(name) + '</strong><span class="badge '+(Number(record._matchScore || 0) >= 75 ? 'bg-success' : 'bg-warning text-dark')+'">'+esc(Math.min(100, Number(record._matchScore || 0)))+'%</span></div>' +
          '<div class="small text-muted mb-1">Source : '+esc(sourceLabel || record._matchSource || 'Système')+' · ID : '+esc(record.id || record.studentId || record.code || 'non disponible')+'</div>' +
          '<div class="small">Classe : <strong>'+esc(classValue)+'</strong> · Parent/tuteur : <strong>'+esc(parent)+'</strong><br>Téléphone : <strong>'+esc(phone)+'</strong> · Naissance : <strong>'+esc(dob)+'</strong><br>Sexe : <strong>'+esc(gender)+'</strong> · Branche : <strong>'+esc(branch)+'</strong><br>Année : <strong>'+esc(year)+'</strong> · Courriel : <strong>'+esc(email)+'</strong> · Code : <strong>'+esc(code)+'</strong></div>' +
          (checks ? '<div class="mt-2">'+checks+'</div>' : '') +
          '</div>';
      }

      function displayImportPreview(data) {
        const tableBody = document.getElementById('importPreviewTable');
        if (!tableBody) return;
        const esc = value => String(value == null || value === '' ? '—' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        const val = (obj, keys) => { for (const key of keys) if (obj && obj[key] != null && String(obj[key]).trim() !== '') return obj[key]; return ''; };
        const badge = (label, ok) => '<span class="badge rounded-pill '+(ok ? 'text-bg-success' : 'text-bg-light border text-secondary')+' me-1 mb-1">'+esc(label)+'</span>';
        const field = (label, value) => '<div class="small mb-1"><span class="text-secondary">'+esc(label)+'</span><div class="fw-semibold text-break">'+esc(value || '—')+'</div></div>';
        tableBody.innerHTML = '';
        data.forEach(student => {
          const row = document.createElement('tr');
          const idx = Number(student.index || 1) - 1;
          const candidates = Array.isArray(student.matchCandidates) ? student.matchCandidates : [];
          const enrollments = Array.isArray(student.enrollmentCandidates) ? student.enrollmentCandidates : [];
          const chosenId = String(student.matchChosenId || student.matchId || '');
          const chosen = candidates.find(c => String(c.id || '') === chosenId) || candidates[0] || null;
          const importedName = val(student, ['name','fullName','nomPrenom','nom']);
          const importedClass = val(student, ['classes','class','classe']) || document.getElementById('importClassSelect')?.value || '';
          const importedParent = val(student, ['parent','parentName','nomParent','chefNomPrenom']);
          const importedPhone = val(student, ['phone','telephone','parentPhone','chefTelephone']);
          const importedDob = val(student, ['dob','birthDate','dateNaissance']);
          const importedCode = val(student, ['studentCode','codeEleve','matricule','registrationCode','admissionNumber']);
          const importedEmail = val(student, ['email','parentEmail','chefEmail']);
          const importedGender = val(student, ['gender','sexe','sex']);
          const oldName = chosen ? secretaryImportStudentName(chosen) : '';
          const oldClass = chosen ? (chosen._matchClassName || secretaryImportStudentClasses(chosen).join(', ')) : '';
          const oldParent = chosen ? val(chosen, ['parent','parentName','nomParent','chefNomPrenom']) : '';
          const oldPhone = chosen ? val(chosen, ['phone','telephone','parentPhone','chefTelephone']) : '';
          const oldDob = chosen ? val(chosen, ['dob','birthDate','dateNaissance']) : '';
          const oldCode = chosen ? val(chosen, ['studentCode','codeEleve','matricule','registrationCode','admissionNumber']) : '';
          const oldEmail = chosen ? val(chosen, ['email','parentEmail','chefEmail']) : '';
          const oldGender = chosen ? val(chosen, ['gender','sexe','sex']) : '';
          const score = chosen ? Math.min(100, Number(chosen._matchScore || 0)) : 0;
          const gap = chosen && candidates[1] ? Number(chosen._matchScore || 0) - Number(candidates[1]._matchScore || 0) : 100;
          const agreement = chosen && chosen._matchFieldAgreement || {};
          const identitySafe = !!chosen && !chosen._matchDifferentBranch && ((agreement.code) || (agreement.phone) || (chosen._matchExactName && (chosen._matchSameClass || agreement.parent || agreement.dob) && gap >= 8));
          const confidence = !chosen ? 'Nouveau / introuvable' : (chosen._matchDifferentBranch ? 'Élève déjà trouvé dans une autre branche' : (identitySafe && score >= 65 ? 'Correspondance fiable' : (score >= 55 ? 'À vérifier' : 'Correspondance faible')));
          const confidenceClass = !chosen ? 'text-bg-primary' : (identitySafe && score >= 65 ? 'text-bg-success' : 'text-bg-warning');
          const action = student.importAction || (chosen || enrollments.length ? 'skip' : 'add');
          const actionOptions = chosen
            ? '<option value="skip" '+(action==='skip'?'selected':'')+'>Ne rien modifier</option><option value="update" '+(action==='update'?'selected':'')+'>Mettre à jour la fiche choisie</option><option value="overwrite" '+(action==='overwrite'?'selected':'')+'>Remplacer les champs importés</option><option value="add" '+(action==='add'?'selected':'')+'>Ajouter comme nouvel élève</option>'
            : '<option value="add" '+(action==='add'?'selected':'')+'>Ajouter comme nouvel élève</option><option value="skip" '+(action==='skip'?'selected':'')+'>Ne rien importer</option>';
          const candidateSelect = candidates.length > 1
            ? '<label class="small fw-semibold d-block mt-2" for="importMatchCandidate-'+idx+'">Autre fiche possible</label><select id="importMatchCandidate-'+idx+'" class="form-select form-select-sm import-match-candidate" data-import-index="'+idx+'">'+candidates.map(c=>'<option value="'+esc(c.id||'')+'" '+(String(c.id||'')===String(chosen.id||'')?'selected':'')+'>'+esc(secretaryImportStudentName(c)+' · '+(c._matchClassName||'classe inconnue')+' · '+Math.min(100,Number(c._matchScore||0))+' pts · ID '+(c.id||'—'))+'</option>').join('')+'</select>'
            : '';
          const systemPanel = chosen
            ? '<div class="p-3 rounded-3 border bg-white h-100"><div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2"><div class="fw-bold"><i class="bi bi-database-check me-1"></i>Fiche trouvée dans le système</div><span class="badge '+confidenceClass+'">'+esc(confidence)+'</span></div><div class="row g-2"><div class="col-6">'+field('Nom complet',oldName)+field('Classe actuelle',oldClass)+field('Parent / tuteur',oldParent)+field('Téléphone',oldPhone)+'</div><div class="col-6">'+field('Date de naissance',oldDob)+field('Code élève',oldCode)+field('Courriel',oldEmail)+field('Sexe',oldGender)+'</div></div><div class="d-flex align-items-center gap-2 mt-2"><div class="progress flex-grow-1" style="height:7px"><div class="progress-bar '+(identitySafe?'bg-success':'bg-warning')+'" style="width:'+score+'%"></div></div><span class="small fw-bold">'+score+' pts</span></div><div class="small text-secondary mt-1">'+(identitySafe?'Plusieurs indices concordent. Vérifiez tout de même les champs avant modification.':'La ressemblance seule ne suffit pas pour modifier automatiquement. Contrôlez les informations.')+'</div>'+candidateSelect+'</div>'
            : (enrollments.length ? '<div class="p-3 rounded-3 border border-warning bg-white h-100"><div class="fw-bold text-warning-emphasis mb-2"><i class="bi bi-exclamation-triangle me-1"></i>Inscription similaire, fiche élève non confirmée</div>'+enrollments.slice(0,2).map(e=>'<div class="small border-top py-2"><strong>'+esc(secretaryImportStudentName(e))+'</strong> · '+esc(secretaryImportStudentClasses(e).join(', ')||e.classe||e.class||'classe inconnue')+' · '+Math.min(100,Number(e._matchScore||0))+' pts</div>').join('')+'<div class="small text-secondary">Vérifiez cette inscription pour éviter un doublon.</div></div>' : '<div class="p-3 rounded-3 border border-primary-subtle bg-white h-100"><div class="fw-bold text-primary mb-2"><i class="bi bi-person-plus me-1"></i>Aucune fiche fiable trouvée</div><div class="small text-secondary">Le système ne trouve pas de candidat assez proche. Vérifiez le nom, le code, le téléphone et la classe avant de créer une nouvelle fiche.</div></div>');
          const signals = chosen ? [['Nom',agreement.name],['Classe',agreement.class],['Parent',agreement.parent],['Téléphone',agreement.phone],['Naissance',agreement.dob],['Code',agreement.code]].map(x=>badge(x[0],!!x[1])).join('') : badge('Pas de fiche candidate',false);
          row.innerHTML = '<td colspan="7" class="p-2 p-md-3"><article class="student-import-card border rounded-4 p-3 shadow-sm"><div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3"><div class="d-flex align-items-center gap-2"><span class="badge text-bg-dark rounded-pill">#'+esc(student.index || '')+'</span><div><div class="fw-bold">'+esc(importedName||'Nom manquant')+'</div><div class="small text-secondary">Comparaison import ↔ base scolaire</div></div></div><span class="badge '+confidenceClass+'">'+esc(confidence)+'</span></div><div class="row g-3"><div class="col-12 col-xl-6"><div class="p-3 rounded-3 border bg-body-tertiary h-100"><div class="fw-bold mb-2"><i class="bi bi-file-earmark-spreadsheet me-1"></i>Données du fichier importé</div><div class="row g-2"><div class="col-6">'+field('Nom complet',importedName)+field('Classe demandée',importedClass)+field('Parent / tuteur',importedParent)+field('Téléphone',importedPhone)+'</div><div class="col-6">'+field('Date de naissance',importedDob)+field('Code élève',importedCode)+field('Courriel',importedEmail)+field('Sexe',importedGender)+'</div></div></div></div><div class="col-12 col-xl-6">'+systemPanel+'</div></div><div class="mt-3"><div class="small fw-semibold mb-1">Indices de comparaison</div>'+signals+'</div><div class="d-flex flex-wrap align-items-end justify-content-between gap-3 mt-3 pt-3 border-top"><div class="flex-grow-1" style="min-width:220px"><label class="form-label small fw-bold mb-1" for="import-action-'+idx+'">Action à appliquer</label><select id="import-action-'+idx+'" class="form-select form-select-sm import-student-action" data-import-index="'+idx+'">'+actionOptions+'</select></div><div class="small text-secondary" style="max-width:360px">'+(chosen?'ID système : '+esc(chosen.id||'non disponible')+' · Ne modifiez la fiche qu’après vérification.':'Vérifiez l’absence de doublon avant de choisir « Ajouter ».')+'</div></div></article></td>';
          tableBody.appendChild(row);
        });
        tableBody.querySelectorAll('.import-student-action').forEach(select => select.addEventListener('change', () => {
          const student = importedStudentsData[Number(select.dataset.importIndex)];
          if (student) { student.importAction = select.value; student._actionChosen = true; }
        }));
        tableBody.querySelectorAll('.import-match-candidate').forEach(select => select.addEventListener('change', () => {
          const student = importedStudentsData[Number(select.dataset.importIndex)];
          if (!student) return;
          const chosen = (student.matchCandidates || []).find(candidate => String(candidate.id || '') === String(select.value));
          if (!chosen) return;
          student.matchChosenId = String(chosen.id || '');
          student.matchId = String(chosen.id || '');
          student.matchName = secretaryImportStudentName(chosen) || 'Élève existant';
          student.matchClass = chosen._matchClassName || '';
          student.matchScore = Math.min(100, Number(chosen._matchScore || 0));
          student.matchType = (chosen._matchExactName ? 'Nom exact' : 'Nom similaire') + (chosen._matchSameClass ? ' · classe identique' : (student.matchClass ? ' · classe différente' : '')) + ' · score ' + student.matchScore;
          if (!student._actionChosen) student.importAction = 'skip';
          displayImportPreview(importedStudentsData);
        }));
      }
      async function confirmImportStudents() {
        if (importedStudentsData.length === 0) {
          alert('Aucune donnée à importer');
          return;
        }

        const selectedBranch = document.getElementById('importBranchSelect').value;
        const selectedClass = document.getElementById('importClassSelect').value;
        const selectedAcademicYear = document.getElementById('importAcademicYearSelect').value;

        if (!selectedBranch) {
          alert('⚠️ Veuillez sélectionner une branche avant d\'importer');
          return;
        }

        if (!selectedAcademicYear) {
          alert('⚠️ Veuillez sélectionner une année académique avant d\'importer');
          return;
        }

        document.querySelectorAll('.import-student-action').forEach(select => {
          const student = importedStudentsData[Number(select.dataset.importIndex)];
          if (student) student.importAction = select.value;
        });
        const toProcess = importedStudentsData.filter(s => (s.importAction || 'add') !== 'skip').length;
        const deleteCount = importedStudentsData.filter(s => s.importAction === 'delete' && s.matchId).length;
        const confirmMsg = 'Traiter ' + toProcess + ' élève(s) sur ' + importedStudentsData.length + ' ?\n\nBranche : ' + selectedBranch + '\nClasse par défaut : ' + (selectedClass || '(classe du fichier)') + '\nAnnée académique : ' + selectedAcademicYear + '\n\nMettre à jour : conserve les champs non fournis. Écraser : remplace les champs importés. Ajouter : crée une nouvelle fiche. Ignorer : ne change rien. Supprimer : place la fiche existante dans la Corbeille (' + deleteCount + ' sélection(s)).';
        if (!confirm(confirmMsg)) return;
        // Garder la fenêtre ouverte pour afficher le contrôle réel après écriture.
        try {
          let successCount = 0, addedCount = 0, updatedCount = 0, overwrittenCount = 0, skippedCount = 0, deletedCount = 0, errorCount = 0;
          for (const student of importedStudentsData) {
            try {
              const action = student.importAction || 'add';
              if (action === 'skip') { skippedCount++; continue; }
              if (action === 'delete') {
                if (!student.matchId) { showNotification('Aucune fiche élève à supprimer pour ' + student.name + '.', 'warning'); errorCount++; continue; }
                const removed = await moveToSecretaryTrash('students', student.matchId, {source:'students', reason:'Doublon supprimé depuis l’importation des élèves', label:student.matchName || student.name});
                if (removed) { deletedCount++; successCount++; } else { throw new Error('La fiche existante est introuvable pour ' + student.name); }
                continue;
              }
              const candidateClassName = (selectedClass || student.classes || '').toString().trim();
              let matchedClass = null;
              if (candidateClassName && candidateClassName !== 'À assigner') {
                matchedClass = classesData.find(cl => normalizeImportedStudentValue(cl.name || cl.className || cl.class || cl.classe || cl.id) === normalizeImportedStudentValue(candidateClassName) && secretaryNormalizeBranch(cl.branch || cl.branche || cl.branchName || cl.schoolBranch || cl.school_branch || '') === secretaryNormalizeBranch(selectedBranch));
                if (!matchedClass) { showNotification('La classe « ' + candidateClassName + ' » n’appartient pas à la branche sélectionnée ou n’existe pas pour cette branche. Choisissez une classe de la branche.', 'danger'); console.warn('Classe absente de la branche sélectionnée :', candidateClassName, selectedBranch, student.name); errorCount++; continue; }
              }
              const importedFields = {
                name: student.name, branch: selectedBranch, parent: student.parent || '', phone: student.phone || '',
                gender: student.gender || '', dob: student.dob || '', parentEmail: student.email || '',
                anneeAcademique: selectedAcademicYear, academicYear: selectedAcademicYear,
                classImported: true, importedFrom: 'FILE_IMPORT', importedAt: new Date().toISOString()
              };
              if (matchedClass) {
                importedFields.classes = matchedClass.name; importedFields.class = matchedClass.name;
                importedFields.classe = matchedClass.name; importedFields.level = matchedClass.level || '';
              }
              if (action === 'update' || action === 'overwrite') {
                if (!student.matchId) { showNotification('Aucune fiche trouvée pour ' + student.name + '. Choisissez Ajouter ou Ignorer.', 'warning'); errorCount++; continue; }
                if (action === 'update') {
                  const updates = {};
                  Object.entries(importedFields).forEach(([key, value]) => { if (value !== '' && value != null) updates[key] = value; });
                  await database.ref('students/' + student.matchId).update(updates);
                  const verified = await database.ref('students/' + student.matchId).once('value');
                  if (!verified.exists() || Object.entries(updates).some(([key, value]) => String((verified.val() || {})[key] ?? '') !== String(value ?? ''))) {
                    throw new Error('La vérification après modification a échoué pour ' + student.name);
                  }
                  updatedCount++;
                } else {
                  // Remplace les champs présents dans l’import, sans supprimer les autres champs système.
                  await database.ref('students/' + student.matchId).update(importedFields);
                  const verified = await database.ref('students/' + student.matchId).once('value');
                  if (!verified.exists() || Object.entries(importedFields).some(([key, value]) => String((verified.val() || {})[key] ?? '') !== String(value ?? ''))) {
                    throw new Error('La vérification après écrasement a échoué pour ' + student.name);
                  }
                  overwrittenCount++;
                }
                successCount++;
                continue;
              }
              // Une classe manquante n'empêche pas l'ajout : elle pourra être attribuée manuellement.
              const newRef = database.ref('students').push();
              const newRecord = { ...importedFields, dateAdded: new Date().toISOString() };
              await newRef.set(newRecord);
              const verifiedNew = await newRef.once('value');
              if (!verifiedNew.exists() || secretaryImportAuditNormalize((verifiedNew.val() || {}).name) !== secretaryImportAuditNormalize(student.name)) {
                throw new Error('La vérification après ajout a échoué pour ' + student.name);
              }
              addedCount++; successCount++;
            } catch (error) {
              console.error('Erreur de traitement pour', student.name, error);
              errorCount++;
            }
          }

          // (les fonctions globales de classe existent déjà plus haut dans le code, on garde la version globale unique)
          // Ce bloc embarqué était en scope local dans confirmImportStudents et reste donc supprimé pour éviter les conflits.
          
          // Rechargement des selects de classes si on est en cours d'import
          populateStudentClassesSelect();
          populateTeacherClassesSelect();
          populateClassSelect('assignmentClass');
          populateClassSelect('testClass');
          populateClassSelect('examClass');
          populateClassSelect('vacationClass');
          populateClassSelect('bookClass');
          populateClassSelect('audioBookClass');
          populateReportClassesSelect();
          populateImportClassSelect();

          populateClassesList();
          renderAcademicManagementClasses();

          // Rechargement des selects de classes si on est en cours d'import
          populateStudentClassesSelect();
          populateTeacherClassesSelect();
          populateClassSelect('assignmentClass');
          populateClassSelect('testClass');
          populateClassSelect('examClass');
          populateClassSelect('vacationClass');
          populateClassSelect('bookClass');
          populateClassSelect('audioBookClass');
          populateReportClassesSelect();
          populateImportClassSelect();

          populateClassesList();
          renderAcademicManagementClasses();

          const freshStudentsSnap = await database.ref('students').once('value');
          studentsData = [];
          freshStudentsSnap.forEach(child => studentsData.push({id: child.key, ...(child.val() || {})}));
          renderEnrolledStudents();
          const audit = window.__lastSecretaryStudentImportAudit;
          const auditMessage = audit ? '\nContrôle : ' + audit.absentFromFile.length + ' absent(s) du fichier, ' + audit.classIssues.length + ' problème(s) de classe, ' + audit.missingTeachers.length + ' sans enseignant.' : '';
          const message = `✅ Traitement terminé : ${successCount} réussite(s)\\n➕ Ajoutés : ${addedCount}\\n✏️ Modifiés : ${updatedCount}\\n♻️ Écrasés : ${overwrittenCount}\\n🗑️ Mis dans la Corbeille : ${deletedCount}\\n⏭️ Ignorés : ${skippedCount}${errorCount > 0 ? '\\n⚠️ Erreurs : ' + errorCount : ''}\\n\\n📌 Branche : ${selectedBranch}${selectedClass ? '\\nClasse : ' + selectedClass : ''}\\n📚 Année académique : ${selectedAcademicYear}`;
          showNotification(message, errorCount > 0 ? 'warning' : 'success');
          
          // Refaire l'analyse sur les données relues depuis Firebase après l'import.
          await analyzeImportedStudents();
          const confirmAfterImport = document.getElementById('confirmImportBtn');
          if (confirmAfterImport) confirmAfterImport.disabled = true;
          const summaryAfterImport = document.getElementById('importAnalysisSummary');
          if (summaryAfterImport) {
            summaryAfterImport.className = 'alert alert-info py-2 small';
            summaryAfterImport.textContent = 'Import terminé et vérifié dans Firebase. Le rapport ci-dessous est l’analyse actualisée après importation. Fermez cette fenêtre lorsque vous avez terminé.';
          }
        } catch (error) {
          console.error('Erreur générale lors de l\'importation:', error);
          showNotification('Erreur lors de l\'importation', 'danger');
        }
      }

      // Navigation
      function updateSidebarLayout(section) {
        const shouldCollapse = window.innerWidth >= 992 && section !== 'home';
        document.body.classList.toggle('nav-sidebar-collapsed', shouldCollapse);
      }

      function switchSection(section) {
        document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
        const targetSection = document.getElementById('section-' + section);
        if (!targetSection) return;
        targetSection.style.display = 'block';
        document.querySelectorAll('.sidebar .list-group-item').forEach(item => item.classList.remove('active'));
        const activeItem = document.querySelector(`.sidebar .list-group-item[data-section="${section}"]`);
        if (activeItem) activeItem.classList.add('active');
        
        // Render enrolled students when switching to that section
        if (section === 'enrolled') {
          renderEnrolledStudents();
        }
        if (section === 'teacher-attendance') {
          setTimeout(() => initTeacherAttendance(), 0);
        }
        
        updateSidebarLayout(section);
      }

      /* ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
         GESTION ACADÉMIQUE — UPLOAD GOOGLE DRIVE
         ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

      // URL du serveur Node.js
      const SERVER_URL = "http://localhost:3000";
      let selectedFile = null;

      /* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
         UPLOAD GÉNÉRIQUE VERS GOOGLE DRIVE
         ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
      function detectSectionFromClasse(classe) {
        const c = (classe || '').toUpperCase();
        return c.startsWith('P') ? 'primaire' : 'maternelle';
      }

      async function pushMediaToGallery({ branche, classe, title, description, mediaUrl, type = 'image' }) {
        if (!branche) {
          showNotification('Choisissez une branche pour publier dans la Galerie.', 'warning');
          return false;
        }

        const firestoreDb = firebase.firestore();
        const branchLabelMap = { kacyiru: 'Kacyiru', kimisagara: 'Kimisagara', gisozi: 'Gisozi' };
        const key = normalizeKey(branche);

        const post = {
          title: title || 'Publication',
          description: description || '',
          imageUrl: mediaUrl,
          type,
          reactions: {},
          comments: {},
          shares: 0,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        if (key === 'gisozi') {
          post.school = 'gisozi';
          post.section = detectSectionFromClasse(classe);
        } else {
          post.branch = branchLabelMap[key] || branche;
        }

        await firestoreDb.collection('posts').add(post);
        return true;
      }

      async function uploadDriveFile(inputEl, type) {
        const file = inputEl.files[0];
        if (!file) return;

        const title = type === 'presentation'
          ? document.getElementById('uploadVideoTitle')?.value.trim() || file.name
          : file.name;
        const classe = type === 'presentation'
          ? document.getElementById('uploadVideoClasse')?.value || ''
          : '';
        const branche = document.getElementById(type === 'photo' ? 'uploadPhotoBranche' : 'uploadVideoBranche')?.value || '';

        if (type === 'photo' && !branche) {
          showNotification('Choisissez une branche pour publier dans la Galerie.', 'warning');
          return;
        }

        const progressId = type === 'photo' ? 'uploadProgressPhoto' : 'uploadProgressVideo';
        const barId = type === 'photo' ? 'uploadProgressPhotoBar' : 'uploadProgressVideoBar';
        const percentId = type === 'photo' ? 'uploadProgressPhotoPercent' : 'uploadProgressVideoPercent';
        const galleryId = type === 'photo' ? 'photosGallery' : 'videosGallery';

        const progressEl = document.getElementById(progressId);
        if (progressEl) progressEl.style.display = 'block';

        try {
          const formData = new FormData();
          formData.append('file', file);
          formData.append('type', type);
          formData.append('title', title);
          if (type === 'presentation') {
            formData.append('classe', classe);
          }

          const xhr = new XMLHttpRequest();
          xhr.upload.addEventListener('progress', (e) => {
            if (!e.lengthComputable) return;
            const pct = Math.round((e.loaded / e.total) * 100);
            const barEl = document.getElementById(barId);
            const percentEl = document.getElementById(percentId);
            if (barEl) barEl.style.width = pct + '%';
            if (percentEl) percentEl.textContent = pct + '%';
          });

          const response = await new Promise((resolve, reject) => {
            xhr.onload = () => xhr.status === 200
              ? resolve(JSON.parse(xhr.responseText))
              : reject(new Error(`Erreur serveur ${xhr.status}: ${xhr.responseText}`));
            xhr.onerror = () => reject(new Error('Erreur réseau — serveur Node.js démarré ?'));
            xhr.open('POST', `${SERVER_URL}/upload`);
            xhr.send(formData);
          });

          if (!response.success) throw new Error(response.error || 'Erreur inconnue');

          const docData = {
            title,
            type,
            classe,
            fileId: response.fileId,
            fileName: response.fileName,
            directUrl: response.directUrl,
            previewUrl: response.previewUrl,
            downloadUrl: response.downloadUrl,
            driveLink: response.driveLink,
            mimeType: file.type,
            size: file.size,
            uploadedBy: auth.currentUser?.email || 'secretariat',
            uploadedAt: Date.now()
          };

          await saveMediaRecord('academic_documents', docData);

          if (type === 'photo') {
            await pushMediaToGallery({
              branche,
              title,
              mediaUrl: response.directUrl,
              type: 'image'
            });
          } else if (type === 'presentation' && branche) {
            await pushMediaToGallery({
              branche,
              classe,
              title,
              mediaUrl: response.directUrl,
              type: 'video'
            });
          }

          showNotification(`✅ ${type === 'photo' ? 'Photo publiée dans la Galerie' : 'Présentation uploadée'} !`, 'success');
          loadGallery(type, galleryId);
          inputEl.value = '';
        } catch (err) {
          console.error('❌ Erreur upload:', err);
          showNotification('❌ ' + err.message, 'danger');
        } finally {
          if (progressEl) progressEl.style.display = 'none';
          const barEl = document.getElementById(barId);
          if (barEl) barEl.style.width = '0%';
        }
      }

      document.addEventListener('DOMContentLoaded', () => {
        togglePhotoMode('upload');
        toggleVideoMode('upload');
      });

      function togglePhotoMode(mode) {
        document.getElementById('photoLinkInputGroup').style.display = mode === 'link' ? 'block' : 'none';
        document.getElementById('dropZonePhoto').style.display = mode === 'upload' ? 'block' : 'none';
        document.getElementById('fileInputPhoto').dataset.mode = mode;
      }

      function toggleVideoMode(mode) {
        document.getElementById('videoLinkInputGroup').style.display = mode === 'link' ? 'block' : 'none';
        document.getElementById('dropZoneVideo').style.display = mode === 'upload' ? 'block' : 'none';
      }

      async function saveExternalPhotoLink() {
        const url = document.getElementById('photoExternalUrl').value.trim();
        const branche = document.getElementById('uploadPhotoBrancheLinkMode')?.value || '';
        const title = 'Photo';

        if (!url) { showNotification('Veuillez coller un lien valide', 'warning'); return; }
        if (!branche) { showNotification('Choisissez une branche pour publier dans la Galerie.', 'warning'); return; }

        try {
          await saveMediaRecord('academic_documents', {
            title,
            type: 'photo',
            sourceType: 'link',
            provider: 'external',
            directUrl: url,
            previewUrl: url,
            downloadUrl: url,
            driveLink: url,
            uploadedBy: auth.currentUser?.email || 'secretariat',
            uploadedAt: Date.now()
          });

          await pushMediaToGallery({ branche, title, mediaUrl: url, type: 'image' });

          showNotification('Lien publié dans la Galerie !', 'success');
          document.getElementById('photoExternalUrl').value = '';
          loadGallery('photo', 'photosGallery');
        } catch (err) {
          showNotification('Erreur: ' + err.message, 'danger');
        }
      }

      async function saveExternalVideoLink() {
        const url = document.getElementById('videoExternalUrl').value.trim();
        const title = document.getElementById('uploadVideoTitleLinkMode')?.value.trim() || document.getElementById('uploadVideoTitle')?.value.trim() || 'Présentation';
        const classe = document.getElementById('uploadVideoClasseLinkMode')?.value || document.getElementById('uploadVideoClasse')?.value || '';
        const branche = document.getElementById('uploadVideoBrancheLinkMode')?.value || document.getElementById('uploadVideoBranche')?.value || '';

        if (!url) { showNotification('Veuillez coller un lien', 'warning'); return; }
        if (!branche) { showNotification('Choisissez une branche pour publier dans la Galerie.', 'warning'); return; }

        const ytId = extractYoutubeId(url);
        const isTiktok = isTiktokUrl(url);
        if (!ytId && !isTiktok) {
          showNotification('Lien non reconnu. Utilisez un lien YouTube ou TikTok.', 'warning');
          return;
        }

        const provider = ytId ? 'youtube' : 'tiktok';
        const previewUrl = ytId ? `https://www.youtube.com/embed/${ytId}` : url;

        try {
          await saveMediaRecord('academic_documents', {
            title,
            type: 'presentation',
            classe,
            sourceType: 'link',
            provider,
            originalUrl: url,
            previewUrl,
            driveLink: url,
            downloadUrl: url,
            uploadedBy: auth.currentUser?.email || 'secretariat'
          });

          await pushMediaToGallery({ branche, classe, title, mediaUrl: previewUrl, type: 'video' });

          showNotification(`Vidéo ${provider === 'youtube' ? 'YouTube' : 'TikTok'} publiée dans la Galerie !`, 'success');
          document.getElementById('videoExternalUrl').value = '';
          document.getElementById('videoLinkPreview').innerHTML = '';
          loadGallery('presentation', 'videosGallery');
        } catch (err) {
          showNotification('Erreur: ' + err.message, 'danger');
        }
      }

      function getVideoEmbedHtml(doc) {
        if (doc.provider === 'tiktok') {
          return `<blockquote class="tiktok-embed" cite="${doc.originalUrl}" style="max-width:100%;min-width:280px;"><a href="${doc.originalUrl}">Voir sur TikTok</a></blockquote>`;
        }
        return `<iframe src="${doc.previewUrl}" allowfullscreen style="border:0;border-radius:8px 8px 0 0;" title="${doc.title || 'Vidéo'}"></iframe>`;
      }

      async function loadGallery(type, containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        container.innerHTML = `
          <div class="col-12 text-center py-4">
            <div class="spinner-border text-primary"></div>
            <p class="mt-2">Chargement...</p>
          </div>`;

        try {
          const docs = [];
          if (mediaDbTarget === 'firestore') {
            const firestoreDb = firebase.firestore();
            const snapshot = await firestoreDb.collection('academic_documents').get();
            snapshot.forEach(doc => {
              const data = doc.data();
              if (data.type === type) docs.push({ _id: doc.id, ...data });
            });
          } else {
            const snap = await database.ref('academic_documents').orderByChild('type').equalTo(type).once('value');
            if (snap.exists()) snap.forEach(child => docs.push({ _id: child.key, ...child.val() }));
          }

          const getTimestamp = item => {
            if (item.uploadedAt) return item.uploadedAt;
            if (!item.createdAt) return 0;
            if (typeof item.createdAt === 'number') return item.createdAt;
            if (item.createdAt.toDate) return item.createdAt.toDate().getTime();
            if (item.createdAt.seconds) return item.createdAt.seconds * 1000;
            return 0;
          };
          docs.sort((a, b) => getTimestamp(b) - getTimestamp(a));

          if (!docs.length) {
            container.innerHTML = `
              <div class="col-12 text-center text-muted py-5">
                <i class="bi bi-${type === 'photo' ? 'images' : 'collection-play'}" style="font-size:3rem;opacity:.3;"></i>
                <p class="mt-2">Aucun fichier pour l'instant</p>
              </div>`;
            return;
          }

          let html = '';
          docs.forEach(doc => {
            const date = doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString('fr-FR') : '—';

            if (type === 'photo') {
              html += `
                <div class="col-md-4 col-sm-6">
                  <div class="card h-100 shadow-sm">
                    <img src="${doc.directUrl}" class="card-img-top" alt="${doc.title || doc.fileName || 'Photo'}"
                         style="height:180px;object-fit:cover;"
                         onerror="this.src='https://via.placeholder.com/300x180?text=Photo'">
                    <div class="card-body p-2">
                      <p class="mb-1 fw-bold small">${doc.title || doc.fileName || '—'}</p>
                      ${doc.classe ? `<span class="badge bg-info">${doc.classe}</span>` : ''}
                      <small class="text-muted d-block mt-1">📅 ${date}</small>
                    </div>
                    <div class="card-footer p-2 d-flex gap-1">
                      <a href="${doc.driveLink}" target="_blank" class="btn btn-sm btn-outline-primary flex-fill">
                        <i class="bi bi-eye"></i> Voir
                      </a>
                      <a href="${doc.downloadUrl}" target="_blank" class="btn btn-sm btn-outline-success flex-fill">
                        <i class="bi bi-download"></i>
                      </a>
                      <button class="btn btn-sm btn-outline-danger" onclick="deleteMediaDoc('${doc._id}','${doc.fileId}')">
                        <i class="bi bi-trash"></i>
                      </button>
                    </div>
                  </div>
                </div>`;
            } else {
              html += `
                <div class="col-md-6">
                  <div class="card h-100 shadow-sm">
                    ${doc.provider === 'tiktok' ? `<div>${getVideoEmbedHtml(doc)}</div>` : `<div class="ratio ratio-16x9">${getVideoEmbedHtml(doc)}</div>`}
                    <div class="card-body p-2">
                      <p class="mb-1 fw-bold small">${doc.title || doc.fileName || '—'}</p>
                      ${doc.classe ? `<span class="badge bg-purple text-white" style="background:#9333ea!important;">${doc.classe}</span>` : ''}
                      <small class="text-muted d-block mt-1">📅 ${date}</small>
                    </div>
                    <div class="card-footer p-2 d-flex gap-1">
                      <a href="${doc.driveLink}" target="_blank" class="btn btn-sm btn-outline-primary flex-fill">
                        <i class="bi bi-play-circle"></i> Ouvrir
                      </a>
                      <a href="${doc.downloadUrl}" target="_blank" class="btn btn-sm btn-outline-success flex-fill">
                        <i class="bi bi-download"></i>
                      </a>
                      <button class="btn btn-sm btn-outline-danger" onclick="deleteMediaDoc('${doc._id}','${doc.fileId}')">
                        <i class="bi bi-trash"></i>
                      </button>
                    </div>
                  </div>
                </div>`;
            }
          });

          container.innerHTML = html;
          if (docs.some(d => d.provider === 'tiktok')) refreshTikTokEmbeds();
        } catch (err) {
          console.error('Erreur chargement galerie:', err);
          container.innerHTML = `<div class="col-12"><div class="alert alert-danger">Erreur: ${err.message}</div></div>`;
        }
      }

      async function deleteMediaDoc(firebaseId, driveFileId) {
        if (!confirm('Supprimer ce fichier ?')) return;
        try {
          if (mediaDbTarget === 'firestore') {
            const firestoreDb = firebase.firestore();
            await firestoreDb.collection('academic_documents').doc(firebaseId).delete();
          } else {
            await database.ref('academic_documents/' + firebaseId).remove();
          }
          try { await fetch(`${SERVER_URL}/delete/${driveFileId}`, { method: 'DELETE' }); } catch (e) {}
          showNotification('Fichier supprimé', 'success');
          loadGallery('photo', 'photosGallery');
          loadGallery('presentation', 'videosGallery');
        } catch (err) {
          showNotification('Erreur: ' + err.message, 'danger');
        }
      }

      function handleDragOver(e) {
        e.preventDefault();
        const zone = e.currentTarget || e.target;
        if (zone && zone.style) {
          zone.style.filter = 'brightness(0.98)';
        }
      }

      function handleDragLeave2(zoneId) {
        const zone = document.getElementById(zoneId);
        if (!zone) return;
        zone.style.filter = 'none';
        zone.style.background = zoneId.includes('Video') ? '#fdf4ff' : '#f0f6ff';
      }

      function handleDrop2(e, type) {
        e.preventDefault();
        const inputId = type === 'photo' ? 'fileInputPhoto' : 'fileInputVideo';
        const file = e.dataTransfer.files[0];
        if (!file) return;
        const dt = new DataTransfer();
        dt.items.add(file);
        const input = document.getElementById(inputId);
        input.files = dt.files;
        uploadDriveFile(input, type);
      }

      async function loadDocuments() {
        const filterType = document.getElementById('filterType')?.value || '';
        const filterClasse = document.getElementById('filterClasse')?.value || '';
        const container = document.getElementById('documentsList');
        if (!container) return;

        container.innerHTML = `<div class="text-center py-4">
          <div class="spinner-border text-primary"></div><p class="mt-2">Chargement...</p></div>`;

        try {
          const snap = await database.ref('academic_documents').orderByChild('uploadedAt').once('value');
          let docs = [];
          if (snap.exists()) snap.forEach(c => docs.push({ _id: c.key, ...c.val() }));
          if (filterType) docs = docs.filter(d => d.type === filterType);
          if (filterClasse) docs = docs.filter(d => d.classe === filterClasse);
          docs.sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0));

          if (!docs.length) {
            container.innerHTML = `<div class="empty-state text-center py-5">
              <i class="bi bi-folder-open" style="font-size:3rem;color:#cbd5e1;"></i>
              <h5 class="mt-3">Aucun document</h5></div>`;
            return;
          }

          container.innerHTML = '';
          docs.forEach(doc => container.appendChild(createDocumentCard(doc)));
        } catch (e) {
          console.error('❌ Erreur chargement:', e);
          container.innerHTML = `<div class="alert alert-danger">${e.message}</div>`;
        }
      }

      function createDocumentCard(doc) {
        const card = document.createElement('div');
        card.className = 'card mb-3';
        const date = doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString('fr-FR') : '—';

        card.innerHTML = `
          <div class="card-body">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <div class="fw-bold">${doc.title || doc.fileName || '—'}</div>
                <small class="text-muted">${doc.type || 'document'} ${doc.classe ? '• ' + doc.classe : ''} • ${date}</small>
              </div>
              <div class="d-flex gap-1">
                <a href="${doc.previewUrl || doc.driveLink || '#'}" target="_blank" class="btn btn-sm btn-outline-primary"><i class="bi bi-eye"></i></a>
                <a href="${doc.downloadUrl || doc.directUrl || '#'}" target="_blank" class="btn btn-sm btn-outline-success"><i class="bi bi-download"></i></a>
                <button class="btn btn-sm btn-outline-danger" onclick="deleteDocument('${doc._id}', '${doc.fileId || ''}')"><i class="bi bi-trash"></i></button>
              </div>
            </div>
          </div>`;

        return card;
      }

      async function saveDocumentToFirebase(docData) {
        try {
          await database.ref('academic_documents').push(docData);
        } catch (e) {
          console.warn('⚠️ Firebase save warning:', e.message);
        }
      }

      async function deleteDocument(firebaseId, driveFileId) {
        if (!confirm('Supprimer ce document de Firebase et Google Drive ?')) return;
        try {
          await database.ref('academic_documents/' + firebaseId).remove();
          try { await fetch(`${SERVER_URL}/delete/${driveFileId}`, { method: 'DELETE' }); } catch (e) {}
          showNotification('Document supprimé', 'success');
          loadDocuments();
        } catch (e) {
          showNotification('Erreur suppression: ' + e.message, 'danger');
        }
      }

      window.addEventListener('resize', () => {
        const activeSection = document.querySelector('.sidebar .list-group-item.active')?.dataset.section || 'home';
        updateSidebarLayout(activeSection);
      });

      window.addEventListener('storage', (event) => {
        if (!event.key || event.key !== 'edenBulletinUpdated') return;
        const reportsSection = document.getElementById('academic-reports');
        if (!reportsSection || reportsSection.style.display === 'none') return;
        loadBulletinHistory(true);
      });

      function switchAcademic(type) {
        document.querySelectorAll('.academic-content').forEach(c => c.style.display = 'none');
        const el = document.getElementById('academic-' + type);
        if (el) el.style.display = 'block';
        document.querySelectorAll('.academic-tab-btn').forEach(btn => btn.classList.remove('active'));
        const activeBtn = document.querySelector(`[data-tab="${type}"]`);
        if (activeBtn) activeBtn.classList.add('active');

        if (type === 'reports') loadBulletinHistory();
        if (type === 'photos') loadGallery('photo', 'photosGallery');
        if (type === 'presentations') loadGallery('presentation', 'videosGallery');
        if (type === 'deliberation') delibOpenHome();
      }

      // Carrousel contacts
      let contactIndex = 0;
      const contacts = document.querySelectorAll('.contact-carousel-item');
      function showContact(index) {
        contacts.forEach((el, i) => el.classList.toggle('active', i === index));
      }
      function nextContact() {
        contactIndex = (contactIndex + 1) % contacts.length;
        showContact(contactIndex);
      }
      function prevContact() {
        contactIndex = (contactIndex - 1 + contacts.length) % contacts.length;
        showContact(contactIndex);
      }
      setInterval(nextContact, 5000);

      // Effet de lueur
      document.querySelectorAll('.glow-effect').forEach(icon => {
        icon.addEventListener('mousemove', (e) => {
          const rect = icon.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          icon.style.setProperty('--x', x + 'px');
          icon.style.setProperty('--y', y + 'px');
        });
      });

      // ===== Utilitaires globaux de sécurité =====
      // Évite les erreurs ? escapeHtml is not defined ? et protège les valeurs
      // injectées dans les templates HTML contre les caractères spéciaux.
      function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      }

      // Variables pour la traduction
      currentLanguage = localStorage.getItem('secretaryLanguage') || currentLanguage || 'fr';
      let googleTranslate = null;
      let translationEnabled = localStorage.getItem('translationEnabled') !== 'false';

      // Initialisation de Google Translate
      function googleTranslateElementInit() {
        try {
          if (typeof google === 'undefined' || !google.translate || !google.translate.TranslateElement) {
            googleTranslate = null;
            return;
          }
          googleTranslate = new google.translate.TranslateElement({
            pageLanguage: 'fr',
            includedLanguages: 'fr,en,rw',
            layout: google.translate.TranslateElement.InlineLayout.SIMPLE,
            autoDisplay: false
          }, 'google_translate_element');
          
          // Masquer l'élément Google Translate
          setTimeout(() => {
            const translateElement = document.getElementById('google_translate_element');
            if (translateElement) {
              translateElement.style.display = 'none';
            }
          }, 1000);
        } catch (error) {
          console.warn('Erreur lors de l\'initialisation de Google Translate:', error);
        }
      }

      // Fonction de traduction personnalisée
      async function translateText(text, targetLang = currentLanguage) {
        // La traduction est optionnelle. On ne fait plus d'appel direct ?
        // translate.googleapis.com : les bloqueurs de contenu le refusent
        // souvent et cela provoquait ? ERR_BLOCKED_BY_CLIENT ? dans la console.
        // Le widget Google Translate, lorsqu'il est disponible, reste charg?
        // séparément pour la traduction de la page.
        if (!translationEnabled || targetLang === 'fr' || !text) return text;
        return String(text);
      }

      // Traduire un élément HTML
      async function translateElement(element, targetLang = currentLanguage) {
        if (!element || !translationEnabled) return;

        const textNodes = [];
        
        function collectTextNodes(node) {
          if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
            textNodes.push(node);
          } else if (node.nodeType === Node.ELEMENT_NODE) {
            // Ne pas traduire les éléments avec des attributs spéciaux
            if (!node.hasAttribute('data-no-translate') && 
                !node.hasAttribute('data-translate') && 
                node.tagName !== 'SCRIPT' && 
                node.tagName !== 'STYLE') {
              Array.from(node.childNodes).forEach(collectTextNodes);
            }
          }
        }
        
        collectTextNodes(element);
        
        for (const textNode of textNodes) {
          const originalText = textNode.textContent;
          const translatedText = await translateText(originalText, targetLang);
          if (translatedText !== originalText) {
            textNode.textContent = translatedText;
          }
        }
      }

      // Changer la langue de l'interface
      async function changeLanguage(newLang) {
        if (newLang === currentLanguage) return;
        
        const oldLang = currentLanguage;
        currentLanguage = newLang;
        localStorage.setItem('secretaryLanguage', newLang);
        
        // Mettre à jour les boutons radio
        document.querySelectorAll('input[name="interfaceLanguage"]').forEach(radio => {
          radio.checked = radio.value === newLang;
        });
        
        // Montrer le progrès de traduction
        const progressBar = document.getElementById('translationProgress');
        const statusText = document.getElementById('translationStatus');
        
        if (progressBar && statusText) {
          progressBar.style.width = '0%';
          statusText.textContent = 'Traduction en cours...';
          
          // Traduire les éléments principaux
          const elementsToTranslate = [
            document.querySelector('.main-container'),
            document.querySelector('.navbar'),
            document.querySelectorAll('.modal-body')[0] // Modal des paramètres
          ];
          
          let translated = 0;
          const total = elementsToTranslate.length;
          
          for (const element of elementsToTranslate) {
            if (element) {
              await translateElement(element, newLang);
              translated++;
              progressBar.style.width = `${(translated / total) * 100}%`;
            }
          }
          
          progressBar.style.width = '100%';
          statusText.textContent = 'Traduction terminée';
          
          setTimeout(() => {
            statusText.textContent = 'Prêt';
            progressBar.style.width = '0%';
          }, 2000);
        }
        
        showNotification(`Langue changée en ${newLang === 'fr' ? 'Français' : newLang === 'en' ? 'English' : 'Kinyarwanda'}`, 'success');
      }

      // Tester la traduction
      async function testTranslation() {
        const testText = "Bienvenue dans le système de gestion scolaire";
        const translated = await translateText(testText, currentLanguage);
        
        showNotification(`Test: "${testText}" → "${translated}"`, 'info', 5000);
      }

      // Paramètres
      ACTIVE_SCHOOL_YEAR_KEY = 'eden_active_school_year';
      function secretaryCurrentSchoolYear(){const now=new Date();const y=now.getFullYear();const start=now.getMonth()>=7?y:y-1;return start+'-'+(start+1);}
      function normalizeSecretarySchoolYear(v){const raw=String(v||'').trim();const m=raw.match(/(\d{4})\D+(\d{2,4})/);if(!m)return '';const a=Number(m[1]);const b=m[2].length===2?Number(String(a).slice(0,2)+m[2]):Number(m[2]);return a+'-'+b;}
      function nextSecretarySchoolYear(year){
        const normalized=normalizeSecretarySchoolYear(year);
        if(!normalized)return '';
        const start=Number(normalized.split('-')[0])+1;
        return start+'-'+(start+1);
      }
      // L'année active est une configuration d'école partagée, pas une préférence locale du navigateur.
      // window/localStorage ne servent que de cache après lecture de schoolSettings/activeAcademicYear.
      function getActiveSecretarySchoolYear(){
        return normalizeSecretarySchoolYear(window.__activeSecretarySchoolYear || localStorage.getItem(ACTIVE_SCHOOL_YEAR_KEY)) || secretaryCurrentSchoolYear();
      }
      function populateNewSchoolYearSelect(){
        const label=document.getElementById('activeSchoolYearLabel');
        const active=getActiveSecretarySchoolYear();
        if(label)label.textContent=active;
        const selects=[document.getElementById('newSchoolYearSelect'),document.getElementById('startNewYearSelect')].filter(Boolean);
        if(!selects.length)return;
        const start=Number(active.split('-')[0]);
        const options=[];
        for(let y=start-1;y<=start+3;y++){const v=y+'-'+(y+1);options.push('<option value="'+v+'">'+v+'</option>');}
        selects.forEach(el=>{const preferred=(Number(active.split('-')[0])+1)+'-'+(Number(active.split('-')[0])+2);el.innerHTML=options.join('');el.value=preferred;});
      }
      async function loadActiveSecretarySchoolYear() {
        const yearRef = database.ref('schoolSettings/activeAcademicYear');
        let active = secretaryCurrentSchoolYear();
        try {
          let snap = await yearRef.once('value');
          let remote = normalizeSecretarySchoolYear(snap.val());
          if (!remote) {
            // Initialisation atomique : tous les ordinateurs adoptent la même année.
            const result = await yearRef.transaction(current => normalizeSecretarySchoolYear(current) || active);
            remote = normalizeSecretarySchoolYear(result.snapshot?.val());
          }
          if (remote) active = remote;
        } catch (error) {
          // Ne pas utiliser une ancienne année locale comme vérité : cela produisait des
          // effectifs différents sur deux ordinateurs. Le cache sera réconcilié à la prochaine lecture.
          console.warn('Année active Firebase indisponible; utilisation temporaire de l’année courante:', error);
        }
        window.__activeSecretarySchoolYear = active;
        localStorage.setItem(ACTIVE_SCHOOL_YEAR_KEY, active);
        const label = document.getElementById('activeSchoolYearLabel');
        if (label) label.textContent = active;
        return active;
      }
      async function startNewAcademicYear(){
        const next=normalizeSecretarySchoolYear(
          document.getElementById('startNewYearSelect')?.value ||
          document.getElementById('newSchoolYearSelect')?.value
        );
        const current=getActiveSecretarySchoolYear();
        if(!next)return showNotification('Sélectionnez une année scolaire valide.','warning');
        if(next===current)return showNotification('Cette année est déjà active.','info');
        const message='Démarrer '+next+' ?\n\n1. Une sauvegarde de '+current+' sera créée avant le changement.\n2. Les données de '+current+' resteront conservées.\n3. Les inscriptions autorisées de '+next+' pourront ensuite être affichées et affectées à leurs nouvelles classes.';
        if(!confirm(message))return;
        try{
          showNotification('Création de la sauvegarde de '+current+'…','info');
          const backupId=await createAcademicYearBackup(current,null,'YEAR_TRANSITION');
          await database.ref('schoolSettings').update({
            activeAcademicYear:next,
            previousAcademicYear:current,
            changedAt:Date.now(),
            changedBy:currentUser?.uid||''
          });
          window.__activeSecretarySchoolYear = next;
          localStorage.setItem(ACTIVE_SCHOOL_YEAR_KEY,next);
          if (typeof loadClasses === 'function') loadClasses();

          // When returning to an older academic year, restore the latest backup
          // for that year so its pupils/classes become visible again in Secretary.
          const restored = await restoreLatestAcademicYearBackup(next);
          if (restored) {
            showNotification('Les données sauvegardées de '+next+' ont été récupérées.','info',5000);
          }
          populateNewSchoolYearSelect();
          const enrolledYearEl=document.getElementById('enrolledAcademicYearFilter');
          if(enrolledYearEl) enrolledYearEl.value=next;
          if(currentUser?.uid&&typeof loadStudents==='function')loadStudents(currentUser.uid);
          renderAssignments();renderTests();renderExams();renderVacationWorks();
          populateEnrolledBranchFilter();renderEnrolledStudents();
          const currentBadge=document.getElementById('startNewYearCurrentBadge');
          if(currentBadge)currentBadge.textContent='Année active : '+next;
          const backupBadge=document.getElementById('startNewYearBackupBadge');
          if(backupBadge)backupBadge.textContent='Sauvegarde : '+current;
          await loadStartNewYearEnrollments(next);
          await loadStartNewYearBackupYears(current);
          showNotification('Nouvelle année '+next+' démarrée. Sauvegarde créée : '+backupId+'. Les élèves inscrits sont maintenant disponibles pour leur affectation.','success',8000);
        }catch(error){
          console.error('Erreur passage à la nouvelle année scolaire:',error);
          showNotification('Le passage à la nouvelle année a été arrêté : '+(error.message||error),'danger');
        }
      }

      async function createAcademicYearBackup(year,includeStudentIds,reason){
        const targetYear=normalizeSecretarySchoolYear(year);
        if(!targetYear)throw new Error('Année scolaire invalide pour la sauvegarde.');
        const requestedStudentIds=new Set((includeStudentIds||[]).map(id=>String(id)));
        const [studentsSnap,classesSnap,usersSnap]=await Promise.all([
          database.ref('students').once('value'),
          database.ref('classes').once('value'),
          database.ref('users').once('value')
        ]);
        const backupRef=database.ref(`academicYearBackups/${targetYear}`).push();
        const base=`academicYearBackups/${targetYear}/${backupRef.key}`;
        const updates={};
        let studentCount=0,classCount=0,teacherCount=0;
        studentsSnap.forEach(child=>{
          const student={id:child.key,...(child.val()||{})};
          const studentYears=[student.academicYear,student.anneeAcademique,student.schoolYear,student.year]
            .map(normalizeSecretarySchoolYear).filter(Boolean);
          if(studentYears.includes(targetYear)||requestedStudentIds.has(String(child.key))){
            updates[`${base}/students/${child.key}`]=student;
            studentCount++;
          }
        });
        classesSnap.forEach(child=>{
          updates[`${base}/classes/${child.key}`]={id:child.key,...(child.val()||{})};
          classCount++;
        });
        usersSnap.forEach(child=>{
          const user={id:child.key,...(child.val()||{})};
          if(user.role==='teacher'){
            updates[`${base}/teachers/${child.key}`]={
              id:child.key,
              name:user.name||user.displayName||'',
              displayName:user.displayName||user.name||'',
              role:user.role,
              branch:user.branch||user.branche||'',
              classes:user.classes||[],
              class:user.class||'',
              status:user.status||''
            };
            teacherCount++;
          }
        });
        updates[`${base}/meta`]={
          type:'ACADEMIC_YEAR_BACKUP',
          academicYear:targetYear,
          reason:reason||'MANUAL',
          createdAt:Date.now(),
          createdBy:currentUser?.email||currentUser?.uid||'',
          studentCount,
          classCount,
          teacherCount
        };
        await database.ref().update(updates);
        return backupRef.key;
      }

      async function loadStartNewYearBackups(year){
        const targetYear=normalizeSecretarySchoolYear(year)||
          normalizeSecretarySchoolYear(document.getElementById('startNewYearBackupYearSelect')?.value)||
          getActiveSecretarySchoolYear();
        const list=document.getElementById('startNewYearBackupList');
        const badge=document.getElementById('startNewYearBackupBadge');
        if(!list)return;
        try{
          const snap=await database.ref(`academicYearBackups/${targetYear}`).once('value');
          const items=[];
          snap.forEach(child=>{
            const value=child.val()||{};
            if(value.meta)items.push({id:child.key,...value.meta});
          });
          items.sort((a,b)=>Number(b.createdAt||0)-Number(a.createdAt||0));
          if(badge)badge.textContent=items.length?`Sauvegarde : ${targetYear}`:'Sauvegarde : aucune';
          if(!items.length){
            list.innerHTML='<div class="alert alert-light border mb-0 py-2">Aucune sauvegarde enregistrée pour cette année.</div>';
            return;
          }
          list.innerHTML=items.map(item=>{
            const when=new Date(Number(item.createdAt||0)).toLocaleString('fr-FR');
            const reasonLabel={
              DELIBERATION_BEFORE:'Avant délibération',
              DELIBERATION_AFTER:'Après délibération',
              YEAR_TRANSITION:'Passage à une nouvelle année',
              BEFORE_RESTORE:'Avant restauration',
              MANUAL:'Sauvegarde manuelle'
            }[item.reason]||'Sauvegarde';
            return `<div class="border rounded p-2 mb-2 bg-light">
              <div class="fw-semibold">${reasonLabel} · ${when}</div>
              <div class="text-muted">Élèves : ${item.studentCount||0} · Classes : ${item.classCount||0} · Enseignants : ${item.teacherCount||0}</div>
              <button class="btn btn-sm btn-outline-warning mt-2" onclick='restoreAcademicYearBackup(${JSON.stringify(targetYear)},${JSON.stringify(item.id)})'>
                <i class="bi bi-arrow-counterclockwise me-1"></i>Revenir à cette version
              </button>
            </div>`;
          }).join('');
        }catch(error){
          console.error('loadStartNewYearBackups',error);
          list.innerHTML='<div class="alert alert-danger py-2 mb-0">Impossible de charger les sauvegardes.</div>';
        }
      }

      async function loadStartNewYearBackupYears(preferredYear){
        const select=document.getElementById('startNewYearBackupYearSelect');
        if(!select)return loadStartNewYearBackups(preferredYear);
        try{
          const snap=await database.ref('academicYearBackups').once('value');
          const years=new Set([getActiveSecretarySchoolYear()]);
          snap.forEach(child=>{
            const year=normalizeSecretarySchoolYear(child.key);
            if(year&&child.hasChildren())years.add(year);
          });
          const sorted=[...years].sort((a,b)=>Number(b.split('-')[0])-Number(a.split('-')[0]));
          select.innerHTML=sorted.map(year=>`<option value="${year}">${year}</option>`).join('');
          const preferred=normalizeSecretarySchoolYear(preferredYear)||getActiveSecretarySchoolYear();
          select.value=years.has(preferred)?preferred:getActiveSecretarySchoolYear();
          await loadStartNewYearBackups(select.value);
        }catch(error){
          console.error('loadStartNewYearBackupYears',error);
          showNotification('Impossible de charger les années avec sauvegardes : '+(error.message||error),'danger');
        }
      }

      async function restoreAcademicYearBackup(year,backupId){
        const targetYear=normalizeSecretarySchoolYear(year);
        if(!targetYear||!backupId)return;
        if(!confirm('Revenir à l’année '+targetYear+' avec ce backup ?\\n\\nUne sauvegarde de l’année actuellement active sera créée avant la restauration, afin de pouvoir y revenir ensuite. Les fiches élèves et les affectations seront restaurées.'))return;
        try{
          const snap=await database.ref(`academicYearBackups/${targetYear}/${backupId}`).once('value');
          const backup=snap.val()||{};
          if(!backup.meta||backup.meta.type!=='ACADEMIC_YEAR_BACKUP')throw new Error('Backup introuvable ou invalide.');
          const currentYear=getActiveSecretarySchoolYear();
          const updates={};
          Object.entries(backup.students||{}).forEach(([sid,student])=>{
            if(student&&typeof student==='object')updates[`students/${sid}`]=student;
          });
          Object.entries(backup.classes||{}).forEach(([cid,klass])=>{
            if(klass&&typeof klass==='object')updates[`classes/${cid}`]=klass;
          });
          Object.entries(backup.teachers||{}).forEach(([uid,teacher])=>{
            if(teacher&&typeof teacher==='object'){
              if('branch' in teacher)updates[`users/${uid}/branch`]=teacher.branch;
              if('classes' in teacher)updates[`users/${uid}/classes`]=teacher.classes;
              if('class' in teacher)updates[`users/${uid}/class`]=teacher.class;
            }
          });
          if(!Object.keys(updates).length)throw new Error('Backup vide ou incomplet.');
          const currentBackupId=await createAcademicYearBackup(
            currentYear,Object.keys(backup.students||{}),'BEFORE_RESTORE'
          );
          const restoredAt=Date.now();
          Object.assign(updates,{
            'schoolSettings/activeAcademicYear':targetYear,
            'schoolSettings/previousAcademicYear':currentYear,
            'schoolSettings/changedAt':restoredAt,
            'schoolSettings/changedBy':currentUser?.uid||'',
            'schoolSettings/restoredAcademicYearBackup':backupId,
            'schoolSettings/restoredAcademicYear':targetYear,
            'schoolSettings/restoredAt':restoredAt,
            'schoolSettings/restoredBy':currentUser?.email||currentUser?.uid||''
          });
          await database.ref().update(updates);
          window.__activeSecretarySchoolYear=targetYear;
          localStorage.setItem(ACTIVE_SCHOOL_YEAR_KEY,targetYear);
          populateNewSchoolYearSelect();
          const enrolledYearEl=document.getElementById('enrolledAcademicYearFilter');
          if(enrolledYearEl)enrolledYearEl.value=targetYear;
          if(currentUser?.uid&&typeof loadStudents==='function')loadStudents(currentUser.uid);
          renderAssignments();renderTests();renderExams();renderVacationWorks();
          populateEnrolledBranchFilter();renderEnrolledStudents();
          const currentBadge=document.getElementById('startNewYearCurrentBadge');
          if(currentBadge)currentBadge.textContent='Année active : '+targetYear;
          const backupBadge=document.getElementById('startNewYearBackupBadge');
          if(backupBadge)backupBadge.textContent='Sauvegarde : '+targetYear;
          await loadStartNewYearBackupYears(targetYear);
          showNotification('Retour à '+targetYear+' effectué : '+Object.keys(backup.students||{}).length+' élève(s) restauré(s), '+Object.keys(backup.classes||{}).length+' classe(s). Sauvegarde de '+currentYear+' créée : '+currentBackupId+'.','success',8000);
        }catch(error){
          console.error('restoreAcademicYearBackup',error);
          showNotification('Erreur restauration du backup : '+(error.message||error),'danger');
        }
      }

      function startNewYearOpen(){
        const active=getActiveSecretarySchoolYear();
        populateNewSchoolYearSelect();
        const currentBadge=document.getElementById('startNewYearCurrentBadge');
        if(currentBadge)currentBadge.textContent='Année active : '+active;
        loadStartNewYearBackupYears(active);
        loadStartNewYearEnrollments(active);
      }

      function startNewYearComparable(value){
        return String(value||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
      }

      function startNewYearStudentClass(student){
        const candidates=[student?.class,student?.classe,student?.assignedClass,student?.classAssigned,student?.classeAffectee,student?.classes];
        for(const value of candidates){
          const arr=Array.isArray(value)?value:[value];
          const found=arr.map(v=>String(v||'').trim()).find(Boolean);
          if(found)return found;
        }
        return '';
      }

      function startNewYearStudentBranch(student){
        return secretaryNormalizeBranch(student?.branch||student?.branche||student?.branchName||student?.schoolBranch||'');
      }

      function startNewYearInscriptionBranch(inscription){
        try{return secretaryNormalizeBranch(getInscriptionBranchForSecretary(inscription)||inscription?.branch||inscription?.branche||'');}
        catch(e){return secretaryNormalizeBranch(inscription?.branch||inscription?.branche||'');}
      }

      function startNewYearIsApproved(inscription,student){
        const status=String(inscription?.statut||inscription?.status||'').trim().toLowerCase();
        if(['rejeté','rejete','rejected','annulé','annule','cancelled','supprime','supprimé','deleted'].includes(status))return false;
        if(['confirmé','confirme','approuvé','approuve','approved','confirmed','autorisé','autorise','authorized','validé','valide'].includes(status))return true;
        if(inscription?.approved===true||inscription?.authorized===true||inscription?.confirmed===true)return true;
        if(student&&inscription?.studentId&&String(inscription.studentId)===String(student.id))return true;
        if(student&&student.fromInscriptionRequest&&String(student.fromInscriptionRequest)===String(inscription.id))return true;
        return false;
      }

      function startNewYearFindStudent(inscription,students){
        const sid=String(inscription?.studentId||inscription?.studentID||inscription?.student_id||'').trim();
        if(sid){const exact=students.find(s=>String(s.id)===sid);if(exact)return exact;}
        const codes=[inscription?.codeUnique,inscription?.reference,inscription?.registrationCode].map(v=>String(v||'').trim()).filter(Boolean);
        if(codes.length){
          const exact=students.find(s=>codes.includes(String(s.reference||s.codeUnique||s.registrationCode||'').trim()));
          if(exact)return exact;
        }
        const name=startNewYearComparable(inscription?.nomPrenom||inscription?.name||'');
        const dob=startNewYearComparable(inscription?.dateNaissance||inscription?.dob||'');
        const parent=startNewYearComparable(inscription?.chefNomPrenom||inscription?.parent||'');
        let candidates=students.filter(s=>startNewYearComparable(s.name||s.nomPrenom||'')===name);
        if(dob){
          const byDob=candidates.filter(s=>startNewYearComparable(s.dob||s.dateNaissance||s.birthDate||'')===dob);
          if(byDob.length)return byDob[0];
        }
        if(parent){
          const byParent=candidates.filter(s=>startNewYearComparable(s.parent||s.parentName||s.chefNomPrenom||'')===parent);
          if(byParent.length)return byParent[0];
        }
        return candidates[0]||null;
      }

      function startNewYearClassOptions(branch,selected){
        const branchKey=secretaryNormalizeBranch(branch);
        let names=(classesData||[]).filter(c=>{
          const cb=secretaryNormalizeBranch(c.branch||c.branche||c.branchName||c.schoolBranch||'');
          return (!branchKey||!cb||cb===branchKey);
        }).map(c=>String(c.name||c.class||c.classe||'').trim()).filter(Boolean);
        names=Array.from(new Set(names)).sort(delibCompareClasses);
        if(selected&&!names.some(n=>startNewYearComparable(n)===startNewYearComparable(selected)))names.unshift(selected);
        return names;
      }

      async function loadStartNewYearEnrollments(year){
        const targetYear=normalizeSecretarySchoolYear(year)||getActiveSecretarySchoolYear();
        const body=document.getElementById('startNewYearEnrollmentTableBody');
        if(!body)return;
        const branchFilter=document.getElementById('startNewYearBranchFilter')?.value||'';
        try{
          const [insSnap,studentSnap]=await Promise.all([
            database.ref('inscriptions-scolaires').once('value'),
            database.ref('students').once('value')
          ]);
          const students=[];
          studentSnap.forEach(child=>students.push({id:child.key,...(child.val()||{})}));
          const rows=[];
          insSnap.forEach(child=>{
            const inscription={id:child.key,...(child.val()||{})};
            const inscriptionYear=delibEnrollmentYear(inscription);
            if(inscriptionYear!==targetYear||delibEnrollmentIsRejected(inscription))return;
            const branch=startNewYearInscriptionBranch(inscription);
            if(branchFilter&&branch!==secretaryNormalizeBranch(branchFilter))return;
            const student=startNewYearFindStudent(inscription,students);
            if(!startNewYearIsApproved(inscription,student))return;
            const registeredClass=delibEnrollmentClass(inscription);
            const oldClass=startNewYearStudentClass(student);
            const promotionTarget=student?.lastPromotion?.toClass||student?.promotionNextClass||student?.nextClass||'';
            const defaultClass=registeredClass||promotionTarget||'';
            const currentYear=normalizeSecretarySchoolYear(student?.academicYear||student?.anneeAcademique||student?.schoolYear||'');
            const alreadyAssigned=currentYear===targetYear&&!!oldClass;
            rows.push({
              inscriptionId:inscription.id,
              studentId:student?.id||'',
              name:inscription?.nomPrenom||inscription?.name||student?.name||'Élève sans nom',
              branch,
              oldClass,
              registeredClass,
              defaultClass,
              selectedClass:(student?.affectationYear===targetYear&&student?.class)?student.class:defaultClass,
              alreadyAssigned,
              student,
              inscription
            });
          });
          rows.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
          window.startNewYearAssignmentState={year:targetYear,rows,loadedAt:Date.now()};
          const branchEl=document.getElementById('startNewYearBranchFilter');
          if(branchEl){
            const branches=Array.from(new Set(rows.map(r=>r.branch).filter(Boolean))).sort();
            const old=branchEl.value;
            branchEl.innerHTML='<option value="">Toutes les branches</option>'+branches.map(b=>'<option value="'+b+'">'+secretaryBranchLabel(b)+'</option>').join('');
            if(branches.includes(secretaryNormalizeBranch(old)))branchEl.value=old;
          }
          renderStartNewYearEnrollmentTable();
        }catch(error){
          console.error('loadStartNewYearEnrollments',error);
          body.innerHTML='<tr><td colspan="6" class="text-center text-danger py-4">Erreur de chargement : '+String(error.message||error)+'</td></tr>';
        }
      }

      function renderStartNewYearEnrollmentTable(){
        const body=document.getElementById('startNewYearEnrollmentTableBody');
        const state=window.startNewYearAssignmentState||{rows:[]};
        if(!body)return;
        const rows=state.rows||[];
        const escape=startNewYearComparable;
        const countEl=document.getElementById('startNewYearEnrollmentCount');
        const pendingEl=document.getElementById('startNewYearPendingAssignmentCount');
        const appliedEl=document.getElementById('startNewYearAppliedCount');
        if(countEl)countEl.textContent=rows.length+' inscrit(s)';
        if(pendingEl)pendingEl.textContent=rows.filter(r=>!r.selectedClass).length+' à affecter';
        if(appliedEl)appliedEl.textContent=rows.filter(r=>r.alreadyAssigned).length+' déjà affecté(s)';
        if(!rows.length){
          body.innerHTML='<tr><td colspan="6" class="text-center text-muted py-4">Aucune inscription autorisée trouvée pour '+(state.year||getActiveSecretarySchoolYear())+'.</td></tr>';
          return;
        }
        body.innerHTML=rows.map((row,index)=>{
          const options=startNewYearClassOptions(row.branch,row.selectedClass);
          const selectId='start-new-year-class-'+index;
          const opts='<option value="">Choisir la nouvelle classe</option>'+options.map(c=>'<option value="'+String(c).replace(/"/g,'&quot;')+'" '+(startNewYearComparable(c)===startNewYearComparable(row.selectedClass)?'selected':'')+'>'+String(c).replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</option>').join('');
          const status=row.alreadyAssigned&&row.selectedClass?'<span class="badge bg-success">Déjà affecté</span>':'<span class="badge bg-warning text-dark">À affecter</span>';
          const studentClass=row.oldClass||'<span class="text-muted">--</span>';
          const proposed=row.registeredClass||row.student?.lastPromotion?.toClass||'<span class="text-muted">--</span>';
          return `<tr>
            <td><strong>${String(row.name||'').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</strong><br><small class="text-muted">${row.studentId?'Fiche élève liée':'Nouvelle fiche à créer si nécessaire'}</small></td>
            <td>${secretaryBranchLabel(row.branch)||'--'}</td>
            <td>${studentClass}</td>
            <td>${proposed}</td>
            <td><select id="${selectId}" class="form-select form-select-sm" onchange="startNewYearAssignmentChanged(${index},this.value)">${opts}</select></td>
            <td>${status}</td>
          </tr>`;
        }).join('');
      }

      function startNewYearAssignmentChanged(index,value){
        const state=window.startNewYearAssignmentState;
        if(!state||!state.rows[index])return;
        state.rows[index].selectedClass=String(value||'').trim();
        state.rows[index].alreadyAssigned=false;
        renderStartNewYearEnrollmentTable();
      }

      async function applyStartNewYearAssignments(){
        const state=window.startNewYearAssignmentState;
        const active=getActiveSecretarySchoolYear();
        if(!state||!state.rows?.length)return showNotification('Aucun élève inscrit à affecter.','info');
        if(state.year!==active)return showNotification('Cette liste correspond à '+state.year+'. Démarrez d’abord cette année scolaire.','warning');
        const selected=state.rows.filter(r=>r.selectedClass);
        if(!selected.length)return showNotification('Sélectionnez au moins une nouvelle classe.','warning');
        if(!confirm('Appliquer les nouvelles classes à '+selected.length+' élève(s) pour '+state.year+' ?\\n\\nL’ancienne année a été sauvegardée. Une nouvelle sauvegarde sera également créée avant cette affectation.'))return;
        try{
          const backupId=await createAcademicYearBackup(state.year);
          const updates={};
          const now=Date.now();
          const created=[];
          for(const row of selected){
            let studentId=row.studentId;
            const before=row.student?JSON.parse(JSON.stringify(row.student)):{};
            const assignmentBranch=secretaryNormalizeBranch(row.branch||startNewYearStudentBranch(before)||'');
            const targetClassRecord=[...(classesData||[]),...(allClassesData||[])].find(c=>
              normalizeKey(c.name||c.className||c.class||c.classe||'')===normalizeKey(row.selectedClass) &&
              (!assignmentBranch||secretaryNormalizeBranch(c.branch||c.branche||c.branchName||c.schoolBranch||'')===assignmentBranch) &&
              (!normalizeSecretarySchoolYear(c.academicYear||c.anneeAcademique||c.schoolYear||c.year||'')||
                normalizeSecretarySchoolYear(c.academicYear||c.anneeAcademique||c.schoolYear||c.year||'')===state.year)
            );
            const targetClassId=targetClassRecord?.id||targetClassRecord?.classId||row.selectedClass;
            if(!studentId){
              const ref=database.ref('students').push();
              studentId=ref.key;
              const i=row.inscription||{};
              const name=String(i.nomPrenom||i.name||row.name||'').trim();
              const newStudentData={
                name,
                dob:i.dateNaissance||i.dob||'',
                gender:(i.sexe||i.gender||'').toString().toLowerCase().startsWith('g')?'Masculin':((i.sexe||i.gender||'')?'Féminin':''),
                parent:i.chefNomPrenom||i.parent||'',
                phone:i.chefTelephone||i.parentPhone||i.phone||'',
                parentEmail:i.parentEmail||'',
                address:i.address||[i.ville,i.secteur,i.umurenge,i.akagari,i.umudugudu].filter(Boolean).join(', '),
                branch:assignmentBranch,
                branche:assignmentBranch,
                branchName:assignmentBranch,
                schoolBranch:assignmentBranch,
                class:row.selectedClass,
                classe:row.selectedClass,
                classes:[row.selectedClass],
                className:row.selectedClass,
                class_name:row.selectedClass,
                classroom:row.selectedClass,
                classAssigned:row.selectedClass,
                assignedClass:row.selectedClass,
                assignedClasses:[row.selectedClass],
                classeAffectee:row.selectedClass,
                classeAffectée:row.selectedClass,
                classeDemandee:row.selectedClass,
                classId:targetClassId,
                classID:targetClassId,
                classeId:targetClassId,
                classeID:targetClassId,
                academicYear:state.year,
                anneeAcademique:state.year,
                schoolYear:state.year,
                year:state.year,
                status:'Actif',
                fromInscriptionRequest:row.inscriptionId,
                source:i.source||i.origine||'inscription-scolaire',
                createdAt:now,
                dateAdded:new Date().toISOString(),
                updatedAt:now
              };
              // Éviter le conflit Firebase d'une mise à jour parent + enfant dans le même update().
              Object.entries(newStudentData).forEach(([field,value])=>{
                updates[`students/${studentId}/${field}`]=value;
              });
              updates[`inscriptions-scolaires/${row.inscriptionId}/studentId`]=studentId;
              created.push(studentId);
            }else{
              secretaryAddCanonicalClassUpdates(updates, studentId, row.selectedClass, assignmentBranch, state.year);
              updates[`students/${studentId}/status`]='Actif';
              updates[`students/${studentId}/fromInscriptionRequest`]=row.inscriptionId;
            }
            updates[`students/${studentId}/newAcademicYearAssignment`]={
              fromAcademicYear:normalizeSecretarySchoolYear(before.academicYear||before.anneeAcademique||''),
              fromClass:startNewYearStudentClass(before),
              toAcademicYear:state.year,
              toClass:row.selectedClass,
              toBranch:row.branch||startNewYearStudentBranch(before),
              inscriptionId:row.inscriptionId,
              at:now,
              by:currentUser?.email||currentUser?.uid||''
            };
            updates[`inscriptions-scolaires/${row.inscriptionId}/classeAffectee`]=row.selectedClass;
            updates[`inscriptions-scolaires/${row.inscriptionId}/affectationStatus`]='APPLIED';
            updates[`inscriptions-scolaires/${row.inscriptionId}/affectationYear`]=state.year;
            updates[`inscriptions-scolaires/${row.inscriptionId}/affecteeAt`]=now;
            updates[`inscriptions-scolaires/${row.inscriptionId}/studentId`]=studentId;
          }
          await database.ref().update(updates);
          for(const row of selected){
            const sid=row.studentId||created.shift();
            if(!sid)continue;
            const ref=database.ref(`academicYearTransitionHistory/${state.year}/${sid}`).push();
            await ref.set({
              type:'NEW_ACADEMIC_YEAR_CLASS_ASSIGNMENT',
              academicYear:state.year,
              inscriptionId:row.inscriptionId,
              before:row.student||null,
              after:{
                class:row.selectedClass,
                classes:[row.selectedClass],
                branch:row.branch||startNewYearStudentBranch(row.student),
                academicYear:state.year,
                anneeAcademique:state.year
              },
              createdAt:now,
              createdBy:currentUser?.email||currentUser?.uid||''
            });
          }
          await loadStartNewYearEnrollments(state.year);
          if(currentUser?.uid&&typeof loadStudents==='function')loadStudents(currentUser.uid);
          showNotification('Affectation terminée : '+selected.length+' élève(s). Backup : '+backupId+'.','success',8000);
        }catch(error){
          console.error('applyStartNewYearAssignments',error);
          showNotification('Erreur lors de l’affectation des nouvelles classes : '+(error.message||error),'danger');
        }
      }

      async function createStartNewYearBackup(){
        try{
          const year=getActiveSecretarySchoolYear();
          const id=await createAcademicYearBackup(year);
          await loadStartNewYearBackupYears(year);
          showNotification('Backup de '+year+' créé avec succès : '+id+'.','success');
        }catch(error){
          console.error('createStartNewYearBackup',error);
          showNotification('Impossible de créer le backup : '+(error.message||error),'danger');
        }
      }

      function openSettings() {
        const modal = new bootstrap.Modal(document.getElementById('settingsModal'));
        
        if (currentUser) {
          document.getElementById('profileEmail').value = currentUser.email;
          const profileNewEmailEl = document.getElementById('profileNewEmail');
          if (profileNewEmailEl) profileNewEmailEl.value = currentUser.email || '';
          database.ref('users/' + currentUser.uid).once('value').then(snap => {
            const data = snap.val() || {};
            document.getElementById('profileName').value = data.displayName || '';
            document.getElementById('profilePhoto').value = data.photoURL || '';
            selectedBranchConfig = normalizeKey(data.branchConfig || selectedBranchConfig || localStorage.getItem(branchConfigStorageKey) || '');
            populateBranchConfigOptions();
            document.getElementById('profileBranchConfig').value = selectedBranchConfig || '';
          });
        } else {
          populateBranchConfigOptions();
        }
        
        // Charger les préférences de langue
        document.querySelectorAll('input[name="interfaceLanguage"]').forEach(radio => {
          radio.checked = radio.value === currentLanguage;
        });
        document.getElementById('autoTranslate').checked = translationEnabled;
        
        // Charger les branches et l’année scolaire active
        loadBranchesList();
        populateNewSchoolYearSelect();
        loadActiveSecretarySchoolYear().then(() => populateNewSchoolYearSelect());
        populateNewSchoolYearSelect();
        loadActiveSecretarySchoolYear().then(() => populateNewSchoolYearSelect());
        
        modal.show();
      }

      function toggleSecretaryPasswordVisibility(inputId, triggerBtn) {
        const input = document.getElementById(inputId);
        if (!input) return;

        const reveal = input.type === 'password';
        input.type = reveal ? 'text' : 'password';
        if (triggerBtn) triggerBtn.textContent = reveal ? 'Masquer' : 'Afficher';
      }

      function getSecretaryFriendlyAuthError(error) {
        const code = (error && error.code) || '';
        switch (code) {
          case 'auth/invalid-email':
            return 'Adresse email invalide.';
          case 'auth/email-already-in-use':
            return 'Cet email est deja utilise par un autre compte.';
          case 'auth/weak-password':
            return 'Le nouveau mot de passe est trop faible.';
          case 'auth/wrong-password':
            return 'Le mot de passe actuel est incorrect.';
          case 'auth/requires-recent-login':
            return 'Session sensible expiree. Reconnectez-vous puis recommencez.';
          default:
            return (error && error.message) || 'Erreur lors de la mise a jour du compte.';
        }
      }

      async function updateSecretaryCredentials() {
        const user = auth.currentUser;
        if (!user) {
          showNotification('Aucun utilisateur connecte. Veuillez vous reconnecter.', 'error');
          return;
        }

        const newEmailInput = document.getElementById('profileNewEmail');
        const currentPasswordInput = document.getElementById('profileCurrentPassword');
        const newPasswordInput = document.getElementById('profileNewPassword');
        const confirmPasswordInput = document.getElementById('profileConfirmPassword');
        const updateBtn = document.getElementById('updateSecretaryCredsBtn');

        const newEmail = (newEmailInput?.value || '').trim();
        const currentPassword = (currentPasswordInput?.value || '').trim();
        const newPassword = (newPasswordInput?.value || '').trim();
        const confirmPassword = (confirmPasswordInput?.value || '').trim();

        const currentEmail = (user.email || '').trim();
        const wantsEmailChange = !!newEmail && newEmail.toLowerCase() !== currentEmail.toLowerCase();
        const wantsPasswordChange = !!newPassword;

        if (!wantsEmailChange && !wantsPasswordChange) {
          showNotification('Aucun changement detecte.', 'warning');
          return;
        }

        if (!currentPassword) {
          showNotification('Entrez le mot de passe actuel pour confirmer.', 'warning');
          return;
        }

        if (wantsPasswordChange) {
          if (newPassword.length < 6) {
            showNotification('Le nouveau mot de passe doit contenir au moins 6 caracteres.', 'warning');
            return;
          }
          if (newPassword !== confirmPassword) {
            showNotification('La confirmation du nouveau mot de passe ne correspond pas.', 'warning');
            return;
          }
        }

        const originalBtnHtml = updateBtn ? updateBtn.innerHTML : '';
        if (updateBtn) {
          updateBtn.disabled = true;
          updateBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Mise a jour...';
        }

        try {
          const credential = firebase.auth.EmailAuthProvider.credential(currentEmail || newEmail, currentPassword);
          await user.reauthenticateWithCredential(credential);

          if (wantsEmailChange) {
            await user.updateEmail(newEmail);
            await database.ref('users/' + user.uid).update({
              email: newEmail,
              updatedAt: Date.now()
            });
            await database.ref('secretaries/' + user.uid).update({
              email: newEmail,
              updatedAt: Date.now()
            });
            currentUser.email = newEmail;
            const currentUserLabel = document.getElementById('currentUser');
            if (currentUserLabel) currentUserLabel.textContent = newEmail;
            const profileEmailInput = document.getElementById('profileEmail');
            if (profileEmailInput) profileEmailInput.value = newEmail;
            if (newEmailInput) newEmailInput.value = newEmail;
          }

          if (wantsPasswordChange) {
            await user.updatePassword(newPassword);
          }

          if (currentPasswordInput) currentPasswordInput.value = '';
          if (newPasswordInput) newPasswordInput.value = '';
          if (confirmPasswordInput) confirmPasswordInput.value = '';

          showNotification('Identifiants mis a jour avec succes dans Firebase Auth.', 'success');
        } catch (error) {
          console.error('Erreur updateSecretaryCredentials:', error);
          showNotification(getSecretaryFriendlyAuthError(error), 'error');
        } finally {
          if (updateBtn) {
            updateBtn.disabled = false;
            updateBtn.innerHTML = originalBtnHtml;
          }
        }
      }

      document.getElementById('profileForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const updates = {
          displayName: document.getElementById('profileName').value,
          photoURL: document.getElementById('profilePhoto').value,
          branchConfig: normalizeKey(document.getElementById('profileBranchConfig').value || ''),
          updatedAt: Date.now(),
        };
        const roleUpdates = {
          name: updates.displayName || '',
          displayName: updates.displayName || '',
          photoURL: updates.photoURL || '',
          branchConfig: updates.branchConfig || '',
          updatedAt: Date.now(),
        };

        Promise.all([
          database.ref('users/' + currentUser.uid).update(updates),
          database.ref('secretaries/' + currentUser.uid).update(roleUpdates)
        ]).then(() => {
          selectedBranchConfig = updates.branchConfig;
          localStorage.setItem(branchConfigStorageKey, selectedBranchConfig);
          if (currentUser && typeof currentUser === 'object') {
            currentUser.displayName = updates.displayName;
          }
          const currentUserLabel = document.getElementById('currentUser');
          if (currentUserLabel && updates.displayName) currentUserLabel.textContent = updates.displayName;
          // Note: applyBranchConfig() is now called by the onChange handler of profileBranchConfig
          showNotification('Profil mis à jour', 'success');
          bootstrap.Modal.getInstance(document.getElementById('settingsModal')).hide();
        });
      });

      // Gestionnaire pour le changement de langue
      document.addEventListener('change', (e) => {
        if (e.target.name === 'interfaceLanguage') {
          changeLanguage(e.target.value);
        }
      });

      // Gestionnaire pour la traduction automatique
      document.getElementById('autoTranslate').addEventListener('change', (e) => {
        translationEnabled = e.target.checked;
        localStorage.setItem('translationEnabled', translationEnabled);
        showNotification(translationEnabled ? 'Traduction automatique activée' : 'Traduction automatique désactivée', 'info');
      });

      // ═══ GESTIONNAIRE POUR LA SÉLECTION DE BRANCHE SECRÉTAIRE ═══
      // Applique immédiatement le filtre de branche à tous les éléments du portail
      document.getElementById('profileBranchConfig').addEventListener('change', (e) => {
        const selectedBranch = normalizeKey(e.target.value);
        selectedBranchConfig = selectedBranch;
        localStorage.setItem(branchConfigStorageKey, selectedBranch);
        
        // Optionnel : sauvegarder aussi dans Firebase
        if (currentUser) {
          database.ref('users/' + currentUser.uid).update({
            branchConfig: selectedBranch
          }).catch(err => console.error('Erreur lors de la sauvegarde de la branche:', err));
        }
        
        // Appliquer le filtre immédiatement à tous les éléments
        applyBranchConfig();
        
        const branchName = selectedBranch || 'Toutes les branches';
        showNotification(`Filtre appliqué: ${branchName}`, 'success');
      });

      // Gestionnaire pour le formulaire d'ajout de branche
      document.getElementById('addBranchForm').addEventListener('submit', (e) => {
        e.preventDefault();
        saveNewBranch();
      });

      function toggleLanguage() {
        const newLang = currentLanguage === 'fr' ? 'en' : 'fr';
        changeLanguage(newLang);
      }

      // Gestion des branches
      function openAddBranchModal() {
        document.getElementById('addBranchForm').reset();
        const modal = new bootstrap.Modal(document.getElementById('addBranchModal'));
        modal.show();
      }

      async function saveNewBranch() {
        const form = document.getElementById('addBranchForm');
        if (!form.checkValidity()) {
          form.reportValidity();
          return;
        }

        const branchName = document.getElementById('newBranchName').value.trim();
        const displayName = document.getElementById('newBranchDisplayName').value.trim() || branchName;
        const address = document.getElementById('newBranchAddress').value.trim();
        const phone = document.getElementById('newBranchPhone').value.trim();
        const email = document.getElementById('newBranchEmail').value.trim();
        const description = document.getElementById('newBranchDescription').value.trim();

        const normalizedName = normalizeKey(branchName);

        try {
          // Vérifier si la branche existe déjà
          const existingBranches = await database.ref('branches').once('value');
          const branches = existingBranches.val() || {};
          
          if (branches[normalizedName]) {
            showNotification('Cette branche existe déjà', 'warning');
            return;
          }

          // Créer la nouvelle branche
          const branchData = {
            id: normalizedName,
            name: branchName,
            displayName: displayName,
            address: address,
            phone: phone,
            email: email,
            description: description,
            createdAt: new Date().toISOString(),
            createdBy: currentUser ? currentUser.uid : 'system',
            active: true
          };

          await database.ref('branches/' + normalizedName).set(branchData);

          // Fermer la modal et recharger la liste
          bootstrap.Modal.getInstance(document.getElementById('addBranchModal')).hide();
          loadBranchesList();
          
          showNotification(`Branche "${displayName}" créée avec succès`, 'success');
          
          // Recharger les options de branche dans les paramètres
          populateBranchConfigOptions();

        } catch (error) {
          console.error('Erreur lors de la création de la branche:', error);
          showNotification('Erreur lors de la création de la branche', 'danger');
        }
      }

      async function loadBranchesList() {
        const container = document.getElementById('branchesList');
        if (!container) return;

        try {
          const branchesSnap = await database.ref('branches').once('value');
          const branches = branchesSnap.val() || {};

          let html = '';

          if (Object.keys(branches).length === 0) {
            html = `
              <div class="col-12">
                <div class="alert alert-info">
                  <i class="bi bi-info-circle me-2"></i>
                  Aucune branche personnalisée n'a encore été créée. Les branches sont automatiquement détectées depuis les données des élèves et enseignants.
                </div>
              </div>
            `;
          } else {
            Object.values(branches).forEach(branch => {
              html += `
                <div class="col-md-6 col-lg-4 mb-3">
                  <div class="card h-100 border-0 shadow-sm">
                    <div class="card-body">
                      <div class="d-flex justify-content-between align-items-start mb-2">
                        <h6 class="card-title mb-0">
                          <i class="bi bi-building text-success me-2"></i>${branch.displayName || branch.name}
                        </h6>
                        <span class="badge ${branch.active ? 'bg-success' : 'bg-secondary'}">${branch.active ? 'Active' : 'Inactive'}</span>
                      </div>
                      <p class="card-text small text-muted mb-2">${branch.description || 'Aucune description'}</p>
                      ${branch.address ? `<small class="text-muted d-block"><i class="bi bi-geo-alt me-1"></i>${branch.address}</small>` : ''}
                      ${branch.phone ? `<small class="text-muted d-block"><i class="bi bi-telephone me-1"></i>${branch.phone}</small>` : ''}
                      ${branch.email ? `<small class="text-muted d-block"><i class="bi bi-envelope me-1"></i>${branch.email}</small>` : ''}
                      <div class="mt-3">
                        <button class="btn btn-outline-primary btn-sm me-2" onclick="editBranch('${branch.id}')">
                          <i class="bi bi-pencil me-1"></i>Modifier
                        </button>
                        <button class="btn btn-outline-danger btn-sm" onclick="deleteBranch('${branch.id}', '${branch.displayName || branch.name}')">
                          <i class="bi bi-trash me-1"></i>Supprimer
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              `;
            });
          }

          container.innerHTML = html;

        } catch (error) {
          console.error('Erreur lors du chargement des branches:', error);
          container.innerHTML = '<div class="col-12"><div class="alert alert-danger">Erreur lors du chargement des branches</div></div>';
        }
      }

      async function deleteBranch(branchId, branchName) {
        if (!confirm(`Êtes-vous sûr de vouloir supprimer la branche "${branchName}" ?\n\nCette action est irréversible et peut affecter les données associées.`)) {
          return;
        }

        try {
          await database.ref('branches/' + branchId).remove();
          loadBranchesList();
          populateBranchConfigOptions();
          showNotification(`Branche "${branchName}" supprimée`, 'success');
        } catch (error) {
          console.error('Erreur lors de la suppression de la branche:', error);
          showNotification('Erreur lors de la suppression de la branche', 'danger');
        }
      }

      function editBranch(branchId) {
        // TODO: Implémenter l'édition de branche
        showNotification('Fonction d\'édition à implémenter', 'info');
      }

      // Gestion des préférences
      function savePreferences() {
        const theme = document.getElementById('themePreference').value;
        const fontSize = document.getElementById('fontSizePreference').value;
        const emailNotif = document.getElementById('emailNotifications').checked;
        const browserNotif = document.getElementById('browserNotifications').checked;
        const animations = document.getElementById('animationsEnabled').checked;

        const preferences = {
          theme: theme,
          fontSize: fontSize,
          emailNotifications: emailNotif,
          browserNotifications: browserNotif,
          animationsEnabled: animations,
          updatedAt: new Date().toISOString()
        };

        localStorage.setItem('secretaryPreferences', JSON.stringify(preferences));
        
        // Appliquer les préférences
        applyPreferences(preferences);
        
        showNotification('Préférences enregistrées', 'success');
      }

      function resetPreferences() {
        if (confirm('Réinitialiser toutes les préférences ?')) {
          localStorage.removeItem('secretaryPreferences');
          location.reload();
        }
      }

      function applyPreferences(preferences) {
        if (!preferences) return;

        // Appliquer le thème
        document.documentElement.setAttribute('data-theme', preferences.theme || 'light');
        
        // Appliquer la taille de police
        document.documentElement.setAttribute('data-font-size', preferences.fontSize || 'medium');
        
        // Appliquer les animations
        document.documentElement.setAttribute('data-animations', preferences.animationsEnabled ? 'enabled' : 'disabled');
      }

      // Charger les préférences au démarrage
      function loadPreferences() {
        const saved = localStorage.getItem('secretaryPreferences');
        if (saved) {
          const preferences = JSON.parse(saved);
          applyPreferences(preferences);
          
          // Remplir le formulaire
          if (document.getElementById('themePreference')) {
            document.getElementById('themePreference').value = preferences.theme || 'light';
            document.getElementById('fontSizePreference').value = preferences.fontSize || 'medium';
            document.getElementById('emailNotifications').checked = preferences.emailNotifications !== false;
            document.getElementById('browserNotifications').checked = preferences.browserNotifications || false;
            document.getElementById('animationsEnabled').checked = preferences.animationsEnabled !== false;
          }
        }
      }

      function logout() {
        if (confirm('Déconnexion ?')) {
          auth.signOut().then(() => window.location.href = 'Auth.html');
        }
      }

      function showNotification(message, type) {
        const notification = document.getElementById('notification');
        const title = document.getElementById('notification-title');
        const messageEl = document.getElementById('notification-message');
        notification.className = 'alert-notification alert alert-' + type;
        title.textContent = type === 'success' ? 'Succès' : type === 'danger' ? 'Erreur' : 'Info';
        messageEl.textContent = message;
        notification.style.display = 'block';
        setTimeout(() => notification.classList.add('show'), 10);
        setTimeout(() => {
          notification.classList.remove('show');
          setTimeout(() => notification.style.display = 'none', 300);
        }, 5000);
      }

      function showBulletinAlert(message, type = 'warning', autoDismissMs = 0) {
        const el = document.getElementById('missingPointsAlert');
        if (!el) return;
        const icons = { warning: '⚠️', danger: '❌', success: '✅', info: 'ℹ️' };
        const colors = {
          warning: 'border-left: 5px solid #f39c12; background: #fef9e7;',
          danger:  'border-left: 5px solid #e74c3c; background: #fdedec;',
          success: 'border-left: 5px solid #27ae60; background: #eafaf1;',
          info:    'border-left: 5px solid #3498db; background: #eaf4fb;'
        };
        el.setAttribute('style',
          `display: flex !important; margin: 16px 0; border-radius: 10px;
           padding: 14px 18px; font-size: 0.9rem; font-weight: 600;
           align-items: center; gap: 12px; ${colors[type] || colors.warning}`
        );
        el.innerHTML = `
          <span style="font-size:1.4rem;">${icons[type] || '⚠️'}</span>
          <span style="flex:1;">${message}</span>
          <button onclick="hideBulletinAlert()" style="background:none;border:none;
            font-size:1.2rem;cursor:pointer;color:#7f8c8d;line-height:1;">✕</button>
        `;
        if (autoDismissMs > 0) setTimeout(hideBulletinAlert, autoDismissMs);
      }

      function hideBulletinAlert() {
        const el = document.getElementById('missingPointsAlert');
        if (el) el.style.display = 'none';
      }

      function hideNotification() {
        document.getElementById('notification').style.display = 'none';
      }

      /* ══════════════════════════════════════════════════════════════════
         MODULE DÉLIBÉRATION — Promotion / redoublement de fin de période
      ══════════════════════════════════════════════════════════════════ */
      const DELIB_CONFIG = {
        passThreshold: 50,
        repechageThreshold: 40
      };
      let delibState = {
        branch: '',
        year: '',
        sequence: [],
        currentIndex: -1,
        results: {},
        classStatus: {},
        overrides: {},
        transitionPlans: {},
        transitionConfirmed: {},
        rawStudents: [],
        enrollmentIndex: [],
        unlinkedEnrollments: [],
        annualBulletinIndex: new Map(),
        annualBulletinIndexYear: '',
        annualBulletinIndexBranch: '',
        rosterYear: '',
        rosterBranch: ''
      };
      let delibEnrollmentLoadGeneration = 0;
      let delibSavedResultsGeneration = 0;
      let delibClassesGridGeneration = 0;
      function delibCurrentSchoolYearLabel() {
        // Le module de délibération utilise la même année d'école partagée que le secrétariat.
        if (typeof getActiveSecretarySchoolYear === 'function') {
          const active = normalizeSecretarySchoolYear(getActiveSecretarySchoolYear());
          if (active) return active;
        }
        const now = new Date();
        const y = now.getFullYear();
        const startYear = now.getMonth() >= 7 ? y : y - 1;
        return `${startYear}-${startYear + 1}`;
      }
      function delibPopulateYearSelect() {
        const select = document.getElementById('delibYearSelect');
        if (!select) return;
        const current = delibCurrentSchoolYearLabel();
        const startYear = parseInt(current.split('-')[0], 10);
        let options = '';
        for (let y = startYear - 1; y <= startYear + 1; y++) {
          const label = `${y}-${y + 1}`;
          options += `<option value="${label}" ${label === current ? 'selected' : ''}>${label}</option>`;
        }
        select.innerHTML = options;
        delibState.year = current;
        select.addEventListener('change', () => { delibState.year = select.value; delibOpenHome(); });
      }
      function delibClassSortKey(name) {
        const n = normalizeClassWithoutBranchSuffixForBulletin(name || '');
        const m = n.match(/^([NP])(\d+)([A-Z]?)$/i);
        if (!m) return [9, 99, n];
        const levelOrder = m[1].toUpperCase() === 'N' ? 0 : 1;
        return [levelOrder, parseInt(m[2], 10), m[3] || ''];
      }
      function delibCompareClasses(a, b) {
        const ka = delibClassSortKey(a), kb = delibClassSortKey(b);
        for (let i = 0; i < ka.length; i++) {
          if (ka[i] < kb[i]) return -1;
          if (ka[i] > kb[i]) return 1;
        }
        return 0;
      }
      function delibBuildSequence(branch) {
        const key = normalizeKey(branch); const selectedYear = normalizeSecretarySchoolYear(delibState.year || '');
        const names = getSecretaryClassesForYear(selectedYear, branch).map(c => String(c.name || c.className || c.class || c.classe || '').trim()).filter(Boolean);
        (delibState.rawStudents || []).forEach(st => { const sb = normalizeKey(st.branch || st.branche || st.branchName || st.schoolBranch || ''); const sy = normalizeSecretarySchoolYear(st.academicYear || st.anneeAcademique || st.schoolYear || st.year || ''); const n = String(getSecretaryStudentClass(st) || st.class || st.classe || '').trim(); if ((!key || !sb || sb === key) && (!selectedYear || !sy || sy === selectedYear) && n) names.push(n); });
        return Array.from(new Set(names.map(n => n.trim()).filter(Boolean))).sort(delibCompareClasses);
      }
      function delibFindClassNameInBranch(branch, targetClass) {
        const wanted = normalizeClassWithoutBranchSuffixForBulletin(targetClass).toUpperCase();
        const candidates = getSecretaryClassesForYear(getActiveSecretarySchoolYear(), branch).filter(c => normalizeClassWithoutBranchSuffixForBulletin(String(c.name || c.className || c.class || c.classe || '')).toUpperCase() === wanted).map(c => String(c.name || c.className || c.class || c.classe || '').trim()).filter(Boolean);
        return candidates.find(n => normalizeKey(n) === normalizeKey(targetClass)) || candidates[0] || '';
      }
      function delibSuggestNextClass(branch,className){
        const token=normalizeClassWithoutBranchSuffixForBulletin(className).toUpperCase();
        // Maternelle : N1, N1A et N1B représentent le même niveau.
        // N1A/N1B ne doivent jamais pointer l'un vers l'autre : les deux vont vers N2.
        const nurseryLevel = token.match(/^N(\d+)(?:[AB])?$/i);
        if(nurseryLevel){
          const level=Number(nurseryLevel[1]);
          const nextBase='N'+(level+1);
          const sameBranchNext=delibFindClassNameInBranch(branch,nextBase);
          if(sameBranchNext) return {branch:branch,class:sameBranchNext,crossBranch:false,endOfCycle:false,nurseryProgression:true};
          if(level>=3) return {branch:'',class:'',crossBranch:false,endOfCycle:true};
          return {branch:branch,class:nextBase,crossBranch:false,endOfCycle:false,nurseryProgression:true};
        }
        const seq=getSecretaryClassesForYear(getActiveSecretarySchoolYear(), branch).map(c=>String(c.name||c.className||c.class||c.classe||'').trim()).filter(Boolean).sort(delibCompareClasses);
        const idx=seq.findIndex(c=>normalizeKey(c)===normalizeKey(className));
        if(idx>=0&&idx<seq.length-1)return {branch:branch,class:seq[idx+1],crossBranch:false,endOfCycle:false};
        if(token==='N3'&&normalizeKey(branch)!=='gisozi'){
          const gisoziSeq=getSecretaryClassesForYear(getActiveSecretarySchoolYear(),'gisozi').map(c=>String(c.name||c.className||c.class||c.classe||'').trim()).filter(c=>/^P1/i.test(normalizeClassWithoutBranchSuffixForBulletin(c))).sort(delibCompareClasses);
          return {branch:'gisozi',class:gisoziSeq[0]||'',crossBranch:true,endOfCycle:false};
        }
        if(token==='P5')return {branch:'',class:'',crossBranch:false,endOfCycle:true};
        return {branch:branch,class:'',crossBranch:false,endOfCycle:false,unknown:true};
      }
      function delibIsPrimaryClass(className) {
        return /^P\d/i.test(normalizeClassWithoutBranchSuffixForBulletin(className));
      }
      async function delibGetStudentAverage(student, branch, className) {
        const year = normalizeSecretarySchoolYear(delibState.year || delibCurrentSchoolYearLabel());
        const branchKey = normalizeKey(secretaryNormalizeBranch(branch || ''));
        const key = `${branchKey}|${normalizeClassWithoutBranchSuffixForBulletin(className)}|${String(student?.id || '')}`;
        if (delibState.annualBulletinIndexYear === year && delibState.annualBulletinIndexBranch === branchKey && delibState.annualBulletinIndex instanceof Map) {
          const indexed = delibState.annualBulletinIndex.get(key);
          if (!indexed) return { average: null, isNumeric: false, hasAnnualBulletin: false };
          return { average: indexed.average, isNumeric: indexed.isNumeric, hasAnnualBulletin: true, entry: indexed.entry };
        }
        try {
          const candidates = getBulletinCollectionCandidates(branch, className);
          let best = null;
          for (const path of candidates) {
            const entries = await getBulletinEntriesByPathCached(path);
            entries.forEach(e => {
              if (String(e.studentId || e.studentUid || '').trim() !== String(student.id)) return;
              if (normalizeTrimesterForBulletin(e.trimester || e.trimestre) !== 'BN') return;
              const rawYear = e.academicYear || e.anneeAcademique || e.schoolYear || e.schoolyear || e.anneeScolaire || e.annee || e.year || '';
              const entryYear = normalizeSecretarySchoolYear(rawYear);
              if (entryYear && entryYear !== year) return;
              const entryClass = e.class || e.classe || e.className || '';
              if (entryClass && normalizeClassWithoutBranchSuffixForBulletin(entryClass) !== normalizeClassWithoutBranchSuffixForBulletin(className)) return;
              if (!best || getBulletinTimestamp(e) > getBulletinTimestamp(best)) best = e;
            });
          }
          if (!best) return { average: null, isNumeric: false, hasAnnualBulletin: false };
          const raw = best.average ?? best.annualPct ?? best.percentage ?? calculateGeneralAverageSecretary(best);
          const avg = parseFloat((raw ?? '').toString().replace(',', '.').replace('%', ''));
          return { average: Number.isNaN(avg) ? null : avg, isNumeric: !Number.isNaN(avg), hasAnnualBulletin: true, entry: best };
        } catch (err) {
          console.warn('delibGetStudentAverage error', err);
          return { average: null, isNumeric: false, hasAnnualBulletin: false };
        }
      }
      async function delibPrepareAnnualBulletinIndex(year, branch) {
        const targetYear = normalizeSecretarySchoolYear(year || delibCurrentSchoolYearLabel());
        const branchKey = normalizeKey(secretaryNormalizeBranch(branch || ''));
        const index = new Map();
        const classNames = delibBuildSequence(secretaryNormalizeBranch(branch || ''));
        const paths = new Map();
        classNames.forEach(className => getBulletinCollectionCandidates(branch, className).forEach(path => {
          if (!paths.has(path)) paths.set(path, new Set());
          paths.get(path).add(className);
        }));
        for (const [path, possibleClasses] of paths.entries()) {
          let entries = [];
          try { entries = await getBulletinEntriesByPathCached(path); }
          catch (err) { console.warn('Erreur chargement bulletins de deliberation', path, err); continue; }
          for (const entry of entries) {
            if (normalizeTrimesterForBulletin(entry.trimester || entry.trimestre) !== 'BN') continue;
            const sid = String(entry.studentId || entry.studentUid || '').trim();
            if (!sid) continue;
            const rawYear = entry.academicYear || entry.anneeAcademique || entry.schoolYear || entry.schoolyear || entry.anneeScolaire || entry.annee || entry.year || '';
            const entryYear = normalizeSecretarySchoolYear(rawYear);
            if (entryYear && entryYear !== targetYear) continue;
            const entryBranch = entry.branch || entry.schoolBranch || entry.branche || '';
            if (branchKey && entryBranch && !isBranchCompatibleForBulletin(branch, entryBranch)) continue;
            let entryClass = String(entry.class || entry.classe || entry.className || '').trim();
            if (entryClass) {
              entryClass = classNames.find(c => normalizeClassWithoutBranchSuffixForBulletin(c) === normalizeClassWithoutBranchSuffixForBulletin(entryClass)) || '';
              if (!entryClass || !possibleClasses.has(entryClass)) continue;
            } else {
              // Legacy bulletin records may omit class; use the class encoded in the collection path.
              entryClass = [...possibleClasses][0] || '';
            }
            if (!entryClass) continue;
            const raw = entry.average ?? entry.annualPct ?? entry.percentage ?? calculateGeneralAverageSecretary(entry);
            const parsed = parseFloat((raw ?? '').toString().replace(',', '.').replace('%', ''));
            const key = `${branchKey}|${normalizeClassWithoutBranchSuffixForBulletin(entryClass)}|${sid}`;
            const previous = index.get(key);
            if (!previous || getBulletinTimestamp(entry) > getBulletinTimestamp(previous.entry)) {
              index.set(key, { entry, average: Number.isNaN(parsed) ? null : parsed, isNumeric: !Number.isNaN(parsed) });
            }
          }
        }
        return index;
      }
      function delibSuggestDecision(average) {
        if (average === null || average === undefined || !Number.isFinite(Number(average))) return 'A_VERIFIER';
        if (average >= DELIB_CONFIG.passThreshold) return 'ADMIS';
        if (average >= DELIB_CONFIG.repechageThreshold) return 'REPECHAGE';
        return 'REDOUBLE';
      }
      async function delibLoadSavedResults(branch, year) {
        const requestGeneration = ++delibSavedResultsGeneration;
        const key = normalizeKey(branch) || 'toutes';
        const snap = await database.ref(`deliberations/${year}/${key}`).once('value');
        if (requestGeneration !== delibSavedResultsGeneration) return false;
        const data = snap.val() || {};
        delibState.results = {};
        delibState.classStatus = {};
        Object.entries(data).forEach(([className, students]) => {
          delibState.results[className] = students;
          delibState.classStatus[className] = students.__meta ? students.__meta.status : 'pending';
        });
        return true;
      }
      function delibEnrollmentYear(inscription) {
        const raw = inscription?.academicYear || inscription?.anneeAcademique || inscription?.anneeScolaire || inscription?.schoolYear || inscription?.year || '';
        return normalizeSecretarySchoolYear(raw) || '';
      }
      function delibEnrollmentClass(inscription) {
        return String(inscription?.classe || inscription?.class || inscription?.niveauMaternelle || inscription?.niveauPrimaire || inscription?.niveau || '').trim();
      }
      function delibEnrollmentStatus(inscription) {
        return String(inscription?.statut || inscription?.status || '').trim();
      }
      function delibEnrollmentIsRejected(inscription) {
        const s = delibEnrollmentStatus(inscription).toLowerCase();
        return ['rejeté','rejete','rejected','annulé','annule','cancelled','cancelled','supprime','supprimé'].includes(s);
      }
      function delibStudentInfoScore(student) {
        if (!student) return 0;
        const fields = ['name','firstName','lastName','dob','gender','parent','phone','parentEmail','address','branch','academicYear'];
        return fields.reduce((n, key) => {
          const v = student[key];
          return n + (v !== undefined && v !== null && String(v).trim() ? 1 : 0);
        }, 0);
      }
      function delibEnrollmentStudentCandidates(inscription, indexes) {
        const exact = [];
        const pushUnique = st => {
          if (st && !exact.some(x => x.id === st.id)) exact.push(st);
        };
        const sid = String(inscription?.studentId || inscription?.studentID || inscription?.student_id || '').trim();
        if (sid) pushUnique(indexes.byId.get(sid));
        const code = String(inscription?.codeUnique || inscription?.registrationCode || '').trim();
        if (code) {
          (indexes.byCode.get(code) || []).forEach(pushUnique);
          (indexes.byRef.get(code) || []).forEach(pushUnique);
        }
        const ref = String(inscription?.reference || '').trim();
        if (ref) {
          (indexes.byRef.get(ref) || []).forEach(pushUnique);
          (indexes.byCode.get(ref) || []).forEach(pushUnique);
        }
        const name = String(inscription?.nomPrenom || inscription?.name || '').trim().toLowerCase();
        const dob = String(inscription?.dateNaissance || inscription?.dob || '').trim();
        if (name && dob) (indexes.byNameDob.get(name + '|' + dob) || []).forEach(pushUnique);
        if (name) (indexes.byName.get(name) || []).forEach(pushUnique);
        return exact;
      }
      function delibChooseBestEnrollmentStudent(inscription, candidates) {
        if (!candidates.length) return null;
        const sid = String(inscription?.studentId || inscription?.studentID || inscription?.student_id || '').trim();
        const code = String(inscription?.codeUnique || inscription?.registrationCode || '').trim();
        const ref = String(inscription?.reference || '').trim();
        const name = String(inscription?.nomPrenom || inscription?.name || '').trim().toLowerCase();
        const dob = String(inscription?.dateNaissance || inscription?.dob || '').trim();
        return [...candidates].sort((a,b) => {
          const score = st => {
            let n = delibStudentInfoScore(st);
            if (sid && st.id === sid) n += 100;
            if (code && [st.codeUnique,st.registrationCode,st.reference].map(v=>String(v||'')).includes(code)) n += 40;
            if (ref && [st.reference,st.codeUnique,st.registrationCode].map(v=>String(v||'')).includes(ref)) n += 35;
            if (name && String(st.name||'').trim().toLowerCase() === name) n += 25;
            if (dob && String(st.dob||'').trim() === dob) n += 20;
            return n;
          };
          return score(b)-score(a);
        })[0];
      }
      async function delibLoadEnrollmentIndex(year, branch) {
        const requestGeneration = ++delibEnrollmentLoadGeneration;
        const targetYear = normalizeSecretarySchoolYear(year || delibCurrentSchoolYearLabel());
        const targetBranch = secretaryNormalizeBranch(branch || '');
        const [studentsSnap, inscriptionsSnap] = await Promise.all([
          database.ref('students').once('value'),
          database.ref('inscriptions-scolaires').once('value')
        ]);
        const students = [];
        studentsSnap.forEach(child => {
          const st = { id: child.key, ...(child.val() || {}) };
          if (!st.name || !String(st.name).trim()) {
            st.name = `${String(st.firstName || st.prenom || '').trim()} ${String(st.lastName || st.nom || '').trim()}`.trim();
          }
          students.push(st);
        });
        const indexes = {
          byId: new Map(students.map(st => [String(st.id), st])),
          byCode: new Map(),
          byRef: new Map(),
          byNameDob: new Map(),
          byName: new Map()
        };
        const addMap = (map,key,value) => {
          if (!key) return;
          const k = String(key).trim();
          if (!map.has(k)) map.set(k,[]);
          map.get(k).push(value);
        };
        students.forEach(st => {
          addMap(indexes.byCode, st.codeUnique, st);
          addMap(indexes.byCode, st.registrationCode, st);
          addMap(indexes.byRef, st.reference, st);
          const name = String(st.name || '').trim().toLowerCase();
          if (name) addMap(indexes.byName, name, st);
          const dob = String(st.dob || '').trim();
          if (name && dob) addMap(indexes.byNameDob, name + '|' + dob, st);
        });
        const bestByStudent = new Map();
        const unlinked = [];
        inscriptionsSnap.forEach(child => {
          const i = { id: child.key, ...(child.val() || {}) };
          if (delibEnrollmentIsRejected(i)) return;
          const y = delibEnrollmentYear(i);
          if (y && normalizeSecretarySchoolYear(y) !== targetYear) return;
          const ib = secretaryNormalizeBranch(i.branch || i.branche || i.branchName || i.schoolBranch || '');
          if (targetBranch && ib && ib !== targetBranch) return;
          const cls = delibEnrollmentClass(i);
          if (!cls) return;
          const candidates = delibEnrollmentStudentCandidates(i, indexes);
          const student = delibChooseBestEnrollmentStudent(i, candidates);
          if (!student) {
            unlinked.push({ inscription:i, reason:'INSCRIPTION_NON_LIEE' });
            return;
          }
          const status = delibEnrollmentStatus(i).toLowerCase();
          const explicitApproved = ['confirmé','confirme','approuvé','approuve','approved','confirmed','validé','valide','autorisé','autorise','enregistré','enregistree','enregistrée'].includes(status) ||
            !!i.approvedBy || !!i.confirmedByComptable || !!i.approvedAt;
          const score = (String(i.studentId || '') === String(student.id) ? 1000 : 0) +
            (explicitApproved ? 200 : 0) +
            (y === targetYear ? 100 : 0) +
            (i.timestamp || i.dateInscription ? 1 : 0) +
            Number(i.timestamp || 0);
          const previous = bestByStudent.get(String(student.id));
          if (!previous || score > previous._matchScore) bestByStudent.set(String(student.id), { inscription:i, student, _matchScore:score });
        });
        const annualBulletinIndex = await delibPrepareAnnualBulletinIndex(targetYear, targetBranch);
        if (requestGeneration !== delibEnrollmentLoadGeneration) return false;
        // Keep historical student records available for the selected deliberation year.
        // Eligibility is determined by the annual bulletin, not the current profile year.
        delibState.rawStudents = students;
        delibState.enrollmentIndex = students.map(st => {
          const item = bestByStudent.get(String(st.id));
          return { student:st, inscription:item?.inscription || null };
        });
        delibState.unlinkedEnrollments = unlinked;
        delibState.annualBulletinIndex = annualBulletinIndex;
        delibState.annualBulletinIndexYear = targetYear;
        delibState.annualBulletinIndexBranch = normalizeKey(targetBranch);
        delibState.rosterYear = targetYear;
        delibState.rosterBranch = normalizeKey(targetBranch);
        return true;
      }
      function delibBuildCurrentClassRoster(className, branch) {
        const b = secretaryNormalizeBranch(branch || '');
        const branchKey = normalizeKey(b || '');
        const year = normalizeSecretarySchoolYear(delibState.year || delibCurrentSchoolYearLabel());
        const roster = new Map();
        (delibState.rawStudents || []).forEach(st => {
          const studentBranch = secretaryStudentBranch(st);
          const branchMatch = !b || studentBranch === b;
          const exactClassMatch = branchMatch && secretaryStudentMatchesClass(st, className, b);
          const bulletinKey = `${branchKey}|${normalizeClassWithoutBranchSuffixForBulletin(className)}|${String(st.id || '')}`;
          const hasAnnualBulletin = delibState.annualBulletinIndexYear === year && delibState.annualBulletinIndexBranch === branchKey && delibState.annualBulletinIndex?.has(bulletinKey);
          if (!exactClassMatch || !hasAnnualBulletin) return;
          const id = String(st.id || '');
          if (!id || roster.has(id)) return;
          roster.set(id, {
            student: st,
            enrollment: (delibState.enrollmentIndex || []).find(x => String(x.student.id) === id)?.inscription || null
          });
        });
        return [...roster.values()];
      }
      function delibAuditStatus(currentClass, registeredClass) {
        if (!registeredClass) return { key:'NO_REGISTERED_CLASS', label:'Inscription sans classe', cls:'warning' };
        if (!currentClass) return { key:'MISSING_CURRENT_CLASS', label:'Classe manquante dans fiche élève', cls:'warning' };
        if (normalizeClassWithoutBranchSuffixForBulletin(currentClass) !== normalizeClassWithoutBranchSuffixForBulletin(registeredClass)) {
          return { key:'CLASS_CONFLICT', label:'Conflit de classe', cls:'danger' };
        }
        return { key:'OK', label:'Correspondance OK', cls:'success' };
      }
      function delibAuditOrigin(inscription, student) {
        if (typeof secretaryEnrollmentOrigins === 'function') {
          const origins = [...secretaryEnrollmentOrigins(inscription, student)];
          if (origins.includes('comptable') && origins.includes('index')) return 'Comptable + index.html';
          if (origins.includes('comptable')) return 'Comptable';
          if (origins.includes('index')) return 'index.html';
          if (origins.includes('secretary')) return 'Secrétariat';
        }
        return inscription ? 'Inscription' : 'Non lié';
      }
      function delibHtml(value) {
        return String(value == null ? '' : value)
          .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
          .replace(/"/g,'&quot;').replace(/'/g,'&#039;');
      }
      function delibAuditActionHtml(student, registeredClass, inscription) {
        const audit = delibAuditStatus(getSecretaryStudentClass(student), registeredClass);
        if (audit.key === 'CLASS_CONFLICT' || audit.key === 'MISSING_CURRENT_CLASS') {
          return '<button class="btn btn-sm btn-outline-danger" onclick="delibCorrectStudentClassToEnrollment(' +
            JSON.stringify(String(student.id || '')) + ',' +
            JSON.stringify(String(registeredClass || '')) + ',' +
            JSON.stringify(String(inscription?.id || '')) +
            ')"><i class="bi bi-arrow-left-right me-1"></i>Restaurer ' +
            delibHtml(registeredClass) + '</button>';
        }
        return '<span class="text-muted small">—</span>';
      }
      async function delibRenderEnrollmentAudit(forceReload) {
        const box = document.getElementById('delibEnrollmentAudit');
        if (!box) return;
        const year = delibState.year || document.getElementById('delibYearSelect')?.value || delibCurrentSchoolYearLabel();
        const branch = delibState.branch || selectedBranchConfig || '';
        if (forceReload || !delibState.enrollmentIndex?.length) {
          box.innerHTML = '<div class="alert alert-info"><i class="bi bi-hourglass-split me-1"></i>Analyse des inscriptions et des fiches élèves en cours...</div>';
          try { await delibLoadEnrollmentIndex(year, branch); } catch (e) {
            console.error('delibRenderEnrollmentAudit', e);
            box.innerHTML = '<div class="alert alert-danger">Erreur pendant l’analyse : ' + delibHtml(e.message || e) + '</div>';
            return;
          }
        }
        const entries = (delibState.enrollmentIndex || []).filter(x => {
          const ib = secretaryNormalizeBranch(x.inscription?.branch || x.inscription?.branche || x.inscription?.branchName || x.inscription?.schoolBranch || x.student?.branch || x.student?.branche || '');
          return !branch || !ib || ib === secretaryNormalizeBranch(branch);
        });
        const conflicts = entries.filter(x => {
          if (!x.inscription) return false;
          return delibAuditStatus(getSecretaryStudentClass(x.student), delibEnrollmentClass(x.inscription)).key !== 'OK';
        });
        const unlinked = delibState.unlinkedEnrollments || [];
        const poor = entries.filter(x => !x.inscription || delibStudentInfoScore(x.student) <= 3);
        const rows = entries.slice().sort((a,b) => {
          const ac = delibAuditStatus(getSecretaryStudentClass(a.student), delibEnrollmentClass(a.inscription)).key;
          const bc = delibAuditStatus(getSecretaryStudentClass(b.student), delibEnrollmentClass(b.inscription)).key;
          const order = { CLASS_CONFLICT:0, MISSING_CURRENT_CLASS:1, NO_REGISTERED_CLASS:2, OK:3 };
          return (order[ac] ?? 9) - (order[bc] ?? 9) || String(a.student.name||'').localeCompare(String(b.student.name||''),'fr',{sensitivity:'base'});
        });
        const visible = rows.slice(0, 150);
        box.innerHTML =
          '<div class="card border-0 bg-light-subtle shadow-sm">' +
            '<div class="card-body p-3">' +
              '<div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">' +
                '<div><strong><i class="bi bi-shield-check me-1"></i>Contrôle des inscriptions et des classes</strong>' +
                '<div class="small text-muted">Cette analyse compare la fiche élève avec l’inscription de la même année. Aucune correction n’est faite automatiquement.</div></div>' +
                '<div class="d-flex flex-wrap gap-1">' +
                  '<span class="badge bg-danger">' + conflicts.length + ' conflit(s)</span>' +
                  '<span class="badge bg-warning text-dark">' + poor.length + ' fiche(s) peu renseignée(s)</span>' +
                  '<span class="badge bg-secondary">' + unlinked.length + ' inscription(s) non liée(s)</span>' +
                '</div>' +
              '</div>' +
              (!visible.length && !unlinked.length
                ? '<div class="alert alert-success mb-0">Aucun conflit détecté pour cette branche et cette année.</div>'
                : '<div class="table-responsive"><table class="table table-sm table-hover align-middle mb-0">' +
                  '<thead><tr><th>Élève inscrit</th><th>Classe actuelle</th><th>Classe inscription</th><th>Informations</th><th>Origine</th><th>État</th><th>Action</th></tr></thead>' +
                  '<tbody>' +
                    visible.map(x => {
                      const st=x.student, ins=x.inscription;
                      const current=getSecretaryStudentClass(st) || '—';
                      const registered=delibEnrollmentClass(ins) || '—';
                      const audit=delibAuditStatus(current,registered);
                      const score=delibStudentInfoScore(st);
                      const action = delibAuditActionHtml(st, registered, ins);
                      return '<tr><td><strong>' + delibHtml(st.name || 'Nom non renseigné') + '</strong></td>' +
                        '<td>' + delibHtml(current) + '</td><td><strong>' + delibHtml(registered) + '</strong></td>' +
                        '<td><span class="badge bg-light text-dark">' + score + '/11 champs</span></td>' +
                        '<td>' + delibHtml(delibAuditOrigin(ins,st)) + '</td>' +
                        '<td><span class="badge bg-' + audit.cls + '">' + delibHtml(audit.label) + '</span></td>' +
                        '<td>' + action + '</td></tr>';
                    }).join('') +
                    (unlinked.length ? unlinked.slice(0,50).map(x => '<tr><td><strong>' + delibHtml(x.inscription.nomPrenom || x.inscription.name || 'Nom non renseigné') + '</strong></td><td>—</td><td><strong>' + delibHtml(delibEnrollmentClass(x.inscription)) + '</strong></td><td><span class="badge bg-warning text-dark">Inscription non liée</span></td><td>' + delibHtml(delibAuditOrigin(x.inscription,null)) + '</td><td><span class="badge bg-warning text-dark">À rattacher</span></td><td><span class="small text-muted">Aucune fiche élève correspondante</span></td></tr>').join('') : '') +
                  '</tbody></table></div>' +
                  (rows.length > 150 ? '<div class="small text-muted mt-2">Affichage limité aux 150 premières fiches. Les conflits sont affichés en premier.</div>' : '') +
              '</div></div>');
      }
      async function delibCorrectStudentClassToEnrollment(studentId, targetClass, inscriptionId) {
        const id = String(studentId || '').trim();
        const cls = String(targetClass || '').trim();
        if (!id || !cls) return;
        const studentSnap = await database.ref('students/' + id).once('value');
        if (!studentSnap.exists()) {
          showNotification('Fiche élève introuvable.', 'danger');
          return;
        }
        const current = studentSnap.val() || {};
        const oldClass = getSecretaryStudentClass(current);
        if (normalizeClassWithoutBranchSuffixForBulletin(oldClass) === normalizeClassWithoutBranchSuffixForBulletin(cls)) {
          showNotification('La classe de cet élève est déjà ' + cls + '.', 'info');
          return;
        }
        if (!confirm('Corriger la classe de ' + (current.name || 'cet élève') + ' ?\n\nClasse actuelle : ' + (oldClass || '—') + '\nClasse selon inscription : ' + cls + '\n\nLa correction sera enregistrée dans un historique pour permettre un retour en arrière.')) return;
        const year = delibState.year || delibCurrentSchoolYearLabel();
        const branch = secretaryNormalizeBranch(current.branch || current.branche || delibState.branch || '');
        const after = {};
        secretaryAddCanonicalClassUpdates(after, id, cls, branch, year);
        const before = {};
        Object.keys(after).forEach(path => {
          const field = path.slice(('students/' + id + '/').length);
          before[path] = Object.prototype.hasOwnProperty.call(current, field) ? current[field] : null;
        });
        const ref = database.ref(`studentClassCorrections/${year}/${id}`).push();
        await ref.set({ type:'ENROLLMENT_CLASS_CORRECTION', status:'active', inscriptionId:inscriptionId || '', oldClass:oldClass || '', newClass:cls, before, after, createdAt:Date.now(), createdBy:currentUser?.email || '' });
        await database.ref().update(after);
        await delibLoadEnrollmentIndex(delibState.year || delibCurrentSchoolYearLabel(), delibState.branch || selectedBranchConfig || '');
        delibRenderEnrollmentAudit(false);
        await delibRenderClassesGrid();
        showNotification('Classe restaurée selon l’inscription : ' + (oldClass || '—') + ' → ' + cls, 'success');
      }
      async function delibUndoLastClassCorrection(studentId) {
        const year = delibState.year || delibCurrentSchoolYearLabel();
        const ref = database.ref(`studentClassCorrections/${year}/${String(studentId || '')}`);
        const snap = await ref.once('value');
        let found = null;
        snap.forEach(child => {
          const v = child.val() || {};
          if (v.status === 'active' && (!found || Number(v.createdAt||0) > Number(found.createdAt||0))) found = { id:child.key, ...v };
        });
        if (!found) { showNotification('Aucune correction de classe active à annuler.', 'info'); return; }
        if (!confirm('Annuler la dernière correction de classe et remettre : ' + (found.oldClass || '—') + ' ?')) return;
        await database.ref().update(found.before || {});
        await database.ref(`studentClassCorrections/${year}/${String(studentId || '')}/${found.id}/status`).set('undone');
        await delibLoadEnrollmentIndex(year, delibState.branch || selectedBranchConfig || '');
        delibRenderEnrollmentAudit(false);
        await delibRenderClassesGrid();
        showNotification('Correction de classe annulée.', 'success');
      }
      async function delibOpenHome() {
        const requestGeneration = ++delibClassesGridGeneration;
        document.querySelectorAll('.delib-view').forEach(v => v.style.display = 'none');
        document.getElementById('delibHome').style.display = 'block';
        if (!document.getElementById('delibYearSelect').options.length) delibPopulateYearSelect();
        const branchLabel = document.getElementById('delibBranchLabel');
        if (branchLabel) branchLabel.textContent = formatBranchLabel(selectedBranchConfig) || '—';
        delibState.branch = selectedBranchConfig || '';
        delibState.year = document.getElementById('delibYearSelect')?.value || delibCurrentSchoolYearLabel();
        const rosterLoaded = await delibLoadEnrollmentIndex(delibState.year, delibState.branch);
        if (!rosterLoaded || requestGeneration !== delibClassesGridGeneration) return;
        delibRenderEnrollmentAudit(false);
        await delibRenderClassesGrid();
      }
      async function delibOnBranchChange() {
        const requestGeneration = ++delibClassesGridGeneration;
        delibState.branch = selectedBranchConfig || '';
        delibState.year = document.getElementById('delibYearSelect')?.value || delibCurrentSchoolYearLabel();
        const rosterLoaded = await delibLoadEnrollmentIndex(delibState.year, delibState.branch);
        if (!rosterLoaded || requestGeneration !== delibClassesGridGeneration) return;
        delibRenderEnrollmentAudit(false);
        await delibRenderClassesGrid();
      }
      async function delibRenderClassesGrid() {
        const requestGeneration = ++delibClassesGridGeneration;
        const grid = document.getElementById('delibClassesGrid');
        const branch = selectedBranchConfig;
        delibState.branch = branch;
        delibState.year = document.getElementById('delibYearSelect').value || delibCurrentSchoolYearLabel();
        if (!classesData || classesData.length === 0) {
          grid.innerHTML = '<div class="col-12 text-center text-muted py-4">Aucune classe définie. Créez des classes dans l\'onglet "Classes".</div>';
          document.getElementById('delibStartBtn').disabled = true;
          return;
        }
        if (delibState.rosterYear !== normalizeSecretarySchoolYear(delibState.year) ||
            delibState.rosterBranch !== normalizeKey(secretaryNormalizeBranch(branch || ''))) {
          const rosterLoaded = await delibLoadEnrollmentIndex(delibState.year, branch);
          if (!rosterLoaded || requestGeneration !== delibClassesGridGeneration) return;
        }
        const resultsLoaded = await delibLoadSavedResults(branch, delibState.year);
        if (!resultsLoaded || requestGeneration !== delibClassesGridGeneration) return;
        const sequence = delibBuildSequence(branch);
        delibState.sequence = sequence;
        if (sequence.length === 0) {
          grid.innerHTML = '<div class="col-12 text-center text-muted py-4">Sélectionnez une branche pour afficher ses classes.</div>';
          document.getElementById('delibStartBtn').disabled = true;
          return;
        }
        let html = '';
        sequence.forEach(className => {
          const status = delibState.classStatus[className] || 'pending';
          const count = delibBuildCurrentClassRoster(className, branch).length;
          html += `
            <div class="col-md-4 col-lg-3">
              <div class="delib-class-card ${status}" onclick="delibJumpToClass('${className}')">
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <h6 class="mb-0">${className}</h6>
                  <span class="delib-status-badge ${status}">${status === 'done' ? 'Terminé' : 'À faire'}</span>
                </div>
                <small class="text-muted"><i class="bi bi-people-fill me-1"></i>${count} élève(s)</small>
              </div>
            </div>`;
        });
        grid.innerHTML = html;
        document.getElementById('delibStartBtn').disabled = false;
      }
      function delibJumpToClass(className) {
        const idx = delibState.sequence.findIndex(c => normalizeKey(c) === normalizeKey(className));
        if (idx === -1) return;
        delibState.currentIndex = idx;
        delibShowWorkspace();
        delibLoadClass(className);
      }
      function delibStart() {
        if (delibState.sequence.length === 0) {
          showNotification('Aucune classe disponible pour cette branche.', 'warning');
          return;
        }
        const firstPending = delibState.sequence.findIndex(c => delibState.classStatus[c] !== 'done');
        delibState.currentIndex = firstPending === -1 ? 0 : firstPending;
        delibShowWorkspace();
        delibLoadClass(delibState.sequence[delibState.currentIndex]);
      }
      function delibShowWorkspace() {
        document.querySelectorAll('.delib-view').forEach(v => v.style.display = 'none');
        document.getElementById('delibWorkspace').style.display = 'block';
      }
      async function delibLoadClass(className) {
        const branch = delibState.branch;
        const total = delibState.sequence.length;
        const idx = delibState.currentIndex;
        document.getElementById('delibProgressLabel').textContent = `Classe ${idx + 1}/${total} — ${className}`;
        const pct = Math.round((idx / Math.max(1, total)) * 100);
        document.getElementById('delibProgressPct').textContent = pct + '%';
        document.getElementById('delibProgressFill').style.width = pct + '%';
        const suggestion = delibState.overrides[className] || delibSuggestNextClass(branch, className);
        delibRenderNextClassBanner(className, suggestion);
        
        // ═══ FILTER: Only students with assigned teacher ═══
        const classStudents = delibBuildCurrentClassRoster(className, branch).map(item => item.student);
        
        // ═══ CHECK if class has a teacher ═══
        const classTeachers = teachersData.filter(t => {
          const tClasses = Array.isArray(t.classes) ? t.classes : (t.classes || '').toString().split(',').map(c => c.trim());
          return tClasses.some(tc => tc === className || normalizeKey(tc) === normalizeKey(className));
        });
        
        const tbody = document.getElementById('delibStudentsBody');
        
        // L'absence d'enseignant doit afficher un avertissement, pas masquer les élèves.
        if (classTeachers.length === 0 && classStudents.length === 0) {
          tbody.innerHTML = `
            <tr>
              <td colspan="6" class="text-center py-4">
                <div class="alert alert-warning mb-0">
                  <i class="bi bi-exclamation-triangle-fill me-2"></i>
                  <strong>Attention:</strong> Cette classe n'a pas encore d'enseignant assigné.
                  <br>
                  <small>Veuillez d'abord créer un compte enseignant et l'assigner à cette classe dans <strong>"Gestion des Enseignants"</strong>.</small>
                </div>
              </td>
            </tr>
          `;
          return;
        }
        
        if (classStudents.length === 0) {
          tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">
            <i class="bi bi-info-circle me-1"></i>
            Aucun élève trouvé dans cette classe pour l’année de délibération.
          </td></tr>`;
          return;
        }
        tbody.innerHTML = classStudents.map(s => `
          <tr id="delib-row-${s.id}">
            <td><strong>${s.name || '—'}</strong></td>
            <td><span class="text-muted small" id="delib-avg-${s.id}">…</span></td>
            <td>
              <select class="form-select form-select-sm delib-decision-select" id="delib-decision-${s.id}" onchange="delibOnDecisionChange('${s.id}')">
                <option value="A_VERIFIER">&#9888; &Agrave; v&eacute;rifier (moyenne absente)</option>
                <option value="ADMIS">✅ Admis</option>
                <option value="REPECHAGE">🟠 Repêchage</option>
                <option value="REDOUBLE">🔴 Redouble</option>
              </select>
            </td>
            <td>
              <select class="form-select form-select-sm" id="delib-repres-${s.id}" style="display:none;">
                <option value="EN_ATTENTE">En attente</option>
                <option value="REUSSI">Réussi (admis)</option>
                <option value="ECHEC">Échoué (redouble)</option>
              </select>
            </td>
            <td><input type="text" class="form-control form-control-sm" id="delib-comment-${s.id}" placeholder="Commentaire (optionnel)"></td>
          </tr>
        `).join('');
        if (classTeachers.length === 0) tbody.insertAdjacentHTML('afterbegin', `<tr><td colspan="5"><div class="alert alert-warning mb-2"><i class="bi bi-exclamation-triangle-fill me-2"></i>Aucun enseignant assigné : la d?lib?ration reste possible.</div></td></tr>`);
        const existing = delibState.results[className] || {};
        const targetClasses = getSecretaryClassesForYear(getActiveSecretarySchoolYear(), '');
        tbody.innerHTML = classStudents.map(s => {
          const saved = existing[s.id] || {};
          const currentTarget = saved.nextClass || suggestion.class || '';
          const currentTargetBranch = saved.nextBranch || suggestion.branch || branch || '';
          const targetOptions = '<option value="">-- Choisir une classe réelle --</option>' + targetClasses.map(c => {
            const n = String(c.name || c.className || c.class || c.classe || '').trim();
            const b = getSecretaryClassBranch(c) || branch || '';
            const selected = normalizeKey(n) === normalizeKey(currentTarget) && normalizeKey(b) === normalizeKey(currentTargetBranch) ? ' selected' : '';
            return '<option value="' + delibHtml(n) + '" data-branch="' + delibHtml(b) + '"' + selected + '>' + delibHtml(n) + ' · ' + delibHtml(secretaryBranchLabel(b)) + '</option>';
          }).join('');
          return '<tr id="delib-row-' + delibHtml(s.id) + '">' +
            '<td><strong>' + delibHtml(s.name || '—') + '</strong></td>' +
            '<td><span class="text-muted small" id="delib-avg-' + delibHtml(s.id) + '">…</span></td>' +
            '<td><select class="form-select form-select-sm delib-decision-select" id="delib-decision-' + delibHtml(s.id) + '" onchange="delibOnDecisionChange(\'' + delibHtml(s.id) + '\')">' +
              '<option value="ADMIS">✅ Admis</option><option value="REPECHAGE">🟠 Repêchage</option><option value="REDOUBLE">🔴 Redouble</option></select></td>' +
            '<td><select class="form-select form-select-sm" id="delib-repres-' + delibHtml(s.id) + '" style="display:none;"><option value="EN_ATTENTE">En attente</option><option value="REUSSI">Réussi (admis)</option><option value="ECHEC">Échoué (redouble)</option></select></td>' +
            '<td><select class="form-select form-select-sm delib-target-class" id="delib-target-' + delibHtml(s.id) + '" data-student="' + delibHtml(s.id) + '" data-source-class="' + delibHtml(className) + '" onchange="delibOnTargetClassChange(\'' + delibHtml(s.id) + '\',\'' + delibHtml(className) + '\')">' + targetOptions + '</select></td>' +
            '<td><input type="text" class="form-control form-control-sm" id="delib-comment-' + delibHtml(s.id) + '" placeholder="Commentaire (optionnel)"></td>' +
          '</tr>';
        }).join('');
        if (classTeachers.length === 0) tbody.insertAdjacentHTML('afterbegin', '<tr><td colspan="6"><div class="alert alert-warning mb-2"><i class="bi bi-exclamation-triangle-fill me-2"></i>Aucun enseignant assigné : la délibération reste possible.</div></td></tr>');
        for (const s of classStudents) {
          const saved = existing[s.id];
          let average = saved?.average ?? null;
          if (average === undefined || average === null) {
            const res = await delibGetStudentAverage(s, branch, className);
            average = res.average;
          }
          const avgEl = document.getElementById(`delib-avg-${s.id}`);
          if (avgEl) avgEl.textContent = average !== null ? `${average}%` : '—';
          const decision = (average === null || average === undefined)
            ? (saved?.decision && saved.decision !== 'ADMIS' ? saved.decision : 'A_VERIFIER')
            : (saved?.decision || delibSuggestDecision(average));
          const decisionSelect = document.getElementById(`delib-decision-${s.id}`);
          if (decisionSelect) {
            decisionSelect.value = decision;
            decisionSelect.className = 'form-select form-select-sm delib-decision-select ' + decision.toLowerCase();
          }
          const repSelect = document.getElementById(`delib-repres-${s.id}`);
          if (repSelect) {
            repSelect.value = saved?.repechageResult || 'EN_ATTENTE';
            repSelect.style.display = decision === 'REPECHAGE' ? 'block' : 'none';
          }
          const commentInput = document.getElementById(`delib-comment-${s.id}`);
          if (commentInput) commentInput.value = saved?.comment || '';
          if (!delibState.results[className]) delibState.results[className] = {};
          delibState.results[className][s.id] = {
            studentName: s.name || '',
            average,
            decision,
            repechageResult: saved?.repechageResult || 'EN_ATTENTE',
            comment: saved?.comment || '',
            nextBranch: saved?.nextBranch || suggestion.branch,
            nextClass: saved?.nextClass || suggestion.class
          };
        }
      }
      function delibOnDecisionChange(studentId) {
        const select = document.getElementById(`delib-decision-${studentId}`);
        const repSelect = document.getElementById(`delib-repres-${studentId}`);
        select.className = 'form-select form-select-sm delib-decision-select ' + select.value.toLowerCase();
        if (repSelect) repSelect.style.display = select.value === 'REPECHAGE' ? 'block' : 'none';
      }
      function delibOnTargetClassChange(studentId, sourceClassName) {
        const select = document.getElementById('delib-target-' + studentId);
        const targetClass = String(select?.value || '').trim();
        const targetBranch = secretaryNormalizeBranch(select?.selectedOptions?.[0]?.dataset?.branch || '');
        const bucket = delibState.results[sourceClassName] || {};
        if (!bucket[studentId]) bucket[studentId] = {};
        if (!targetClass) { bucket[studentId].nextClass = ''; bucket[studentId].nextBranch = ''; bucket[studentId].transitionAssigned = false; return; }
        const realClass = getSecretaryClassesForYear(getActiveSecretarySchoolYear(), targetBranch).find(c => normalizeKey(c.name || c.className || c.class || c.classe) === normalizeKey(targetClass));
        if (!realClass) { showNotification('Cette classe n’existe pas dans Firebase pour l’année active.', 'danger'); select.value = ''; return; }
        bucket[studentId].nextClass = targetClass;
        bucket[studentId].nextBranch = targetBranch || getSecretaryClassBranch(realClass) || delibState.branch;
        bucket[studentId].transitionAssigned = true;
      }
      function delibOpenN3BranchModal(sourceClassName) {
        const branches = (typeof getSecretaryTransferBranches === 'function' ? getSecretaryTransferBranches() : SECRETARY_BRANCHES || [])
          .map(b => secretaryNormalizeBranch(b)).filter(Boolean);
        const unique = [...new Set(branches)];
        document.getElementById('delibN3BranchModal')?.remove();
        const current = delibState.overrides[sourceClassName]?.branch || '';
        const options = unique.map(b => '<option value="' + delibHtml(b) + '"' + (normalizeKey(b) === normalizeKey(current) ? ' selected' : '') + '>' + delibHtml(secretaryBranchLabel(b)) + '</option>').join('');
        const html = '<div class="modal fade" id="delibN3BranchModal" tabindex="-1"><div class="modal-dialog modal-dialog-centered"><div class="modal-content border-0" style="border-radius:18px"><div class="modal-header bg-primary text-white"><h5 class="modal-title"><i class="bi bi-signpost-split-fill me-2"></i>N3 → Primaire</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body"><p class="mb-2">Choisissez la <strong>branche</strong> de l’école primaire pour ces élèves de <strong>N3</strong>.</p><select id="delibN3BranchSelect" class="form-select">' + options + '</select></div><div class="modal-footer"><button class="btn btn-light" data-bs-dismiss="modal">Annuler</button><button class="btn btn-primary" onclick="delibSetN3Destination(\'' + String(sourceClassName).replace(/'/g,"\\\\'") + '\')">Continuer vers P1</button></div></div></div></div>';
        document.body.insertAdjacentHTML('beforeend', html);
        new bootstrap.Modal(document.getElementById('delibN3BranchModal')).show();
      }
      function delibSetN3Destination(sourceClassName) {
        const branch = secretaryNormalizeBranch(document.getElementById('delibN3BranchSelect')?.value || '');
        if (!branch) { showNotification('Choisissez une branche primaire.', 'warning'); return; }
        const targetClass = delibFindClassNameInBranch(branch, 'P1');
        if (!targetClass) { showNotification('Aucune classe P1 réelle n’est enregistrée dans cette branche et cette année. Créez-la dans Gestion académique > Classes.', 'warning'); return; }
        delibOverrideNextClassDirect(sourceClassName, targetClass, branch);
        bootstrap.Modal.getInstance(document.getElementById('delibN3BranchModal'))?.hide();
        delibRenderNextClassBanner(sourceClassName, { class: targetClass, branch, crossBranch: normalizeKey(branch) !== normalizeKey(delibState.branch), endOfCycle: false });
        showNotification('Destination N3 définie : ' + secretaryBranchLabel(branch) + ' · ' + targetClass, 'success');
      }
      function delibRenderNextClassBanner(className, suggestion) {
        const banner = document.getElementById('delibNextClassBanner');
        const allClasses = Array.isArray(classesData) ? classesData : [];
        const branchValue = c => String(c.branch || c.branche || c.branchName || c.schoolBranch || c.school_branch || '').trim();
        const branchOptions = [...new Set(allClasses.map(branchValue).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
        const targetBranch = suggestion.branch || delibState.branch || '';
        const targetClasses = allClasses.filter(c => normalizeKey(branchValue(c)) === normalizeKey(targetBranch))
          .map(c => String(c.name || c.className || c.class || c.classe || c.id || '').trim()).filter(Boolean).sort(delibCompareClasses);
        let message;
        if (suggestion.endOfCycle) {
          message = `<i class="bi bi-mortarboard-fill text-success"></i> Fin du cycle pour <strong>${className}</strong>. Choisissez la branche et la classe de destination, ou libérez les élèves qui quittent l'école.`;
        } else if (suggestion.unknown || !suggestion.class) {
          message = `<i class="bi bi-exclamation-triangle-fill text-warning"></i> Choisissez la destination des élèves admis de <strong>${className}</strong>.`;
        } else {
          message = `<i class="bi bi-arrow-right-circle-fill text-primary"></i> Destination proposée pour <strong>${className}</strong> : <strong>${suggestion.class}</strong> — branche ${formatBranchLabel(targetBranch)}.`;
        }
        const safeClassName = String(className).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
        banner.innerHTML = `
          <div class="flex-grow-1">${message}</div>
          <label class="form-label small fw-bold mb-0" for="delibNextBranchSelect">Branche de destination</label>
          <select id="delibNextBranchSelect" class="form-select form-select-sm" onchange="delibOnDestinationBranchChange('${safeClassName}')">
            <option value="">-- Choisir une branche --</option>
            ${branchOptions.map(b=>`<option value="${delibHtml(b)}" ${normalizeKey(b)===normalizeKey(targetBranch)?'selected':''}>${delibHtml(formatBranchLabel(b))}</option>`).join('')}
          </select>
          <label class="form-label small fw-bold mb-0" for="delibNextClassSelect">Classe de destination</label>
          <select id="delibNextClassSelect" class="form-select form-select-sm" onchange="delibOverrideNextClass('${safeClassName}')">
            <option value="">-- Choisir une classe --</option>
            ${targetClasses.map(c=>`<option value="${delibHtml(c)}" ${normalizeKey(c)===normalizeKey(suggestion.class)?'selected':''}>${delibHtml(c)}</option>`).join('')}
            <option value="__RELEASE__">— Libérer l'élève / sortie de l'école —</option>
          </select>
          <div class="form-text w-100">La branche filtre les classes proposées. L'option « Libérer » marque les élèves comme sortis sans supprimer leurs dossiers.</div>
          <button class="btn btn-sm btn-success" onclick="delibImportAccountantStudents('${safeClassName}','${String(suggestion.class||'').replace(/'/g,"\\'")}','${String(targetBranch).replace(/'/g,"\\'")}')"><i class="bi bi-person-plus-fill"></i> Importer les élèves inscrits (Comptable)</button>
          <button class="btn btn-sm btn-outline-primary" onclick="delibToggleQuickCreate()"><i class="bi bi-plus-circle"></i> Nouvelle classe</button>
          <div id="delibQuickCreate" style="display:none;width:100%;margin-top:10px;">
            <div class="input-group input-group-sm">
              <input type="text" id="delibNewClassName" class="form-control" placeholder="Nom (ex: P2C)">
              <select id="delibNewClassLevel" class="form-select"><option value="Primaire">Primaire</option><option value="Maternelle">Maternelle</option></select>
              <select id="delibNewClassBranch" class="form-select">
                ${branchOptions.map(b=>`<option value="${delibHtml(b)}" ${normalizeKey(b)===normalizeKey(targetBranch)?'selected':''}>${delibHtml(formatBranchLabel(b))}</option>`).join('')}
              </select>
              <input type="number" id="delibNewClassCapacity" class="form-control" value="30" style="max-width:80px;">
              <button class="btn btn-success" onclick="delibCreateQuickClass('${safeClassName}')">Créer</button>
            </div>
          </div>
        `;
      }
      function delibOnDestinationBranchChange(className) {
        const branchSelect = document.getElementById('delibNextBranchSelect');
        const classSelect = document.getElementById('delibNextClassSelect');
        const branch = branchSelect?.value || '';
        const classes = (Array.isArray(classesData) ? classesData : []).filter(c =>
          normalizeKey(c.branch || c.branche || c.branchName || c.schoolBranch || c.school_branch || '') === normalizeKey(branch)
        ).map(c => String(c.name || c.className || c.class || c.classe || c.id || '').trim()).filter(Boolean).sort(delibCompareClasses);
        if (!classSelect) return;
        classSelect.innerHTML = '<option value="">-- Choisir une classe --</option>' +
          classes.map(c => '<option value="' + delibHtml(c) + '">' + delibHtml(c) + '</option>').join('') +
          '<option value="__RELEASE__">— Libérer l\'élève / sortie de l\'école —</option>';
        delibOverrideNextClassDirect(className, '', branch);
      }
      async function delibImportAccountantStudents(sourceClassName,targetClassName,targetBranch){
        const year=getActiveSecretarySchoolYear()||delibState.year||delibCurrentSchoolYearLabel();
        const branch=secretaryNormalizeBranch(targetBranch||delibState.branch||'');
        try{
          const [is,ps,ss]=await Promise.all([database.ref('inscriptions-scolaires').once('value'),database.ref('registrationPayments').once('value'),database.ref('students').once('value')]);
          const ins=[],pay=[],stu=[];is.forEach(c=>ins.push({id:c.key,...(c.val()||{})}));ps.forEach(c=>pay.push({id:c.key,...(c.val()||{})}));ss.forEach(c=>stu.push({id:c.key,...(c.val()||{})}));
          const n=v=>String(v??'').trim().toLowerCase(), byId=new Map(stu.map(student=>[String(student.id),student])), paid=new Set(pay.filter(x=>!['rejete','rejected','cancelled','annule'].includes(n(x.status))).map(x=>String(x.studentId||'')).filter(Boolean));
          const rows=[],seen=new Set();
          ins.forEach(i=>{const student=byId.get(String(i.studentId||i.studentID||i.student_id||''));if(!student)return;const y=i.academicYear||i.anneeAcademique||student.academicYear||student.anneeAcademique||'',b=secretaryNormalizeBranch(i.branch||i.branche||student.branch||student.branche||'');if(y&&n(y)!==n(year))return;if(branch&&b&&b!==branch&&!((branch.startsWith('kacyiru')&&b.startsWith('kacyiru'))||(branch.startsWith('gisozi')&&b.startsWith('gisozi'))))return;if(!paid.has(String(student.id))||seen.has(String(student.id)))return;seen.add(String(student.id));rows.push(student);});
          if(!rows.length){showNotification('Aucun Ã©lÃ¨ve inscrit et enregistrÃ© par la ComptabilitÃ© pour cette branche et cette annÃ©e.','warning');return;}
          document.getElementById('delibAccountantImportModal')?.remove();
          const tr=rows.map(s=>`<tr><td><input class="form-check-input delib-import-check" type="checkbox" data-student-id="${s.id}" checked></td><td>${s.name||s.fullName||'Ã‰lÃ¨ve'}<br><small>${s.reference||s.codeUnique||s.id}</small></td><td>${s.class||s.classes||'Non affectÃ©'}</td><td><span class="badge bg-success">ComptabilitÃ© OK</span></td></tr>`).join('');
          const html=`<div class="modal fade" id="delibAccountantImportModal" tabindex="-1"><div class="modal-dialog modal-xl modal-dialog-centered"><div class="modal-content"><div class="modal-header bg-success text-white"><h5 class="modal-title"><i class="bi bi-person-plus-fill me-2"></i>Ã‰lÃ¨ves inscrits dans Comptable</h5><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body"><div class="alert alert-info">Destination : <strong>${targetClassName||'classe suivante'}</strong> â€” ${rows.length} Ã©lÃ¨ve(s).</div><div class="table-responsive"><table class="table table-sm"><thead><tr><th><input type="checkbox" checked onchange="document.querySelectorAll('.delib-import-check').forEach(x=>x.checked=this.checked)"></th><th>Ã‰lÃ¨ve</th><th>Classe actuelle</th><th>ComptabilitÃ©</th></tr></thead><tbody>${tr}</tbody></table></div></div><div class="modal-footer"><button class="btn btn-light" data-bs-dismiss="modal">Annuler</button><button class="btn btn-success" onclick="delibConfirmAccountantImport('${targetClassName||''}','${branch}','${sourceClassName}')">Importer les Ã©lÃ¨ves sÃ©lectionnÃ©s</button></div></div></div></div>`;
          document.body.insertAdjacentHTML('beforeend',html);new bootstrap.Modal(document.getElementById('delibAccountantImportModal')).show();
        }catch(e){console.error(e);showNotification('Erreur Comptable : '+(e.message||e),'danger');}
      }
      async function delibConfirmAccountantImport(targetClassName, targetBranch, sourceClassName) {
        const ids = [...document.querySelectorAll('.delib-import-check:checked')].map(x => x.dataset.studentId);
        if (!ids.length) {
          showNotification('Sélectionnez au moins un élève.', 'warning');
          return;
        }
        const year = getActiveSecretarySchoolYear() || delibState.year || delibCurrentSchoolYearLabel();
        const branch = secretaryNormalizeBranch(targetBranch || delibState.branch || '');
        const updates = {};
        const now = new Date().toISOString();
        const target = (classesData || []).find(c =>
          normalizeKey(c.name || c.className || c.class || c.classe || '') === normalizeKey(targetClassName) &&
          (!branch || secretaryNormalizeBranch(c.branch || c.branche || c.branchName || '') === branch)
        );
        if (!target) {
          showNotification('La classe de destination n’existe pas dans la branche choisie.', 'danger');
          return;
        }
        ids.forEach(id => {
          secretaryAddCanonicalClassUpdates(updates, id, targetClassName, branch, year);
          updates[`students/${id}/importedFromAccountant`] = true;
          updates[`students/${id}/accountantImportedAt`] = now;
          updates[`students/${id}/promotionStatus`] = 'ASSIGNED_NEW_STUDENT';
          updates[`students/${id}/isNewStudent`] = false;
          updates[`students/${id}/newStudent`] = false;
        });
        try {
          await database.ref().update(updates);
          const snapshot = await database.ref('students').once('value');
          studentsData = [];
          snapshot.forEach(child => studentsData.push({ id: child.key, ...(child.val() || {}) }));
          bootstrap.Modal.getInstance(document.getElementById('delibAccountantImportModal'))?.hide();
          showNotification(`${ids.length} élève(s) affecté(s) à ${targetClassName} avec synchronisation complète.`, 'success');
          await delibLoadClass(sourceClassName || targetClassName);
        } catch (error) {
          console.error('delibConfirmAccountantImport', error);
          showNotification('Erreur pendant l’affectation : ' + (error.message || error), 'danger');
        }
      }

      function delibToggleQuickCreate() {
        const el = document.getElementById('delibQuickCreate');
        if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
      }
      async function delibCreateQuickClass(currentClassName) {
        const name = document.getElementById('delibNewClassName').value.trim();
        const level = document.getElementById('delibNewClassLevel').value;
        const branch = document.getElementById('delibNewClassBranch').value;
        const capacity = Number(document.getElementById('delibNewClassCapacity').value) || 30;
        if (!name) { showNotification('Indiquez un nom de classe.', 'warning'); return; }
        await database.ref('classes').push({ name, level, branch, capacity, dateCreated: new Date().toISOString() });
        showNotification(`Classe ${name} créée`, 'success');
        document.getElementById('delibQuickCreate').style.display = 'none';
        setTimeout(() => {
          delibOverrideNextClassDirect(currentClassName, name, branch);
          delibRenderNextClassBanner(currentClassName, { class: name, branch, crossBranch: branch !== delibState.branch });
        }, 600);
      }
      function delibOverrideNextClass(className) {
        const select = document.getElementById('delibNextClassSelect');
        const targetClass = select?.value || '';
        const targetBranch = document.getElementById('delibNextBranchSelect')?.value || delibState.branch;
        if (targetClass && targetClass !== '__RELEASE__') {
          const targetClassData = (classesData || []).find(c =>
            normalizeKey(c.name || c.className || c.class || c.classe || c.id || '') === normalizeKey(targetClass) &&
            normalizeKey(c.branch || c.branche || c.branchName || c.schoolBranch || c.school_branch || '') === normalizeKey(targetBranch)
          );
          if (!targetClassData) {
            showNotification('La classe choisie ne correspond pas à la branche de destination.', 'warning');
            return;
          }
        }
        delibOverrideNextClassDirect(className, targetClass, targetClass === '__RELEASE__' ? '' : targetBranch);
      }
      function delibOverrideNextClassDirect(className, targetClass, targetBranch) {
        delibState.overrides[className] = { class: targetClass, branch: targetBranch };
        const bucket = delibState.results[className] || {};
        Object.keys(bucket).forEach(sid => {
          if (!bucket[sid]) return;
          bucket[sid].nextClass = targetClass;
          bucket[sid].nextBranch = targetBranch;
          const targetSelect = document.getElementById('delib-target-' + sid);
          if (targetSelect) {
            const option = Array.from(targetSelect.options).find(o => normalizeKey(o.value) === normalizeKey(targetClass) && normalizeKey(o.dataset.branch || '') === normalizeKey(targetBranch || ''));
            targetSelect.value = option ? option.value : '';
          }
        });
      }
      // ===== TRANSITION ACADÉMIQUE : division/répartition =====
      function delibParallelClasses(branch, sourceClass) {
        const base=normalizeClassWithoutBranchSuffixForBulletin(sourceClass).toUpperCase();
        return getSecretaryClassesForYear(getActiveSecretarySchoolYear(), branch).filter(c=>{const cb=normalizeKey(c.branch||c.branche);if(branch&&cb&&cb!==normalizeKey(branch))return false;const n=(c.name||c.class||c.classe||'').toString().trim().toUpperCase();return n.length===base.length+1&&n.startsWith(base)&&/^[A-Z]$/.test(n.slice(-1));}).map(c=>({name:c.name||c.class||c.classe,branch:c.branch||c.branche||branch,capacity:Number(c.capacity||c.maxStudents||c.maxCapacity)||0})).sort((a,b)=>a.name.localeCompare(b.name,'fr'));
      }
      function delibStudentUsesBus(s){const raw=[s?.transport,s?.transportType,s?.bus,s?.busId,s?.busName,s?.busRoute,s?.usesBus].filter(v=>v!==undefined&&v!==null&&String(v).trim()!=='').map(v=>String(v).trim().toLowerCase()).join(' ');return !!raw&&!['non','false','no','0','? pied','a pied','walk','walking'].some(x=>raw===x||raw.includes(x));}
      function delibBusGroupKey(s){const explicit=[s?.busId,s?.busName,s?.busRoute].find(v=>v!==undefined&&v!==null&&String(v).trim());return explicit?'BUS:'+String(explicit).trim().toLowerCase():(delibStudentUsesBus(s)?'BUS:__general__':'WALK:__general__');}
      function delibBuildBalancedSplitPlan(students,targets){if(!targets.length)return {};const plan={},counts=targets.map(()=>0),groups=new Map();students.forEach(st=>{const k=delibBusGroupKey(st);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(st);});const list=[...groups.entries()].sort((a,b)=>{const ab=a[0].startsWith('BUS:'),bb=b[0].startsWith('BUS:');return ab!==bb?(ab?-1:1):b[1].length-a[1].length;});list.forEach(([,members])=>members.forEach(st=>{let best=0;for(let i=1;i<targets.length;i++)if(counts[i]<counts[best])best=i;plan[st.id]=targets[best].name;counts[best]++;}));const total=students.length,base=Math.floor(total/targets.length),rem=total%targets.length,limits=targets.map((_,i)=>base+(i<rem?1:0));let guard=0;while(guard++<total*2){const hi=counts.findIndex((n,i)=>n>limits[i]),lo=counts.findIndex((n,i)=>n<limits[i]);if(hi<0||lo<0)break;const mover=students.find(st=>plan[st.id]===targets[hi].name&&!delibStudentUsesBus(st));if(!mover)break;plan[mover.id]=targets[lo].name;counts[hi]--;counts[lo]++;}return plan;}
      function delibApplyTransitionPlan(className,plan){const bucket=delibState.results[className]||{};Object.entries(plan||{}).forEach(([sid,target])=>{if(!bucket[sid])return;const all=getSecretaryClassesForYear(getActiveSecretarySchoolYear(), '');const td=all.find(c=>normalizeKey(c.name||c.className||c.class||c.classe)===normalizeKey(target)&&(!getSecretaryClassBranch(c)||getSecretaryClassBranch(c)===secretaryNormalizeBranch(delibState.branch)))||all.find(c=>normalizeKey(c.name||c.className||c.class||c.classe)===normalizeKey(target));const targetBranch=td?getSecretaryClassBranch(td):delibState.branch;bucket[sid].nextClass=target;bucket[sid].nextBranch=targetBranch;bucket[sid].transitionAssigned=true;const sel=document.getElementById('delib-target-'+sid);if(sel){const option=Array.from(sel.options).find(o=>normalizeKey(o.value)===normalizeKey(target)&&normalizeKey(o.dataset.branch||'')===normalizeKey(targetBranch||''));sel.value=option?option.value:'';}});}
      function delibShowTransitionModal(className,students,targets,plan){document.getElementById('delibTransitionModal')?.remove();const counts=targets.map(t=>students.filter(s=>plan[s.id]===t.name).length),bus=targets.map(t=>students.filter(s=>plan[s.id]===t.name&&delibStudentUsesBus(s)).length),summary=targets.map((t,i)=>`<span class="badge bg-primary me-1 mb-1">${t.name}: ${counts[i]} élève(s), ${bus[i]} bus</span>`).join(''),rows=students.map(s=>`<tr><td>${s.name||'?'}</td><td>${delibStudentUsesBus(s)?'<span class="badge bg-info text-dark">?? Bus</span>':'<span class="badge bg-light text-dark">? pied</span>'}</td><td><select class="form-select form-select-sm delib-transition-choice" data-student="${s.id}">${targets.map(t=>`<option value="${t.name}" ${plan[s.id]===t.name?'selected':''}>${t.name}</option>`).join('')}</select></td></tr>`).join('');const safeClass=String(className).replace(/'/g,"\\'");const html=`<div class="modal fade" id="delibTransitionModal" tabindex="-1"><div class="modal-dialog modal-xl modal-dialog-centered"><div class="modal-content border-0" style="border-radius:18px;overflow:hidden"><div class="modal-header bg-primary text-white"><div><h5 class="modal-title"><i class="bi bi-diagram-3-fill me-2"></i>Division de ${className}</h5><small>V?rifiez la répartition avant de continuer.</small></div><button class="btn-close btn-close-white" data-bs-dismiss="modal"></button></div><div class="modal-body"><div class="alert alert-info"><strong>R?partition propos?e :</strong><br>${summary}<hr class="my-2"><small>Priorit? aux groupes de bus, puis ?quilibre des effectifs. Vous pouvez modifier chaque élève.</small></div><div class="table-responsive" style="max-height:45vh"><table class="table table-sm align-middle"><thead><tr><th>élève</th><th>Transport</th><th>Nouvelle classe</th></tr></thead><tbody>${rows}</tbody></table></div></div><div class="modal-footer"><button class="btn btn-light" data-bs-dismiss="modal">Annuler</button><button class="btn btn-primary" onclick="delibConfirmTransition('${safeClass}')"><i class="bi bi-check2-circle me-1"></i>Confirmer et d?lib?rer</button></div></div></div></div>`;document.body.insertAdjacentHTML('beforeend',html);new bootstrap.Modal(document.getElementById('delibTransitionModal')).show();}
      async function delibConfirmTransition(className){const choices={};document.querySelectorAll('.delib-transition-choice').forEach(e=>choices[e.dataset.student]=e.value);delibApplyTransitionPlan(className,choices);delibState.transitionConfirmed[className]=true;bootstrap.Modal.getInstance(document.getElementById('delibTransitionModal'))?.hide();await delibSaveCurrentClass(true);}

      async function delibSaveCurrentClass(skipTransitionCheck = false) {
        const className = delibState.sequence[delibState.currentIndex];
        const branch = delibState.branch;
        const bucket = delibState.results[className] || {};
        const nurseryParallel=/^N\d+[A-Z]$/i.test(String(className||'').trim());
        if (!skipTransitionCheck && !delibState.transitionConfirmed[className] && !nurseryParallel) {
          const planStudents=Object.keys(bucket).map(sid=>studentsData.find(st=>st.id===sid)).filter(Boolean);
          const parallel=delibParallelClasses(branch,className);
          if(parallel.length>=2 && planStudents.length){
            const plan=delibBuildBalancedSplitPlan(planStudents,parallel);
            delibState.transitionPlans[className]=plan;
            delibShowTransitionModal(className,planStudents,parallel,plan);
            return;
          }
        }
        Object.keys(bucket).forEach(sid => {
          const decisionEl = document.getElementById(`delib-decision-${sid}`);
          const repEl = document.getElementById(`delib-repres-${sid}`);
          const commentEl = document.getElementById(`delib-comment-${sid}`);
          const targetEl = document.getElementById(`delib-target-${sid}`);
          bucket[sid].decision = decisionEl ? decisionEl.value : bucket[sid].decision;
          bucket[sid].repechageResult = repEl ? repEl.value : bucket[sid].repechageResult;
          bucket[sid].comment = commentEl ? commentEl.value : bucket[sid].comment;
          if (targetEl) {
            const targetClass = String(targetEl.value || '').trim();
            const targetBranch = secretaryNormalizeBranch(targetEl.selectedOptions?.[0]?.dataset?.branch || '');
            const realTarget = targetClass ? getSecretaryClassesForYear(getActiveSecretarySchoolYear(), targetBranch).find(c => normalizeKey(c.name || c.className || c.class || c.classe) === normalizeKey(targetClass)) : null;
            bucket[sid].nextClass = realTarget ? targetClass : '';
            bucket[sid].nextBranch = realTarget ? (targetBranch || getSecretaryClassBranch(realTarget) || branch) : '';
          }
        });
        const key = normalizeKey(branch) || 'toutes';
        const payload = { ...bucket, __meta: { status: 'done', decidedBy: currentUser?.email || '', decidedAt: Date.now() } };
        await database.ref(`deliberations/${delibState.year}/${key}/${className}`).set(payload);
        delibState.classStatus[className] = 'done';
        showNotification(`Délibération de la classe ${className} enregistrée.`, 'success');
        if (delibState.currentIndex < delibState.sequence.length - 1) {
          delibState.currentIndex++;
          delibLoadClass(delibState.sequence[delibState.currentIndex]);
        } else {
          delibShowSummary();
        }
      }
      function delibPrevClass() {
        if (delibState.currentIndex <= 0) { showNotification('Vous êtes déjà à la première classe.', 'info'); return; }
        delibState.currentIndex--;
        delibLoadClass(delibState.sequence[delibState.currentIndex]);
      }
      function delibFinishLater() {
        showNotification('Progression sauvegardée. Vous pouvez reprendre plus tard.', 'info');
        delibOpenHome();
      }
      function delibGetPendingNewStudents() {
        const year=getActiveSecretarySchoolYear()||delibState.year;
        return (studentsData||[]).filter(st=>{
          const y=st.academicYear||st.anneeAcademique||'';
          const cls=getSecretaryStudentClass(st)||st.class||st.classe||'';
          const status=(st.promotionStatus||'').toString().toUpperCase();
          return y===year && (!cls || status==='WAITING_CLASS_ASSIGNMENT' || st.isNewStudent===true || st.newStudent===true);
        }).filter(st=>{
          // Do not put students already present in the deliberated source classes into the new-student queue.
          const sourceKeys=new Set(Object.keys(delibState.results||{}));
          const current=normalizeClassWithoutBranchSuffixForBulletin(getSecretaryStudentClass(st)||st.class||st.classe||'');
          return !sourceKeys.has(current);
        });
      }
      function delibRenderPendingNewStudents() {
        const card=document.getElementById('delibPendingAssignmentCard'),body=document.getElementById('delibPendingAssignmentBody'),count=document.getElementById('delibPendingAssignmentCount');
        if(!card||!body)return;
        const pending=delibGetPendingNewStudents(); count.textContent=String(pending.length);
        card.style.display=pending.length?'block':'none'; if(!pending.length)return;
        body.innerHTML=`<div class="table-responsive"><table class="table table-sm align-middle mb-2"><thead><tr><th>élève</th><th>Branche</th><th>Classe à attribuer</th></tr></thead><tbody>${pending.map(st=>{const branch=secretaryNormalizeBranch(st.branch||st.branche||delibState.branch);return `<tr><td><strong>${st.name||st.nom||'?'}</strong><br><small class="text-muted">${st.reference||st.id}</small></td><td>${secretaryBranchLabel(branch)}</td><td><select class="form-select form-select-sm delib-new-student-class" data-student="${st.id}">${getSecretaryClassOptions(branch,'',delibState.year || getActiveSecretarySchoolYear())}</select></td></tr>`;}).join('')}</tbody></table></div><button class="btn btn-sm btn-outline-primary" onclick="delibAssignPendingNewStudents()"><i class="bi bi-check2-circle me-1"></i>Enregistrer les affectations</button>`;
      }
      async function delibAssignPendingNewStudents() {
        const updates = {};
        const assignmentYear = getActiveSecretarySchoolYear() || delibState.year;
        const selects = [...document.querySelectorAll('.delib-new-student-class')];
        let count = 0;
        selects.forEach(sel => {
          if (!sel.value) return;
          const st = (studentsData || []).find(x => String(x.id) === String(sel.dataset.student));
          if (!st) return;
          const branch = secretaryNormalizeBranch(st.branch || st.branche || delibState.branch);
          const target = (classesData || []).find(c =>
            normalizeKey(c.name || c.className || c.class || c.classe || '') === normalizeKey(sel.value) &&
            (!branch || secretaryNormalizeBranch(c.branch || c.branche || c.branchName || '') === branch)
          );
          if (!target) {
            console.warn('Affectation ignorée : classe cible absente de /classes', sel.value, st.id);
            return;
          }
          secretaryAddCanonicalClassUpdates(updates, st.id, sel.value, branch, assignmentYear);
          updates[`students/${st.id}/promotionStatus`] = 'ASSIGNED_NEW_STUDENT';
          updates[`students/${st.id}/isNewStudent`] = false;
          updates[`students/${st.id}/newStudent`] = false;
          updates[`students/${st.id}/assignedAt`] = Date.now();
          count++;
        });
        if (!count) {
          showNotification('Choisissez une classe existante pour au moins un nouvel élève.', 'warning');
          return;
        }
        try {
          await database.ref().update(updates);
          showNotification(`${count} nouvel(le)(s) élève(s) affecté(s) avec synchronisation des classes.`, 'success');
          delibRenderPendingNewStudents();
        } catch (e) {
          console.error('delibAssignPendingNewStudents', e);
          showNotification('Erreur d’affectation : ' + (e.message || e), 'danger');
        }
      }

      function delibShowSummary() {
        document.querySelectorAll('.delib-view').forEach(v => v.style.display = 'none');
        document.getElementById('delibSummary').style.display = 'block';
        let admis = 0, repechage = 0, redouble = 0;
        let rows = '';
        const teacherAssignSet = new Set();
        Object.entries(delibState.results).forEach(([className, students]) => {
          Object.entries(students).forEach(([sid, data]) => {
            if (sid === '__meta') return;
            if (data.decision === 'ADMIS') admis++;
            else if (data.decision === 'REPECHAGE') repechage++;
            else if (data.decision === 'REDOUBLE') redouble++;
            if (data.decision === 'ADMIS' && data.nextClass) {
              teacherAssignSet.add(`${data.nextBranch || delibState.branch}|${data.nextClass}`);
            }
            rows += `<tr>
              <td>${className}</td>
              <td>${data.studentName}</td>
              <td>${data.average !== null && data.average !== undefined ? data.average + '%' : '—'}</td>
              <td><span class="delib-status-badge ${data.decision === 'ADMIS' ? 'done' : data.decision === 'REPECHAGE' ? 'current' : 'pending'}">${data.decision}</span></td>
              <td>${data.nextClass || '—'}</td>
            </tr>`;
          });
        });
        document.getElementById('delibStatAdmis').textContent = admis;
        document.getElementById('delibStatRepechage').textContent = repechage;
        document.getElementById('delibStatRedouble').textContent = redouble;
        document.getElementById('delibSummaryBody').innerHTML = rows || '<tr><td colspan="5" class="text-center text-muted">Aucune donnée</td></tr>';
        const teacherAssignBody = document.getElementById('delibTeacherAssignBody');
        if (teacherAssignSet.size === 0) {
          teacherAssignBody.innerHTML = '<p class="text-muted small">Aucune nouvelle classe à assigner.</p>';
        } else {
          let html = '<div class="row g-2">';
          teacherAssignSet.forEach(key => {
            const [b, c] = key.split('|');
            const teacherOptions = teachersData
              .filter(t => normalizeKey(t.branch) === normalizeKey(b))
              .map(t => `<option value="${t.uid || t.id}">${t.name}</option>`).join('');
            html += `
              <div class="col-md-6">
                <label class="form-label small mb-1">${c} (${formatBranchLabel(b)})</label>
                <select class="form-select form-select-sm delib-teacher-select" data-branch="${b}" data-class="${c}">
                  <option value="">-- Ne pas assigner --</option>
                  ${teacherOptions}
                </select>
              </div>`;
          });
          html += '</div>';
          teacherAssignBody.innerHTML = html;
        }
        delibRenderPendingNewStudents();
      }
      // ===== HISTORIQUE SÃ‰CURISÃ‰ : ANNULER / REFAIRE UNE DÃ‰LIBÃ‰RATION =====
      // Firebase Realtime Database interdit "/" dans les clés d'un objet enfant.
      // Les chemins sont encodés dans l'historique puis décodés avant update().
      function delibDecodeHistoryPathMap(pathMap) {
        const decoded = {};
        Object.entries(pathMap || {}).forEach(([storedPath, value]) => {
          let path = storedPath;
          try { path = decodeURIComponent(storedPath); } catch (_) {}
          decoded[path] = value;
        });
        return decoded;
      }

      async function delibCreateApplicationHistory(updates, affectedIds) {
        const year = delibState.year || delibCurrentSchoolYearLabel();
        const key = normalizeKey(delibState.branch) || 'toutes';
        const before = {};
        const after = {};
        const uniqueIds = [...new Set(affectedIds || [])];
        const snap = await database.ref('students').once('value');
        uniqueIds.forEach(sid => {
          const student = snap.child(String(sid)).val() || {};
          Object.keys(updates).filter(path => path.startsWith(`students/${sid}/`)).forEach(path => {
            const field = path.slice(`students/${sid}/`.length);
            const safeHistoryKey = encodeURIComponent(path);
            before[safeHistoryKey] = Object.prototype.hasOwnProperty.call(student, field) ? student[field] : null;
            after[safeHistoryKey] = updates[path] === undefined ? null : updates[path];
          });
        });
        const ref = database.ref(`deliberationHistory/${year}/${key}`).push();
        await ref.set({
          type: 'PROMOTION_APPLICATION',
          status: 'active',
          createdAt: Date.now(),
          createdBy: currentUser?.email || '',
          affectedIds: uniqueIds,
          before,
          after
        });
        return ref.key;
      }
      async function delibGetLastHistory(status) {
        const year = delibState.year || delibCurrentSchoolYearLabel();
        const key = normalizeKey(delibState.branch) || 'toutes';
        const snap = await database.ref(`deliberationHistory/${year}/${key}`).once('value');
        let found = null;
        snap.forEach(child => {
          const v = child.val() || {};
          if (v.type === 'PROMOTION_APPLICATION' && v.status === status && (!found || Number(v.createdAt || 0) > Number(found.createdAt || 0))) {
            found = { id: child.key, ...v };
          }
        });
        return { year, key, item: found };
      }
      async function delibApplyPromotions() {
        const year = delibState.year || delibCurrentSchoolYearLabel();
        const targetYear = getActiveSecretarySchoolYear();
        const branch = delibState.branch || selectedBranchConfig || '';
        const updates = {};
        const affectedIds = [];
        const missingTargets = [];
        const teacherSelects = [...document.querySelectorAll('.delib-teacher-select')];
        const teacherByClass = new Map();
        teacherSelects.forEach(el => {
          const value = String(el.value || '').trim();
          if (value) teacherByClass.set(normalizeKey(el.dataset.branch || '') + '|' + normalizeKey(el.dataset.class || ''), value);
        });

        Object.entries(delibState.results || {}).forEach(([sourceClass, bucket]) => {
          Object.entries(bucket || {}).forEach(([studentId, data]) => {
            if (!data || data.decision !== 'ADMIS') return;
            const targetClass = String(data.nextClass || '').trim();
            const targetBranch = secretaryNormalizeBranch(data.nextBranch || branch || '');
            if (!studentId || studentId === '__meta') return;
            const targetClassRecord = targetClass ? getSecretaryClassesForYear(targetYear, targetBranch).find(c => normalizeKey(c.name || c.className || c.class || c.classe) === normalizeKey(targetClass)) : null;
            if (!targetClass || !targetClassRecord) {
              missingTargets.push((data.studentName || studentId) + (targetClass ? ' (classe cible absente de Firebase pour l’année active)' : ' (classe cible manquante)'));
              return;
            }
            affectedIds.push(studentId);
            updates[`students/${studentId}/class`] = targetClass;
            updates[`students/${studentId}/classe`] = targetClass;
            updates[`students/${studentId}/classes`] = [targetClass];
            updates[`students/${studentId}/branch`] = targetBranch;
            updates[`students/${studentId}/branche`] = targetBranch;
            updates[`students/${studentId}/academicYear`] = targetYear;
            updates[`students/${studentId}/anneeAcademique`] = targetYear;
            updates[`students/${studentId}/schoolYear`] = targetYear;
            updates[`students/${studentId}/affectationYear`] = targetYear;
            updates[`students/${studentId}/promotionStatus`] = 'PROMOTED';
            updates[`students/${studentId}/promotedFromClass`] = sourceClass;
            updates[`students/${studentId}/promotedAt`] = Date.now();
            const teacherId = teacherByClass.get(normalizeKey(targetBranch) + '|' + normalizeKey(targetClass));
            if (teacherId) {
              const teacher = (teachersData || []).find(t => String(t.uid || t.id || '') === teacherId);
              updates[`students/${studentId}/teacherId`] = teacherId;
              updates[`students/${studentId}/teacherName`] = teacher?.name || '';
            }
          });
        });

        if (missingTargets.length) {
          showNotification('Certaines promotions n’ont pas de classe suivante : ' + missingTargets.slice(0, 5).join(', ') + (missingTargets.length > 5 ? '…' : ''), 'warning');
          return;
        }
        if (!affectedIds.length) {
          showNotification('Aucun élève admis à transférer. Vérifiez les décisions et les classes suivantes.', 'warning');
          return;
        }
        const uniqueIds = [...new Set(affectedIds)];
        const confirmed = window.confirm(
          'Confirmer le transfert/promotion de ' + uniqueIds.length + ' élève(s) ?\\n\\n' +
          'Les élèves ADMIS seront déplacés vers leur classe suivante et leur branche/année seront mises à jour.\\n' +
          'Une sauvegarde permettra d’annuler l’application.'
        );
        if (!confirmed) return;

        const btn = document.getElementById('delibApplyBtn');
        if (btn) { btn.disabled = true; btn.dataset.originalText = btn.innerHTML; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Application…'; }
        try {
          await delibCreateApplicationHistory(updates, uniqueIds);
          await database.ref().update(updates);
          const snap = await database.ref('students').once('value');
          studentsData = [];
          snap.forEach(child => studentsData.push({ id: child.key, ...(child.val() || {}) }));
          showNotification('Transfert terminé : ' + uniqueIds.length + ' élève(s) ont été affectés à leur nouvelle classe.', 'success');
          await delibOpenHome();
        } catch (e) {
          console.error('delibApplyPromotions', e);
          showNotification('Erreur pendant le transfert : ' + (e.message || e), 'danger');
        } finally {
          if (btn) { btn.disabled = false; btn.innerHTML = btn.dataset.originalText || '<i class="bi bi-rocket-takeoff-fill me-1"></i> Appliquer les promotions maintenant'; }
        }
      }

      async function delibUndoLastApplication() {
        if (!confirm('Annuler la derniÃ¨re application de cette dÃ©libÃ©ration ? Les champs modifiÃ©s seront restaurÃ©s Ã  leur Ã©tat prÃ©cÃ©dent.')) return;
        try {
          const { key, item } = await delibGetLastHistory('active');
          if (!item) { showNotification('Aucune application rÃ©cente Ã  annuler.', 'info'); return; }
          await database.ref().update(delibDecodeHistoryPathMap(item.before || {}));
          await database.ref(`deliberationHistory/${delibState.year || delibCurrentSchoolYearLabel()}/${key}/${item.id}/status`).set('undone');
          await database.ref(`deliberationHistory/${delibState.year || delibCurrentSchoolYearLabel()}/${key}/${item.id}/undoneAt`).set(Date.now());
          showNotification('DerniÃ¨re application annulÃ©e. Les Ã©lÃ¨ves ont retrouvÃ© leur Ã©tat prÃ©cÃ©dent.', 'success');
          await delibOpenHome();
        } catch (e) {
          console.error('delibUndoLastApplication', e);
          showNotification('Erreur lors de lâ€™annulation : ' + (e.message || e), 'danger');
        }
      }
      async function delibRedoLastApplication() {
        if (!confirm('Refaire la derniÃ¨re application annulÃ©e ?')) return;
        try {
          const { key, item } = await delibGetLastHistory('undone');
          if (!item) { showNotification('Aucune application annulÃ©e Ã  refaire.', 'info'); return; }
          await database.ref().update(delibDecodeHistoryPathMap(item.after || {}));
          await database.ref(`deliberationHistory/${delibState.year || delibCurrentSchoolYearLabel()}/${key}/${item.id}/status`).set('active');
          await database.ref(`deliberationHistory/${delibState.year || delibCurrentSchoolYearLabel()}/${key}/${item.id}/redoneAt`).set(Date.now());
          showNotification('Application refaite avec succÃ¨s.', 'success');
          await delibOpenHome();
        } catch (e) {
          console.error('delibRedoLastApplication', e);
          showNotification('Erreur lors de la rÃ©application : ' + (e.message || e), 'danger');
        }
      }

      // Annule la dernière application et remet la délibération à zéro pour la recommencer.
      // La restauration utilise l'historique exact "before" enregistré au moment de l'application.
      async function delibRecoverLastReset() {
        const year = delibState.year || document.getElementById('delibYearSelect')?.value || delibCurrentSchoolYearLabel();
        const branchValue = delibState.branch || selectedBranchConfig || '';
        const key = normalizeKey(branchValue) || 'toutes';
        const label = formatBranchLabel(branchValue) || 'toutes les branches';
        if (!confirm('RÉCUPÉRER LES ANCIENNES CLASSES ?\n\nAnnée : ' + year + '\nBranche : ' + label + '\n\nLe système recherche la dernière sauvegarde de promotion annulée et restaure exactement les classes enregistrées avant la promotion.\n\nAucun élève ne sera supprimé.')) return;
        try {
          const snap = await database.ref(`deliberationHistory/${year}/${key}`).once('value');
          let found = null;
          snap.forEach(child => {
            const v = child.val() || {};
            if (v.type === 'PROMOTION_APPLICATION' && ['undone','active','recovered'].includes(v.status)) {
              if (!found || Number(v.createdAt || 0) > Number(found.createdAt || 0)) found = { id:child.key, ...v };
            }
          });
          if (!found) {
            showNotification('Aucune sauvegarde de délibération disponible pour récupérer les anciennes classes.', 'warning');
            return;
          }
          const before = delibDecodeHistoryPathMap(found.before || {});
          const paths = Object.keys(before).filter(p => /^students\//.test(p));
          if (!paths.length) {
            showNotification('La sauvegarde existe mais ne contient aucun champ élève à restaurer.', 'danger');
            return;
          }
          await database.ref().update(before);
          await database.ref(`deliberationHistory/${year}/${key}/${found.id}/status`).set('recovered');
          await database.ref(`deliberationHistory/${year}/${key}/${found.id}/recoveredAt`).set(Date.now());
          const studentsSnap = await database.ref('students').once('value');
          studentsData = [];
          studentsSnap.forEach(child => studentsData.push({ id:child.key, ...(child.val() || {}) }));
          await delibLoadEnrollmentIndex(year, branchValue);
          delibRenderEnrollmentAudit(false);
          await delibRenderClassesGrid();
          showNotification('Récupération terminée : ' + paths.length + ' champ(s) élève restauré(s).', 'success');
        } catch (e) {
          console.error('delibRecoverLastReset', e);
          showNotification('Erreur pendant la récupération : ' + (e.message || e), 'danger');
        }
      }

      async function delibRestartDeliberation() {
        const year = delibState.year || document.getElementById('delibYearSelect')?.value || delibCurrentSchoolYearLabel();
        const branchValue = delibState.branch || selectedBranchConfig || '';
        const key = normalizeKey(branchValue) || 'toutes';
        const label = formatBranchLabel(branchValue) || 'toutes les branches';
        const ok = confirm(
          'ANNULER ET RECOMMENCER LA DÉLIBÉRATION\n\n' +
          'Année : ' + year + '\n' +
          'Branche : ' + label + '\n\n' +
          'Le système va restaurer les classes précédentes de la dernière application si elle existe, puis effacer les décisions de délibération de cette année/branche.\n\n' +
          'Cette action ne supprime pas les élèves.'
        );
        if (!ok) return;
        try {
          const history = await delibGetLastHistory('active');
          let restored = 0;
          if (history.item) {
            const before = delibDecodeHistoryPathMap(history.item.before || {});
            restored = Object.keys(before).filter(path => /^students\//.test(path)).length;
            if (Object.keys(before).length) await database.ref().update(before);
            await database.ref(`deliberationHistory/${year}/${key}/${history.item.id}/status`).set('undone');
            await database.ref(`deliberationHistory/${year}/${key}/${history.item.id}/restartedAt`).set(Date.now());
          }
          await database.ref(`deliberations/${year}/${key}`).remove();
          delibState.results = {};
          delibState.classStatus = {};
          delibState.overrides = {};
          delibState.transitionPlans = {};
          delibState.transitionConfirmed = {};
          const snap = await database.ref('students').once('value');
          studentsData = [];
          snap.forEach(child => studentsData.push({ id: child.key, ...(child.val() || {}) }));
          showNotification(
            restored
              ? 'Délibération annulée : ' + restored + ' champ(s) élève restauré(s). Vous pouvez recommencer.'
              : 'Délibération réinitialisée. Vous pouvez recommencer.',
            'success'
          );
          await delibOpenHome();
        } catch (e) {
          console.error('delibRestartDeliberation', e);
          showNotification('Erreur lors de la remise à zéro : ' + (e.message || e), 'danger');
        }
      }

      async function delibApplyPromotions() {
        if (!confirm('Appliquer la délibération maintenant ? Les élèves concernés passeront à l’année scolaire suivante. L’année active de l’école restera inchangée jusqu’au démarrage manuel dans Start & New Year; une sauvegarde de l’état précédent sera créée.')) return;
        const teacherAssignments = {};
        document.querySelectorAll('.delib-teacher-select').forEach(sel => {
          if (sel.value) teacherAssignments[`${sel.dataset.branch}|${sel.dataset.class}`] = sel.value;
        });
        let applied = 0;
        let released = 0;
        let staleStudents = 0;
        const updates = {};
        const sourceYear=normalizeSecretarySchoolYear(delibState.year);
        const assignmentYear=nextSecretarySchoolYear(sourceYear);
        if(!sourceYear||!assignmentYear){
          showNotification('Année de délibération invalide : impossible de calculer l’année suivante.','danger');
          return;
        }
        Object.entries(delibState.results).forEach(([sourceClassName, students]) => {
          Object.entries(students).forEach(([sid, data]) => {
            if (sid === '__meta') return;
            const eligibleBulletinKey = `${normalizeKey(secretaryNormalizeBranch(delibState.branch || ''))}|${normalizeClassWithoutBranchSuffixForBulletin(sourceClassName)}|${String(sid)}`;
            if (!delibState.annualBulletinIndex?.has(eligibleBulletinKey)) return;
            const liveStudent = delibState.rawStudents.find(st => String(st.id) === String(sid)) || studentsData.find(st => String(st.id) === String(sid));
            const liveClass = getSecretaryStudentClass(liveStudent);
            const sameSourceClass = liveStudent && normalizeClassWithoutBranchSuffixForBulletin(liveClass) === normalizeClassWithoutBranchSuffixForBulletin(sourceClassName);
            if (!sameSourceClass) {
              staleStudents++;
              return;
            }
            if (data.decision === 'SUSPENDU') {
              ['academicYear','anneeAcademique','schoolYear','year'].forEach(field => {
                updates[`students/${sid}/${field}`] = assignmentYear;
              });
              updates[`students/${sid}/promotionStatus`] = 'SUSPENDED_PENDING_REVIEW';
              updates[`students/${sid}/promotionPendingYear`] = assignmentYear;
              updates[`students/${sid}/deliberationStatus`] = 'SUSPENDU';
              return;
            }
            if (data.decision === 'A_VERIFIER') return;
            const shouldPromote = data.decision === 'ADMIS' || (data.decision === 'REPECHAGE' && data.repechageResult === 'REUSSI');
            if (!shouldPromote) {
              if (data.decision === 'REDOUBLE') {
                secretaryAddCanonicalClassUpdates(
                  updates, sid, sourceClassName, liveStudent.branch || liveStudent.branche || delibState.branch, assignmentYear
                );
                updates[`students/${sid}/promotionStatus`] = 'REDOUBLE';
              }
              return;
            }
            if (data.nextClass === '__RELEASE__') {
              const now = Date.now();
              updates[`students/${sid}/promotionStatus`] = 'RELEASED';
              updates[`students/${sid}/deliberationStatus`] = 'LIBERE';
              updates[`students/${sid}/releasedFromSchool`] = true;
              updates[`students/${sid}/releasedAt`] = now;
              updates[`students/${sid}/releasedAcademicYear`] = delibState.year;
              updates[`students/${sid}/lastPromotion`] = { fromClass: sourceClassName, fromBranch: liveStudent.branch || liveStudent.branche || delibState.branch, fromAcademicYear: liveStudent.academicYear || liveStudent.anneeAcademique || delibState.year, fromAverage: data.average, decision: data.decision, destination: 'RELEASED', at: now, year: delibState.year };
              released++;
              return;
            }
            if (!data.nextClass) {
              ['academicYear','anneeAcademique','schoolYear','year'].forEach(field => {
                updates[`students/${sid}/${field}`] = assignmentYear;
              });
              updates[`students/${sid}/promotionStatus`] = 'WAITING_CLASS_ASSIGNMENT';
              updates[`students/${sid}/promotionPendingYear`] = assignmentYear;
              return;
            }
            // Synchroniser tous les alias de classe en une seule écriture :
            // sinon className/classId/assignedClass peuvent conserver l'ancienne classe
            // et le même élève apparaît dans 2 ou 3 listes après la promotion.
            secretaryAddCanonicalClassUpdates(
              updates, sid, data.nextClass, data.nextBranch || delibState.branch, assignmentYear
            );
            updates[`students/${sid}/promotionStatus`] = 'PROMOTED';
            updates[`students/${sid}/lastPromotion`] = { fromClass: sourceClassName, fromBranch: liveStudent.branch || liveStudent.branche || delibState.branch, fromAcademicYear: liveStudent.academicYear || liveStudent.anneeAcademique || delibState.year, fromAverage: data.average, decision: data.decision, at: Date.now(), year: delibState.year };
            const teacherKey = `${data.nextBranch || delibState.branch}|${data.nextClass}`;
            if (teacherAssignments[teacherKey]) {
              updates[`students/${sid}/teacherId`] = teacherAssignments[teacherKey];
            }
            applied++;
          });
        });
        const changedStudentIds = [...new Set(Object.keys(updates)
          .map(path => path.match(/^students\/([^/]+)\//)?.[1])
          .filter(Boolean))];
        if (!changedStudentIds.length) {
          showNotification('Aucune modification valide à appliquer. Vérifiez les décisions, les bulletins et les classes de destination.', 'warning');
          return;
        }
        const affectedIds = Object.keys(delibState.results).flatMap(className => Object.keys(delibState.results[className] || {}).filter(sid => sid !== '__meta'));
        let sourceBackupId;
        try{
          sourceBackupId=await createAcademicYearBackup(sourceYear,changedStudentIds,'DELIBERATION_BEFORE');
          await delibCreateApplicationHistory(updates, affectedIds);
          await database.ref().update(updates);
        }catch(error){
          console.error('delibApplyPromotions: préparation ou application échouée',error);
          showNotification('Délibération non appliquée : impossible de sauvegarder ou mettre à jour les dossiers. '+(error.message||error),'danger',8000);
          return;
        }
        let destinationBackupId='';
        let destinationBackupError='';
        const advancedStudentIds=changedStudentIds.filter(sid=>updates[`students/${sid}/academicYear`]===assignmentYear);
        if(advancedStudentIds.length){
          try{
            destinationBackupId=await createAcademicYearBackup(assignmentYear,advancedStudentIds,'DELIBERATION_AFTER');
          }catch(error){
            console.error('delibApplyPromotions: sauvegarde de l’année suivante échouée',error);
            destinationBackupError=error.message||String(error);
          }
        }
        try{
          await database.ref(`deliberations/${delibState.year}/__applied`).set({ at: Date.now(), by: currentUser?.email || '', count: applied + released, promotedCount: applied, releasedCount: released });
        }catch(error){
          console.error('delibApplyPromotions: métadonnées de délibération non enregistrées',error);
        }
        loadStartNewYearBackupYears(sourceYear);
        const summary=`${applied} élève(s) promu(s), ${released} élève(s) libéré(s); ${changedStudentIds.length} dossier(s) modifié(s).`;
        const staleSummary=staleStudents?` ${staleStudents} élève(s) n'ont pas été modifié(s), car leur classe actuelle ne correspondait plus à la classe délibérée.`:'';
        const backupSummary=` Année précédente sauvegardée (${sourceYear}, ${sourceBackupId}).${destinationBackupId?` Version après délibération sauvegardée (${assignmentYear}, ${destinationBackupId}).`:''}`;
        const backupWarning=destinationBackupError?` AVERTISSEMENT : la sauvegarde de ${assignmentYear} a échoué (${destinationBackupError}).`:'';
        showNotification(
          `${summary} ${advancedStudentIds.length} élève(s) passent à ${assignmentYear}; l’année active reste ${getActiveSecretarySchoolYear()} jusqu’au démarrage manuel dans Start & New Year.${staleSummary}${backupSummary}${backupWarning}`,
          staleStudents||destinationBackupError?'warning':'success',
          10000
        );
      }

      // Initialisation
      document.addEventListener('DOMContentLoaded', () => {
        // Charger les préférences
        loadPreferences();
        
        // Initialiser la langue
        if (currentLanguage !== 'fr') {
          changeLanguage(currentLanguage);
        }
        
        showContact(0);
      });
    
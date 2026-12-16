
  /* ══════════════════════════════════════
    FIREBASE INIT
  ══════════════════════════════════════ */
  const FC = {
    apiKey:"AIzaSyApUFNELOfgIe7rWEek9GLS9EIphNW09-A",
    authDomain:"edensmart-app.firebaseapp.com",
    databaseURL:"https://edensmart-app-default-rtdb.firebaseio.com",
    projectId:"edensmart-app",
    storageBucket:"edensmart-app.firebasestorage.app",
    messagingSenderId:"1093120876724",
    appId:"1:1093120876724:web:bc37448cadd18d651c77e1"
  };
  firebase.initializeApp(FC);
  const db   = firebase.database();
  const auth = firebase.auth();
  const stor = firebase.storage();

  // Eviter que l'autre personne connectée sur le même appareil ne fasse basculer l'auth de cet onglet
  auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch((err) => {
    console.warn('setPersistence(Session) impossible:', err);
  });

  function isFirebaseNetworkError(err) {
    const msg = (err?.message || '').toLowerCase();
    const code = (err?.code || '').toLowerCase();
    return code.includes('network')
      || msg.includes('network')
      || msg.includes('name_not_resolved')
      || msg.includes('internet_disconnected')
      || msg.includes('websocket');
  }

  function ensureOnlineForFirebase(actionLabel) {
    if (navigator.onLine) return true;
    toast(`Connexion Internet indisponible. Impossible de ${actionLabel}.`, 'err');
    return false;
  }

  window.addEventListener('offline', () => {
    toast('Connexion Internet perdue. Les opérations Firebase sont suspendues.', 'warn');
  });

  window.addEventListener('online', () => {
    toast('Connexion Internet rétablie.', 'ok');
  });

  /* ══════════════════════════════════════
    MATIÈRES MATERNELLE (PDF EXACT)
  ══════════════════════════════════════ */
  const BRANCHES = [
    { id:'Pre-mathématique', label:'Pre-mathématique' },
    { id:'Français', label:'Français' },
    { id:'Étude du milieu',   label:'Étude du milieu' },
    { id:'Français langage',     label:'Français langage' },
    { id:'Art& Culture',      label:'Art& Culture' },
    { id:'Activité Physique et Motrice', label:'Activité Physique et Motrice' },
    { id:'Application', label:'Application' },
  ];

  const COTATION_SUBJECTS = {
    "Étude du milieu":                { label: "ÉTUDE DU MILIEU",                  subBranches: ["Observation", "D.E. du Milieu"] },
    "Pre-mathématique":               { label: "PRÉ-MATHÉMATIQUE",                 subBranches: ["Pré-calcul", "Formes géométriques"] },
    "Français":                       { label: "FRANÇAIS",                         subBranches: ["Pré-lecture", "Pré-écriture"] },
    "Français langage":               { label: "FRANÇAIS LANGAGE",                 subBranches: ["Expression orale", "Histoire"] },
    "Art& Culture":                   { label: "ART & CULTURE",                    subBranches: ["Dessin", "Coloriage", "Peinture", "Découpage", "Déchiquetage", "Modelage", "Pliage", "Récitation", "Bricolage et construction", "Chant"] },
    "Activité Physique et Motrice":   { label: "ACTIVITÉ PHYSIQUE ET MOTRICE",     subBranches: ["Exercices physiques", "Jeux collectifs"] }
  };

  const CONDUITE_ITEMS = [
    'Respect des enseignants et des camarades',
    'Politesse et bonnes manières',
    'Obéissance aux consignes',
    'Discipline en classe',
    'Ponctualité et assiduité',
    'Propreté et hygiène personnelle',
    'Participation aux activités',
    "Esprit de partage et de collaboration",
  ];

  /* ══════════════════════════════════════
    MAX SCORES CONFIG (BARÈME MATERNELLE)
  ══════════════════════════════════════ */
  const maxScores = {
    "Pre-mathématique": { exam: 100, tj: 50 },
    "Français": { exam: 100, tj: 50 },
    "Étude du milieu": { exam: 100, tj: 50 },
    "Français langage": { exam: 100, tj: 50 },
    "Art& Culture": { exam: 100, tj: 50 },
    "Activité Physique et Motrice": { exam: 100, tj: 50 },
    "Application": { exam: 100, tj: 50 }
  };

  /* ══════════════════════════════════════
    NORMALIZE FUNCTION (FIX ALL BUGS)
  ══════════════════════════════════════ */
  function normalize(val) {
    if (val === null || val === undefined) return '';
    return String(val).trim().toLowerCase();
  }

  function normalizeBranchValue(value) {
    return normalize(value).replace(/\s+/g, ' ');
  }

  function normalizeClass(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/\s+/g, '').toUpperCase();
  }

  function normalizeClassValue(value) {
    return normalizeClass(value);
  }

  function normalizeBranchForMatch(value) {
    const raw = normalize(value).replace(/[\s-]+/g, '_');
    if (!raw) return '';
    if (raw.includes('gisozi')) return 'gisozi';
    if (raw.includes('kimisagara')) return 'kimisagara';
    if (raw.includes('kacyiru')) return 'kacyiru';
    return raw;
  }

  function areBranchesCompatible(studentBranchValue, teacherBranchValue) {
    const studentBranch = normalizeBranchForMatch(studentBranchValue);
    const teacherBranch = normalizeBranchForMatch(teacherBranchValue);

    // If teacher branch is not configured, do not block access by branch.
    if (!teacherBranch) return true;
    if (!studentBranch) return false;

    return studentBranch === teacherBranch;
  }

  function getTeacherIdentityCandidates(teacher) {
    const fullName = `${teacher?.firstName || ''} ${teacher?.lastName || ''}`.trim();
    return [
      teacher?.uid,
      teacher?.id,
      teacher?.email,
      teacher?.name,
      fullName
    ]
      .map(v => (v || '').toString().trim().toLowerCase())
      .filter(Boolean);
  }

  function getBulletinTeacherCandidates(bulletin) {
    return [
      bulletin?.teacherId,
      bulletin?.teacherUid,
      bulletin?.teacherUID,
      bulletin?.uid,
      bulletin?.createdBy,
      bulletin?.publishedBy,
      bulletin?.teacher,
      bulletin?.teacherName,
      bulletin?.enseignant,
      bulletin?.teacherEmail
    ]
      .map(v => (v || '').toString().trim().toLowerCase())
      .filter(Boolean);
  }

  function doesBulletinBelongToTeacher(bulletin, teacher) {
    const teacherCandidates = getTeacherIdentityCandidates(teacher);
    const bulletinCandidates = getBulletinTeacherCandidates(bulletin);
    // Legacy bulletins may not carry teacher identifiers.
    // In that case, keep them visible and rely on class/branch/student checks.
    if (!teacherCandidates.length) return true;
    if (!bulletinCandidates.length) return true;
    return bulletinCandidates.some(v => teacherCandidates.includes(v));
  }

  function normalizeClassKey(value) {
    return (value || '')
      .toString()
      .trim()
      .toUpperCase()
      .replace(/[\s\-]+/g, '_')
      .replace(/[^A-Z0-9_]/g, '')
      .replace(/__+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function normalizeBranchCode(branch) {
    const normalized = (branch || '').toString().trim().toUpperCase();
    const mapping = {
      'KACYIRU': 'KA',
      'GISOZI': 'GI',
      'KIMISAGARA': 'KI'
    };
    const cleaned = normalized.replace(/\s+/g, '').replace(/[^A-Z]/g, '');
    if (mapping[cleaned]) return mapping[cleaned];
    if (cleaned.length >= 2) return cleaned.slice(0,2);
    return cleaned;
  }

  function getClassBranchKey(className, branchName) {
    const cls = normalizeClassKey(className);
    const code = normalizeBranchCode(branchName);
    if (!cls) return '';
    return code ? `${cls}_${code}` : cls;
  }

  function getBulletinLocation(className, branch) {
    const normalizedClass = normalizeClassKey(className).toUpperCase();
    const normalizedBranch = (branch || '').toString().toLowerCase();

    if (normalizedBranch.includes('gisozi')) return 'gisozi';
    if (normalizedBranch.includes('kimisagara')) return 'kimisagara';

    // classes spécifiques
    if (normalizedClass.includes('N3_GI') || normalizedClass.includes('GI') || normalizedClass.includes('GISOZI')) {
      return 'gisozi';
    }
    if (normalizedClass.includes('KIMISAGARA') || normalizedClass.includes('KI')) {
      return 'kimisagara';
    }

    // Par défaut pour maternelle
    return 'kacyiru';
  }

  function getBulletinSection(branch) {
    const b = (branch || '').toString().toLowerCase();
    if (b.includes('primaire') || b.includes('pra')) return 'primaire';
    return 'maternelle';
  }

  function normalizeClassWithoutBranchSuffix(className) {
    const cls = normalizeClassKey(className);
    // Remove branch suffix if present (KA/GI/KI/KACYIRU/GISOZI/KIMISAGARA)
    return cls.replace(/_(KA|GI|KI|KACYIRU|GISOZI|KIMISAGARA)$/i, '');
  }

  function getBranchFromClassSuffix(className) {
    const cls = normalizeClassKey(className);
    const parts = cls.split('_');
    const suffix = parts[parts.length - 1] || '';
    if (suffix === 'KA' || suffix.includes('KACYIRU')) return 'kacyiru';
    if (suffix === 'GI' || suffix.includes('GISOZI')) return 'gisozi';
    if (suffix === 'KI' || suffix.includes('KIMISAGARA')) return 'kimisagara';
    return '';
  }

  function areClassesCompatible(studentClassValue, teacherClassValues) {
    const studentClass = normalizeClassWithoutBranchSuffix(studentClassValue);
    if (!studentClass) return false;

    return (teacherClassValues || []).some(tc => {
      const teacherClass = normalizeClassWithoutBranchSuffix(tc);
      if (!teacherClass) return false;
      // Accept exact match and coarse/fine matching (ex: N3 <-> N3A), but not sibling classes (ex: N3A vs N3B).
      return teacherClass === studentClass
        || teacherClass.startsWith(studentClass)
        || studentClass.startsWith(teacherClass);
    });
  }

  function getBulletinBasePath(branch, className) {
    const normalizedBranch = (branch || '').toString().trim().toLowerCase();
    const cls = normalizeClassWithoutBranchSuffix(className).toLowerCase();
    if (!cls) return '';

    // Nouvelle structure demandée par l'équipe :
    // - Kacyiru (maternelle) => bulletins_maternelle_<classe>
    // - Kimisagara => bulletins_kimisagara_<classe>
    // - Gisozi => bulletins_gisozi_<classe>
    // - Primaire => bulletins_primaire_<classe>
    if (normalizedBranch.includes('kacyiru') || normalizedBranch.includes('maternelle')) {
      return `bulletins_maternelle_${cls}`;
    }
    if (normalizedBranch.includes('kimisagara')) {
      return `bulletins_kimisagara_${cls}`;
    }
    if (normalizedBranch.includes('gisozi')) {
      return `bulletins_gisozi_${cls}`;
    }
    if (normalizedBranch.includes('primaire') || normalizedBranch.includes('pra')) {
      return `bulletins_primaire_${cls}`;
    }

    // Ancienne structure par défaut pour compatibilité
    const section = getBulletinSection(branch);
    const location = getBulletinLocation(className, branch);
    return `bulletins/${section}/${location}/${cls}`;
  }

  function getBulletinEntryPath(branch, className, studentId, trimester) {
    const base = getBulletinBasePath(branch, className);
    if (!studentId || !trimester) return base;
    return `${base}/${studentId}_${trimester}`;
  }

  function getBulletinCandidatePaths(branch, className) {
    const normalizedBranch = (branch || '').toString().trim().toLowerCase();
    const section = getBulletinSection(branch);
    const location = getBulletinLocation(className, branch);
    const cls = normalizeClassWithoutBranchSuffix(className).toLowerCase();
    if (!cls) return [];

    const paths = [];

    // Nouvelles cibles (demande actuelle) - classe sans suffixe de branche
    if (normalizedBranch.includes('kacyiru') || normalizedBranch.includes('maternelle')) {
      paths.push(`bulletins_maternelle_${cls}`);
    }
    if (normalizedBranch.includes('kimisagara')) {
      paths.push(`bulletins_kimisagara_${cls}`);
    }
    if (normalizedBranch.includes('gisozi')) {
      paths.push(`bulletins_gisozi_${cls}`);
    }
    if (normalizedBranch.includes('primaire') || normalizedBranch.includes('pra')) {
      paths.push(`bulletins_primaire_${cls}`);
    }

    // Anciennes structures compatibles
    paths.push(`bulletins_${location}_${cls}`);
    paths.push(`bulletins_${section}_${cls}`);
    paths.push(`bulletins/${section}/${location}/${cls}`);

    // Ajout spécifique pour Kimisagara : utilsation duale du chemin dans la nouvelle structure
    if (normalizedBranch.includes('kimisagara')) {
      paths.push(`bulletins/maternelle/kimisagara/${cls}`);
    }

    return Array.from(new Set(paths));
  }

  function getBulletinEntryCandidatePaths(branch, className, studentId, trimester) {
    if (!studentId || !trimester) return [];
    const basePaths = getBulletinCandidatePaths(branch, className);
    return basePaths.map(base => `${base}/${studentId}_${trimester}`);
  }

  function getBulletinStorePaths(branch, className, studentId, trimester) {
    if (!studentId || !trimester) return [];

    const normalizedBranch = (branch || '').toLowerCase();
    const cls = normalizeClassWithoutBranchSuffix(className).toLowerCase();
    const primary = getBulletinEntryPath(branch, className, studentId, trimester);

    const paths = [primary];

    // En plus du chemin principal, enregistrer pour Kimisagara dans le new path (sans écraser l'autre)
    if (normalizedBranch.includes('kimisagara')) {
      const alt = `bulletins/maternelle/kimisagara/${cls}/${studentId}_${trimester}`;
      if (!paths.includes(alt)) paths.push(alt);
    }

    // fallback: support des chemins de compatibilité sans duplication
    const candidates = getBulletinEntryCandidatePaths(branch, className, studentId, trimester);
    for (const p of candidates) {
      if (!paths.includes(p)) {
        paths.push(p);
      }
    }

    return paths;
  }

  /* ══════════════════════════════════════
    GLOBAL STATE
  ══════════════════════════════════════ */
  let allStudents     = [];
  let filteredStudents= [];
  let bulletinStudents = [];
  let selectedStudent = null;
  let allBulletins    = [];
  let lastMissingStudents = [];
  let lastDuplicateBulletins = [];
  let lastHistoryTrimesterFilter = 'ALL';
  let currentGalleryBranch = 'maternelle';
  let currentUser     = null;
  let currentTeacher  = null; // profile info for the logged-in teacher
  let charts          = {};
  let classesData     = { maternelle: [], primaire: [] };

  // Debug helpers for student-branch matching
  const debugStudentBranchData = {
    uniqueBranches: new Set(),
    nonMatchSamples: [],
  };

  // NEW: Teacher management
  let allTeachers     = [];  // All teachers filtered from /users (role === "teacher")
  let filteredTeachers= [];  // Filtered teacher list for display
  let messageTeacherRecipients = []; // Teacher recipients used by messaging modal
  let notificationsListenerRef = null;
  let shownMessageRequestPopups = new Set();
  let isPublishingBulletin = false;
  let currentTerm = '1';
  let academicYear = '2025-2026';
  let termsConfig = [];
  let conversationsCache = [];
  let activeConversationId = '';
  let conversationListenerMap = {};
  let activitiesCache = [];
  let activityFilterType = 'all';
  let cotationState = { subject: '', month: '', type: 'TJ', className: '', period: 1, trimestre: '1', exerciseConfig: {}, entries: {}, dateColumns: [], extraPeriods: [] };

  const BULLETIN = {
    notes:{}, conduite:{}, application:null,
    commentaire:'', trimestre:'1', annee:'2025-2026', enseignant:''
  };

  /* ══════════════════════════════════════
    LOAD CLASSES DATA
  ══════════════════════════════════════ */
  async function loadClassesData() {
    try {
      const classesRef = db.ref('config/classes');
      const classesSnapshot = await classesRef.once('value');

      if (classesSnapshot.exists()) {
        const classes = classesSnapshot.val();
        classesData.maternelle = classes.maternelle || [];
        classesData.primaire = classes.primaire || [];
        console.log('Classes chargées depuis Firebase:', classesData);
      } else {
        // Valeurs par défaut si pas encore configuré dans Firebase
        classesData = {
          maternelle: [
            { id: '1A', name: '1ère A Maternelle', niveau: '1A' },
            { id: '1B', name: '1ère B Maternelle', niveau: '1B' },
            { id: '2', name: '2ème Maternelle', niveau: '2' },
            { id: '3', name: '3ème Maternelle', niveau: '3' }
          ],
          primaire: [
            { id: 'P1', name: 'Primaire - P1', niveau: 'P1' },
            { id: 'P2', name: 'Primaire - P2', niveau: 'P2' },
            { id: 'P3', name: 'Primaire - P3', niveau: 'P3' },
            { id: 'P4', name: 'Primaire - P4', niveau: 'P4' },
            { id: 'P5', name: 'Primaire - P5', niveau: 'P5' },
            { id: 'P6', name: 'Primaire - P6', niveau: 'P6' }
          ]
        };
        // Sauvegarder les valeurs par défaut dans Firebase
        await classesRef.set(classesData);
        console.log('Classes par défaut sauvegardées dans Firebase');
      }
    } catch (error) {
      console.error('Erreur lors du chargement des classes:', error);
      // Utiliser les valeurs par défaut en cas d'erreur
      classesData = {
        maternelle: [
          { id: '1A', name: '1ère A Maternelle', niveau: '1A' },
          { id: '1B', name: '1ère B Maternelle', niveau: '1B' },
          { id: '2', name: '2ème Maternelle', niveau: '2' },
          { id: '3', name: '3ème Maternelle', niveau: '3' }
        ],
        primaire: [
          { id: 'P1', name: 'Primaire - P1', niveau: 'P1' },
          { id: 'P2', name: 'Primaire - P2', niveau: 'P2' },
          { id: 'P3', name: 'Primaire - P3', niveau: 'P3' },
          { id: 'P4', name: 'Primaire - P4', niveau: 'P4' },
          { id: 'P5', name: 'Primaire - P5', niveau: 'P5' },
          { id: 'P6', name: 'Primaire - P6', niveau: 'P6' }
        ]
      };
    }
  }

  /* ══════════════════════════════════════
    POPULATE CLASS DROPDOWNS DYNAMICALLY
  ══════════════════════════════════════ */
  function populateClassDropdownsFromDb() {
    // Récupérer toutes les classes de Firebase
    const allClasses = [];

    // Ajouter les classes maternelle
    if (classesData.maternelle && Array.isArray(classesData.maternelle)) {
      classesData.maternelle.forEach(c => {
        allClasses.push({
          id: c.id || c.niveau || c.name,
          name: c.name || c.id || ''
        });
      });
    }

    // Ajouter les classes primaire
    if (classesData.primaire && Array.isArray(classesData.primaire)) {
      classesData.primaire.forEach(c => {
        allClasses.push({
          id: c.id || c.niveau || c.name,
          name: c.name || c.id || ''
        });
      });
    }

    // Remplir le dropdown "Ajouter élève"
    const newClassSelect = document.getElementById('newClass');
    if (newClassSelect) {
      newClassSelect.innerHTML = '';
      allClasses.forEach(cls => {
        const option = document.createElement('option');
        option.value = cls.id;
        option.textContent = cls.name || cls.id;
        newClassSelect.appendChild(option);
      });
      console.log('✅ Dropdown classe élève rempli avec', allClasses.length, 'classes');
    }

    // Remplir le dropdown "Nouvelle activité"
    const actClassSelect = document.getElementById('actClass');
    if (actClassSelect) {
      // Garder option "Toutes"
      actClassSelect.innerHTML = '<option value="">Toutes</option>';
      allClasses.forEach(cls => {
        const option = document.createElement('option');
        option.value = cls.id;
        option.textContent = cls.name || cls.id;
        actClassSelect.appendChild(option);
      });
      console.log('✅ Dropdown classe activité rempli avec', allClasses.length, 'classes');
    }
  }

  /* ══════════════════════════════════════
    CLASS NAME HELPER
  ══════════════════════════════════════ */
  function getClassName(classCode) {
    console.log("getClassName called with:", classCode);
    if (!classCode) {
      console.log("getClassName: no classCode provided, returning '—'");
      return '—';
    }
    const normalized = classCode.toString().trim();
    if (!normalized) {
      console.log("getClassName: normalized classCode is empty, returning '—'");
      return '—';
    }
    const lookup = normalized.toUpperCase();

    // Ensure classesData is an object with arrays
    const classesArray = Array.isArray(classesData)
      ? classesData
      : [
          ...(classesData?.maternelle || []),
          ...(classesData?.primaire || [])
        ];

    console.log("getClassName: searching in classesArray:", classesArray.length, "classes");

    const cls = classesArray.find(c => {
      const candidateId = (c.id || '').toString().trim().toUpperCase();
      const candidateName = (c.name || '').toString().trim().toUpperCase();
      const candidateLevel = (c.level || c.niveau || '').toString().trim().toUpperCase();
      return candidateId === lookup || candidateName === lookup || candidateLevel === lookup;
    });

    const result = cls ? cls.name : classCode;
    console.log("getClassName: result for", classCode, "->", result);
    return result;
  }

  /* ══════════════════════════════════════
    COMPUTE STUDENT DEGREE/LEVEL
  ══════════════════════════════════════ */
  function computeStudentDegree(classCode) {
    if (!classCode) return null;
    const normalized = classCode.toString().trim().toUpperCase();

    // Maternelle: N1→1, N2→2, N3→3
    if (normalized.startsWith('N')) {
      const level = normalized.substring(1, 2); // Get the digit after 'N'
      if (level === '1') return '1';
      if (level === '2') return '2';
      if (level === '3') return '3';
    }

    // Primary: P1→1, P2→2, ..., P6→6
    if (normalized.startsWith('P')) {
      const level = normalized.substring(1, 2); // Get the digit after 'P'
      if (['1', '2', '3', '4', '5', '6'].includes(level)) return level;
    }

    return null;
  }

  /* ══════════════════════════════════════
    GRADE HELPERS
  ══════════════════════════════════════ */
  function numToGrade(v) {
    if (v===null||v===undefined||v==='') return null;
    const n=parseFloat(v);
    if (isNaN(n)) return null;
    if (n>=70) return 'E';
    if (n>=60) return 'TB';
    if (n>=50) return 'B';
    return 'Effort';
  }

  function gradeColor(g) {
    if (!g) return 'gb-nd';
    if (g==='E')     return 'gb-e';
    if (g==='TB')    return 'gb-tb';
    if (g==='B')     return 'gb-b';
    if (g==='Effort')return 'gb-ef';
    return 'gb-nd';
  }

  /* Calculate Application grade automatically from all subjects' TJ/EX averages */
  function calculateApplicationGrade(notes) {
    if (!notes || Object.keys(notes).length === 0) return 'B';

    let totalScore = 0;
    let count = 0;

    Object.entries(notes).forEach(([subjectId, grades]) => {
      if (normalize(subjectId) === 'application') return; // Skip application itself
      if (grades && typeof grades === 'object') {
        const tj = parseFloat(grades.tj) || 0;
        const ex = parseFloat(grades.ex !== undefined ? grades.ex : grades.exam) || 0;
        if (tj > 0 || ex > 0) {
          totalScore += (tj + ex) / 2;
          count++;
        }
      }
    });

    if (count === 0) return 'B';
    const average = totalScore / count;

    // Convert average to grade
    if (average >= 70) return 'E';
    if (average >= 60) return 'TB';
    if (average >= 50) return 'B';
    return 'Effort';
  }

  function gradeToKindergartenSkill(grade) {
    if (!grade) return '';
    if (grade === 'E') return 'Excellents(E)';
    if (grade === 'TB') return 'Très Bien(TB)';
    if (grade === 'B') return 'Bien(B)';
    if (grade === 'Effort') return 'À améliorer';
    return grade;
  }

  function normalizeGradeCode(value) {
    const raw = (value || '').toString().trim().toUpperCase();
    if (raw === 'E') return 'E';
    if (raw === 'TB' || raw === 'TRES BIEN' || raw === 'TRÈS BIEN') return 'TB';
    if (raw === 'B' || raw === 'BIEN') return 'B';
    if (raw === 'EF' || raw === 'EFFORT' || raw === 'A AMELIORER' || raw === 'À AMÉLIORER') return 'Effort';
    const numeric = parseFloat(raw);
    if (!isNaN(numeric)) return numToGrade(numeric) || '';
    return '';
  }

  function convertSkillPointsToGrades(skills) {
    if (!skills || typeof skills !== 'object') return skills;

    const converted = {};
    Object.entries(skills).forEach(([subject, gradeData]) => {
      if (gradeData && typeof gradeData === 'object') {
        const convertedEntry = { ...gradeData };
        ['tj', 'ex'].forEach(key => {
          if (convertedEntry[key] !== undefined && convertedEntry[key] !== null && convertedEntry[key] !== '') {
            const parsed = parseFloat(convertedEntry[key]);
            if (!isNaN(parsed)) {
              convertedEntry[key] = numToGrade(parsed);
            }
          }
        });
        converted[subject] = convertedEntry;
      } else {
        const parsed = parseFloat(gradeData);
        converted[subject] = !isNaN(parsed) ? numToGrade(parsed) : gradeData;
      }
    });

    return converted;
  }

  function getSkillLevel(value) {
    const v = normalize(value);

    if (v === "excellent") return "Excellent";
    if (v === "tres bien" || v === "très bien") return "Très Bien";
    if (v === "bien") return "Bien";
    if (v === "en cours") return "En cours";
    if (v === "a ameliorer" || v === "à améliorer") return "À améliorer";

    return "Non défini";
  }

  function gradeBulletinClass(g) {
    if (!g) return 'bul-nd';
    if (g==='E')     return 'bul-e';
    if (g==='TB')    return 'bul-tb';
    if (g==='B')     return 'bul-b';
    if (g==='Effort')return 'bul-ef';
    return 'bul-nd';
  }

  /* ══════════════════════════════════════
    UTILS
  ══════════════════════════════════════ */
  function ini(name) {
    return (name||'').split(' ').map(n=>n[0]).filter(Boolean).join('').slice(0,2).toUpperCase()||'??';
  }

  function toast(msg, type='info') {
    const w = document.getElementById('toastWrap');
    const icons = { ok:'fa-check-circle', err:'fa-exclamation-circle', warn:'fa-exclamation-triangle', info:'fa-info-circle' };
    const colors = { ok:'#22c55e', err:'#f87171', warn:'#fb923c', info:'#60a5fa' };
    const d = document.createElement('div');
    d.className = `toast-item`;
    d.innerHTML = `<i class="fas ${icons[type]||'fa-info-circle'}" style="color:${colors[type]};flex-shrink:0;"></i><span>${msg}</span>`;
    w.appendChild(d);
    setTimeout(()=>d.remove(), 3500);
  }

  function enablePdfExportSizing(container) {
    if (!container) return;
    container.classList.add('pdf-export-mode');
  }

  function disablePdfExportSizing(container) {
    if (!container) return;
    container.classList.remove('pdf-export-mode');
  }

  function openModal(id)  { document.getElementById(id).classList.add('open'); }
  function closeModal(id) { document.getElementById(id).classList.remove('open'); }

  function dchart(k) { if(charts[k]) { charts[k].destroy(); delete charts[k]; } }

  function shouldBlockDuplicatePublish() {
    const el = document.getElementById('preventDuplicatePublish');
    // Default safety ON if option is not rendered yet.
    return !el || !!el.checked;
  }

  async function upsertPublishedReport(reportPayload, bulletinId, reportType) {
    const snapshot = await db.ref('reports').orderByChild('bulletinId').equalTo(bulletinId).once('value');
    let targetKey = null;

    if (snapshot.exists()) {
      snapshot.forEach(child => {
        const existing = child.val() || {};
        if (!targetKey && existing.reportType === reportType) {
          targetKey = child.key;
        }
      });
    }

    if (targetKey) {
      await db.ref(`reports/${targetKey}`).set(reportPayload);
      return targetKey;
    }

    const newRef = await db.ref('reports').push(reportPayload);
    return newRef.key;
  }


  // ===== INVITATION ENSEIGNANT =====
  let teacherInviteToken = '';
  let teacherInviteData = null;

  function getTeacherInviteToken() {
    try { return new URLSearchParams(window.location.search).get('invite') || ''; } catch(e) { return ''; }
  }
  function escapeInviteHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]; });
  }
  async function loadTeacherInvite() {
    teacherInviteToken = getTeacherInviteToken();
    if (!teacherInviteToken) return null;
    try {
      const snap = await db.ref('accountInvites/' + teacherInviteToken).once('value');
      if (!snap.exists()) throw new Error('Lien invalide ou supprimé.');
      const data = snap.val() || {};
      if (data.type !== 'teacher') throw new Error("Ce lien n'est pas une invitation enseignant.");
      if (data.used) throw new Error('Ce lien a déjà été utilisé.');
      if (Number(data.expiresAt) <= Date.now()) throw new Error("Ce lien a expiré. Demandez une nouvelle invitation.");
      teacherInviteData = data;
      return data;
    } catch(e) {
      teacherInviteData = null;
      showTeacherInviteError(e.message || 'Invitation indisponible.');
      return null;
    }
  }
  function showTeacherInviteError(message) {
    document.getElementById('teacherInviteOverlay')?.remove();
    const o=document.createElement('div'); o.id='teacherInviteOverlay';
    o.style.cssText='position:fixed;inset:0;z-index:99999;background:linear-gradient(135deg,#0f3d72,#1a5ca8);display:flex;align-items:center;justify-content:center;padding:20px;';
    o.innerHTML='<div style="background:#fff;border-radius:20px;max-width:520px;width:100%;padding:32px;text-align:center;"><h2 style="color:#0f3d72;">Lien indisponible</h2><p style="color:#64748b;line-height:1.6;">'+escapeInviteHtml(message)+'</p><a href="Auth.html" style="display:inline-flex;background:#1a5ca8;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:800;">Retour</a></div>';
    document.body.appendChild(o);
  }
  async function showTeacherInviteForm(data) {
    const main=document.getElementById('mainWrap'); if(main) main.style.display='none';
    document.getElementById('teacherInviteOverlay')?.remove();
    const o=document.createElement('div'); o.id='teacherInviteOverlay';
    o.style.cssText='position:fixed;inset:0;z-index:99999;background:linear-gradient(135deg,#0f3d72,#1a5ca8);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto;';
    o.innerHTML='<div style="background:#fff;border-radius:20px;max-width:620px;width:100%;padding:30px;"><h2 style="color:#0f3d72;">Eden Family School — Création de compte Enseignant</h2><div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:14px;margin-bottom:18px;color:#475569;">Nom : <strong>'+escapeInviteHtml(data.name)+'</strong><br>Email : <strong>'+escapeInviteHtml(data.email)+'</strong><br>Branche : <strong>'+escapeInviteHtml(data.branche)+'</strong> • Classe : <strong>'+escapeInviteHtml(data.classe)+'</strong><div id="teacherInviteCountdown" style="margin-top:8px;font-weight:900;color:#b45309;"></div></div><form id="teacherInviteForm" style="display:grid;gap:13px;"><input class="f-input" value="'+escapeInviteHtml(data.name)+'" readonly><input class="f-input" value="'+escapeInviteHtml(data.email)+'" readonly><input class="f-input" id="inviteAccountPassword" type="password" minlength="6" autocomplete="new-password" required placeholder="Créer un mot de passe"><input class="f-input" id="inviteAccountConfirm" type="password" minlength="6" autocomplete="new-password" required placeholder="Confirmer le mot de passe"><div id="teacherInviteMessage" style="display:none;padding:10px;border-radius:9px;font-weight:700;"></div><button type="submit" id="teacherInviteSubmit" class="btn btn-blue" style="width:100%;justify-content:center;padding:13px;">Créer mon compte</button></form></div>';
    document.body.appendChild(o);
    function countdown(){const el=document.getElementById('teacherInviteCountdown');if(!el)return;const left=Math.max(0,Number(teacherInviteData.expiresAt)-Date.now());if(!left){el.textContent="⛔ Le lien vient d'expirer.";const b=document.getElementById('teacherInviteSubmit');if(b)b.disabled=true;}else el.textContent='⏱️ Temps restant : '+Math.floor(left/60000)+' min '+String(Math.floor((left%60000)/1000)).padStart(2,'0')+' s';}
    countdown(); window.__teacherInviteTimer=setInterval(countdown,1000);
    document.getElementById('teacherInviteForm')?.addEventListener('submit',submitTeacherInviteAccount);
  }
  async function submitTeacherInviteAccount(e) {
    e.preventDefault();
    const password=document.getElementById('inviteAccountPassword')?.value||'', confirm=document.getElementById('inviteAccountConfirm')?.value||'', submit=document.getElementById('teacherInviteSubmit');
    if(!teacherInviteData || teacherInviteData.used || Number(teacherInviteData.expiresAt)<=Date.now()){showTeacherInviteMessage('Le lien est expiré ou déjà utilisé.',false);return;}
    if(password.length<6){showTeacherInviteMessage('Le mot de passe doit contenir au moins 6 caractères.',false);return;}
    if(password!==confirm){showTeacherInviteMessage('Les deux mots de passe ne correspondent pas.',false);return;}
    if(submit){submit.disabled=true;submit.textContent='Création en cours…';}
    try {
      const response=await fetch('/api/account-invite-create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:teacherInviteToken,password:password})});
      const result=await response.json().catch(function(){return {};});
      if(!response.ok || !result.success) throw new Error(result.error || 'Impossible de créer le compte.');
      showTeacherInviteMessage('Compte créé avec succès. Ouverture du portail Enseignants…',true);
      if(submit) submit.textContent='Compte créé';
      clearInterval(window.__teacherInviteTimer);
      try {
        await auth.signInWithEmailAndPassword(teacherInviteData.email, password);
        setTimeout(function(){ window.location.href='teacher_clean.html'; }, 700);
      } catch(loginError) {
        setTimeout(function(){ window.location.href='Auth.html'; }, 1500);
      }
    } catch(error) {
      showTeacherInviteMessage(error.message || 'Impossible de créer le compte.',false);
      if(submit){submit.disabled=false;submit.textContent='Créer mon compte';}
    }
  }
  function showTeacherInviteMessage(message,success){const box=document.getElementById('teacherInviteMessage');if(!box)return;box.style.display='block';box.style.background=success?'#dcfce7':'#fee2e2';box.style.color=success?'#166534':'#991b1b';box.textContent=message;}


  /* ══════════════════════════════════════
    AUTH
  ══════════════════════════════════════ */
  auth.onAuthStateChanged(async user => {
    if (getTeacherInviteToken()) {
      if (!document.getElementById('teacherInviteOverlay')) {
        const invite = await loadTeacherInvite();
        if (invite) await showTeacherInviteForm(invite);
      }
      return;
    }
    let sessionUser = null;
    const rawSession = sessionStorage.getItem('eden_user_data');

    if (rawSession) {
      try {
        sessionUser = JSON.parse(rawSession);
      } catch (e) {
        console.warn('Invalid eden_user_data session payload:', e);
        sessionStorage.removeItem('eden_user_data');
      }
    }

    const email = (user && user.email) || (sessionUser && sessionUser.email) || '';
    const uid = (user && user.uid) || (sessionUser && sessionUser.uid) || null;

    currentUser = user || sessionUser || null;

    if (email || uid) {
      await loadUserProfile({ uid, email });
    } else {
      currentTeacher = null;
    }

    syncAccountCredentialInputs();

    // Toujours initialiser le dashboard (sinon page vide si session absente)
    await initDashboard();
    // Don't redirect - let user work in demo mode
    checkTeacherPortalUpdate();
  });

  async function loadUserProfile({ uid, email }) {
    try {
      let teacherData = null;
      let userData = null;
      let teacherId = uid || null;

      if (uid) {
        const teacherSnap = await db.ref(`teachers/${uid}`).once('value');
        if (teacherSnap && teacherSnap.exists()) teacherData = teacherSnap.val();

        const userSnap = await db.ref(`users/${uid}`).once('value');
        if (userSnap && userSnap.exists()) userData = userSnap.val();
      }

      if (!teacherData && email) {
        const teacherByEmailSnap = await db.ref('teachers').orderByChild('email').equalTo(email).once('value');
        if (teacherByEmailSnap && teacherByEmailSnap.exists()) {
          teacherByEmailSnap.forEach(child => {
            if (!teacherData) {
              teacherData = child.val();
              teacherId = child.key;
            }
          });
        }
      }

      if (!userData && email) {
        const userByEmailSnap = await db.ref('users').orderByChild('email').equalTo(email).once('value');
        if (userByEmailSnap && userByEmailSnap.exists()) {
          userByEmailSnap.forEach(child => {
            if (!userData) {
              userData = child.val();
              if (!teacherId) teacherId = child.key;
            }
          });
        }
      }

      if (teacherData || userData) {
        // Keep teacher record as source of truth for pedagogic assignments (classes/branch)
        const d = {
          ...(userData || {}),
          ...(teacherData || {})
        };
        console.log('🔎 loadUserProfile teacherData raw:', teacherData || null);
        console.log('🔎 loadUserProfile userData raw:', userData || null);
        if (!teacherId) teacherId = uid || (d && (d.uid || d.id)) || null;

        if (d) {
          const normalizedClasses = getTeacherClasses(d);
          currentTeacher = {
            id: teacherId,
            uid: teacherId,
            ...d,
            // Defensive defaults for Firebase missing fields
            branch: (d.branch || d.branchName || d.schoolBranch || '').toString().trim(),
            classes: normalizedClasses,
            class: normalizedClasses[0] || (d.class || d.classe || '').toString().trim(),
          };

          console.log('✅ loadUserProfile currentTeacher normalized:', {
            id: currentTeacher.id,
            uid: currentTeacher.uid,
            branch: currentTeacher.branch,
            classes: currentTeacher.classes,
            class: currentTeacher.class,
          });

          const resolvedEmail = d.email || email || (auth.currentUser && auth.currentUser.email) || '';
          const fullName = `${d.firstName||''} ${d.lastName||''}`.trim() || d.name || resolvedEmail || '';
          const sbAvaEl = document.getElementById('sbAva');
          if (sbAvaEl) sbAvaEl.textContent = ini(fullName);

          const sbNameEl = document.getElementById('sbName');
          if (sbNameEl) sbNameEl.textContent = fullName;

          const tbAvaEl = document.getElementById('tbAva');
          if (tbAvaEl) tbAvaEl.textContent = ini(fullName);

          const tbNameEl = document.getElementById('tbName');
          if (tbNameEl) tbNameEl.textContent = fullName.split(' ')[0];

          const umNameEl = document.getElementById('umName');
          if (umNameEl) umNameEl.textContent = fullName;

          const umRoleEl = document.getElementById('umRole');
          if (umRoleEl) umRoleEl.textContent = 'Enseignant';

          const profileNameEl = document.getElementById('profileName');
          if (profileNameEl) {
            profileNameEl.textContent = fullName;
            const profileEmailEl = document.getElementById('profileEmail');
            if (profileEmailEl) profileEmailEl.textContent = resolvedEmail;

            const profileRoleEl = document.getElementById('profileRole');
            if (profileRoleEl) profileRoleEl.textContent = 'Enseignant';

            const profileClassesEl = document.getElementById('profileClasses');
            if (profileClassesEl) {
              const profileClasses = getTeacherClasses(currentTeacher).join(', ') || '—';
              profileClassesEl.textContent = `Classes assignées: ${profileClasses}`;
            }
          }

          return;
        }
      }

      // Fallback when no teacher doc
      currentTeacher = null;
      const name = email ? email.split('@')[0] : 'Utilisateur';
      const sbAvaEl = document.getElementById('sbAva');
      if (sbAvaEl) sbAvaEl.textContent = ini(name);

      const sbNameEl = document.getElementById('sbName');
      if (sbNameEl) sbNameEl.textContent = name;

      const tbAvaEl = document.getElementById('tbAva');
      if (tbAvaEl) tbAvaEl.textContent = ini(name);

      const tbNameEl = document.getElementById('tbName');
      if (tbNameEl) tbNameEl.textContent = name;

      const profileNameEl = document.getElementById('profileName');
      if (profileNameEl) {
        profileNameEl.textContent = name;
        const profileEmailEl = document.getElementById('profileEmail');
        if (profileEmailEl) profileEmailEl.textContent = email || '—';

        const profileRoleEl = document.getElementById('profileRole');
        if (profileRoleEl) profileRoleEl.textContent = 'Enseignant';

        const profileClassesEl = document.getElementById('profileClasses');
        if (profileClassesEl) profileClassesEl.textContent = 'Classes assignées: —';
      }

    } catch(e) {
      console.warn('Profile load error:', e);
      currentTeacher = null;
    }
  }

  function getTeacherClasses(teacherData) {
    console.log('🔍 getTeacherClasses input:', teacherData || null);

    if (!teacherData || typeof teacherData !== 'object') {
      console.warn('⚠️ getTeacherClasses: teacherData undefined/invalid, returning []');
      return [];
    }

    const rawClasses = teacherData.classes;
    let classes = [];

    if (Array.isArray(rawClasses)) {
      classes = rawClasses
        .map(v => (v || '').toString().trim())
        .filter(Boolean);
    } else if (typeof rawClasses === 'string') {
      classes = rawClasses
        .split(',')
        .map(v => v.toString().trim())
        .filter(Boolean);
      if (!classes.length && rawClasses.trim()) {
        classes = [rawClasses.trim()];
      }
    } else if (teacherData.class || teacherData.classe) {
      classes = [(teacherData.class || teacherData.classe || '').toString().trim()].filter(Boolean);
    }

    console.log('✅ getTeacherClasses result:', classes);
    return classes;
  }

  function getTeacherClassFilter() {
    if (!currentTeacher) return [];

    const branchName = currentTeacher.branch || currentTeacher.schoolBranch || currentTeacher.branchName || '';
    const baseClasses = getTeacherClasses(currentTeacher);
    console.log('🔎 getTeacherClassFilter baseClasses:', baseClasses);

    return baseClasses
      .map(c => getClassBranchKey(c, branchName))
      .filter(c => c);
  }

  function getTeacherBranchClassFilter() {
    if (!currentTeacher) return null;
    const loggedInTeacherId = (auth.currentUser && auth.currentUser.uid)
      || currentTeacher.uid
      || currentTeacher.id
      || null;
    const branch = normalizeBranchForMatch(currentTeacher.branch || currentTeacher.branche || currentTeacher.schoolBranch || currentTeacher.branchName || '');
    const classValue = getTeacherClassFilter();
    return { loggedInTeacherId, branch: branch || null, class: classValue || null };
  }

  async function getAccessibleStudents(students) {
    if (!Array.isArray(students)) students = [];

    // ── Charger currentTeacher si absent ─────────────────────────────────
    if (!currentTeacher) {
      const uid = auth.currentUser?.uid;
      if (!uid) {
        console.warn('⚠️ Aucun UID Firebase disponible — utilisation des élèves bruts sans filtrage enseignant');
        return students;
      }
      try {
        // Chercher d'abord dans /users (new structure)
        let snap = await db.ref(`users/${uid}`).once('value');
        if (!snap.exists()) {
          // Fallback /teachers (old structure)
          snap = await db.ref(`teachers/${uid}`).once('value');
        }
        if (snap.exists()) {
          const rawTeacher = snap.val() || {};
          const normalizedClasses = getTeacherClasses(rawTeacher);
          currentTeacher = {
            uid,
            id: rawTeacher.id || uid,
            ...rawTeacher,
            branch: (rawTeacher.branch || rawTeacher.branchName || rawTeacher.schoolBranch || '').toString().trim(),
            classes: normalizedClasses,
            class: normalizedClasses[0] || (rawTeacher.class || rawTeacher.classe || '').toString().trim(),
          };
          console.log('✅ currentTeacher chargé (normalisé):', currentTeacher);
        } else {
          console.error(`❌ Aucun profil enseignant trouvé pour l'UID: ${uid}`);
          return [];
        }
      } catch (e) {
        console.error('❌ Erreur chargement profil enseignant:', e);
        return [];
      }
    }

    // Debug
    debugStudentBranchData.uniqueBranches.clear();
    debugStudentBranchData.nonMatchSamples = [];

    const teacherClasses = getTeacherClasses(currentTeacher);
    const teacherClassesNormalized = teacherClasses.map(c => normalizeClass(c)).filter(Boolean);
    const teacherBranchNormalized = normalizeBranchValue(
      currentTeacher?.branch || currentTeacher?.branche || currentTeacher?.schoolBranch || currentTeacher?.branchName || ''
    );

    console.log('🔎 getAccessibleStudents teacherData:', currentTeacher || null);
    console.log('🔎 getAccessibleStudents teacherBranch (normalized):', teacherBranchNormalized);
    console.log('🔎 getAccessibleStudents teacherClasses raw:', teacherClasses);
    console.log('🔎 getAccessibleStudents teacherClasses normalized:', teacherClassesNormalized);

    if (!teacherClassesNormalized.length) {
      console.warn('⚠️ getAccessibleStudents: teacherClasses vide/invalid -> aucun élève accessible');
      return [];
    }

    let result = students.filter(s => isStudentMatch(s, currentTeacher, teacherClassesNormalized));

    // Fallback for Firebase edge-cases where branch is missing on some student records.
    if (!result.length) {
      console.warn('⚠️ getAccessibleStudents: aucun résultat, fallback activé (classe seulement)');
      result = students.filter(s => {
        const cls = (s.classes || s.classe || '').toString().trim();
        return areClassesCompatible(cls, teacherClassesNormalized);
      });
      console.log('🔁 Fallback result count:', result.length);
    }

    console.log('🔍 Total students checked:', students.length);
    console.log('✅ Filtered students:', result.length);
    console.log('🧾 Unique branches in data:',
      Array.from(debugStudentBranchData.uniqueBranches));
    console.log('🧾 Non-match samples:',
      debugStudentBranchData.nonMatchSamples);

    if (result.length === 0) {
      console.warn(
        'Aucun élève trouvé. Profil enseignant:',
        JSON.stringify({
          uid: currentTeacher.uid || currentTeacher.id,
          branch: currentTeacher.branch || currentTeacher.branche || currentTeacher.schoolBranch,
          classes: teacherClassesNormalized,
        })
      );
    }

    return result;
  }

  function isStudentMatch(student, teacher, teacherClassesOverride = null, options = {}) {
    if (!student || !teacher) return false;
    const allowMissingBranchFallback = !!options.allowMissingBranchFallback;

    // ── 1. Extraire les valeurs brutes ───────────────────────────────────
    const studentBranchRaw = student.branch || student.branche
      || student.schoolBranch || student.branchName
      || student.location || '';
    const studentClassRaw  = student.class || student.classes || student.classe || '';

    const teacherBranchRaw = teacher.branch || teacher.branche
      || teacher.schoolBranch || teacher.branchName || '';

    const rawTeacherClasses = Array.isArray(teacherClassesOverride)
      ? teacherClassesOverride
      : getTeacherClasses(teacher);

    // ── 2. Normaliser ────────────────────────────────────────────────────
    const studentBranch = normalizeBranchForMatch(studentBranchRaw
      || getBranchFromClassSuffix(studentClassRaw));
    const teacherBranch = normalizeBranchForMatch(teacherBranchRaw
      || getBranchFromClassSuffix(rawTeacherClasses[0] || ''));
    const studentClassNormalized = normalizeClass(studentClassRaw);
    const teacherClassesNormalized = rawTeacherClasses
      .map(c => normalizeClass(c))
      .filter(Boolean);
    const studentClassBase = normalizeClass((studentClassRaw || '').toString().split('_')[0]);
    const teacherClassBases = rawTeacherClasses
      .map(c => normalizeClass((c || '').toString().split('_')[0]))
      .filter(Boolean);

    // Collecter les branches uniques pour le debug
    if (studentBranchRaw) debugStudentBranchData.uniqueBranches.add(studentBranchRaw);

    // ── 3. BRANCH MATCH ──────────────────────────────────────────────────
    let branchMatch = false;
    if (!teacherBranch) {
      // Teacher has no branch configured → accept all
      branchMatch = true;
    } else if (!studentBranchRaw) {
      // Student has no branch field in Firebase → accept, rely on class filter
      branchMatch = true;
    } else {
      branchMatch = studentBranch === teacherBranch;
    }

    // ── 4. CLASS MATCH ───────────────────────────────────────────────────
    // Use areClassesCompatible instead of simple normalization to handle branch suffixes (e.g., N1A_KA)
    const classMatch = areClassesCompatible(studentClassRaw, rawTeacherClasses);

    // ── 5. TEACHER-ID MATCH (prioritaire si assigne explicitement) ───────
    const teacherIds = [
      auth.currentUser?.uid,
      teacher.uid,
      teacher.id,
      teacher.email,
      teacher.name,
      `${teacher.firstName || ''} ${teacher.lastName || ''}`.trim(),
    ].map(v => (v || '').toString().trim().toLowerCase()).filter(Boolean);

    const studentTeacherIds = [
      student.teacherId,
      student.teacher,
      student.assignedTeacher,
      student.assignedTeacherId,
      student.teacherUid,
      student.teacherUID,
    ].map(v => (v || '').toString().trim().toLowerCase()).filter(Boolean);

    const teacherIdMatch = studentTeacherIds.some(id => teacherIds.includes(id));

    // ── 6. LOGIQUE FINALE ────────────────────────────────────────────────
    //  Si un eleve est explicitement assigne a cet enseignant, on l'affiche.
    //  Sinon, on applique le filtre branche/classe.
    const teacherHasClasses = teacherClassesNormalized.length > 0;

    const reasons = [];
    if (!teacherHasClasses) reasons.push('teacherClasses vide');
    if (!studentClassNormalized) reasons.push('classe élève vide');
    if (!classMatch) reasons.push('classe non incluse dans teacherClasses');
    if (!branchMatch) reasons.push('branche non compatible (normalisée)');
    if (studentTeacherIds.length > 0 && !teacherIdMatch) reasons.push('teacherId explicite différent');

    let finalMatch;
    // Requirement: only students whose class is included in teacherClasses.
    // If a student is explicitly assigned to another teacher, reject.
    finalMatch = teacherHasClasses && classMatch && branchMatch && (teacherIdMatch || studentTeacherIds.length === 0);

    console.log('👨‍🏫 Student match debug:', {
      studentName: student.name || `${student.firstName || ''} ${student.lastName || ''}`.trim() || '—',
      teacherBranchRaw,
      teacherBranchNormalized: teacherBranch,
      teacherClassesRaw: rawTeacherClasses,
      teacherClassesNormalized,
      studentBranchRaw,
      studentBranchNormalized: studentBranch,
      studentClassRaw,
      studentClassNormalized,
      studentClassBase,
      classMatch,
      matchClass: classMatch,
      branchMatch,
      matchBranch: branchMatch,
      teacherIdMatch,
      finalMatch,
      allowMissingBranchFallback,
      reason: finalMatch ? 'match' : reasons.join(' | ')
    });

    // Debug (premiers non-matches)
    if (!finalMatch && debugStudentBranchData.nonMatchSamples.length < 5) {
      debugStudentBranchData.nonMatchSamples.push({
        studentName: student.name || '—',
        studentBranchRaw,
        studentBranch,
        teacherBranchRaw,
        teacherBranch,
        studentClass: studentClassRaw,
        studentClassNormalized,
        teacherClasses: teacherClassesNormalized,
        branchMatch,
        classMatch,
        reason: reasons.join(' | ')
      });
    }

    return finalMatch;
  }

  function getAccessibleBulletins(bulletins) {
    if (!currentTeacher) return [];
    if (!Array.isArray(bulletins)) bulletins = [];

    // Extract teacher properties
    const loggedInTeacherId = currentTeacher.uid || currentTeacher.id || '';
    const teacherBranch = normalizeBranchForMatch(currentTeacher.branch || currentTeacher.branche || currentTeacher.schoolBranch || currentTeacher.branchName || '');

    const rawTeacherClasses = getTeacherClasses(currentTeacher);

    if (!rawTeacherClasses.length) {
      console.warn('⚠️ getAccessibleBulletins: teacherClasses vide/invalid -> aucun bulletin accessible');
      console.log('📄 Bulletins total:', bulletins.length, 'Filtered:', 0);
      return [];
    }

    const teacherClassBases = rawTeacherClasses
      .map(c => (c || '').toString().trim().split('_')[0].toUpperCase())
      .filter(c => c);

    console.log("Teacher classes raw:", rawTeacherClasses);
    console.log("Teacher classes extracted:", teacherClassBases);
    console.log("Looking for bulletins with class:", teacherClassBases);

    const filtered = bulletins.filter(b => {
      // Step 1 - Extract bulletin class base
      const bulletinClassBase = (b.class || b.classes || b.classe || '')
        .toString().trim().split('_')[0].toUpperCase();

      // Step 2 - Extract bulletin branch from class suffix
      const bulletinSuffix = (b.class || b.classes || b.classe || '')
        .toString().trim().split('_')[1] || '';
      const bulletinBranchFromClass = bulletinSuffix === 'KI' ? 'kimisagara'
        : bulletinSuffix === 'KA' ? 'kacyiru'
        : bulletinSuffix === 'GI' ? 'gisozi'
        : '';

      // Step 3 - Match condition
      const normalizedBulletinBranch = normalizeBranchForMatch(b.branch || b.branche || b.branchName || bulletinBranchFromClass);
      const normalizedTeacherBranch = normalizeBranchForMatch(teacherBranch);
      const normalizedBulletinClass = (b.class || b.classes || b.classe || '').toString().toLowerCase().trim();
      const classMatch = areClassesCompatible(normalizedBulletinClass, teacherClassBases);
      const branchMatch = areBranchesCompatible(normalizedBulletinBranch, normalizedTeacherBranch);
      const teacherMatch = doesBulletinBelongToTeacher(b, currentTeacher);

      const finalMatch = branchMatch && classMatch && teacherMatch;

      console.log("Bulletin filtering:", {
        bulletinClass: b.class || b.classes || b.classe,
        bulletinClassBase,
        bulletinSuffix,
        bulletinBranchFromClass,
        teacherBranch,
        classMatch,
        branchMatch,
        teacherMatch,
        finalMatch,
        reason: finalMatch ? 'match' : [
          !classMatch ? 'classe non incluse dans teacherClasses' : '',
          !branchMatch ? 'branche non compatible' : '',
          !teacherMatch ? 'enseignant non correspondant' : ''
        ].filter(Boolean).join(' | ')
      });

      return finalMatch;
    });

    console.log('📄 Bulletin debug summary:', {
      totalBulletins: bulletins.length,
      teacherClasses: rawTeacherClasses,
      teacherBranch,
      filteredBulletins: filtered.length
    });
    console.log(`📄 Bulletins filtered: ${filtered.length} / ${bulletins.length}`);
    return filtered;
  }

  function logout() {
    if (confirm('Déconnecter ?')) {
      auth.signOut().then(() => {
        sessionStorage.clear();
        toast('Déconnexion réussie', 'ok');
        setTimeout(() => window.location.href='./Auth.html', 1000);
      }).catch(e => {
        sessionStorage.clear();
        window.location.href='./Auth.html';
      });
    }
  }

  /* ══════════════════════════════════════
    NAVIGATION
  ══════════════════════════════════════ */
  const PAGE_INFO = {
    dashboard:   { ttl:'Tableau de bord',        sub:'Bienvenue sur le portail Eden Family School' },
    students:    { ttl:'Mes élèves',      sub:'Élèves assignés à moi' },
    attendance:  { ttl:'Feuille de présence',     sub:'Pointage journalier des élèves' },
    activities:  { ttl:'Activités & Devoirs',     sub:'Planification scolaire' },
    messages:    { ttl:'Messagerie',              sub:'Communication avec les parents' },
    bulletins:   { ttl:'Créer un bulletin',       sub:'Choisissez le type de bulletin' },
    performance: { ttl:'Performance',             sub:'Statistiques par matière et classe' },
    history:     { ttl:'Historique bulletins',    sub:'Bulletins générés et sauvegardés' },
    profile:     { ttl:'Mon profil',              sub:'Informations personnelles' },
    settings:    { ttl:'Paramètres du compte',    sub:'Sécurité, notifications et préférences' },
  };

  function navTo(pageId) {
    document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
    document.querySelectorAll('.sb-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.bnav-btn').forEach(b=>b.classList.remove('active'));

    const page = document.getElementById('page-'+pageId);
    if (page) page.classList.add('active');

    document.querySelectorAll('.sb-btn').forEach(b => {
      if (b.getAttribute('onclick') && b.getAttribute('onclick').includes(`'${pageId}'`)) b.classList.add('active');
    });

    const bnavBtn = document.getElementById('bnav-'+pageId);
    if (bnavBtn) bnavBtn.classList.add('active');

    const info = PAGE_INFO[pageId] || { ttl:pageId, sub:'' };
    const tbTitleEl = document.getElementById('tbTitle');
    if (tbTitleEl) tbTitleEl.textContent = info.ttl;

    const tbSubEl = document.getElementById('tbSub');
    if (tbSubEl) tbSubEl.textContent = info.sub;

    if (pageId==='dashboard')   initDashboard();
    if (pageId==='myclass')     initMyClass();
    if (pageId==='students')    initStudents();
    if (pageId==='attendance')  initAttendance();
    if (pageId==='activities')  initActivities();
    if (pageId==='messages')    initMessages();
    if (pageId==='bulletins')   initBulletinForm();
    if (pageId==='performance') updatePerfCharts();
    if (pageId==='history')     loadBulletinHistory();
    if (pageId==='settings')     syncAccountCredentialInputs();

    closeUserMenu();
    closeSidebar();
    window.scrollTo({ top:0, behavior:'smooth' });
  }

  /* ══════════════════════════════════════
    SIDEBAR MOBILE
  ══════════════════════════════════════ */
  function updateBulletinPreviewScale() {
    const printArea = document.getElementById('printArea');
    if (!printArea) return;
    const availW = Math.max(280, window.innerWidth - 24);
    const bulletinW = 794; // 210mm ~= 794px at 96dpi
    const scale = Math.min(1, availW / bulletinW);
    document.documentElement.style.setProperty('--bulletin-scale', scale.toFixed(3));

    const bulletinH = 1123; // 297mm ~= 1123px
    printArea.style.marginBottom = `${(bulletinH * scale) - bulletinH}px`;
  }

  function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sbOverlay');
    if (!sidebar) return;
    sidebar.classList.toggle('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', sidebar.classList.contains('open') ? 'true' : 'false');
    if (overlay) overlay.classList.toggle('open');
  }

  function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sbOverlay');
    if (sidebar) sidebar.classList.remove('open');
    const menuButton = document.querySelector('.mobile-school-menu');
    if (menuButton) menuButton.setAttribute('aria-expanded', 'false');
    if (overlay) overlay.classList.remove('open');
  }

  /* ══════════════════════════════════════
    USER MENU
  ══════════════════════════════════════ */
  function toggleUserMenu() {
    document.getElementById('userMenu').classList.toggle('open');
  }

  function closeUserMenu() {
    document.getElementById('userMenu').classList.remove('open');
  }

  document.addEventListener('click', e => {
    const um = document.getElementById('userMenu');
    if (!e.target.closest('.topbar-user-btn') && !e.target.closest('.user-menu')) closeUserMenu();

    const sidebar = document.getElementById('sidebar');
    const hamburger = document.querySelector('.hamburger');
    const mobileMenuButton = document.querySelector('.mobile-school-menu');
    if (
      sidebar &&
      sidebar.classList.contains('open') &&
      !sidebar.contains(e.target) &&
      !hamburger?.contains(e.target) &&
      !mobileMenuButton?.contains(e.target)
    ) {
      closeSidebar();
    }
  });

  document.addEventListener('touchstart', function(e) {
    const userMenu = document.getElementById('userMenu');
    const notifPanel = document.getElementById('notificationPanel');
    if (userMenu?.classList.contains('open') && !userMenu.contains(e.target) && !e.target.closest('.topbar-user-btn')) {
      userMenu.classList.remove('open');
    }
    if (notifPanel?.classList.contains('open') && !notifPanel.contains(e.target)) {
      notifPanel.classList.remove('open');
    }
  }, { passive: true });

  /* ══════════════════════════════════════
    MY CLASSES SUBMENU
  ══════════════════════════════════════ */
  function toggleMyClassesSubmenu() {
    document.getElementById('myClassesSubmenu').classList.toggle('open');
  }

  /* ══════════════════════════════════════
    CLASS FILTER
  ══════════════════════════════════════ */
  function onClassChange() {
    const cls = document.getElementById('gClass').value;
    if (cls && document.getElementById('stuClassFilter')) {
      document.getElementById('stuClassFilter').value = cls;
      filterStudents();
    }
  }

  /* ══════════════════════════════════════
    MY CLASSE PAGE
  ══════════════════════════════════════ */
  let myClassStudents = [];
  let filteredMyClassStudents = [];

  async function initMyClass() {
    document.getElementById('myClassLoad').style.display = 'flex';
    document.getElementById('myClassTable').innerHTML = '';

    try {
      // Get teacher's assigned class(es)
      const classes = getTeacherClassFilter();
      if (!classes || !classes.length) {
        const myClassLoadEl = document.getElementById('myClassLoad');
        if (myClassLoadEl) myClassLoadEl.style.display = 'none';

        const myClassInfoEl = document.getElementById('myClassInfo');
        if (myClassInfoEl) myClassInfoEl.textContent = 'Aucune classe assignée';

        const myClassCountEl = document.getElementById('myClassCount');
        if (myClassCountEl) myClassCountEl.textContent = '0';

        const myClassTableEl = document.getElementById('myClassTable');
        if (myClassTableEl) myClassTableEl.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--txt-lt);">Veuillez configurer une classe assignée</td></tr>';
        return;
      }

      const primaryClass = classes[0]; // Take the first assigned class

      // Fetch students from database
      const snap = await db.ref('students').once('value');
      const loadedStudents = [];
      if (snap.exists()) {
        snap.forEach(child => {
          const s = child.val();
          s._id = child.key;
          loadedStudents.push(s);
        });
      }

      // Filter students - use accessible students function
      myClassStudents = await getAccessibleStudents(loadedStudents);

      console.log(`✅ My Class Students loaded: ${myClassStudents.length}`);

    } catch(e) {
      console.error('Error loading students:', e);
      toast('Erreur de chargement Firebase', 'err');
      myClassStudents = [];
    }

    document.getElementById('myClassLoad').style.display = 'none';
    const myClassInfoEl = document.getElementById('myClassInfo');
    const classes = getTeacherClassFilter();
    if (myClassInfoEl && classes && classes.length) myClassInfoEl.textContent = classes[0];

    filteredMyClassStudents = [...myClassStudents];
    renderMyClassTable();
    updateMyClassStats();
  }

  function filterMyClass() {
    const q = (document.getElementById('myClassSearch')?.value || '').toLowerCase();
    filteredMyClassStudents = myClassStudents.filter(s => {
      const name = `${s.firstName || s.prenom || ''} ${s.lastName || s.nom || ''}`.toLowerCase();
      return !q || name.includes(q);
    });
    renderMyClassTable();
  }

  function doGlobalSearch() {
    const q = (document.getElementById('globalSearch')?.value || '').toLowerCase().trim();

    const myClassSearch = document.getElementById('myClassSearch');
    if (myClassSearch) {
      myClassSearch.value = q;
      if (typeof filterMyClass === 'function') filterMyClass();
    }

    const histSearch = document.getElementById('histSearch');
    if (histSearch) {
      histSearch.value = q;
      if (typeof filterBulletinHistory === 'function') filterBulletinHistory();
    }
  }

  function renderMyClassTable() {
    const tbody = document.getElementById('myClassTable');
    if (!tbody) return;

    if (!filteredMyClassStudents.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--txt-lt);font-size:.84rem;">Aucun élève trouvé</td></tr>`;
      return;
    }

    tbody.innerHTML = '';
    filteredMyClassStudents.forEach(s => {
      const name = `${s.firstName || s.prenom || ''} ${s.lastName || s.nom || ''}`.trim() || s.name || '—';
      const cls = s.classes || s.classe || '—';
      const gen = s.gender === 'M' ? '<span class="bdg bdg-inf">Garçon</span>' : '<span class="bdg bdg-prp">Fille</span>';
      const par = s.parentName || s.parent || '—';
      const phone = s.phone || s.phoneParent || '—';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><div class="stu-ava" style="width:30px;height:30px;font-size:.6rem;">${ini(name)}</div></td>
        <td><div style="font-weight:700;">${name}</div></td>
        <td><span class="bdg bdg-inf">${cls}</span></td>
        <td>${gen}</td>
        <td style="font-size:.78rem;">${par}<br><span style="color:var(--txt-lt);">${phone}</span></td>
        <td>
          <div style="display:flex;gap:5px;">
            <button class="btn btn-blue btn-sm" style="padding:5px 9px;" onclick="createBulletinFor('${s._id}')"><i class="fas fa-file-alt"></i> Bulletin</button>
            <button class="btn btn-green btn-sm" style="padding:5px 9px;" onclick="viewStudentDetails('${s._id}')"><i class="fas fa-eye"></i></button>
            <button class="btn btn-ghost btn-sm" style="padding:5px 9px;" onclick="editStudent('${s._id}')"><i class="fas fa-edit"></i></button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function updateMyClassStats() {
    const males = filteredMyClassStudents.filter(s => s.gender === 'M').length;
    const females = filteredMyClassStudents.filter(s => s.gender === 'F').length;

    const myClassCountEl = document.getElementById('myClassCount');
    if (myClassCountEl) myClassCountEl.textContent = filteredMyClassStudents.length;
    const myClassMaleEl = document.getElementById('myClassMale');
    if (myClassMaleEl) myClassMaleEl.textContent = males;
    const myClassFemaleEl = document.getElementById('myClassFemale');
    if (myClassFemaleEl) myClassFemaleEl.textContent = females;
  }

  function viewStudentDetails(studentId) {
    const s = myClassStudents.find(x => x._id === studentId);
    if (!s) return;
    const name = `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || 'Eleve';
    const cls = s.classes || s.classe || 'Classe inconnue';
    toast(`${name} - ${cls}`, 'info');
  }

  function getCurrentTeacherUid() {
    return currentTeacher?.id || currentTeacher?.uid || currentUser?.uid || '';
  }

  function openNotifications() {
    let notifPanel = document.getElementById('notificationPanel');
    if (!notifPanel) {
      const panel = document.createElement('div');
      panel.id = 'notificationPanel';
      panel.className = 'notif-dropdown';
      panel.innerHTML = `
        <div class="notif-header">
          <h4>Notifications</h4>
          <button onclick="closeNotifications()"><i class="fas fa-times"></i></button>
        </div>
        <div id="notifList" class="notif-list">
          <div class="loading-wrap"><div class="spinner"></div><p>Chargement...</p></div>
        </div>
      `;
      document.body.appendChild(panel);
      notifPanel = panel;
    }

    if (notifPanel && !notifPanel.classList.contains('open')) {
      loadNotificationDropdown();
    }

    if (notifPanel) notifPanel.classList.toggle('open');
  }

  function closeNotifications() {
    const panel = document.getElementById('notificationPanel');
    if (panel) panel.classList.remove('open');
  }

  function loadNotificationDropdown() {
    const uid = getCurrentTeacherUid();
    const container = document.getElementById('notifList');
    if (!container) return;

    if (!uid) {
      container.innerHTML = '<p>Aucun enseignant connecté</p>';
      return;
    }

    db.ref('notifications').once('value').then((snapshot) => {
      const data = snapshot.val() || {};
      const notifications = Object.entries(data)
        .map(([id, val]) => ({ id, ...val }))
        .filter(n => {
          const target = n.teacherId || n.userId || n.uid || n.recipientId || '';
          const roleTarget = (n.targetRole || '').toString().toLowerCase();
          return target === uid || roleTarget === 'teacher';
        })
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

      if (!notifications.length) {
        container.innerHTML = '<p>Aucune notification</p>';
        return;
      }

      container.innerHTML = '';
      notifications.slice(0, 10).forEach((n) => {
        const div = document.createElement('div');
        div.className = 'notif-item';
        div.innerHTML = `
          <p>${n.message || 'Notification'}</p>
          <small>${n.createdAt ? new Date(n.createdAt).toLocaleString('fr-FR') : 'Date inconnue'}</small>
        `;
        if (!n.read) {
          div.style.borderLeft = '4px solid var(--blue)';
        }
        div.onclick = async () => {
          if (!n.read) await markAsRead(n.id);
          closeNotifications();
        };
        container.appendChild(div);
      });
    }).catch((e) => {
      console.error('Erreur chargement notifications dropdown:', e);
      container.innerHTML = '<p>Erreur de chargement</p>';
    });
  }

  async function markAsRead(notificationId) {
    if (!notificationId) return;
    try {
      await db.ref('notifications/' + notificationId).update({ read: true, readAt: Date.now() });
      await loadNotifications();
    } catch (e) {
      console.error('markAsRead error:', e);
    }
  }

  function openSettings() {
    navTo('settings');
  }

  function syncAccountCredentialInputs() {
    const emailInput = document.getElementById('accountNewEmail');
    if (!emailInput) return;

    const activeEmail = (auth.currentUser && auth.currentUser.email)
      || (currentUser && currentUser.email)
      || '';

    if (!activeEmail) return;
    if (document.activeElement === emailInput) return;

    emailInput.value = activeEmail;
    validateCredentialForm();
  }

  function initAccountCredentialForm() {
    const ids = [
      'accountNewEmail',
      'accountCurrentPassword',
      'accountNewPassword',
      'accountConfirmPassword'
    ];

    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', validateCredentialForm);
    });

    document.getElementById('accountNewPassword')?.addEventListener('input', function() {
      updatePasswordStrength(this.value);
      validateCredentialForm();
    });

    // Name change input
    document.getElementById('accountNewName')?.addEventListener('input', function() {
      const val = this.value.trim();
      const statusEl = document.getElementById('accountNameStatus');
      if (statusEl) statusEl.textContent = val ? '✅' : '❌';
      const nameBtn = document.getElementById('updateNameBtn');
      if (nameBtn) nameBtn.disabled = !val;
    });

    validateCredentialForm();
  }

  function openHelp() {
    navTo('settings');
    const helpSection = document.querySelector('#page-settings .help-section');
    if (helpSection) {
      setTimeout(() => helpSection.scrollIntoView({ behavior: 'smooth' }), 100);
    }
  }

  function refreshAlerts() {
    loadAlerts();
    toast('Alertes actualisées', 'ok');
  }

  function reportBug() {
    const bug = document.getElementById('bugReport').value;
    if (!bug) { toast('Veuillez décrire le problème', 'warn'); return; }
    toast('Rapport envoyé à l\'équipe technique', 'ok');
    document.getElementById('bugReport').value = '';
  }

  function saveSettings() {
    toast('Paramètres enregistrés', 'ok');
  }

  function toggleTeacherPasswordVisibility(inputId, triggerBtn) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    if (triggerBtn) triggerBtn.textContent = reveal ? 'Masquer' : 'Afficher';
  }

  function setCredentialFieldStatus(id, isValid) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = isValid ? '✅' : '❌';
  }

  function showCredentialMessage(targetId, message, type) {
    const el = document.getElementById(targetId);
    if (!el) return;
    const styleMap = {
      success: { bg: 'rgba(21,128,61,.12)', color: '#15803d', border: '1px solid rgba(21,128,61,.25)' },
      error: { bg: 'rgba(185,28,28,.12)', color: '#b91c1c', border: '1px solid rgba(185,28,28,.25)' },
      info: { bg: 'rgba(26,92,168,.12)', color: '#1a5ca8', border: '1px solid rgba(26,92,168,.25)' }
    };
    const s = styleMap[type] || styleMap.info;
    el.style.display = 'block';
    el.style.background = s.bg;
    el.style.color = s.color;
    el.style.border = s.border;
    el.textContent = message;
  }

  function clearCredentialMessages() {
    const emailMsg = document.getElementById('updateEmailMsg');
    const passMsg = document.getElementById('updatePasswordMsg');
    if (emailMsg) emailMsg.style.display = 'none';
    if (passMsg) passMsg.style.display = 'none';
  }

  function updatePasswordStrength(password) {
    const bar = document.getElementById('passwordStrengthBar');
    const fill = document.getElementById('strengthFill');
    const label = document.getElementById('strengthLabel');
    if (!bar || !fill || !label) return;

    if (!password) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'block';

    let score = 0;
    if (password.length >= 6) score++;
    if (password.length >= 10) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    const levels = [
      { width: '20%', color: '#ef4444', text: 'Très faible' },
      { width: '40%', color: '#f97316', text: 'Faible' },
      { width: '60%', color: '#eab308', text: 'Moyen' },
      { width: '80%', color: '#22c55e', text: 'Fort' },
      { width: '100%', color: '#15803d', text: 'Très fort' }
    ];
    const level = levels[Math.min(score, 4)];
    fill.style.width = level.width;
    fill.style.background = level.color;
    label.style.color = level.color;
    label.textContent = level.text;
  }

  function setCredentialButtonLoading(buttonId, isLoading, defaultHtml) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;
    if (isLoading) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Chargement...';
    } else {
      btn.innerHTML = defaultHtml;
      validateCredentialForm();
    }
  }

  function translateFirebaseError(error) {
    const code = (error && error.code) || '';
    switch (code) {
      case 'auth/wrong-password':
        return 'Mot de passe actuel incorrect.';
      case 'auth/invalid-login-credentials':
        return 'Mot de passe actuel incorrect.';
      case 'auth/invalid-email':
        return 'Adresse email invalide.';
      case 'auth/email-already-in-use':
        return 'Cet email est deja utilise par un autre compte.';
      case 'auth/weak-password':
        return 'Le mot de passe est trop faible (minimum 6 caracteres).';
      case 'auth/operation-not-allowed':
        return 'Operation non autorisee. Verifiez les parametres Firebase Console et la verification de la nouvelle adresse.';
      case 'auth/requires-recent-login':
        return 'Session sensible expiree. Reconnectez-vous puis recommencez.';
      case 'auth/too-many-requests':
        return 'Trop de tentatives. Veuillez reessayer plus tard.';
      case 'auth/user-not-found':
        return 'Utilisateur introuvable.';
      case 'auth/network-request-failed':
        return 'Erreur reseau. Verifiez votre connexion internet.';
      case 'auth/invalid-credential':
        return 'Identifiants invalides.';
      default:
        return (error && error.message) || 'Erreur Firebase inconnue.';
    }
  }

  async function reAuthenticate(currentPassword) {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Aucun utilisateur connecte.');
    }
    if (!currentPassword) {
      throw new Error('Le mot de passe actuel est obligatoire.');
    }

    // Firebase exige une re-authentification recente pour les actions sensibles
    // (changement d'email/mot de passe) afin d'eviter les modifications malveillantes.
    const credential = firebase.auth.EmailAuthProvider.credential(user.email, currentPassword);
    await user.reauthenticateWithCredential(credential);
    return true;
  }

  function validateCredentialForm() {
    const user = auth.currentUser;
    const currentEmail = ((user && user.email) || '').trim();

    const emailInput = document.getElementById('accountNewEmail');
    const currentPasswordInput = document.getElementById('accountCurrentPassword');
    const newPasswordInput = document.getElementById('accountNewPassword');
    const confirmPasswordInput = document.getElementById('accountConfirmPassword');

    const newEmail = (emailInput && emailInput.value || '').trim();
    const currentPassword = (currentPasswordInput && currentPasswordInput.value || '').trim();
    const newPassword = (newPasswordInput && newPasswordInput.value || '').trim();
    const confirmPassword = (confirmPasswordInput && confirmPasswordInput.value || '').trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const emailFormatValid = !!newEmail && emailRegex.test(newEmail);
    const emailChanged = emailFormatValid && newEmail.toLowerCase() !== currentEmail.toLowerCase();
    const currentPasswordValid = currentPassword.length > 0;
    const passwordStrong = newPassword.length >= 6;
    const passwordMatch = !!newPassword && newPassword === confirmPassword;

    updatePasswordStrength(newPassword);

    setCredentialFieldStatus('accountEmailStatus', emailFormatValid);
    setCredentialFieldStatus('accountCurrentPasswordStatus', currentPasswordValid);
    setCredentialFieldStatus('accountNewPasswordStatus', newPassword.length === 0 ? false : passwordStrong);
    setCredentialFieldStatus('accountConfirmPasswordStatus', confirmPassword.length === 0 ? false : passwordMatch);

    const canUpdateEmail = emailChanged && currentPasswordValid;
    const canUpdatePassword = passwordStrong && passwordMatch && currentPasswordValid;
    const canUpdateEither = canUpdateEmail || canUpdatePassword;

    const emailBtn = document.getElementById('updateEmailBtn');
    const passBtn = document.getElementById('updatePasswordBtn');
    const bothBtn = document.getElementById('updateCredsBtn');

    if (emailBtn) emailBtn.disabled = !canUpdateEmail;
    if (passBtn) passBtn.disabled = !canUpdatePassword;
    if (bothBtn) bothBtn.disabled = !canUpdateEither;

    return {
      emailFormatValid,
      emailChanged,
      currentPasswordValid,
      passwordStrong,
      passwordMatch,
      canUpdateEmail,
      canUpdatePassword,
      canUpdateEither
    };
  }

  async function updateUserEmail() {
    clearCredentialMessages();
    const user = auth.currentUser;
    if (!user) {
      showCredentialMessage('updateEmailMsg', 'Aucun utilisateur connecté. Reconnectez-vous.', 'error');
      return;
    }

    const newEmail = (document.getElementById('accountNewEmail')?.value || '').trim();
    const currPassword = (document.getElementById('accountCurrentPassword')?.value || '').trim();

    // Validation format email
    const emailRegex = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
    if (!newEmail || !emailRegex.test(newEmail)) {
      showCredentialMessage('updateEmailMsg', 'Format email invalide. Exemple : nom@gmail.com', 'error');
      return;
    }
    if (newEmail.toLowerCase() === (user.email || '').toLowerCase()) {
      showCredentialMessage('updateEmailMsg', 'Le nouvel email est identique à l\'actuel.', 'info');
      return;
    }
    if (!currPassword) {
      showCredentialMessage('updateEmailMsg', 'Mot de passe actuel requis.', 'error');
      return;
    }

    const btn = document.getElementById('updateEmailBtn');
    const originalHtml = '<i class="fas fa-envelope"></i> Mettre à jour email';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mise à jour...'; }

    try {
      // 1. Reauthentification
      const credential = firebase.auth.EmailAuthProvider.credential(user.email, currPassword);
      await user.reauthenticateWithCredential(credential);

      // 2. Mettre à jour l'email dans Firebase Auth
      await user.updateEmail(newEmail);

      // 3. Mettre à jour dans Realtime Database
      const uid = user.uid;
      const updates = {};
      updates[`users/${uid}/email`] = newEmail;
      updates[`teachers/${uid}/email`] = newEmail;
      try { await db.ref().update(updates); } catch(e) { console.warn('DB update:', e); }

      // 4. Re-synchroniser le profil complet depuis Firebase (filtre reste fonctionnel)
      await loadUserProfile({ uid, email: newEmail });
      if (currentTeacher) currentTeacher.email = newEmail;
      if (currentUser && typeof currentUser === 'object') currentUser.email = newEmail;
      try {
        const rawSession = sessionStorage.getItem('eden_user_data');
        if (rawSession) {
          const parsed = JSON.parse(rawSession);
          parsed.email = newEmail;
          sessionStorage.setItem('eden_user_data', JSON.stringify(parsed));
        }
      } catch (e) {
        console.warn('Session update email skipped:', e);
      }

      // 5. Mettre à jour UI
      const profileEmailEl = document.getElementById('profileEmail');
      if (profileEmailEl) profileEmailEl.textContent = newEmail;
      syncAccountCredentialInputs();

      showCredentialMessage('updateEmailMsg', '✅ Email mis à jour avec succès dans Firebase Authentication.', 'success');
      toast('Email changé avec succès : ' + newEmail, 'ok');

      // Vider le champ
      const emailInput = document.getElementById('accountNewEmail');
      if (emailInput) emailInput.value = newEmail;

    } catch (error) {
      console.error('updateUserEmail error:', error.code);

      let msg = '';
      switch (error.code) {
        case 'auth/wrong-password':
        case 'auth/invalid-login-credentials':
        case 'auth/invalid-credential':
          msg = 'Mot de passe actuel incorrect.'; break;
        case 'auth/email-already-in-use':
          msg = 'Cet email est déjà utilisé par un autre compte.'; break;
        case 'auth/invalid-email':
          msg = 'Format email invalide.'; break;
        case 'auth/requires-recent-login':
          msg = 'Session expirée. Déconnectez-vous et reconnectez-vous, puis réessayez.'; break;
        case 'auth/too-many-requests':
          msg = 'Trop de tentatives. Réessayez dans quelques minutes.'; break;
        case 'auth/network-request-failed':
          msg = 'Erreur réseau. Vérifiez votre connexion.'; break;
        case 'auth/operation-not-allowed':
          msg = 'Opération non autorisée. Activez Email/Password dans Firebase Console → Authentication → Sign-in providers.'; break;
        default:
          msg = 'Erreur : ' + (error.message || error.code);
      }
      showCredentialMessage('updateEmailMsg', msg, 'error');
      toast(msg, 'err');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
      validateCredentialForm();
    }
  }

  async function updateUserPassword() {
    if (!ensureOnlineForFirebase('mettre a jour le mot de passe')) return;
    clearCredentialMessages();

    const user = auth.currentUser;
    if (!user) {
      showCredentialMessage('updatePasswordMsg', 'Aucun utilisateur connecte.', 'error');
      return;
    }

    const currentPasswordInput = document.getElementById('accountCurrentPassword');
    const newPasswordInput = document.getElementById('accountNewPassword');
    const confirmPasswordInput = document.getElementById('accountConfirmPassword');

    const currentPassword = (currentPasswordInput?.value || '').trim();
    const newPassword = (newPasswordInput?.value || '').trim();
    const confirmPassword = (confirmPasswordInput?.value || '').trim();

    if (newPassword.length < 6) {
      showCredentialMessage('updatePasswordMsg', 'Le nouveau mot de passe doit contenir au moins 6 caracteres.', 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      showCredentialMessage('updatePasswordMsg', 'La confirmation du mot de passe ne correspond pas.', 'error');
      return;
    }

    const originalHtml = '<i class="fas fa-lock"></i> Mettre a jour mot de passe';
    setCredentialButtonLoading('updatePasswordBtn', true, originalHtml);

    try {
      await reAuthenticate(currentPassword);
      await user.updatePassword(newPassword);

      if (newPasswordInput) newPasswordInput.value = '';
      if (confirmPasswordInput) confirmPasswordInput.value = '';

      showCredentialMessage('updatePasswordMsg', 'Mot de passe mis a jour avec succes.', 'success');
      toast('Mot de passe mis a jour avec succes.', 'ok');
    } catch (error) {
      console.error('Erreur updateUserPassword:', error);
      showCredentialMessage('updatePasswordMsg', translateFirebaseError(error), 'error');
      toast(translateFirebaseError(error), 'err');
    } finally {
      setCredentialButtonLoading('updatePasswordBtn', false, originalHtml);
      validateCredentialForm();
    }
  }

  async function updateAccountCredentials() {
    clearCredentialMessages();

    const user = auth.currentUser;
    if (!user) { toast('Aucun utilisateur connecté.', 'err'); return; }

    const newEmail = (document.getElementById('accountNewEmail')?.value || '').trim();
    const currPassword = (document.getElementById('accountCurrentPassword')?.value || '').trim();
    const newPassword = (document.getElementById('accountNewPassword')?.value || '').trim();
    const confirmPassword = (document.getElementById('accountConfirmPassword')?.value || '').trim();

    const emailRegex = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
    const currentEmail = (user.email || '').toLowerCase();
    const wantsEmailChange = emailRegex.test(newEmail) && newEmail.toLowerCase() !== currentEmail;
    const wantsPasswordChange = newPassword.length >= 6 && newPassword === confirmPassword;

    if (!wantsEmailChange && !wantsPasswordChange) {
      toast('Aucun changement valide détecté.', 'warn');
      return;
    }
    if (!currPassword) {
      toast('Mot de passe actuel requis.', 'warn');
      return;
    }

    const btn = document.getElementById('updateCredsBtn');
    const originalHtml = '<i class="fas fa-key"></i> Mettre à jour les deux';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mise à jour...'; }

    try {
      // Reauthentification
      const credential = firebase.auth.EmailAuthProvider.credential(user.email, currPassword);
      await user.reauthenticateWithCredential(credential);

      // Changer email si demandé
      if (wantsEmailChange) {
        await user.updateEmail(newEmail);
        const uid = user.uid;
        try {
          await db.ref().update({
            [`users/${uid}/email`]: newEmail,
            [`teachers/${uid}/email`]: newEmail
          });
        } catch(e) { console.warn('DB update email:', e); }
        // Re-synchroniser le profil complet pour que le filtre reste fonctionnel
        await loadUserProfile({ uid, email: newEmail });
        if (currentTeacher) currentTeacher.email = newEmail;
        if (currentUser && typeof currentUser === 'object') currentUser.email = newEmail;
        try {
          const rawSession = sessionStorage.getItem('eden_user_data');
          if (rawSession) {
            const parsed = JSON.parse(rawSession);
            parsed.email = newEmail;
            sessionStorage.setItem('eden_user_data', JSON.stringify(parsed));
          }
        } catch (e) {
          console.warn('Session update email skipped:', e);
        }
        const profileEmailEl = document.getElementById('profileEmail');
        if (profileEmailEl) profileEmailEl.textContent = newEmail;
        syncAccountCredentialInputs();
        toast('Email mis à jour : ' + newEmail, 'ok');
      }

      // Changer mot de passe si demandé
      if (wantsPasswordChange) {
        await user.updatePassword(newPassword);
        document.getElementById('accountNewPassword').value = '';
        document.getElementById('accountConfirmPassword').value = '';
        toast('Mot de passe mis à jour.', 'ok');
      }

      document.getElementById('accountCurrentPassword').value = '';
      showCredentialMessage('updateEmailMsg', '✅ Modifications enregistrées avec succès.', 'success');

    } catch (error) {
      console.error('updateAccountCredentials error:', error.code);
      const msg = translateFirebaseError(error);
      showCredentialMessage('updateEmailMsg', msg, 'error');
      toast(msg, 'err');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
      validateCredentialForm();
    }
  }

  async function updateTeacherName() {
    const nameInput = document.getElementById('accountNewName');
    const newName = (nameInput?.value || '').trim();
    if (!newName) {
      showCredentialMessage('updateNameMsg', 'Le nom ne peut pas être vide.', 'error');
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      showCredentialMessage('updateNameMsg', 'Aucun utilisateur connecté.', 'error');
      return;
    }

    const btn = document.getElementById('updateNameBtn');
    const originalHtml = '<i class="fas fa-user-edit"></i> Mettre à jour le nom';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mise à jour...'; }

    try {
      const uid = user.uid;
      const updates = {};
      updates[`users/${uid}/name`] = newName;
      updates[`users/${uid}/displayName`] = newName;
      updates[`teachers/${uid}/name`] = newName;
      updates[`teachers/${uid}/displayName`] = newName;
      await db.ref().update(updates);

      // Mettre à jour les globals
      if (currentTeacher) {
        currentTeacher.name = newName;
        currentTeacher.displayName = newName;
      }
      if (currentUser) {
        currentUser.name = newName;
        currentUser.displayName = newName;
      }

      // Mettre à jour l'UI
      const profileNameEl = document.getElementById('profileName');
      if (profileNameEl) profileNameEl.textContent = newName;
      const sbNameEl = document.getElementById('sbName');
      if (sbNameEl) sbNameEl.textContent = newName;
      const sbAvaEl = document.getElementById('sbAva');
      if (sbAvaEl) sbAvaEl.textContent = ini(newName);
      const tbNameEl = document.getElementById('tbName');
      if (tbNameEl) tbNameEl.textContent = newName.split(' ')[0];
      const tbAvaEl = document.getElementById('tbAva');
      if (tbAvaEl) tbAvaEl.textContent = ini(newName);
      const umNameEl = document.getElementById('umName');
      if (umNameEl) umNameEl.textContent = newName;

      showCredentialMessage('updateNameMsg', '✅ Nom mis à jour avec succès.', 'success');
      toast('Nom changé : ' + newName, 'ok');
    } catch (error) {
      console.error('updateTeacherName error:', error);
      showCredentialMessage('updateNameMsg', 'Erreur : ' + (error.message || error.code), 'error');
      toast('Erreur lors du changement de nom.', 'err');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
      // Re-validate name button
      const nameStatus = document.getElementById('accountNameStatus');
      if (nameStatus) nameStatus.textContent = (document.getElementById('accountNewName')?.value||'').trim() ? '✅' : '❌';
      const updateNameBtn = document.getElementById('updateNameBtn');
      if (updateNameBtn) updateNameBtn.disabled = !(document.getElementById('accountNewName')?.value||'').trim();
    }
  }

  /* ══════════════════════════════════════
    DASHBOARD
  ══════════════════════════════════════ */
  async function initDashboard() {
    document.getElementById('dashLoad').style.display = 'flex';
    document.getElementById('dashBody').style.display = 'none';

    try {
      // Load data with individual error handling
      let sSnap, bSnap, mSnap, cSnap;

      try {
        sSnap = await db.ref('students').once('value');
      } catch(e) {
        console.warn('Students data not available:', e);
        sSnap = { exists: () => false };
      }

      try {
        bSnap = await db.ref('bulletins_maternelle').once('value');
      } catch(e) {
        console.warn('Bulletins data not available:', e);
        bSnap = { exists: () => false };
      }

      try {
        mSnap = await db.ref('messages').orderByChild('read').equalTo(false).once('value');
      } catch(e) {
        console.warn('Messages data not available:', e);
        mSnap = { exists: () => false };
      }

      try {
        cSnap = await loadClassesData();
      } catch(e) {
        console.warn('Classes data not available:', e);
        cSnap = [];
      }

      // Load all students (then apply teacher filters)
      let loadedStudents = [];
      if (sSnap.exists()) {
        sSnap.forEach(child => {
          const s = child.val();
          s._id = child.key;
          loadedStudents.push(s);
        });
      }
      allStudents = await getAccessibleStudents(loadedStudents);
      const stuCount = allStudents.length;

      // Load bulletins (filter to teacher scope)
      let loadedBulletins = [];
      if (bSnap.exists()) {
        bSnap.forEach(child => {
          const b = child.val();
          b._id = child.key;
          loadedBulletins.push(b);
        });
      }
      allBulletins = getAccessibleBulletins(loadedBulletins);

      const bulCount = allBulletins.length;

      // Calculate average performance
      let totalGrades = 0;
      let gradeCount = 0;
      loadedBulletins.forEach(b => {
        if (b.notes) {
          Object.values(b.notes).forEach(n => {
            if (n.tj && n.tj > 0) { totalGrades += n.tj; gradeCount++; }
            if (n.ex && n.ex > 0) { totalGrades += n.ex; gradeCount++; }
          });
        }
      });
      const avg = gradeCount > 0 ? Math.round(totalGrades / gradeCount) : 0;

      const msgCount = mSnap.exists() ? Object.keys(mSnap.val()).length : 0;

      const stElevesEl = document.getElementById('stEleves');
      if (stElevesEl) stElevesEl.textContent = stuCount;

      const stBulletinsEl = document.getElementById('stBulletins');
      if (stBulletinsEl) stBulletinsEl.textContent = bulCount;

      const stMoyenneEl = document.getElementById('stMoyenne');
      if (stMoyenneEl) stMoyenneEl.textContent = avg + '%';

      const stMessagesEl = document.getElementById('stMessages');
      if (stMessagesEl) stMessagesEl.textContent = msgCount;

      if (msgCount > 0) {
        const notifBadgeEl = document.getElementById('notifBadge');
        if (notifBadgeEl) {
          notifBadgeEl.textContent = msgCount;
          notifBadgeEl.style.display = 'flex';
        }
      }

      await loadAlerts();
      await loadNotifications();
      renderRecentBulletins();
      initDashCharts();

    } catch(err) {
      console.error('Dashboard error:', err);
      toast('Mode démo — Firebase non disponible', 'warn');
      allStudents  = getDemoStudents();
      allBulletins = [];
      const stElevesEl = document.getElementById('stEleves');
      if (stElevesEl) stElevesEl.textContent = allStudents.length;
      renderAlertsDemo();
      initDashCharts();
    }

    document.getElementById('dashLoad').style.display = 'none';
    document.getElementById('dashBody').style.display = 'block';
  }

  function getDemoStudents() {
    return [
      {_id:'1',firstName:'Alice',   lastName:'Uwimana',   class:'N3A',degre:'3',gender:'F',age:5},
      {_id:'2',firstName:'Bruno',   lastName:'Hakizimana',class:'N3A',degre:'3',gender:'M',age:5},
      {_id:'3',firstName:'Claire',  lastName:'Ingabire',  class:'N3B',degre:'3',gender:'F',age:4},
      {_id:'4',firstName:'David',   lastName:'Nkurunziza',class:'N3A',degre:'3',gender:'M',age:5},
      {_id:'5',firstName:'Ella',    lastName:'Uwase',     class:'N2A',degre:'2',gender:'F',age:4},
      {_id:'6',firstName:'Fabrice', lastName:'Murekatete',class:'N2A',degre:'2',gender:'M',age:4},
      {_id:'7',firstName:'Grace',   lastName:'Umutoni',   class:'N1A',degre:'1',gender:'F',age:3},
      {_id:'8',firstName:'Henri',   lastName:'Habimana',  class:'N1A',degre:'1',gender:'M',age:3},
      {_id:'9',firstName:'Isabelle',lastName:'Kayitesi',  class:'N3B',degre:'3',gender:'F',age:5},
      {_id:'10',firstName:'Jules',  lastName:'Ndayambaje',class:'N3C',degre:'3',gender:'M',age:5},
    ];
  }

  function renderRecentBulletins() {
    const list = document.getElementById('recentBulletinsList');
    if (!list) return;
    const data = allBulletins.slice(-6).reverse();
    if (!data.length) { list.innerHTML='<div class="empty-state"><i class="fas fa-file-alt"></i><h4>Aucun bulletin</h4><p>Créez votre premier bulletin</p></div>'; return; }
    list.innerHTML = '';
    data.forEach(b => {
      const name = b.studentName||b.nom||'—';
      const [sc,sl] = statusBdg(b.status);
      const el = document.createElement('div');
      el.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--bdr);';
      el.innerHTML = `
        <div class="stu-ava">${ini(name)}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:.86rem;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${name}</div>
          <div style="font-size:.7rem;color:var(--txt-lt);margin-top:1px;">${b.classe||'—'} • T${b.trimestre||'1'} • ${b.annee||'2025-2026'}</div>
        </div>
        <span class="bdg ${sc}">${sl}</span>
      `;
      list.appendChild(el);
    });
  }

  let alerts = [];

  async function loadAlerts() {
    try {
      const snap = await db.ref('announcements').once('value');
      alerts = [];
      if (snap.exists()) {
        snap.forEach(child => {
          const a = child.val();
          a._id = child.key;
          // Convert announcements to alert format
          if (!a.title) a.title = 'Annonce importante';
          if (!a.message) a.message = a.message || 'Information du secrétariat';
          alerts.push(a);
        });
      }
      renderAlerts();
    } catch(e) {
      console.warn('No alerts:', e);
      renderAlertsDemo();
    }
  }

  function renderAlerts() {
    const container = document.getElementById('alertsList');
    if (!container) return;

    if (!alerts.length) {
      container.innerHTML = '<div class="empty-state"><i class="fas fa-check-circle"></i><h4>Aucune alerte</h4><p>Tous les bulletins sont à jour</p></div>';
      return;
    }

    container.innerHTML = '';
    alerts.forEach(alert => {
      const div = document.createElement('div');
      div.className = 'alert-card';
      div.onclick = () => showAlertDetails(alert);
      div.innerHTML = `
        <div class="alert-title"><i class="fas fa-exclamation-triangle"></i> ${alert.title || 'Alerte Bulletin'}</div>
        <div class="alert-detail">${alert.message || 'Des bulletins sont manquants'}</div>
        <div class="alert-missing"><strong>${alert.teacherName || 'Enseignant'}</strong> • ${alert.missingCount || 0} bulletin(s) manquant(s)<br>
        Élèves: ${alert.missingStudents ? alert.missingStudents.join(', ') : '—'}</div>
      `;
      container.appendChild(div);
    });
  }

  function renderAlertsDemo() {
    const container = document.getElementById('alertsList');
    if (container) {
      container.innerHTML = `
        <div class="alert-card" onclick="showAlertDetails({title:'Bulletins N3A', message:'3 bulletins en retard', teacherName:'Mme Uwase', missingCount:3, missingStudents:['Alice', 'Bruno', 'Claire']})">
          <div class="alert-title"><i class="fas fa-exclamation-triangle"></i> Bulletins N3A - En retard</div>
          <div class="alert-detail">3 bulletins non soumis pour le 1er trimestre</div>
          <div class="alert-missing"><strong>Mme Uwase</strong> • 3 bulletin(s) manquant(s)<br>Élèves: Alice Uwimana, Bruno Hakizimana, Claire Ingabire</div>
        </div>
        <div class="alert-card" onclick="showAlertDetails({title:'Bulletins N3B', message:'2 bulletins en retard', teacherName:'M. Habimana', missingCount:2, missingStudents:['David', 'Ella']})">
          <div class="alert-title"><i class="fas fa-exclamation-triangle"></i> Bulletins N3B - En retard</div>
          <div class="alert-detail">2 bulletins non soumis pour le 1er trimestre</div>
          <div class="alert-missing"><strong>M. Habimana</strong> • 2 bulletin(s) manquant(s)<br>Élèves: David Nkurunziza, Ella Uwase</div>
        </div>
      `;
    }
  }

  // Load notifications for the current teacher
  async function loadNotifications() {
    const uid = getCurrentTeacherUid();
    if (!uid) return;

    try {
      if (notificationsListenerRef) {
        db.ref('notifications').off('value', notificationsListenerRef);
        notificationsListenerRef = null;
      }

      notificationsListenerRef = (snapshot) => {
        const all = snapshot.val() || {};
        const notifications = Object.keys(all)
          .map(id => ({ id, ...all[id] }))
          .filter(n => {
            const target = n.teacherId || n.userId || n.uid || n.recipientId || '';
            const roleTarget = (n.targetRole || '').toString().toLowerCase();
            return target === uid || roleTarget === 'teacher';
          })
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        // Real popup for new incoming message requests (shown once per request).
        notifications
          .filter(n => !n.read && (n.type || '').toString().toLowerCase() === 'message_request')
          .forEach(n => {
            if (shownMessageRequestPopups.has(n.id)) return;
            shownMessageRequestPopups.add(n.id);
            alert(`Nouvelle demande de message\n\n${n.message || 'Un enseignant souhaite vous contacter.'}`);
          });

        const unread = notifications.filter(n => !n.read).length;
        const container = document.getElementById('notificationList');
        if (container) {
          container.innerHTML = '';
          if (!notifications.length) {
            container.innerHTML = '<div class="empty-state"><i class="fas fa-check-circle"></i><h4>Aucune notification</h4><p>Toutes les tâches sont à jour</p></div>';
          } else {
            notifications.forEach(n => {
              const div = document.createElement('div');
              const message = n.message || 'Notification vide';
              div.className = 'notif-item';
              div.innerHTML = `
                <div class="notif-title">${message}</div>
                <small style="color:var(--txt-lt);">${new Date(n.createdAt || Date.now()).toLocaleString('fr-FR')}</small>
              `;
              container.appendChild(div);
            });
          }
        }

        const notifCountEl = document.getElementById('notifCount');
        if (notifCountEl) {
          notifCountEl.textContent = unread;
          notifCountEl.style.display = unread > 0 ? 'flex' : 'none';
        }

        const notifBadgeEl = document.getElementById('notifBadge');
        if (notifBadgeEl) {
          notifBadgeEl.textContent = unread;
          notifBadgeEl.style.display = unread > 0 ? 'flex' : 'none';
        }
      };

      db.ref('notifications').on('value', notificationsListenerRef);

      const panel = document.getElementById('notificationPanel');
      if (panel && panel.classList.contains('open')) {
        loadNotificationDropdown();
      }
    } catch (e) {
      console.warn('No notifications:', e);
    }
  }

  function showAlertDetails(alert) {
    toast(`📋 ${alert.title}: ${alert.missingCount} bulletin(s) manquant(s)`, 'warn');
  }

  function initDashCharts() {
    dchart('dBar');
    const ctx1 = document.getElementById('dashBarChart');
    if (ctx1) {
      charts.dBar = new Chart(ctx1, {
        type:'bar',
        data:{
          labels:BRANCHES.map(b=>b.label.split('\n')[0].split(' ')[0]),
          datasets:[
            {label:'E',  data:BRANCHES.map(()=>Math.floor(Math.random()*8+10)),backgroundColor:'rgba(21,128,61,.72)', borderRadius:5},
            {label:'TB', data:BRANCHES.map(()=>Math.floor(Math.random()*6+5)), backgroundColor:'rgba(26,92,168,.65)',borderRadius:5},
            {label:'B',  data:BRANCHES.map(()=>Math.floor(Math.random()*4+2)), backgroundColor:'rgba(45,125,210,.5)', borderRadius:5},
          ]
        },
        options:{responsive:true,plugins:{legend:{position:'top',labels:{font:{family:'Nunito',size:10}}}},scales:{y:{stacked:true,grid:{color:'rgba(0,0,0,.04)'}},x:{stacked:true,grid:{display:false},ticks:{font:{family:'Nunito',size:9}}}}}
      });
    }
    dchart('dPie');
    const ctx2 = document.getElementById('dashPieChart');
    if (ctx2) {
      charts.dPie = new Chart(ctx2, {
        type:'doughnut',
        data:{labels:['Excellent (E)','Très Bien (TB)','Bien (B)','Effort'],datasets:[{data:[35,30,22,13],backgroundColor:['#15803d','#1a5ca8','#2d7dd2','#c2410c'],borderWidth:3,borderColor:'#fff'}]},
        options:{cutout:'62%',plugins:{legend:{position:'bottom',labels:{font:{family:'Nunito',size:10}}}}}
      });
    }
  }

  /* ══════════════════════════════════════
    STUDENTS PAGE
  ══════════════════════════════════════ */
  async function initStudents() {
    document.getElementById('stuLoad').style.display = 'flex';
    document.getElementById('stuTable').innerHTML = '';

    try {
      console.log('\n🔄 LOADING STUDENTS FROM DATABASE');

      // Fetch all students from /students
      const studentsSnap = await db.ref('students').once('value');
      const loadedStudents = [];

      if (studentsSnap.exists()) {
        studentsSnap.forEach(child => {
          const s = child.val();
          s._id = child.key;
          loadedStudents.push(s);
        });
      }

      console.log(`✅ Total students in database: ${loadedStudents.length}`);

      // Use accessible students (filtering based on currentTeacher)
      allStudents = await getAccessibleStudents(loadedStudents);
      console.log(`✅ Accessible students for this teacher: ${allStudents.length}`);

    } catch(err) {
      console.error('Error loading students:', err);
      toast('Erreur de chargement des élèves', 'err');
      allStudents = [];
    }

    document.getElementById('stuLoad').style.display = 'none';
    filteredStudents = [...allStudents];
    renderStudentTable();
    updateStudentStats();
  }

  function filterStudents() {
    const q   = (document.getElementById('stuSearch')?.value || '').toLowerCase().trim();
    const cls = (document.getElementById('stuClassFilter')?.value || '').toUpperCase().trim();
    const gen = (document.getElementById('stuGenderFilter')?.value || '').toLowerCase().trim();

    filteredStudents = allStudents.filter(s => {
      // Normalisation des champs
      const firstName = (s.firstName || s.prenom || '').toLowerCase();
      const lastName  = (s.lastName  || s.nom    || '').toLowerCase();
      const name      = `${firstName} ${lastName}`.trim();

      const sCls = (s.classes || s.classe || '').toUpperCase().trim();
      const sBranch = (s.branch || s.schoolBranch || s.branchName || '').toUpperCase().trim();
      const sClassKey = getClassBranchKey(sCls, sBranch);
      const sGen = (s.gender || '').toLowerCase().trim();

      // Conditions de filtrage
      const matchName = !q || name.includes(q);

      let matchClass = true;
      if (cls) {
        // Accept class-only filter or branch-aware filter
        const rawFilter = cls.toUpperCase().trim();
        const filterKey = getClassBranchKey(rawFilter, (currentTeacher?.branch || currentTeacher?.schoolBranch || '').toUpperCase().trim());
        matchClass = sCls === rawFilter || sClassKey === rawFilter || sClassKey === filterKey;
      }

      const matchGender = !gen || sGen === gen;

      return matchName && matchClass && matchGender;
    });

    renderStudentTable();
    updateStudentStats();
  }


  function renderStudentTable() {
    const tbody = document.getElementById('stuTable');
    if (!tbody) return;

    if (!filteredStudents.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--txt-lt);font-size:.84rem;">Aucun élève trouvé</td></tr>`;
      return;
    }

    tbody.innerHTML = '';

    // Group by branch and class
    const groups = {};
    filteredStudents.forEach(s => {
      const branch = (s.branch || s.schoolBranch || 'Inconnu').toString().trim();
      const cls = (s.classes || s.classe || 'Inconnue').toString().trim();
      if (!groups[branch]) groups[branch] = {};
      if (!groups[branch][cls]) groups[branch][cls] = [];
      groups[branch][cls].push(s);
    });

    Object.keys(groups).sort().forEach(branch => {
      Object.keys(groups[branch]).sort().forEach(cls => {
        const headerRow = document.createElement('tr');
        headerRow.innerHTML = `<td colspan="8" style="background:#f3f8ff;color:#1e3a8a;font-weight:700;padding:8px 12px;border-top:1px solid #dbeafe;">${branch} - ${cls} Students (${groups[branch][cls].length})</td>`;
        tbody.appendChild(headerRow);

        groups[branch][cls].forEach(s => {
          const name = `${s.firstName||s.prenom||''} ${s.lastName||s.nom||''}`.trim()||s.name||'—';
          const deg  = s.degre||s.degree||'—';
          const gen  = s.gender==='M'?'<span class="bdg bdg-inf">Garçon</span>':'<span class="bdg bdg-prp">Fille</span>';
          const par  = s.parentName||s.parent||'—';
          const phone= s.phone||s.phoneParent||'—';
          const status= s.status==='Actif'||!s.status ? '<span class="bdg bdg-ok">Actif</span>' : '<span class="bdg bdg-warn">Inactif</span>';

          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td><div class="stu-ava" style="width:30px;height:30px;font-size:.6rem;">${ini(name)}</div></td>
            <td><div style="font-weight:700;">${name}</div></td>
            <td><span class="bdg bdg-inf">${cls}</span></td>
            <td>${deg}</td>
            <td>${gen}</td>
            <td style="font-size:.78rem;">${par}<br><span style="color:var(--txt-lt);">${phone}</span></td>
            <td>${status}</td>
            <td>
              <div style="display:flex;gap:5px;">
                <button class="btn btn-blue btn-sm" style="padding:5px 9px;" onclick="createBulletinFor('${s._id}')"><i class="fas fa-file-alt"></i></button>
                <button class="btn btn-ghost btn-sm" style="padding:5px 9px;" onclick="editStudent('${s._id}')"><i class="fas fa-edit"></i></button>
                <button class="btn btn-red btn-sm" style="padding:5px 9px;" onclick="deleteStudent('${s._id}')"><i class="fas fa-trash"></i></button>
              </div>
            </td>
          `;
          tbody.appendChild(tr);
        });
      });
    });
  }

  function updateStudentStats() {
    const total   = filteredStudents.length;
    const males   = filteredStudents.filter(s=>s.gender==='M').length;
    const females = filteredStudents.filter(s=>s.gender==='F').length;
    const now     = new Date();
    const bday    = filteredStudents.filter(s => {
      const d = new Date(s.dob||s.dateNaissance||'');
      return d.getMonth()===now.getMonth();
    }).length;

    const stTotalEl = document.getElementById('stTotal');
    if (stTotalEl) stTotalEl.textContent = total;

    const stMaleEl = document.getElementById('stMale');
    if (stMaleEl) stMaleEl.textContent = males;

    const stFemaleEl = document.getElementById('stFemale');
    if (stFemaleEl) stFemaleEl.textContent = females;

    const stBirthdayEl = document.getElementById('stBirthday');
    if (stBirthdayEl) stBirthdayEl.textContent = bday;
  }

  function showAddStudentModal() {
    populateClassDropdownsFromDb();
    openModal('addStuModal');
  }

  async function saveNewStudent() {
    const fn  = document.getElementById('newFirstName').value.trim();
    const ln  = document.getElementById('newLastName').value.trim();
    if (!fn||!ln) { toast('Prénom et nom requis', 'warn'); return; }
    const fullName = `${fn} ${ln}`.trim();

    const data = {
      firstName: fn, lastName: ln,
      prenom: fn, nom: ln,
      name: fullName,
      class:     document.getElementById('newClass').value,
      degre:     document.getElementById('newDegre').value,
      gender:    document.getElementById('newGender').value,
      dob:       document.getElementById('newDob').value,
      parentName:document.getElementById('newParent').value,
      phone:     document.getElementById('newPhone').value,
      status:    'Actif',
      createdAt: Date.now(),
    };

    try {
      await db.ref('students').push(data);
      toast(`${fn} ${ln} ajouté avec succès !`, 'ok');
      closeModal('addStuModal');
      initStudents();
    } catch(e) {
      toast('Erreur de sauvegarde', 'err');
    }
  }

  async function deleteStudent(id) {
    if (!confirm('Supprimer cet élève ?')) return;
    try {
      await db.ref(`students/${id}`).remove();
      toast('Élève supprimé', 'ok');
      initStudents();
    } catch(e) {
      toast('Erreur de suppression', 'err');
    }
  }

  function editStudent(id) {
    const student = (allStudents || []).find(s => s._id === id)
      || (myClassStudents || []).find(s => s._id === id);
    if (!student) {
      toast('Élève non trouvé', 'err');
      return;
    }

    // Populate the edit modal with current student data
    document.getElementById('editFirstName').value = student.firstName || student.prenom || '';
    document.getElementById('editLastName').value = student.lastName || student.nom || '';
    document.getElementById('editParent').value = student.parentName || student.parent || '';
    document.getElementById('editPhone').value = student.phone || student.phoneParent || '';

    // Store the student ID for saving
    window.editingStudentId = id;

    // Show the modal
    document.getElementById('editStuModal').classList.add('open');
  }

  async function saveEditedStudent() {
    const id = window.editingStudentId;
    if (!id) {
      toast('Erreur: ID élève manquant', 'err');
      return;
    }

    const firstName = document.getElementById('editFirstName').value.trim();
    const lastName = document.getElementById('editLastName').value.trim();
    const parentName = document.getElementById('editParent').value.trim();
    const phone = document.getElementById('editPhone').value.trim();
    const fullName = `${firstName} ${lastName}`.trim();

    if (!firstName || !lastName) {
      toast('Prénom et nom sont requis', 'err');
      return;
    }

    try {
      // Update in Firebase
      await db.ref(`students/${id}`).update({
        firstName: firstName,
        lastName: lastName,
        name: fullName,
        parentName: parentName,
        phone: phone,
        // Also update legacy fields for compatibility
        prenom: firstName,
        nom: lastName,
        parent: parentName,
        phoneParent: phone,
        updatedAt: new Date().toISOString()
      });

      // Update local cached data in both lists when available
      const applyLocalStudentUpdate = (arr) => {
        if (!Array.isArray(arr)) return;
        const st = arr.find(s => s._id === id);
        if (!st) return;
        st.firstName = firstName;
        st.lastName = lastName;
        st.name = fullName;
        st.parentName = parentName;
        st.phone = phone;
        // Legacy fields kept for compatibility
        st.prenom = firstName;
        st.nom = lastName;
        st.parent = parentName;
        st.phoneParent = phone;
      };

      applyLocalStudentUpdate(allStudents);
      applyLocalStudentUpdate(filteredStudents);
      applyLocalStudentUpdate(myClassStudents);
      applyLocalStudentUpdate(filteredMyClassStudents);

      // Re-render the visible lists
      if (typeof renderStudentTable === 'function') {
        renderStudentTable();
        updateStudentStats();
      }
      if (typeof renderMyClassTable === 'function') {
        renderMyClassTable();
      }

      // Close modal
      closeModal('editStuModal');

      toast('Informations de l\'élève mises à jour', 'ok');
    } catch (error) {
      console.error('Error updating student:', error);
      toast('Erreur lors de la mise à jour', 'err');
    }
  }

  function exportStudents() {
    let csv = 'Prénom,Nom,Classe,Degré,Genre,Parent,Téléphone\n';
    allStudents.forEach(s => {
      csv += `${s.firstName||''},${s.lastName||''},${s.classes||s.classe||''},${s.degre||''},${s.gender||''},${s.parentName||''},${s.phone||''}\n`;
    });
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = 'eleves_eden.csv';
    a.click();
    toast('Export CSV téléchargé', 'ok');
  }

  function createBulletinFor(stuId) {
    const s = allStudents.find(x=>x._id===stuId);
    if (s) {
      selectedStudent = s;
      navTo('bulletins');
      switchBulletinTab('t-notes');
    }
  }

  /* ══════════════════════════════════════
    ATTENDANCE
  ══════════════════════════════════════ */
  async function initAttendance() {
    const dateEl = document.getElementById('attDate');
    if (!dateEl.value) {
      const now = new Date();
      dateEl.value = now.toISOString().split('T')[0];
    }
    await loadAttendance();
  }

  async function loadAttendance() {
    const date = document.getElementById('attDate').value;
    document.getElementById('attLoad').style.display = 'flex';
    document.getElementById('attContainer').innerHTML = '';

    if (!allStudents || !allStudents.length) {
      try {
        const snap = await db.ref('students').once('value');
        const loaded = [];
        if (snap.exists()) snap.forEach(c=>{ const s=c.val(); s._id=c.key; loaded.push(s); });
        allStudents = await getAccessibleStudents(loaded);
      } catch(e) {
        console.error('Error loading students', e);
        allStudents = [];
      }
    }

    let savedAtt = {};
    try {
      const snap = await db.ref(`attendance/${date}`).once('value');
      if (snap.exists()) savedAtt = snap.val();
    } catch(e) {}

    document.getElementById('attLoad').style.display = 'none';

    const container = document.getElementById('attContainer');
    if (!allStudents.length) {
      container.innerHTML = '<div class="empty-state"><i class="fas fa-user-slash"></i><h4>Aucun élève</h4><p>Ajoutez des élèves d\'abord</p></div>';
      return;
    }

    const tbl = document.createElement('div');
    tbl.style.cssText = 'overflow-x:auto;-webkit-overflow-scrolling:touch;';

    allStudents.forEach(s => {
      const name = `${s.firstName||''} ${s.lastName||''}`.trim();
      const saved = savedAtt[s._id]||'';
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--bdr);';
      row.innerHTML = `
        <div class="stu-ava" style="width:30px;height:30px;font-size:.6rem;">${ini(name)}</div>
        <div style="flex:1;font-size:.84rem;font-weight:600;">${name} <span style="color:var(--txt-lt);font-size:.72rem;">${s.classes||s.classe||''}</span></div>
        <div style="display:flex;gap:4px;">
          ${['P','A','R'].map(v=>`<button class="att-btn ${saved===v?v:''}" onclick="toggleAtt(this,'${s._id}','${v}')" data-val="${v}">${v}</button>`).join('')}
        </div>
      `;
      tbl.appendChild(row);
    });
    container.appendChild(tbl);
    updateAttStats(savedAtt);
  }

  function toggleAtt(btn, stuId, val) {
    const row = btn.closest('div[style*="border-bottom"]');
    row.querySelectorAll('.att-btn').forEach(b => b.classList.remove('P','A','R'));
    btn.classList.add(val);
    // Store in data attribute for saving
    btn.closest('[data-row]') || (btn.dataset.stu = stuId);
    updateAttCountFromDOM();
  }

  function updateAttStats(data) {
    const vals = Object.values(data);
    const attPEl = document.getElementById('attP');
    if (attPEl) attPEl.textContent = vals.filter(v=>v==='P').length;

    const attAEl = document.getElementById('attA');
    if (attAEl) attAEl.textContent = vals.filter(v=>v==='A').length;

    const attREl = document.getElementById('attR');
    if (attREl) attREl.textContent = vals.filter(v=>v==='R').length;
  }

  function updateAttCountFromDOM() {
    const btns = document.querySelectorAll('.att-btn');
    let p=0,a=0,r=0;
    btns.forEach(b => { if(b.classList.contains('P'))p++; else if(b.classList.contains('A'))a++; else if(b.classList.contains('R'))r++; });
    const attPEl = document.getElementById('attP');
    if (attPEl) attPEl.textContent = p;

    const attAEl = document.getElementById('attA');
    if (attAEl) attAEl.textContent = a;

    const attREl = document.getElementById('attR');
    if (attREl) attREl.textContent = r;
  }

  async function saveAttendance() {
    const date = document.getElementById('attDate').value;
    const data = {};
    const rows = document.querySelectorAll('.att-btn');
    rows.forEach(btn => {
      if (btn.dataset.stu && (btn.classList.contains('P')||btn.classList.contains('A')||btn.classList.contains('R'))) {
        data[btn.dataset.stu] = btn.classList.contains('P')?'P':btn.classList.contains('A')?'A':'R';
      }
    });

    // Collect from DOM properly
    const attData = {};
    allStudents.forEach((s,i) => {
      const rowBtns = document.querySelectorAll('.att-btn');
      const batchStart = i*3;
      for (let j=batchStart; j<Math.min(batchStart+3,rowBtns.length); j++) {
        const b = rowBtns[j];
        if (b.classList.contains('P')) { attData[s._id]='P'; break; }
        if (b.classList.contains('A')) { attData[s._id]='A'; break; }
        if (b.classList.contains('R')) { attData[s._id]='R'; break; }
      }
    });

    try {
      await db.ref(`attendance/${date}`).set(attData);
      toast('Présences sauvegardées !', 'ok');
    } catch(e) {
      toast('Sauvegardé localement', 'warn');
    }
  }

  /* ══════════════════════════════════════
    GALLERY
  ══════════════════════════════════════ */
  async function initGallery() {
    await loadGallery(currentGalleryBranch);
    await updateGalleryStats();
  }

  async function loadGallery(branch) {
    document.getElementById('galleryLoad').style.display = 'flex';
    document.getElementById('galleryGrid').innerHTML = '';

    try {
      const snap = await db.ref('gallery').orderByChild('branch').equalTo(branch).once('value');
      const items = [];
      if (snap.exists()) snap.forEach(c=>items.push({...c.val(),_id:c.key}));

      document.getElementById('galleryLoad').style.display = 'none';

      if (!items.length) {
        document.getElementById('galleryGrid').innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><i class="fas fa-images"></i><h4>Aucune photo</h4><p>Ajoutez des photos pour cette section</p></div>';
        return;
      }

      const grid = document.getElementById('galleryGrid');
      items.reverse().forEach(item => {
        const el = document.createElement('div');
        el.className = 'gallery-item';
        el.innerHTML = `
          <img src="${item.url||'https://via.placeholder.com/200/1a5ca8/fff?text=Photo'}" alt="${item.title||'Photo'}" loading="lazy">
          <div class="gallery-overlay">
            <div class="gallery-overlay-txt">${item.title||'Sans titre'}</div>
          </div>
        `;
        el.onclick = () => viewImage(item);
        grid.appendChild(el);
      });
    } catch(e) {
      document.getElementById('galleryLoad').style.display = 'none';
      document.getElementById('galleryGrid').innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><i class="fas fa-images"></i><h4>Galerie vide</h4><p>Ajoutez des photos pour cette section</p></div>';
    }
  }

  async function updateGalleryStats() {
    try {
      const snap = await db.ref('gallery').once('value');
      const stats = {maternelle:0,primaire:0,kimisagara:0,gisozi:0};
      if (snap.exists()) snap.forEach(c=>{const b=c.val().branch;if(stats[b]!==undefined)stats[b]++;});
      const gMaternelleEl = document.getElementById('gMaternelle');
      if (gMaternelleEl) gMaternelleEl.textContent = stats.maternelle;

      const gPrimaireEl = document.getElementById('gPrimaire');
      if (gPrimaireEl) gPrimaireEl.textContent = stats.primaire;

      const gKimisagaraEl = document.getElementById('gKimisagara');
      if (gKimisagaraEl) gKimisagaraEl.textContent = stats.kimisagara;

      const gGisoziEl = document.getElementById('gGisozi');
      if (gGisoziEl) gGisoziEl.textContent = stats.gisozi;
    } catch(e) {}
  }

  function switchBranch(branch, btn) {
    currentGalleryBranch = branch;
    document.querySelectorAll('.branch-tab').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    loadGallery(branch);
  }

  function viewImage(item) {
    toast(`📷 ${item.title||'Photo'}`, 'info');
  }

  function showUploadModal() { openModal('uploadModal'); }

  function previewImage(input) {
    if (input.files && input.files[0]) {
      const reader = new FileReader();
      reader.onload = e => {
        document.getElementById('imgPreviewSrc').src = e.target.result;
        document.getElementById('imgPreview').style.display = 'block';
      };
      reader.readAsDataURL(input.files[0]);
    }
  }

  async function uploadPhoto() {
    const file   = document.getElementById('fileInput').files[0];
    const branch = document.getElementById('uploadBranch').value;
    const title  = document.getElementById('uploadTitle').value||'Photo';
    const desc   = document.getElementById('uploadDesc').value;

    if (!file) { toast('Sélectionnez une image', 'warn'); return; }

    toast('Upload en cours…', 'info');

    try {
      const ref = stor.ref(`gallery/${Date.now()}_${file.name}`);
      const snapshot = await ref.put(file);
      const url = await snapshot.ref.getDownloadURL();

      await db.ref('gallery').push({ url, branch, title, desc, uploadedAt:Date.now() });
      toast('Photo uploadée !', 'ok');
      closeModal('uploadModal');
      loadGallery(branch);
      updateGalleryStats();
    } catch(e) {
      toast('Erreur upload — vérifiez les règles Firebase Storage', 'err');
    }
  }

  /* ══════════════════════════════════════
    ACTIVITIES
  ══════════════════════════════════════ */
  async function initActivities() {
    document.getElementById('actLoad').style.display = 'flex';
    try {
      const snap = await db.ref('activities').limitToLast(20).once('value');
      const acts = [];
      if (snap.exists()) snap.forEach(c=>acts.push({...c.val(),_id:c.key}));
      renderActivities(acts.reverse());
    } catch(e) {
      renderActivities([]);
    }
    document.getElementById('actLoad').style.display = 'none';
  }

  function renderActivities(acts) {
    const list = document.getElementById('actList');
    if (!acts.length) { list.innerHTML='<div class="empty-state"><i class="fas fa-calendar-alt"></i><h4>Aucune activité</h4><p>Créez votre première activité</p></div>'; return; }
    list.innerHTML = '';
    acts.forEach(a => {
      const el = document.createElement('div');
      el.style.cssText = 'display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-bottom:1px solid var(--bdr);';
      el.innerHTML = `
        <div style="width:42px;height:42px;background:var(--blue-bg);border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:1.1rem;">📚</div>
        <div style="flex:1;">
          <div style="font-size:.88rem;font-weight:700;">${a.title||'Activité'}</div>
          <div style="font-size:.74rem;color:var(--txt-lt);margin-top:2px;">${a.class||'Toutes classes'} • ${a.date||'—'}</div>
          <div style="font-size:.78rem;color:var(--txt-md);margin-top:4px;">${a.description||''}</div>
        </div>
        <button class="btn btn-red btn-sm" style="padding:5px 9px;" onclick="deleteActivity('${a._id}')"><i class="fas fa-trash"></i></button>
      `;
      list.appendChild(el);
    });
  }

  function showAddActivityModal() {
    populateClassDropdownsFromDb();
    openModal('addActModal');
  }

  async function saveActivity() {
    const title = document.getElementById('actTitle').value.trim();
    if (!title) { toast('Titre requis', 'warn'); return; }
    const data = {
      title, description:document.getElementById('actDesc').value,
      date:document.getElementById('actDate').value,
      class:document.getElementById('actClass').value,
      createdAt:Date.now()
    };
    try {
      await db.ref('activities').push(data);
      toast('Activité ajoutée !', 'ok');
      closeModal('addActModal');
      initActivities();
    } catch(e) { toast('Erreur de sauvegarde', 'err'); }
  }

  async function deleteActivity(id) {
    if (!confirm('Supprimer cette activité ?')) return;
    try { await db.ref(`activities/${id}`).remove(); initActivities(); } catch(e) {}
  }

  /* ══════════════════════════════════════
    MESSAGES
  ══════════════════════════════════════ */
  async function initMessages() {
    document.getElementById('msgLoad').style.display = 'flex';
    try {
      const teacherUid = getCurrentTeacherUid();
      const teacherName = ((currentTeacher?.name || `${currentTeacher?.firstName || ''} ${currentTeacher?.lastName || ''}`.trim()) || '').toLowerCase();

      if (!teacherUid && !teacherName) {
        renderMessages([]);
        document.getElementById('msgLoad').style.display = 'none';
        return;
      }

      const snap = await db.ref('messages').limitToLast(30).once('value');
      let msgs = [];
      if (snap.exists()) snap.forEach(c=>msgs.push({...c.val(),_id:c.key}));

      // Privacy filter: only keep messages linked to the logged-in teacher.
      if (teacherUid || teacherName) {
        msgs = msgs.filter(m => {
          const toUid = (m.toUid || '').toString();
          const fromUid = (m.fromUid || '').toString();
          const toName = (m.to || '').toString().toLowerCase();
          const fromName = (m.from || '').toString().toLowerCase();

          const uidMatch = !!teacherUid && (toUid === teacherUid || fromUid === teacherUid);
          const nameMatch = !!teacherName && (toName === teacherName || fromName === teacherName);
          return uidMatch || nameMatch;
        });
      }

      msgs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderMessages(msgs);
    } catch(e) { renderMessages([]); }
    document.getElementById('msgLoad').style.display = 'none';
  }

  function renderMessages(msgs) {
    const list = document.getElementById('msgList');
    if (!msgs.length) { list.innerHTML='<div class="empty-state"><i class="fas fa-inbox"></i><h4>Aucun message</h4><p>Votre boîte est vide</p></div>'; return; }
    list.innerHTML = '';
    msgs.forEach(m => {
      const isPending = (m.status || '').toString().toLowerCase() === 'pending';
      const el = document.createElement('div');
      el.style.cssText = `display:flex;align-items:flex-start;gap:12px;padding:12px;border-bottom:1px solid var(--bdr);cursor:pointer;background:${m.read?'transparent':'rgba(26,92,168,.04)'};`;
      el.innerHTML = `
        <div class="stu-ava" style="width:34px;height:34px;font-size:.65rem;">${ini(m.from||'?')}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:.86rem;font-weight:${m.read?'600':'800'};">${m.from||'—'}</div>
          <div style="font-size:.78rem;font-weight:${m.read?'500':'700'};color:var(--txt);display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span>${m.subject||'—'}</span>
            ${isPending ? '<span class="bdg bdg-warn">Demande en attente</span>' : ''}
          </div>
          <div style="font-size:.72rem;color:var(--txt-lt);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${m.body||''}</div>
        </div>
        <div style="font-size:.65rem;color:var(--txt-lt);white-space:nowrap;">${new Date(m.createdAt||0).toLocaleDateString('fr-FR')}</div>
      `;
      el.onclick = () => { db.ref(`messages/${m._id}/read`).set(true); el.style.background='transparent'; el.querySelector('div:nth-child(2)>div:first-child').style.fontWeight='600'; };
      list.appendChild(el);
    });
  }

  async function loadTeacherRecipientsForMessage() {
    const select = document.getElementById('msgToTeacher');
    if (!select) return [];

    select.innerHTML = '<option value="">Chargement des enseignants…</option>';

    try {
      const currentUid = getCurrentTeacherUid();
      const snap = await db.ref('users').once('value');
      const recipients = [];

      if (snap.exists()) {
        snap.forEach(child => {
          const uid = child.key;
          const userData = child.val() || {};
          const role = (userData.role || '').toString().toLowerCase().trim();
          if (role !== 'teacher') return;
          if (currentUid && uid === currentUid) return;

          const name = userData.name
            || `${userData.firstName || ''} ${userData.lastName || ''}`.trim()
            || userData.displayName
            || userData.email
            || 'Enseignant';

          recipients.push({
            uid,
            name,
            email: userData.email || ''
          });
        });
      }

      recipients.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
      messageTeacherRecipients = recipients;

      if (!recipients.length) {
        select.innerHTML = '<option value="">Aucun enseignant disponible</option>';
        return [];
      }

      select.innerHTML = '<option value="">Choisir un enseignant…</option>';
      recipients.forEach(teacher => {
        const option = document.createElement('option');
        option.value = teacher.uid;
        option.textContent = teacher.email ? `${teacher.name} (${teacher.email})` : teacher.name;
        select.appendChild(option);
      });

      return recipients;
    } catch (error) {
      console.error('Erreur chargement destinataires enseignants:', error);
      messageTeacherRecipients = [];
      select.innerHTML = '<option value="">Erreur de chargement</option>';
      return [];
    }
  }

  function showComposeModal() {
    openModal('composeModal');
    loadTeacherRecipientsForMessage();
  }

  async function sendComposeMessage() {
    const toUid = document.getElementById('msgToTeacher').value;
    const sub = document.getElementById('msgSubject').value.trim();
    const body = document.getElementById('msgBody').value;
    if (!toUid || !sub) { toast('Destinataire enseignant et sujet requis', 'warn'); return; }

    const recipient = messageTeacherRecipients.find(t => t.uid === toUid);
    if (!recipient) {
      toast('Destinataire invalide. Rechargez la liste.', 'warn');
      await loadTeacherRecipientsForMessage();
      return;
    }

    const fromUid = getCurrentTeacherUid() || auth.currentUser?.uid || '';
    const fromName = currentTeacher?.name
      || `${currentTeacher?.firstName || ''} ${currentTeacher?.lastName || ''}`.trim()
      || auth.currentUser?.displayName
      || 'Enseignant';

    const confirmed = confirm(`Envoyer d'abord une demande de message a ${recipient.name} ?`);
    if (!confirmed) return;

    const now = Date.now();
    const requestKey = `${fromUid || 'teacher'}_${toUid}`;

    try {
      const requestRef = db.ref(`message_requests/${requestKey}`);
      const existingRequest = await requestRef.once('value');
      const existingStatus = (existingRequest.val() && existingRequest.val().status) || '';

      if (existingRequest.exists() && existingStatus === 'pending') {
        toast('Une demande est deja en attente pour cet enseignant.', 'warn');
        return;
      }

      await requestRef.set({
        requestKey,
        type: 'message_request',
        fromUid,
        fromName,
        toUid,
        toName: recipient.name,
        toEmail: recipient.email || '',
        subject: sub,
        body,
        status: 'pending',
        createdAt: now,
        updatedAt: now
      });

      await db.ref('notifications').push({
        type: 'message_request',
        title: 'Nouvelle demande de message',
        message: `${fromName} souhaite vous envoyer un message: ${sub}`,
        teacherId: toUid,
        targetRole: 'teacher',
        fromUid,
        fromName,
        createdAt: now,
        read: false
      });

      await db.ref('messages').push({
        type: 'message_request',
        requestKey,
        status: 'pending',
        fromUid,
        from: fromName,
        toUid,
        to: recipient.name,
        subject: sub,
        body,
        createdAt: now,
        read: false
      });

      toast('Demande envoyee. Le destinataire recevra une notification popup.', 'ok');
      closeModal('composeModal');
      document.getElementById('msgToTeacher').value = '';
      document.getElementById('msgSubject').value = '';
      document.getElementById('msgBody').value = '';
      initMessages();
    } catch(e) { toast('Erreur envoi', 'err'); }
  }

  async function markAllInboxRead() {
    try {
      const teacherUid = getCurrentTeacherUid();
      const teacherName = ((currentTeacher?.name || `${currentTeacher?.firstName || ''} ${currentTeacher?.lastName || ''}`.trim()) || '').toLowerCase();
      const snap = await db.ref('messages').once('value');
      const updates = {};
      if (snap.exists()) {
        snap.forEach(c => {
          const m = c.val() || {};
          const toUid = (m.toUid || '').toString();
          const fromUid = (m.fromUid || '').toString();
          const toName = (m.to || '').toString().toLowerCase();
          const fromName = (m.from || '').toString().toLowerCase();
          const uidMatch = !!teacherUid && (toUid === teacherUid || fromUid === teacherUid);
          const nameMatch = !!teacherName && (toName === teacherName || fromName === teacherName);
          if (uidMatch || nameMatch) {
            updates[`messages/${c.key}/read`] = true;
          }
        });
      }
      await db.ref().update(updates);
      toast('Tous les messages marqués comme lus', 'ok');
      initMessages();
    } catch(e) {}
  }

  /* ══════════════════════════════════════
    BULLETIN FORM
  ══════════════════════════════════════ */
  function initBulletinForm() {
    const typeSelect = document.getElementById('bulletinTypeSelect');
    if (typeSelect && !typeSelect.value) typeSelect.value = 'maternelle';
    switchBulletinType(typeSelect ? typeSelect.value : 'maternelle');

    renderNotesForm();
    renderConduiteForm();
    loadStudentList();
    // Pre-fill enseignant with current teacher
    if (currentTeacher) {
      const teacherName = currentTeacher.name || `${currentTeacher.firstName||''} ${currentTeacher.lastName||''}`.trim() || 'Enseignant';
      document.getElementById('bEnseignant').value = teacherName;
    }
  }

  function switchBulletinType(type) {
    const safeType = type === 'primaire' ? 'primaire' : 'maternelle';
    const matFlow = document.getElementById('bulletinMaternelleFlow');
    const priFlow = document.getElementById('bulletinPrimaireFlow');
    const titleEl = document.getElementById('bulletinPageTitle');
    const subEl = document.getElementById('bulletinPageSub');
    const selectEl = document.getElementById('bulletinTypeSelect');

    if (selectEl && selectEl.value !== safeType) selectEl.value = safeType;
    if (matFlow) matFlow.style.display = safeType === 'maternelle' ? 'block' : 'none';
    if (priFlow) priFlow.style.display = safeType === 'primaire' ? 'block' : 'none';

    if (titleEl) titleEl.textContent = safeType === 'maternelle' ? 'Bulletin Maternelle' : 'Bulletin Primaire';
    if (subEl) subEl.textContent = safeType === 'maternelle'
      ? 'Modèle officiel Eden Family School • Conforme au PDF'
      : 'Modèle primaire • Formulaire dédié';
  }

  function openPrimaryBulletinForm() {
    window.location.href = './bulletin_primaire.html';
  }

  function populateClassFilter() {
    const select = document.getElementById('bFilterCls');
    if (!select) return;

    // Keep the hardcoded maternelle options since degree is auto-computed
    // The filter is now based on class niveau (N1, N2, N3), not individual classes
    select.innerHTML = `
      <option value="">Toutes classes</option>
      <option value="N1">Maternelle 1 (N1)</option>
      <option value="N2">Maternelle 2 (N2)</option>
      <option value="N3">Maternelle 3 (N3)</option>
    `;
  }

  /* Student list for bulletin */
  async function loadStudentList() {
    document.getElementById('bStuLoad').style.display = 'flex';
    document.getElementById('bStuList').innerHTML = '';

    if (!allStudents.length) {
      try {
        const snap = await db.ref('students').once('value');
        allStudents = [];
        if (snap.exists()) {
          snap.forEach(child=>{
            const s=child.val();
            s._id=child.key;
            // Auto-compute degree if not present
            if (!s.degre && !s.degree) {
              s.degre = computeStudentDegree(s.classes || s.classe) || '—';
            }
            allStudents.push(s);
          });
        }
      } catch(e) {
        allStudents = getDemoStudents();
        toast('Mode démo', 'warn');
      }
    }

    // Convertit les formats de classe Firebase (texte, tableau ou objet) en texte sûr.
    const studentClassText = value => {
      if (Array.isArray(value)) return value.map(v => String(v ?? '')).join(' ');
      if (value && typeof value === 'object') {
        return Object.entries(value)
          .filter(([key, val]) => val === true || val === 1 || val === 'true')
          .map(([key]) => key).join(' ') || Object.values(value).map(v => String(v ?? '')).join(' ');
      }
      return String(value ?? '');
    };

    // Filter to maternelle and validate teacher access
    filteredStudents = allStudents.filter(s => {
      const cls = studentClassText(s.classes ?? s.classe ?? s.class ?? '').toUpperCase();

      // Filter by maternelle (N classes only)
      if (!cls.startsWith('N')) return false;

      // Teacher access control validation
      if (currentTeacher) {
        const studentTeacherId = s.teacherId || s.teacher_id || '';
        const studentBranch = (s.branch || s.schoolBranch || '').toString().trim().toLowerCase();
        const studentClasses = studentClassText(s.classes ?? s.classe ?? s.class ?? '').trim();

        const teacherUid = currentTeacher.uid || currentTeacher.id || '';
        const teacherBranch = (currentTeacher.branch || currentTeacher.schoolBranch || '').toString().trim().toLowerCase();
        const teacherClasses = getTeacherClasses(currentTeacher);

        // Rule 1: Check if student.teacherId matches teacher.uid
        if (studentTeacherId && studentTeacherId !== teacherUid) return false;

        // Rule 2: Check if student.branch matches teacher.branch
        if (studentBranch && teacherBranch && studentBranch !== teacherBranch) return false;

        // Rule 3: Check if student.classes matches teacher.classes (if teacher has classes assigned)
        const hasTeacherClasses = teacherClasses.some(c => c && c.length > 0);
        if (hasTeacherClasses && !areClassesCompatible(studentClasses, teacherClasses)) return false;
      }

      return true;
    });

    if (!filteredStudents.length && currentTeacher) {
      // Fallback: if no students pass all filters, show all Maternelle students assigned to teacher
      filteredStudents = allStudents.filter(s => {
        const cls = studentClassText(s.classes ?? s.classe ?? s.class ?? '').toUpperCase();
        if (!cls.startsWith('N')) return false;

        const studentTeacherId = s.teacherId || s.teacher_id || '';
        const teacherUid = currentTeacher.uid || currentTeacher.id || '';

        return studentTeacherId === teacherUid;
      });
    }

    // Last resort fallback
    if (!filteredStudents.length) {
      filteredStudents = allStudents.filter(s => {
        const cls = studentClassText(s.classes ?? s.classe ?? s.class ?? '').toUpperCase();
        return cls.startsWith('N');
      });
    }

    // Keep the authorized bulletin scope as the search source.
    bulletinStudents = [...filteredStudents];

    document.getElementById('bStuLoad').style.display = 'none';
    populateClassFilter();
    renderBulletinStudentList();
  }

  function filterStudentList() {
    const normalize = (value) => (value || '')
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    const q = normalize(document.getElementById('bStuSearch')?.value || '');
    const source = Array.isArray(bulletinStudents) && bulletinStudents.length
      ? bulletinStudents
      : filteredStudents;

    // Filter only inside the already authorized bulletin scope.
    filteredStudents = source.filter(s => {
      const composedName = `${s.firstName || s.prenom || ''} ${s.lastName || s.nom || ''}`.trim();
      const fallbackName = (s.name || '').trim();
      const name = normalize(composedName || fallbackName);
      return !q || name.includes(q);
    });

    renderBulletinStudentList();
  }

  function renderBulletinStudentList() {
    const list = document.getElementById('bStuList');
    if (!list) return;

    if (!filteredStudents.length) {
      list.innerHTML = '<div class="empty-state" style="padding:16px;"><i class="fas fa-user-slash"></i><h4>Aucun élève</h4><p>Vérifiez les filtres</p></div>';
      return;
    }

    list.innerHTML = '';
    filteredStudents.forEach(s => {
      const name = `${s.firstName||s.prenom||''} ${s.lastName||s.nom||''}`.trim()||s.name||'Inconnu';

      const el   = document.createElement('div');
      el.className = 'stu-item' + (selectedStudent&&selectedStudent._id===s._id?' selected':'');
      el.onclick   = () => selectBulletinStudent(s, el);
      el.innerHTML = `
        <div class="stu-ava" style="font-size:.68rem;">${ini(name)}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:.86rem;font-weight:700;">${name}</div>
        </div>
        <i class="fas fa-check-circle" style="color:var(--blue);display:${selectedStudent&&selectedStudent._id===s._id?'block':'none'};"></i>
      `;
      list.appendChild(el);
    });
  }

  function selectBulletinStudent(s, el) {
    // Build clean student object with safe fallbacks
    const studentName = `${s.firstName||s.prenom||''} ${s.lastName||s.nom||''}`.trim() || s.name || 'Élève inconnu';
    const studentClass = s.classes || s.classe || '';
    const studentBranch = s.branch || s.schoolBranch || '';

    // Store selected student with all required fields
    selectedStudent = {
      _id: s._id || s.id || '',
      id: s.id || s._id || '',
      firstName: s.firstName || s.prenom || '',
      lastName: s.lastName || s.nom || '',
      name: studentName,
      classes: studentClass,
      classe: studentClass,
      branch: studentBranch,
      schoolBranch: studentBranch,
      degre: s.degre || s.degree || '',
      teacherId: s.teacherId || '',
      ...s
    };

    // Debug logging
    console.log('✅ Student selected:', selectedStudent);
    console.log('📋 Student data:', { name: studentName, class: studentClass, branch: studentBranch });

    // Load existing trimestres for this student
    loadExistingTrimestresForStudent(selectedStudent);

    // Update UI
    document.querySelectorAll('#bStuList .stu-item').forEach(i=>{ i.classList.remove('selected'); i.querySelector('i.fa-check-circle').style.display='none'; });
    el.classList.add('selected');
    el.querySelector('i.fa-check-circle').style.display = 'block';

    const clsName = getClassName(studentClass);

    // Update selection info display - branch instead of degree
    const bSelAvaEl = document.getElementById('bSelAva');
    if (bSelAvaEl) bSelAvaEl.textContent = ini(studentName);

    const bSelNameEl = document.getElementById('bSelName');
    if (bSelNameEl) bSelNameEl.textContent = studentName;

    const bSelMetaEl = document.getElementById('bSelMeta');
    if (bSelMetaEl) bSelMetaEl.textContent = `Classe: ${clsName} • Branche: ${studentBranch}`;

    const bSelClassEl = document.getElementById('bSelClass');
    if (bSelClassEl) bSelClassEl.textContent = clsName;

    const bSelBranchEl = document.getElementById('bSelBranch');
    if (bSelBranchEl) bSelBranchEl.textContent = studentBranch;

    const bSelInfoEl = document.getElementById('bSelInfo');
    if (bSelInfoEl) bSelInfoEl.style.display = 'block';

    // Auto-fill teacher name
    if (currentTeacher) {
      const teacherName = currentTeacher.name || `${currentTeacher.firstName||''} ${currentTeacher.lastName||''}`.trim() || 'Enseignant';
      const bEnseignantEl = document.getElementById('bEnseignant');
      if (bEnseignantEl) bEnseignantEl.value = teacherName;
    }

    // Auto-fill student data in bulletin preview
    const bulNomEl = document.getElementById('bulNom');
    if (bulNomEl) bulNomEl.textContent = studentName;

    const bulClasseEl = document.getElementById('bulClasse');
    if (bulClasseEl) bulClasseEl.textContent = clsName;

    if (currentTeacher) {
      const teacherName = currentTeacher.name || `${currentTeacher.firstName||''} ${currentTeacher.lastName||''}`.trim() || '—';
      const bulEnsEl = document.getElementById('bulEns');
      if (bulEnsEl) bulEnsEl.textContent = teacherName;
    }

    toast(`${studentName} sélectionné(e)`, 'ok');
  }

  function goToNotes() {
    if (!selectedStudent) { toast('Sélectionnez un élève', 'warn'); return; }
    const tri = document.getElementById('bTrimestre')?.value;
    if (tri === 'BN') {
      generateAnnualForCurrentStudent();
      return;
    }
    switchBulletinTab('t-notes');
  }

  function hasLocalBulletinDraft() {
    const hasNotes = Object.entries(BULLETIN.notes || {}).some(([key, entry]) => {
      if (normalize(key) === 'application') return false;
      if (!entry || typeof entry !== 'object') return false;
      const tj = parseFloat(entry.tj);
      const ex = parseFloat(entry.ex);
      return !isNaN(tj) || !isNaN(ex);
    });

    const hasConduct = Object.values(BULLETIN.conduite || {}).some(v => !!(v && v.toString().trim()));
    const hasComment = !!(BULLETIN.commentaire && BULLETIN.commentaire.toString().trim());
    return hasNotes || hasConduct || hasComment;
  }

  /* NOTES FORM */
  function renderNotesForm() {
    const c = document.getElementById('notesContainer');
    if (!c) return;
    c.innerHTML = '';

    BRANCHES.forEach(b => {
      // Application est calculée automatiquement : aucune saisie manuelle TJ/EX.
      if (b.id === 'Application') return;
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:1fr 60px 60px 55px 55px 52px;gap:6px;align-items:center;padding:9px 0;border-bottom:1px solid var(--bdr);';
      row.innerHTML = `
        <div style="font-size:.84rem;font-weight:700;">${b.label.replace('\n',' ')}</div>
        <input type="number" class="gi" id="n-${b.id}-tj" min="0" max="100" step="1" placeholder="TJ" oninput="onNote('${b.id}','tj',this)">
        <input type="number" class="gi" id="n-${b.id}-ex" min="0" max="100" step="1" placeholder="EX" oninput="onNote('${b.id}','ex',this)">
        <div class="grade-badge gb-nd" id="gtj-${b.id}" style="font-size:.62rem;">—</div>
        <div class="grade-badge gb-nd" id="gex-${b.id}" style="font-size:.62rem;">—</div>
        <div class="grade-badge gb-nd" id="gfin-${b.id}" style="font-size:.62rem;">—</div>
      `;
      c.appendChild(row);
    });
  }

  function onNote(branchId, type, input) {
    if (normalize(branchId) === 'application') { input.value = ''; return; }
    const v = parseFloat(input.value);
    const g = numToGrade(isNaN(v)?null:v);
    input.classList.remove('g-ex','g-go','g-av','g-fa');
    if (g==='E')     input.classList.add('g-ex');
    else if (g==='TB') input.classList.add('g-go');
    else if (g==='B')  input.classList.add('g-av');
    else if (g==='Effort') input.classList.add('g-fa');

    const badgeId = type==='tj' ? `gtj-${branchId}` : `gex-${branchId}`;
    const badge = document.getElementById(badgeId);
    if (badge) { badge.textContent=g||'—'; badge.className=`grade-badge ${gradeColor(g)}`; }

    if (!BULLETIN.notes[branchId]) BULLETIN.notes[branchId]={};
    BULLETIN.notes[branchId][type] = isNaN(v)?null:v;

    // Compute average grade for branch
    const tjEl = document.getElementById(`n-${branchId}-tj`);
    const exEl = document.getElementById(`n-${branchId}-ex`);
    const tj = parseFloat(tjEl?.value);
    const ex = parseFloat(exEl?.value);
    let avgG = null;
    if (!isNaN(tj) && !isNaN(ex)) avgG = numToGrade((tj+ex)/2);
    else if (!isNaN(tj)) avgG = numToGrade(tj);
    else if (!isNaN(ex)) avgG = numToGrade(ex);
    const finBadge = document.getElementById(`gfin-${branchId}`);
    if (finBadge) { finBadge.textContent=avgG||'—'; finBadge.className=`grade-badge ${gradeColor(avgG)}`; }
  }

  function gradeColor(grade) {
    if (!grade) return 'gb-nd';
    switch(grade) {
      case 'E': return 'gb-e';
      case 'TB': return 'gb-tb';
      case 'B': return 'gb-b';
      case 'Effort': return 'gb-ef';
      default: return 'gb-nd';
    }
  }

  /* CONDUITE FORM */
  function renderConduiteForm() {
    const c = document.getElementById('conduiteContainer');
    if (!c) return;
    c.innerHTML = '';
    CONDUITE_ITEMS.forEach((item, idx) => {
      const div = document.createElement('div');
      div.className = 'conduct-item';
      div.innerHTML = `
        <div class="conduct-lbl">${item}</div>
        <div class="conduct-sel">
          <button class="cs-btn E"  onclick="selConduct(this,'c${idx}')">E</button>
          <button class="cs-btn TB" onclick="selConduct(this,'c${idx}')">TB</button>
          <button class="cs-btn B"  onclick="selConduct(this,'c${idx}')">B</button>
        </div>
      `;
      c.appendChild(div);
    });
  }

  function selConduct(btn, key) {
    const parent = btn.closest('.conduct-sel');
    parent.querySelectorAll('.cs-btn').forEach(b=>b.classList.remove('sel'));
    btn.classList.add('sel');
    const val = btn.textContent.trim();
    BULLETIN.conduite[key] = val;
    if (key==='app') BULLETIN.application = val;
  }

  /* LOAD EXISTING TRIMESTERS FOR STUDENT */
  async function loadExistingTrimestresForStudent(student) {
    try {
      if (!ensureOnlineForFirebase('charger les trimestres')) return;

      if (!student || !student._id || !student.classes) {
        console.warn('⚠️ Cannot load trimestres: missing student data');
        return;
      }

      const className = normalize(student.classes || student.classe);
      const studentBranch = (student.branch || student.schoolBranch || '').toLowerCase();
      const teacherBranch = (currentTeacher?.branch || currentTeacher?.schoolBranch || '').toLowerCase();
      const pathBranch = (teacherBranch || studentBranch || 'maternelle').toLowerCase();
      const classKey = normalizeClassKey(className);

      const candidateRoots = getBulletinCandidatePaths(pathBranch, className);
      const legacyPath = `bulletins_${pathBranch}_${classKey.toLowerCase()}`;

      console.log('🔍 Loading existing bulletins from candidates:', candidateRoots, 'legacy:', legacyPath, 'for student:', student._id);

      let snapshot = null;
      for (const root of [...candidateRoots, legacyPath]) {
        const candidate = await db.ref(root).once('value');
        if (candidate.exists()) {
          snapshot = candidate;
          break;
        }
      }
      const data = (snapshot && snapshot.exists()) ? snapshot.val() : {};

      const normalizeTrimValue = (value, fallbackKey = '') => {
        const raw = (value ?? '').toString().trim().toUpperCase();
        if (raw === 'BN' || raw === 'ANNUEL' || raw === 'ANNUAL') return 'BN';
        if (raw === '1' || raw === 'T1') return '1';
        if (raw === '2' || raw === 'T2') return '2';
        if (raw === '3' || raw === 'T3') return '3';

        const keySuffix = (fallbackKey || '').toString().split('_').pop().toUpperCase();
        if (keySuffix === 'BN') return 'BN';
        if (keySuffix === '1' || keySuffix === '2' || keySuffix === '3') return keySuffix;

        return '1';
      };

      // Find all bulletins for this student
      const existingBulletins = Object.entries(data)
        .filter(([key, b]) => b && b.studentId === student._id)
        .map(([key, b]) => ({
          trimester: normalizeTrimValue(b.trimester || b.trimestre, key),
          key: key
        }));

      console.log('✅ Found existing trimesters:', existingBulletins.map(b => b.trimester));

      // Update trimester selector with existing trimesters
      const trimesterSelect = document.getElementById('bTrimestre');
      if (trimesterSelect && existingBulletins.length > 0) {
        // Keep option values 1, 2, 3 but mark existing ones
        const options = trimesterSelect.querySelectorAll('option');
        options.forEach(opt => {
          const trimValue = normalizeTrimValue(opt.value);
          const exists = existingBulletins.some(b => b.trimester === trimValue);
          const baseLabel = (opt.getAttribute('data-base-label') || opt.textContent || '').replace(/\s*✓\s*\(existant\)\s*$/, '');
          opt.setAttribute('data-base-label', baseLabel);
          if (trimValue === 'BN') {
            opt.textContent = `Bulletin Annuel (BN)${exists ? ' ✓ (existant)' : ''}`;
          } else {
            opt.textContent = `${baseLabel}${exists ? ' ✓ (existant)' : ''}`;
          }
        });
      }

    } catch (error) {
      console.error('❌ Error loading existing trimesters:', error);
      if (isFirebaseNetworkError(error)) {
        toast('Connexion Firebase indisponible: trimestres non chargés.', 'err');
      }
    }
  }

  /* LOAD EXISTING BULLETIN DATA */
  async function loadExistingBulletinData(student, trimester) {
    try {
      if (!ensureOnlineForFirebase('charger le bulletin')) return false;

      if (!student || !student._id || !student.classes) {
        console.warn('⚠️ Cannot load bulletin: missing student data');
        return false;
      }

      const className = normalize(student.classes || student.classe);
      const studentBranch = (student.branch || student.schoolBranch || '').toLowerCase();
      const teacherBranch = (currentTeacher?.branch || currentTeacher?.schoolBranch || '').toLowerCase();
      const pathBranch = (teacherBranch || studentBranch || 'maternelle').toLowerCase();

      // Must resolve path by branch explicitly
      const explicitPath = pathBranch.includes('kimisagara')
        ? `bulletins/maternelle/kimisagara/${normalizeClassKey(className).toLowerCase()}/${student._id}_${trimester}`
        : `bulletins_maternelle_${normalizeClassKey(className).toLowerCase()}/${student._id}_${trimester}`;

      const candidatePaths = getBulletinEntryCandidatePaths(pathBranch, className, student._id, trimester);
      const legacyPath = `bulletins_${pathBranch}_${normalizeClassKey(className).toLowerCase()}/${student._id}_${trimester}`;

      const pathsToCheck = [explicitPath, ...candidatePaths, legacyPath].filter((v, i, a) => a.indexOf(v) === i);

      console.log('📥 Loading existing bulletin from paths:', pathsToCheck);

      let snapshot = null;
      for (const p of pathsToCheck) {
        const candidate = await db.ref(p).once('value');
        if (!candidate || !candidate.exists()) {
          console.log('ℹ️ No bulletin at path:', p);
          continue;
        }
        snapshot = candidate;
        console.log('✅ Found bulletin at path:', p);
        break;
      }

      if (!snapshot || !snapshot.exists()) {
        console.log('ℹ️ No existing bulletin found, create new one');
        return null;
      }

      const existingData = snapshot.val();
      console.log('✅ Found existing bulletin:', existingData);

      // Populate BULLETIN object with existing data
      BULLETIN.notes = migrateBulletinData(existingData.skills || {});
      BULLETIN.commentaire = existingData.appreciation || '';
      BULLETIN.conduite = existingData.conduct || existingData.conduite || {}; // Load conduct data
      BULLETIN.trimestre = existingData.trimester || trimester;
      BULLETIN.annee = existingData.annee || new Date().getFullYear();
      BULLETIN.enseignant = existingData.teacherName || existingData.teacher || '';

      // Update form fields with existing data
      const commentaireEl = document.getElementById('bCommentaire');
      if (commentaireEl) commentaireEl.value = BULLETIN.commentaire;

      const enseignantEl = document.getElementById('bEnseignant');
      if (enseignantEl) enseignantEl.value = BULLETIN.enseignant;

      const trimestresEl = document.getElementById('bTrimestre');
      if (trimestresEl) trimestresEl.value = BULLETIN.trimestre;

      // Regenerate forms to show loaded data
      renderNotesForm();
      renderConduiteForm();

      // Repopulate grades in notes form
      Object.entries(BULLETIN.notes).forEach(([branchId, grades]) => {
        if (grades && typeof grades === 'object') {
          if (grades.tj !== undefined && grades.tj !== null) {
            const tjEl = document.getElementById(`n-${branchId}-tj`);
            if (tjEl) tjEl.value = grades.tj;
          }
          if (grades.ex !== undefined && grades.ex !== null) {
            const exEl = document.getElementById(`n-${branchId}-ex`);
            if (exEl) exEl.value = grades.ex;
          }
        }
      });

      // Repopulate conduct grades by selecting the grade buttons
      Object.entries(BULLETIN.conduite).forEach(([key, grade]) => {
        const idx = key.substring(1); // Extract index from 'c0', 'c1', etc.
        const buttons = document.querySelectorAll('.conduct-item')[idx]?.querySelectorAll('.cs-btn');
        if (buttons) {
          buttons.forEach(btn => {
            if (btn.textContent.trim() === grade) {
              btn.click();
            }
          });
        }
      });

      console.log('📋 Form fields updated with existing data');
      toast('Bulletin existant chargé!', 'ok');
      return true;

    } catch (error) {
      console.error('❌ Error loading existing bulletin:', error);
      if (isFirebaseNetworkError(error)) {
        toast('Connexion Firebase indisponible: bulletin non chargé.', 'err');
      }
      return false;
    }
  }

  /* GENERATE BULLETIN */
  async function generateBulletin() {
    console.log("generateBulletin called");
    console.log("selectedStudent:", selectedStudent);
    console.log("currentTeacher:", currentTeacher);

    if (!selectedStudent) {
      console.log("generateBulletin: no selectedStudent, returning");
      toast('Aucun élève sélectionné', 'warn');
      switchBulletinTab('t-eleve');
      return;
    }

    const fullName = `${selectedStudent.firstName||selectedStudent.prenom||''} ${selectedStudent.lastName||selectedStudent.nom||''}`.trim()||selectedStudent.name||'—';
    const cls   = selectedStudent.classes||selectedStudent.classe||'—';
    // Compute degree if not already set
    const degre = selectedStudent.degre||selectedStudent.degree||computeStudentDegree(cls)||'—';

    console.log("generateBulletin: student data - name:", fullName, "class:", cls, "degree:", degre);

    const bTrimestreEl = document.getElementById('bTrimestre');
    const bAnneeEl = document.getElementById('bAnnee');
    const bCommentaireEl = document.getElementById('bCommentaire');

    BULLETIN.trimestre = bTrimestreEl ? bTrimestreEl.value : BULLETIN.trimestre;
    BULLETIN.annee = bAnneeEl ? bAnneeEl.value : BULLETIN.annee;
    BULLETIN.commentaire = bCommentaireEl ? bCommentaireEl.value : BULLETIN.commentaire;

    if (!bTrimestreEl) console.warn('generateBulletin: bTrimestre element not found');
    if (!bAnneeEl) console.warn('generateBulletin: bAnnee element not found');
    if (!bCommentaireEl) console.warn('generateBulletin: bCommentaire element not found');

    // Load existing bulletin ONLY when no local draft is being edited.
    // This prevents overwriting freshly entered T1 notes before generation.
    const hasDraft = hasLocalBulletinDraft();
    if (!hasDraft) {
      console.log('🔍 Checking for existing bulletin...');
      await loadExistingBulletinData(selectedStudent, BULLETIN.trimestre);
    } else {
      console.log('📝 Local draft detected: keep current form values, skip remote overwrite.');
    }
    const bEnseignantEl = document.getElementById('bEnseignant');
    BULLETIN.enseignant = bEnseignantEl ? bEnseignantEl.value : BULLETIN.enseignant;
    if (!bEnseignantEl) console.warn('generateBulletin: bEnseignant element not found');

    const anneeDisplay = (BULLETIN.annee || '').toString().replace('-','–');
    const tri = BULLETIN.trimestre;

    console.log("generateBulletin: bulletin data - trimestre:", tri, "annee:", anneeDisplay, "enseignant:", BULLETIN.enseignant);

    // Header - check elements exist before setting textContent
    const bulAnneeEl = document.getElementById('bulAnnee');
    if (bulAnneeEl) {
      bulAnneeEl.textContent = `ANNÉE SCOLAIRE ${anneeDisplay}`;
      console.log("generateBulletin: set bulAnnee to:", `ANNÉE SCOLAIRE ${anneeDisplay}`);
    } else {
      console.log("generateBulletin: bulAnnee element not found");
    }

    const bulAnnee2El = document.getElementById('bulAnnee2');
    if (bulAnnee2El) bulAnnee2El.textContent = anneeDisplay;

    const bulNomEl = document.getElementById('bulNom');
    if (bulNomEl) bulNomEl.textContent = fullName;

    const bulDegreEl = document.getElementById('bulDegre');
    if (bulDegreEl) bulDegreEl.textContent = degre;

    const bulEnsEl = document.getElementById('bulEns');
    if (bulEnsEl) bulEnsEl.textContent = BULLETIN.enseignant||'—';

    const bulClasseEl = document.getElementById('bulClasse');
    if (bulClasseEl) bulClasseEl.textContent = cls;

    const bulBrancheEl = document.getElementById('bulBranche');
    if (bulBrancheEl) bulBrancheEl.textContent = selectedStudent.branch || selectedStudent.schoolBranch || '—';

    const bulCommentaireEl = document.getElementById('bulCommentaire');
    if (bulCommentaireEl) bulCommentaireEl.textContent = BULLETIN.commentaire||' ';

    // Build multi-trimester preview data:
    // - Current trimester uses local draft (BULLETIN.notes)
    // - Previous trimesters are loaded from Firebase when available
    const previewBulletinsByTri = {};
    const currentTri = (tri || '').toString().toUpperCase();
    const studentIdForPreview = selectedStudent._id || selectedStudent.id;
    const classForPreview = (selectedStudent.classes || selectedStudent.classe || cls || '').toString().trim();
    const branchForPreview = (
      currentTeacher?.branch
      || currentTeacher?.schoolBranch
      || selectedStudent.branch
      || selectedStudent.schoolBranch
      || 'maternelle'
    ).toString().trim().toLowerCase();

    const shouldLoadTri = (targetTri) => {
      if (currentTri === 'BN') return ['1', '2', '3'].includes(targetTri);
      if (currentTri === '2') return targetTri === '1';
      if (currentTri === '3') return targetTri === '1' || targetTri === '2';
      return false;
    };

    if (studentIdForPreview && classForPreview) {
      for (const targetTri of ['1', '2', '3']) {
        if (!shouldLoadTri(targetTri)) continue;
        try {
          const found = await fetchStudentTrimesterBulletin(studentIdForPreview, classForPreview, branchForPreview, targetTri);
          if (found && found.data) {
            previewBulletinsByTri[targetTri] = found.data;
            console.log(`✅ Trimestre ${targetTri} chargé pour aperçu depuis:`, found.path);
          } else {
            console.log(`ℹ️ Aucun bulletin trouvé pour T${targetTri} (aperçu multi-trimestres)`);
          }
        } catch (e) {
          console.warn(`⚠️ Impossible de charger T${targetTri} pour l'aperçu:`, e?.message || e);
        }
      }
    }

    // Always use local draft for the active trimester in preview
    if (['1', '2', '3'].includes(currentTri)) {
      previewBulletinsByTri[currentTri] = {
        ...(previewBulletinsByTri[currentTri] || {}),
        skills: BULLETIN.notes || {}
      };
    }

    // Calcul automatique depuis les cotations réelles : tous les tests TJ + l'examen,
    // même lorsqu'il y a 2, 3 ou davantage de tests dans une matière.
    const applicationAverages = await Promise.all(['1', '2', '3'].map(async targetTri => {
      try {
        const average = await calculateApplicationAverageFromCotation(
          studentIdForPreview, (classForPreview || '').split('_')[0], targetTri, branchForPreview, BULLETIN.annee
        );
        return [targetTri, average];
      } catch (error) {
        console.warn('Application moyenne indisponible pour T' + targetTri, error);
        return [targetTri, null];
      }
    }));
    applicationAverages.forEach(([targetTri, average]) => {
      if (average !== null && Number.isFinite(average)) {
        previewBulletinsByTri[targetTri] = {
          ...(previewBulletinsByTri[targetTri] || {}),
          applicationAverage: average
        };
      }
    });

    const getTriSkills = (targetTri) => {
      const triData = previewBulletinsByTri[targetTri] || {};
      return migrateBulletinData(triData.skills || {});
    };

    const toKindergartenGrade = (rawValue) => {
      const code = normalizeGradeCode(rawValue);
      if (code) return code;
      return numToGrade(rawValue);
    };

    // Subjects
    const tbody = document.getElementById('bulSubjectsBody');
    if (!tbody) {
      console.log("generateBulletin: bulSubjectsBody element not found");
      return;
    }

    tbody.innerHTML = '';

    BRANCHES.forEach(b => {
      // Skip Application - it's now automatic
      if (b.id === 'Application') return;

      const row = document.createElement('div');
      row.className = 'bul-branch-row';

      const makeTriPair = (myTri) => {
        const triSkills = getTriSkills(myTri);
        const nData = triSkills[b.id] || {};
        const tjG = toKindergartenGrade(nData.tj);
        const exG = toKindergartenGrade(nData.ex !== undefined ? nData.ex : nData.exam);
        const tjText = tjG ? gradeToKindergartenSkill(tjG) : '';
        const exText = exG ? gradeToKindergartenSkill(exG) : '';
        return `
          <div class="bul-cell"><span class="${tjG ? gradeBulletinClass(tjG) : 'bul-nd'}">${tjText}</span></div>
          <div class="bul-cell"><span class="${exG ? gradeBulletinClass(exG) : 'bul-nd'}">${exText}</span></div>
        `;
      };

      row.innerHTML = `
        <div class="bul-branch-name">${b.label}</div>
        <div class="bul-branch-tri">
          ${makeTriPair('1')}
        </div>
        <div class="bul-branch-tri">
          ${makeTriPair('2')}
        </div>
        <div class="bul-branch-tri">
          ${makeTriPair('3')}
        </div>
      `;
      tbody.appendChild(row);
    });

    // Add TOTAL row
    if (tri === BULLETIN.trimestre) {
      const totalRow = document.createElement('div');
      totalRow.className = 'bul-branch-row';
      totalRow.style.fontWeight = 'bold';
      totalRow.style.backgroundColor = 'rgba(26,92,168,.05)';

      const makeAverageTri = (targetTri) => {
        const triSkills = getTriSkills(targetTri);
        let tjTotal = 0, tjCount = 0, exTotal = 0, exCount = 0;

        BRANCHES.forEach(b => {
          if (b.id === 'Application') return;
          const nData = triSkills[b.id] || {};
          const tj = parseFloat(nData.tj);
          const ex = parseFloat(nData.ex !== undefined ? nData.ex : nData.exam);
          if (!isNaN(tj)) { tjTotal += tj; tjCount++; }
          if (!isNaN(ex)) { exTotal += ex; exCount++; }
        });

        if (!tjCount && !exCount) {
          return `
            <div class="bul-branch-tri">
              <div class="bul-cell">—</div>
              <div class="bul-cell">—</div>
            </div>
          `;
        }

        const tjGrade = tjCount > 0 ? numToGrade(tjTotal / tjCount) : null;
        const exGrade = exCount > 0 ? numToGrade(exTotal / exCount) : null;
        return `
          <div class="bul-branch-tri">
            <div class="bul-cell"><span class="${tjGrade ? gradeBulletinClass(tjGrade) : 'bul-nd'}">${tjGrade || '—'}</span></div>
            <div class="bul-cell"><span class="${exGrade ? gradeBulletinClass(exGrade) : 'bul-nd'}">${exGrade || '—'}</span></div>
          </div>
        `;
      };

      totalRow.innerHTML = `
        <div class="bul-branch-name">MOYENNE GÉNÉRALE</div>
        ${makeAverageTri('1')}
        ${makeAverageTri('2')}
        ${makeAverageTri('3')}
      `;
      tbody.appendChild(totalRow);
    }

    // Application générale : note numérique automatique sur 100.
    const getAppGradeForTri = (targetTri) => {
      const triData = previewBulletinsByTri[targetTri] || {};
      const average = Number(triData.applicationAverage);
      if (triData.applicationAverage !== undefined && triData.applicationAverage !== null && Number.isFinite(average)) {
        return { average };
      }
      // Compatibilité avec les anciens bulletins déjà publiés.
      const direct = normalizeGradeCode(triData.applicationGrade);
      return direct ? { grade: direct } : null;
    };

    const setApp = (id, targetTri) => {
      const el = document.getElementById(id);
      if (!el) return;
      const appResult = getAppGradeForTri(targetTri);
      if (appResult && appResult.average !== undefined) {
        el.innerHTML = `<span style="font-weight:800;color:#1e3a5f;">${appResult.average.toFixed(1)}/100</span>`;
        return;
      }
      const appGrade = appResult && appResult.grade;
      const appLabel = appGrade ? (gradeToKindergartenSkill(appGrade) || appGrade) : '—';
      const appCls = appGrade ? gradeBulletinClass(appGrade) : 'bul-nd';
      el.innerHTML = `<span class="${appCls}">${appLabel}</span>`;
    };
    setApp('appT1note', '1');
    setApp('appT2note', '2');
    setApp('appT3note', '3');

    // Conduite
    const condBody = document.getElementById('bulCondBody');
    const condHead = document.getElementById('bulCondHead');
    const condTable = document.getElementById('bulCondTable');
    const isAnnualConduct = `${tri || ''}`.toUpperCase() === 'BN';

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
      const cls = grade === 'E' ? 'bul-e' : grade === 'TB' ? 'bul-tb' : grade === 'B' ? 'bul-b' : grade === 'EF' ? 'bul-ef' : 'bul-nd';
      const label = grade === 'E' ? 'Excellents(E)' : grade === 'TB' ? 'Très Bien(TB)' : grade === 'B' ? 'Bien(B)' : grade === 'EF' ? 'Effort' : grade;
      return `<span class="${cls}" style="font-weight:900;font-size:.88rem;">${label}</span>`;
    };

    if (condHead) {
      condHead.innerHTML = isAnnualConduct
        ? '<tr><th>Conduite de l\'enfant</th><th>T1</th><th>T2</th><th>T3</th></tr>'
        : '<tr><th>Conduite de l\'enfant</th><th>Note / Mention</th></tr>';
    }
    if (condTable) {
      condTable.classList.toggle('cond-tbl-annual', isAnnualConduct);
    }

    if (condBody) {
      condBody.innerHTML = '';
      if (isAnnualConduct) {
        CONDUITE_ITEMS.forEach((item, idx) => {
          const t1 = renderConductCell(previewBulletinsByTri['1']?.conduct?.['c'+idx] || previewBulletinsByTri['1']?.conduite?.['c'+idx]);
          const t2 = renderConductCell(previewBulletinsByTri['2']?.conduct?.['c'+idx] || previewBulletinsByTri['2']?.conduite?.['c'+idx]);
          const t3 = renderConductCell(previewBulletinsByTri['3']?.conduct?.['c'+idx] || previewBulletinsByTri['3']?.conduite?.['c'+idx]);
          const tr = document.createElement('tr');
          tr.innerHTML = `<td>${item}</td><td class="text-center">${t1}</td><td class="text-center">${t2}</td><td class="text-center">${t3}</td>`;
          condBody.appendChild(tr);
        });
      } else {
        CONDUITE_ITEMS.forEach((item, idx) => {
          const val = normalizeConductValue(BULLETIN.conduite['c'+idx] || BULLETIN.conduite[idx] || '');
          const td = document.createElement('td');
          td.innerHTML = renderConductCell(val);
          const tr = document.createElement('tr');
          tr.innerHTML = `<td>${item}</td>`;
          tr.appendChild(td);
          condBody.appendChild(tr);
        });
      }
    }

    console.log("generateBulletin: bulletin generation completed");
    switchBulletinTab('t-apercu');
    toast('Bulletin généré avec succès !', 'ok');
  }

  /* MIGRATION: Convert old abbreviated subject IDs to full names */
  function migrateBulletinData(bulletinNotes) {
    if (!bulletinNotes || typeof bulletinNotes !== 'object') return bulletinNotes;

    const idMapping = {
      'pre-math': 'Pre-mathématique',
      'francais': 'Français',
      'milieu': 'Étude du milieu',
      'lang': 'Français langage',
      'art': 'Art& Culture',
      'physique': 'Activité Physique et Motrice',
      'application': 'Application'
    };

    const migratedNotes = {};
    Object.entries(bulletinNotes).forEach(([key, value]) => {
      const newKey = idMapping[key] || key; // Use mapped name or keep original
      migratedNotes[newKey] = value;
    });

    return migratedNotes;
  }

  /* SAVE / PUBLISH */
  async function saveBulletin() {
    if (!selectedStudent) { toast('Aucun élève', 'warn'); return; }
    if (!ensureOnlineForFirebase('sauvegarder le bulletin')) return;
    const selectedStudentId = selectedStudent._id || selectedStudent.id || '';
    if (!selectedStudentId) { toast('ID élève introuvable', 'err'); return; }

    // Use selected student data with safe fallbacks
    const studentName = selectedStudent.name || selectedStudent.nom || (selectedStudent.firstName && selectedStudent.lastName ? `${selectedStudent.firstName} ${selectedStudent.lastName}` : '') || 'Nom inconnu';
    const studentClasse = selectedStudent.classes || selectedStudent.classe || '';
    const studentBranch = selectedStudent.branch || selectedStudent.schoolBranch || '';

    const teacherBranch = (currentTeacher?.branch || currentTeacher?.schoolBranch || '').toString().trim() || '';
    const teacherName = (currentTeacher?.name || `${currentTeacher?.firstName||''} ${currentTeacher?.lastName||''}`.trim() || 'Enseignant').trim();

    // Normalize class key for saving paths and bulletin data
    const classKey = getClassBranchKey(studentClasse, studentBranch || teacherBranch);
    const selectedTrimester = BULLETIN.trimestre || '1';
    const normalizedClass = normalizeClassKey(studentClasse);

    const cleanClass = (studentClasse || '')
      .toString()
      .trim()
      .split('_')[0]
      .toUpperCase();

    const effectiveBranch = (teacherBranch || studentBranch || 'maternelle').toLowerCase();
    const applicationAverage = await calculateApplicationAverageFromCotation(
      selectedStudentId, cleanClass || studentClasse, selectedTrimester,
      teacherBranch || studentBranch || 'maternelle', BULLETIN.annee
    );

    const data = {
      studentId: selectedStudentId,
      studentName: studentName,
      name: studentName,
      branch: teacherBranch || studentBranch || '',
      class: cleanClass || classKey || (studentClasse || ''),
      section: 'maternelle',
      degree: 'Maternelle',
      teacherId: currentTeacher?.id || currentTeacher?.uid || '',
      trimester: selectedTrimester,
      schoolYear: (BULLETIN.annee || '2025-2026').toString(),
      annee: (BULLETIN.annee || '2025-2026').toString(),
      skills: Object.fromEntries(Object.entries(BULLETIN.notes || {}).filter(([key]) => normalize(key) !== 'application')), // Application is calculated, never manually entered
      appreciation: BULLETIN.commentaire || '',
      conduct: BULLETIN.conduite || {}, // conduct data
      conduite: BULLETIN.conduite || {},
      applicationAverage: applicationAverage,
      applicationGrade: applicationAverage === null ? null : numToGrade(applicationAverage),
      teacherName: teacherName,
      createdAt: new Date().toISOString(),
      updatedAt: Date.now(),
      status: 'published',
      publishedAt: new Date().toISOString()
    };

    // Normalisation requise avant d'écrire dans la base de données
    data.class = (data.class || '').toString().trim().split('_')[0].toUpperCase();
    data.section = 'maternelle';
    data.degree = 'Maternelle';

    console.log('💾 Saving bulletin with data:', data);

    try {
      // Save to one or several paths (Kimisaagara: dual path)
      const savePaths = getBulletinStorePaths(effectiveBranch, studentClasse || normalizedClass, selectedStudentId, selectedTrimester);
      await Promise.all(savePaths.map(path => db.ref(path).set(data)));

      allBulletins.push({...data, _id:`${selectedStudentId}_${selectedTrimester}`});

      // Sauvegarder aussi dans la collection /reports
      await db.ref('reports').push({
        ...data,
        bulletinId: `${selectedStudentId}_${selectedTrimester}`,
        reportType: 'bulletin',
        savedBy: currentTeacher?.id || 'unknown',
        savedAt: Date.now()
      });

      toast('Bulletin sauvegardé dans Firebase !', 'ok');
      const stBulletinsEl = document.getElementById('stBulletins');
      if (stBulletinsEl) stBulletinsEl.textContent = allBulletins.length;
    } catch(e) {
      if (isFirebaseNetworkError(e)) {
        toast('Échec sauvegarde: connexion Firebase indisponible.', 'err');
      } else {
        toast('Sauvegardé localement', 'warn');
      }
    }
  }

  /* GENERATE ANNUAL BULLETIN */
  async function generateAnnualForCurrentStudent() {
    if (!selectedStudent) {
      toast('Aucun élève sélectionné', 'warn');
      return;
    }

    const studentId = selectedStudent._id || selectedStudent.id;
    const className = (selectedStudent.classes || selectedStudent.classe || selectedStudent.class || '').toString().trim();
    const branchName = (currentTeacher?.branch || currentTeacher?.schoolBranch || selectedStudent.branch || selectedStudent.schoolBranch || 'maternelle').toString().trim().toLowerCase();

    if (!studentId || !className) {
      toast('Données élève incomplètes pour générer le bulletin annuel', 'err');
      return;
    }

    await generateAnnualMaternelle(studentId, className, branchName);
  }

  async function fetchStudentTrimesterBulletin(studentId, className, branchName, trimester) {
    const candidatePaths = getBulletinEntryCandidatePaths(branchName, className, studentId, trimester);
    const classKey = normalizeClassWithoutBranchSuffix(className).toLowerCase();
    const legacyPaths = [
      `bulletins_maternelle_${classKey}/${studentId}_${trimester}`,
      `bulletins_${branchName}_${classKey}/${studentId}_${trimester}`,
      `bulletins/maternelle/${getBulletinLocation(className, branchName)}/${classKey}/${studentId}_${trimester}`
    ];

    const allPaths = Array.from(new Set([...candidatePaths, ...legacyPaths]));

    for (const path of allPaths) {
      const snap = await db.ref(path).once('value');
      if (snap.exists()) {
        return { data: snap.val(), path };
      }
    }

    return null;
  }

  function buildAnnualSkillsFromTrimesters(trimesterBulletins) {
    const subjectMap = {};

    trimesterBulletins.forEach((bulletin) => {
      const skills = bulletin?.skills || {};
      Object.entries(skills).forEach(([subject, values]) => {
        if (!values || typeof values !== 'object') return;
        if (!subjectMap[subject]) {
          subjectMap[subject] = { tjTotal: 0, exTotal: 0, tjCount: 0, exCount: 0 };
        }
        const tj = parseFloat(values.tj);
        const ex = parseFloat(values.ex !== undefined ? values.ex : values.exam);
        if (!isNaN(tj)) {
          subjectMap[subject].tjTotal += tj;
          subjectMap[subject].tjCount += 1;
        }
        if (!isNaN(ex)) {
          subjectMap[subject].exTotal += ex;
          subjectMap[subject].exCount += 1;
        }
      });
    });

    const annualSkills = {};
    Object.entries(subjectMap).forEach(([subject, agg]) => {
      annualSkills[subject] = {
        tj: agg.tjCount ? Number((agg.tjTotal / agg.tjCount).toFixed(2)) : null,
        ex: agg.exCount ? Number((agg.exTotal / agg.exCount).toFixed(2)) : null
      };
    });

    return annualSkills;
  }

  function askIfStudentStudiedMissingTrimesters(missingTrimesters) {
    const labels = missingTrimesters.map(tri => {
      if (tri === '1') return '1er trimestre';
      if (tri === '2') return '2e trimestre';
      if (tri === '3') return '3e trimestre';
      return tri;
    }).join(', ');

    return window.confirm(
      `Les bulletins annuels demandent les trimestres manquants (${labels}).\nL\'élève a-t-il étudié ces trimestres ?\n\n` +
      `OK = saisir les notes manquantes\nAnnuler = générer avec les trimestres déjà saisis`
    );
  }

  function calculateAnnualGeneralAverage(trimesterBulletins) {
    let earned = 0;
    let maxTotal = 0;

    const findMaxScore = (subject) => {
      const normalizedSubject = normalize(subject);
      const key = Object.keys(maxScores).find(k => normalize(k) === normalizedSubject);
      return key ? maxScores[key] : null;
    };

    trimesterBulletins.forEach((bulletin) => {
      const skills = bulletin?.skills || {};
      Object.entries(skills).forEach(([subject, values]) => {
        if (normalize(subject) === 'application') return;
        if (!values || typeof values !== 'object') return;

        const maxCfg = findMaxScore(subject) || { tj: 50, exam: 100 };
        const tj = parseFloat(values.tj);
        const ex = parseFloat(values.ex !== undefined ? values.ex : values.exam);
        if (!isNaN(tj)) {
          earned += tj;
          maxTotal += Number(maxCfg.tj) || 50;
        }
        if (!isNaN(ex)) {
          earned += ex;
          maxTotal += Number(maxCfg.exam) || 100;
        }
      });
    });

    if (!maxTotal) return 0;
    return Number(((earned / maxTotal) * 100).toFixed(2));
  }

  function calculateAnnualApplicationAverage(trimesterBulletins) {
    const values = (trimesterBulletins || [])
      .map(bulletin => Number(bulletin && bulletin.applicationAverage))
      .filter(value => Number.isFinite(value) && value >= 0);
    return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : null;
  }

  function calculateAnnualApplicationGrade(trimesterBulletins) {
    const numericAverage = calculateAnnualApplicationAverage(trimesterBulletins);
    if (numericAverage !== null) return numToGrade(numericAverage) || 'B';
    let total = 0;
    let count = 0;

    trimesterBulletins.forEach((bulletin) => {
      const skills = bulletin?.skills || {};
      const appEntry = Object.entries(skills).find(([subject]) => normalize(subject) === 'application');
      if (!appEntry) return;

      const appValues = appEntry[1];
      if (!appValues || typeof appValues !== 'object') return;

      const tj = parseFloat(appValues.tj);
      const ex = parseFloat(appValues.ex !== undefined ? appValues.ex : appValues.exam);
      if (!isNaN(tj)) { total += tj; count += 1; }
      if (!isNaN(ex)) { total += ex; count += 1; }
    });

    if (!count) return 'B';
    return numToGrade(total / count) || 'B';
  }

  async function generateAnnualMaternelle(studentId, className, branchName) {
    const trimesters = ['1', '2', '3'];

    try {
      if (!ensureOnlineForFirebase('générer le bulletin annuel')) return;
      toast('Vérification des bulletins T1, T2 et T3...', 'info');

      const trimesterResults = await Promise.all(
        trimesters.map((tri) => fetchStudentTrimesterBulletin(studentId, className, branchName, tri))
      );

      const missing = trimesters.filter((tri, idx) => !trimesterResults[idx]);
      const available = trimesterResults
        .map(result => result ? result.data : null)
        .filter(Boolean);

      if (missing.length > 0) {
        const shouldFillMissing = askIfStudentStudiedMissingTrimesters(missing);
        if (shouldFillMissing) {
          const firstMissing = missing[0];
          const trimesterLabel = firstMissing === '1' ? '1er trimestre' : firstMissing === '2' ? '2e trimestre' : '3e trimestre';
          const triEl = document.getElementById('bTrimestre');
          if (triEl) triEl.value = firstMissing;
          BULLETIN.trimestre = firstMissing;
          toast(`Veuillez saisir les notes du ${trimesterLabel} manquant avant de générer le bulletin annuel`, 'info');
          switchBulletinTab('t-notes');
          return;
        }

        if (!available.length) {
          toast('Aucun bulletin disponible pour générer le bulletin annuel.', 'warn');
          return;
        }

        toast(`Génération du bulletin annuel avec les trimestres déjà saisis (${missing.length} tranche(s) manquante(s))`, 'warn');
      }

      const trimesterBulletins = available.length ? available : trimesterResults.map(result => result.data);
      const t3 = trimesterBulletins[trimesterBulletins.length - 1] || {};
      const studentName = selectedStudent?.name || selectedStudent?.nom || t3?.studentName || 'Nom inconnu';
      const teacherName = (currentTeacher?.name || `${currentTeacher?.firstName || ''} ${currentTeacher?.lastName || ''}`.trim() || t3?.teacherName || 'Enseignant').trim();
      const schoolYear = (document.getElementById('bAnnee')?.value || t3?.schoolYear || t3?.annee || '2025-2026').toString();
      const annualSkills = buildAnnualSkillsFromTrimesters(trimesterBulletins);
      const generalAverage = calculateAnnualGeneralAverage(trimesterBulletins);
      const annualApplicationAverage = calculateAnnualApplicationAverage(trimesterBulletins);
      const annualApplicationGrade = calculateAnnualApplicationGrade(trimesterBulletins);

      const annualDataDraft = {
        studentId,
        studentName,
        name: studentName,
        branch: (branchName || '').toString(),
        class: normalizeClassWithoutBranchSuffix(className).toUpperCase(),
        section: 'maternelle',
        degree: 'Maternelle',
        teacherId: currentTeacher?.id || currentTeacher?.uid || '',
        teacherName,
        trimester: 'BN',
        schoolYear,
        annee: schoolYear,
        skills: annualSkills,
        applicationAverage: annualApplicationAverage,
        applicationGrade: annualApplicationGrade,
        conduct: t3?.conduct || {},
        appreciation: BULLETIN.commentaire || t3?.appreciation || t3?.commentaire || '',
        generalAverage,
        createdAt: new Date().toISOString(),
        status: 'draft'
      };

      const savePaths = getBulletinStorePaths(branchName, className, studentId, 'BN');
      await Promise.all(savePaths.map(path => db.ref(path).set(annualDataDraft)));

      const annualDataPublished = {
        ...annualDataDraft,
        status: 'published',
        publishedAt: new Date().toISOString()
      };

      await Promise.all(savePaths.map(path => db.ref(path).set(annualDataPublished)));

      await db.ref('reports').push({
        ...annualDataPublished,
        bulletinId: `${studentId}_BN`,
        reportType: 'bulletin_maternelle_annual',
        savedBy: currentTeacher?.id || currentTeacher?.uid || 'unknown',
        savedAt: Date.now()
      });

      BULLETIN.trimestre = 'BN';
      const triEl = document.getElementById('bTrimestre');
      if (triEl) triEl.value = 'BN';

      await loadBulletinData(annualDataPublished, selectedStudent);
      switchBulletinTab('t-apercu');

      toast('✅ Bulletin annuel généré, sauvegardé puis publié avec succès', 'ok');
    } catch (error) {
      console.error('Erreur génération bulletin annuel:', error);
      if (isFirebaseNetworkError(error)) {
        toast('Connexion Firebase indisponible: génération annuelle impossible.', 'err');
      } else {
        toast('Erreur génération bulletin annuel: ' + (error.message || error), 'err');
      }
    }
  }

  async function publishBulletin() {
    if (isPublishingBulletin) {
      toast('Publication deja en cours... patientez.', 'warn');
      return;
    }
    if (!selectedStudent) { toast('Aucun élève', 'warn'); return; }
    if (!ensureOnlineForFirebase('publier le bulletin')) return;
    const selectedStudentId = selectedStudent._id || selectedStudent.id || '';
    if (!selectedStudentId) { toast('ID élève introuvable', 'err'); return; }

    isPublishingBulletin = true;
    const publishBtn = document.getElementById('publishBtn');
    if (publishBtn) {
      publishBtn.disabled = true;
      publishBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Publication...';
    }

    // Use selected student data with safe fallbacks
    const studentName = selectedStudent.name || selectedStudent.nom || (selectedStudent.firstName && selectedStudent.lastName ? `${selectedStudent.firstName} ${selectedStudent.lastName}` : '') || 'Nom inconnu';
    const studentClasse = selectedStudent.classes || selectedStudent.classe || '';
    const studentBranch = selectedStudent.branch || selectedStudent.schoolBranch || '';

    const teacherBranch = (currentTeacher?.branch || currentTeacher?.schoolBranch || '').toString().trim() || '';
    const teacherName = (currentTeacher?.name || `${currentTeacher?.firstName||''} ${currentTeacher?.lastName||''}`.trim() || 'Enseignant').trim();

    // Normalize class+branch key for path
    const classKey = getClassBranchKey(studentClasse, studentBranch || teacherBranch);
    const selectedTrimester = BULLETIN.trimestre || '1';
    const normalizedClass = normalizeClassKey(studentClasse);

    const cleanClass = (studentClasse || '')
      .toString()
      .trim()
      .split('_')[0]
      .toUpperCase();

    const effectiveBranch = (teacherBranch || studentBranch || 'maternelle').toLowerCase();
    const applicationAverage = await calculateApplicationAverageFromCotation(
      selectedStudentId, cleanClass || studentClasse, selectedTrimester,
      teacherBranch || studentBranch || 'maternelle', BULLETIN.annee
    );
    const savePaths = getBulletinStorePaths(effectiveBranch, studentClasse || normalizedClass, selectedStudentId, selectedTrimester);

    try {
      if (shouldBlockDuplicatePublish()) {
        for (const path of savePaths) {
          const existingSnap = await db.ref(path).once('value');
          if (!existingSnap.exists()) continue;

          const existing = existingSnap.val() || {};
          const alreadyPublished = (existing.status || '').toString().toLowerCase() === 'published' || !!existing.publishedAt;
          if (alreadyPublished) {
            toast(`Publication bloquee: bulletin deja publie pour T${selectedTrimester}.`, 'warn');
            return;
          }
        }
      }

    const data = {
      studentId: selectedStudentId,
      studentName: studentName,
      name: studentName,
      branch: teacherBranch || studentBranch || '',
      class: cleanClass || classKey || (studentClasse || ''),
      section: 'maternelle',
      degree: 'Maternelle',
      teacherId: currentTeacher?.id || currentTeacher?.uid || '',
      trimester: selectedTrimester,
      schoolYear: (BULLETIN.annee || '2025-2026').toString(),
      skills: Object.fromEntries(Object.entries(BULLETIN.notes || {}).filter(([key]) => normalize(key) !== 'application')),
      appreciation: BULLETIN.commentaire || '',
      conduct: BULLETIN.conduite || {},
      conduite: BULLETIN.conduite || {},
      applicationAverage: applicationAverage,
      applicationGrade: applicationAverage === null ? null : numToGrade(applicationAverage),
      teacherName: teacherName,
      createdAt: new Date().toISOString(),
      status: 'published',
      publishedAt: new Date().toISOString()
    };

    console.log('📤 Publishing bulletin with data:', data);
      // Save to one or several paths (Kimisagara: dual path)
      await Promise.all(savePaths.map(path => db.ref(path).set(data)));

      allBulletins.push({...data, _id: `${selectedStudentId}_${selectedTrimester}`});

      const bulletinId = `${selectedStudentId}_${selectedTrimester}`;
      await upsertPublishedReport({
        ...data,
        bulletinId,
        reportType: 'bulletin_maternelle',
        savedBy: currentTeacher?.id || 'unknown',
        savedAt: Date.now()
      }, bulletinId, 'bulletin_maternelle');

      toast(`✅ Bulletin maternelle de ${studentName} publié et enregistré dans la base de données !`, 'ok');

      // Reset form after successful publish
      setTimeout(() => {
        BULLETIN.notes = {};
        BULLETIN.conduite = {};
        BULLETIN.commentaire = '';
        console.log('📝 Bulletin form reset');
      }, 1000);

    } catch(e) {
      console.error('❌ Publication error:', e);
      if (isFirebaseNetworkError(e)) {
        toast('Échec publication: connexion Firebase indisponible.', 'err');
      } else {
        toast('Erreur lors de la publication du bulletin: ' + e.message, 'err');
      }
    } finally {
      isPublishingBulletin = false;
      if (publishBtn) {
        publishBtn.disabled = false;
        publishBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Publier';
      }
    }
  }

  /* PRINT BULLETIN */
  function printBulletin() {
    if (!selectedStudent) {
      toast('Sélectionnez un élève avant d\'imprimer', 'warn');
      return;
    }

    // Ensure bulletin data is up-to-date
    BULLETIN.enseignant = document.getElementById('bEnseignant').value;
    BULLETIN.commentaire = document.getElementById('bCommentaire').value;
    BULLETIN.trimestre = document.getElementById('bTrimestre').value;
    BULLETIN.annee = document.getElementById('bAnnee').value;

    // Switch to preview tab to show the bulletin
    switchBulletinTab('t-apercu');

    // Small delay to ensure DOM is updated
    setTimeout(() => {
      window.print();
    }, 500);
  }

  function goToNextBulletinCycle() {
    const triEl = document.getElementById('bTrimestre');
    const anneeEl = document.getElementById('bAnnee');
    const enseignantEl = document.getElementById('bEnseignant');
    const commentaireEl = document.getElementById('bCommentaire');
    const searchEl = document.getElementById('bStuSearch');

    const selectedTri = triEl ? triEl.value : (BULLETIN.trimestre || '1');
    const selectedAnnee = anneeEl ? anneeEl.value : (BULLETIN.annee || '2025-2026');
    const enseignantName = enseignantEl
      ? (enseignantEl.value || '').trim()
      : ((currentTeacher?.name || `${currentTeacher?.firstName||''} ${currentTeacher?.lastName||''}`.trim() || ''));

    selectedStudent = null;

    BULLETIN.notes = {};
    BULLETIN.conduite = {};
    BULLETIN.application = null;
    BULLETIN.commentaire = '';
    BULLETIN.trimestre = selectedTri;
    BULLETIN.annee = selectedAnnee;
    BULLETIN.enseignant = enseignantName;

    if (commentaireEl) commentaireEl.value = '';
    if (enseignantEl) enseignantEl.value = enseignantName;
    if (triEl) triEl.value = selectedTri;
    if (anneeEl) anneeEl.value = selectedAnnee;

    if (searchEl) searchEl.value = '';

    const bSelInfoEl = document.getElementById('bSelInfo');
    if (bSelInfoEl) bSelInfoEl.style.display = 'none';

    const bSelAvaEl = document.getElementById('bSelAva');
    if (bSelAvaEl) bSelAvaEl.textContent = '';
    const bSelNameEl = document.getElementById('bSelName');
    if (bSelNameEl) bSelNameEl.textContent = '—';
    const bSelMetaEl = document.getElementById('bSelMeta');
    if (bSelMetaEl) bSelMetaEl.textContent = '—';
    const bSelClassEl = document.getElementById('bSelClass');
    if (bSelClassEl) bSelClassEl.textContent = '—';
    const bSelBranchEl = document.getElementById('bSelBranch');
    if (bSelBranchEl) bSelBranchEl.textContent = '—';

    if (Array.isArray(bulletinStudents) && bulletinStudents.length) {
      filteredStudents = [...bulletinStudents];
      renderBulletinStudentList();
    } else {
      loadStudentList();
    }

    switchBulletinTab('t-eleve');
    toast('Nouveau cycle: sélectionnez le prochain élève.', 'ok');
  }

  /* SWITCH BULLETIN TAB */
  function switchBulletinTab(tabId) {
    document.querySelectorAll('.tab-pane').forEach(p=>p.classList.remove('active'));
    document.querySelectorAll('.form-tab').forEach(b=>b.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    const tabBtn = document.querySelector(`[onclick="switchBulletinTab('${tabId}')"]`);
    if (tabBtn) tabBtn.classList.add('active');
    if (tabBtn) tabBtn.scrollIntoView({ behavior:'smooth', block:'nearest', inline:'center' });
    if (tabId === 't-apercu') setTimeout(updateBulletinPreviewScale, 100);
    window.scrollTo({top:0,behavior:'smooth'});
  }

  /* ══════════════════════════════════════
    PERFORMANCE CHARTS
  ══════════════════════════════════════ */
  function updatePerfCharts() {
    dchart('pBar');
    const ctx1 = document.getElementById('perfBar');
    if (ctx1) {
      charts.pBar = new Chart(ctx1, {
        type:'bar',
        data:{
          labels:BRANCHES.map(b=>b.label.split('\n')[0].split(' ')[0]),
          datasets:[
            {label:'E',     data:BRANCHES.map(()=>Math.floor(Math.random()*10+8)), backgroundColor:'rgba(21,128,61,.75)', borderRadius:5},
            {label:'TB',    data:BRANCHES.map(()=>Math.floor(Math.random()*8+4)),  backgroundColor:'rgba(26,92,168,.65)', borderRadius:5},
            {label:'B',     data:BRANCHES.map(()=>Math.floor(Math.random()*5+2)),  backgroundColor:'rgba(45,125,210,.5)', borderRadius:5},
            {label:'Effort',data:BRANCHES.map(()=>Math.floor(Math.random()*3+1)),  backgroundColor:'rgba(194,65,12,.6)',  borderRadius:5},
          ]
        },
        options:{responsive:true,plugins:{legend:{position:'top',labels:{font:{family:'Nunito',size:10}}}},scales:{y:{stacked:true,grid:{color:'rgba(0,0,0,.04)'}},x:{stacked:true,grid:{display:false},ticks:{font:{family:'Nunito',size:9}}}}}
      });
    }
    dchart('pPie');
    const ctx2 = document.getElementById('perfPie');
    if (ctx2) {
      charts.pPie = new Chart(ctx2, {
        type:'doughnut',
        data:{labels:['Excellent (E)','Très Bien (TB)','Bien (B)','Effort'],datasets:[{data:[35,30,22,13],backgroundColor:['#15803d','#1a5ca8','#2d7dd2','#c2410c'],borderWidth:3,borderColor:'#fff'}]},
        options:{cutout:'60%',plugins:{legend:{position:'bottom',labels:{font:{family:'Nunito',size:10}}}}}
      });
    }
    renderCondRanking();
  }

  function renderCondRanking() {
    const body = document.getElementById('condRankBody');
    if (!body) return;
    const data = allStudents.length>0 ? allStudents.slice(0,8) : getDemoStudents();
    const grades = ['E','TB','E','B','TB','E','B','TB'];
    body.innerHTML = '';
    data.forEach((s,i) => {
      const name = `${s.firstName||s.prenom||''} ${s.lastName||s.nom||''}`.trim()||s.name||'—';
      const clsName = getClassName(s.class||s.classe);
      const g = grades[i%grades.length];
      const gc = g==='E'?'bdg-ok':g==='TB'?'bdg-inf':'bdg-warn';
      body.innerHTML += `<tr>
        <td><strong>${i+1}</strong>${i===0?' 🏆':i===1?' 🥈':i===2?' 🥉':''}</td>
        <td><div style="display:flex;align-items:center;gap:7px;"><div class="stu-ava" style="width:28px;height:28px;font-size:.6rem;">${ini(name)}</div>${name}</div></td>
        <td><span class="bdg bdg-inf">${clsName}</span></td>
        <td><span class="bdg ${gc}">${g}</span></td>
      </tr>`;
    });
  }

  /* ══════════════════════════════════════
    BULLETIN HISTORY SYSTEM (NEW)
  ══════════════════════════════════════ */

  // Load bulletin history for teacher
  async function loadBulletinHistory() {
    const trimesterFilter = (document.getElementById('historyClassSelect')?.value || currentTerm || 'all').toString().trim();
    const container = document.getElementById('bulletinHistoryList');

    try {
      document.getElementById('histLoad').style.display = 'flex';

      // 1. FETCH STUDENTS (only teacher's students)
      const studentsSnapshot = await db.ref('students').once('value');
      let allStudents = [];
      if (studentsSnapshot.exists()) {
        studentsSnapshot.forEach(child => {
          allStudents.push({ id: child.key, ...child.val() });
        });
      }

      // Use advanced filtering to get accessible students
      const students = await getAccessibleStudents(allStudents);

      // No class filtering here anymore: the selector is now trimester-based
      const filteredStudents = students;

      // 2. FETCH BULLETINS FROM HIERARCHICAL PATH STRUCTURE
      let allBulletins = [];

      const teacher = currentTeacher || {};
      const rawTeacherClasses = Array.isArray(teacher.classes)
        ? teacher.classes.map(c => (c || '').toString().trim()).filter(c => c)
        : teacher.classes
          ? [(teacher.classes || '').toString().trim()]
          : teacher.class
            ? [(teacher.class || '').toString().trim()]
            : teacher.classe
              ? [(teacher.classe || '').toString().trim()]
              : [];

      const teacherClasses = rawTeacherClasses.map(c => c.split('_')[0]);
      const teacherBranch = (teacher.branch || teacher.branche || teacher.schoolBranch || teacher.branchName || '').toString().trim().toLowerCase();
      const teacherClassBases = teacherClasses.map(c => normalizeClassWithoutBranchSuffix(c));

      console.log("🔍 Loading bulletins for teacher classes:", teacherClasses, "branch:", teacherBranch);

      // Helper: load one Firebase path and push matching bulletins with their exact path tagged
      async function loadFromPath(path, classKey) {
        try {
          const snapshot = await db.ref(path).once('value');
          if (!snapshot.exists()) return;
          snapshot.forEach(child => {
            const bulletin = { id: child.key, _fbPath: `${path}/${child.key}`, ...child.val() };
            const normalizedBulletinBranch = normalizeBranchForMatch(bulletin.branch || bulletin.branche || bulletin.branchName || teacherBranch);
            const normalizedTeacherBranch  = normalizeBranchForMatch(teacherBranch || '');
            const normalizedBulletinClass  = (bulletin.class || bulletin.classes || bulletin.classe || '').toString().trim();
            const classMatch   = classKey ? areClassesCompatible(normalizedBulletinClass, [classKey]) : true;
            const branchMatch  = areBranchesCompatible(normalizedBulletinBranch, normalizedTeacherBranch);
            const teacherMatch = doesBulletinBelongToTeacher(bulletin, teacher);
            if (branchMatch && classMatch && teacherMatch) {
              allBulletins.push(bulletin);
            }
          });
        } catch (e) {
          console.warn(`⚠️ Could not load ${path}:`, e.message);
        }
      }

      // Scan ALL known path patterns for each class so cross-path duplicates are detected
      const branches = teacherBranch
        ? [teacherBranch]
        : ['maternelle', 'primaire', 'kacyiru', 'gisozi', 'kimisagara'];
      const levels = ['maternelle', 'primaire'];

      for (const className of teacherClasses) {
        const classKey = (className || '').toString().trim().toUpperCase();
        if (!classKey) continue;
        const ck = classKey.toLowerCase();

        // 1. Nested paths: bulletins/{level}/{branch}/{class}
        for (const level of levels) {
          const branchesToTry = teacherBranch
            ? [teacherBranch]
            : ['kacyiru', 'gisozi', 'kimisagara'];
          for (const br of branchesToTry) {
            await loadFromPath(`bulletins/${level}/${br}/${ck}`, classKey);
          }
        }

        // 2. Flat legacy paths: bulletins_{level}_{class} and bulletins_{class}
        for (const level of levels) {
          await loadFromPath(`bulletins_${level}_${ck}`, classKey);
        }
        await loadFromPath(`bulletins_${ck}`, classKey);
      }

      console.log("📄 All bulletins loaded (all paths):", allBulletins.length);

      // Filtrer strictement par branche + classe + enseignant
      const normalizedTeacherBranch2 = normalizeBranchForMatch(teacherBranch);
      const allowedStudentIds = new Set(filteredStudents.map(s => (s.id || s._id || '').toString().trim()).filter(Boolean));
      const filtered = allBulletins.filter(b =>
        areBranchesCompatible((b.branch || b.branche || b.branchName || ''), normalizedTeacherBranch2)
        && areClassesCompatible((b.class || b.classes || b.classe || '').toString().trim(), teacherClassBases)
        && doesBulletinBelongToTeacher(b, teacher)
        && (!allowedStudentIds.size || allowedStudentIds.has((b.studentId || '').toString().trim()))
      );
      console.log("✅ Filtered bulletins:", filtered.length);

      // 3. DEDUPE + SORT BULLETINS ALPHABETICALLY
      lastDuplicateBulletins = [];

      // Step A: remove exact-path duplicates (same record loaded twice from overlapping paths)
      const seenPaths = new Set();
      const dedupeByPath = [];
      filtered.forEach(b => {
        const pathKey = b._fbPath || `${b.id}__${b.studentId}`;
        if (!seenPaths.has(pathKey)) {
          seenPaths.add(pathKey);
          dedupeByPath.push(b);
        }
      });

      // Step B: group by normalized studentId + normalized trimester key
      const groupByStudentTrimester = {};
      dedupeByPath.forEach(b => {
        const sid = (b.studentId || '').toString().trim();
        const triNorm = normalizeTrimesterFilter(b.trimester || b.trimestre || '');
        if (!sid || !triNorm || triNorm === 'ALL') return;
        const key = `${sid}__${triNorm}`;
        if (!groupByStudentTrimester[key]) groupByStudentTrimester[key] = [];
        groupByStudentTrimester[key].push(b);
      });

      // Step C: keep newest per key, all others become duplicates
      const uniqueByStudentTrimester = {};
      Object.entries(groupByStudentTrimester).forEach(([key, group]) => {
        group.sort((a, z) => {
          const da = parseInt(a.publishedAt || a.updatedAt || a.createdAt || '0', 10) || 0;
          const dz = parseInt(z.publishedAt || z.updatedAt || z.createdAt || '0', 10) || 0;
          return dz - da;
        });
        uniqueByStudentTrimester[key] = group[0];
        if (group.length > 1) {
          for (let i = 1; i < group.length; i++) {
            lastDuplicateBulletins.push(group[i]);
            console.log(`Duplicate found: ${key} -> ${group[i]._fbPath || group[i].id || 'unknown-path'}`);
          }
        }
      });

      const bulletinsArrayAll = Object.values(uniqueByStudentTrimester)
        .sort((a, b) => (a.studentName || "").localeCompare(b.studentName || ""));

      const normalizedTrimesterFilter = normalizeTrimesterFilter(trimesterFilter);
      let bulletinsArray = [];

      if (normalizedTrimesterFilter === 'ALL') {
        const byStudent = {};
        bulletinsArrayAll.forEach(b => {
          const sid = (b.studentId || '').toString().trim();
          const tri = normalizeTrimesterFilter(b.trimester || b.trimestre || '');
          if (!sid || !['1', '2', '3'].includes(tri)) return;

          if (!byStudent[sid]) byStudent[sid] = {};
          const current = byStudent[sid][tri];
          if (!current || parseBulletinTimestamp(b) > parseBulletinTimestamp(current)) {
            byStudent[sid][tri] = b;
          }
        });

        bulletinsArray = Object.entries(byStudent)
          .map(([sid, triMap]) => {
            const representative = pickRepresentativeBulletin(triMap);
            if (!representative) return null;
            const mergedTrimesters = Object.keys(triMap).sort((a, b) => Number(a) - Number(b));
            return {
              ...representative,
              studentId: sid,
              _allStudentBulletins: triMap,
              _virtualTrimester: mergedTrimesters.join('+') || 'ALL',
              _mergedTrimesters: mergedTrimesters,
              _mergedTrimestersLabel: mergedTrimesters.map(t => `T${t}`).join('+')
            };
          })
          .filter(Boolean)
          .sort((a, b) => (a.studentName || '').localeCompare(b.studentName || ''));
      } else {
        bulletinsArray = bulletinsArrayAll.filter(b => matchesTrimesterFilter(b, normalizedTrimesterFilter));
      }

      // 4. CHECK MISSING BULLETINS AND CREATE NOTIFICATIONS
      const bulletinIds = new Set(bulletinsArray.map(b => (b.studentId || '').toString().trim()).filter(Boolean));
      const missingStudents = filteredStudents.filter(s => !bulletinIds.has((s.id || '').toString().trim()));
      lastMissingStudents = missingStudents.map(s => ({
        id: s.id || s._id || '',
        name: s.name || `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.nom || 'Eleve inconnu',
        className: s.class || s.classes || s.classe || 'Classe inconnue',
        branch: s.branch || s.branche || s.schoolBranch || s.branchName || '',
        teacherId: s.teacherId || s.teacher || s.assignedTeacherId || s.assignedTeacher || ''
      }));
      lastHistoryTrimesterFilter = normalizedTrimesterFilter;

      // Update counters
      document.getElementById('totalStudents').textContent = filteredStudents.length;
      document.getElementById('totalBulletins').textContent = bulletinsArray.length;
      updateMissingStudentsButton();
      updateDuplicatesButton();

      // Create notifications for missing bulletins
      if (missingStudents.length > 0) {
        for (const s of missingStudents) {
          const newId = Date.now() + Math.random().toString(36).substr(2, 9);
          await db.ref("notifications/" + newId).set({
            message: `Bulletin manquant pour: ${s.name || "Élève inconnu"}`,
            studentName: s.name || "",
            teacherId: currentTeacher?.id || "",
            type: "missing_bulletin",
            createdAt: Date.now(),
            read: false
          });
        }
      }

      // 5. DISPLAY HISTORY
      let html = '';

      if (bulletinsArray.length === 0) {
        html = '<div class="empty-state"><i class="fas fa-file-alt"></i><h4>Aucun bulletin</h4><p>Les bulletins publiés apparaîtront ici</p></div>';
      } else {
        bulletinsArray.forEach(bulletin => {
          // Migrate old format data
          bulletin.skills = migrateBulletinData(bulletin.skills || {});

          const student = filteredStudents.find(s => s.id === bulletin.studentId);
          const studentName = bulletin.studentName || (student ? (student.name || student.nom) : 'Élève inconnu');
          const studentClass = bulletin.class || (student ? (student.classes || student.classe) : 'Classe inconnue');
          const trimestre = bulletin._mergedTrimestersLabel || bulletin.trimester || bulletin.trimestre || 'N/A';
          const actionTrimester = bulletin._virtualTrimester || bulletin.trimester || bulletin.trimestre || 'N/A';
          const editableTrimester = bulletin.trimester || bulletin.trimestre || 'N/A';
          const isAnnualBulletin = `${trimestre}`.toUpperCase() === 'BN';
          const annee = bulletin.annee || new Date().getFullYear();
          const pubDate = bulletin.publishedAt ? new Date(bulletin.publishedAt).toLocaleDateString('fr-FR') : 'N/A';

          // Build grades table HTML (only show letter grades, not numbers)
          let gradesTableHtml = '';
          if (!isAnnualBulletin && bulletin.skills && Object.keys(bulletin.skills).length > 0) {
            gradesTableHtml = `<div style="padding:10px 0;border-top:1px solid var(--bdr);margin-top:8px;">
              <div style="font-size:.7rem;font-weight:700;color:var(--txt-lt);margin-bottom:8px;text-transform:uppercase;letter-spacing:.3px;">Grades Trimestre ${trimestre}:</div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px;font-size:.75rem;">`;
            Object.entries(bulletin.skills).forEach(([subject, grades]) => {
              const tj = grades.tj !== undefined ? grades.tj : null;
              const ex = grades.ex !== undefined ? grades.ex : null;
              const tjGrade = getGrade(tj) || '—';
              const exGrade = getGrade(ex) || '—';
              const tjClass = gradeBulletinClass(tjGrade);
              const exClass = gradeBulletinClass(exGrade);
              const subName = subject.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
              gradesTableHtml += `<div style="padding:8px;background:var(--blue-bg);border-radius:6px;text-align:center;">
                <div style="font-weight:600;color:var(--txt);font-size:.73rem;">${subName}</div>
                <div style="margin-top:6px;display:flex;gap:4px;justify-content:center;font-family:'Courier New',monospace;font-weight:900;">
                  <div style="padding:3px 6px;background:rgba(0,0,0,.05);border-radius:3px;${tjGrade==='E'?'color:var(--e-cl);':''}${tjGrade==='TB'?'color:var(--tb-cl);':''}${tjGrade==='B'?'color:var(--b-cl);':''}${tjGrade==='Ef'?'color:var(--ef-cl);':''}">TJ: ${tjGrade}</div>
                  <div style="padding:3px 6px;background:rgba(0,0,0,.05);border-radius:3px;${exGrade==='E'?'color:var(--e-cl);':''}${exGrade==='TB'?'color:var(--tb-cl);':''}${exGrade==='B'?'color:var(--b-cl);':''}${exGrade==='Ef'?'color:var(--ef-cl);':''}">EX: ${exGrade}</div>
                </div>
              </div>`;
            });

            // Add application grade
            const appGrade = bulletin.applicationGrade || calculateApplicationGrade(bulletin.skills);
            const appGradeCode = normalizeGradeCode(appGrade);
            const appGradeText = gradeToKindergartenSkill(appGradeCode) || '—';
            gradesTableHtml += `</div>
            <div style="margin-top:10px;padding:8px;background:linear-gradient(135deg,rgba(200,168,75,.15),rgba(200,168,75,.05));border:2px solid var(--gold);border-radius:8px;text-align:center;">
              <div style="font-size:.7rem;font-weight:700;color:var(--gold);letter-spacing:.3px;margin-bottom:4px;">GRADE D'APPLICATION</div>
              <div style="font-family:'Courier New',monospace;font-weight:900;font-size:1rem;${appGradeCode==='E'?'color:var(--e-cl);':''}${appGradeCode==='TB'?'color:var(--tb-cl);':''}${appGradeCode==='B'?'color:var(--b-cl);':''}${appGradeCode==='Effort'?'color:var(--ef-cl);':''}">» ${appGradeText}</div>
            </div>
            </div>`;
          }

          // Build conduct HTML
          let conductHtml = '';
          const conductSource = (bulletin.conduct && typeof bulletin.conduct === 'object')
            ? bulletin.conduct
            : ((bulletin.conduite && typeof bulletin.conduite === 'object') ? bulletin.conduite : null);

          if (!isAnnualBulletin && conductSource && Object.keys(conductSource).length > 0) {
            conductHtml = `<div style="padding:10px 0;border-top:1px solid var(--bdr);margin-top:8px;">
              <div style="font-size:.7rem;font-weight:700;color:var(--txt-lt);margin-bottom:8px;text-transform:uppercase;letter-spacing:.3px;">Conduite:</div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(50px,1fr));gap:6px;font-size:.65rem;">`;
            const conductItems = [
              'Respect',
              'Politesse',
              'Obéissance',
              'Discipline',
              'Ponctualité',
              'Propreté',
              'Participation',
              'Collaboration'
            ];
            conductItems.forEach((item, idx) => {
              const rawGrade = conductSource['c'+idx];
              const grade = typeof rawGrade === 'number' ? getGrade(rawGrade) : (rawGrade || '—');
              conductHtml += `<div style="padding:4px;background:var(--e-bg);border-radius:4px;text-align:center;font-weight:600;">${grade}</div>`;
            });
            conductHtml += `</div></div>`;
          }

          // Build appreciation HTML
          let appreciationHtml = '';
          if (bulletin.appreciation || bulletin.commentaire) {
            appreciationHtml = `<div style="padding:10px 0;border-top:1px solid var(--bdr);margin-top:8px;">
              <div style="font-size:.7rem;font-weight:700;color:var(--txt-lt);margin-bottom:6px;text-transform:uppercase;letter-spacing:.3px;">Appréciation:</div>
              <div style="font-size:.75rem;color:var(--txt);line-height:1.4;">${bulletin.appreciation || bulletin.commentaire}</div>
            </div>`;
          }

          html += `
            <div class="bulletin-card">
              <div class="bulletin-card-info">
                <div class="bulletin-card-name">✓ ${studentName}</div>
                <div class="bulletin-card-meta">
                  <span><i class="fas fa-users"></i> ${studentClass}</span>
                  <span><i class="fas fa-calendar"></i> Trim. ${trimestre}</span>
                  <span><i class="fas fa-clock"></i> ${pubDate}</span>
                </div>
                ${gradesTableHtml}
                ${conductHtml}
                ${appreciationHtml}
              </div>
              <div class="bulletin-card-actions">
                <button class="btn btn-green btn-sm" onclick="showDownloadTypeModal('${bulletin.studentId}', '${normalize(bulletin.class || bulletin.classe)}', '${actionTrimester}')">
                  <i class="fas fa-download"></i> Télécharger
                </button>
                <button class="btn btn-purple btn-sm" onclick="openEditBulletinModal('${bulletin.studentId}', '${normalize(bulletin.class || bulletin.classe)}', '${editableTrimester}')">
                  <i class="fas fa-edit"></i> Modifier
                </button>
                <button class="btn btn-danger btn-sm" onclick="deleteBulletin('${bulletin.studentId}', '${normalize(bulletin.class || bulletin.classe)}', '${editableTrimester}')">
                  <i class="fas fa-trash"></i> Supprimer
                </button>
              </div>
            </div>`;
        });
      }

      container.innerHTML = html;
      toast('Historique chargé avec succès', 'ok');

    } catch (error) {
      console.error('Erreur lors du chargement de l\'historique:', error);
      lastMissingStudents = [];
      lastDuplicateBulletins = [];
      updateMissingStudentsButton();
      updateDuplicatesButton();
      container.innerHTML = '<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h4>Erreur de chargement</h4><p>Vérifiez votre connexion</p></div>';
      toast('Erreur lors du chargement: ' + error.message, 'err');
    } finally {
      document.getElementById('histLoad').style.display = 'none';
    }
  }

  function updateMissingStudentsButton() {
    const btn = document.getElementById('missingBulletinsBtn');
    if (!btn) return;
    const count = Array.isArray(lastMissingStudents) ? lastMissingStudents.length : 0;
    btn.innerHTML = `<i class="fas fa-user-clock"></i> Eleves manquants (${count})`;
  }

  function updateDuplicatesButton() {
    const btn = document.getElementById('duplicatesBtn');
    if (!btn) return;
    const count = Array.isArray(lastDuplicateBulletins) ? lastDuplicateBulletins.length : 0;
    btn.innerHTML = `<i class="fas fa-copy"></i> Doublons (${count})`;
    btn.style.display = count > 0 ? '' : 'none';
  }

  function showMissingBulletinsModal() {
    const existingModal = document.getElementById('missingBulletinsModal');
    if (existingModal) existingModal.remove();

    const count = Array.isArray(lastMissingStudents) ? lastMissingStudents.length : 0;
    const trimesterLabel = lastHistoryTrimesterFilter === 'ALL'
      ? 'Tous les trimestres'
      : `Trimestre ${lastHistoryTrimesterFilter}`;

    let listHtml = '';
    if (!count) {
      listHtml = '<div class="empty-state" style="margin:0;"><i class="fas fa-check-circle"></i><h4>Aucun eleve manquant</h4><p>Tous les eleves ont un bulletin pour ce filtre.</p></div>';
    } else {
      listHtml = lastMissingStudents
        .map((s, idx) => `
          <div style="display:grid;grid-template-columns:36px 1fr auto;gap:10px;align-items:center;padding:10px;border:1px solid var(--bdr);border-radius:10px;background:#fff;">
            <div style="font-weight:800;color:var(--blue-dk);">${idx + 1}</div>
            <div>
              <div style="font-weight:700;color:var(--txt);">${s.name}</div>
              <div style="font-size:.78rem;color:var(--txt-lt);">Classe: ${s.className} • Branche: ${s.branch || '—'}</div>
            </div>
            <div style="font-size:.75rem;color:var(--txt-lt);">${s.id || '—'}</div>
          </div>
        `)
        .join('');
    }

    const modal = document.createElement('div');
    modal.id = 'missingBulletinsModal';
    modal.className = 'modal-overlay open';
    modal.innerHTML = `
      <div class="modal-box" style="width:100%;max-width:760px;border-radius:16px;">
        <div class="modal-hd">
          <div class="modal-ttl">Eleves sans bulletin (${count})</div>
          <button class="modal-close" onclick="this.closest('.modal-overlay').remove()"><i class="fas fa-times"></i></button>
        </div>
        <div style="padding:16px 20px 4px;color:var(--txt-lt);font-size:.85rem;">Filtre actif: ${trimesterLabel}</div>
        <div style="padding:12px 20px 20px;display:flex;flex-direction:column;gap:10px;max-height:55vh;overflow:auto;">${listHtml}</div>
        <div style="padding:14px 20px;border-top:1px solid var(--bdr);display:flex;gap:10px;justify-content:flex-end;">
          <button class="btn btn-ghost" onclick="this.closest('.modal-overlay').remove()">Fermer</button>
          <button class="btn btn-blue" onclick="downloadMissingStudentsPdf()" ${count ? '' : 'disabled'}>
            <i class="fas fa-file-pdf"></i> Export PDF
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  function downloadMissingStudentsCsv() {
    if (!Array.isArray(lastMissingStudents) || !lastMissingStudents.length) {
      toast('Aucun eleve manquant a exporter', 'warn');
      return;
    }

    const rows = [
      ['studentId', 'name', 'class', 'branch', 'teacherId']
    ];

    lastMissingStudents.forEach(s => {
      rows.push([
        s.id || '',
        s.name || '',
        s.className || '',
        s.branch || '',
        s.teacherId || ''
      ]);
    });

    const csv = rows
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const tri = (lastHistoryTrimesterFilter || 'ALL').toString().toUpperCase();
    link.download = `eleves_sans_bulletin_${tri}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    toast(`${lastMissingStudents.length} eleve(s) exporte(s)`, 'ok');
  }

  function downloadMissingStudentsPdf() {
    if (!Array.isArray(lastMissingStudents) || !lastMissingStudents.length) {
      toast('Aucun eleve manquant a exporter', 'warn');
      return;
    }

    let jsPDFClass = null;
    if (window.jspdf && window.jspdf.jsPDF) {
      jsPDFClass = window.jspdf.jsPDF;
    } else if (window.jsPDF) {
      jsPDFClass = window.jsPDF;
    }

    if (!jsPDFClass) {
      toast('Erreur: jsPDF n\'est pas disponible', 'err');
      return;
    }

    const doc = new jsPDFClass({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const margin = 15;
    const lineHeight = 7;
    let y = margin;

    doc.setFontSize(16);
    doc.text('Eleves sans bulletin', margin, y);
    y += lineHeight * 1.5;

    const tri = (lastHistoryTrimesterFilter || 'ALL').toString().toUpperCase();
    doc.setFontSize(10);
    doc.text(`Filtre actif: ${tri}`, margin, y);
    y += lineHeight * 1.5;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('N°', margin, y);
    doc.text('Nom', margin + 12, y);
    doc.text('Classe', margin + 92, y);
    doc.text('Branche', margin + 130, y);
    doc.text('ID', margin + 160, y);
    y += lineHeight;
    doc.setFont('helvetica', 'normal');

    lastMissingStudents.forEach((s, idx) => {
      if (y > 280) {
        doc.addPage();
        y = margin;
      }
      doc.text(`${idx + 1}`, margin, y);
      doc.text(`${s.name || '—'}`.substring(0, 30), margin + 12, y);
      doc.text(`${s.className || '—'}`.substring(0, 18), margin + 92, y);
      doc.text(`${s.branch || '—'}`.substring(0, 12), margin + 130, y);
      doc.text(`${s.id || '—'}`.substring(0, 20), margin + 160, y);
      y += lineHeight;
    });

    const filename = `eleves_sans_bulletin_${tri}.pdf`;
    doc.save(filename);
    toast(`${lastMissingStudents.length} eleve(s) exporte(s)`, 'ok');
  }

  function showDuplicatesModal() {
    const existingModal = document.getElementById('duplicatesModal');
    if (existingModal) existingModal.remove();

    const dups = Array.isArray(lastDuplicateBulletins) ? lastDuplicateBulletins : [];
    const count = dups.length;

    let listHtml = '';
    if (!count) {
      listHtml = '<div class="empty-state" style="margin:0;"><i class="fas fa-check-circle"></i><h4>Aucun doublon detecte</h4><p>Chaque eleve a au plus un bulletin par trimestre.</p></div>';
    } else {
      listHtml = dups.map((b, idx) => {
        const name = b.studentName || b.nom || b.studentId || '—';
        const cls  = b.class || b.classe || '—';
        const tri  = normalizeTrimesterFilter(b.trimester || b.trimestre || '—');
        const date = b.publishedAt || b.updatedAt || b.createdAt || 0;
        const dateLabel = date ? new Date(parseInt(date)).toLocaleDateString('fr-FR') : '—';
        const sid  = (b.studentId || '').toString().trim();
        const clsNorm = (cls || '').toString().trim();
        const triNorm = (tri || '').toString().trim();
        const canDelete = !!(b._fbPath || (sid && clsNorm && triNorm));
        return `
          <div style="display:grid;grid-template-columns:32px 1fr auto;gap:10px;align-items:center;padding:10px;border:1px solid var(--bdr);border-radius:10px;background:#fff8f0;">
            <div style="font-weight:800;color:var(--warn,#f59e0b);">${idx + 1}</div>
            <div>
              <div style="font-weight:700;color:var(--txt);">${name}</div>
              <div style="font-size:.78rem;color:var(--txt-lt);">Classe: ${cls} &bull; Trimestre: ${tri} &bull; Date: ${dateLabel}</div>
              <div style="font-size:.72rem;color:var(--txt-lt);margin-top:2px;">Cle: ${sid || '—'}__${triNorm || '—'}</div>
              <div style="font-size:.72rem;color:var(--txt-lt);margin-top:2px;word-break:break-all;">${b._fbPath || ''}</div>
            </div>
            <button class="btn btn-danger btn-sm" onclick="deleteDuplicateBulletin(${idx}, this)" title="Supprimer ce doublon" ${canDelete ? '' : 'disabled style="opacity:.55;cursor:not-allowed;"'}>
              <i class="fas fa-trash"></i>
            </button>
          </div>
        `;
      }).join('');
    }

    const modal = document.createElement('div');
    modal.id = 'duplicatesModal';
    modal.className = 'modal-overlay open';
    modal.innerHTML = `
      <div class="modal-box" style="width:100%;max-width:780px;border-radius:16px;">
        <div class="modal-hd">
          <div class="modal-ttl" style="color:var(--warn,#f59e0b);"><i class="fas fa-copy"></i> Bulletins en doublon (${count})</div>
          <button class="modal-close" onclick="this.closest('.modal-overlay').remove()"><i class="fas fa-times"></i></button>
        </div>
        <div style="padding:12px 20px 4px;color:var(--txt-lt);font-size:.85rem;">Ces bulletins sont des anciens duplicata — une version plus recente existe deja. Vous pouvez les supprimer en toute securite.</div>
        <div id="duplicatesListContainer" style="padding:12px 20px 20px;display:flex;flex-direction:column;gap:10px;max-height:55vh;overflow:auto;">${listHtml}</div>
        <div style="padding:14px 20px;border-top:1px solid var(--bdr);display:flex;gap:10px;justify-content:flex-end;">
          <button class="btn btn-ghost" onclick="this.closest('.modal-overlay').remove()">Fermer</button>
          <button class="btn btn-danger" onclick="deleteAllDuplicates()" ${count ? '' : 'disabled'} id="deleteAllDupsBtn">
            <i class="fas fa-trash"></i> Supprimer tous (${count})
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  async function deleteDuplicateBulletin(dupIdx, btnEl) {
    const dup = lastDuplicateBulletins[dupIdx];
    if (!dup) { toast('Doublon introuvable', 'warn'); return; }
    if (!confirm('Supprimer ce doublon ?')) return;
    try {
      if (btnEl) { btnEl.disabled = true; btnEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i>'; }

      if (dup._fbPath) {
        // Direct path known — delete immediately
        await db.ref(dup._fbPath).remove();
      } else {
        // Fallback: search candidate paths
        const sid = (dup.studentId || '').toString().trim();
        const cls = (dup.class || dup.classe || '').toString().trim();
        const tri = (dup.trimester || dup.trimestre || '').toString().trim();
        const student = (window.allStudents || []).find(s => s.id === sid || s._id === sid);
        const branch = (student?.branch || student?.schoolBranch || dup.branch || 'maternelle').toLowerCase();
        const candidatePaths = getBulletinEntryCandidatePaths(branch, cls, sid, tri);
        const legacyPath = `bulletins_${branch}_${normalize(cls)}/${sid}_${tri}`;
        for (const path of [...candidatePaths, legacyPath]) {
          const snap = await db.ref(path).once('value');
          if (snap.exists()) { await db.ref(path).remove(); break; }
        }
      }

      // Remove from local array by index
      lastDuplicateBulletins.splice(dupIdx, 1);
      updateDuplicatesButton();

      // Remove row from modal
      if (btnEl) btnEl.closest('div[style]')?.remove();

      // Update modal header
      const modal = document.getElementById('duplicatesModal');
      if (modal) {
        const remaining = lastDuplicateBulletins.length;
        modal.querySelector('.modal-ttl').innerHTML = `<i class="fas fa-copy"></i> Bulletins en doublon (${remaining})`;
        const deleteAllBtn = modal.querySelector('#deleteAllDupsBtn');
        if (deleteAllBtn) {
          deleteAllBtn.innerHTML = `<i class="fas fa-trash"></i> Supprimer tous (${remaining})`;
          deleteAllBtn.disabled = remaining === 0;
        }
        if (remaining === 0) {
          const container = modal.querySelector('#duplicatesListContainer');
          if (container) container.innerHTML = '<div class="empty-state" style="margin:0;"><i class="fas fa-check-circle"></i><h4>Tous les doublons ont ete supprimes</h4></div>';
        }
      }
      toast('Doublon supprime', 'ok');
    } catch (err) {
      console.error(err);
      toast('Erreur: ' + err.message, 'err');
      if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = '<i class="fas fa-trash"></i>'; }
    }
  }

  async function deleteAllDuplicates() {
    const count = lastDuplicateBulletins.length;
    if (!count) return;
    if (!confirm(`Supprimer les ${count} doublon(s) ? Cette action ne peut pas etre annulee.`)) return;

    const btn = document.getElementById('deleteAllDupsBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Suppression...'; }

    let deleted = 0;
    const toProcess = [...lastDuplicateBulletins];
    for (const b of toProcess) {
      try {
        if (b._fbPath) {
          await db.ref(b._fbPath).remove();
        } else {
          const sid = (b.studentId || '').toString().trim();
          const cls = (b.class || b.classe || '').toString().trim();
          const tri = (b.trimester || b.trimestre || '').toString().trim();
          const student = (window.allStudents || []).find(s => s.id === sid || s._id === sid);
          const branch = (student?.branch || student?.schoolBranch || b.branch || 'maternelle').toLowerCase();
          const candidatePaths = getBulletinEntryCandidatePaths(branch, cls, sid, tri);
          const legacyPath = `bulletins_${branch}_${normalize(cls)}/${sid}_${tri}`;
          for (const path of [...candidatePaths, legacyPath]) {
            const snap = await db.ref(path).once('value');
            if (snap.exists()) { await db.ref(path).remove(); break; }
          }
        }
        deleted++;
      } catch (e) { console.warn('Delete failed for duplicate:', e); }
    }

    lastDuplicateBulletins = [];
    updateDuplicatesButton();
    toast(`${deleted} doublon(s) supprimes`, 'ok');
    const modal = document.getElementById('duplicatesModal');
    if (modal) modal.remove();
    setTimeout(() => loadBulletinHistory(), 600);
  }

  // Calculate general average from bulletin notes
  function calculateGeneralAverage(bulletin) {

    // For annual bulletins, use the precomputed combined T1+T2+T3 percentage.
    if (bulletin && (bulletin.trimester === 'BN' || bulletin.trimestre === 'BN')) {
      const annualAvg = parseFloat(bulletin.generalAverage);
      if (!isNaN(annualAvg)) {
        const avgElement = document.getElementById("generalAverage");
        if (avgElement) avgElement.textContent = annualAvg.toFixed(2) + " %";
        return annualAvg.toFixed(2);
      }
    }

      let total = 0;
      let count = 0;

      Object.keys(bulletin.skills || {}).forEach(subject => {

          const normalizedSubject = normalize(subject);

          const key = Object.keys(maxScores).find(k =>
              normalize(k) === normalizedSubject
          );

          if (!key) return;

          const note = bulletin.skills[subject];
          const max = maxScores[key];

          const examScore = note?.ex != null ? note.ex : note?.exam;

          if (note?.tj != null && examScore != null) {

              const tjPercent = (note.tj / max.tj) * 100;
            const examPercent = (examScore / max.exam) * 100;

              const subjectAverage = (tjPercent + examPercent) / 2;

              total += subjectAverage;
              count++;
          }
      });

      const avg = count > 0 ? (total / count).toFixed(2) : 0;

      const avgElement = document.getElementById("generalAverage");
      if (avgElement) {
          avgElement.textContent = avg + " %";
      }

      return avg;
  }

  // Print bulletin from history
  async function printBulletinFromHistory(studentId, className, trimester) {
    try {
      console.log('🖨️ Print bulletin from history:', {studentId, className, trimester});

      // Find student to get branch
      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      const trimRaw = (trimester || '').toString().trim().toUpperCase();
      const isMergedTrimester = trimRaw === 'ALL' || /^\d\+\d(\+\d)?$/.test(trimRaw);

      if (isMergedTrimester) {
        const bundle = await fetchStudentTrimesterBundle(studentId, className, studentBranch, trimester);
        if (!bundle) {
          toast('Bulletin non trouvé', 'err');
          return;
        }

        const studentSnapshot = await db.ref('students/' + studentId).once('value');
        const studentData = studentSnapshot.exists() ? { id: studentId, ...studentSnapshot.val() } : (student || null);
        const printArea = document.getElementById('printArea');
        if (!printArea) {
          toast('Zone d\'impression introuvable', 'err');
          return;
        }

        printArea.innerHTML = generateA4BulletinHTML(bundle.representative, studentData, bundle.allStudentBulletins);
        setTimeout(() => window.print(), 500);
        toast('Impression lancée...', 'ok');
        return;
      }

      const candidatePaths = getBulletinEntryCandidatePaths(studentBranch, className, studentId, trimester);
      const legacyRefPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;

      let bulletinSnapshot = null;
      let foundPath = null;

      for (const path of [...candidatePaths, legacyRefPath]) {
        const snap = await db.ref(path).once('value');
        if (snap.exists()) {
          bulletinSnapshot = snap;
          foundPath = path;
          console.log('✅ Bulletin trouvé à :', path);
          break;
        }
      }

      if (!bulletinSnapshot || !bulletinSnapshot.exists()) {
        toast('Bulletin non trouvé', 'err');
        return;
      }

      const bulletin = bulletinSnapshot.val();
      const studentSnapshot = await db.ref('students/' + bulletin.studentId).once('value');
      const studentData = studentSnapshot.exists() ? { id: bulletin.studentId, ...studentSnapshot.val() } : null;

      // Load data into #printArea
      await loadBulletinData(bulletin, studentData);

      // Wait a moment for render, then print
      setTimeout(() => {
        window.print();
      }, 500);

      toast('Impression lancée...', 'ok');

    } catch (error) {
      console.error('Erreur lors de l\'impression:', error);
      toast('Erreur lors de l\'impression: ' + error.message, 'err');
    }
  }

  // Preview bulletin in modal - use class-based path
  async function previewBulletin(studentId, className, trimester) {
    try {
      const renderKey = `${studentId}_${className}_${trimester}`;
      console.log('📋 previewBulletin called', renderKey);
      if (window.lastPreviewBulletinKey === renderKey) {
        console.log('previewBulletin skipped (already rendered)', renderKey);
        return;
      }
      window.lastPreviewBulletinKey = renderKey;

      console.log('📋 Preview bulletin:', {studentId, className, trimester});

      // Find student to get branch
      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      const trimRaw = (trimester || '').toString().trim().toUpperCase();
      const isMergedTrimester = trimRaw === 'ALL' || /^\d\+\d(\+\d)?$/.test(trimRaw);

      if (isMergedTrimester) {
        const bundle = await fetchStudentTrimesterBundle(studentId, className, studentBranch, trimester);
        if (!bundle) {
          toast('Bulletin non trouvé', 'err');
          return;
        }

        const studentSnapshot = await db.ref('students/' + studentId).once('value');
        const studentData = studentSnapshot.exists() ? { id: studentId, ...studentSnapshot.val() } : (student || null);

        const printArea = document.getElementById('printArea');
        const previewContent = document.getElementById('previewContent');
        if (!printArea || !previewContent) {
          toast('Zone de prévisualisation introuvable', 'err');
          return;
        }

        printArea.innerHTML = generateA4BulletinHTML(bundle.representative, studentData, bundle.allStudentBulletins);
        document.querySelectorAll('#printArea .bulletin').forEach(b => {
          b.style.height = 'auto';
          b.style.minHeight = '0';
          b.style.overflow = 'hidden';
        });

        previewContent.innerHTML = printArea.innerHTML;
        previewContent.style.transform = 'scale(0.75)';
        previewContent.style.transformOrigin = 'top center';
        if (previewContent.parentElement) {
          previewContent.parentElement.style.overflow = 'auto';
        }

        const previewArea = document.getElementById('previewArea');
        if (previewArea) previewArea.style.display = 'block';
        return;
      }

      const candidatePaths = getBulletinEntryCandidatePaths(studentBranch, className, studentId, trimester);
      const legacyRefPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;

      let bulletinSnapshot = null;
      let foundPath = null;

      for (const path of [...candidatePaths, legacyRefPath]) {
        const snap = await db.ref(path).once('value');
        if (snap.exists()) {
          bulletinSnapshot = snap;
          foundPath = path;
          console.log('✅ Bulletin trouvé à :', path);
          break;
        }
      }

      if (!bulletinSnapshot || !bulletinSnapshot.exists()) {
        toast('Bulletin non trouvé', 'err');
        console.error('Bulletin not found at paths:', candidatePaths, legacyRefPath);
        return;
      }

      const bulletin = bulletinSnapshot.val();

      if (!isPublishedOrLegacyBulletin(bulletin)) {
        toast('Bulletin non publié', 'err');
        return;
      }

      // Find student (optional, bulletin already has student data)
      let studentData = null;
      try {
        const studentSnapshot = await db.ref('students/' + bulletin.studentId).once('value');
        if (studentSnapshot.exists()) {
          studentData = { id: bulletin.studentId, ...studentSnapshot.val() };
        }
      } catch (e) {
        console.warn('Could not load student data:', e);
      }

      // Load data into #printArea (existing design)
      await loadBulletinData(bulletin, studentData);

      // Normalize bulletin sizing for preview
      document.querySelectorAll('#printArea .bulletin').forEach(b => {
        b.style.height = 'auto';
        b.style.minHeight = '0';
        b.style.overflow = 'hidden';
      });

      // Copy content to preview
      const printArea = document.getElementById('printArea');
      const previewContent = document.getElementById('previewContent');
      if (previewContent) {
        previewContent.innerHTML = printArea.innerHTML;
        previewContent.style.transform = 'scale(0.75)';
        previewContent.style.transformOrigin = 'top center';
        if (previewContent.parentElement) {
          previewContent.parentElement.style.overflow = 'auto';
        }
      }

      // Show preview
      const previewArea = document.getElementById('previewArea');
      if (previewArea) {
        previewArea.style.display = 'block';
      }

    } catch (error) {
      console.error('Erreur lors de l\'aperçu:', error);
      toast('Erreur lors de l\'aperçu: ' + error.message, 'err');
    }
  }

  // Show download type selection modal
  function showDownloadTypeModal(studentId, className, trimester) {
    // Store the data in global variables for use in the modal
    window.pendingDownload = { studentId, className, trimester };

    const existingModal = document.getElementById('downloadTypeModal');
    if (existingModal) existingModal.remove();

    // Create and show modal
    const modal = document.createElement('div');
    modal.id = 'downloadTypeModal';
    modal.className = 'modal-overlay open';
    modal.innerHTML = `
      <div class="modal-box" style="width:100%;max-width:400px;border-radius:16px;">
        <div class="modal-hd">
          <div class="modal-ttl">✋ Choisir le type de bulletin</div>
          <button class="modal-close" onclick="this.closest('.modal-overlay').remove()"><i class="fas fa-times"></i></button>
        </div>
        <div style="padding:24px;display:flex;flex-direction:column;gap:12px;">
          <button class="btn btn-blue" style="flex:1;justify-content:center;gap:8px;padding:12px;" onclick="previewBulletinFromDownloadModal()">
            <i class="fas fa-eye"></i> Aperçu du bulletin
          </button>
          <button class="btn btn-blue btn-sm" style="flex:1;justify-content:center;gap:8px;padding:12px;font-size:.9rem;" onclick="printBulletinFromDownloadModal()">
            <i class="fas fa-print"></i> Imprimer
          </button>
          <button class="btn btn-purple" style="flex:1;justify-content:center;gap:8px;padding:12px;" onclick="downloadBulletinConduite(window.pendingDownload.studentId, window.pendingDownload.className, window.pendingDownload.trimester)">
            <i class="fas fa-user-check"></i> Bulletin Conduite
          </button>
          <button class="btn btn-ghost" style="flex:1;justify-content:center;gap:8px;padding:12px;" onclick="downloadBulletinFull(window.pendingDownload.studentId, window.pendingDownload.className, window.pendingDownload.trimester)">
            <i class="fas fa-file-pdf"></i> Bulletin Complet
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  function previewBulletinFromDownloadModal() {
    const payload = window.pendingDownload;
    const modal = document.getElementById('downloadTypeModal');
    if (modal) modal.remove();
    if (!payload) {
      toast('Aucun bulletin sélectionné', 'err');
      return;
    }
    previewBulletin(payload.studentId, payload.className, payload.trimester);
  }

  function printBulletinFromDownloadModal() {
    const payload = window.pendingDownload;
    const modal = document.getElementById('downloadTypeModal');
    if (modal) modal.remove();
    if (!payload) {
      toast('Aucun bulletin sélectionné', 'err');
      return;
    }
    printBulletinFromHistory(payload.studentId, payload.className, payload.trimester);
  }

  // Close preview
  function closePreview() {
    document.getElementById('previewArea').style.display = 'none';
  }

  // ════════════════════════════════════════════════════
  // EDIT BULLETIN FUNCTIONS
  // ════════════════════════════════════════════════════

  // Render notes form inside the edit modal
  function renderEditNotesForm(existingSkills) {
    const c = document.getElementById('editNotesContainer');
    if (!c) return;
    c.innerHTML = '';
    const skills = existingSkills || {};
    BRANCHES.filter(b => b.id !== 'Application').forEach(b => {
      const existing = skills[b.id] || {};
      const tj = existing.tj !== undefined && existing.tj !== null ? existing.tj : '';
      const ex = existing.ex !== undefined && existing.ex !== null ? existing.ex : '';
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:1fr 70px 70px;gap:6px;align-items:center;padding:8px 0;border-bottom:1px solid var(--bdr);';
      row.innerHTML = `
        <div style="font-size:.83rem;font-weight:700;color:var(--txt);">${b.label}</div>
        <input type="number" class="f-input" id="edit-n-${b.id}-tj" min="0" max="50" step="1" placeholder="0–50" value="${tj}" style="text-align:center;padding:6px 4px;">
        <input type="number" class="f-input" id="edit-n-${b.id}-ex" min="0" max="100" step="1" placeholder="0–100" value="${ex}" style="text-align:center;padding:6px 4px;">
      `;
      c.appendChild(row);
    });
  }

  // Render conduct form inside the edit modal
  function renderEditConduiteForm(existingConduct) {
    const c = document.getElementById('editConduiteContainer');
    if (!c) return;
    c.innerHTML = '';
    const conduct = existingConduct || {};
    CONDUITE_ITEMS.forEach((item, idx) => {
      const currentVal = conduct['c' + idx] || '';
      const div = document.createElement('div');
      div.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid #ede9fe;';
      div.innerHTML = `
        <div style="font-size:.82rem;font-weight:600;color:var(--txt);flex:1;">${item}</div>
        <div style="display:flex;gap:5px;" id="edit-cond-sel-${idx}">
          <button type="button" class="cs-btn E${currentVal==='E'?' sel':''}" onclick="editSelConduct(this,'c${idx}')" style="padding:4px 10px;font-size:.75rem;font-weight:800;border-radius:6px;border:2px solid;cursor:pointer;background:${currentVal==='E'?'var(--green)':'transparent'};color:${currentVal==='E'?'#fff':'var(--green)'};border-color:var(--green);">E</button>
          <button type="button" class="cs-btn TB${currentVal==='TB'?' sel':''}" onclick="editSelConduct(this,'c${idx}')" style="padding:4px 10px;font-size:.75rem;font-weight:800;border-radius:6px;border:2px solid;cursor:pointer;background:${currentVal==='TB'?'var(--blue)':'transparent'};color:${currentVal==='TB'?'#fff':'var(--blue)'};border-color:var(--blue);">TB</button>
          <button type="button" class="cs-btn B${currentVal==='B'?' sel':''}" onclick="editSelConduct(this,'c${idx}')" style="padding:4px 10px;font-size:.75rem;font-weight:800;border-radius:6px;border:2px solid;cursor:pointer;background:${currentVal==='B'?'var(--blue-lt)':'transparent'};color:${currentVal==='B'?'#fff':'var(--blue-lt)'};border-color:var(--blue-lt);">B</button>
        </div>
      `;
      c.appendChild(div);
    });
  }

  function editSelConduct(btn, key) {
    const parent = btn.closest('[id^="edit-cond-sel-"]');
    parent.querySelectorAll('.cs-btn').forEach(b => {
      b.style.background = 'transparent';
      if (b.classList.contains('E'))  { b.style.color = 'var(--green)'; b.style.borderColor = 'var(--green)'; }
      if (b.classList.contains('TB')) { b.style.color = 'var(--blue)';  b.style.borderColor = 'var(--blue)'; }
      if (b.classList.contains('B'))  { b.style.color = 'var(--blue-lt)'; b.style.borderColor = 'var(--blue-lt)'; }
      b.classList.remove('sel');
    });
    btn.classList.add('sel');
    const val = btn.textContent.trim();
    if (val === 'E')  { btn.style.background = 'var(--green)';    btn.style.color = '#fff'; }
    if (val === 'TB') { btn.style.background = 'var(--blue)';     btn.style.color = '#fff'; }
    if (val === 'B')  { btn.style.background = 'var(--blue-lt)';  btn.style.color = '#fff'; }
    if (!window._editConduiteValues) window._editConduiteValues = {};
    window._editConduiteValues[key] = val;
  }

  // Open edit bulletin modal
  async function openEditBulletinModal(studentId, className, trimester) {
    try {
      // Find student to get branch
      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      // Get bulletin data from Firebase
      const candidatePaths = getBulletinEntryCandidatePaths(studentBranch, className, studentId, trimester);
      const legacyRefPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;

      let bulletinSnapshot = null;
      let foundPath = null;

      for (const path of [...candidatePaths, legacyRefPath]) {
        const snap = await db.ref(path).once('value');
        if (snap.exists()) {
          bulletinSnapshot = snap;
          foundPath = path;
          break;
        }
      }

      if (!bulletinSnapshot || !bulletinSnapshot.exists()) {
        toast('Bulletin non trouvé', 'err');
        return;
      }

      const bulletin = bulletinSnapshot.val();

      // Fill basic fields
      document.getElementById('editBulletinId').value = studentId;
      document.getElementById('editBulletinClass').value = className;
      document.getElementById('editBulletinTrimester').value = trimester;
      document.getElementById('editStudentName').value = bulletin.studentName || '';
      document.getElementById('editAppréciation').value = bulletin.appreciation || bulletin.commentaire || '';
      document.getElementById('editTeacherName').value = bulletin.teacherName || bulletin.teacher || '';

      // Render dynamic notes and conduct forms with existing values
      const existingSkills = bulletin.skills || bulletin.notes || {};
      const existingConduct = bulletin.conduct || bulletin.conduite || {};
      renderEditNotesForm(existingSkills);
      renderEditConduiteForm(existingConduct);

      // Initialise conduct values state
      window._editConduiteValues = Object.assign({}, existingConduct);

      // Store the Firebase path for later use
      window.editBulletinPath = foundPath;
      window.editBulletinBranch = studentBranch;

      // Show modal
      const modal = document.getElementById('editBulletinModal');
      modal.style.display = 'flex';

      toast('Bulletin chargé pour édition', 'ok');

    } catch (error) {
      console.error('Erreur lors du chargement du bulletin:', error);
      toast('Erreur: ' + error.message, 'err');
    }
  }

  // Close edit bulletin modal
  function closeEditBulletinModal() {
    document.getElementById('editBulletinModal').style.display = 'none';
    document.getElementById('editBulletinForm').reset();
    window._editConduiteValues = {};
  }

  // Save bulletin changes to Firebase
  async function saveBulletinChanges() {
    try {
      const studentId = document.getElementById('editBulletinId').value;
      const className = document.getElementById('editBulletinClass').value;
      const trimester = document.getElementById('editBulletinTrimester').value;
      const studentName = document.getElementById('editStudentName').value.trim();
      const appreciation = document.getElementById('editAppréciation').value.trim();
      const teacherName = document.getElementById('editTeacherName').value.trim();

      if (!studentId || !className || !trimester) {
        toast('Erreur: Données manquantes', 'err');
        return;
      }

      // Collect notes from dynamic TJ/EX inputs
      const notes = {};
      BRANCHES.filter(b => b.id !== 'Application').forEach(b => {
        const tjEl = document.getElementById(`edit-n-${b.id}-tj`);
        const exEl = document.getElementById(`edit-n-${b.id}-ex`);
        const tj = tjEl && tjEl.value !== '' ? parseFloat(tjEl.value) : null;
        const ex = exEl && exEl.value !== '' ? parseFloat(exEl.value) : null;
        if (tj !== null || ex !== null) {
          notes[b.id] = {};
          if (tj !== null) notes[b.id].tj = tj;
          if (ex !== null) notes[b.id].ex = ex;
        }
      });

      // Collect conduct values from buttons
      const conduct = Object.assign({}, window._editConduiteValues || {});

      // Get the stored Firebase path
      const firebasePath = window.editBulletinPath;
      if (!firebasePath) {
        toast('Erreur: Chemin Firebase introuvable', 'err');
        return;
      }

      // Update bulletin in Firebase
      const updatePayload = {
        studentName: studentName,
        appreciation: appreciation,
        appreciation_fr: appreciation,
        commentaire: appreciation,
        teacherName: teacherName,
        teacher: teacherName,
        updatedAt: Date.now()
      };

      if (Object.keys(notes).length > 0) {
        updatePayload.skills = notes;
        updatePayload.notes = notes;
      }

      if (Object.keys(conduct).length > 0) {
        updatePayload.conduct = conduct;
        updatePayload.conduite = conduct;
      }

      await db.ref(firebasePath).update(updatePayload);

      toast('✅ Bulletin mis à jour avec succès', 'ok');

      // Reload the history to show updated data
      setTimeout(() => {
        closeEditBulletinModal();
        loadBulletinHistory();
      }, 800);

    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      toast('Erreur: ' + error.message, 'err');
    }
  }

  // Delete bulletin from Firebase
  async function deleteBulletin(studentId, className, trimester) {
    try {
      // Confirm deletion
      if (!confirm('⚠️ Êtes-vous certain de vouloir supprimer ce bulletin ? Cette action ne peut pas être annulée.')) {
        return;
      }

      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      // Get bulletin path
      const candidatePaths = getBulletinEntryCandidatePaths(studentBranch, className, studentId, trimester);
      const legacyRefPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;

      let foundPath = null;

      for (const path of [...candidatePaths, legacyRefPath]) {
        const snap = await db.ref(path).once('value');
        if (snap.exists()) {
          foundPath = path;
          break;
        }
      }

      if (!foundPath) {
        toast('Bulletin non trouvé', 'err');
        return;
      }

      // Delete from Firebase
      await db.ref(foundPath).remove();

      toast('✅ Bulletin supprimé avec succès', 'ok');

      // Reload the history
      setTimeout(() => {
        loadBulletinHistory();
      }, 800);

    } catch (error) {
      console.error('Erreur lors de la suppression:', error);
      toast('Erreur: ' + error.message, 'err');
    }
  }

  // Download single bulletin as PDF - use class-based path
  async function downloadBulletinPDF(studentId, className, trimester, type = 'academic') {
    try {
      console.log('📥 Download bulletin:', {studentId, className, trimester, type});

      if (!studentId || !className || !trimester) {
        toast('Erreur: Données manquantes pour le téléchargement', 'error');
        return;
      }

      const renderKey = `${studentId}_${className}_${trimester}_${type}`;
      const isReusePreview = window.lastPreviewBulletinKey === renderKey;
      if (!isReusePreview) {
        window.lastPreviewBulletinKey = renderKey;
      }
      window.lastDownloadBulletinKey = renderKey;

      const studentFallback = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (studentFallback?.branch || studentFallback?.schoolBranch || currentTeacher?.branch || currentTeacher?.schoolBranch || 'maternelle').toString().toLowerCase();
      const trimRaw = (trimester || '').toString().trim().toUpperCase();
      const isMergedTrimester = trimRaw === 'ALL' || /^\d\+\d(\+\d)?$/.test(trimRaw);

      if (isMergedTrimester) {
        const bundle = await fetchStudentTrimesterBundle(studentId, className, studentBranch, trimester);
        if (!bundle) {
          toast('Bulletin non trouvé - Vérifiez que le bulletin est publié', 'error');
          return;
        }

        const studentSnapshot = await db.ref('students/' + studentId).once('value');
        const student = studentSnapshot.exists() ? { id: studentId, ...studentSnapshot.val() } : studentFallback;

        const printArea = document.getElementById('printArea');
        if (!printArea) {
          toast('Erreur: zone d\'export introuvable', 'error');
          return;
        }

        if (!isReusePreview) {
          if (type === 'academic') {
            printArea.innerHTML = generateA4BulletinHTML(bundle.representative, student, bundle.allStudentBulletins);
          } else {
            await loadBulletinConduite(bundle.representative, student);
          }
        }

        await new Promise(resolve => setTimeout(resolve, 200));

        const studentNameRaw = (bundle.representative.studentName || bundle.representative.name || student?.name || 'eleve').trim();
        const safeName = studentNameRaw.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').toUpperCase();
        const filename = `Bulletin_${safeName}_${trimester || 'export'}.pdf`;

        const options = {
          margin: 0,
          filename: filename,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            logging: false,
            width: 794,
            height: 1123,
            scrollX: 0,
            scrollY: 0,
            windowWidth: 794,
            windowHeight: 1123
          },
          jsPDF: {
            unit: 'mm',
            format: 'a4',
            orientation: 'portrait',
            compress: true
          },
          pagebreak: {
            mode: 'avoid-all',
            before: '.page-break',
            avoid: ['tr', 'td', '.bul-branch-row', '.bul-info-row']
          }
        };

        if (typeof html2pdf !== 'undefined') {
          printArea.style.height = 'auto';
          printArea.style.minHeight = '0';
          printArea.style.overflow = 'hidden';
          printArea.querySelectorAll('.bulletin').forEach(b => {
            b.style.height = '297mm';
            b.style.maxHeight = '297mm';
            b.style.overflow = 'hidden';
            b.style.pageBreakAfter = 'always';
          });
          try {
            enablePdfExportSizing(printArea);
            await html2pdf().set(options).from(printArea).save();
          } finally {
            disablePdfExportSizing(printArea);
            printArea.style.height = '';
            printArea.style.minHeight = '';
            printArea.style.overflow = '';
          }
        } else {
          toast('Erreur: html2pdf n\'est pas disponible', 'error');
          return;
        }

        toast('Téléchargement du PDF lancé', 'ok');
        return;
      }

      // Try new hierarchical path first, then legacy fields
      const classKey = normalizeClassKey(className);
      const newPaths = [
        `bulletins/maternelle/kacyiru/${classKey.toLowerCase()}/${studentId}_${trimester}`,
        `bulletins/maternelle/gisozi/${classKey.toLowerCase()}/${studentId}_${trimester}`,
        `bulletins/maternelle/kimisagara/${classKey.toLowerCase()}/${studentId}_${trimester}`,
        `bulletins/primaire/kacyiru/${classKey.toLowerCase()}/${studentId}_${trimester}`,
        `bulletins/primaire/gisozi/${classKey.toLowerCase()}/${studentId}_${trimester}`,
        `bulletins/primaire/kimisagara/${classKey.toLowerCase()}/${studentId}_${trimester}`
      ];

      const legacyPaths = [
        `bulletins_maternelle_${classKey.toLowerCase()}/${studentId}_${trimester}`,
        `bulletins_primaire_${classKey.toLowerCase()}/${studentId}_${trimester}`,
        `bulletins_${classKey.toLowerCase()}/${studentId}_${trimester}`
      ];

      const paths = [...newPaths, ...legacyPaths];

      let bulletinSnapshot = null;
      let refPath = '';

      for (const path of paths) {
        const snap = await db.ref(path).once('value');
        if (snap.exists()) {
          bulletinSnapshot = snap;
          refPath = path;
          console.log('✅ Bulletin trouvé à:', path);
          break;
        }
      }

      if (!bulletinSnapshot || !bulletinSnapshot.exists()) {
        console.error('Bulletin non trouvé aux chemins:', paths);
        toast('Bulletin non trouvé - Vérifiez que le bulletin est publié', 'error');
        return;
      }

      const bulletin = bulletinSnapshot.val();

      if (!isPublishedOrLegacyBulletin(bulletin)) {
        toast('Le bulletin n\'est pas publié. Statut: ' + (bulletin.status || 'inconnu'), 'error');
        console.warn('Bulletin status:', bulletin.status);
        return;
      }

      // Find student
      const studentSnapshot = await db.ref('students/' + (bulletin.studentId || studentId)).once('value');
      const student = studentSnapshot.exists() ? { id: bulletin.studentId || studentId, ...studentSnapshot.val() } : null;

      if (!student) {
        console.warn('Étudiant non trouvé:', bulletin.studentId || studentId);
      }

      // Load data into #printArea based on type (avoid re-render if already previewed)
      if (!isReusePreview) {
        if (type === 'academic') {
          await loadBulletinData(bulletin, student);
        } else if (type === 'conduct') {
          await loadBulletinConduite(bulletin, student);
        }
      }

      // Wait for rendering
      await new Promise(resolve => setTimeout(resolve, 200));

      // Generate PDF - optimized for A4 layout with exact measurements from print CSS
      const printArea = document.getElementById('printArea');
      if (!printArea || !printArea.innerHTML) {
        toast('Erreur: Le bulletin n\'a pas pu être préparé pour l\'export', 'error');
        console.error('PrintArea:', printArea, 'HTML:', printArea?.innerHTML);
        return;
      }

      const studentNameRaw = (bulletin.studentName || bulletin.name || student?.name || 'eleve').trim();
      const safeName = studentNameRaw.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').toUpperCase();
      const filename = `Bulletin_${safeName}_${trimester || 'export'}.pdf`;

      const options = {
        margin: [0, 0, 0, 0],
        filename: filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          logging: false,
          allowTaint: true
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all'] }
      };

      if (typeof html2pdf !== 'undefined') {
        try {
          enablePdfExportSizing(printArea);
          await html2pdf().set(options).from(printArea).save();
        } finally {
          disablePdfExportSizing(printArea);
        }
        console.log('✅ PDF généré:', filename);
        toast('✅ PDF téléchargé avec succès', 'ok');
      } else {
        console.error('html2pdf non disponible');
        toast('Erreur: Bibliothèque d\'export non disponible. Utilisez print() à la place', 'error');
        window.print();
      }

    } catch (error) {
      console.error('❌ Erreur lors du téléchargement PDF:', error);
      toast('Erreur lors du téléchargement: ' + (error.message || error), 'error');
    }
  }

  // Download all bulletins as ZIP
  function getStudentInitials(studentName) {
    const fullName = (studentName || 'eleve_inconnu').toString().trim();
    if (!fullName) return 'EL';
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0].slice(0, 2) + parts[1].slice(0, 2)).toUpperCase();
    }
    return parts[0].slice(0, 4).toUpperCase();
  }

  function getCurrentTeacherBranch() {
    return (currentTeacher?.branch || currentTeacher?.schoolBranch || currentTeacher?.branchName || 'maternelle')
      .toString()
      .trim()
      .toLowerCase();
  }

  function getStudentClassRaw(student) {
    return (student?.class || student?.classes || student?.classe || '')
      .toString()
      .trim();
  }

  function isStudentInSelectedHistoryClass(student, classFilter, teacherBranch) {
    if (!classFilter) return true;
    const studentClassRaw = getStudentClassRaw(student);
    const studentClassKey = getClassBranchKey(studentClassRaw, teacherBranch);
    const normalizedFilter = normalizeClassKey(classFilter);
    return studentClassKey === classFilter
      || normalizeClassKey(studentClassRaw) === normalizedFilter
      || areClassesCompatible(studentClassRaw, [classFilter]);
  }

  function normalizeTrimesterFilter(value) {
    const raw = (value || 'all').toString().trim().toUpperCase();
    if (!raw || raw === 'ALL') return 'ALL';
    if (raw === 'T1' || raw === '1') return '1';
    if (raw === 'T2' || raw === '2') return '2';
    if (raw === 'T3' || raw === '3') return '3';
    if (raw === 'BN' || raw === 'ANNUEL' || raw === 'ANNUAL') return 'BN';
    return raw;
  }

  function isPublishedOrLegacyBulletin(data) {
    if (!data) return false;
    const status = (data.status || '').toString().trim().toLowerCase();
    return !status || status === 'published';
  }

  function parseBulletinTimestamp(data) {
    const raw = parseInt(data?.publishedAt || data?.updatedAt || data?.createdAt || '0', 10);
    return Number.isFinite(raw) ? raw : 0;
  }

  function getEffectiveTrimesterList(trimesterSelection) {
    const raw = (trimesterSelection || '').toString().trim().toUpperCase();
    if (!raw || raw === 'ALL') return ['1', '2', '3'];
    if (/^\d\+\d(\+\d)?$/.test(raw)) return raw.split('+').filter(Boolean);
    if (raw === 'T1+T2') return ['1', '2'];

    const normalized = normalizeTrimesterFilter(raw);
    if (normalized === 'ALL') return ['1', '2', '3'];
    return [normalized];
  }

  function pickRepresentativeBulletin(trimesterMap) {
    const preferredOrder = ['2', '1', '3'];
    for (const tri of preferredOrder) {
      if (trimesterMap[tri]) return trimesterMap[tri];
    }
    const values = Object.values(trimesterMap || {});
    if (!values.length) return null;
    values.sort((a, b) => parseBulletinTimestamp(b) - parseBulletinTimestamp(a));
    return values[0] || null;
  }

  async function fetchStudentTrimesterBundle(studentId, className, branchName, trimesterSelection = 'ALL') {
    const trimesters = getEffectiveTrimesterList(trimesterSelection)
      .map(t => normalizeTrimesterFilter(t))
      .filter(t => ['1', '2', '3', 'BN'].includes(t));

    const uniqueTri = Array.from(new Set(trimesters));
    if (!studentId || !className || !uniqueTri.length) return null;

    const allStudentBulletins = {};

    for (const tri of uniqueTri) {
      const candidatePaths = getBulletinEntryCandidatePaths(branchName, className, studentId, tri);
      const legacyPath = `bulletins_${normalizeBranchForMatch(branchName) || 'maternelle'}_${normalize(className)}/${studentId}_${tri}`;
      const fallbackPath = `bulletins_${normalize(className)}/${studentId}_${tri}`;
      const paths = Array.from(new Set([...candidatePaths, legacyPath, fallbackPath]));

      for (const path of paths) {
        const snap = await db.ref(path).once('value');
        if (!snap.exists()) continue;

        const data = snap.val();
        if (!isPublishedOrLegacyBulletin(data)) continue;

        allStudentBulletins[tri] = {
          id: snap.key,
          ...data,
          studentId: data.studentId || studentId,
          class: data.class || data.classe || className,
          branch: data.branch || data.branchName || branchName,
          _sourcePath: path,
          _resolvedTrimester: tri
        };
        break;
      }
    }

    const representative = pickRepresentativeBulletin(allStudentBulletins);
    if (!representative) return null;

    const mergedTrimesters = Object.keys(allStudentBulletins)
      .filter(t => ['1', '2', '3'].includes(t))
      .sort((a, b) => Number(a) - Number(b));

    return {
      representative,
      allStudentBulletins,
      mergedTrimesters,
      mergedLabel: mergedTrimesters.length ? mergedTrimesters.map(t => `T${t}`).join('+') : 'T?'
    };
  }

  function matchesTrimesterFilter(bulletin, normalizedFilter) {
    if (!normalizedFilter || normalizedFilter === 'ALL') return true;
    const tri = normalizeTrimesterFilter(bulletin?.trimester || bulletin?.trimestre || '');
    return tri === normalizedFilter;
  }

  function getTrimesterFilterLabel(value) {
    const normalized = normalizeTrimesterFilter(value);
    if (normalized === '1') return 'T1';
    if (normalized === '2') return 'T2';
    if (normalized === '3') return 'T3';
    if (normalized === 'BN') return 'BN';
    return 'TOUS_TRIMESTRES';
  }

  async function getLatestPublishedBulletinForStudent(student, teacherBranch, trimesterFilter = 'all') {
    const studentId = student?.id || student?._id;
    const className = getStudentClassRaw(student);
    if (!studentId || !className) return null;

    const trimesters = trimesterFilter && trimesterFilter !== 'all'
      ? [String(trimesterFilter).replace(/[^0-9]/g, '') || String(trimesterFilter)]
      : ['3', '2', '1'];

    for (const tri of trimesters) {
      const candidatePaths = getBulletinEntryCandidatePaths(teacherBranch, className, studentId, tri);
      const legacyPath = `bulletins_${teacherBranch}_${normalize(className)}/${studentId}_${tri}`;
      const fallbackPath = `bulletins_${normalize(className)}/${studentId}_${tri}`;
      const paths = Array.from(new Set([...candidatePaths, legacyPath, fallbackPath]));

      for (const path of paths) {
        const snap = await db.ref(path).once('value');
        if (!snap.exists()) continue;

        const data = snap.val();
        if (!isPublishedOrLegacyBulletin(data)) continue;

        return {
          id: snap.key,
          ...data,
          studentId: data.studentId || studentId,
          class: data.class || data.classe || className,
          branch: data.branch || data.branchName || teacherBranch,
          _sourcePath: path,
          _resolvedTrimester: String(data.trimester || data.trimestre || tri)
        };
      }
    }

    return null;
  }

  async function downloadAllBulletinsAsZip() {
    const trimesterFilter = (document.getElementById('historyClassSelect')?.value || 'all').toString().trim();
    const normalizedTrimesterFilter = normalizeTrimesterFilter(trimesterFilter);

    try {
      toast('Préparation du ZIP...', 'info');
      const downloadBtn = document.getElementById('downloadZipBtn');
      downloadBtn.disabled = true;
      downloadBtn.innerHTML = '<i class="fas fa-hourglass-half"></i> Génération...';

      // 1. FETCH STUDENTS (only teacher's students)
      const studentsSnapshot = await db.ref('students').once('value');
      let allStudents = [];
      if (studentsSnapshot.exists()) {
        studentsSnapshot.forEach(child => {
          allStudents.push({ id: child.key, ...child.val() });
        });
      }

      // Use advanced filtering to get accessible students
      const students = await getAccessibleStudents(allStudents);

      const teacherBranch = getCurrentTeacherBranch();

      // No class filter anymore, this selector is trimester-based
      const filteredStudents = students;

      // 2. FETCH BULLETINS BY STUDENT
      // For ALL: merge trimesters (T1+T2[+T3]) into one rendered bulletin per student.
      const bulletinResults = await Promise.all(
        filteredStudents.map(async (student) => {
          if (normalizedTrimesterFilter === 'ALL') {
            const className = getStudentClassRaw(student);
            const bundle = await fetchStudentTrimesterBundle(student.id || student._id, className, teacherBranch, 'ALL');
            if (!bundle) return null;
            return {
              ...bundle.representative,
              _allStudentBulletins: bundle.allStudentBulletins,
              _virtualTrimester: bundle.mergedTrimesters.join('+') || 'ALL',
              _mergedTrimestersLabel: bundle.mergedLabel
            };
          }

          return getLatestPublishedBulletinForStudent(student, teacherBranch, normalizedTrimesterFilter);
        })
      );
      const uniqueBulletins = bulletinResults.filter(Boolean);
      const missingStudents = filteredStudents.filter((_, idx) => !bulletinResults[idx]);

      if (missingStudents.length > 0) {
        for (const s of missingStudents) {
          const newId = Date.now() + Math.random().toString(36).substr(2, 9);
          await db.ref("notifications/" + newId).set({
            message: `Bulletin manquant pour: ${s.name || "Élève inconnu"}`,
            studentName: s.name || "",
            teacherId: currentTeacher?.id || "",
            type: "missing_bulletin",
            createdAt: Date.now(),
            read: false
          });
        }
        toast(`Notifications créées pour ${missingStudents.length} bulletin(s) manquant(s)`, 'warn');
      }

      // 4. SORT BULLETINS
      uniqueBulletins.sort((a, b) => (a.studentName || "").localeCompare(b.studentName || ""));

      console.log('📄 Found bulletins for ZIP:', uniqueBulletins.length);

      const zip = new JSZip();
      const periodName = getTrimesterFilterLabel(normalizedTrimesterFilter);
      const teacherName = (currentTeacher?.name || currentTeacher?.displayName || 'Enseignant').replace(/[^a-zA-Z0-9]/g, '_');

      const classAcademicPages = [];
      const classConductPages = [];

      if (uniqueBulletins.length === 0) {
        toast('Aucun bulletin à télécharger', 'warn');
        return;
      }

      for (const bulletin of uniqueBulletins) {
        const student = filteredStudents.find(s => s.id === bulletin.studentId);
        if (!student) {
          console.warn('⚠️ Student not found for bulletin:', bulletin.studentId);
          continue;
        }

        console.log('📋 Processing bulletin for:', student.name || 'Élève');

        try {
          const fullBulletin = { ...bulletin };
          const allStudentBulletins = fullBulletin._allStudentBulletins || {};
          console.log('✅ Loaded full bulletin with skills:', fullBulletin.skills ? Object.keys(fullBulletin.skills).length + ' subjects' : 'No skills');

          fullBulletin.skills = convertSkillPointsToGrades(fullBulletin.skills);

          const studentName = (fullBulletin.studentName || student.name || 'eleve_inconnu').trim();

          const fullHtml = generateA4BulletinHTML(fullBulletin, student, allStudentBulletins);
          const parser = new DOMParser();
          const doc = parser.parseFromString(fullHtml, 'text/html');
          const acadElem = doc.getElementById('bulAcad');
          const condElem = doc.getElementById('bulCond');

          if (!acadElem || !condElem) {
            console.warn('⚠️ Impossible de trouver les sections académiques/conduite pour', studentName);
            continue;
          }

          classAcademicPages.push(acadElem.outerHTML);
          classConductPages.push(condElem.outerHTML);

          const printArea = document.getElementById('printArea');
          if (!printArea) {
            throw new Error('printArea introuvable');
          }

          // 1) Student academic PDF
          printArea.innerHTML = acadElem.outerHTML;
          printArea.style.cssText = 'display:block!important; position:fixed!important; top:0!important; left:0!important; width:210mm!important; z-index:-1!important; background:white!important;';
          let academicBlob;
          try {
            enablePdfExportSizing(printArea);
            academicBlob = await html2pdf().set({
              margin: 0,
              image: { type: 'jpeg', quality: 0.98 },
              html2canvas: { scale: 2, useCORS: true, allowTaint: true, scrollY: 0 },
              jsPDF: { unit: 'mm', format: 'a4' },
              pagebreak: { mode: ['avoid-all'] }
            }).from(printArea).outputPdf('blob');
          } finally {
            disablePdfExportSizing(printArea);
          }
          printArea.style.cssText = 'display:none!important';

          // 2) Student conduct PDF
          printArea.innerHTML = condElem.outerHTML;
          printArea.style.cssText = 'display:block!important; position:fixed!important; top:0!important; left:0!important; width:210mm!important; z-index:-1!important; background:white!important;';
          let conductBlob;
          try {
            enablePdfExportSizing(printArea);
            conductBlob = await html2pdf().set({
              margin: 0,
              image: { type: 'jpeg', quality: 0.98 },
              html2canvas: { scale: 2, useCORS: true, allowTaint: true, scrollY: 0 },
              jsPDF: { unit: 'mm', format: 'a4' },
              pagebreak: { mode: ['avoid-all'] }
            }).from(printArea).outputPdf('blob');
          } finally {
            disablePdfExportSizing(printArea);
          }
          printArea.style.cssText = 'display:none!important';
          await new Promise(r => setTimeout(r, 300));

          // On conserve la construction des pages de classe, mais on n'écrit pas de fichiers individuels.
          // Cela évite un ZIP avec des centaines de fichiers individuels.

          toast(`Préparation des pages pour ${studentName} (académique + conduite)...`, 'info');

        } catch (err) {
          console.error('❌ Error processing bulletin for', student.name, ':', err);
        }
      }

      // 6. Générer PDF de classe consolidés (académique et conduite)
      const classFolderName = (periodName || 'TOUS_TRIMESTRES').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').toUpperCase();

      const printArea = document.getElementById('printArea');
      if (!printArea) {
        throw new Error('printArea introuvable pour les PDF de classe');
      }

      if (classAcademicPages.length > 0) {
        printArea.innerHTML = classAcademicPages.map(section => `<div>${section}</div><div style="page-break-after:always;"></div>`).join('');
        let classAcademicBlob;
        try {
          enablePdfExportSizing(printArea);
          classAcademicBlob = await html2pdf().set({
            margin: [0.3, 0.3, 0.3, 0.3],
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, logging: false },
            jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'], before: '.page-break' }
          }).from(printArea).outputPdf('blob');
        } finally {
          disablePdfExportSizing(printArea);
        }
        zip.file(`CLASSE_${classFolderName}_ACADEMIQUE.pdf`, classAcademicBlob);
      }

      if (classConductPages.length > 0) {
        printArea.innerHTML = classConductPages.map(section => `<div>${section}</div><div style="page-break-after:always;"></div>`).join('');
        let classConductBlob;
        try {
          enablePdfExportSizing(printArea);
          classConductBlob = await html2pdf().set({
            margin: [0.3, 0.3, 0.3, 0.3],
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, logging: false },
            jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'], before: '.page-break' }
          }).from(printArea).outputPdf('blob');
        } finally {
          disablePdfExportSizing(printArea);
        }
        zip.file(`CLASSE_${classFolderName}_CONDUITE.pdf`, classConductBlob);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bulletins_${teacherName}_${periodName}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      console.log('✅ ZIP downloaded successfully with', uniqueBulletins.length, 'bulletins');
      toast('ZIP téléchargé avec succès (' + uniqueBulletins.length + ' bulletins)', 'ok');

    } catch (error) {
      console.error('Erreur lors du téléchargement ZIP:', error);
      toast('Erreur lors du téléchargement: ' + error.message, 'err');
    } finally {
      const downloadBtn = document.getElementById('downloadZipBtn');
      downloadBtn.disabled = false;
      downloadBtn.innerHTML = '<i class="fas fa-download"></i> Télécharger ZIP';
    }
  }

  async function downloadAllBulletinsAsTwoPDFs() {
    const trimesterFilterRaw = (document.getElementById('historyClassSelect')?.value || 'all').toString().trim();
    const trimester = normalizeTrimesterFilter(trimesterFilterRaw);

    try {
      let jsPDFClass = null;
      if (window.jspdf && window.jspdf.jsPDF) {
        jsPDFClass = window.jspdf.jsPDF;
      } else if (window.jsPDF) {
        jsPDFClass = window.jsPDF;
      } else {
        toast('Erreur: jsPDF non disponible. Rechargez la page.', 'err');
        return;
      }

      const h2c = window.html2canvas || (typeof html2canvas !== 'undefined' ? html2canvas : null);
      if (!h2c) {
        toast('Erreur: html2canvas non disponible. Rechargez la page.', 'err');
        return;
      }

      toast('Préparation des PDF académiques et conduites...', 'info');
      const btn = document.getElementById('downloadTwoPdfBtn');
      if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-hourglass-half"></i> Génération...'; }

      // Récupérer les étudiants accessibles
      const studentsSnapshot = await db.ref('students').once('value');
      let allStudents = [];
      if (studentsSnapshot.exists()) {
        studentsSnapshot.forEach(child => allStudents.push({ id: child.key, ...child.val() }));
      }
      const students = await getAccessibleStudents(allStudents);

      const teacherBranch = getCurrentTeacherBranch();

      // No class filter anymore, this selector is trimester-based
      const filteredStudents = students;

      // Charger le bulletin publié (trimestre choisi, ou dernier) pour chaque élève accessible
      const bulletinResults = await Promise.all(
        filteredStudents.map(student => getLatestPublishedBulletinForStudent(student, teacherBranch, trimester === 'ALL' ? 'all' : trimester))
      );

      const sortedBulletins = bulletinResults
        .filter(Boolean)
        .filter(b => b.studentName && b.status === 'published')
        .sort((a, b) => (a.studentName || '').localeCompare(b.studentName || '', 'fr', { sensitivity: 'base' }));

      if (sortedBulletins.length === 0) {
        toast('Aucun bulletin publié trouvé pour cette classe.', 'warn');
        return;
      }
      const academicDoc = new jsPDFClass({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      const conductDoc  = new jsPDFClass({ unit: 'mm', format: 'a4', orientation: 'portrait' });

      // Make printArea visible for capture
      const printArea = document.getElementById('printArea');
      printArea.style.cssText = `
        display: block !important;
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: 210mm !important;
        height: 297mm !important;
        overflow: hidden !important;
        z-index: 99999 !important;
        background: white !important;
        opacity: 1 !important;
        visibility: visible !important;
      `;

      // Show overlay to block user interaction during generation
      const overlay = document.createElement('div');
      overlay.id = 'pdfOverlay';
      overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:99998;display:flex;align-items:center;justify-content:center;color:white;font-size:1.2rem;font-family:sans-serif;';
      overlay.innerHTML = '<div style="text-align:center"><div style="font-size:2rem;margin-bottom:10px">⏳</div><div id="pdfProgress">Génération en cours...</div></div>';
      document.body.appendChild(overlay);

      let firstPage = true;
      const total = sortedBulletins.length;

      for (let currentIndex = 0; currentIndex < sortedBulletins.length; currentIndex++) {
        const bulletin = sortedBulletins[currentIndex];
        const student = students.find(s => s.id === bulletin.studentId) || { name: bulletin.studentName || 'Élève inconnu' };

        // Update progress
        document.getElementById('pdfProgress').textContent =
          `Génération: ${bulletin.studentName} (${currentIndex + 1}/${total})`;

        // Populate bulletin data
        await loadBulletinData(bulletin, student);

        // CRITICAL: wait for browser to fully render the DOM
        await new Promise(resolve => requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            setTimeout(resolve, 300)
          )
        ));

        // Capture #bulAcad (already visible inside printArea)
        const bulAcad = document.getElementById('bulAcad');
        let acadCanvas;
        try {
          enablePdfExportSizing(bulAcad);
          acadCanvas = await h2c(bulAcad, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            willReadFrequently: true,
            logging: false,
            backgroundColor: '#ffffff',
            windowWidth: bulAcad.scrollWidth,
            windowHeight: bulAcad.scrollHeight
          });
        } finally {
          disablePdfExportSizing(bulAcad);
        }
        const acadImgData = acadCanvas.toDataURL('image/jpeg', 0.95);
        if (!firstPage) academicDoc.addPage();
        academicDoc.addImage(acadImgData, 'JPEG', 0, 0, 210, 297);

        // === CAPTURE CONDUCT PAGE ===
        // Add initials badge to conduct page before capture
        const bulCond = document.getElementById('bulCond');
        const initials = (bulletin.studentName||'').trim()
          .split(' ').slice(0,2).map(w=>(w[0]||'').toUpperCase()).join('');

        // Add temporary initials badge
        const badge = document.createElement('div');
        badge.id = 'tempInitialsBadge';
        badge.style.cssText = 'position:absolute;top:12px;right:90px;background:#2c3e50;color:white;padding:4px 14px;border-radius:20px;font-weight:bold;font-size:1rem;z-index:999;font-family:sans-serif;';
        badge.textContent = initials;
        bulCond.style.position = 'relative';
        bulCond.appendChild(badge);

        await new Promise(resolve => requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            setTimeout(resolve, 300)
          )
        ));

        let condCanvas;
        try {
          enablePdfExportSizing(bulCond);
          condCanvas = await h2c(bulCond, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            willReadFrequently: true,
            logging: false,
            backgroundColor: '#ffffff',
            windowWidth: bulCond.scrollWidth,
            windowHeight: bulCond.scrollHeight
          });
        } finally {
          disablePdfExportSizing(bulCond);
        }
        const condImgData = condCanvas.toDataURL('image/jpeg', 0.95);
        if (!firstPage) conductDoc.addPage();
        conductDoc.addImage(condImgData, 'JPEG', 0, 0, 210, 297);

        // Remove badge after capture
        const existingBadge = document.getElementById('tempInitialsBadge');
        if (existingBadge) existingBadge.remove();

        firstPage = false;
      }

      // Hide printArea again
      printArea.style.cssText = 'display: none !important;';

      // Remove overlay
      const overlayEl = document.getElementById('pdfOverlay');
      if (overlayEl) overlayEl.remove();

      // Save both PDFs
      const classLabel = getTrimesterFilterLabel(trimester);
      academicDoc.save('bulletins_academiques_' + classLabel + '.pdf');
      await new Promise(resolve => setTimeout(resolve, 500));
      conductDoc.save('conduites_' + classLabel + '.pdf');

      toast('PDF Académique et Conducte générés avec succès', 'ok');

    } catch (error) {
      console.error('Erreur lors de la génération des 2 PDF:', error);
      toast('Erreur lors de la génération des PDF: ' + error.message, 'err');
    } finally {
      const btn = document.getElementById('downloadTwoPdfBtn');
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-file-pdf"></i> Télécharger 2 PDF (Acad + Cond)'; }
    }
  }

  // Load bulletin data into #bulAcad and #bulCond elements
  async function loadBulletinData(bulletin, student) {
    console.log("loadBulletinData called", bulletin?.studentId);

    // Safety checks
    if (!bulletin || !student) {
      console.error('Bulletin ou élève manquant');
      return;
    }

    // Get elements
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
      appT1note: document.getElementById('appT1note'),
      appT2note: document.getElementById('appT2note'),
      appT3note: document.getElementById('appT3note')
    };

    // Fill student info
    if (elements.bulNom) elements.bulNom.textContent = bulletin.studentName || student.name || student.nom || '—';
    if (elements.bulDegre) elements.bulDegre.textContent = student.degree || student.degre || 'Maternelle';
    if (elements.bulEns) elements.bulEns.textContent = bulletin.teacherName || bulletin.teacher || 'Enseignant';
    if (elements.bulClasse) elements.bulClasse.textContent = bulletin.class || student.classes || student.classe || '—';
    if (elements.bulBranche) elements.bulBranche.textContent = bulletin.branch || student.branch || 'Maternelle';

    // School year
    if (elements.bulAnnee2 && bulletin.annee) {
      const year = bulletin.annee;
      elements.bulAnnee2.textContent = `${year}–${year + 1}`;
    }

    // Load all student bulletins for combined display
    const className = normalize(bulletin.class || student?.classes || student?.classe);
    const branchName = (bulletin.branch || student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();
    const studentId = bulletin.studentId;
    const allStudentBulletins = {};

    try {
      let firebasePath;
      if (branchName === 'kimisagara') {
        firebasePath = `bulletins/maternelle/${branchName}/${normalize(className)}`;
      } else {
        firebasePath = `bulletins_maternelle_${normalize(className)}`;
      }

      const classRef = db.ref(firebasePath);
      const classSnapshot = await classRef.once('value');

      if (classSnapshot.exists()) {
        classSnapshot.forEach(child => {
          const b = child.val();
          if (b && b.studentId === studentId && (b.status === 'published' || !b.status || b.status === 'draft')) {
            const tri = b.trimester || '1';
            allStudentBulletins[tri] = b;
          }
        });
      }
    } catch (error) {
      console.warn(`⚠️ Could not load student bulletins:`, error);
    }

    // Academic data - subjects
    if (elements.bulSubjectsBody) {
      const allSubjects = new Set();
      Object.values(allStudentBulletins).forEach(b => {
        if (b && b.skills) {
          Object.keys(b.skills).forEach(subject => {
            if (subject.toLowerCase().trim() !== 'application') {
              allSubjects.add(subject);
            }
          });
        }
      });

      let subjectsHtml = '';
      allSubjects.forEach(subject => {
        const subjectName = subject.toString().replace(/_/g, ' ').replace(/-/g, ' ').trim().replace(/\b\w/g, m => m.toUpperCase());

        const getTJ = (tri) => {
          const b = allStudentBulletins[tri];
          if (b && b.skills && b.skills[subject] && b.skills[subject].tj !== undefined && b.skills[subject].tj !== null) {
            const g = normalizeGradeCode(b.skills[subject].tj);
            return g ? `<span class="${gradeBulletinClass(g)}">${gradeToKindergartenSkill(g)}</span>` : '—';
          }
          return '—';
        };

        const getEX = (tri) => {
          const b = allStudentBulletins[tri];
          if (b && b.skills && b.skills[subject] && b.skills[subject].ex !== undefined && b.skills[subject].ex !== null) {
            const g = normalizeGradeCode(b.skills[subject].ex);
            return g ? `<span class="${gradeBulletinClass(g)}">${gradeToKindergartenSkill(g)}</span>` : '—';
          }
          return '—';
        };

        subjectsHtml += `<div class="bul-branch-row">
          <div class="bul-branch-name">${subjectName}</div>
          <div class="bul-branch-tri">
            <div class="bul-cell">${getTJ('1')}</div>
            <div class="bul-cell">${getEX('1')}</div>
          </div>
          <div class="bul-branch-tri">
            <div class="bul-cell">${getTJ('2')}</div>
            <div class="bul-cell">${getEX('2')}</div>
          </div>
          <div class="bul-branch-tri">
            <div class="bul-cell">${getTJ('3')}</div>
            <div class="bul-cell">${getEX('3')}</div>
          </div>
        </div>`;
      });
      elements.bulSubjectsBody.innerHTML = subjectsHtml;
    }

    // Application grades
    ['1', '2', '3'].forEach(tri => {
      const b = allStudentBulletins[tri];
      const noteEl = elements[`appT${tri}note`];
      if (!noteEl) return;

      let appGrade = '';
      if (b && b.applicationGrade) {
        // applicationGrade is stored as a direct field on published bulletins
        appGrade = normalizeGradeCode(b.applicationGrade);
      } else if (b && b.skills && typeof b.skills === 'object') {
        const appEntry = Object.entries(b.skills).find(([subject]) => normalize(subject) === 'application');
        if (appEntry && appEntry[1] && typeof appEntry[1] === 'object') {
          const app = appEntry[1];
          const tj = parseFloat(app.tj);
          const ex = parseFloat(app.ex !== undefined ? app.ex : app.exam);
          if (!isNaN(tj) && !isNaN(ex)) {
            appGrade = numToGrade((tj + ex) / 2) || '';
          } else if (!isNaN(tj)) {
            appGrade = numToGrade(tj) || '';
          } else if (!isNaN(ex)) {
            appGrade = numToGrade(ex) || '';
          } else {
            appGrade = normalizeGradeCode(app.tj || app.ex || app.exam || '');
          }
        }
      }

      if (appGrade) {
        const appCls = gradeBulletinClass(appGrade);
        const appLabel = gradeToKindergartenSkill(appGrade) || '—';
        noteEl.innerHTML = `<span class="${appCls}">${appLabel}</span>`;
      } else {
        noteEl.textContent = '—';
      }
    });

    // Conduct data
    if (elements.bulCondBody) {
      let conductHtml = '';
      const conductItems = [
        'Respect des enseignants et des camarades',
        'Politesse et bonnes manières',
        'Obéissance aux consignes',
        'Discipline en classe',
        'Ponctualité et assiduité',
        'Propreté et hygiène personnelle',
        'Participation aux activités',
        'Esprit de partage et de collaboration'
      ];
      const condHead = document.getElementById('bulCondHead');
      const condTable = document.getElementById('bulCondTable');
      const isAnnualConduct = ['BN'].includes(`${bulletin.trimester || bulletin.trimestre || ''}`.toUpperCase());

      if (condHead) {
        condHead.innerHTML = isAnnualConduct
          ? '<tr><th>Conduite de l\'enfant</th><th>T1</th><th>T2</th><th>T3</th></tr>'
          : '<tr><th>Conduite de l\'enfant</th><th>Note / Mention</th></tr>';
      }
      if (condTable) {
        condTable.classList.toggle('cond-tbl-annual', isAnnualConduct);
      }

      const normalizeConductKey = (value) => (value || '')
        .toString()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .toLowerCase();

      const renderConductCell = (raw) => {
        if (raw === null || raw === undefined || raw === '') return '—';
        const normalized = raw.toString().trim().toUpperCase();
        if (normalized === 'E') return 'Excellents(E)';
        if (normalized === 'TB') return 'Très Bien(TB)';
        if (normalized === 'B') return 'Bien(B)';
        if (normalized === 'EF' || normalized === 'EFFORT') return 'Effort';
        return raw;
      };

      if (isAnnualConduct) {
        const getConductSource = (tri, idx) => {
          const b = allStudentBulletins[tri] || {};
          const conductObj = b.conduct || b.conduite || {};
          return conductObj[`c${idx}`] || conductObj[idx] || '';
        };

        conductItems.forEach((item, idx) => {
          const t1 = renderConductCell(getConductSource('1', idx));
          const t2 = renderConductCell(getConductSource('2', idx));
          const t3 = renderConductCell(getConductSource('3', idx));
          conductHtml += `<tr><td>${item}</td><td class="text-center">${t1}</td><td class="text-center">${t2}</td><td class="text-center">${t3}</td></tr>`;
        });
      } else {
        const conductData = (bulletin.conduct && typeof bulletin.conduct === 'object')
          ? bulletin.conduct
          : ((bulletin.conduite && typeof bulletin.conduite === 'object') ? bulletin.conduite : {});

        conductItems.forEach((item, idx) => {
          const normalizedItem = normalizeConductKey(item);
          const matchedEntry = Object.entries(conductData).find(([key]) => {
            const normalizedKey = normalizeConductKey(key);
            return normalizedKey === normalizedItem
              || normalizedKey === normalizeConductKey(`c${idx}`)
              || normalizedKey.includes(normalizedItem)
              || normalizedItem.includes(normalizedKey);
          });
          const safeGrade = matchedEntry && matchedEntry[1] ? renderConductCell(matchedEntry[1]) : '—';
          conductHtml += `<tr><td>${item}</td><td class="text-center">${safeGrade}</td></tr>`;
        });
      }

      elements.bulCondBody.innerHTML = conductHtml;
    }

    // Comment
    if (elements.bulCommentaire) {
      elements.bulCommentaire.textContent = bulletin.appreciation || bulletin.commentaire || bulletin.comment || 'Excellent travail cette année. Continuez ainsi !';
    }

    // General average
    const average = calculateGeneralAverage(bulletin);
    if (elements.generalAverage) {
      elements.generalAverage.textContent = average;
    }
  }

  // Generate complete HTML bulletin with embedded CSS for ZIP download
  function generateBulletinHTMLForZIP(bulletin, student, allStudentBulletins = {}) {
    // Get the A4 HTML content
    const bulletinHTML = generateA4BulletinHTML(bulletin, student, allStudentBulletins);

    // Extract and embed CSS styles (simplified version for ZIP)
    const embeddedCSS = `
      <style>
        /* Page setup for A4 */
        @page {
          size: A4;
          margin: 10mm;
        }

        /* Basic reset and fonts */
        * { box-sizing: border-box; }
        body { margin: 0; padding: 0; font-family: "Nunito", sans-serif; background: #fff; }

        /* Bulletin container - A4 dimensions with height constraint */
        .bulletin {
          background: #FFF8DC;
          border: 6px solid #FFB6C1;
          border-radius: 12px;
          width: 210mm;
          height: 297mm;
          padding: 6mm;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          justify-content: flex-start;
          gap: 0;
          overflow: hidden;
          font-family: Nunito, sans-serif;
          font-size: 0.82rem;
          position: relative;
          page-break-after: always;
        }

        /* Header styles */
        .bul-hd {
          padding: 8px 10px 6px;
          border-bottom: 3px solid #0f3d72;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }

        .bul-hd-left {
          display: flex;
          align-items: center;
          gap: 12px;
          flex: 1;
        }

        .bul-circle {
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: #0f3d72;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          font-size: .5rem;
          font-weight: 800;
          text-align: center;
          line-height: 1.3;
          padding: 4px;
          flex-shrink: 0;
        }

        .bul-circle img {
          height: 40px;
          width: auto;
          object-fit: contain;
        }

        .bul-school h3 {
          font-family: 'Playfair Display', serif;
          font-size: 1.1rem;
          font-weight: 700;
          color: #0f3d72;
          line-height: 1.1;
          margin: 0;
        }

        .bul-tagline {
          font-size: .68rem;
          color: #4a90e2;
          font-weight: 600;
          font-style: italic;
        }

        /* Sub-title */
        .bul-sub-title {
          padding: 5px 12px;
          text-align: center;
          border-bottom: 1px solid #ddd;
          font-size: .76rem;
          font-weight: 700;
          font-style: italic;
          color: #333;
        }

        /* Info grid */
        .bul-info-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          border-bottom: 2px solid #0f3d72;
        }

        .bul-info-row {
          display: flex;
          align-items: stretch;
          border-bottom: 1px solid #ddd;
          border-right: 1px solid #ddd;
        }

        .bul-info-row:nth-child(2n) { border-right: none; }

        .bul-info-lbl {
          background: #0f3d72;
          color: #fff;
          padding: 6px 8px;
          font-size: .64rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: .3px;
          min-width: 80px;
          display: flex;
          align-items: center;
        }

        .bul-info-val {
          padding: 6px 8px;
    font-size: .72rem;
          flex: 1;
          display: flex;
          align-items: center;
          min-height: 32px;
        }

        /* Branches header */
        .bul-branches-hd {
          display: grid;
          table-layout: fixed;
          grid-template-columns: 2fr repeat(3, 1fr);
          background: #0f3d72;
          color: #fff;
        }

        .bh-lbl {
          padding: 8px 10px;
          font-size: .7rem;
          font-weight: 900;
          text-transform: uppercase;
          border-right: 1px solid rgba(255,255,255,.2);
        }

        .bul-tri-hd {
          display: flex;
          flex-direction: column;
          align-items: center;
          border-right: 1px solid rgba(255,255,255,.2);
        }

        .bul-tri-name {
          font-size: .62rem;
          font-weight: 800;
          text-align: center;
          padding: 4px;
        }

        .bul-tri-cols {
          display: grid;
          grid-template-columns: 1fr 1fr;
          width: 100%;
        }

        .bul-tri-col {
          padding: 4px 2px;
          font-size: .52rem;
          font-weight: 700;
          text-align: center;
          border-top: 1px solid rgba(255,255,255,.2);
        }

        /* Subjects list - constrained height to fit A4 */
        .bul-subjects-list {
          border: 2px solid #0f3d72;
          border-top: none;
          max-height: 150mm; /* Limit height to prevent overflow */
          overflow: hidden; /* Hide overflow content */
        }

        .bul-branch-row {
          display: grid;
          table-layout: fixed;
          grid-template-columns: 2fr repeat(3, 1fr);
          border-bottom: 1px solid #ddd;
          height: auto;
        }

        .bul-branch-row:last-child { border-bottom: none; }

        .bul-branch-name {
          padding: 8px 10px;
          font-size: .70rem;
          font-weight: 700;
          background: #f8f9fa;
          border-right: 1px solid #ddd;
        }

        .bul-branch-tri {
          display: grid;
          grid-template-columns: 1fr 1fr;
          border-right: 1px solid #ddd;
        }

        .bul-branch-tri:last-child { border-right: none; }

        .bul-cell {
          padding: 3px 2px;
          text-align: center;
          font-size: .58rem;
          font-weight: 700;
          border-right: 1px solid #ddd;
          word-break: break-word;
          overflow-wrap: break-word;
          white-space: normal;
          line-height: 1.2;
        }

        .bul-cell:last-child { border-right: none; }

        .bul-cell span {
          display: block;
          font-size: .58rem;
          text-align: center;
          word-break: break-all;
          line-height: 1.1;
        }

        /* Application row */
        .bul-app-row {
          display: grid;
          grid-template-columns: 1.7fr 1fr 1fr 1fr;
          background: linear-gradient(135deg, rgba(200,168,75,.15), rgba(200,168,75,.05));
          border: 2px solid #d4af37;
          border-top: none;
        }

        .bul-app-name {
          padding: 8px 10px;
          font-size: .75rem;
          font-weight: 700;
          background: rgba(200,168,75,.1);
          border-right: 1px solid #d4af37;
        }

        .bul-app-cell {
          padding: 8px 4px;
          text-align: center;
          font-size: .8rem;
          font-weight: 700;
          border-right: 1px solid #d4af37;
        }

        .bul-app-cell:last-child { border-right: none; }

        /* Comments */
        .bul-comment-hd {
          padding: 8px 12px;
          background: #0f3d72;
          color: #fff;
          font-size: .76rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: .3px;
          margin-top: 15px;
        }

        .bul-comment-body {
          padding: 6px 10px;
          font-size: 0.68rem;
          color: #333;
          font-style: italic;
          border: 1px solid #ddd;
          border-top: none;
          flex: 0 0 auto;
          min-height: 30px;
          max-height: 60px;
          overflow: hidden;
          line-height: 1.4;
        }

        /* Signatures */
        .bul-sigs {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          border: 1px solid #ddd;
          margin-top: 6px;
        }
        .bul-sigs-cond {
          margin-top: auto;
          border-top: 1px solid #ddd;
        }

        .bul-sig {
          padding: 8px 6px;
          text-align: center;
          border-right: 1px solid #ddd;
        }
        .bul-sig:last-child { border-right: none; }
        .bul-sig-ttl {
          font-size: .62rem;
          font-weight: 700;
          color: #666;
          margin-bottom: 4px;
        }
        .bul-sig-dots {
          font-size: .65rem;
          color: #999;
          letter-spacing: 2px;
        }

        .bul-sig-ttl {
          font-size: .7rem;
          font-weight: 700;
          margin-bottom: 8px;
          color: #666;
        }

        .bul-sig-dots {
          border-bottom: 1px dotted #666;
          padding-bottom: 4px;
          font-size: .8rem;
          color: #666;
        }

        /* Conduct table */
        .bul-conduct-hd {
          padding: 8px 12px;
          background: #0f3d72;
          color: #fff;
          font-size: .76rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: .3px;
          margin-top: 15px;
        }

        .bul-conduct-body {
          border: 2px solid #0f3d72;
          border-top: none;
        }

        .bul-conduct-body table {
          width: 100%;
          border-collapse: collapse;
        }

        .bul-conduct-body td {
          padding: 6px 8px;
          border-bottom: 1px solid #ddd;
          font-size: .75rem;
        }

        .bul-conduct-body td:first-child {
          font-weight: 600;
          width: 70%;
        }

        .bul-conduct-body td:last-child {
          text-align: center;
          font-weight: 900;
          font-size: .9rem;
        }

        /* Conduct container - constrained height */
        .bul-cond-container {
          padding: 8px 12px;
          overflow: hidden;
          flex: 0 0 auto;
        }

        .cond-tbl {
          width: 100%;
          display: block;
          max-height: 256px;
          overflow: hidden;
          border-collapse: collapse;
        }

        .cond-tbl-annual {
          table-layout: fixed;
        }

        .cond-tbl-annual th,
        .cond-tbl-annual td {
          padding: 10px 8px;
          text-align: center;
        }

        .cond-tbl-annual td:first-child {
          text-align: left;
        }

        .cond-tbl th {
          background: #0f3d72;
          color: #fff;
          padding: 9px 12px;
          font-size: .73rem;
          font-weight: 800;
          text-align: left;
        }

        .cond-tbl th:last-child {
          text-align: center;
        }

        .cond-tbl td {
          padding: 10px 12px;
          font-size: .75rem;
          border-bottom: 1px solid #ddd;
          font-weight: 600;
        }

        .cond-tbl td:last-child {
          text-align: center;
        }

        .cond-tbl tr:nth-child(even) td {
          background: rgba(26,92,168,.022);
        }

        /* Grade colors */
        .bul-e { background: #d4edda; color: #155724; }
        .bul-tb { background: #cce5ff; color: #004085; }
        .bul-b { background: #fff3cd; color: #856404; }
        .bul-ef { background: #f8d7da; color: #721c24; }
        .bul-nd { background: #e2e3e5; color: #383d41; }

        .page2 { justify-content: flex-start; gap: 0; }

        /* Watermark */
        .watermark {
          position: absolute;
          inset: 0;
          background-image: url('asset/img/logo_eden.png');
          background-position: center;
          background-repeat: no-repeat;
          background-size: 22rem;
          opacity: .08;
          pointer-events: none;
        }

        /* Page break for print */
        .page-break { page-break-before: always; }

        /* Print optimizations */
        @media print {
          .bulletin {
            box-shadow: none;
            border: none;
            margin: 0;
            max-width: none;
            width: 100%;
          }
          .watermark { opacity: 0.05; }
        }
      </style>
    `;

    // Return complete HTML document
    return `<!DOCTYPE html>
  <html lang="fr">
  <head>
  <link rel="icon" type="image/png" sizes="32x32" href="/asset/img/logo_eden.png">
      <link rel="apple-touch-icon" href="/asset/img/logo_eden.png">
      <meta name="theme-color" content="#1e3a5f">
     
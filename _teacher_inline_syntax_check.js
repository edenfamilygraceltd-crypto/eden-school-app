
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": "Eden Family School",
        "url": "https://edensmart-c7019.web.app/",
        "logo": "https://edensmart-c7019.web.app/asset/img/logo_eden.png",
        "image": "https://edensmart-c7019.web.app/asset/img/logo_eden.png"
      }
      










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
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Bulletin Maternelle - ${student?.name || 'Élève'}</title>
      ${embeddedCSS}
  </head>
  <body>
      ${bulletinHTML}
  </body>
  </html>`;
  }

  // Generate complete A4 bulletin HTML
  function generateA4BulletinHTML(bulletin, student, allStudentBulletins = {}) {
    if (!bulletin || !student) return '';

    const studentName = bulletin.studentName || student?.name || student?.nom || '—';
    const degree = student?.degree || student?.degre || 'Maternelle';
    const teacherName = bulletin.teacherName || bulletin.teacher || 'Enseignant';
    const className = bulletin.class || student?.classes || student?.classe || '—';
    const year = bulletin.annee || new Date().getFullYear();
    const trimestre = bulletin.trimester || bulletin.trimestre || '1';

    // Get all subjects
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

    // Build subject rows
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

    // Application grade
    const appGradeCode = normalizeGradeCode(bulletin.applicationGrade || calculateApplicationGrade(bulletin.skills));
    const appGradeLabel = gradeToKindergartenSkill(appGradeCode) || '—';
    const appGradeClass = gradeBulletinClass(appGradeCode);

    // Per-trimester Application grade for annual bulletin
    const getAppForTri = (tri) => {
      const b = allStudentBulletins && allStudentBulletins[tri];
      if (!b) return '—';
      let code = '';
      if (b.applicationGrade) {
        // applicationGrade stored as direct field on published bulletins
        code = normalizeGradeCode(b.applicationGrade);
      } else if (b.skills && typeof b.skills === 'object') {
        const _norm = s => (s || '').toString().toLowerCase().trim().replace(/\s+/g, '');
        const appEntry = Object.entries(b.skills).find(([s]) => _norm(s) === 'application');
        if (appEntry && appEntry[1] && typeof appEntry[1] === 'object') {
          const app = appEntry[1];
          const tj = parseFloat(app.tj);
          const ex = parseFloat(app.ex !== undefined ? app.ex : app.exam);
          if (!isNaN(tj) && !isNaN(ex)) code = numToGrade((tj + ex) / 2) || '';
          else if (!isNaN(tj)) code = numToGrade(tj) || '';
          else if (!isNaN(ex)) code = numToGrade(ex) || '';
          else code = normalizeGradeCode(app.tj || app.ex || app.exam || '');
        }
      }
      if (!code) return '—';
      return `<span class="${gradeBulletinClass(code)}">${gradeToKindergartenSkill(code)}</span>`;
    };

    // Conduct rows
    let conductHtml = '';
    const conductItems = [
      'Respect des enseignants et des camarades',
      'Politesse et bonnes manières',
      'Obéissance aux consignes',
      'Discipline en classe',
      'Ponctualité et assiduité',
      'Propreté et hygiène personnelle',
      'Participation aux activités',
      "Esprit de partage et de collaboration"
    ];

    const normalizeConductValue = (raw) => {
      if (raw === null || raw === undefined || raw === '') return '';
      const value = raw.toString().trim().toUpperCase();
      if (['E', 'TB', 'B', 'EF'].includes(value)) return value;
      if (value === 'EFFORT' || value === 'À AMÉLIORER' || value === 'A AMELIORER') return 'EF';
      return value;
    };

    const renderConductCell = (raw) => {
      const grade = normalizeConductValue(raw);
      if (!grade) return '—';
      return grade === 'E' ? 'Excellents(E)' : grade === 'TB' ? 'Très Bien(TB)' : grade === 'B' ? 'Bien(B)' : grade === 'EF' ? 'Effort' : grade;
    };

    const getConductSource = (tri, idx) => {
      const b = allStudentBulletins[tri] || {};
      const conductObj = b.conduct || b.conduite || {};
      return conductObj['c' + idx] || conductObj[idx] || '';
    };

    const annualConduct = `${trimestre}`.toUpperCase() === 'BN';

    if (annualConduct) {
      conductItems.forEach((item, idx) => {
        const t1 = renderConductCell(getConductSource('1', idx));
        const t2 = renderConductCell(getConductSource('2', idx));
        const t3 = renderConductCell(getConductSource('3', idx));
        conductHtml += `<tr><td>${item}</td><td class="text-center"><span class="${t1 === 'Excellents(E)' ? 'bul-e' : t1 === 'Très Bien(TB)' ? 'bul-tb' : t1 === 'Bien(B)' ? 'bul-b' : t1 === 'Effort' ? 'bul-ef' : 'bul-nd'}" style="font-weight:900;font-size:.95rem;">${t1}</span></td><td class="text-center"><span class="${t2 === 'Excellents(E)' ? 'bul-e' : t2 === 'Très Bien(TB)' ? 'bul-tb' : t2 === 'Bien(B)' ? 'bul-b' : t2 === 'Effort' ? 'bul-ef' : 'bul-nd'}" style="font-weight:900;font-size:.95rem;">${t2}</span></td><td class="text-center"><span class="${t3 === 'Excellents(E)' ? 'bul-e' : t3 === 'Très Bien(TB)' ? 'bul-tb' : t3 === 'Bien(B)' ? 'bul-b' : t3 === 'Effort' ? 'bul-ef' : 'bul-nd'}" style="font-weight:900;font-size:.95rem;">${t3}</span></td></tr>`;
      });
    } else if (bulletin.conduct && typeof bulletin.conduct === 'object') {
      conductItems.forEach((item, idx) => {
        const rawGrade = bulletin.conduct['c' + idx];
        const grade = typeof rawGrade === 'number' ? getGrade(rawGrade) : (rawGrade || '—');
        const gradeLabel = grade === 'E' ? 'Excellents(E)' : grade === 'TB' ? 'Très Bien(TB)' : grade === 'B' ? 'Bien(B)' : grade === 'Ef' ? 'Effort(Ef)' : grade || '—';
        const classLabel = grade === 'E' ? 'bul-e' : grade === 'TB' ? 'bul-tb' : grade === 'B' ? 'bul-b' : grade === 'Ef' ? 'bul-ef' : 'bul-nd';
        conductHtml += `<tr><td>${item}</td><td class="text-center"><span class="${classLabel}" style="font-weight:900;font-size:.95rem;">${gradeLabel}</span></td></tr>`;
      });
    } else {
      conductItems.forEach(item => {
        conductHtml += `<tr><td>${item}</td><td class="text-center">—</td></tr>`;
      });
    }

    const appreciation = bulletin.appreciation || bulletin.commentaire || 'Excellent travail cette année. Continuez ainsi !';

    return `
      <!-- PAGE 1: ACADÉMIQUE -->
      <div class="bulletin page1" id="bulAcad">
        <div class="watermark"></div>
        <div class="bul-hd">
          <div class="bul-hd-left">
            <div class="bul-circle"><img src="asset/img/logo_eden.png" alt="Logo"></div>
            <div class="bul-school">
              <h3>EDEN FAMILY SCHOOL</h3>
              <div class="bul-tagline">Learning by doing</div>
            </div>
          </div>
          <div class="bul-page-header-right">
            <div class="bul-circle bul-hd-right-circle"><img src="asset/img/logo_eden.png" alt="Logo"></div>
          </div>
        </div>

        <div class="bul-sub-title">Bulletin de la section maternelle – Année scolaire <span>${year}–${year + 1}</span></div>

        <div class="bul-info-grid">
          <div class="bul-info-row">
            <div class="bul-info-lbl">NOM:</div>
            <div class="bul-info-val">${studentName}</div>
          </div>
          <div class="bul-info-row">
            <div class="bul-info-lbl">DEGRE</div>
            <div class="bul-info-val">${degree}</div>
          </div>
          <div class="bul-info-row">
            <div class="bul-info-lbl">ENSEIGNANT(E)</div>
            <div class="bul-info-val">${teacherName}</div>
          </div>
          <div class="bul-info-row">
            <div class="bul-info-lbl">CLASSE</div>
            <div class="bul-info-val">${className}</div>
          </div>
          <div class="bul-info-row">
            <div class="bul-info-lbl">BRANCHE</div>
            <div class="bul-info-val">${bulletin.branch || 'Maternelle'}</div>
          </div>
        </div>

        <!-- Tableau branches × trimestres -->
        <div class="bul-branches-hd">
          <div class="bh-lbl">BRANCHES</div>
          <div class="bul-tri-hd">
            <div class="bul-tri-name">1<sup>ER</sup> TRIMESTRE</div>
            <div class="bul-tri-cols">
              <div class="bul-tri-col">TRAVAUX<br>JOURNAL</div>
              <div class="bul-tri-col">EXAMEN</div>
            </div>
          </div>
          <div class="bul-tri-hd">
            <div class="bul-tri-name">2<sup>E</sup> TRIMESTRE</div>
            <div class="bul-tri-cols">
              <div class="bul-tri-col">TRAVAUX<br>JOURNAL</div>
              <div class="bul-tri-col">EXAMEN</div>
            </div>
          </div>
          <div class="bul-tri-hd">
            <div class="bul-tri-name">3<sup>E</sup> TRIMESTRE</div>
            <div class="bul-tri-cols">
              <div class="bul-tri-col">TRAVAUX<br>JOURNAL</div>
              <div class="bul-tri-col">EXAMEN</div>
            </div>
          </div>
        </div>

        <div class="bul-subjects-list">
          ${subjectsHtml}
        </div>

        <!-- Application row -->
        <div class="bul-app-row">
          <div class="bul-app-name">Application</div>
          <div class="bul-app-cell">${trimestre === 'BN' ? getAppForTri('1') : (trimestre === '1' ? `<span class="${appGradeClass}">${appGradeLabel}</span>` : '—')}</div>
          <div class="bul-app-cell">${trimestre === 'BN' ? getAppForTri('2') : (trimestre === '2' ? `<span class="${appGradeClass}">${appGradeLabel}</span>` : '—')}</div>
          <div class="bul-app-cell">${trimestre === 'BN' ? getAppForTri('3') : (trimestre === '3' ? `<span class="${appGradeClass}">${appGradeLabel}</span>` : '—')}</div>
        </div>

        <div class="bul-comment-hd">Commentaire</div>
        <div class="bul-comment-body">${appreciation}</div>

        <div class="bul-sigs">
          <div class="bul-sig"><div class="bul-sig-ttl">signature de l'enseignant:</div><div class="bul-sig-dots">………………………</div></div>
          <div class="bul-sig"><div class="bul-sig-ttl">Sceau de l'école</div></div>
          <div class="bul-sig"><div class="bul-sig-ttl">Direction<br><strong>Nom et signature</strong></div><div class="bul-sig-dots">………………………</div></div>
        </div>

        <div class="bul-legal">
          <p>Note importante : le bulletin est sans valeur s'il est raturé ou surchargé.</p>
          <p>Interdiction formelle de reproduire ce bulletin sous peine des sanctions prévues par la loi.</p>
        </div>
      </div>

      <!-- PAGE 2: CONDUITE -->
      <div class="bulletin page2" id="bulCond" style="justify-content:flex-start;gap:0;">
        <div class="watermark"></div>
        <div class="bul-hd">
          <div class="bul-hd-left">
            <div class="bul-circle"><img src="asset/img/logo_eden.png" alt="Logo"></div>
            <div class="bul-school">
              <h3>EDEN FAMILY SCHOOL</h3>
              <div class="bul-tagline">Learning by doing</div>
            </div>
          </div>
          <div class="bul-page-header-right">
            <div class="bul-circle bul-hd-right-circle"><img src="asset/img/logo_eden.png" alt="Logo"></div>
          </div>
        </div>

        <div class="cond-title-bar">CONDUITE</div>

        <div class="bul-cond-container">
          <table class="cond-tbl${annualConduct ? ' cond-tbl-annual' : ''}">
            <thead><tr><th>Conduite de l'enfant</th>${annualConduct ? '<th>T1</th><th>T2</th><th>T3</th>' : '<th>Note / Mention</th>'}</tr></thead>
            <tbody>
              ${conductHtml}
            </tbody>
          </table>

          <div class="cond-legend bul-cond-legend-mt">
            <div class="cond-legend-hd">Note / Mention</div>
            <div class="cond-legend-row">
              <div class="cond-legend-item leg-e">Excellents(E)</div>
              <div class="cond-legend-item leg-tb">Très Bien(TB)</div>
              <div class="cond-legend-item leg-b">Bien(B)</div>
            </div>
          </div>
        </div>

        <div class="bul-sigs bul-sigs-cond">
          <div class="bul-sig"><div class="bul-sig-ttl">signature des parents:</div><div class="bul-sig-dots">………………………</div></div>
          <div class="bul-sig"><div class="bul-sig-ttl">Sceau de l'école</div></div>
          <div class="bul-sig"><div class="bul-sig-ttl">Direction<br><strong>Nom et signature</strong></div><div class="bul-sig-dots">………………………</div></div>
        </div>

        <div class="bul-legal">
          <p>Note importante : le bulletin est sans valeur s'il est raturé ou surchargé.</p>
          <p>Interdiction formelle de reproduire ce bulletin sous peine des sanctions prévues par la loi.</p>
        </div>
      </div>
    `;
  }

  // Load only conduct data into #printArea
  async function loadBulletinConduite(bulletin, student) {
    if (!bulletin || !student) {
      console.error('Bulletin ou élève manquant');
      return;
    }

    // Get elements - load bulletin template first if not loaded
    const printArea = document.getElementById('printArea');
    if (!printArea.innerHTML.includes('bulCondBody')) {
      // Load the full bulletin first
      await loadBulletinData(bulletin, student);
    }

    // Now load conduct - use the requested bulletin's conduct
    const bulCondBody = document.getElementById('bulCondBody');
    const conductSource = (bulletin.conduct && typeof bulletin.conduct === 'object')
      ? bulletin.conduct
      : ((bulletin.conduite && typeof bulletin.conduite === 'object') ? bulletin.conduite : null);
    const annualConduct = [bulletin.trimester, bulletin.trimestre].some(t => `${t || ''}`.toUpperCase() === 'BN');

    if (annualConduct) {
      // For BN conduct export, the full bulletin rendering already populates the
      // annual conduct table from the underlying trimester bulletins.
      await loadBulletinData(bulletin, student);
      return;
    }

    const conductItems = [
        'Respect des enseignants et des camarades',
        'Politesse et bonnes manières',
        'Obéissance aux consignes',
        'Discipline en classe',
        'Ponctualité et assiduité',
        'Propreté et hygiène personnelle',
        'Participation aux activités',
        "Esprit de partage et de collaboration"
      ];

      const normalizeConductValue = (raw) => {
        if (raw === null || raw === undefined || raw === '') return '';
        const value = raw.toString().trim().toUpperCase();
        if (['E','TB','B','EF'].includes(value)) return value;
        if (value === 'EFFORT' || value === 'À AMÉLIORER' || value === 'A AMELIORER') return 'EF';
        return value;
      };

      const renderGradeCell = (raw) => {
        const grade = normalizeConductValue(raw);
        if (!grade) return '<span class="bul-nd">—</span>';
        const cls = grade === 'E' ? 'bul-e' : grade === 'TB' ? 'bul-tb' : grade === 'B' ? 'bul-b' : grade === 'EF' ? 'bul-ef' : 'bul-nd';
        const label = grade === 'E' ? 'Excellents(E)' : grade === 'TB' ? 'Très Bien(TB)' : grade === 'B' ? 'Bien(B)' : grade === 'EF' ? 'Effort' : grade;
        return `<span class="${cls}" style="font-weight:900;font-size:.88rem;">${label}</span>`;
      };

      let conductHtml = '';
      if (typeof conductSource === 'object' && Object.keys(conductSource).length > 0) {
        conductItems.forEach((item, idx) => {
          const rawGrade = conductSource['c'+idx];
          const grade = typeof rawGrade === 'number' ? getGrade(rawGrade) : (rawGrade || '—');
          const gradeText = grade==='E'?'Excellents(E)':grade==='TB'?'Très Bien(TB)':grade==='B'?'Bien(B)':grade==='Ef'?'Effort(Ef)':grade||'—';
          const vcls = grade==='E'?'bul-e':grade==='TB'?'bul-tb':grade==='B'?'bul-b':grade==='Ef'?'bul-ef':'bul-nd';
          conductHtml += `<tr><td>${item}</td><td class="text-center"><span class="${vcls}" style="font-weight:900;font-size:.88rem;font-family:'Courier New',monospace;">${gradeText}</span></td></tr>`;
        });
      } else {
        conductItems.forEach(item => {
          conductHtml += `<tr><td>${item}</td><td class="text-center">—</td></tr>`;
        });
      }

      bulCondBody.innerHTML = conductHtml;
    }

  // Download bulletin conduite
  async function downloadBulletinConduite(studentId, className, trimester) {
    try {
      const modal = document.getElementById('downloadTypeModal');
      if (modal) modal.remove();

      console.log('📥 Download conduite bulletin:', {studentId, className, trimester});

      // Find student to get branch
      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      const refPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;
      const bulletinSnapshot = await db.ref(refPath).once('value');

      if (!bulletinSnapshot.exists()) {
        toast('Bulletin non trouvé', 'err');
        return;
      }

      const bulletin = bulletinSnapshot.val();
      const studentDataSnapshot = await db.ref('students/' + bulletin.studentId).once('value');
      const studentData = studentDataSnapshot.exists() ? { id: bulletin.studentId, ...studentDataSnapshot.val() } : null;

      await loadBulletinConduite(bulletin, studentData);

      const printArea = document.getElementById('printArea');
      const studentNameRaw = (bulletin.studentName || bulletin.name || 'eleve').trim();
      const safeName = studentNameRaw.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').toUpperCase();
      const options = {
        margin: [0, 0, 0, 0],
        filename: `Bulletin_${safeName}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css'], before: '.page-break' }
      };

      html2pdf().set(options).from(printArea).save();
      console.log('✅ Conduite PDF downloaded');
      toast('PDF Conduite téléchargé avec succès', 'ok');
    } catch (error) {
      console.error('Erreur du téléchargement conduite:', error);
      toast('Erreur: ' + error.message, 'err');
    }
  }

  // Download full bulletin
  async function downloadBulletinFull(studentId, className, trimester) {
    try {
      const modal = document.getElementById('downloadTypeModal');
      if (modal) modal.remove();

      await downloadBulletinPDF(studentId, className, trimester, 'academic');
    } catch (error) {
      console.error('Erreur du téléchargement complet:', error);
      toast('Erreur: ' + error.message, 'err');
    }
  }

  // Filter bulletin history by search
  function filterBulletinHistory() {
    const searchTerm = document.getElementById('histSearch').value.toLowerCase();
    const cards = document.querySelectorAll('.bulletin-card');

    cards.forEach(card => {
      const studentName = card.querySelector('.bulletin-card-name').textContent.toLowerCase();
      const isVisible = !searchTerm || studentName.includes(searchTerm);
      card.style.display = isVisible ? 'flex' : 'none';
    });
  }

  /* ══════════════════════════════════════
    MATERNELLE BULLETIN MANAGEMENT
  ══════════════════════════════════════ */

  // Load maternelle bulletins for specific class with STRICT teacher verification
  async function loadMaternelleBulletins(className, selectedTrimester = '') {
    const teacherBranch = (currentTeacher?.branch || currentTeacher?.schoolBranch || 'maternelle').toLowerCase();
    const teacherClassKey = getClassBranchKey(className, currentTeacher?.branch || currentTeacher?.schoolBranch || '');
    const teacherClassPath = normalizeClassKey(teacherClassKey);
    const refPath = `bulletins_${teacherBranch}_${teacherClassPath}`;

    try {
      let snapshot = await db.ref(refPath).once('value');

      // Fallback legacy path, branchless
      if (!snapshot.exists() && className) {
        const legacyPath = `bulletins_maternelle_${normalizeClassKey(className).toLowerCase()}`;
        console.warn('Fallback to legacy bulletin path:', legacyPath);
        snapshot = await db.ref(legacyPath).once('value');
      }
      const data = snapshot.val() || {};
      const bulletins = Object.values(data);

      console.log("📄 All bulletins from", refPath + ":", bulletins.length);

      // STRICT FILTER: Only teacher's bulletins and matching trimester
      const filtered = bulletins.filter(b => {
        const teacherMatch = b.teacherId === currentTeacher?.uid || b.teacherId === currentTeacher?.id;
        const branchMatch = (b.branch || '').toString().toLowerCase().trim() === (currentTeacher?.branch || currentTeacher?.schoolBranch || '').toString().toLowerCase().trim();
        const classMatch = (b.class || b.classe || '').toString().toLowerCase().trim() === (teacherClass || '').toString().toLowerCase().trim();
        const trimesterMatch = !selectedTrimester || (b.trimester || '') === selectedTrimester;

        return teacherMatch && branchMatch && classMatch && trimesterMatch;
      });

      console.log("✅ Filtered bulletins (strict verification):", filtered.length);

      displayMaternelle(filtered);
    } catch (error) {
      console.error('Erreur lors du chargement des bulletins maternelle:', error);
      toast('Erreur de chargement des bulletins', 'err');
    }
  }

  // Display maternelle bulletins list
  function displayMaternelle(list) {
    const container = document.getElementById("list");

    if (!container) return;

    container.innerHTML = "";

    let html = "";
    list.forEach(b => {
      html += `
        <div class="bulletin-card">
          <div class="bulletin-card-info">
            <div class="bulletin-card-name">${b.name || 'Élève inconnu'}</div>
            <div class="bulletin-card-meta">
              <span><i class="fas fa-users"></i> ${b.class || 'Classe inconnue'}</span>
              <span><i class="fas fa-calendar"></i> Trim. ${b.trimester || 'N/A'}</span>
            </div>
          </div>
          <div class="bulletin-card-actions">
            <button class="btn btn-green btn-sm" onclick="downloadOne('${b.studentId}', '${b.class}', '${b.trimester}')">
              <i class="fas fa-download"></i> Télécharger
            </button>
            <button class="btn btn-blue btn-sm" onclick="editMaternelle('${b.studentId}', '${b.class}', '${b.trimester}')">
              <i class="fas fa-edit"></i> Modifier
            </button>
          </div>
        </div>`;
    });

    container.innerHTML = html;
  }

  // Edit maternelle bulletin
  async function editMaternelle(studentId, className, trimester) {
    try {
      // Find student to get branch
      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      const refPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;
      const snapshot = await db.ref(refPath).once('value');

      if (!snapshot.exists()) {
        toast('Bulletin non trouvé', 'err');
        return;
      }

      const data = snapshot.val();

      // Load data into form fields (assuming form exists)
      const nameField = document.getElementById("editName");
      const appreciationField = document.getElementById("editAppreciation");
      const notesField = document.getElementById("editMaternelleNotes");
      const conductField = document.getElementById("editMaternelleConduite");

      if (nameField) nameField.value = data.name || '';
      if (appreciationField) appreciationField.value = data.appreciation || data.commentaire || '';
      if (notesField) notesField.value = data.skills ? JSON.stringify(data.skills, null, 2) : (data.notes ? JSON.stringify(data.notes, null, 2) : '');
      if (conductField) conductField.value = data.conduct ? JSON.stringify(data.conduct, null, 2) : (data.conduite ? JSON.stringify(data.conduite, null, 2) : '');

      // Show edit modal
      const editModal = document.getElementById('editMaternelleModal');
      if (editModal) {
        editModal.style.display = 'block';
        // Store current bulletin info for saving
        editModal.dataset.studentId = studentId;
        editModal.dataset.className = className;
        editModal.dataset.trimester = trimester;
      }

      console.log("Editing maternelle bulletin:", data);
      toast('Bulletin chargé pour modification', 'ok');

    } catch (error) {
      console.error('Erreur lors du chargement du bulletin:', error);
      toast('Erreur lors du chargement: ' + error.message, 'err');
    }
  }

  // Download ZIP of maternelle bulletins
  async function downloadZipMaternelle(className) {
    try {
      toast('Préparation du ZIP maternelle...', 'info');

      const zip = new JSZip();
      const teacherClass = normalize(className);
      const teacherBranch = (currentTeacher?.branch || currentTeacher?.schoolBranch || 'maternelle').toLowerCase();
      const refPath = `bulletins_${teacherBranch}_${teacherClass}`;

      const snapshot = await db.ref(refPath).once('value');
      const data = snapshot.val() || {};
      const bulletins = Object.values(data);

      console.log("📄 All bulletins for ZIP:", bulletins.length);

      // STRICT FILTER: Only teacher's bulletins with data
      const filtered = bulletins.filter(b => {
        const teacherMatch = b.teacherId === currentTeacher?.uid || b.teacherId === currentTeacher?.id;
        const branchMatch = (b.branch || '').toString().toLowerCase().trim() === (currentTeacher?.branch || currentTeacher?.schoolBranch || '').toString().toLowerCase().trim();
        const classMatch = (b.class || b.classe || '').toString().toLowerCase().trim() === (teacherClass || '').toString().toLowerCase().trim();

        // Check if bulletin has actual data (not empty)
        const hasSkills = b.skills && typeof b.skills === 'object' && Object.keys(b.skills).length > 0;
        const hasConduct = b.conduct && typeof b.conduct === 'object' && Object.keys(b.conduct).length > 0;
        const hasData = hasSkills || hasConduct;

        return teacherMatch && branchMatch && classMatch && hasData;
      });

      console.log("✅ Filtered bulletins for ZIP:", filtered.length);

      // Process each bulletin sequentially
      for (const b of filtered) {
        try {
          // Find student data
          const student = allStudents.find(s => s.id === b.studentId || s._id === b.studentId);

          // Load all bulletins for this student (for complete display)
          const allStudentBulletins = {};
          const studentId = b.studentId;

          try {
            let firebasePath;
            if (teacherBranch === 'kimisagara') {
              firebasePath = `bulletins/maternelle/${teacherBranch}/${teacherClass}`;
            } else {
              firebasePath = `bulletins_maternelle_${teacherClass}`;
            }

            const classRef = db.ref(firebasePath);
            const classSnapshot = await classRef.once('value');

            if (classSnapshot.exists()) {
              classSnapshot.forEach(child => {
                const bulletinData = child.val();
                if (bulletinData && bulletinData.studentId === studentId && bulletinData.status === 'published') {
                  const tri = bulletinData.trimester || '1';
                  allStudentBulletins[tri] = bulletinData;
                }
              });
            }
          } catch (error) {
            console.warn(`⚠️ Could not load student bulletins for ZIP:`, error);
          }

          // Generate HTML content with embedded CSS
          const htmlContent = generateBulletinHTMLForZIP(b, student, allStudentBulletins);

          // Create filename
          const studentNameRaw = (b.studentName || b.name || student?.name || 'eleve').trim();
          const safeName = studentNameRaw.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').toUpperCase();
          const fileName = `Bulletin_${safeName}_T${b.trimester || 'NA'}.html`;

          // Add to ZIP
          zip.file(fileName, htmlContent);

        } catch (error) {
          console.error('Erreur lors du traitement du bulletin pour ZIP:', error);
        }
      }

      if (filtered.length === 0) {
        toast('Aucun bulletin à télécharger', 'warn');
        return;
      }

      const blob = await zip.generateAsync({ type: "blob" });

      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `maternelle_${className}_bulletins.zip`;
      link.click();

      toast('ZIP maternelle téléchargé avec succès', 'ok');

    } catch (error) {
      console.error('Erreur lors du téléchargement ZIP:', error);
      toast('Erreur lors du téléchargement: ' + error.message, 'err');
    }
  }

  // Download single maternelle bulletin
  async function downloadOne(studentId, className, trimester) {
    try {
      // Find student to get branch
      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      const refPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;
      const snapshot = await db.ref(refPath).once('value');

      if (!snapshot.exists()) {
        toast('Bulletin non trouvé', 'err');
        return;
      }

      const bulletin = snapshot.val();

      // Create text content
      const content = `
  Bulletin Maternelle - ${bulletin.name || 'Élève'}
  Classe: ${bulletin.class || 'Inconnue'}
  Trimestre: ${bulletin.trimester || 'N/A'}
  Appréciation: ${bulletin.appreciation || 'Aucune'}
  Date: ${bulletin.publishedAt ? new Date(bulletin.publishedAt).toLocaleDateString('fr-FR') : 'N/A'}
      `.trim();

      // Download as text file
      const blob = new Blob([content], { type: 'text/plain' });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${bulletin.name || 'eleve'}_T${trimester}.txt`;
      link.click();

      toast('Bulletin téléchargé', 'ok');

    } catch (error) {
      console.error('Erreur lors du téléchargement:', error);
      toast('Erreur lors du téléchargement: ' + error.message, 'err');
    }
  }

  // Save edited maternelle bulletin
  async function saveEditedMaternelle() {
    try {
      const editModal = document.getElementById('editMaternelleModal');
      if (!editModal) return;

      const studentId = editModal.dataset.studentId;
      const className = editModal.dataset.className;
      const trimester = editModal.dataset.trimester;

      if (!studentId || !className || !trimester) {
        toast('Informations du bulletin manquantes', 'err');
        return;
      }

      // Find student to get branch
      const student = allStudents.find(s => s.id === studentId || s._id === studentId);
      const studentBranch = (student?.branch || student?.schoolBranch || 'maternelle').toLowerCase();

      const nameField = document.getElementById("editName");
      const appreciationField = document.getElementById("editAppreciation");
      const notesField = document.getElementById("editMaternelleNotes");
      const conductField = document.getElementById("editMaternelleConduite");

      let notes = null;
      if (notesField && notesField.value.trim()) {
        try {
          notes = JSON.parse(notesField.value);
        } catch (e) {
          toast('Erreur: Notes JSON invalide', 'err');
          return;
        }
      }

      let conduct = null;
      if (conductField && conductField.value.trim()) {
        try {
          conduct = JSON.parse(conductField.value);
        } catch (e) {
          toast('Erreur: Conduite JSON invalide', 'err');
          return;
        }
      }

      const updatedData = {
        name: nameField ? nameField.value : '',
        appreciation: appreciationField ? appreciationField.value : '',
        commentaire: appreciationField ? appreciationField.value : '',
        updatedAt: new Date().toISOString()
      };

      if (notes !== null) {
        updatedData.skills = notes;
        updatedData.notes = notes;
      }

      if (conduct !== null) {
        updatedData.conduct = conduct;
        updatedData.conduite = conduct;
      }

      const refPath = `bulletins_${studentBranch}_${normalize(className)}/${studentId}_${trimester}`;
      await db.ref(refPath).update(updatedData);

      // Close modal
      editModal.style.display = 'none';

      toast('Bulletin maternelle modifié avec succès', 'ok');

      // Refresh the list if visible
      loadMaternelleBulletins(className);

    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      toast('Erreur lors de la sauvegarde: ' + error.message, 'err');
    }
  }

  // Close edit modal
  function closeEditMaternelleModal() {
    const editModal = document.getElementById('editMaternelleModal');
    if (editModal) {
      editModal.style.display = 'none';
    }
  }

  /* ══════════════════════════════════════
    UTILS
  ══════════════════════════════════════ */
  function statusBdg(s) {
    return {published:['bdg-ok','Publié'],draft:['bdg-warn','Brouillon'],archived:['bdg-inf','Archivé']}[s]||['bdg-inf','—'];
  }

  function syncFirebase() {
    initDashboard();
    toast('Synchronisation avec Firebase…', 'info');
  }

  function publishAll() {
    toast('Publication groupée en développement', 'info');
  }

  // Convert numeric score to letter grade
  function getGrade(score) {
    if (typeof score === 'string') {
      const s = score.toString().trim().toUpperCase();
      if (s === 'E') return 'E';
      if (s === 'TB') return 'TB';
      if (s === 'B') return 'B';
      if (s === 'EF' || s === 'EFFORT') return 'Ef';
    }
    const n = parseFloat(score);
    if (isNaN(n)) return '-';
    if (n >= 70) return 'E';
    if (n >= 60) return 'TB';
    if (n >= 50) return 'B';
    return 'Ef';
  }

  /* ══════════════════════════════════════
    TEACHER MANAGEMENT (NEW)
  ══════════════════════════════════════ */

  /**
   * Fetch all teachers from /users collection
   * Filter by role === "teacher"
   * Preserve Firebase UID
   */
  async function fetchTeachers() {
    try {
      console.log('\n🔄 Fetching teachers from /users collection...');
      const usersSnap = await db.ref('users').once('value');
      allTeachers = [];

      if (usersSnap.exists()) {
        usersSnap.forEach(child => {
          const userData = child.val();
          const uid = child.key;

          // Filter: only role === "teacher"
          if (userData.role === 'teacher') {
            allTeachers.push({
              uid: uid,  // Preserve Firebase UID
              ...userData,
              _id: uid   // Also store as _id for compatibility
            });
          }
        });
      }

      console.log(`✅ Teachers fetched: ${allTeachers.length}`);
      allTeachers.forEach(t => {
        console.log(`   • ${t.name || `${t.firstName || ''} ${t.lastName || ''}`} (${t.uid}) - Classes: ${Array.isArray(t.classes) ? t.classes.join(', ') : t.classes || 'None'}`);
      });

      filteredTeachers = [...allTeachers];
      return allTeachers;
    } catch (err) {
      console.error('❌ Error fetching teachers:', err);
      allTeachers = [];
      return [];
    }
  }

  /**
   * Display teachers in a list
   * Shows: Name, Email, Branch, Classes
   */
  function displayTeachers(teachersList = filteredTeachers) {
    console.log(`\n📋 Displaying ${teachersList.length} teachers`);

    // Build teacher list HTML
    const html = teachersList.map((teacher, idx) => {
      const fullName = teacher.name || `${teacher.firstName || ''} ${teacher.lastName || ''}`.trim();
      const classes = Array.isArray(teacher.classes) ? teacher.classes.join(', ') : (teacher.classes || 'Aucun');
      const branch = teacher.branch || 'N/A';

      return `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;align-items:center;padding:10px;border-bottom:1px solid var(--bdr);">
          <div>
            <div style="font-weight:700;font-size:.9rem;">${fullName}</div>
            <div style="font-size:.75rem;color:var(--txt-lt);">${teacher.email || '—'}</div>
          </div>
          <div style="font-size:.85rem;">${branch}</div>
          <div style="font-size:.85rem;"><span class="bdg bdg-inf">${classes}</span></div>
          <div style="font-size:.75rem;color:var(--txt-lt);">UID: ${teacher.uid.substring(0, 8)}...</div>
        </div>
      `;
    }).join('');

    // Display in console for debugging
    console.table(teachersList.map(t => ({
      'Name': t.name || `${t.firstName || ''} ${t.lastName || ''}`,
      'Email': t.email,
      'Branch': t.branch,
      'Classes': Array.isArray(t.classes) ? t.classes.join(', ') : t.classes,
      'UID': t.uid.substring(0, 12)
    })));

    return html;
  }

  /* ══════════════════════════════════════
    V2 OVERRIDES (TERMS / CHAT / ATT / ACT / PERF / DASH / COTATION)
  ══════════════════════════════════════ */
  function getCurrentTeacherBranchNormalized() {
    return normalizeBranchForMatch(currentTeacher?.branch || currentTeacher?.branche || currentTeacher?.schoolBranch || currentTeacher?.branchName || '');
  }

  function getCurrentTeacherClassesList() {
    return getTeacherClasses(currentTeacher);
  }

  async function loadTermConfiguration() {
    // Use the same school-wide academic year as the secretary portal and Android app.
    const now = new Date();
    const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    const calendarAcademicYear = `${startYear}-${startYear + 1}`;
    let sharedAcademicYear = '';
    try {
      try {
        const activeYearSnap = await db.ref('schoolSettings/activeAcademicYear').once('value');
        const activeYearValue = String(activeYearSnap.val() || '').trim();
        if (/^\d{4}-\d{4}$/.test(activeYearValue)) sharedAcademicYear = activeYearValue;
      } catch (yearError) { console.warn('Année scolaire partagée indisponible:', yearError?.message || yearError); }

      // Primary source: settings/termConfig (shared with admin settings page)
      const settingsSnap = await db.ref('settings/termConfig').once('value');
      if (settingsSnap.exists()) {
        const cfg = settingsSnap.val() || {};
        const configuredTerm = cfg.trimestre || cfg.trimester || cfg.currentTerm || '1';
        currentTerm = `${configuredTerm}`;
        academicYear = sharedAcademicYear || cfg.academicYear || calendarAcademicYear;
        termsConfig = [{
          id: `${currentTerm}`,
          name: cfg.termName || cfg.name || `Trimestre ${currentTerm}`,
          startDate: cfg.startDate || null,
          endDate: cfg.endDate || null,
        }];
        return;
      }

      // Fallback: legacy config/terms
      const snap = await db.ref('config/terms').once('value');
      if (snap.exists()) {
        const d = snap.val() || {};
        currentTerm = `${d.currentTerm || '1'}`;
        academicYear = sharedAcademicYear || d.academicYear || calendarAcademicYear;
        termsConfig = Array.isArray(d.terms) ? d.terms : [];
        return;
      }
    } catch (e) {
      console.warn('loadTermConfiguration fallback:', e?.message || e);
    }
    currentTerm = '1';
    academicYear = sharedAcademicYear || calendarAcademicYear;
    termsConfig = [];
  }

  function getCurrentTermConfigObj() {
    return (termsConfig || []).find(t => `${t.id}` === `${currentTerm}`) || null;
  }

  function getCurrentTermName() {
    const t = getCurrentTermConfigObj();
    if (t?.name) return t.name;
    if (`${currentTerm}`.toUpperCase() === 'BN') return 'Bulletin Annuel';
    return `Trimestre ${currentTerm}`;
  }

  function getTermStatusBadge(termObj) {
    if (!termObj?.startDate || !termObj?.endDate) return { label: 'En cours', cls: 'bdg-inf' };
    const now = Date.now();
    const start = new Date(termObj.startDate).getTime();
    const end = new Date(termObj.endDate).getTime();
    if (now < start) return { label: 'A venir', cls: 'bdg-inf' };
    if (now > end) return { label: 'Termine', cls: 'bdg-warn' };
    return { label: 'En cours', cls: 'bdg-ok' };
  }

  function applyTermConfigInUI() {
    const bTri = document.getElementById('bTrimestre');
    if (bTri && currentTerm) bTri.value = currentTerm;

    const bAnnee = document.getElementById('bAnnee');
    if (bAnnee && academicYear) {
      const hasOption = Array.from(bAnnee.options || []).some(o => o.value === academicYear);
      if (!hasOption) {
        const opt = document.createElement('option');
        opt.value = academicYear;
        opt.textContent = academicYear;
        bAnnee.appendChild(opt);
      }
      bAnnee.value = academicYear;
    }

    const tbSubEl = document.getElementById('tbSub');
    if (tbSubEl) tbSubEl.textContent = `Annee ${academicYear} — ${getCurrentTermName()}`;
  }

  function ensureTermConfigCard() {
    const settingsPage = document.getElementById('page-settings') || document.getElementById('page-profile');
    if (!settingsPage) return;
    let card = document.getElementById('termConfigCard');
    if (!card) {
      card = document.createElement('div');
      card.id = 'termConfigCard';
      card.className = 'card';
      card.innerHTML = `
        <div class="card-hd"><div class="card-ttl"><i class="fas fa-calendar-alt"></i> Configuration du trimestre</div></div>
        <div id="termConfigContent" style="font-size:.84rem;color:var(--txt);"></div>
      `;
      const help = settingsPage.querySelector('.help-section');
      if (help?.parentNode) help.parentNode.insertBefore(card, help);
      else settingsPage.appendChild(card);
    }

    const t = getCurrentTermConfigObj();
    const status = getTermStatusBadge(t);
    const start = t?.startDate || '—';
    const end = t?.endDate || '—';
    let remaining = '—';
    if (t?.endDate) {
      const diff = Math.ceil((new Date(t.endDate).getTime() - Date.now()) / 86400000);
      remaining = diff >= 0 ? `${diff} jours` : 'Termine';
    }

    const isAdmin = ((currentUser?.role || '').toLowerCase() === 'admin');
    const c = document.getElementById('termConfigContent');
    if (!c) return;
    const triOptions = [
      { val: '1', label: 'Trimestre 1' },
      { val: '2', label: 'Trimestre 2' },
      { val: '3', label: 'Trimestre 3' },
      { val: 'BN', label: 'Bulletin Annuel' },
    ].map(o => `<option value="${o.val}" ${`${currentTerm}` === o.val ? 'selected' : ''}>${o.label}</option>`).join('');
    c.innerHTML = `
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">
        <span class="bdg ${status.cls}">${status.label}</span>
        <strong>${getCurrentTermName()}</strong>
        <span style="color:var(--txt-lt);">• ${academicYear}</span>
      </div>
      <div>Debut: <strong>${start}</strong> • Fin: <strong>${end}</strong> • Restant: <strong>${remaining}</strong></div>
      <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <label style="font-weight:600;"><i class="fas fa-exchange-alt"></i> Changer de trimestre :</label>
        <select id="termConfigSelector" class="f-input" style="width:auto;min-width:160px;" onchange="selectTrimestre(this.value)">${triOptions}</select>
      </div>
      ${isAdmin ? `<div style="margin-top:8px;"><button class="btn btn-blue" onclick="updateCurrentTermPrompt()"><i class="fas fa-pen"></i> Mettre a jour dans Firebase</button></div>` : ''}
    `;
  }

  async function selectTrimestre(val) {
    const norm = normalizeTrimesterFilter(val);
    if (!['1', '2', '3', 'BN'].includes(norm)) { toast('Trimestre invalide', 'warn'); return; }
    currentTerm = norm;
    applyTermConfigInUI();
    ensureTermConfigCard();
    // Recharger immédiatement les indicateurs liés au trimestre sélectionné.
    await initDashboard();
    toast(`Passage au ${norm === 'BN' ? 'Bulletin Annuel' : 'Trimestre ' + norm}`, 'ok');
  }

  async function updateCurrentTermPrompt() {
    const next = prompt('Nouveau trimestre (1,2,3,BN):', currentTerm);
    if (!next) return;
    const norm = normalizeTrimesterFilter(next);
    if (!['1', '2', '3', 'BN'].includes(norm)) {
      toast('Trimestre invalide', 'warn');
      return;
    }
    await Promise.all([
      db.ref('settings/termConfig/trimestre').set(norm),
      db.ref('settings/termConfig/academicYear').set(academicYear || '2025-2026'),
      db.ref('config/terms/currentTerm').set(norm),
    ]);
    currentTerm = norm;
    applyTermConfigInUI();
    ensureTermConfigCard();
    await initDashboard();
    toast('Trimestre mis a jour dans Firebase', 'ok');
  }

  function formatTimeAgo(ts) {
    const t = Number(ts || 0);
    if (!t) return '—';
    const d = Date.now() - t;
    const m = Math.floor(d / 60000);
    if (m < 1) return 'A l\'instant';
    if (m < 60) return `Il y a ${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `Il y a ${h}h`;
    if (h < 48) return 'Hier';
    const j = Math.floor(h / 24);
    return `Il y a ${j}j`;
  }

  function ensureModernMessagingLayout() {
    const page = document.getElementById('page-messages');
    if (!page || page.dataset.modernChatReady === '1') return;
    const card = page.querySelector('.card');
    if (!card) return;
    card.innerHTML = `
      <div class="chat-shell" id="chatShell">
        <aside class="chat-left">
          <div class="card-hd" style="margin:0;padding:10px 12px;border-bottom:1px solid var(--bdr);">
            <div class="card-ttl"><i class="fas fa-comments"></i> Conversations</div>
          </div>
          <div class="chat-list" id="conversationList"></div>
        </aside>
        <section class="chat-right">
          <div class="chat-toolbar" id="chatToolbar">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <button class="btn btn-ghost btn-sm chat-back" style="display:none;" onclick="showConversationListMobile()"><i class="fas fa-arrow-left"></i></button>
              <div class="stu-ava" id="chatHeaderAvatar">E</div>
              <div style="min-width:0;">
                <div id="chatHeaderName" style="font-weight:800;font-size:.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Aucune conversation</div>
                <div id="chatHeaderMeta" style="font-size:.72rem;color:var(--txt-lt);">0 membre</div>
              </div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-ghost btn-sm"><i class="fas fa-video"></i></button>
              <button class="btn btn-ghost btn-sm"><i class="fas fa-search"></i></button>
            </div>
          </div>
          <div class="chat-thread" id="chatThread">
            <div class="chat-empty"><i class="fas fa-envelope-open-text" style="font-size:1.6rem;"></i><h4>Commencez une conversation</h4></div>
          </div>
          <div class="chat-input-bar">
            <textarea id="chatInput" class="f-input" rows="1" placeholder="Ecrire un message..."></textarea>
            <button class="btn btn-blue" onclick="sendMessage()"><i class="fas fa-paper-plane"></i></button>
          </div>
          <button class="compose-fab" onclick="showComposeModal()">+</button>
        </section>
      </div>
    `;
    page.dataset.modernChatReady = '1';
  }

  function ensureComposeConversationModal() {
    if (document.getElementById('composeConversationModal')) return;
    const modal = document.createElement('div');
    modal.id = 'composeConversationModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-box" style="max-width:640px;">
        <div class="modal-hd">
          <div class="modal-ttl">Nouvelle conversation</div>
          <button class="modal-close" onclick="closeModal('composeConversationModal')"><i class="fas fa-times"></i></button>
        </div>
        <div class="form-tabs" style="margin-bottom:12px;">
          <button class="form-tab active" id="composeTabDirect" onclick="switchComposeTab('direct')">Message direct</button>
          <button class="form-tab" id="composeTabGroup" onclick="switchComposeTab('group')">Creer un groupe</button>
        </div>
        <div id="composeDirectPane">
          <div class="f-group"><label class="f-label">Rechercher utilisateur</label><input class="f-input" id="directUserSearch" placeholder="Nom..." oninput="renderDirectUserCandidates()"></div>
          <div id="directUserList" style="max-height:260px;overflow:auto;"></div>
        </div>
        <div id="composeGroupPane" style="display:none;">
          <div class="f-group"><label class="f-label">Nom du groupe</label><input class="f-input" id="groupNameInput" placeholder="Equipe N3A"></div>
          <div class="f-group"><label class="f-label">Avatar emoji</label><input class="f-input" id="groupEmojiInput" placeholder="👥" value="👥"></div>
          <div class="f-group"><label class="f-label">Participants</label><div id="groupUserList" style="max-height:220px;overflow:auto;"></div></div>
          <button class="btn btn-blue btn-full" onclick="createGroupConversation()"><i class="fas fa-users"></i> Creer groupe</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  let composeUsersCache = [];
  let composeGroupSelection = new Set();

  function switchComposeTab(tab) {
    document.getElementById('composeTabDirect')?.classList.toggle('active', tab === 'direct');
    document.getElementById('composeTabGroup')?.classList.toggle('active', tab === 'group');
    const d = document.getElementById('composeDirectPane');
    const g = document.getElementById('composeGroupPane');
    if (d) d.style.display = tab === 'direct' ? '' : 'none';
    if (g) g.style.display = tab === 'group' ? '' : 'none';
  }

  async function loadComposeUsers() {
    const snap = await db.ref('users').once('value');
    const list = [];
    const myUid = getCurrentTeacherUid();
    const myBranch = getCurrentTeacherBranchNormalized();
    if (snap.exists()) {
      snap.forEach(c => {
        const u = c.val() || {};
        const uid = c.key;
        if (uid === myUid) return;
        const uBranch = normalizeBranchForMatch(u.branch || u.schoolBranch || u.branchName || '');
        if (myBranch && uBranch && uBranch !== myBranch) return;
        list.push({ uid, name: u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'Utilisateur', email: u.email || '' });
      });
    }
    composeUsersCache = list.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  }

  function renderDirectUserCandidates() {
    const q = (document.getElementById('directUserSearch')?.value || '').toLowerCase().trim();
    const box = document.getElementById('directUserList');
    if (!box) return;
    const users = composeUsersCache.filter(u => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
    box.innerHTML = users.map(u => `
      <div class="chat-item" style="grid-template-columns:42px 1fr auto;" onclick="createDirectConversation('${u.uid}')">
        <div class="stu-ava">${ini(u.name)}</div>
        <div><div class="chat-item-name">${u.name}</div><div class="chat-item-last">${u.email || ''}</div></div>
        <i class="fas fa-chevron-right" style="color:var(--txt-lt);"></i>
      </div>
    `).join('') || '<div class="empty-state"><p>Aucun utilisateur</p></div>';

    const gbox = document.getElementById('groupUserList');
    if (gbox) {
      gbox.innerHTML = composeUsersCache.map(u => `
        <label style="display:flex;align-items:center;gap:8px;padding:8px;border-bottom:1px solid var(--bdr);cursor:pointer;">
          <input type="checkbox" value="${u.uid}" onchange="toggleGroupUser('${u.uid}', this.checked)">
          <span class="stu-ava" style="width:28px;height:28px;font-size:.58rem;">${ini(u.name)}</span>
          <span style="font-size:.82rem;">${u.name}</span>
        </label>
      `).join('');
    }
  }

  function toggleGroupUser(uid, checked) {
    if (checked) composeGroupSelection.add(uid);
    else composeGroupSelection.delete(uid);
  }

  async function createDirectConversation(targetUid) {
    const myUid = getCurrentTeacherUid();
    if (!myUid || !targetUid) return;
    const pair = [myUid, targetUid].sort();
    const convId = `direct_${pair[0]}_${pair[1]}`;
    const target = composeUsersCache.find(u => u.uid === targetUid);
    const ref = db.ref(`conversations/${convId}`);
    const snap = await ref.once('value');
    if (!snap.exists()) {
      await ref.set({
        id: convId,
        type: 'direct',
        participants: pair,
        name: target?.name || 'Conversation',
        createdBy: myUid,
        createdAt: Date.now(),
        lastMessage: '',
        lastMessageAt: Date.now()
      });
    }
    closeModal('composeConversationModal');
    await initMessages();
    openConversation(convId);
  }

  async function createGroupConversation() {
    const myUid = getCurrentTeacherUid();
    const participants = Array.from(new Set([myUid, ...Array.from(composeGroupSelection)]));
    const name = (document.getElementById('groupNameInput')?.value || '').trim();
    const emoji = (document.getElementById('groupEmojiInput')?.value || '👥').trim();
    if (!name || participants.length < 3) {
      toast('Nom du groupe et au moins 2 participants requis', 'warn');
      return;
    }
    const id = db.ref('conversations').push().key;
    await db.ref(`conversations/${id}`).set({
      id,
      type: 'group',
      participants,
      name: `${emoji} ${name}`,
      createdBy: myUid,
      createdAt: Date.now(),
      lastMessage: '',
      lastMessageAt: Date.now()
    });
    closeModal('composeConversationModal');
    composeGroupSelection = new Set();
    await initMessages();
    openConversation(id);
  }

  function showComposeModal() {
    ensureComposeConversationModal();
    openModal('composeConversationModal');
    loadComposeUsers().then(renderDirectUserCandidates).catch(() => renderDirectUserCandidates());
  }

  function showConversationListMobile() {
    const shell = document.getElementById('chatShell');
    if (shell) shell.classList.remove('show-thread');
  }

  function showConversationThreadMobile() {
    const shell = document.getElementById('chatShell');
    if (shell) shell.classList.add('show-thread');
  }

  function formatConversationName(conv) {
    if (conv.type === 'group') return conv.name || 'Groupe';
    const myUid = getCurrentTeacherUid();
    const otherUid = (conv.participants || []).find(uid => uid !== myUid);
    if (!otherUid) return conv.name || 'Conversation';
    const u = composeUsersCache.find(x => x.uid === otherUid);
    return u?.name || conv.name || 'Conversation';
  }

  async function initMessages() {
    ensureModernMessagingLayout();
    const myUid = getCurrentTeacherUid();
    if (!myUid) return;

    await loadComposeUsers();

    db.ref('conversations').off('value');
    db.ref('conversations').on('value', async (snapshot) => {
      const all = snapshot.val() || {};
      conversationsCache = Object.keys(all)
        .map(id => ({ id, ...all[id] }))
        .filter(c => Array.isArray(c.participants) && c.participants.includes(myUid))
        .sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));

      const unreadByConv = {};
      await Promise.all(conversationsCache.map(async (c) => {
        const msgSnap = await db.ref(`conversations/${c.id}/messages`).limitToLast(20).once('value');
        let unread = 0;
        if (msgSnap.exists()) {
          msgSnap.forEach(m => {
            const v = m.val() || {};
            const readBy = Array.isArray(v.readBy) ? v.readBy : [];
            if (v.senderId !== myUid && !readBy.includes(myUid)) unread++;
          });
        }
        unreadByConv[c.id] = unread;
      }));

      renderMessages({ conversations: conversationsCache, unreadByConv });
      if (activeConversationId && conversationsCache.some(c => c.id === activeConversationId)) {
        openConversation(activeConversationId, true);
      }

      const unreadTotal = Object.values(unreadByConv).reduce((a, b) => a + b, 0);
      const badge = document.getElementById('notifBadge');
      if (badge) {
        badge.textContent = unreadTotal > 9 ? '9+' : `${unreadTotal}`;
        badge.style.display = unreadTotal ? 'flex' : 'none';
      }
    });
  }

  function renderMessages(payload) {
    const list = document.getElementById('conversationList');
    const thread = document.getElementById('chatThread');
    if (!list || !thread) return;
    const convs = payload?.conversations || [];
    const unreadByConv = payload?.unreadByConv || {};

    if (!convs.length) {
      list.innerHTML = '<div class="chat-empty"><i class="fas fa-envelope"></i><p>Commencez une conversation</p></div>';
      if (!activeConversationId) thread.innerHTML = '<div class="chat-empty"><i class="fas fa-envelope-open-text" style="font-size:1.6rem;"></i><h4>Commencez une conversation</h4></div>';
      return;
    }

    list.innerHTML = convs.map(c => {
      const active = c.id === activeConversationId ? 'active' : '';
      const name = formatConversationName(c);
      const unread = unreadByConv[c.id] || 0;
      return `
        <div class="chat-item ${active}" onclick="openConversation('${c.id}')">
          <div class="stu-ava">${ini(name)}</div>
          <div style="min-width:0;">
            <div class="chat-item-name">${name}</div>
            <div class="chat-item-last">${c.lastMessage || 'Aucun message'}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
            <span class="chat-item-time">${formatTimeAgo(c.lastMessageAt)}</span>
            ${unread ? `<span class="chat-unread">${unread > 99 ? '99+' : unread}</span>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function clearConversationMessageListener(conversationId) {
    if (!conversationId || !conversationListenerMap[conversationId]) return;
    db.ref(`conversations/${conversationId}/messages`).off('value', conversationListenerMap[conversationId]);
    delete conversationListenerMap[conversationId];
  }

  function openConversation(conversationId, silent = false) {
    const myUid = getCurrentTeacherUid();
    const conv = conversationsCache.find(c => c.id === conversationId);
    if (!conv) return;

    if (activeConversationId && activeConversationId !== conversationId) {
      clearConversationMessageListener(activeConversationId);
    }

    activeConversationId = conversationId;
    const name = formatConversationName(conv);
    const headerName = document.getElementById('chatHeaderName');
    const headerMeta = document.getElementById('chatHeaderMeta');
    const headerAvatar = document.getElementById('chatHeaderAvatar');
    if (headerName) headerName.textContent = name;
    if (headerMeta) headerMeta.textContent = `${(conv.participants || []).length} membre(s)`;
    if (headerAvatar) headerAvatar.textContent = ini(name);

    const thread = document.getElementById('chatThread');
    if (thread) {
      thread.innerHTML = '<div class="chat-empty"><div class="typing-indicator"><span></span><span></span><span></span></div><p>Chargement...</p></div>';
    }

    const listener = async (snap) => {
      const messages = [];
      if (snap.exists()) snap.forEach(c => messages.push({ id: c.key, ...c.val() }));
      messages.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

      if (thread) {
        thread.innerHTML = messages.length ? messages.map(m => {
          const out = m.senderId === myUid;
          const bubbleCls = out ? 'out' : 'in';
          const readBy = Array.isArray(m.readBy) ? m.readBy : [];
          const readTxt = out ? (readBy.length > 1 ? 'Vu' : 'Envoye') : '';
          return `
            <div class="chat-bubble ${bubbleCls}">
              <div style="font-size:.72rem;font-weight:800;opacity:${out ? '.86' : '.72'};">${m.senderName || 'Utilisateur'}</div>
              <div style="font-size:.86rem;white-space:pre-wrap;">${m.content || ''}</div>
              <div class="chat-meta">${new Date(m.createdAt || Date.now()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}${out ? ` • ${readTxt}` : ''}</div>
            </div>
          `;
        }).join('') : '<div class="chat-empty"><i class="fas fa-envelope-open-text" style="font-size:1.4rem;"></i><h4>Commencez une conversation</h4></div>';

        thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' });
      }

      // Mark received messages as read for current user
      const updates = {};
      messages.forEach(m => {
        if (m.senderId === myUid) return;
        const readBy = Array.isArray(m.readBy) ? m.readBy : [];
        if (!readBy.includes(myUid)) {
          updates[`conversations/${conversationId}/messages/${m.id}/readBy`] = [...readBy, myUid];
        }
      });
      if (Object.keys(updates).length) {
        await db.ref().update(updates);
      }
    };

    conversationListenerMap[conversationId] = listener;
    db.ref(`conversations/${conversationId}/messages`).on('value', listener);
    showConversationThreadMobile();

    if (!silent) {
      const list = document.getElementById('conversationList');
      if (list) {
        Array.from(list.querySelectorAll('.chat-item')).forEach(item => item.classList.remove('active'));
      }
    }
  }

  async function sendMessage() {
    const myUid = getCurrentTeacherUid();
    if (!activeConversationId || !myUid) {
      toast('Selectionnez une conversation', 'warn');
      return;
    }
    const input = document.getElementById('chatInput');
    const content = (input?.value || '').trim();
    if (!content) return;

    const senderName = currentTeacher?.name || `${currentTeacher?.firstName || ''} ${currentTeacher?.lastName || ''}`.trim() || auth.currentUser?.displayName || 'Enseignant';
    const now = Date.now();
    const msgRef = db.ref(`conversations/${activeConversationId}/messages`).push();
    await msgRef.set({
      senderId: myUid,
      senderName,
      content,
      type: 'text',
      readBy: [myUid],
      createdAt: now
    });

    await db.ref(`conversations/${activeConversationId}`).update({
      lastMessage: content,
      lastMessageAt: now
    });

    const conv = conversationsCache.find(c => c.id === activeConversationId);
    const participants = (conv?.participants || []).filter(uid => uid !== myUid);
    participants.forEach(uid => {
      db.ref('notifications').push({
        id: '',
        type: 'message',
        title: 'Nouveau message',
        body: `${senderName}: ${content.slice(0, 60)}`,
        from: { uid: myUid, name: senderName, avatar: ini(senderName) },
        to: uid,
        read: false,
        readAt: null,
        createdAt: now,
        data: { conversationId: activeConversationId },
        branch: getCurrentTeacherBranchNormalized() || null
      });
    });

    if (input) input.value = '';
  }

  async function markAllRead() {
    const myUid = getCurrentTeacherUid();
    if (!myUid || !activeConversationId) return;
    const snap = await db.ref(`conversations/${activeConversationId}/messages`).once('value');
    const updates = {};
    if (snap.exists()) {
      snap.forEach(c => {
        const m = c.val() || {};
        if (m.senderId === myUid) return;
        const readBy = Array.isArray(m.readBy) ? m.readBy : [];
        if (!readBy.includes(myUid)) updates[`conversations/${activeConversationId}/messages/${c.key}/readBy`] = [...readBy, myUid];
      });
    }
    if (Object.keys(updates).length) await db.ref().update(updates);
  }

  function ensureAttendanceDateNav() {
    const box = document.querySelector('#page-attendance .sec-hd-right');
    if (!box || document.getElementById('attPrevDay')) return;
    const prev = document.createElement('button');
    prev.className = 'btn btn-ghost';
    prev.id = 'attPrevDay';
    prev.innerHTML = '<i class="fas fa-chevron-left"></i>';
    prev.onclick = () => shiftAttendanceDate(-1);
    const next = document.createElement('button');
    next.className = 'btn btn-ghost';
    next.id = 'attNextDay';
    next.innerHTML = '<i class="fas fa-chevron-right"></i>';
    next.onclick = () => shiftAttendanceDate(1);
    const dateEl = document.getElementById('attDate');
    if (dateEl?.parentNode === box) {
      box.insertBefore(prev, dateEl);
      box.insertBefore(next, dateEl.nextSibling);
    }
  }

  function shiftAttendanceDate(deltaDays) {
    const dateEl = document.getElementById('attDate');
    if (!dateEl || !dateEl.value) return;
    const d = new Date(dateEl.value + 'T00:00:00');
    d.setDate(d.getDate() + deltaDays);
    dateEl.value = d.toISOString().split('T')[0];
    loadAttendance();
  }

  function buildStudentDisplayName(s) {
    return `${s.firstName || ''} ${s.lastName || ''}`.trim()
      || s.name
      || s.nom
      || `${s.prenom || ''} ${s.nom || ''}`.trim()
      || 'Eleve sans nom';
  }

  async function initAttendance() {
    ensureAttendanceDateNav();
    const dateEl = document.getElementById('attDate');
    if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().split('T')[0];
    await loadAttendance();
  }

  async function loadAttendance() {
    const dateEl = document.getElementById('attDate');
    const date = dateEl?.value || new Date().toISOString().split('T')[0];
    const loadEl = document.getElementById('attLoad');
    const container = document.getElementById('attContainer');
    if (loadEl) loadEl.style.display = 'flex';
    if (container) container.innerHTML = '';

    if (!allStudents?.length) {
      const snap = await db.ref('students').once('value');
      const loaded = [];
      if (snap.exists()) snap.forEach(c => loaded.push({ _id: c.key, ...c.val() }));
      allStudents = await getAccessibleStudents(loaded);
    }

    const attSnap = await db.ref(`attendance/${date}`).once('value');
    const attendanceMap = attSnap.exists() ? (attSnap.val() || {}) : {};

    if (loadEl) loadEl.style.display = 'none';
    if (!container) return;

    if (!allStudents.length) {
      container.innerHTML = '<div class="empty-state"><i class="fas fa-user-slash"></i><h4>Aucun eleve</h4></div>';
      return;
    }

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
    allStudents.forEach(s => {
      const sid = s._id || s.id;
      const n = buildStudentDisplayName(s);
      const cls = s.classes || s.classe || '—';
      const saved = attendanceMap[sid] || '';
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--bdr);';
      row.innerHTML = `
        <div class="stu-ava" style="width:30px;height:30px;font-size:.58rem;">${ini(n)}</div>
        <div style="min-width:0;">
          <div style="font-size:.84rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${n}</div>
          <div style="font-size:.72rem;color:var(--txt-lt);"><span class="bdg bdg-inf">${cls}</span></div>
        </div>
        <div style="display:flex;gap:4px;">
          ${['P', 'A', 'R'].map(v => `<button class="att-btn ${saved === v ? v : ''}" data-student-id="${sid}" onclick="toggleAtt(this,'${sid}','${v}')">${v}</button>`).join('')}
        </div>
      `;
      wrap.appendChild(row);
    });
    container.appendChild(wrap);
    updateAttCountFromDOM();
  }

  function toggleAtt(btn, stuId, val) {
    const sid = stuId || btn?.dataset?.studentId;
    if (btn && sid) btn.dataset.studentId = sid;
    const row = btn?.closest('div[style*="grid-template-columns:34px"]') || btn?.parentElement?.parentElement;
    if (row) {
      row.querySelectorAll('.att-btn').forEach(b => b.classList.remove('P', 'A', 'R'));
    }
    btn?.classList.add(val);
    updateAttCountFromDOM();
  }

  function updateAttCountFromDOM() {
    const rows = document.querySelectorAll('#attContainer .att-btn[data-student-id]');
    let p = 0, a = 0, r = 0;
    rows.forEach(b => {
      if (b.classList.contains('P')) p++;
      if (b.classList.contains('A')) a++;
      if (b.classList.contains('R')) r++;
    });
    const pEl = document.getElementById('attP');
    const aEl = document.getElementById('attA');
    const rEl = document.getElementById('attR');
    if (pEl) pEl.textContent = `${p}`;
    if (aEl) aEl.textContent = `${a}`;
    if (rEl) rEl.textContent = `${r}`;
  }

  async function saveAttendance() {
    const date = document.getElementById('attDate')?.value;
    if (!date) return;
    const attData = {};
    document.querySelectorAll('#attContainer .att-btn[data-student-id]').forEach(btn => {
      const sid = btn.dataset.studentId;
      if (!sid) return;
      if (btn.classList.contains('P')) attData[sid] = 'P';
      if (btn.classList.contains('A')) attData[sid] = 'A';
      if (btn.classList.contains('R')) attData[sid] = 'R';
    });
    await db.ref(`attendance/${date}`).set(attData);
    toast('Presences sauvegardees', 'ok');
  }

  function ensureActivitiesLayout() {
    const page = document.getElementById('page-activities');
    if (!page || page.dataset.activitiesV2Ready === '1') return;
    const card = page.querySelector('.card');
    if (!card) return;
    card.innerHTML = `
      <div class="card-hd"><div class="card-ttl"><i class="fas fa-calendar-alt"></i> Activites par classe</div></div>
      <div class="filter-chips" id="activityTypeChips"></div>
      <div id="activityMiniCalendar" style="margin-bottom:10px;"></div>
      <div class="loading-wrap" id="actLoad"><div class="spinner"></div><p style="font-size:.8rem;font-weight:600;">Chargement…</p></div>
      <div class="kanban-wrap">
        <div class="kan-col"><div class="kan-col-hd">A venir</div><div class="kan-col-body" id="actColUpcoming"></div></div>
        <div class="kan-col"><div class="kan-col-hd">En cours</div><div class="kan-col-body" id="actColOngoing"></div></div>
        <div class="kan-col"><div class="kan-col-hd">Termine</div><div class="kan-col-body" id="actColDone"></div></div>
      </div>
    `;
    const chipData = [
      { key: 'all', lbl: 'All' },
      { key: 'devoir', lbl: 'Devoirs' },
      { key: 'examen', lbl: 'Examens' },
      { key: 'cours', lbl: 'Cours' },
      { key: 'sortie', lbl: 'Sorties' }
    ];
    const chipsEl = document.getElementById('activityTypeChips');
    if (chipsEl) {
      chipsEl.innerHTML = chipData.map(c => `<button class="chip ${c.key === 'all' ? 'active' : ''}" data-type="${c.key}">${c.lbl}</button>`).join('');
      chipsEl.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        activityFilterType = chip.dataset.type || 'all';
        Array.from(chipsEl.querySelectorAll('.chip')).forEach(x => x.classList.remove('active'));
        chip.classList.add('active');
        renderActivities(activitiesCache);
      });
    }
    page.dataset.activitiesV2Ready = '1';
  }

  function activityTypeMeta(type) {
    const t = (type || 'autre').toLowerCase();
    if (t === 'devoir') return { icon: '📝', color: '#2563eb' };
    if (t === 'examen') return { icon: '📕', color: '#dc2626' };
    if (t === 'sortie') return { icon: '🚌', color: '#16a34a' };
    if (t === 'cours') return { icon: '📘', color: '#c9901a' };
    return { icon: '📌', color: '#475569' };
  }

  function countdownLabel(dueDate) {
    if (!dueDate) return 'Sans echeance';
    const d = new Date(dueDate + 'T00:00:00').getTime();
    const now = new Date();
    const n = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diff = Math.ceil((d - n) / 86400000);
    if (diff === 0) return 'Aujourd\'hui';
    if (diff > 0) return `Dans ${diff} jours`;
    return 'En retard';
  }

  function renderMiniActivityCalendar(acts) {
    const box = document.getElementById('activityMiniCalendar');
    if (!box) return;
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const countByDay = {};
    acts.forEach(a => {
      const d = a.date || a.dueDate;
      if (!d) return;
      const dd = new Date(d);
      if (dd.getFullYear() === y && dd.getMonth() === m) {
        const key = dd.getDate();
        countByDay[key] = (countByDay[key] || 0) + 1;
      }
    });
    let html = '<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;">';
    const startPad = (first.getDay() + 6) % 7;
    for (let i = 0; i < startPad; i++) html += '<div></div>';
    for (let d = 1; d <= last.getDate(); d++) {
      const dots = countByDay[d] ? `<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--blue);"></span>` : '';
      html += `<div style="padding:4px;border:1px solid var(--bdr);border-radius:8px;text-align:center;font-size:.7rem;">${d}<div>${dots}</div></div>`;
    }
    html += '</div>';
    box.innerHTML = html;
  }

  async function initActivities() {
    ensureActivitiesLayout();
    const loadEl = document.getElementById('actLoad');
    if (loadEl) loadEl.style.display = 'flex';
    const teacherBranch = getCurrentTeacherBranchNormalized();
    const teacherClasses = getCurrentTeacherClassesList();
    try {
      const snap = await db.ref('classes_activities').once('value');
      const acts = [];
      if (snap.exists()) snap.forEach(c => acts.push({ _id: c.key, ...c.val() }));
      activitiesCache = acts.filter(a => {
        const branchMatch = areBranchesCompatible(normalizeBranchForMatch(a.branch || ''), teacherBranch);
        const classMatch = areClassesCompatible(a.class || '', teacherClasses);
        return branchMatch && classMatch;
      }).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      renderActivities(activitiesCache);
      renderMiniActivityCalendar(activitiesCache);
    } catch (e) {
      console.error('initActivities v2:', e);
      activitiesCache = [];
      renderActivities([]);
    }
    if (loadEl) loadEl.style.display = 'none';
  }

  function renderActivities(acts) {
    const upcoming = document.getElementById('actColUpcoming');
    const ongoing = document.getElementById('actColOngoing');
    const done = document.getElementById('actColDone');
    if (!upcoming || !ongoing || !done) return;
    upcoming.innerHTML = '';
    ongoing.innerHTML = '';
    done.innerHTML = '';

    const today = new Date();
    const t = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const filtered = (acts || []).filter(a => activityFilterType === 'all' || (a.type || '').toLowerCase() === activityFilterType);
    if (!filtered.length) {
      const empty = '<div class="empty-state"><i class="fas fa-calendar-times"></i><p>Aucune activite</p></div>';
      upcoming.innerHTML = empty;
      ongoing.innerHTML = empty;
      done.innerHTML = empty;
      return;
    }

    filtered.forEach(a => {
      const meta = activityTypeMeta(a.type);
      const dStart = a.date ? new Date(a.date + 'T00:00:00').getTime() : t;
      const dEnd = a.dueDate ? new Date(a.dueDate + 'T00:00:00').getTime() : dStart;
      const bucket = t < dStart ? upcoming : (t > dEnd ? done : ongoing);
      const card = document.createElement('div');
      card.className = 'act-card';
      card.style.borderLeftColor = meta.color;
      card.innerHTML = `
        <div class="act-title">${meta.icon} ${a.title || 'Activite'}</div>
        <div class="act-desc">${a.description || ''}</div>
        <div style="margin-top:8px;display:flex;justify-content:space-between;gap:6px;align-items:center;">
          <span class="bdg bdg-inf">${a.class || '—'}</span>
          <span style="font-size:.72rem;color:var(--txt-lt);">${countdownLabel(a.dueDate || a.date)}</span>
        </div>
      `;
      bucket.appendChild(card);
    });
  }

  function showAddActivityModal() {
    populateClassDropdownsFromDb();
    const modal = document.getElementById('addActModal');
    if (!modal) return;
    const dateWrap = modal.querySelector('.f-group + .f-group');
    const existing = document.getElementById('actType');
    if (!existing) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;';
      row.innerHTML = `
        <div class="f-group"><label class="f-label">Type</label>
          <select class="f-input" id="actType">
            <option value="devoir">Devoir</option>
            <option value="cours">Cours</option>
            <option value="examen">Examen</option>
            <option value="sortie">Sortie</option>
            <option value="autre">Autre</option>
          </select>
        </div>
        <div class="f-group"><label class="f-label">Priorite</label>
          <select class="f-input" id="actPriority">
            <option value="medium">Moyenne</option>
            <option value="high">Haute</option>
            <option value="low">Basse</option>
          </select>
        </div>
      `;
      const due = document.createElement('div');
      due.className = 'f-group';
      due.innerHTML = '<label class="f-label">Date limite</label><input class="f-input" type="date" id="actDueDate">';
      modal.querySelector('.modal-box')?.insertBefore(row, modal.querySelector('.modal-box')?.querySelector('div[style*="display:flex;gap:10px;margin-top:6px;"]') || null);
      modal.querySelector('.modal-box')?.insertBefore(due, modal.querySelector('.modal-box')?.querySelector('div[style*="display:flex;gap:10px;margin-top:6px;"]') || null);
    }
    const cls = document.getElementById('actClass');
    const teacherClasses = getCurrentTeacherClassesList();
    if (cls && teacherClasses.length) cls.value = teacherClasses[0];
    openModal('addActModal');
  }

  async function saveActivity() {
    const title = (document.getElementById('actTitle')?.value || '').trim();
    if (!title) {
      toast('Titre requis', 'warn');
      return;
    }
    const teacherId = getCurrentTeacherUid();
    const teacherName = currentTeacher?.name || `${currentTeacher?.firstName || ''} ${currentTeacher?.lastName || ''}`.trim() || 'Enseignant';
    const branch = getCurrentTeacherBranchNormalized() || 'kacyiru';
    const data = {
      title,
      description: document.getElementById('actDesc')?.value || '',
      date: document.getElementById('actDate')?.value || '',
      dueDate: document.getElementById('actDueDate')?.value || '',
      type: document.getElementById('actType')?.value || 'autre',
      class: document.getElementById('actClass')?.value || '',
      branch,
      teacherId,
      teacherName,
      teacherBranch: branch,
      priority: document.getElementById('actPriority')?.value || 'medium',
      attachments: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await db.ref('classes_activities').push(data);
    closeModal('addActModal');
    toast('Activite enregistree', 'ok');
    initActivities();
  }

  async function loadRealPerformanceData(trimester = 'all') {
    const triNorm = normalizeTrimesterFilter(trimester);
    const teacherBranch = getCurrentTeacherBranchNormalized();
    const teacherClasses = getCurrentTeacherClassesList();
    const terms = ['1', '2', '3'];
    const selectedTerms = ['1', '2', '3'].includes(triNorm) ? [triNorm] : terms;

    // Les résultats académiques proviennent des fiches de cotation, pas des anciens bulletins.
    let students = Array.isArray(allStudents) ? allStudents.slice() : [];
    if (!students.length) {
      const snap = await db.ref('students').once('value');
      if (snap.exists()) snap.forEach(c => students.push({ _id: c.key, id: c.key, ...c.val() }));
    }
    students = await getAccessibleStudents(students);
    if (teacherClasses.length) {
      students = students.filter(st => {
        const raw = st.classes ?? st.classe ?? st.class ?? st.className ?? '';
        const values = Array.isArray(raw) ? raw : (raw && typeof raw === 'object'
          ? Object.keys(raw).filter(k => raw[k] === true || raw[k] === 1 || raw[k] === 'true') : [raw]);
        return values.some(v => areClassesCompatible(String(v ?? ''), teacherClasses));
      });
    }

    // Garder les bulletins uniquement pour les données de conduite (pas pour les notes).
    const paths = [];
    teacherClasses.forEach(cls => getBulletinCandidatePaths(teacherBranch || 'maternelle', cls).forEach(p => paths.push(p)));
    const loaded = [];
    await Promise.all(Array.from(new Set(paths)).map(async path => {
      try {
        const snap = await db.ref(path).once('value');
        if (snap.exists()) snap.forEach(c => loaded.push({ id: c.key, ...c.val() }));
      } catch (e) {}
    }));
    const accessible = getAccessibleBulletins(loaded).filter(b =>
      isPublishedOrLegacyBulletin(b) &&
      (!b.schoolYear && !b.annee || !academicYear || String(b.schoolYear || b.annee) === String(academicYear))
    );

    const subjectAverages = {};
    const overallGradeDistribution = { E: 0, TB: 0, B: 0, Effort: 0 };
    const conductByStudent = {};
    const academicByStudent = {};

    for (const student of students) {
      const studentId = String(student._id || student.id || '');
      if (!studentId) continue;
      const studentName = buildStudentDisplayName(student);
      const studentClass = student.classes || student.classe || student.class || '—';
      const perSubject = {};
      for (const term of selectedTerms) {
        let cotation = {};
        try { cotation = await getStudentCotationScores(student, term); }
        catch (e) { console.warn('Lecture cotation impossible:', studentId, term, e); }
        for (const subject of Object.keys(COTATION_SUBJECTS || {})) {
          const record = cotation && cotation[subject];
          if (!record) continue;
          const max = Number(getCotationSubjectSchoolMax(subject));
          if (!Number.isFinite(max) || max <= 0) continue;
          const components = [];
          if (record.tj !== null && record.tj !== undefined && Number.isFinite(Number(record.tj))) components.push(Number(record.tj) / max * 100);
          if (record.ex !== null && record.ex !== undefined && Number.isFinite(Number(record.ex))) components.push(Number(record.ex) / max * 100);
          if (!components.length) continue;
          const pct = components.reduce((a,b) => a+b, 0) / components.length;
          (perSubject[subject] ||= []).push(pct);
        }
      }

      const studentScores = [];
      Object.entries(perSubject).forEach(([subject, values]) => {
        const avg = values.reduce((a,b) => a+b, 0) / values.length;
        studentScores.push(avg);
        if (!subjectAverages[subject]) subjectAverages[subject] = { sum: 0, count: 0, gradeDistribution: { E: 0, TB: 0, B: 0, Effort: 0 } };
        subjectAverages[subject].sum += avg;
        subjectAverages[subject].count++;
        const grade = getGrade(avg);
        const key = grade === 'Ef' ? 'Effort' : grade;
        if (subjectAverages[subject].gradeDistribution[key] !== undefined) subjectAverages[subject].gradeDistribution[key]++;
        if (overallGradeDistribution[key] !== undefined) overallGradeDistribution[key]++;
      });
      if (studentScores.length) {
        academicByStudent[studentId] = {
          studentId, studentName, studentClass, scores: studentScores,
          subjects: Object.entries(perSubject).map(([subject, values]) => ({
            subject, value: values.reduce((a,b) => a+b, 0) / values.length
          }))
        };
      }
    }

    accessible.forEach(b => {
      const studentId = String(b.studentId || b.id || b._id || '');
      const student = students.find(st => String(st._id || st.id || '') === studentId);
      if (!student) return;
      const studentName = buildStudentDisplayName(student);
      const studentClass = student.classes || student.classe || student.class || '—';
      const conduct = b.conduct || b.conduite || {};
      const vals = Object.values(conduct).map(v => String(v).toUpperCase()).filter(Boolean);
      if (vals.length) {
        const points = vals.map(v => v === 'E' ? 3 : v === 'TB' ? 2 : 1);
        const score = points.reduce((a,c) => a+c, 0) / points.length;
        conductByStudent[studentId] = { studentId, studentName, studentClass, score, badge: score >= 2.5 ? 'E' : score >= 1.8 ? 'TB' : 'B' };
      }
    });

    Object.values(subjectAverages).forEach(s => { s.avg = s.count ? Math.round(s.sum / s.count) : 0; });
    return {
      bulletins: accessible,
      subjectAverages,
      overallGradeDistribution,
      conductRanking: Object.values(conductByStudent).sort((a,b) => b.score-a.score),
      palmares: Object.values(academicByStudent)
        .map(s => ({ ...s, overall: s.scores.length ? s.scores.reduce((a,c)=>a+c,0)/s.scores.length : 0 }))
        .sort((a,b)=>b.overall-a.overall)
    };
  }

  function ensurePerformanceLayout() {
    const page = document.getElementById('page-performance');
    if (!page || page.dataset.perfV2Ready === '1') return;
    const right = page.querySelector('.sec-hd-right');
    if (right && !document.getElementById('perfTrimesterSel')) {
      right.innerHTML = `
        <select class="f-input" id="perfTrimesterSel" style="width:auto;" onchange="updatePerfCharts()">
          <option value="1">T1</option><option value="2">T2</option><option value="3">T3</option><option value="BN">Annee</option><option value="all">Tous</option>
        </select>
      `;
    }
    const existing = document.getElementById('palmaresSection');
    if (!existing) {
      const sec = document.createElement('div');
      sec.id = 'palmaresSection';
      sec.className = 'card';
      sec.innerHTML = `
        <div class="card-hd"><div class="card-ttl"><i class="fas fa-medal"></i> Palmares</div><button class="btn btn-gold btn-sm" onclick="exportPalmaresPdf()"><i class="fas fa-file-pdf"></i> Export PDF</button></div>
        <div id="palmaresList"></div>
      `;
      page.appendChild(sec);
    }
    const perfSelector = document.getElementById('perfTrimesterSel');
    if (perfSelector && ['1', '2', '3', 'BN'].includes(String(currentTerm))) perfSelector.value = String(currentTerm);
    page.dataset.perfV2Ready = '1';
  }

  async function updatePerfCharts() {
    ensurePerformanceLayout();
    const tri = document.getElementById('perfTrimesterSel')?.value || String(currentTerm || '1');
    const data = await loadRealPerformanceData(tri);

    const labels = Object.keys(data.subjectAverages).map(s => s.length > 12 ? `${s.slice(0, 12)}…` : s);
    const valsE = Object.values(data.subjectAverages).map(s => s.gradeDistribution.E || 0);
    const valsTB = Object.values(data.subjectAverages).map(s => s.gradeDistribution.TB || 0);
    const valsB = Object.values(data.subjectAverages).map(s => s.gradeDistribution.B || 0);
    const valsEf = Object.values(data.subjectAverages).map(s => s.gradeDistribution.Effort || 0);

    dchart('pBar');
    const ctx1 = document.getElementById('perfBar');
    if (ctx1) {
      charts.pBar = new Chart(ctx1, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'E', data: valsE, backgroundColor: 'rgba(21,128,61,.75)', borderRadius: 5 },
            { label: 'TB', data: valsTB, backgroundColor: 'rgba(26,92,168,.65)', borderRadius: 5 },
            { label: 'B', data: valsB, backgroundColor: 'rgba(45,125,210,.5)', borderRadius: 5 },
            { label: 'Effort', data: valsEf, backgroundColor: 'rgba(194,65,12,.6)', borderRadius: 5 }
          ]
        },
        options: { responsive: true, plugins: { legend: { position: 'top' } }, scales: { x: { stacked: true }, y: { stacked: true } } }
      });
    }

    dchart('pPie');
    const ctx2 = document.getElementById('perfPie');
    if (ctx2) {
      charts.pPie = new Chart(ctx2, {
        type: 'doughnut',
        data: {
          labels: ['Excellent (E)', 'Tres Bien (TB)', 'Bien (B)', 'Effort'],
          datasets: [{
            data: [data.overallGradeDistribution.E, data.overallGradeDistribution.TB, data.overallGradeDistribution.B, data.overallGradeDistribution.Effort],
            backgroundColor: ['#15803d', '#1a5ca8', '#2d7dd2', '#c2410c'], borderWidth: 3, borderColor: '#fff'
          }]
        },
        options: { cutout: '60%' }
      });
    }

    renderCondRanking(data);
    renderPalmares(data);
  }

  function renderCondRanking(perfData) {
    const body = document.getElementById('condRankBody');
    if (!body) return;
    const ranking = (perfData?.conductRanking || []).slice(0, 50);
    body.innerHTML = ranking.map((s, i) => `
      <tr>
        <td><strong>${i + 1}</strong>${i === 0 ? ' 🏆' : i === 1 ? ' 🥈' : i === 2 ? ' 🥉' : ''}</td>
        <td><div style="display:flex;align-items:center;gap:7px;"><div class="stu-ava" style="width:28px;height:28px;font-size:.6rem;">${ini(s.studentName)}</div>${s.studentName}</div></td>
        <td><span class="bdg bdg-inf">${s.studentClass || '—'}</span></td>
        <td><span class="bdg ${s.badge === 'E' ? 'bdg-ok' : s.badge === 'TB' ? 'bdg-inf' : 'bdg-warn'}">${s.badge}</span></td>
      </tr>
    `).join('') || '<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--txt-lt);">Aucune donnee de conduite</td></tr>';
  }

  function renderPalmares(perfData) {
    const box = document.getElementById('palmaresList');
    if (!box) return;
    const top = (perfData?.palmares || []).slice(0, 10);
    box.innerHTML = top.map((s, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
      const grade = getGrade(s.overall);
      const badge = grade === 'E' ? 'bdg-ok' : grade === 'TB' ? 'bdg-inf' : grade === 'B' ? 'bdg-warn' : 'bdg-err';
      const spark = (s.subjects || []).slice(0, 8).map(x => `<span style="display:inline-block;width:8px;height:${Math.max(8, Math.min(30, Math.round(x.value / 3)))}px;background:var(--blue-lt);border-radius:2px;margin-right:2px;"></span>`).join('');
      return `
        <div style="display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px;border-bottom:1px solid var(--bdr);">
          <div style="font-weight:900;">${medal}</div>
          <div>
            <div style="font-weight:800;">${s.studentName} <span class="bdg bdg-inf">${s.studentClass || '—'}</span></div>
            <div style="margin-top:4px;">${spark}</div>
          </div>
          <span class="bdg ${badge}">${s.overall.toFixed(1)}%</span>
        </div>
      `;
    }).join('') || '<div class="empty-state"><i class="fas fa-medal"></i><h4>Aucun classement</h4></div>';
  }

  async function exportPalmaresPdf() {
    const box = document.getElementById('palmaresSection');
    if (!box || typeof html2pdf === 'undefined') {
      toast('html2pdf indisponible', 'err');
      return;
    }
    const teacherName = currentTeacher?.name || 'Enseignant';
    const clone = box.cloneNode(true);
    clone.id = 'palmaresPrintTemp';
    clone.style.background = '#fff';
    clone.style.padding = '12px';
    clone.insertAdjacentHTML('afterbegin', `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;"><div style="font-family:Playfair Display,serif;font-size:18px;font-weight:700;">EDEN FAMILY SCHOOL</div><div>${new Date().toLocaleDateString('fr-FR')}</div></div><div style="font-size:12px;margin-bottom:8px;">Palmares • ${getCurrentTermName()} • ${teacherName}</div>`);
    document.body.appendChild(clone);
    await html2pdf().set({ margin: 8, filename: `Palmares_${normalizeTrimesterFilter(document.getElementById('perfTrimesterSel')?.value || currentTerm)}.pdf`, jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' } }).from(clone).save();
    clone.remove();
  }

  function createNotificationRecord(payload) {
    return db.ref('notifications').push({
      id: '',
      read: false,
      readAt: null,
      createdAt: Date.now(),
      ...payload
    });
  }

  function notifTypeIcon(type) {
    const t = (type || '').toLowerCase();
    if (t === 'message') return '💬';
    if (t === 'alert') return '⚠️';
    if (t === 'bulletin') return '📄';
    return '🔔';
  }

  async function loadNotifications() {
    const uid = getCurrentTeacherUid();
    if (!uid) return;
    const myBranch = getCurrentTeacherBranchNormalized();

    if (notificationsListenerRef) {
      db.ref('notifications').off('value', notificationsListenerRef);
      notificationsListenerRef = null;
    }

    notificationsListenerRef = (snapshot) => {
      const all = snapshot.val() || {};
      const notifications = Object.keys(all)
        .map(id => ({ id, ...all[id] }))
        .filter(n => {
          const toUid = n.to || n.teacherId || '';
          const toRole = (n.toRole || n.targetRole || '').toString().toLowerCase();
          const b = normalizeBranchForMatch(n.branch || '');
          const branchOk = !b || !myBranch || b === myBranch;
          return branchOk && (toUid === uid || toRole === 'teacher' || toRole === 'all');
        })
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

      const unread = notifications.filter(n => !n.read).length;
      const badge = document.getElementById('notifBadge');
      if (badge) {
        badge.textContent = unread > 9 ? '9+' : `${unread}`;
        badge.style.display = unread ? 'flex' : 'none';
      }
      const notifCount = document.getElementById('notifCount');
      if (notifCount) {
        notifCount.textContent = unread > 9 ? '9+' : `${unread}`;
        notifCount.style.display = unread ? 'flex' : 'none';
      }

      const list = document.getElementById('notificationList');
      if (list) {
        list.innerHTML = notifications.length ? notifications.map(n => `
          <div class="notif-item" onclick="handleNotificationClick('${n.id}')" style="cursor:pointer;${!n.read ? 'border-left:4px solid var(--blue);font-weight:700;' : ''}">
            <div class="notif-title">${notifTypeIcon(n.type)} ${n.title || 'Notification'}</div>
            <div style="font-size:.75rem;color:var(--txt-lt);">${(n.body || n.message || '').slice(0, 60)}</div>
            <small style="color:var(--txt-lt);">${n.type === 'message' && n.from?.name ? `De: ${n.from.name} • ` : ''}${formatTimeAgo(n.createdAt)}</small>
          </div>
        `).join('') : '<div class="empty-state"><i class="fas fa-check-circle"></i><h4>Aucune notification</h4></div>';
      }

      const panelList = document.getElementById('notifList');
      if (panelList) {
        panelList.innerHTML = notifications.slice(0, 50).map(n => `
          <div class="notif-dropdown-item ${!n.read ? 'unread' : ''}" onclick="handleNotificationClick('${n.id}')">
            <p>${notifTypeIcon(n.type)} ${n.title || 'Notification'}</p>
            <small>${(n.body || n.message || '').slice(0, 60)} • ${formatTimeAgo(n.createdAt)}</small>
          </div>
        `).join('') || '<div class="notif-empty">Aucune notification</div>';
      }
    };

    db.ref('notifications').orderByChild('createdAt').limitToLast(50).on('value', notificationsListenerRef);
  }

  async function handleNotificationClick(notificationId) {
    if (!notificationId) return;
    const snap = await db.ref(`notifications/${notificationId}`).once('value');
    if (!snap.exists()) return;
    const n = { id: notificationId, ...snap.val() };
    if (!n.read) await markAsRead(notificationId);
    const type = (n.type || '').toLowerCase();
    if (type === 'message') navTo('messages');
    else if (type === 'bulletin') navTo('history');
    else if (type === 'alert') navTo('dashboard');
    else navTo('dashboard');
    closeNotifications();
  }

  function openNotifications() {
    let notifPanel = document.getElementById('notificationPanel');
    if (!notifPanel) {
      const panel = document.createElement('div');
      panel.id = 'notificationPanel';
      panel.className = 'notif-dropdown';
      panel.innerHTML = `
        <div class="notif-header"><h4>Notifications</h4><button onclick="closeNotifications()"><i class="fas fa-times"></i></button></div>
        <div id="notifList" class="notif-list"><div class="loading-wrap"><div class="spinner"></div><p>Chargement...</p></div></div>
      `;
      document.body.appendChild(panel);
      notifPanel = panel;
    }
    if (notifPanel && !notifPanel.classList.contains('open')) loadNotificationDropdown();
    notifPanel?.classList.toggle('open');
  }

  function loadNotificationDropdown() {
    const list = document.getElementById('notifList');
    if (!list) return;
    const source = document.getElementById('notificationList');
    if (source && source.children.length) {
      list.innerHTML = source.innerHTML;
    }
  }

  async function markAsRead(notificationId) {
    if (!notificationId) return;
    await db.ref('notifications/' + notificationId).update({ read: true, readAt: Date.now() });
  }

  async function loadAppAttendanceDashboard() {
    const list = document.getElementById('appAttendanceList');
    const status = document.getElementById('appAttendanceStatus');
    if (!list) return;
    list.innerHTML = '<div class="loading-wrap"><div class="spinner"></div><p>Chargement des pointages Eden Smart\u2026</p></div>';
    try {
      const snap = await db.ref('teacher_attendance').once('value');
      const branchKey = getCurrentTeacherBranchNormalized();
      const ownUid = getCurrentTeacherUid();
      const role = String(currentTeacher?.role || currentTeacher?.userRole || currentUser?.role || currentUser?.userRole || '').toLowerCase();
      const canViewBranch = ['director','directeur','admin','administrateur','secretary','secretaire'].includes(role.replace(/[\s_-]+/g, ''));
      const records = [];
      if (snap.exists()) snap.forEach(teacherNode => {
        const teacherId = teacherNode.key;
        teacherNode.forEach(dayNode => {
          const day = dayNode.val() || {};
          const arrival = day.arrival || null;
          const departure = day.departure || null;
          const branch = String((arrival && arrival.branch) || (departure && departure.branch) || '');
          const matchesBranch = branchKey && normalizeBranchForMatch(branch) === branchKey;
          // Show branch records for a teacher profile; without a branch, show only own records.
          if (canViewBranch) {
            if (branchKey && !matchesBranch) return;
          } else if (teacherId !== ownUid) return;
          if (!arrival && !departure) return;
          records.push({ teacherId, date: dayNode.key || '', name: (arrival && arrival.teacherName) || (departure && departure.teacherName) || teacherId, branch, arrival, departure });
        });
      });
      records.sort((a,b) => String(b.date).localeCompare(String(a.date)));
      const visible = records.slice(0, 25);
      if (status) status.textContent = records.length + ' pointage(s) synchronis\u00e9(s) depuis Eden Smart' + (branchKey ? ' pour votre branche.' : '.');
      if (!visible.length) {
        list.innerHTML = '<div class="empty-state"><i class="fas fa-calendar-check"></i><h4>Aucun pointage Eden Smart trouv\u00e9</h4><p>Les arriv\u00e9es et d\u00e9parts enregistr\u00e9s dans l\u2019application appara\u00eetront ici apr\u00e8s synchronisation.</p></div>';
        return;
      }
      list.innerHTML = '<table style="width:100%;border-collapse:collapse;min-width:560px;font-size:.82rem;"><thead><tr style="text-align:left;background:var(--blue-bg);"><th style="padding:10px;">Date</th><th style="padding:10px;">Enseignant</th><th style="padding:10px;">Branche</th><th style="padding:10px;">Arriv\u00e9e</th><th style="padding:10px;">D\u00e9part</th><th style="padding:10px;">Statut</th></tr></thead><tbody>' + visible.map(r => {
        const at = r.arrival ? (r.arrival.time || '?') : '?';
        const dt = r.departure ? (r.departure.time || '?') : '?';
        const late = r.arrival && String(r.arrival.lateStatus || '').toLowerCase() === 'late';
        const badge = !r.arrival ? 'Arriv\u00e9e manquante' : late ? 'En retard' : '\u00c0 l\u2019heure';
        const color = !r.arrival ? '#b45309' : late ? '#b91c1c' : '#15803d';
        const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        return `<tr style="border-bottom:1px solid var(--bdr);"><td style="padding:10px;white-space:nowrap;">${esc(r.date)}</td><td style="padding:10px;font-weight:700;">${esc(r.name)}</td><td style="padding:10px;">${esc(r.branch || '?')}</td><td style="padding:10px;">${esc(at)}</td><td style="padding:10px;">${esc(dt)}</td><td style="padding:10px;color:${color};font-weight:800;">${badge}</td></tr>`;
      }).join('') + '</tbody></table>';
    } catch (err) {
      console.error('Eden Smart attendance dashboard error:', err);
      if (status) status.textContent = 'Connexion Firebase indisponible.';
      list.innerHTML = '<div class="empty-state"><i class="fas fa-triangle-exclamation"></i><h4>Impossible de charger les pointages</h4><p>V\u00e9rifiez la connexion ou les r\u00e8gles Firebase, puis r\u00e9essayez.</p></div>';
    }
  }

  async function checkTeacherPortalUpdate() {
    try {
      const response = await fetch('/downloads/version.json?check=' + Date.now(), { cache: 'no-store' });
      if (!response.ok) return;
      const info = await response.json();
      const latest = String(info.siteVersion || '');
      if (!latest) return;
      const key = 'eden_teacher_site_version_seen';
      const previous = localStorage.getItem(key) || 'web-20261122215909-6f66c5a';
      if (previous === latest) return;
      const overlay = document.createElement('div');
      overlay.id = 'teacherSiteUpdateModal';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(7,18,43,.72);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto;';
      const message = String(info.message || 'Le portail Eden Family School a ete mis a jour.');
      const safe = message.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      overlay.innerHTML = `<div style="width:min(460px,100%);background:#fff;border-radius:20px;padding:26px;box-shadow:0 20px 60px #0005;text-align:center;color:#14264b;"><div style="font-size:2.5rem;color:#1a5ca8;margin-bottom:10px;"><i class="fas fa-cloud-arrow-down"></i></div><h2 style="margin:0 0 10px;">Nouvelle mise a jour disponible</h2><p style="line-height:1.6;color:#52627d;">${safe}</p><button id="teacherSiteUpdateReload" class="btn btn-blue" style="margin-top:18px;justify-content:center;width:100%;">Actualiser le portail</button><button id="teacherSiteUpdateLater" class="btn btn-ghost" style="margin-top:8px;justify-content:center;width:100%;">Plus tard</button></div>`;
      document.body.appendChild(overlay);
      overlay.querySelector('#teacherSiteUpdateReload').onclick = () => { localStorage.setItem(key, latest); window.location.reload(); };
      overlay.querySelector('#teacherSiteUpdateLater').onclick = () => { localStorage.setItem(key, latest); overlay.remove(); };
    } catch (e) { console.warn('Teacher portal update check skipped:', e); }
  }

  async function initDashboard() {
    const dashLoad = document.getElementById('dashLoad');
    const dashBody = document.getElementById('dashBody');
    if (dashLoad) dashLoad.style.display = 'none';
    if (dashBody) dashBody.style.display = 'block';
    loadAppAttendanceDashboard();

    try {
      await loadTermConfiguration();
      applyTermConfigInUI();
      ensureTermConfigCard();

      // Réutiliser exactement le chargement et les filtres de la page « Mes élèves ».
      // Le compteur du tableau de bord compte ainsi la même population d'élèves.
      await initStudents();
      const dashboardStudents = Array.isArray(allStudents) ? allStudents : [];
      const stEleves = document.getElementById('stEleves');
      if (stEleves) stEleves.textContent = String(dashboardStudents.length);

      const teacherBranch = getCurrentTeacherBranchNormalized();
      const teacherClasses = getCurrentTeacherClassesList();
      const paths = [];
      teacherClasses.forEach(cls => getBulletinCandidatePaths(teacherBranch || 'maternelle', cls).forEach(p => paths.push(p)));
      const uniqPaths = Array.from(new Set(paths));
      const loadedBulletins = [];
      await Promise.all(uniqPaths.map(async p => {
        try {
          const snap = await db.ref(p).once('value');
          if (snap.exists()) snap.forEach(c => loadedBulletins.push({ id: c.key, _path: `${p}/${c.key}`, ...c.val() }));
        } catch (e) {}
      }));

      // Compter uniquement les bulletins réellement enregistrés/publiés pour
      // l'année scolaire active, les classes et la branche de cet enseignant.
      const selectedDashboardTerm = normalizeTrimesterFilter(currentTerm || '1');
      const accessibleBulletins = getAccessibleBulletins(loadedBulletins).filter(b => {
        if (!isPublishedOrLegacyBulletin(b)) return false;
        const tri = normalizeTrimesterFilter(b.trimester || b.trimestre || '');
        // Le compteur suit le trimestre actuellement sélectionné, y compris le bulletin annuel.
        if (tri !== selectedDashboardTerm) return false;
        const year = String(b.schoolYear || b.annee || '').trim();
        // Les anciens bulletins sans champ année restent compatibles avec leur
        // chemin de stockage de classe ; ceux explicitement d'une autre année sont exclus.
        return !year || !academicYear || year === String(academicYear);
      });
      const dedupe = {};
      accessibleBulletins.forEach(b => {
        const studentId = String(b.studentId || b.id || b._id || '').trim();
        const tri = normalizeTrimesterFilter(b.trimester || b.trimestre || '');
        if (!studentId) return;
        const key = `${studentId}__${tri}__${String(b.schoolYear || b.annee || academicYear || '')}`;
        const rawDate = b.publishedAt || b.updatedAt || b.createdAt || 0;
        const ts = typeof rawDate === 'number' ? rawDate : (Date.parse(rawDate) || Number(rawDate) || 0);
        const previousDate = dedupe[key]
          ? (typeof (dedupe[key].publishedAt || dedupe[key].updatedAt || dedupe[key].createdAt) === 'number'
              ? (dedupe[key].publishedAt || dedupe[key].updatedAt || dedupe[key].createdAt)
              : (Date.parse(dedupe[key].publishedAt || dedupe[key].updatedAt || dedupe[key].createdAt) || 0))
          : -1;
        if (!dedupe[key] || ts > previousDate) dedupe[key] = b;
      });
      allBulletins = Object.values(dedupe);
      const stB = document.getElementById('stBulletins');
      if (stB) stB.textContent = String(allBulletins.length);

      // Moyenne calculée depuis les fiches de cotation du trimestre sélectionné.
      // Les matières et les notes absentes sont ignorées, jamais transformées en zéro.
      let classAverageSum = 0;
      let classAverageCount = 0;
      if (['1', '2', '3'].includes(selectedDashboardTerm) && typeof getStudentCotationScores === 'function') {
        await Promise.all(dashboardStudents.map(async (student) => {
          try {
            const cotation = await getStudentCotationScores(student, selectedDashboardTerm);
            const subjectPercentages = [];
            for (const subject of Object.keys(COTATION_SUBJECTS || {})) {
              const scores = cotation && cotation[subject];
              const max = Number(getCotationSubjectSchoolMax(subject));
              if (!scores || !Number.isFinite(max) || max <= 0) continue;
              const components = [];
              if (scores.tj !== null && scores.tj !== undefined && Number.isFinite(Number(scores.tj))) {
                components.push(Number(scores.tj) / max * 100);
              }
              if (scores.ex !== null && scores.ex !== undefined && Number.isFinite(Number(scores.ex))) {
                components.push(Number(scores.ex) / max * 100);
              }
              if (components.length) subjectPercentages.push(components.reduce((a, b) => a + b, 0) / components.length);
            }
            if (subjectPercentages.length) {
              classAverageSum += subjectPercentages.reduce((a, b) => a + b, 0) / subjectPercentages.length;
              classAverageCount++;
            }
          } catch (e) {
            console.warn('Moyenne cotation indisponible pour un élève:', e);
          }
        }));
      }
      const avgClass = classAverageCount ? Math.round(classAverageSum / classAverageCount) : null;
      const stM = document.getElementById('stMoyenne');
      if (stM) stM.textContent = avgClass === null ? '—' : `${avgClass}%`;

      const convSnap = await db.ref('conversations').once('value');
      let unreadConv = 0;
      const uid = getCurrentTeacherUid();
      if (convSnap.exists()) {
        const convs = [];
        convSnap.forEach(c => convs.push({ id: c.key, ...c.val() }));
        const mine = convs.filter(c => Array.isArray(c.participants) && c.participants.includes(uid));
        const lastMessages = await Promise.all(mine.map(async c => {
          try {
            const snap = await db.ref(`conversations/${c.id}/messages`).limitToLast(1).once('value');
            let last = null; snap.forEach(x => last = x.val()); return last;
          } catch (err) { return null; }
        }));
        unreadConv = lastMessages.filter(last => {
          const readBy = Array.isArray(last?.readBy) ? last.readBy : [];
          return !!last && last.senderId !== uid && !readBy.includes(uid);
        }).length;
      }
      const stMsg = document.getElementById('stMessages');
      if (stMsg) stMsg.textContent = `${unreadConv}`;

      const tObj = getCurrentTermConfigObj();
      const termStart = tObj?.startDate ? new Date(tObj.startDate).getTime() : Date.now();
      const daysSinceTermStart = Math.max(0, Math.floor((Date.now() - termStart) / 86400000));
      const missingResults = await Promise.all(allStudents.map(async (s) => {
        const cls = s.classes || s.classe || '';
        const sid = s._id || s.id;
        try {
          const found = await fetchStudentTrimesterBulletin(sid, cls, teacherBranch || '', currentTerm);
          return found ? null : { name: buildStudentDisplayName(s), cls, daysSince: daysSinceTermStart };
        } catch (err) { console.warn('V?rification bulletin indisponible:', sid, err); return null; }
      }));
      const missing = missingResults.filter(Boolean);
      const alertsEl = document.getElementById('alertsList');
      if (alertsEl) {
        if (!missing.length) {
          alertsEl.innerHTML = '<div class="empty-state"><i class="fas fa-check-circle" style="color:var(--green);"></i><h4>Tous les bulletins sont a jour ✓</h4></div>';
        } else {
          alertsEl.innerHTML = missing.map(m => `
            <div class="alert-card">
              <div class="alert-title"><i class="fas fa-exclamation-triangle"></i> Bulletin manquant</div>
              <div class="alert-detail"><strong>${m.name}</strong> • ${m.cls || '—'} • ${m.daysSince} jours depuis debut trimestre</div>
            </div>
          `).join('');

          // Ne pas créer une nouvelle notification à chaque ouverture du tableau de bord.
          const existingAlerts = await db.ref('notifications').once('value').catch(() => null);
          let alreadyNotified = false;
          if (existingAlerts && existingAlerts.exists()) {
            existingAlerts.forEach(item => {
              const n = item.val() || {};
              if (n.type === 'alert' && n.title === 'Bulletin manquant' &&
                  String(n.data?.term || '') === String(currentTerm) &&
                  normalizeBranchForMatch(n.branch || '') === normalizeBranchForMatch(teacherBranch || '') &&
                  Number(n.createdAt || 0) > Date.now() - 24 * 60 * 60 * 1000) {
                alreadyNotified = true;
              }
            });
          }
          if (!alreadyNotified) {
            await createNotificationRecord({
              type: 'alert',
              title: 'Bulletin manquant',
              body: `${missing.length} eleve(s) sans bulletin pour T${currentTerm}`,
              toRole: 'teacher',
              teacherId: getCurrentTeacherUid(),
              branch: teacherBranch || null,
              data: { count: missing.length, term: currentTerm, schoolYear: academicYear || '' }
            });
          }
        }
      }

      await updatePerfCharts();
      renderRecentBulletins();
      await loadNotifications();
    } catch (e) {
      console.error('initDashboard v2 error:', e);
      toast('Erreur dashboard: ' + (e.message || e), 'err');
    }

    if (dashLoad) dashLoad.style.display = 'none';
    if (dashBody) dashBody.style.display = 'block';
  }

  // ══════════════════════════════════════════════════════════════
  //  COTATION — FICHE DE COTATION (MAX RECORDER) — V2
  // ══════════════════════════════════════════════════════════════

  function normalizeSubjectKey(s) {
    // Keep Firebase keys identical to Android's NFD-based cotationKey().
    return (s || '').toString().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  }

  function getCotMentionBadge(pct) {
    if (pct >= 70) return { label: 'E',      cls: 'cot-mention cot-mention-E'  };
    if (pct >= 60) return { label: 'TB',     cls: 'cot-mention cot-mention-TB' };
    if (pct >= 50) return { label: 'B',      cls: 'cot-mention cot-mention-B'  };
    return            { label: 'Effort', cls: 'cot-mention cot-mention-Ef' };
  }

  function getCotInputColor(score, max) {
    if (!max || score === '' || score === null || score === undefined) return '';
    const pct = (score / max) * 100;
    if (pct >= 70) return 'cot-score-green';
    if (pct >= 60) return 'cot-score-blue';
    if (pct >= 50) return 'cot-score-orange';
    return 'cot-score-red';
  }

  function getCotationTypeMax() {
    return (cotationState.type === 'EX') ? 100 : 50;
  }

  function getCotationSubjectTotal(subject) {
    const typeKey = cotationState.type === 'EX' ? 'exam' : 'tj';
    if (subject && maxScores[subject] && typeof maxScores[subject][typeKey] === 'number') {
      return maxScores[subject][typeKey];
    }
    return getCotationTypeMax();
  }

  function getCotationSubBranchMax(subject, subBranch) {
    if (!subject || !subBranch) return 0;
    const subKey = normalizeSubjectKey(subBranch);
    const override = cotationState.exerciseConfig?.[subject]?.[subKey];
    if (override !== undefined && override !== null) {
      return Number(override);
    }
    const total = getCotationSubjectTotal(subject);
    const subCount = (COTATION_SUBJECTS[subject]?.subBranches?.length || 1);
    return Number((total / subCount).toFixed(2));
  }

  function formatCotationMaxValue(value) {
    return Number.isInteger(value) ? String(value) : String(value.toFixed(2));
  }

  function getCotMonthLabel(monthStr) {
    if (!monthStr) return '—';
    const [y, m] = monthStr.split('-');
    const months = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
    return `${months[parseInt(m, 10) - 1] || m} ${y}`;
  }

  function addMonthsToDate(dateStr, n) {
    const d = new Date(dateStr + '-01');
    d.setMonth(d.getMonth() + n);
    return d.toISOString().slice(0, 7);
  }

  // Compute period start from cotationState.trimestre — INDEPENDENT of global currentTerm
  function getCotTrimestreStartMonth() {
    const tri = cotationState.trimestre || '1';
    const yr = (academicYear || '2025-2026').split('-');
    const year1 = parseInt(yr[0]) || 2025;
    const year2 = parseInt(yr[1]) || 2026;
    if (tri === '1' || tri === 'BN') return `${year1}-09`;
    if (tri === '2') return `${year2}-01`;
    if (tri === '3') return `${year2}-04`;
    return `${year1}-09`;
  }

  function getCotationPeriodTabs() {
    const tabs = [];
    const startMonth = getCotTrimestreStartMonth();
    const labels = ['1ère Période', '2ème Période', '3ème Période'];
    for (let i = 0; i < 3; i++) {
      const month = addMonthsToDate(startMonth, i);
      tabs.push({ period: i + 1, month, label: labels[i], monthLabel: getCotMonthLabel(month) });
    }
    (cotationState.extraPeriods || []).forEach((ep, idx) => {
      tabs.push({ period: 4 + idx, month: ep.month, label: `${4 + idx}ème Période`, monthLabel: getCotMonthLabel(ep.month), extra: true });
    });
    return tabs;
  }

  function ensureCotationPage() {
    const content = document.querySelector('.content');
    if (!content || document.getElementById('page-cotation')) return;
    const page = document.createElement('div');
    page.className = 'page';
    page.id = 'page-cotation';

    const subjectOpts = Object.keys(COTATION_SUBJECTS)
      .map(k => `<option value="${k}">${COTATION_SUBJECTS[k].label}</option>`)
      .join('') + '<option value="all">— Toutes matières —</option>';

    page.innerHTML = `
      <div class="sec-hd">
        <div class="sec-hd-left"><h1>Fiche de Cotation</h1><p>Enregistrement mensuel des performances par matière</p></div>
      </div>
      <div class="card" style="padding:12px 14px;margin-bottom:8px;">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;padding-bottom:10px;border-bottom:1px solid var(--bdr);margin-bottom:10px;">
          <div class="f-group" style="min-width:160px;flex:1"><label class="f-label">Enseignant</label><input class="f-input" id="cotTeacherName" readonly></div>
          <div class="f-group" style="min-width:150px;flex:1"><label class="f-label">École</label><input class="f-input" id="cotSchool" value="Eden Family School"></div>
          <div class="f-group" style="min-width:110px;flex:1"><label class="f-label">Classe</label><input class="f-input" id="cotClassDisplay" readonly></div>
          <div class="f-group" style="min-width:140px;">
            <label class="f-label">Trimestre</label>
            <select class="f-input" id="cotTrimestre" onchange="onCotTrimestreChange()">
              <option value="1">Trimestre 1</option>
              <option value="2">Trimestre 2</option>
              <option value="3">Trimestre 3</option>
              <option value="BN">Bulletin Annuel</option>
            </select>
          </div>
          <div class="f-group" style="min-width:150px;"><label class="f-label">Date (Mois)</label><input type="month" class="f-input" id="cotMonth" onchange="onCotMonthChange()"></div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;">
          <div class="f-group" style="min-width:200px;flex:2">
            <label class="f-label">Matière</label>
            <select class="f-input" id="cotSubject" onchange="onCotSubjectChange()">${subjectOpts}</select>
          </div>
          <div>
            <div style="font-size:.72rem;font-weight:700;color:var(--txt-lt);margin-bottom:4px;">Type</div>
            <div style="display:flex;gap:4px;">
              <button class="cot-type-btn active" id="cotTypeTJ" onclick="onCotTypeToggle('TJ')">📝 TJ /50</button>
              <button class="cot-type-btn" id="cotTypeEX" onclick="onCotTypeToggle('EX')">📋 EX /100</button>
            </div>
          </div>
          <div>
            <div style="font-size:.72rem;font-weight:700;color:var(--txt-lt);margin-bottom:4px;">Période</div>
            <div class="cot-period-tabs" id="cotPeriodTabs"></div>
          </div>
          <div style="display:flex;gap:6px;margin-left:auto;align-items:center;">
            <button class="btn btn-blue" onclick="saveFullCotation()"><i class="fas fa-save"></i> Sauvegarder</button>
            <button class="btn btn-gold" onclick="generateCotationPDF()"><i class="fas fa-file-pdf"></i> Télécharger PDF</button>
          </div>
        </div>
      </div>
      <div id="cotPeriodBadge" class="cot-period-badge" style="display:none;margin:0 0 8px 2px;"><i class="fas fa-calendar-alt"></i> <span id="cotPeriodBadgeText"></span></div>

      <!-- Saisie Rapide : sélection élève + point résolu -->
      <div class="card" style="padding:12px 14px;margin-bottom:8px;border-left:4px solid #0f3d72;">
        <div style="font-weight:800;font-size:.82rem;color:#0f3d72;margin-bottom:8px;letter-spacing:.03em;"><i class="fas fa-user-edit"></i> Saisie Rapide — Élève</div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;">
          <div class="f-group" style="min-width:220px;flex:2">
            <label class="f-label">Sélectionner l'élève</label>
            <select class="f-input" id="cotQuickStudent" onchange="onCotQuickStudentChange()">
              <option value="">— Choisir un élève —</option>
            </select>
          </div>
          <div class="f-group" style="min-width:120px;">
            <label class="f-label">Sous-branche</label>
            <select class="f-input" id="cotQuickSubBranch">
              <option value="">— Choisir —</option>
            </select>
          </div>
          <div class="f-group" style="min-width:90px;">
            <label class="f-label">Points obtenus</label>
            <input type="number" class="f-input" id="cotQuickScore" min="0" placeholder="ex: 8" style="width:90px;">
          </div>
          <div>
            <button class="btn btn-blue" onclick="applyCotQuickScore()" style="margin-top:18px;"><i class="fas fa-check"></i> Appliquer</button>
          </div>
          <div id="cotQuickFeedback" style="margin-top:18px;font-size:.8rem;font-weight:700;display:none;"></div>
        </div>
      </div>

      <div class="card" style="padding:10px;">
        <div class="tbl-wrap"><table class="cotation-grid" id="cotationTable" style="min-width:600px;"></table></div>
      </div>
      <div id="cotationPrintArea" style="display:none;"></div>
    `;
    content.appendChild(page);
    PAGE_INFO.cotation = { ttl: 'Fiche de Cotation', sub: 'Enregistrement des performances par mois et matière' };
  }

  function renderCotationPeriodTabs() {
    const container = document.getElementById('cotPeriodTabs');
    if (!container) return;
    const tabs = getCotationPeriodTabs();
    container.innerHTML = tabs.map(t =>
      `<button class="cot-period-tab ${cotationState.period === t.period ? 'active' : ''}" onclick="cotTabClick(${t.period})">${t.label}<br><span style="font-size:.62rem;font-weight:400;">${t.monthLabel}</span></button>`
    ).join('') + `<button class="cot-period-tab" style="background:#f1f5f9;" onclick="cotAddExtraPeriod()">➕</button>`;
  }

  function cotTabClick(period) {
    const tab = getCotationPeriodTabs().find(t => t.period === period);
    if (!tab) return;
    cotationState.period = period;
    cotationState.month = tab.month;
    const el = document.getElementById('cotMonth');
    if (el) el.value = tab.month;
    renderCotationPeriodTabs();
    updateCotPeriodBadge();
    loadAndRenderCotationTable();
  }

  function cotAddExtraPeriod() {
    const val = prompt('Ajouter mois (YYYY-MM):', new Date().toISOString().slice(0, 7));
    if (!val || !/^\d{4}-\d{2}$/.test(val)) return;
    if (!cotationState.extraPeriods) cotationState.extraPeriods = [];
    if (!cotationState.extraPeriods.find(e => e.month === val)) {
      cotationState.extraPeriods.push({ month: val });
    }
    renderCotationPeriodTabs();
    toast('Période ajoutée', 'ok');
  }

  function updateCotPeriodBadge() {
    const el = document.getElementById('cotPeriodBadge');
    const txt = document.getElementById('cotPeriodBadgeText');
    if (!el || !txt) return;
    const tab = getCotationPeriodTabs().find(t => t.period === cotationState.period);
    if (tab) {
      const termLabel = currentTerm ? ` (Trimestre ${currentTerm})` : '';
      txt.textContent = `Période: ${tab.label} — ${tab.monthLabel}${termLabel}`;
      el.style.display = 'inline-flex';
    }
  }

  function onCotTypeToggle(type) {
    cotationState.type = type;
    document.getElementById('cotTypeTJ')?.classList.toggle('active', type === 'TJ');
    document.getElementById('cotTypeEX')?.classList.toggle('active', type === 'EX');
    loadAndRenderCotationTable();
  }

  function onCotSubjectChange() {
    const el = document.getElementById('cotSubject');
    if (!el) return;
    cotationState.subject = el.value;
    loadAndRenderCotationTable();
  }

  function onCotTrimestreChange() {
    const el = document.getElementById('cotTrimestre');
    if (!el) return;
    cotationState.trimestre = el.value;
    const firstMonth = getCotTrimestreStartMonth();
    cotationState.month = firstMonth;
    cotationState.period = 1;
    const elM = document.getElementById('cotMonth');
    if (elM) elM.value = firstMonth;
    renderCotationPeriodTabs();
    updateCotPeriodBadge();
    loadAndRenderCotationTable();
  }

  function onCotMonthChange() {
    const el = document.getElementById('cotMonth');
    if (!el) return;
    cotationState.month = el.value;
    const match = getCotationPeriodTabs().find(t => t.month === el.value);
    if (match) cotationState.period = match.period;
    renderCotationPeriodTabs();
    updateCotPeriodBadge();
    loadAndRenderCotationTable();
  }

  async function populateCotQuickSelects() {
    const studentSel = document.getElementById('cotQuickStudent');
    const subSel = document.getElementById('cotQuickSubBranch');
    if (!studentSel || !subSel) return;

    // Populate students - use teacher filter when available, otherwise show all (demo/offline)
    let students = [];
    if (currentTeacher) {
      students = (allStudents || []).filter(s => isStudentMatch(s, currentTeacher));
    } else {
      students = (allStudents || []);
    }

    // Si aucun élève trouvé localement, charger depuis Firebase
    if (!students.length && db) {
      try {
        const snap = await db.ref('students').once('value');
        let loaded = [];
        if (snap.exists()) snap.forEach(c => loaded.push({ _id: c.key, id: c.key, ...c.val() }));
        students = currentTeacher
          ? loaded.filter(s => isStudentMatch(s, currentTeacher))
          : loaded;
      } catch (e) {
        console.error('❌ Erreur chargement élèves depuis Firebase:', e);
      }
    }

    // Filtrer par la classe sélectionnée dans cotationState
    if (cotationState.className) {
      students = students.filter(s => {
        const studentClass = s.class || s.classes || s.classe || '';
        return areClassesCompatible(studentClass, [cotationState.className]);
      });
    }

    const prevStu = studentSel.value;
    studentSel.innerHTML = '<option value="">— Choisir un élève —</option>' +
      students.map(s => {
        const sid = s._id || s.id;
        const name = buildStudentDisplayName(s);
        return `<option value="${sid}"${sid === prevStu ? ' selected' : ''}>${name}</option>`;
      }).join('');

    // Populate sub-branches from selected subject
    const subject = cotationState.subject;
    const subj = subject && subject !== 'all' ? COTATION_SUBJECTS[subject] : null;
    const prevSub = subSel.value;
    if (subj) {
      subSel.innerHTML = subj.subBranches.map(sb => {
        const mx = getCotationSubBranchMax(subject, sb);
        return `<option value="${normalizeSubjectKey(sb)}" data-max="${mx}" data-label="${sb}"${normalizeSubjectKey(sb) === prevSub ? ' selected' : ''}>${sb} (/${formatCotationMaxValue(mx)})</option>`;
      }).join('');
    } else {
      subSel.innerHTML = '<option value="">— Choisir une matière d\'abord —</option>';
    }
  }

  function onCotQuickStudentChange() {
    // highlight the row in the table
    const sid = document.getElementById('cotQuickStudent')?.value;
    document.querySelectorAll('#cotationTable tbody tr').forEach(tr => {
      const inp = tr.querySelector('input[data-student-id]');
      tr.style.background = (inp && inp.dataset.studentId === sid) ? '#eff6ff' : '';
    });
  }

  function applyCotQuickScore() {
    const sid = document.getElementById('cotQuickStudent')?.value;
    const subKey = document.getElementById('cotQuickSubBranch')?.value;
    const scoreVal = document.getElementById('cotQuickScore')?.value;
    const fb = document.getElementById('cotQuickFeedback');

    if (!sid || sid === 'all' || !subKey || scoreVal === '') {
      if (fb) { fb.textContent = '⚠️ Pour appliquer un point, sélectionnez un élève précis, une sous-branche et saisissez le point.'; fb.style.color = '#b45309'; fb.style.display = 'block'; }
      return;
    }

    const opt = document.querySelector(`#cotQuickSubBranch option[value="${subKey}"]`);
    const mx = opt ? Number(opt.dataset.max || 10) : 10;
    let score = parseFloat(scoreVal);
    if (isNaN(score) || score < 0) score = 0;
    if (score > mx) score = mx;

    // Find the matching input in the table and update it
    const input = document.querySelector(`#cotationTable input[data-student-id="${sid}"][data-sub="${subKey}"]`);
    if (input) {
      input.value = score;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('cotQuickScore').value = '';
      if (fb) {
        const subLabel = opt?.dataset.label || subKey;
        const studentName = document.querySelector(`#cotQuickStudent option[value="${sid}"]`)?.textContent || sid;
        fb.textContent = `✓ ${studentName} — ${subLabel}: ${score}/${mx} appliqué`;
        fb.style.color = '#15803d';
        fb.style.display = 'block';
        setTimeout(() => { fb.style.display = 'none'; }, 3000);
      }
    } else {
      if (fb) { fb.textContent = '⚠️ Élève ou colonne introuvable dans le tableau affiché.'; fb.style.color = '#b91c1c'; fb.style.display = 'block'; }
    }
  }

  async function loadAndRenderCotationTable() {
    const { subject, month, type, className } = cotationState;
    const data = await loadCotationData(subject, month, type, className);
    if (data?.exerciseConfig) {
      cotationState.exerciseConfig = Object.assign({}, cotationState.exerciseConfig, { [subject]: data.exerciseConfig });
    }
    const students = currentTeacher
      ? (allStudents || []).filter(s => isStudentMatch(s, currentTeacher))
      : (allStudents || []);
    if (subject === 'all') {
      renderAllSubjectsTable(students, data);
    } else {
      renderCotationSubjectTable(subject, students, data);
    }
    await populateCotQuickSelects();
  }

  function renderCotationSubjectTable(subject, students, existingData) {
    const table = document.getElementById('cotationTable');
    if (!table) return;
    const subj = COTATION_SUBJECTS[subject];
    if (!subj) { table.innerHTML = '<tr><td>Matière introuvable</td></tr>'; return; }
    const subBranches = subj.subBranches;
    const typeMax = getCotationSubjectTotal(subject);
    const colMaxes = subBranches.map(sb => getCotationSubBranchMax(subject, sb));
    const usedBudget = colMaxes.reduce((a, b) => a + b, 0);
    const remaining = typeMax - usedBudget;

    let thead = `<thead>
      <tr>
        <th rowspan="2" style="min-width:30px;">N°</th>
        <th rowspan="2" style="min-width:150px;text-align:left;">NOM COMPLET</th>
        <th rowspan="2" style="min-width:70px;">CLASSE</th>
        <th colspan="${subBranches.length}" style="background:#0f3d72;">${subj.label} <span style="font-weight:400;font-size:.68rem;">(budget restant: ${remaining} pts)</span></th>
        <th rowspan="2" style="min-width:60px;">TOTAL<br>/${typeMax}</th>
        <th rowspan="2" style="min-width:65px;">MENTION</th>
      </tr>
      <tr>
        ${subBranches.map((sb, i) => {
          const mx = colMaxes[i];
          return `<th class="cot-subj-header" onclick="openSubBranchPopover(this,'${subject.replace(/'/g,"\\'") }','${sb.replace(/'/g,"\\'")}',${i})" title="Cliquer pour configurer" style="position:relative;font-size:.74rem;">${sb}<br><span style="font-weight:400;font-size:.62rem;">/${formatCotationMaxValue(mx)} pts</span></th>`;
        }).join('')}
      </tr>
    </thead>`;

    const colAvgs = subBranches.map(() => ({ sum: 0, count: 0 }));
    let classTotal = 0, classCount = 0;
    let tbody = '<tbody>';

    students.forEach((s, idx) => {
      const sid = s._id || s.id;
      const name = buildStudentDisplayName(s);
      const cls = s.classes || s.classe || '—';
      const rowScores = subBranches.map(sb => {
        const entry = existingData?.entries?.[sid]?.[normalizeSubjectKey(sb)];
        return (entry !== undefined && entry !== null) ? Number(entry?.score ?? entry) : '';
      });
      const validScores = rowScores.filter(v => v !== '');
      const rowTotal = validScores.length ? validScores.reduce((a, b) => a + b, 0) : '';
      const pct = rowTotal !== '' && typeMax ? (rowTotal / typeMax) * 100 : null;
      const mention = pct !== null ? getCotMentionBadge(pct) : null;
      const overBudget = rowTotal !== '' && rowTotal > typeMax;
      rowScores.forEach((v, ci) => { if (v !== '') { colAvgs[ci].sum += v; colAvgs[ci].count++; } });
      if (rowTotal !== '') { classTotal += rowTotal; classCount++; }
      tbody += `<tr>
        <td>${idx + 1}</td>
        <td style="text-align:left;font-weight:700;">${name}</td>
        <td><span class="bdg bdg-inf">${cls}</span></td>
        ${subBranches.map((sb, ci) => {
          const mx = colMaxes[ci];
          const val = rowScores[ci];
          const cc = val !== '' ? getCotInputColor(val, mx) : '';
          return `<td style="padding:3px 4px;"><input class="cot-score-input${cc ? ' ' + cc : ''}" type="number" min="0" max="${mx}" value="${val !== '' ? val : ''}" data-student-id="${sid}" data-sub="${normalizeSubjectKey(sb)}" data-subject="${subject}" data-col="${ci}" readonly title="Double-cliquez pour modifier" ondblclick="enableCotScoreEdit(this)" onblur="this.readOnly=true" oninput="onCotInputChange(this)" onkeydown="onCotInputKeydown(event,this)"> <span style="font-size:.6rem;color:var(--txt-lt);">/${mx}</span></td>`;
        }).join('')}
        <td id="cot-total-${sid}" style="font-weight:800;${overBudget ? 'color:#b91c1c;background:#fef2f2;' : ''}">${rowTotal !== '' ? rowTotal : '—'}</td>
        <td>${mention ? `<span class="${mention.cls}">${mention.label}</span>` : '—'}</td>
      </tr>`;
    });

    const avgTotals = colAvgs.map(c => c.count ? (c.sum / c.count).toFixed(1) : '—');
    const classAvg = classCount ? (classTotal / classCount).toFixed(1) : '—';
    const classAvgPct = classAvg !== '—' && typeMax ? (parseFloat(classAvg) / typeMax) * 100 : null;
    const classAvgMention = classAvgPct !== null ? getCotMentionBadge(classAvgPct) : null;
    tbody += `<tr class="cot-avg-row">
      <td colspan="3" style="text-align:right;">Classe Moyenne</td>
      ${avgTotals.map(a => `<td>${a}</td>`).join('')}
      <td>${classAvg}</td>
      <td>${classAvgMention ? `<span class="${classAvgMention.cls}">${classAvgMention.label}</span>` : '—'}</td>
    </tr></tbody>`;
    table.innerHTML = thead + tbody;
  }

  function renderAllSubjectsTable(students, existingData) {
    const table = document.getElementById('cotationTable');
    if (!table) return;
    const typeMax = getCotationTypeMax();
    const subjects = Object.keys(COTATION_SUBJECTS);
    const allSubCols = subjects.flatMap(sk => COTATION_SUBJECTS[sk].subBranches.map(sb => ({ sk, sb })));
    let r1 = `<tr><th rowspan="2">N°</th><th rowspan="2" style="text-align:left;min-width:130px;">NOM COMPLET</th><th rowspan="2">CLASSE</th>`;
    subjects.forEach(sk => {
      r1 += `<th colspan="${COTATION_SUBJECTS[sk].subBranches.length}" style="background:#0f3d72;font-size:.72rem;">${COTATION_SUBJECTS[sk].label}</th>`;
    });
    r1 += `<th rowspan="2">TOTAL</th><th rowspan="2">MENTION</th></tr>`;
    let r2 = '<tr>';
    subjects.forEach(sk => {
      COTATION_SUBJECTS[sk].subBranches.forEach(sb => {
        const mx = getCotationSubBranchMax(sk, sb);
        r2 += `<th style="font-size:.64rem;background:#1a5ca8;">${sb}<br><span style="font-weight:400;">/${formatCotationMaxValue(mx)}</span></th>`;
      });
    });
    r2 += '</tr>';
    const colAvgs = allSubCols.map(() => ({ sum: 0, count: 0 }));
    let classTotal = 0, classCount = 0;
    let tbody = '<tbody>';
    students.forEach((s, idx) => {
      const sid = s._id || s.id;
      const name = buildStudentDisplayName(s);
      const cls = s.classes || s.classe || '—';
      let rowTotal = 0, rowCount = 0;
      tbody += `<tr><td>${idx + 1}</td><td style="text-align:left;font-weight:700;">${name}</td><td><span class="bdg bdg-inf">${cls}</span></td>`;
      allSubCols.forEach(({ sk, sb }, ci) => {
        const mx = getCotationSubBranchMax(sk, sb);
        const entry = existingData?.entries?.[sid]?.[normalizeSubjectKey(sb)];
        const val = entry !== undefined ? Number(entry?.score ?? entry) : '';
        if (val !== '') { rowTotal += val; rowCount++; colAvgs[ci].sum += val; colAvgs[ci].count++; }
        const cc = val !== '' ? getCotInputColor(val, mx) : '';
        tbody += `<td style="padding:2px 3px;"><input class="cot-score-input${cc ? ' '+cc : ''}" type="number" min="0" max="${mx}" value="${val !== '' ? val : ''}" data-student-id="${sid}" data-sub="${normalizeSubjectKey(sb)}" data-subject="${sk}" data-col="${ci}" readonly title="Double-cliquez pour modifier" ondblclick="enableCotScoreEdit(this)" onblur="this.readOnly=true" oninput="onCotInputChange(this)" onkeydown="onCotInputKeydown(event,this)"></td>`;
      });
      if (rowCount) { classTotal += rowTotal; classCount++; }
      const pct = rowCount && typeMax ? (rowTotal / typeMax) * 100 : null;
      const mention = pct !== null ? getCotMentionBadge(pct) : null;
      tbody += `<td><strong>${rowCount ? rowTotal : '—'}</strong></td><td>${mention ? `<span class="${mention.cls}">${mention.label}</span>` : '—'}</td></tr>`;
    });
    const classAvg = classCount ? (classTotal / classCount).toFixed(1) : '—';
    tbody += `<tr class="cot-avg-row"><td colspan="3" style="text-align:right;">Classe Moyenne</td>${colAvgs.map(c => `<td>${c.count ? (c.sum/c.count).toFixed(1) : '—'}</td>`).join('')}<td>${classAvg}</td><td>—</td></tr></tbody>`;
    table.innerHTML = `<thead>${r1}${r2}</thead>${tbody}`;
  }

  let _cotSaveTimer = null;
  function enableCotScoreEdit(input) {
    if (!input || input.disabled) return;
    input.readOnly = false;
    input.focus();
    input.select();
    input.title = "Modification activée — Entrée pour valider";
  }

  function onCotInputChange(input) {
    const sid = input.dataset.studentId;
    const subKey = input.dataset.sub;
    const subject = input.dataset.subject;
    const col = Number(input.dataset.col || 0);
    const mx = getCotationSubBranchMax(subject, subKey);
    let score = parseFloat(input.value);
    if (isNaN(score)) score = '';
    if (score !== '' && score > mx) { score = mx; input.value = mx; }
    if (score !== '' && score < 0)  { score = 0;  input.value = 0;  }
    input.className = `cot-score-input${score !== '' ? ' ' + getCotInputColor(score, mx) : ''}`;
    updateCotRowTotal(sid, subject);
    if (_cotSaveTimer) clearTimeout(_cotSaveTimer);
    _cotSaveTimer = setTimeout(() => {
      if (score !== '') {
        saveCotationEntry(sid, subKey, score, subject, cotationState.month, cotationState.type, cotationState.className);
        const toastEl = document.createElement('div');
        toastEl.textContent = '✓ Sauvegardé';
        toastEl.style.cssText = 'position:fixed;bottom:80px;right:18px;background:#15803d;color:#fff;padding:4px 12px;border-radius:999px;font-size:.76rem;z-index:9999;';
        document.body.appendChild(toastEl);
        setTimeout(() => toastEl.remove(), 1500);
      }
    }, 800);
  }

  function updateCotRowTotal(sid, subject) {
    const typeMax = getCotationTypeMax();
    if (!COTATION_SUBJECTS[subject]) return;
    const inputs = document.querySelectorAll(`input[data-student-id="${sid}"][data-subject="${subject}"]`);
    let total = 0;
    inputs.forEach(inp => { const v = parseFloat(inp.value); if (!isNaN(v)) total += v; });
    const cell = document.getElementById(`cot-total-${sid}`);
    if (!cell) return;
    const over = total > typeMax;
    cell.textContent = total || '—';
    cell.style.color = over ? '#b91c1c' : '';
    cell.style.background = over ? '#fef2f2' : '';
    if (over) toast(`⚠️ Total dépasse /${typeMax} pour ${cotationState.type}`, 'warn');
  }

  function onCotInputKeydown(e, input) {
    if (e.key !== 'Tab') return;
    const col = Number(input.dataset.col || 0);
    const row = input.closest('tr');
    const target = e.shiftKey ? row?.previousElementSibling : row?.nextElementSibling;
    const next = target?.querySelector(`input[data-col="${col}"]`);
    if (next) { e.preventDefault(); next.focus(); next.select(); }
  }

  function openSubBranchPopover(th, subject, subBranch, idx) {
    document.querySelectorAll('.cot-popover').forEach(p => p.remove());
    const sbKey = normalizeSubjectKey(subBranch);
    const currentMax = getCotationSubBranchMax(subject, subBranch);
    const typeMax = getCotationSubjectTotal(subject);
    const usedBudget = (Object.keys(cotationState.exerciseConfig?.[subject] || {})
      .map(k => Number(cotationState.exerciseConfig[subject][k] || 0))
      .reduce((a, b) => a + b, 0));
    const remaining = typeMax - usedBudget + currentMax;
    const pop = document.createElement('div');
    pop.className = 'cot-popover';
    pop.innerHTML = `
      <div style="font-weight:800;font-size:.82rem;margin-bottom:6px;">${subBranch}</div>
      <label style="font-size:.75rem;">Max points (1–10):</label>
      <input type="number" id="cotPopMax" min="1" max="10" value="${currentMax}" class="f-input" style="width:70px;margin:4px 0 6px;">
      <div style="font-size:.72rem;color:var(--txt-lt);">Budget restant: <strong id="cotPopBudget">${remaining}</strong> pts</div>
      <div style="display:flex;gap:6px;margin-top:8px;">
        <button class="btn btn-blue" style="font-size:.72rem;padding:4px 10px;" onclick="applySubBranchMax('${subject.replace(/'/g,"\\'")}','${subBranch.replace(/'/g,"\\'")}','${sbKey}')">Appliquer</button>
        <button class="btn btn-ghost" style="font-size:.72rem;padding:4px 10px;" onclick="document.querySelectorAll('.cot-popover').forEach(p=>p.remove())">Annuler</button>
      </div>`;
    th.style.position = 'relative';
    th.appendChild(pop);
    pop.querySelector('#cotPopMax').addEventListener('input', function() {
      const newMax = Math.min(10, Math.max(1, parseInt(this.value) || 1));
      const el = document.getElementById('cotPopBudget');
      if (el) el.textContent = typeMax - usedBudget + currentMax - newMax;
    });
    setTimeout(() => {
      document.addEventListener('click', function handler(e) {
        if (!pop.contains(e.target) && e.target !== th) { pop.remove(); document.removeEventListener('click', handler); }
      });
    }, 100);
  }

  function applySubBranchMax(subject, subBranch, sbKey) {
    const val = parseInt(document.getElementById('cotPopMax')?.value || 1);
    const typeMax = getCotationSubjectTotal(subject);
    const max = Math.min(typeMax, Math.max(1, val));
    if (!cotationState.exerciseConfig[subject]) cotationState.exerciseConfig[subject] = {};
    cotationState.exerciseConfig[subject][sbKey] = max;
    document.querySelectorAll('.cot-popover').forEach(p => p.remove());
    loadAndRenderCotationTable();
  }

  async function loadCotationData(subject, month, type, className) {
    if (!month || !className) return null;
    const path = `cotations/${normalizeSubjectKey(className)}_${normalizeSubjectKey(subject)}_${month}_${type}`;
    try {
      const snap = await db.ref(path).once('value');
      return snap.exists() ? snap.val() : null;
    } catch (e) { return null; }
  }

  async function saveCotationEntry(studentId, subBranch, score, subject, month, type, className) {
    if (!month || !className) return;
    const path = `cotations/${normalizeSubjectKey(className)}_${normalizeSubjectKey(subject)}_${month}_${type}`;
    await db.ref(`${path}/entries/${studentId}/${normalizeSubjectKey(subBranch)}`).set({ score: Number(score), savedAt: Date.now(), savedBy: currentTeacher?.uid || '' });
  }

  async function saveFullCotation() {
    const { subject, month, type, className } = cotationState;
    if (!month || !className) { toast('Classe ou mois manquant', 'warn'); return; }
    const entries = {};
    document.querySelectorAll('#cotationTable input[data-student-id]').forEach(inp => {
      const sid = inp.dataset.studentId;
      const sbKey = inp.dataset.sub;
      const val = inp.value.trim();
      if (val !== '') {
        if (!entries[sid]) entries[sid] = {};
        entries[sid][sbKey] = { score: Number(val), savedAt: Date.now() };
      }
    });
    const path = `cotations/${normalizeSubjectKey(className)}_${normalizeSubjectKey(subject)}_${month}_${type}`;
    await db.ref(path).set({
      teacherId: getCurrentTeacherUid(),
      teacherName: currentTeacher?.name || 'Enseignant',
      branch: getCurrentTeacherBranchNormalized(),
      class: className, subject, month, type,
      maxScore: getCotationTypeMax(),
      exerciseConfig: cotationState.exerciseConfig[subject] || {},
      entries, createdAt: Date.now(), updatedAt: Date.now()
    });
    toast('✅ Fiche sauvegardée avec succès', 'ok');
  }

  async function initCotationPage() {
    await loadTermConfiguration();
    ensureCotationPage();

    const el_teacher = document.getElementById('cotTeacherName');
    if (el_teacher) el_teacher.value = currentTeacher?.name || currentTeacher?.displayName || '';

    const classes = getCurrentTeacherClassesList();
    const className = classes[0] || '';
    cotationState.className = className;
    const el_class = document.getElementById('cotClassDisplay');
    if (el_class) el_class.value = className;

    // Set trimestre selector — defaults to global currentTerm on first load, then user-controlled
    const initialTrimestre = ['1','2','3','BN'].includes(`${currentTerm}`) ? `${currentTerm}` : '1';
    if (!cotationState.trimestre || cotationState.trimestre === '1') cotationState.trimestre = initialTrimestre;
    const el_tri = document.getElementById('cotTrimestre');
    if (el_tri) el_tri.value = cotationState.trimestre;

    const defaultMonth = getCotTrimestreStartMonth();
    cotationState.month = defaultMonth;
    cotationState.period = 1;
    const el_month = document.getElementById('cotMonth');
    if (el_month) el_month.value = defaultMonth;

    if (!cotationState.subject || !COTATION_SUBJECTS[cotationState.subject]) {
      cotationState.subject = Object.keys(COTATION_SUBJECTS)[0];
    }
    const el_subj = document.getElementById('cotSubject');
    if (el_subj) el_subj.value = cotationState.subject;

    renderCotationPeriodTabs();
    updateCotPeriodBadge();

    if (!allStudents?.length) {
      const snap = await db.ref('students').once('value');
      const loaded = [];
      if (snap.exists()) snap.forEach(c => loaded.push({ _id: c.key, id: c.key, ...c.val() }));
      allStudents = currentTeacher ? await getAccessibleStudents(loaded) : loaded;
    }
    await loadAndRenderCotationTable();
  }

  async function generateCotationPDF() {
    if (typeof html2pdf === 'undefined') { toast('Export PDF indisponible (html2pdf manquant)', 'err'); return; }
    const { subject, month, type, className } = cotationState;
    const typeMax = getCotationTypeMax();
    const subjectLabel = subject === 'all' ? 'Toutes matières' : (COTATION_SUBJECTS[subject]?.label || subject);
    const teacherName = currentTeacher?.name || 'Enseignant';
    const overlay = document.createElement('div');
    overlay.id = 'cotPdfOverlay';
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:9999;';
    overlay.innerHTML = '<div style="background:#fff;border-radius:12px;padding:32px;text-align:center;font-size:1rem;font-weight:700;"><i class="fas fa-spinner fa-spin" style="font-size:2rem;color:#1a5ca8;display:block;margin-bottom:12px;"></i>⏳ Génération du PDF en cours...</div>';
    document.body.appendChild(overlay);
    try {
      const table = document.getElementById('cotationTable');
      const print = document.getElementById('cotationPrintArea');
      const exportTable = table.cloneNode(true);
      exportTable.removeAttribute('style');
      exportTable.style.cssText = 'width:100%;min-width:0;max-width:100%;table-layout:fixed;border-collapse:collapse;';
      if (subject === 'all') {
        const colgroup = document.createElement('colgroup');
        [4, 15, 5, ...Array(20).fill(3.2), 5, 7].forEach(width => {
          const col = document.createElement('col'); col.style.width = width + '%'; colgroup.appendChild(col);
        });
        exportTable.insertBefore(colgroup, exportTable.firstChild);
      }
      exportTable.querySelectorAll('input[data-student-id]').forEach(input => {
        const value = (input.value || '').trim();
        const cellValue = document.createElement('span');
        cellValue.textContent = value;
        cellValue.style.cssText = 'display:inline-block;box-sizing:border-box;width:100%;min-height:5mm;padding:1px 2px;border:1px solid #cbd5e1;border-radius:3px;font-size:inherit;';
        input.replaceWith(cellValue);
      });
      print.style.display = 'block';
      const now = new Date();
      const dateStr = now.toLocaleDateString('fr-FR');
      const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const tab = getCotationPeriodTabs().find(t => t.period === cotationState.period);
      const periodLabel = tab ? `${tab.label} — ${tab.monthLabel}` : getCotMonthLabel(month);
      print.innerHTML = `<style>
        .cot-pdf { font-family:Nunito,sans-serif;background:#fff;padding:2mm;font-size:7pt;color:#1a1a1a;box-sizing:border-box;width:${subject === 'all' ? '291mm' : '204mm'};max-width:100%;overflow:hidden; }
        .cot-pdf table { width:100%!important;max-width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse;font-size:6.5pt; }
        .cot-pdf th,.cot-pdf td { border:1px solid #cbd5e1;padding:1px 2px;text-align:center;overflow-wrap:anywhere;word-break:break-word; }
        .cot-pdf th { background:#0f3d72;color:#fff; }
        .cot-pdf-all table th:nth-child(1),.cot-pdf-all table td:nth-child(1) { width:4%; }
        .cot-pdf-all table th:nth-child(2),.cot-pdf-all table td:nth-child(2) { width:15%;text-align:left; }
        .cot-pdf-all table th:nth-child(3),.cot-pdf-all table td:nth-child(3) { width:5%; }
        .cot-pdf-all table th:nth-child(n+4):nth-child(-n+23),.cot-pdf-all table td:nth-child(n+4):nth-child(-n+23) { width:3.2%;font-size:5pt;padding:1px; }
        .cot-pdf-all table th:nth-child(24),.cot-pdf-all table td:nth-child(24) { width:5%; }
        .cot-pdf-all table th:nth-child(25),.cot-pdf-all table td:nth-child(25) { width:7%; }
        .cot-pdf-all table tr { page-break-inside:avoid;break-inside:avoid; }
        .cot-pdf-all .info-grid { grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;font-size:6.5pt;margin-bottom:2mm; }
        .cot-pdf-all .info-cell { padding:2px 4px;min-width:0;overflow-wrap:anywhere; }
        .cot-pdf-all .info-cell strong { font-size:6pt; }
        .cot-pdf-single table th,.cot-pdf-single table td { font-size:7pt;padding:2px 3px; }
        .cot-pdf th.sub { background:#1a5ca8; }
        .cot-pdf tr:nth-child(even) td { background:#f0f4f9; }
        .cot-pdf .avg-row td { background:#e2e8f0!important;font-style:italic;font-weight:700; }
        .cot-pdf-footer { display:flex;justify-content:space-between;font-size:7pt;margin-top:6mm;border-top:1px solid #cbd5e1;padding-top:3mm;color:#475569; }
        .info-grid { display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:4mm;font-size:8pt; }
        .info-cell { border:1px solid #cbd5e1;padding:3px 6px; }
        .info-cell strong { color:#0f3d72;display:block;font-size:.65rem; }
      </style>
      <div class="cot-pdf ${subject === 'all' ? 'cot-pdf-all' : 'cot-pdf-single'}">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #0f3d72;padding-bottom:5px;margin-bottom:5px;">
          <img src="asset/img/logo_eden.png" alt="logo" style="height:50px;">
          <div style="text-align:center;flex:1;">
            <div style="font-family:'Playfair Display',serif;font-weight:700;font-size:15pt;color:#0f3d72;">EDEN FAMILY SCHOOL</div>
            <div style="font-style:italic;font-size:9pt;color:#1a5ca8;">Learning by doing</div>
          </div>
          <div style="text-align:right;font-weight:800;font-size:13pt;color:#0f3d72;">FICHE DE COTATION<br><span style="font-size:9pt;font-weight:400;">${periodLabel}</span></div>
        </div>
        <div class="info-grid">
          <div class="info-cell"><strong>NOM:</strong>${teacherName}</div>
          <div class="info-cell"><strong>ÉCOLE:</strong>Eden Family School</div>
          <div class="info-cell"><strong>DATE:</strong>${getCotMonthLabel(month)}</div>
          <div class="info-cell"><strong>CLASSE:</strong>${className}</div>
          <div class="info-cell"><strong>MATIÈRE:</strong>${subjectLabel}</div>
          <div class="info-cell"><strong>TYPE:</strong>${type === 'TJ' ? 'Travaux Journal /50' : 'Examen /${getCotationTypeMax()}'}</div>
          <div class="info-cell"><strong>PÉRIODE:</strong>${periodLabel}</div>
          <div class="info-cell"><strong>ANNÉE:</strong>${academicYear || '2025-2026'}</div>
        </div>
        ${exportTable.outerHTML}
        <div class="cot-pdf-footer">
          <span>Eden Family School — Kigali, Rwanda</span>
          <span>Fiche générée le ${dateStr} à ${timeStr}</span>
          <span>Fiche de cotation officielle</span>
        </div>
      </div>`;
      await html2pdf().set({
        margin: subject === 'all' ? [3, 3, 8, 3] : [8, 6, 10, 6],
        pagebreak: { mode: ['css', 'legacy'], avoid: ['tr'] },
        filename: `Cotation_${normalizeSubjectKey(subject)}_${month}_${normalizeSubjectKey(className)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: subject === 'all' ? 'landscape' : 'portrait' }
      }).from(print).save();
    } finally {
      document.getElementById('cotationPrintArea').style.display = 'none';
      document.getElementById('cotPdfOverlay')?.remove();
    }
  }

  function openFichePreparation() {
    document.querySelectorAll('#fichePrepModal').forEach(m => m.remove());
    const modal = document.createElement('div');
    modal.id = 'fichePrepModal';
    modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,.6);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:9998;';
    const features = ['Objectifs pédagogiques par matière','Plan de leçon structuré (Introduction / Développement / Conclusion)','Matériaux et ressources nécessaires','Évaluation formative intégrée','Export PDF officiel Eden School'];
    modal.innerHTML = `
      <div style="background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.25);max-width:480px;width:94%;padding:32px 28px;position:relative;animation:cotSlideUp .3s ease;text-align:center;">
        <button onclick="document.getElementById('fichePrepModal').remove()" style="position:absolute;top:12px;right:14px;background:none;border:none;font-size:1.3rem;cursor:pointer;color:#94a3b8;">✕</button>
        <div class="prep-pulse" style="font-size:4.5rem;margin-bottom:12px;">🚧</div>
        <div style="font-family:'Playfair Display',serif;font-weight:700;font-size:1.3rem;color:#0f3d72;margin-bottom:8px;">Fonctionnalité en cours de développement</div>
        <div style="color:#64748b;font-size:.88rem;margin-bottom:20px;">La Fiche de Préparation de Leçon sera disponible dans une prochaine mise à jour.</div>
        <ul style="list-style:none;padding:0;margin:0 0 24px;text-align:left;">
          ${features.map(f => `<li style="padding:6px 0;color:#94a3b8;font-size:.84rem;border-bottom:1px solid #f1f5f9;">🔒 ${f}</li>`).join('')}
        </ul>
        <div style="display:flex;gap:10px;justify-content:center;">
          <button class="btn btn-blue" onclick="document.getElementById('fichePrepModal').remove();navTo('dashboard')"><i class="fas fa-home"></i> Tableau de bord</button>
          <button class="btn btn-ghost" onclick="document.getElementById('fichePrepModal').remove()">✕ Fermer</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }

  const _initBulletinFormOriginal = initBulletinForm;
  initBulletinForm = async function() {
    await loadTermConfiguration();
    applyTermConfigInUI();
    if (typeof _initBulletinFormOriginal === 'function') {
      await _initBulletinFormOriginal();
    }
    applyTermConfigInUI();
    ensureTermConfigCard();
  };

  const _loadBulletinHistoryOriginal = loadBulletinHistory;
  loadBulletinHistory = async function() {
    await loadTermConfiguration();
    applyTermConfigInUI();
    return _loadBulletinHistoryOriginal();
  };

  const _navToOriginal = navTo;
  navTo = function(pageId) {
    _navToOriginal(pageId);
    if (pageId === 'cotation') initCotationPage();
  };

/* ===== COTATION / BULLETIN REPAIR : TESTS PAR TRIMESTRE ===== */
const COTATION_SUBJECT_MAX = {
  "Pre-mathématique": 100, "Français": 100,
  "Étude du milieu": 100, "Français langage": 100,
  "Art& Culture": 100, "Activité Physique et Motrice": 100, "Application": 100
};
cotationState.assessmentId = cotationState.assessmentId || "test_1";
cotationState.assessments = cotationState.assessments || [];

function getCotationSubjectSchoolMax(subject) { return Number(COTATION_SUBJECT_MAX[subject] || 100); }
function getCotationTypeMax() { return cotationState.type === "EX" ? getCotationSubjectSchoolMax(cotationState.subject) : 100; }
function getCotationSubjectTotal(subject) { return cotationState.type === "EX" ? getCotationSubjectSchoolMax(subject) : 100; }
function getCotationSubBranchMax(subject, subBranch) {
  if (!subject || !subBranch) return 0;
  const key = normalizeSubjectKey(subBranch);
  if (key === "bricolage_et_construction") return 10;
  const custom = cotationState.exerciseConfig && cotationState.exerciseConfig[subject] && cotationState.exerciseConfig[subject][key];
  if (custom !== undefined && custom !== null && custom !== "") return Number(custom);
  return Number((getCotationSubjectTotal(subject) / (COTATION_SUBJECTS[subject].subBranches.length || 1)).toFixed(2));
}
function getCotationV2BasePath(cls, subject, tri, type) {
  const branch = currentTeacher && (currentTeacher.branch || currentTeacher.schoolBranch) || getCurrentTeacherBranchNormalized() || "default";
  return "cotations/" + normalizeSubjectKey(branch) + "_" + normalizeSubjectKey(cls) + "_" + normalizeSubjectKey(subject) + "_" + normalizeSubjectKey(academicYear || "2026-2027") + "_T" + tri + "_" + type;
}

/* Application du bulletin : moyenne automatique de tous les tests TJ et de l'examen,
   ramenée sur 100. Chaque matière pèse le même poids, même si elle a plusieurs tests. */
async function calculateApplicationAverageFromCotation(studentId, className, trimester, branchName, schoolYear) {
  if (!studentId || !className || !trimester || !db) return null;
  const branch = branchName || (currentTeacher && (currentTeacher.branch || currentTeacher.schoolBranch)) || getCurrentTeacherBranchNormalized() || "default";
  const year = schoolYear || academicYear || "2026-2027";
  const subjects = Object.entries(COTATION_SUBJECTS || {}).filter(([name]) => normalizeSubjectKey(name) !== "application");
  const subjectAverages = await Promise.all(subjects.map(async ([subject, config]) => {
    const subBranches = config.subBranches || [];
    const assessments = await Promise.all(["TJ", "EX"].map(async type => {
      const path = "cotations/" + normalizeSubjectKey(branch) + "_" + normalizeSubjectKey(className) + "_" +
        normalizeSubjectKey(subject) + "_" + normalizeSubjectKey(year) + "_T" + trimester + "_" + type;
      let records = {};
      try {
        const snap = await db.ref(path).once("value");
        records = snap.val() || {};
      } catch (error) {
        console.warn("Lecture cotation impossible pour " + subject + " / " + type, error);
        return [];
      }
      return Object.values(records).filter(record => record && typeof record === "object" && record.entries)
        .map(record => {
          const studentEntries = record.entries[studentId] || {};
          const configMax = record.exerciseConfig || {};
          let earned = 0, possible = 0;
          subBranches.forEach(sub => {
            const key = normalizeSubjectKey(sub);
            const entry = studentEntries[key];
            if (!entry || entry.score === undefined || entry.score === null || entry.score === "") return;
            const max = key === "bricolage_et_construction" ? 10 : Number(configMax[key] || (100 / Math.max(1, subBranches.length)));
            const score = Number(entry.score);
            if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return;
            earned += Math.max(0, Math.min(score, max));
            possible += max;
          });
          return possible > 0 ? (earned / possible) * 100 : null;
        }).filter(value => value !== null);
    }));
    const scores = assessments.flat();
    return scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null;
  }));
  const valid = subjectAverages.filter(value => value !== null && Number.isFinite(value));
  return valid.length ? Number((valid.reduce((sum, value) => sum + value, 0) / valid.length).toFixed(2)) : null;
}

function getCotationV2AssessmentPath(cls, subject, tri, type, id) {
  return getCotationV2BasePath(cls, subject, tri, type) + "/" + id;
}
function getCotationCurrentAssessment() {
  const list = cotationState.assessments || [];
  return list.find(a => a.id === cotationState.assessmentId) || list[0] ||
    { id: cotationState.type === "EX" ? "exam" : "test_1", label: cotationState.type === "EX" ? "Examen du trimestre" : "Test 1" };
}

/* Keep the existing page, but replace the old Période tabs with test management. */
const _ensureCotationPageTestsOriginal = ensureCotationPage;
ensureCotationPage = function() {
  _ensureCotationPageTestsOriginal();
  const page = document.getElementById("page-cotation");
  if (!page) return;
  const oldPeriod = page.querySelector("#cotPeriodTabs");
  if (oldPeriod && oldPeriod.parentElement) {
    oldPeriod.parentElement.innerHTML =
      '<div style="min-width:210px;flex:1"><label class="f-label" id="cotAssessmentLabel">Tests du trimestre</label>' +
      '<select class="f-input" id="cotAssessmentSelect" onchange="onCotAssessmentChange()"></select></div>' +
      '<div style="display:flex;gap:6px;align-items:center;">' +
      '<button class="btn btn-blue" id="cotAddTestBtn" onclick="cotAddTest()"><i class="fas fa-plus"></i> Ajouter un test</button>' +
      '<button class="btn btn-ghost" id="cotRemoveTestBtn" onclick="cotRemoveTest()" title="Supprimer le test sélectionné"><i class="fas fa-minus"></i></button></div>';
  }
  const badge = page.querySelector("#cotPeriodBadge");
  if (badge) badge.remove();
  const subject = page.querySelector("#cotSubject");
  if (subject && !page.querySelector("#cotSubjectMaxInfo")) {
    const info = document.createElement("small");
    info.id = "cotSubjectMaxInfo";
    info.style.cssText = "display:block;color:#0f3d72;font-weight:800;margin-top:4px;";
    info.textContent = "Barème officiel de la matière";
    subject.insertAdjacentElement("afterend", info);
  }
};

function getCotationPeriodTabs() {
  const a = getCotationCurrentAssessment();
  return [{ period: 1, month: cotationState.month, label: a.label, monthLabel: getCotMonthLabel(cotationState.month) }];
}
function renderCotationPeriodTabs() {
  const a = getCotationCurrentAssessment();
  return [{ period: 1, month: cotationState.month, label: a.label, monthLabel: getCotMonthLabel(cotationState.month) }];
}
function updateCotPeriodBadge() {}
function cotTabClick() {}

async function loadLegacyCotationRecords(cls, subject, tri, type) {
  try {
    const snap = await db.ref("cotations").once("value");
    if (!snap.exists()) return [];
    const ys = String(academicYear || "2026-2027").split("-");
    const y1 = Number(ys[0]) || 2026, y2 = Number(ys[1]) || y1 + 1;
    const months = tri === "1" ? [y1+"-09",y1+"-10",y1+"-11"] :
      tri === "2" ? [y2+"-01",y2+"-02",y2+"-03"] : [y2+"-04",y2+"-05",y2+"-06"];
    const wantedClass = normalizeClassWithoutBranchSuffix(cls);
    const wantedSubject = normalizeSubjectKey(subject);
    const prefix = normalizeSubjectKey(cls) + "_" + normalizeSubjectKey(subject) + "_";
    const suffix = "_" + type;
    const out = [];
    snap.forEach(child => {
      const d = child.val() || {}, key = child.key || "";
      const keyMatch = key.startsWith(prefix) && key.endsWith(suffix);
      const month = d.month || (keyMatch ? key.slice(prefix.length, key.length - suffix.length) : "");
      const classMatch = d.class || d.className
        ? normalizeClassWithoutBranchSuffix(d.class || d.className) === wantedClass : keyMatch;
      const subjectMatch = d.subject ? normalizeSubjectKey(d.subject) === wantedSubject : keyMatch;
      const typeMatch = d.type ? String(d.type).toUpperCase() === type : keyMatch;
      if (!classMatch || !subjectMatch || !typeMatch || !months.includes(String(month))) return;
      if (d.teacherId && currentTeacher && currentTeacher.uid && d.teacherId !== currentTeacher.uid) return;
      if (d.branch && currentTeacher && currentTeacher.branch && !areBranchesCompatible(d.branch, currentTeacher.branch)) return;
      if (d.entries) out.push(Object.assign({ id: child.key, legacy: true }, d, { month: month, type: type }));
    });
    return out.sort((a,b) => String(a.month || "").localeCompare(String(b.month || "")));
  } catch (e) { console.warn("Anciennes cotations non accessibles", e); return []; }
}

async function migrateLegacyCotationForActiveAssessment() {
  if (!cotationState.className || cotationState.subject === "all" || cotationState.trimestre === "BN") return;
  const base = getCotationV2BasePath(cotationState.className, cotationState.subject, cotationState.trimestre, cotationState.type);
  const existing = await db.ref(base).once("value");
  if (existing.exists() && Object.keys(existing.val() || {}).length) return;
  const legacy = await loadLegacyCotationRecords(cotationState.className, cotationState.subject, cotationState.trimestre, cotationState.type);
  if (!legacy.length) return;
  if (cotationState.type === "TJ") {
    for (let i = 0; i < legacy.length; i++) {
      const item = legacy[i];
      const id = "test_legacy_" + String(item.month || i).replace(/[^0-9]/g, "");
      await db.ref(base + "/" + id).set({
        label: "Test importé — " + getCotMonthLabel(item.month), month: item.month,
        entries: item.entries || {}, exerciseConfig: item.exerciseConfig || {},
        class: cotationState.className, subject: cotationState.subject, trimester: cotationState.trimestre,
        type: "TJ", teacherId: item.teacherId || getCurrentTeacherUid(),
        branch: item.branch || getCurrentTeacherBranchNormalized(), importedFromLegacy: true, updatedAt: Date.now()
      });
    }
  } else {
    const item = legacy[legacy.length - 1];
    await db.ref(base + "/exam").set({
      label: "Examen unique du trimestre", month: item.month, entries: item.entries || {},
      exerciseConfig: item.exerciseConfig || {}, class: cotationState.className,
      subject: cotationState.subject, trimester: cotationState.trimestre, type: "EX",
      teacherId: item.teacherId || getCurrentTeacherUid(), branch: item.branch || getCurrentTeacherBranchNormalized(),
      importedFromLegacy: true, updatedAt: Date.now()
    });
  }
}

async function loadCotationAssessments() {
  const select = document.getElementById("cotAssessmentSelect");
  if (!select) return;
  const add = document.getElementById("cotAddTestBtn");
  const remove = document.getElementById("cotRemoveTestBtn");
  const label = document.getElementById("cotAssessmentLabel");
  if (cotationState.type === "EX") {
    await migrateLegacyCotationForActiveAssessment();
    cotationState.assessments = [{ id: "exam", label: "Examen unique du trimestre" }];
    cotationState.assessmentId = "exam";
    if (label) label.textContent = "Examen (un seul par trimestre)";
    if (add) add.style.display = "none";
    if (remove) remove.style.display = "none";
  } else {
    if (label) label.textContent = "Tests du trimestre";
    if (add) add.style.display = "";
    if (remove) remove.style.display = "";
    await migrateLegacyCotationForActiveAssessment();
    let records = {};
    if (cotationState.subject !== "all" && cotationState.trimestre !== "BN") {
      const snap = await db.ref(getCotationV2BasePath(cotationState.className, cotationState.subject, cotationState.trimestre, "TJ")).once("value");
      records = snap.val() || {};
    }
    const tests = Object.keys(records).map(id => ({
      id: id, label: records[id].label || ("Test " + id.replace(/^test_/, "")), month: records[id].month || ""
    })).sort((a,b) => a.label.localeCompare(b.label, "fr", { numeric: true }));
    cotationState.assessments = tests.length ? tests : [{ id: "test_1", label: "Test 1" }];
    if (!cotationState.assessments.some(a => a.id === cotationState.assessmentId)) cotationState.assessmentId = cotationState.assessments[0].id;
  }
  select.innerHTML = cotationState.assessments.map(a => '<option value="' + a.id + '">' + a.label + '</option>').join("");
  select.value = cotationState.assessmentId;
  renderCotationAssessmentControls();
}

function renderCotationAssessmentControls() {
  const info = document.getElementById("cotSubjectMaxInfo");
  if (info) info.textContent = "Barème officiel : /" + getCotationSubjectSchoolMax(cotationState.subject) +
    " • Chaque test TJ est noté sur /100 • La moyenne est convertie au barème propre à la matière • Un seul examen par trimestre";
  const tj = document.getElementById("cotTypeTJ"), ex = document.getElementById("cotTypeEX");
  if (tj) { tj.classList.toggle("active", cotationState.type === "TJ"); tj.textContent = "📝 TESTS /100"; }
  if (ex) { ex.classList.toggle("active", cotationState.type === "EX"); ex.textContent = "📋 EXAMEN /" + getCotationSubjectSchoolMax(cotationState.subject); }
}

async function cotAddTest() {
  if (cotationState.type !== "TJ") return;
  const number = (cotationState.assessments || []).length + 1;
  const label = prompt("Nom du nouveau test :", "Test " + number);
  if (!label || !label.trim()) return;
  const id = "test_" + Date.now();
  const path = getCotationV2AssessmentPath(cotationState.className, cotationState.subject, cotationState.trimestre, "TJ", id);
  await db.ref(path).set({
    label: label.trim(), entries: {}, exerciseConfig: cotationState.exerciseConfig[cotationState.subject] || {},
    class: cotationState.className, subject: cotationState.subject, trimester: cotationState.trimestre,
    type: "TJ", month: cotationState.month, teacherId: getCurrentTeacherUid(),
    teacherName: currentTeacher && currentTeacher.name || "", branch: getCurrentTeacherBranchNormalized(), createdAt: Date.now()
  });
  cotationState.assessmentId = id;
  await loadCotationAssessments();
  await loadAndRenderCotationTable();
  toast(label.trim() + " ajouté.", "ok");
}
async function cotRemoveTest() {
  const list = cotationState.assessments || [];
  if (cotationState.type !== "TJ" || list.length <= 1) { toast("Conservez au moins un test.", "warn"); return; }
  const active = getCotationCurrentAssessment();
  if (!confirm("Supprimer « " + active.label + " » et tous ses points ?")) return;
  await db.ref(getCotationV2AssessmentPath(cotationState.className, cotationState.subject, cotationState.trimestre, "TJ", active.id)).remove();
  cotationState.assessmentId = list.find(a => a.id !== active.id).id;
  await loadCotationAssessments();
  await loadAndRenderCotationTable();
  toast("Test supprimé.", "ok");
}
async function onCotAssessmentChange() {
  cotationState.assessmentId = document.getElementById("cotAssessmentSelect").value;
  await loadAndRenderCotationTable();
}
async function onCotTypeToggle(type) {
  cotationState.type = type === "EX" ? "EX" : "TJ";
  cotationState.assessmentId = cotationState.type === "EX" ? "exam" : "test_1";
  await loadCotationAssessments();
  await loadAndRenderCotationTable();
}
async function onCotSubjectChange() {
  cotationState.subject = document.getElementById("cotSubject").value;
  cotationState.assessmentId = cotationState.type === "EX" ? "exam" : "test_1";
  await loadCotationAssessments();
  await loadAndRenderCotationTable();
}
async function onCotTrimestreChange() {
  cotationState.trimestre = document.getElementById("cotTrimestre").value;
  cotationState.month = getCotTrimestreStartMonth();
  const month = document.getElementById("cotMonth");
  if (month) month.value = cotationState.month;
  cotationState.assessmentId = cotationState.type === "EX" ? "exam" : "test_1";
  await loadCotationAssessments();
  await loadAndRenderCotationTable();
}
async function onCotMonthChange() {
  cotationState.month = document.getElementById("cotMonth").value;
  await loadAndRenderCotationTable();
}

async function loadCotationData(subject, month, type, className) {
  if (!className || !subject || subject === "all" || cotationState.trimestre === "BN") return null;
  const id = type === "EX" ? "exam" : (cotationState.assessmentId || "test_1");
  const snap = await db.ref(getCotationV2AssessmentPath(className, subject, cotationState.trimestre, type, id)).once("value");
  const data = snap.val();
  if (data && data.exerciseConfig) cotationState.exerciseConfig[subject] = data.exerciseConfig;
  return data || null;
}
async function saveCotationEntry(studentId, subBranch, score, subject, month, type, className) {
  if (!className || !subject || subject === "all") return;
  const id = type === "EX" ? "exam" : (cotationState.assessmentId || "test_1");
  const path = getCotationV2AssessmentPath(className, subject, cotationState.trimestre, type, id);
  await db.ref(path).update({
    label: getCotationCurrentAssessment().label, class: className, subject: subject,
    trimester: cotationState.trimestre, type: type, month: month || cotationState.month,
    teacherId: getCurrentTeacherUid(), teacherName: currentTeacher && currentTeacher.name || "",
    branch: getCurrentTeacherBranchNormalized(), maxScore: getCotationTypeMax(),
    subjectMaxScore: getCotationSubjectSchoolMax(subject), updatedAt: Date.now()
  });
  const entryPath = path + "/entries/" + studentId + "/" + subBranch;
  if (score === "" || score === null || score === undefined) await db.ref(entryPath).remove();
  else await db.ref(entryPath).set({ score: Number(score), savedAt: Date.now(), savedBy: getCurrentTeacherUid() });
}
async function saveFullCotation() {
  const s = cotationState;
  if (!s.month || !s.className || !s.subject || s.subject === "all") { toast("Classe, mois ou matière manquant.", "warn"); return; }
  const id = s.type === "EX" ? "exam" : (s.assessmentId || "test_1");
  const entries = {};
  document.querySelectorAll("#cotationTable input[data-student-id]").forEach(inp => {
    const sid = inp.dataset.studentId, key = inp.dataset.sub, value = inp.value.trim();
    if (value !== "") {
      if (!entries[sid]) entries[sid] = {};
      entries[sid][key] = { score: Number(value), savedAt: Date.now() };
    }
  });
  await db.ref(getCotationV2AssessmentPath(s.className, s.subject, s.trimestre, s.type, id)).update({
    label: getCotationCurrentAssessment().label, teacherId: getCurrentTeacherUid(),
    teacherName: currentTeacher && currentTeacher.name || "", branch: getCurrentTeacherBranchNormalized(),
    class: s.className, subject: s.subject, month: s.month, trimester: s.trimestre, type: s.type,
    maxScore: getCotationTypeMax(), subjectMaxScore: getCotationSubjectSchoolMax(s.subject),
    exerciseConfig: s.exerciseConfig[s.subject] || {}, entries: entries, updatedAt: Date.now()
  });
  toast("Fiche de cotation sauvegardée.", "ok");
}
async function loadAndRenderCotationTable() {
  const s = cotationState;
  const data = await loadCotationData(s.subject, s.month, s.type, s.className);
  const teacherStudents = currentTeacher ? (allStudents || []).filter(st => isStudentMatch(st, currentTeacher)) : (allStudents || []);
  const students = s.className ? teacherStudents.filter(st => areClassesCompatible(st.classes || st.classe || st.class || "", [s.className])) : teacherStudents;
  if (s.subject === "all") renderAllSubjectsTable(students, data);
  else renderCotationSubjectTable(s.subject, students, data);
  await populateCotQuickSelects();
}
function onCotInputChange(input) {
  const sid = input.dataset.studentId, sub = input.dataset.sub, subject = input.dataset.subject;
  const max = getCotationSubBranchMax(subject, sub);
  let score = input.value.trim() === "" ? "" : Number(input.value);
  if (score !== "" && (!Number.isFinite(score) || score < 0)) score = 0;
  if (score !== "" && score > max) { score = max; input.value = String(max); toast("Maximum : " + max + " points.", "warn"); }
  input.className = "cot-score-input" + (score !== "" ? " " + getCotInputColor(score, max) : "");
  updateCotRowTotal(sid, subject);
  if (_cotSaveTimer) clearTimeout(_cotSaveTimer);
  _cotSaveTimer = setTimeout(async () => {
    try {
      await saveCotationEntry(sid, sub, score, subject, cotationState.month, cotationState.type, cotationState.className);
    } catch (e) { console.error(e); toast("Échec de sauvegarde des points.", "err"); }
  }, 650);
}
function openSubBranchPopover(th, subject, subBranch) {
  document.querySelectorAll(".cot-popover").forEach(p => p.remove());
  const key = normalizeSubjectKey(subBranch), total = getCotationSubjectTotal(subject);
  const current = getCotationSubBranchMax(subject, subBranch);
  const usedOther = Object.entries(cotationState.exerciseConfig[subject] || {})
    .filter(pair => pair[0] !== key).reduce((sum,pair) => sum + Number(pair[1] || 0), 0);
  const remaining = Math.max(0, total - usedOther);
  const pop = document.createElement("div");
  pop.className = "cot-popover";
  pop.innerHTML = '<strong>' + subBranch + '</strong><br><label>Maximum de points :</label>' +
    '<input type="number" id="cotPopMax" min="0.1" max="' + remaining + '" step="0.1" value="' + current + '" class="f-input" style="width:90px;margin:5px 0;">' +
    '<div style="font-size:.7rem">Disponible : ' + remaining + ' points</div>' +
    '<button class="btn btn-blue" onclick="applySubBranchMax(\'' + subject + '\',\'' + subBranch + '\',\'' + key + '\')">Appliquer</button>';
  th.appendChild(pop);
}
function applySubBranchMax(subject, subBranch, key) {
  const value = Number(document.getElementById("cotPopMax").value), total = getCotationSubjectTotal(subject);
  const usedOther = Object.entries(cotationState.exerciseConfig[subject] || {})
    .filter(pair => pair[0] !== key).reduce((sum,pair) => sum + Number(pair[1] || 0), 0);
  if (!Number.isFinite(value) || value <= 0 || value + usedOther > total + 0.001) {
    toast("Le total des sous-branches ne peut pas dépasser /" + total + ".", "err"); return;
  }
  if (!cotationState.exerciseConfig[subject]) cotationState.exerciseConfig[subject] = {};
  cotationState.exerciseConfig[subject][key] = value;
  document.querySelectorAll(".cot-popover").forEach(p => p.remove());
  loadAndRenderCotationTable();
}
async function initCotationPage() {
  await loadTermConfiguration();
  ensureCotationPage();
  const teacher = document.getElementById("cotTeacherName");
  if (teacher) teacher.value = currentTeacher && (currentTeacher.name || currentTeacher.displayName) || "";
  const classes = getCurrentTeacherClassesList(), cls = classes[0] || "";
  cotationState.className = cls;
  const classEl = document.getElementById("cotClassDisplay"); if (classEl) classEl.value = cls;
  if (!["1","2","3"].includes(String(cotationState.trimestre))) cotationState.trimestre = ["1","2","3"].includes(String(currentTerm)) ? String(currentTerm) : "1";
  const tri = document.getElementById("cotTrimestre"); if (tri) tri.value = cotationState.trimestre;
  cotationState.month = getCotTrimestreStartMonth();
  const month = document.getElementById("cotMonth"); if (month) month.value = cotationState.month;
  if (!COTATION_SUBJECTS[cotationState.subject]) cotationState.subject = Object.keys(COTATION_SUBJECTS)[0];
  const subj = document.getElementById("cotSubject"); if (subj) subj.value = cotationState.subject;
  if (!allStudents || !allStudents.length) {
    const snap = await db.ref("students").once("value"), loaded = [];
    if (snap.exists()) snap.forEach(c => loaded.push({ _id: c.key, id: c.key, ...c.val() }));
    allStudents = currentTeacher ? await getAccessibleStudents(loaded) : loaded;
  }
  cotationState.type = cotationState.type === "EX" ? "EX" : "TJ";
  cotationState.assessmentId = cotationState.type === "EX" ? "exam" : "test_1";
  await loadCotationAssessments();
  await loadAndRenderCotationTable();
}

/* Bulletin: read every test and the unique exam, then normalize to /100. */
function cotScoreTotalForStudent(record, studentId) {
  const row = record && record.entries && record.entries[studentId];
  if (!row || typeof row !== "object") return null;
  let total = 0, count = 0;
  Object.values(row).forEach(v => {
    const n = Number(v && typeof v === "object" ? v.score : v);
    if (Number.isFinite(n)) { total += n; count++; }
  });
  return count ? total : null;
}
async function getStudentCotationScores(student, trimester) {
  const cls = student.classes || student.classe || student.class || "", sid = student._id || student.id;
  const out = {}, ys = String(academicYear || "2026-2027").split("-");
  const y1 = Number(ys[0]) || 2026, y2 = Number(ys[1]) || y1 + 1;
  const months = trimester === "1" ? [y1+"-09",y1+"-10",y1+"-11"] :
    trimester === "2" ? [y2+"-01",y2+"-02",y2+"-03"] : [y2+"-04",y2+"-05",y2+"-06"];
  const legacySnap = await db.ref("cotations").once("value").catch(() => null), legacy = [];
  if (legacySnap && legacySnap.exists()) legacySnap.forEach(c => legacy.push(Object.assign({ id: c.key }, c.val() || {})));
  for (const subject of Object.keys(COTATION_SUBJECTS)) {
    out[subject] = { tj: null, ex: null, tjCount: 0, exCount: 0 };
    for (const type of ["TJ","EX"]) {
      let records = [];
      const snap = await db.ref(getCotationV2BasePath(cls, subject, trimester, type)).once("value").catch(() => null);
      if (snap && snap.exists()) records = Object.values(snap.val() || {}).filter(r => (!r.teacherId || !currentTeacher || !currentTeacher.uid || r.teacherId === currentTeacher.uid) && (!r.branch || !currentTeacher || !currentTeacher.branch || areBranchesCompatible(r.branch, currentTeacher.branch)));
      if (!records.length) {
        records = legacy.filter(d => {
          const key = d.id || "";
          const prefix = normalizeSubjectKey(cls) + "_" + normalizeSubjectKey(subject) + "_";
          const suffix = "_" + type;
          const keyMatch = key.startsWith(prefix) && key.endsWith(suffix);
          const month = d.month || (keyMatch ? key.slice(prefix.length, key.length - suffix.length) : "");
          const classMatch = d.class || d.className
            ? normalizeClassWithoutBranchSuffix(d.class || d.className) === normalizeClassWithoutBranchSuffix(cls) : keyMatch;
          const subjectMatch = d.subject ? normalizeSubjectKey(d.subject) === normalizeSubjectKey(subject) : keyMatch;
          const typeMatch = d.type ? String(d.type).toUpperCase() === type : keyMatch;
          return classMatch && subjectMatch && typeMatch && months.includes(String(month)) &&
            (!d.teacherId || !currentTeacher || !currentTeacher.uid || d.teacherId === currentTeacher.uid) &&
            (!d.branch || !currentTeacher || !currentTeacher.branch || areBranchesCompatible(d.branch, currentTeacher.branch));
        }).sort((a,b) => String(a.month || "").localeCompare(String(b.month || "")));
      }
      const scores = records.map(r => cotScoreTotalForStudent(r, sid)).filter(v => v !== null);
      if (type === "TJ" && scores.length) {
        out[subject].tj = scores.reduce((a,b) => a+b, 0) / scores.length;
        out[subject].tjCount = scores.length;
      }
      if (type === "EX" && scores.length) {
        out[subject].ex = scores[scores.length - 1] / getCotationSubjectSchoolMax(subject) * 100;
        out[subject].exCount = 1;
      }
    }
  }
  return out;
}
async function verifySelectedStudentCotation(force) {
  if (!selectedStudent) return { missing: [], found: {} };
  const tri = document.getElementById("bTrimestre") && document.getElementById("bTrimestre").value || BULLETIN.trimestre || "1";
  if (tri === "BN") return { missing: [], found: {} };
  let panel = document.getElementById("bCotationCheck");
  const anchor = document.getElementById("bSelInfo");
  if (!panel && anchor) {
    panel = document.createElement("div"); panel.id = "bCotationCheck";
    panel.style.cssText = "margin-top:10px;padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;font-size:.82rem;";
    anchor.insertAdjacentElement("afterend", panel);
  }
  if (panel) panel.textContent = "Vérification des fiches de cotation…";
  try {
    const found = await getStudentCotationScores(selectedStudent, tri), missing = [], lines = [];
    for (const subject of Object.keys(COTATION_SUBJECTS)) {
      const d = found[subject] || {}, b = BRANCHES.find(x => x.id === subject);
      if (!b) continue;
      if (d.tj !== null) {
        if (force || !(document.getElementById("n-"+b.id+"-tj") || {}).value) {
          if (!BULLETIN.notes[b.id]) BULLETIN.notes[b.id] = {};
          BULLETIN.notes[b.id].tj = Number(d.tj.toFixed(2));
          const input = document.getElementById("n-"+b.id+"-tj");
          if (input) { input.value = String(Math.round(d.tj)); onNote(b.id, "tj", input); }
        }
      } else missing.push(COTATION_SUBJECTS[subject].label + " — TJ");
      if (d.ex !== null) {
        if (force || !(document.getElementById("n-"+b.id+"-ex") || {}).value) {
          if (!BULLETIN.notes[b.id]) BULLETIN.notes[b.id] = {};
          BULLETIN.notes[b.id].ex = Number(d.ex.toFixed(2));
          const input = document.getElementById("n-"+b.id+"-ex");
          if (input) { input.value = String(Math.round(d.ex)); onNote(b.id, "ex", input); }
        }
      } else missing.push(COTATION_SUBJECTS[subject].label + " — EX");
      lines.push('<div style="padding:3px 0;color:' + (d.tj !== null && d.ex !== null ? "#15803d" : "#b45309") + ';">' +
        COTATION_SUBJECTS[subject].label + ': TJ ' + (d.tj !== null ? Math.round(d.tj)+"/"+getCotationSubjectSchoolMax(subject)+" ("+d.tjCount+" test(s))" : "manquant") +
        ' • EX ' + (d.ex !== null ? Math.round(d.ex)+"/"+getCotationSubjectSchoolMax(subject) : "manquant") + '</div>');
    }
    if (panel) panel.innerHTML = '<strong style="color:#0f3d72">Contrôle des points — Trimestre ' + tri + '</strong>' + lines.join("") +
      (missing.length ? '<div style="margin-top:8px;padding:8px;background:#fff7ed;color:#9a3412;border-radius:7px;"><strong>' +
        missing.length + ' note(s) à compléter manuellement dans l’onglet Notes.</strong></div>' :
        '<div style="margin-top:8px;color:#15803d;font-weight:800;">Toutes les notes TJ et EX sont disponibles.</div>');
    return { missing: missing, found: found };
  } catch (e) {
    console.error("Erreur vérification des cotations", e);
    if (panel) panel.innerHTML = '<span style="color:#b91c1c">Impossible de vérifier les fiches de cotation. Vérifiez la connexion.</span>';
    return { missing: ["Vérification impossible"], found: {} };
  }
}
const _selectBulletinStudentCotationOriginal = selectBulletinStudent;
selectBulletinStudent = function(student, element) {
  _selectBulletinStudentCotationOriginal(student, element);
  BULLETIN.notes = {};
  renderNotesForm();
  verifySelectedStudentCotation(true);
};
const _goToNotesCotationOriginal = goToNotes;
goToNotes = async function() {
  if (selectedStudent) await verifySelectedStudentCotation(false);
  _goToNotesCotationOriginal();
};
const _generateBulletinCotationOriginal = generateBulletin;
generateBulletin = async function() {
  if (selectedStudent) {
    const check = await verifySelectedStudentCotation(false);
    const unresolved = (check.missing || []).filter(item => {
      const parts = item.split(" — ");
      const subject = Object.keys(COTATION_SUBJECTS).find(k => COTATION_SUBJECTS[k].label === parts[0]);
      const type = (parts[1] || "TJ").toLowerCase();
      const input = subject ? document.getElementById("n-" + subject + "-" + type) : null;
      return !input || !input.value.trim();
    });
    if (unresolved.length) {
      toast(unresolved.length + " note(s) manquante(s). Complétez-les avant de générer le bulletin.", "warn");
      switchBulletinTab("t-notes"); return;
    }
  }
  return _generateBulletinCotationOriginal();
};
const _initBulletinFormCotationOriginal = initBulletinForm;
initBulletinForm = async function() {
  await _initBulletinFormCotationOriginal();
  const tri = document.getElementById("bTrimestre");
  if (tri && !tri.dataset.cotationCheckBound) {
    tri.dataset.cotationCheckBound = "1";
    tri.addEventListener("change", function() { BULLETIN.notes = {}; renderNotesForm(); verifySelectedStudentCotation(true); });
  }
};
/* Fix the teacher/student filter: use the same authorized-student resolver as the rest of the portal. */
async function populateCotQuickSelects() {
  const studentSel = document.getElementById("cotQuickStudent");
  const subSel = document.getElementById("cotQuickSubBranch");
  if (!studentSel || !subSel) return;
  let students = allStudents || [];
  if (currentTeacher || (typeof auth !== "undefined" && auth.currentUser)) {
    students = await getAccessibleStudents(students);
  }
  if (cotationState.className) {
    students = students.filter(st => areClassesCompatible(st.classes || st.classe || st.class || "", [cotationState.className]));
  }
  const previous = studentSel.value;
  studentSel.innerHTML = '<option value="all">— Tous les élèves —</option>';
  students.forEach(st => {
    const id = st._id || st.id;
    if (!id) return;
    const option = document.createElement("option");
    option.value = String(id);
    option.textContent = buildStudentDisplayName(st);
    studentSel.appendChild(option);
  });
  if (Array.from(studentSel.options).some(o => o.value === previous)) studentSel.value = previous;
  const subject = cotationState.subject;
  const config = subject && subject !== "all" ? COTATION_SUBJECTS[subject] : null;
  const previousSub = subSel.value;
  subSel.innerHTML = "";
  if (!config) {
    subSel.innerHTML = '<option value="">— Choisir une matière d’abord —</option>';
  } else {
    config.subBranches.forEach(sb => {
      const option = document.createElement("option");
      option.value = normalizeSubjectKey(sb);
      option.dataset.max = String(getCotationSubBranchMax(subject, sb));
      option.dataset.label = sb;
      option.textContent = sb + " (/" + formatCotationMaxValue(getCotationSubBranchMax(subject, sb)) + ")";
      subSel.appendChild(option);
    });
    if (Array.from(subSel.options).some(o => o.value === previousSub)) subSel.value = previousSub;
  }
}

async function loadAndRenderCotationTable() {
  const state = cotationState;
  let data = null;
  let students = allStudents || [];
  if (currentTeacher || (typeof auth !== "undefined" && auth.currentUser)) {
    students = await getAccessibleStudents(students);
  }
  if (state.className) {
    students = students.filter(st => areClassesCompatible(st.classes || st.classe || st.class || "", [state.className]));
  }

  // Pour "Toutes matières", charger séparément les points de chaque matière
  // puis réunir les colonnes dans une seule fiche.
  if (state.subject === "all") {
    const merged = { entries: {} };
    const subjects = Object.keys(COTATION_SUBJECTS);
    await Promise.all(subjects.map(async subject => {
      try {
        const base = getCotationV2BasePath(state.className, subject, state.trimestre, state.type);
        const snap = await db.ref(base).once("value");
        const records = snap.val() || {};
        const preferredId = state.type === "EX" ? "exam" : (state.assessmentId || "test_1");
        let record = records[preferredId];
        if (!record) {
          const ids = Object.keys(records).sort((a,b) => {
            const av = Number(records[a]?.createdAt || 0), bv = Number(records[b]?.createdAt || 0);
            return bv - av;
          });
          record = ids.length ? records[ids[0]] : null;
        }
        if (!record?.entries) return;
        Object.entries(record.entries).forEach(([studentId, row]) => {
          if (!merged.entries[studentId]) merged.entries[studentId] = {};
          Object.assign(merged.entries[studentId], row || {});
        });
      } catch (error) {
        console.warn("Chargement de la matière impossible:", subject, error);
      }
    }));
    data = merged;
  } else {
    data = await loadCotationData(state.subject, state.month, state.type, state.className);
  }

  const selectedStudentId = document.getElementById("cotQuickStudent")?.value || "all";
  if (selectedStudentId && selectedStudentId !== "all") {
    students = students.filter(st => String(st._id || st.id) === String(selectedStudentId));
  }

  const table = document.getElementById("cotationTable");
  if (!students.length && table) {
    table.innerHTML = '<tbody><tr><td style="padding:24px;text-align:center;color:#b45309;">Aucun élève trouvé pour cette sélection.</td></tr></tbody>';
  } else if (state.subject === "all") {
    renderAllSubjectsTable(students, data);
  } else {
    renderCotationSubjectTable(state.subject, students, data);
  }
  await populateCotQuickSelects();
}
function onCotQuickStudentChange() {
  loadAndRenderCotationTable();
}

const _initCotationPageStudentFixOriginal = initCotationPage;
initCotationPage = async function() {
  await _initCotationPageStudentFixOriginal();
  if (allStudents && allStudents.length && (currentTeacher || (typeof auth !== "undefined" && auth.currentUser))) {
    allStudents = await getAccessibleStudents(allStudents);
    await loadAndRenderCotationTable();
  }
};
/* Barèmes matière : les notes TJ et EX du bulletin gardent le maximum réel de la matière. */
Object.keys(COTATION_SUBJECT_MAX).forEach(subject => {
  if (maxScores[subject]) {
    maxScores[subject].tj = getCotationSubjectSchoolMax(subject);
    maxScores[subject].exam = getCotationSubjectSchoolMax(subject);
  }
});

const _renderNotesFormSubjectMaxOriginal = renderNotesForm;
renderNotesForm = function() {
  _renderNotesFormSubjectMaxOriginal();
  BRANCHES.forEach(branch => {
    const max = getCotationSubjectSchoolMax(branch.id);
    ["tj", "ex"].forEach(type => {
      const input = document.getElementById("n-" + branch.id + "-" + type);
      if (input) {
        input.max = String(max);
        input.placeholder = type.toUpperCase() + " /" + max;
      }
    });
  });
};

const _onNoteSubjectMaxOriginal = onNote;
onNote = function(branchId, type, input) {
  const max = getCotationSubjectSchoolMax(branchId);
  let value = input.value === "" ? null : Number(input.value);
  if (value !== null && (!Number.isFinite(value) || value < 0)) value = 0;
  if (value !== null && value > max) {
    value = max;
    input.value = String(max);
    toast("Maximum autorisé pour cette matière : " + max + " points.", "warn");
  }
  _onNoteSubjectMaxOriginal(branchId, type, input);
  const grade = value === null ? null : numToGrade(value / max * 100);
  const badgeId = type === "tj" ? "gtj-" + branchId : "gex-" + branchId;
  const badge = document.getElementById(badgeId);
  if (badge) {
    badge.textContent = grade || "—";
    badge.className = "grade-badge " + gradeColor(grade);
  }
  const tjInput = document.getElementById("n-" + branchId + "-tj");
  const exInput = document.getElementById("n-" + branchId + "-ex");
  const tj = tjInput && tjInput.value !== "" ? Number(tjInput.value) / max * 100 : null;
  const ex = exInput && exInput.value !== "" ? Number(exInput.value) / max * 100 : null;
  const averageGrade = tj !== null && ex !== null ? numToGrade((tj + ex) / 2) :
    tj !== null ? numToGrade(tj) : ex !== null ? numToGrade(ex) : null;
  const finalBadge = document.getElementById("gfin-" + branchId);
  if (finalBadge) {
    finalBadge.textContent = averageGrade || "—";
    finalBadge.className = "grade-badge " + gradeColor(averageGrade);
  }
};

/* Keep the cotation-to-bulletin transfer in raw subject points, not percentages out of 100. */
const _getStudentCotationScoresSubjectMaxOriginal = getStudentCotationScores;
getStudentCotationScores = async function(student, trimester) {
  const result = await _getStudentCotationScoresSubjectMaxOriginal(student, trimester);
  Object.keys(result || {}).forEach(subject => {
    if (result[subject].tj !== null && result[subject].tj !== undefined) {
      result[subject].tj = result[subject].tj / 100 * getCotationSubjectSchoolMax(subject);
    }
    if (result[subject].ex !== null && result[subject].ex !== undefined) {
      result[subject].ex = result[subject].ex / 100 * getCotationSubjectSchoolMax(subject);
    }
  });
  return result;
};
const _renderEditNotesFormSubjectMaxOriginal = renderEditNotesForm;
renderEditNotesForm = function(existingSkills) {
  _renderEditNotesFormSubjectMaxOriginal(existingSkills);
  BRANCHES.filter(b => b.id !== "Application").forEach(branch => {
    const max = getCotationSubjectSchoolMax(branch.id);
    ["tj", "ex"].forEach(type => {
      const input = document.getElementById("edit-n-" + branch.id + "-" + type);
      if (input) {
        input.max = String(max);
        input.placeholder = "0–" + max;
      }
    });
  });
};

/* ===== COTATION SELECTOR + TRUE TEST AVERAGE FIX ===== */
getCotationTypeMax = function() {
  return cotationState.type === "EX" ? getCotationSubjectSchoolMax(cotationState.subject) : 100;
};
getCotationSubjectTotal = function(subject) {
  return cotationState.type === "EX" ? getCotationSubjectSchoolMax(subject) : 100;
};

/* Chaque test TJ est noté sur 100. Le bulletin affiche la moyenne arithmétique
   des tests (ex. 60 et 80 => 70/100), puis la convertit au barème de la matière. */
const _getStudentCotationScoresAverageFix = getStudentCotationScores;
getStudentCotationScores = async function(student, trimester) {
  const result = await _getStudentCotationScoresAverageFix(student, trimester);
  return result;
};

/* La cotation utilise STRICTEMENT le même chargement que « Mes élèves ».
   Aucun second filtre indépendant sur teacherId, branche ou classe. */
async function getCotationStudentsForCurrentClass() {
  // initStudents() est la fonction qui alimente réellement « Mes élèves ».
  // On l'appelle pour garantir la même source, le même profil et les mêmes règles d'accès.
  await initStudents();

  const myClassStudents = Array.isArray(allStudents) ? allStudents.slice() : [];
  const selectedClass = String(cotationState.className || "").trim();

  // Le compte enseignant peut avoir plusieurs classes : la fiche ne garde que
  // la classe affichée dans la cotation. Sans classe sélectionnée, on garde tout.
  if (!selectedClass) return myClassStudents;

  const filtered = myClassStudents.filter(st => {
    const raw = st.classes ?? st.classe ?? st.class ?? st.className ?? "";
    const values = Array.isArray(raw) ? raw :
      (raw && typeof raw === "object"
        ? Object.keys(raw).filter(k => raw[k] === true || raw[k] === 1 || raw[k] === "true")
        : [raw]);
    return values.some(value => areClassesCompatible(String(value ?? ""), [selectedClass]));
  });

  console.log("Cotation — liste reprise de « Mes élèves »:", myClassStudents.length,
    "| classe cotation:", selectedClass, "| affichés:", filtered.length);
  return filtered;
}

async function populateCotQuickSelects() {
  const studentSel = document.getElementById("cotQuickStudent");
  const subSel = document.getElementById("cotQuickSubBranch");
  if (!studentSel || !subSel) return;
  const students = await getCotationStudentsForCurrentClass();
  const previous = studentSel.value;
  studentSel.innerHTML = '<option value="">- Choisir un élève -</option>';
  students.forEach(st => {
    const id = st._id || st.id;
    if (!id) return;
    const option = document.createElement("option");
    option.value = String(id);
    option.textContent = buildStudentDisplayName(st) + " — " + (st.classes || st.classe || st.class || "");
    studentSel.appendChild(option);
  });
  if (Array.from(studentSel.options).some(o => o.value === previous)) studentSel.value = previous;
  const subject = cotationState.subject;
  const config = subject && subject !== "all" ? COTATION_SUBJECTS[subject] : null;
  const previousSub = subSel.value;
  subSel.innerHTML = "";
  if (!config) {
    subSel.innerHTML = '<option value="">- Choisir d’abord une matière -</option>';
  } else {
    config.subBranches.forEach(sb => {
      const option = document.createElement("option");
      option.value = normalizeSubjectKey(sb);
      option.dataset.max = String(getCotationSubBranchMax(subject, sb));
      option.dataset.label = sb;
      option.textContent = sb + " (/" + formatCotationMaxValue(getCotationSubBranchMax(subject, sb)) + ")";
      subSel.appendChild(option);
    });
    if (Array.from(subSel.options).some(o => o.value === previousSub)) subSel.value = previousSub;
  }
}

const _loadAndRenderCotationTableSelectorFixOriginal = loadAndRenderCotationTable;
loadAndRenderCotationTable = async function() {
  const data = await loadCotationData(cotationState.subject, cotationState.month, cotationState.type, cotationState.className);
  const students = await getCotationStudentsForCurrentClass();
  const table = document.getElementById("cotationTable");
  if (!students.length && table) {
    table.innerHTML = '<tbody><tr><td style="padding:24px;text-align:center;color:#b45309;">Aucun élève trouvé dans cette classe. Vérifiez la classe sélectionnée et les élèves enregistrés.</td></tr></tbody>';
  } else if (cotationState.subject === "all") {
    renderAllSubjectsTable(students, data);
  } else {
    renderCotationSubjectTable(cotationState.subject, students, data);
  }
  await populateCotQuickSelects();
};
/* ===== END COTATION SELECTOR + TRUE TEST AVERAGE FIX ===== */


/* ===== TESTS TJ : boutons + vraie fenêtre de création avec dates ===== */
const _ensureCotationPageWithTestSelect = ensureCotationPage;
ensureCotationPage = function() {
  _ensureCotationPageWithTestSelect();
  const page = document.getElementById("page-cotation");
  const select = page && page.querySelector("#cotAssessmentSelect");
  if (!select) return;
  const host = select.parentElement;
  if (!host || host.querySelector("#cotTestButtons")) return;
  host.innerHTML =
    '<div style="width:100%;display:flex;flex-direction:column;gap:9px;">' +
      '<label class="f-label" id="cotAssessmentLabel">Tests du trimestre</label>' +
      '<div id="cotTestButtons" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;"></div>' +
      '<div id="cotTestDateInfo" style="font-size:.76rem;color:#64748b;"></div>' +
      '<select class="f-input" id="cotAssessmentSelect" onchange="onCotAssessmentChange()" style="display:none!important" aria-hidden="true"></select>' +
    '</div>';
  const add = page.querySelector("#cotAddTestBtn");
  if (add) {
    add.removeAttribute("onclick");
    add.onclick = openCotTestModal;
    add.innerHTML = '<i class="fas fa-plus"></i> Créer un test';
    add.style.borderRadius = "9px";
  }
  const remove = page.querySelector("#cotRemoveTestBtn");
  if (remove) remove.title = "Supprimer le test sélectionné";
  if (!document.getElementById("cotCreateTestModal")) {
    const modal = document.createElement("div");
    modal.id = "cotCreateTestModal";
    modal.style.cssText = "display:none;position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,.58);align-items:center;justify-content:center;padding:16px;";
    modal.innerHTML =
      '<div style="background:#fff;width:min(440px,100%);border-radius:16px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.25);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
          '<h3 style="margin:0;color:#0f3d72;font-size:1.1rem;">Créer un nouveau test</h3>' +
          '<button type="button" onclick="closeCotTestModal()" style="border:0;background:#f1f5f9;border-radius:8px;padding:6px 10px;cursor:pointer;">✕</button>' +
        '</div>' +
        '<p id="cotNewTestNumber" style="margin:0 0 16px;color:#64748b;font-size:.85rem;">Test suivant</p>' +
        '<label class="f-label" for="cotTestStartDate">Date de début</label>' +
        '<input class="f-input" type="date" id="cotTestStartDate" style="width:100%;margin:5px 0 13px;">' +
        '<label class="f-label" for="cotTestEndDate">Date de fin</label>' +
        '<input class="f-input" type="date" id="cotTestEndDate" style="width:100%;margin:5px 0 18px;">' +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button type="button" class="btn btn-ghost" onclick="closeCotTestModal()">Annuler</button>' +
          '<button type="button" class="btn btn-blue" id="cotConfirmCreateTest" onclick="confirmCotCreateTest()"><i class="fas fa-check"></i> Créer le test</button>' +
        '</div>' +
      '</div>';
    modal.addEventListener("click", e => { if (e.target === modal) closeCotTestModal(); });
    document.body.appendChild(modal);
  }
};

function closeCotTestModal() {
  const modal = document.getElementById("cotCreateTestModal");
  if (modal) modal.style.display = "none";
}
function openCotTestModal() {
  if (cotationState.type !== "TJ") return;
  const list = cotationState.assessments || [];
  const next = list.length + 1;
  const title = document.getElementById("cotNewTestNumber");
  if (title) title.textContent = "Le test sera enregistré sous le nom : Test " + next;
  const today = new Date().toISOString().slice(0,10);
  const start = document.getElementById("cotTestStartDate");
  const end = document.getElementById("cotTestEndDate");
  if (start) start.value = today;
  if (end) end.value = today;
  const modal = document.getElementById("cotCreateTestModal");
  if (modal) modal.style.display = "flex";
}
function renderCotationTestButtons() {
  const host = document.getElementById("cotTestButtons");
  const select = document.getElementById("cotAssessmentSelect");
  if (!host || !select) return;
  const list = cotationState.assessments || [];
  select.innerHTML = list.map(a => '<option value="' + a.id + '">' + a.label + '</option>').join("");
  select.value = cotationState.assessmentId;
  host.innerHTML = "";
  list.forEach((a, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = a.label || ("Test " + (index + 1));
    button.style.cssText = "border:1px solid " + (a.id === cotationState.assessmentId ? "#0f3d72" : "#cbd5e1") + ";background:" + (a.id === cotationState.assessmentId ? "#0f3d72" : "#fff") + ";color:" + (a.id === cotationState.assessmentId ? "#fff" : "#334155") + ";border-radius:9px;padding:9px 15px;font-weight:800;cursor:pointer;";
    button.onclick = async () => {
      cotationState.assessmentId = a.id;
      renderCotationTestButtons();
      await loadAndRenderCotationTable();
    };
    host.appendChild(button);
  });
  const info = document.getElementById("cotTestDateInfo");
  const active = list.find(a => a.id === cotationState.assessmentId);
  if (info) info.textContent = active
    ? "Période : " + (active.startDate || "date non définie") + " au " + (active.endDate || "date non définie")
    : "";
}
async function loadCotationAssessments() {
  const select = document.getElementById("cotAssessmentSelect");
  if (!select) return;
  const add = document.getElementById("cotAddTestBtn");
  const remove = document.getElementById("cotRemoveTestBtn");
  const label = document.getElementById("cotAssessmentLabel");
  if (cotationState.type === "EX") {
    await migrateLegacyCotationForActiveAssessment();
    cotationState.assessments = [{ id: "exam", label: "Examen du trimestre" }];
    cotationState.assessmentId = "exam";
    if (label) label.textContent = "Examen (un seul par trimestre)";
    if (add) add.style.display = "none";
    if (remove) remove.style.display = "none";
  } else {
    if (label) label.textContent = "Tests du trimestre";
    if (add) { add.style.display = ""; add.onclick = openCotTestModal; }
    if (remove) remove.style.display = "";
    await migrateLegacyCotationForActiveAssessment();
    let records = {};
    if (cotationState.subject !== "all" && cotationState.trimestre !== "BN" && cotationState.className) {
      const snap = await db.ref(getCotationV2BasePath(cotationState.className, cotationState.subject, cotationState.trimestre, "TJ")).once("value");
      records = snap.val() || {};
    }
    const tests = Object.keys(records).filter(id => records[id] && typeof records[id] === "object").map(id => ({
      id,
      createdAt: Number(records[id].createdAt || 0),
      startDate: records[id].startDate || "",
      endDate: records[id].endDate || "",
      oldLabel: records[id].label || ""
    })).sort((a,b) => (a.createdAt - b.createdAt) || a.id.localeCompare(b.id, "fr", {numeric:true}));
    cotationState.assessments = tests.length ? tests.map((a,i) => ({...a, label:"Test " + (i+1)})) : [{id:"test_1",label:"Test 1",startDate:"",endDate:""}];
    if (!cotationState.assessments.some(a => a.id === cotationState.assessmentId)) cotationState.assessmentId = cotationState.assessments[0].id;
  }
  renderCotationTestButtons();
  renderCotationAssessmentControls();
}
async function confirmCotCreateTest() {
  const startDate = document.getElementById("cotTestStartDate")?.value || "";
  const endDate = document.getElementById("cotTestEndDate")?.value || "";
  if (!startDate || !endDate) { toast("Veuillez saisir les dates de début et de fin.", "warn"); return; }
  if (endDate < startDate) { toast("La date de fin doit être après la date de début.", "warn"); return; }
  if (!cotationState.className || !cotationState.subject || cotationState.subject === "all") {
    toast("Choisissez d'abord une classe et une matière.", "warn"); return;
  }
  const number = (cotationState.assessments || []).length + 1;
  const label = "Test " + number;
  const id = "test_" + Date.now();
  const path = getCotationV2AssessmentPath(cotationState.className, cotationState.subject, cotationState.trimestre, "TJ", id);
  const button = document.getElementById("cotConfirmCreateTest");
  if (button) { button.disabled = true; button.textContent = "Création..."; }
  try {
    await db.ref(path).set({
      label, startDate, endDate, entries: {},
      exerciseConfig: cotationState.exerciseConfig[cotationState.subject] || {},
      class: cotationState.className, subject: cotationState.subject,
      trimester: cotationState.trimestre, type:"TJ", month:cotationState.month,
      teacherId:getCurrentTeacherUid(), teacherName:currentTeacher && currentTeacher.name || "",
      branch:getCurrentTeacherBranchNormalized(), createdAt:Date.now()
    });
    cotationState.assessmentId = id;
    closeCotTestModal();
    await loadCotationAssessments();
    await loadAndRenderCotationTable();
    toast(label + " créé avec ses dates.", "ok");
  } catch (e) {
    console.error("Création du test impossible:", e);
    toast("Impossible de créer le test. Vérifiez la connexion.", "error");
  } finally {
    if (button) { button.disabled = false; button.innerHTML = '<i class="fas fa-check"></i> Créer le test'; }
  }
}
/* ===== FIN TESTS TJ : boutons + dates ===== */


/* ===== BARÈMES RESTAURÉS : aucun changement de maximum entre TJ et EX ===== */
/* TJ : chaque test est saisi sur 100, puis la moyenne est ramenée au barème officiel.
   EX : conserve directement le barème officiel de la matière. */
getCotationTypeMax = function() {
  return cotationState.type === "EX"
    ? getCotationSubjectSchoolMax(cotationState.subject)
    : 100;
};
getCotationSubjectTotal = function(subject) {
  return cotationState.type === "EX"
    ? getCotationSubjectSchoolMax(subject)
    : 100;
};

/* Retire la division par deux ajoutée précédemment : les points du bulletin
   restent exactement ceux calculés selon le barème officiel de chaque matière. */
const _getStudentScoresRestoreOriginal = getStudentCotationScores;
getStudentCotationScores = async function(student, trimester) {
  return await _getStudentScoresRestoreOriginal(student, trimester);
};

const _renderRestoredBarScaleInfoOriginal = renderCotationAssessmentControls;
renderCotationAssessmentControls = function() {
  _renderRestoredBarScaleInfoOriginal();
  const official = getCotationSubjectSchoolMax(cotationState.subject);
  const info = document.getElementById("cotSubjectMaxInfo");
  if (info) info.textContent =
    "Barème officiel : /" + official +
    " • TJ : tests notés sur /100, moyenne convertie sur /" + official +
    " • EXAMEN : /" + official;
  const ex = document.getElementById("cotTypeEX");
  if (ex) ex.textContent = "📝 EXAMEN /" + official;
};
/* ===== FIN RESTAURATION DES BARÈMES ===== */


/* ===== GRAPHIQUE DE PROGRESSION PAR NIVEAU / CLASSE ===== */
let cotationProgressChart = null;
function ensureCotationGraphPanel() {
  const tableCard = document.getElementById("cotationTable")?.closest(".card");
  if (!tableCard || document.getElementById("cotGraphPanel")) return;
  const panel = document.createElement("div");
  panel.id = "cotGraphPanel";
  panel.className = "card";
  panel.style.cssText = "padding:14px;margin-bottom:10px;display:none;";
  panel.innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
      '<strong style="color:#0f3d72;"><i class="fas fa-chart-line"></i> Courbe de progression du niveau</strong>' +
      '<button type="button" class="btn btn-ghost" onclick="closeCotationGraph()">Fermer</button>' +
    '</div><div style="height:300px;position:relative;"><canvas id="cotProgressCanvas"></canvas></div>';
  tableCard.parentNode.insertBefore(panel, tableCard);
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "btn btn-blue";
  toggle.id = "cotGraphToggle";
  toggle.style.cssText = "margin:0 0 8px 0;";
  toggle.innerHTML = '<i class="fas fa-chart-line"></i> Voir le graphique';
  toggle.onclick = showCotationGraph;
  tableCard.parentNode.insertBefore(toggle, panel);
}
function closeCotationGraph() {
  const panel = document.getElementById("cotGraphPanel");
  if (panel) panel.style.display = "none";
}
async function showCotationGraph() {
  ensureCotationGraphPanel();
  const panel = document.getElementById("cotGraphPanel");
  if (!panel) return;
  panel.style.display = "block";
  if (typeof Chart === "undefined") {
    toast("Le module graphique Chart.js n'est pas disponible.", "error");
    return;
  }
  if (cotationState.type !== "TJ") {
    toast("Sélectionnez TJ pour voir la progression des tests.", "warn");
    return;
  }
  const cls = cotationState.className;
  const subject = cotationState.subject;
  const tests = cotationState.assessments || [];
  const students = await getCotationStudentsForCurrentClass();
  const labels = tests.map((t,i) => t.label || ("Test " + (i+1)));
  const values = [];
  for (const test of tests) {
    const path = getCotationV2AssessmentPath(cls, subject, cotationState.trimestre, "TJ", test.id);
    const snap = await db.ref(path).once("value").catch(() => null);
    const record = snap && snap.val();
    let sum = 0, count = 0;
    students.forEach(st => {
      const row = record && record.entries && record.entries[st._id || st.id];
      if (!row) return;
      Object.values(row).forEach(v => {
        const score = Number(v && typeof v === "object" ? v.score : v);
        if (Number.isFinite(score)) { sum += score; count++; }
      });
    });
    values.push(count ? Number((sum/count).toFixed(1)) : null);
  }
  const ctx = document.getElementById("cotProgressCanvas");
  if (!ctx) return;
  if (cotationProgressChart) cotationProgressChart.destroy();
  cotationProgressChart = new Chart(ctx, {
    type: "line",
    data: { labels, datasets: [{
      label: "Moyenne de la classe — " + (COTATION_SUBJECTS[subject]?.label || subject) + " (" + cls + ")",
      data: values, borderColor: "#0f3d72", backgroundColor: "rgba(15,61,114,.12)",
      borderWidth: 3, tension: .35, fill: true, spanGaps: false,
      pointRadius: 5, pointHoverRadius: 7
    }]},
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: true, position: "bottom" } },
      scales: { y: { beginAtZero: true, max: 100, title: { display: true, text: "Moyenne /100" } },
        x: { title: { display: true, text: "Tests du trimestre" } } }
    }
  });
}
const _ensureCotationPageGraphOriginal = ensureCotationPage;
ensureCotationPage = function() {
  _ensureCotationPageGraphOriginal();
  ensureCotationGraphPanel();
};
/* ===== FIN GRAPHIQUE DE PROGRESSION ===== */




/* ===== END COTATION / BULLETIN REPAIR ===== */

  /* ══════════════════════════════════════
    INIT
  ══════════════════════════════════════ */
  (function keepFocusedFieldAboveMobileKeyboard() {
    let viewportTimer = null;
    function syncKeyboardViewport() {
      const vv = window.visualViewport;
      if (!vv) return;
      const keyboardInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--keyboard-inset', keyboardInset + 'px');
      if (keyboardInset > 80) document.body.classList.add('keyboard-open');
      else document.body.classList.remove('keyboard-open');
    }
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncKeyboardViewport);
      window.visualViewport.addEventListener('scroll', syncKeyboardViewport);
    }
    window.addEventListener('resize', syncKeyboardViewport);
    document.addEventListener('focusin', event => {
      const el = event.target;
      if (!el || !el.matches('input,textarea,select,[contenteditable="true"]')) return;
      clearTimeout(viewportTimer);
      viewportTimer = setTimeout(() => {
        syncKeyboardViewport();
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }, 280);
    });
    document.addEventListener('focusout', () => setTimeout(syncKeyboardViewport, 250));
    syncKeyboardViewport();
  })();

  document.addEventListener('DOMContentLoaded', async () => {
    // Set today's date for attendance
    const attDate = document.getElementById('attDate');
    if (attDate) attDate.value = new Date().toISOString().split('T')[0];

    // Build conduct form
    renderConduiteForm();
    renderNotesForm();

    // Responsive
    const checkResponsive = () => {
      const mobile = window.innerWidth < 768;
      document.getElementById('bottomNav').style.display = mobile ? 'flex' : 'none';
      if (mobile) {
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('sbOverlay').classList.remove('open');
      }
    };
    checkResponsive();
    window.addEventListener('resize', checkResponsive);
    window.addEventListener('resize', updateBulletinPreviewScale);
    window.addEventListener('load', updateBulletinPreviewScale);
    updateBulletinPreviewScale();

    const formTabs = document.querySelector('.form-tabs');
    if (formTabs) {
      formTabs.addEventListener('click', function(e) {
        const btn = e.target.closest('.form-tab');
        if (btn) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      });
    }

    // Init v2 shared modules
    ensureCotationPage();
    await loadTermConfiguration();
    applyTermConfigInUI();
    ensureTermConfigCard();

    // Init dashboard (will load firebase)
    initDashboard();
    initAccountCredentialForm();

    // Close user menu on outside click
    document.addEventListener('click', e => {
      if (!e.target.closest('#addStuModal') && !e.target.closest('[onclick="showAddStudentModal()"]')) {}
    });
  });
  
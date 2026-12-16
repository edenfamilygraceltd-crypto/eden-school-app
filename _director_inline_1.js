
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

        // Initialiser Firebase
        firebase.initializeApp(firebaseConfig);
        const database = firebase.database();
        auth = firebase.auth();  // Assigner à la variable globale définie en haut
        const analytics = firebase.analytics();

        async function notifyAccountCreation(payload) {
            try {
                const response = await fetch('/api/account-created-alert', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const result = await response.json().catch(() => ({}));
                if (!response.ok) {
                    throw new Error(result.error || result.warning || 'Alerte email non envoyée');
                }

                return result;
            } catch (error) {
                console.warn('Alerte création de compte non envoyée:', error);
                return { success: false, error: error.message };
            }
        }

        async function createAccountWithEmailVerification(email, password) {
            const appName = `director-account-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const secondaryApp = firebase.initializeApp(firebaseConfig, appName);

            try {
                const userCredential = await secondaryApp.auth().createUserWithEmailAndPassword(email, password);
                if (userCredential.user) {
                    await userCredential.user.sendEmailVerification();
                }
                return userCredential;
            } finally {
                try {
                    await secondaryApp.delete();
                } catch (cleanupError) {
                    console.warn('Nettoyage app secondaire impossible:', cleanupError);
                }
            }
        }

        // Variables globales
        let usersData = [];
        let studentsData = [];
        let secretariesData = [];
        let teachersData = [];
        let accountantsData = [];
        let classesData = { maternelle: [], primaire: [], all: [] };
        let isInitialized = false;
        let currentDirectorBranch = '';
        const directorBranchSubscriptions = Object.create(null);
        const DIRECTOR_BRANCH_LABELS = {
            kacyiru: 'EDEN FAMILY SCHOOL KACYIRU',
            kimisagara: 'EDEN FAMILY SCHOOL KIMISAGARA',
            gisozi: 'EDEN FAMILY SCHOOL GISOZI'
        };

        function normalizeDirectorBranch(value) {
            const normalized = String(value || '').trim().toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[\s-]+/g, '_');
            // Compatibilite avec les anciennes valeurs : la branche canonique reste gisozi.
            if (normalized === 'gisozi_maternelle' || normalized === 'gisozi_primaire') return 'gisozi';
            return normalized;
        }

        function getDirectorBranchFromProfile(profile) {
            if (!profile || typeof profile !== 'object') return '';
            const candidates = [profile.branch, profile.branche, profile.branchId, profile.branch_id, profile.schoolBranch, profile.school_branch];
            for (const raw of candidates) {
                const branch = normalizeDirectorBranch(raw);
                if (Object.prototype.hasOwnProperty.call(DIRECTOR_BRANCH_LABELS, branch)) return branch;
            }
            return '';
        }

        function directorBranchLabel() {
            return DIRECTOR_BRANCH_LABELS[currentDirectorBranch] || 'Branche non attribuée';
        }

        function requireDirectorBranch() {
            if (!currentDirectorBranch || !Object.prototype.hasOwnProperty.call(DIRECTOR_BRANCH_LABELS, currentDirectorBranch)) {
                throw new Error('Aucune branche valide n’est attribuée à ce compte Directeur. Contactez l’administrateur IT.');
            }
            return currentDirectorBranch;
        }

        function recordBelongsToDirectorBranch(record) {
            if (!record || typeof record !== 'object') return false;
            return normalizeDirectorBranch(record.directorBranch || record.branch || record.branche) === requireDirectorBranch();
        }

        function makeDirectorSnapshot(records) {
            const safeRecords = records || {};
            return {
                exists: () => Object.keys(safeRecords).length > 0,
                val: () => safeRecords,
                forEach: (callback) => {
                    for (const [key, value] of Object.entries(safeRecords)) {
                        const stop = callback({ key, val: () => value });
                        if (stop === true) return true;
                    }
                    return false;
                }
            };
        }

        async function getDirectorBranchData(path) {
            const branch = requireDirectorBranch();
            const [branchSnapshot, brancheSnapshot, directorBranchSnapshot] = await Promise.all([
                database.ref(path).orderByChild('branch').equalTo(branch).once('value'),
                database.ref(path).orderByChild('branche').equalTo(branch).once('value'),
                database.ref(path).orderByChild('directorBranch').equalTo(branch).once('value')
            ]);
            return {
                ...(branchSnapshot.exists() ? branchSnapshot.val() : {}),
                ...(brancheSnapshot.exists() ? brancheSnapshot.val() : {}),
                ...(directorBranchSnapshot.exists() ? directorBranchSnapshot.val() : {})
            };
        }

        function listenDirectorBranchData(path, callback) {
            requireDirectorBranch();
            if (directorBranchSubscriptions[path]) directorBranchSubscriptions[path]();

            const recordsByField = { branch: {}, branche: {}, directorBranch: {} };
            const emit = () => {
                const merged = { ...recordsByField.branch, ...recordsByField.branche, ...recordsByField.directorBranch };
                Object.keys(merged).forEach(key => {
                    if (!recordBelongsToDirectorBranch(merged[key])) delete merged[key];
                });
                callback(makeDirectorSnapshot(merged));
            };
            const onError = (error) => {
                console.error('Accès refusé ou erreur de lecture pour ' + path + ':', error);
                showNotification('Accès limité', 'Impossible de charger les données de votre branche (' + path + '). Vérifiez les règles Firebase.', 'error');
            };
            const refs = {
                branch: database.ref(path).orderByChild('branch').equalTo(currentDirectorBranch),
                branche: database.ref(path).orderByChild('branche').equalTo(currentDirectorBranch),
                directorBranch: database.ref(path).orderByChild('directorBranch').equalTo(currentDirectorBranch)
            };
            const handlers = {};
            Object.keys(refs).forEach(field => {
                handlers[field] = snapshot => {
                    recordsByField[field] = snapshot.exists() ? (snapshot.val() || {}) : {};
                    emit();
                };
                refs[field].on('value', handlers[field], onError);
            });
            directorBranchSubscriptions[path] = () => {
                Object.keys(refs).forEach(field => refs[field].off('value', handlers[field]));
            };
            return directorBranchSubscriptions[path];
        }

        function lockDirectorBranchSelect(selectId, hideFilter = false) {
            const select = document.getElementById(selectId);
            if (!select) return;
            const branch = requireDirectorBranch();
            let option = Array.from(select.options).find(item => normalizeDirectorBranch(item.value) === branch);
            if (!option) {
                option = new Option(directorBranchLabel(), branch);
                select.add(option);
            }
            select.value = branch;
            Array.from(select.options).forEach(item => {
                item.hidden = normalizeDirectorBranch(item.value) !== branch;
                item.disabled = normalizeDirectorBranch(item.value) !== branch;
            });
            select.disabled = true;
            select.dataset.directorBranchLocked = 'true';
            select.setAttribute('aria-label', 'Branche attribuée à votre compte : ' + directorBranchLabel());
            if (hideFilter && select.parentElement) select.parentElement.style.display = 'none';
        }

        function applyDirectorBranchUI() {
            const branch = requireDirectorBranch();
            document.querySelectorAll("button.nav-btn[onclick*=\"showSection('branches')\"]").forEach(button => button.remove());
            const branchSection = document.getElementById('branches');
            if (branchSection) branchSection.remove();
            ['filterBranch', 'filterStudentBranch', 'reportBranch', 'galleryBranch'].forEach(id => lockDirectorBranchSelect(id, true));
            ['activeBranch', 'newUserBranch', 'secretaryBranch', 'teacherBranch', 'editTeacherBranch',
             'accountantBranch', 'studentBranch', 'feesBranch'].forEach(id => lockDirectorBranchSelect(id, false));
            ['branchesChart', 'paymentsByBranchChart'].forEach(id => {
                const canvas = document.getElementById(id);
                if (canvas) {
                    const wrapper = canvas.closest('.col-md-6') || canvas.closest('.card-modern');
                    if (wrapper) wrapper.remove();
                }
            });
            ['kacyiruUsers', 'kimisagaraUsers', 'gisoziMaternelleUsers', 'gisoziPrimaireUsers',
             'kacyiruStudents', 'kimisagaraStudents', 'gisoziMaternelleStudents', 'gisoziPrimaireStudents'].forEach(id => {
                const element = document.getElementById(id);
                if (element) {
                    const card = element.closest('.branch-card') || element.closest('.stat-card');
                    if (card) card.remove();
                }
            });
            const dashboardTitle = document.querySelector('#dashboard .card-header-modern .card-title');
            if (dashboardTitle) dashboardTitle.innerHTML = '<i class="fas fa-chart-line"></i> Tableau de bord — ' + directorBranchLabel();
            const reportBranch = document.getElementById('reportBranch');
            if (reportBranch) reportBranch.value = branch;
            console.info('🔒 Portail Directeur limité à :', branch);
        }

        function escapeDirectorHtml(value) {
            return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            }[char]));
        }

        // Vérifier l'authentification au chargement
        // En mode "SESSION", deux personnes peuvent rester connectées dans deux onglets/fenêtres
        auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).then(() => {
            auth.onAuthStateChanged(async (user) => {
                console.log('État d\'authentification:', user ? 'Connecté' : 'Déconnecté');
                if (user) {
                    currentUser = user;
                    // Charger les données du directeur
                    loadDirectorData(user.uid);
                } else {
                    // Rediriger vers Auth.html si pas authentifié
                    window.location.href = 'Auth.html';
                }
            });
        }).catch((err) => {
            console.warn('setPersistence(Session) impossible, fallback local:', err);
            auth.onAuthStateChanged(async (user) => {
                console.log('État d\'authentification:', user ? 'Connecté' : 'Déconnecté');
                if (user) {
                    currentUser = user;
                    loadDirectorData(user.uid);
                } else {
                    window.location.href = 'Auth.html';
                }
            });
        });

                // [Old logout function removed - now defined in <head> section]

        // Initialiser la structure de la base de données
        function initializeDatabaseStructure() {
            // Ne jamais lire ni initialiser la racine Firebase depuis un compte Directeur :
            // la racine contient les données de toutes les branches et le schéma est géré
            // par l'administration IT / les migrations contrôlées.
            console.info('Structure Firebase existante conservée; initialisation globale désactivée dans le portail Directeur.');
        }

        // Charger les données du directeur depuis Firebase
        async function loadDirectorData(uid) {
            try {
                // Les comptes créés depuis IT.html sont d'abord enregistrés
                // dans users/{uid}. Les anciens comptes Directeur peuvent aussi
                // posséder un profil séparé dans directors/{uid}.
                const directorRef = database.ref('directors/' + uid);
                const userRef = database.ref('users/' + uid);
                const [directorSnapshot, userSnapshot] = await Promise.all([
                    directorRef.once('value'),
                    userRef.once('value')
                ]);

                let profileRef = directorRef;
                if (!directorSnapshot.exists()) {
                    if (!userSnapshot.exists()) {
                        throw new Error('Aucun profil trouvé dans directors/ ni users/ pour ce compte.');
                    }

                    const userProfile = userSnapshot.val() || {};
                    const normalizedRole = String(userProfile.role || '').toLowerCase().trim().split(' ').join('');

                    if (!['directeur', 'director', 'admin', 'administrateur'].includes(normalizedRole)) {
                        throw new Error('Ce compte ne possède pas le rôle Directeur autorisé.');
                    }

                    console.info('Profil Directeur chargé depuis users/' + uid + ' (compte créé via IT.html).');
                    profileRef = userRef;
                }

                if (window.__directorProfileListenerUid === uid) return;
                window.__directorProfileListenerUid = uid;
                profileRef.on('value', async (snapshot) => {
                    if (!snapshot.exists()) {
                        console.error('Le profil du Directeur a été supprimé pendant la session.');
                        showNotification('Erreur', 'Profil Directeur introuvable. Contactez l’administrateur IT.', 'error');
                        return;
                    }

                    const rawProfile = snapshot.val() || {};
                    currentUserData = {
                        ...rawProfile,
                        name: rawProfile.name || rawProfile.nom || rawProfile.fullName || 'Directeur',
                        email: rawProfile.email || (auth.currentUser && auth.currentUser.email) || '',
                        role: rawProfile.role || 'Directeur',
                        branch: getDirectorBranchFromProfile(rawProfile) || getDirectorBranchFromProfile(userSnapshot.exists() ? userSnapshot.val() : null),
                        branche: rawProfile.branche || (userSnapshot.exists() && userSnapshot.val().branche) || '',
                        niveau: rawProfile.niveau || rawProfile.educationLevel || (userSnapshot.exists() && (userSnapshot.val().niveau || userSnapshot.val().educationLevel)) || '',
                        educationLevel: rawProfile.educationLevel || rawProfile.niveau || (userSnapshot.exists() && (userSnapshot.val().educationLevel || userSnapshot.val().niveau)) || '',
                    };

                    // Le compte Directeur est strictement rattaché à une seule branche.
                    // En cas de branche absente ou inconnue, aucun module métier ne se charge.
                    currentDirectorBranch = getDirectorBranchFromProfile(currentUserData);
                    if (!currentDirectorBranch) {
                        console.error('Compte Directeur sans branche valide : accès aux données bloqué.');
                        showNotification('Accès bloqué', 'Votre compte Directeur ne possède pas une branche valide. Contactez l’administrateur IT.', 'error');
                        return;
                    }
                    applyDirectorBranchUI();

                    const nameEl = document.getElementById('directorName');
                    if (nameEl) nameEl.textContent = currentUserData.name;
                    const roleEl = document.getElementById('userRole');
                    if (roleEl) roleEl.textContent = currentUserData.role;
                    const profileNameEl = document.getElementById('directorProfileName');
                    if (profileNameEl) profileNameEl.value = currentUserData.name || '';
                    const profileEmailEl = document.getElementById('directorProfileEmail');
                    if (profileEmailEl) profileEmailEl.value = currentUserData.email || '';
                    const newEmailEl = document.getElementById('directorNewEmail');
                    if (newEmailEl) newEmailEl.value = (auth.currentUser && auth.currentUser.email) || currentUserData.email || '';

                    initializeDatabaseStructure();

                    if (!isInitialized) {
                        isInitialized = true;
                        await loadClassesDataFromFirebase();
                        if (!window.__canonicalClassesListener) {
                            window.__canonicalClassesListener = true;
                            listenDirectorBranchData('classes', () => loadClassesDataFromFirebase());
                            database.ref('schoolSettings/activeAcademicYear').on('value', () => loadClassesDataFromFirebase());
                        }
                        loadDashboardData();
                        loadAllUsers();
                        loadStudents();
                        loadSecretaries();
                        loadTeachers();
                        loadAccountants();
                        loadFinancialData();
                        loadExpensesBreakdown();
                        loadAcademicData();
                        loadGallery();
                        loadMessages();
                    }
                }, (error) => {
                    console.error('Erreur lors de la lecture des données du Directeur:', error);
                    showNotification('Erreur', 'Impossible de charger vos données: ' + error.message, 'error');
                });
            } catch (error) {
                console.error('Erreur loadDirectorData:', error);
                showNotification('Erreur de profil', error.message, 'error');
                // Ne pas déconnecter un utilisateur authentifié simplement parce
                // que son profil n'existe pas dans l'ancien nœud directors/.
            }
        }

        // Afficher une section
        function showSection(sectionId) {
            // Masquer toutes les sections
            document.querySelectorAll('.section').forEach(section => {
                section.classList.remove('active');
            });

            // Désactiver tous les boutons de navigation
            document.querySelectorAll('.nav-btn').forEach(btn => {
                btn.classList.remove('active');
            });

            // Activer la section demandée
            document.getElementById(sectionId).classList.add('active');

            // Activer le bouton correspondant
            document.querySelectorAll('.nav-btn').forEach(btn => {
                if (btn.onclick && btn.onclick.toString().includes(sectionId)) {
                    btn.classList.add('active');
                }
            });
        }

        // Rafraîchir le tableau de bord
        function refreshDashboard() {
            console.log('Rafraîchissement du tableau de bord...');
            loadDashboardData();
            loadAllUsers();
            loadStudents();
            loadSecretaries();
            loadTeachers();
            loadAccountants();
            loadFinancialData();
            loadRecentPayments();
            loadExpensesBreakdown();
            showNotification('Tableau de bord', 'Données actualisées avec succès', 'success');
        }

        // Fermer un modal
        function closeModal(modalId) {
            document.getElementById(modalId).style.display = 'none';
        }

        // Afficher le modal de création d'utilisateur
        function showCreateUserModal() {
            document.getElementById('createUserModal').style.display = 'flex';
        }

        // Afficher le modal de création de secrétaire
        function showCreateSecretaryModal() {
            document.getElementById('createSecretaryModal').style.display = 'flex';
        }


        /* ════════════════════════════════════════════════════
           CHARGER CLASSES DEPUIS FIREBASE
        ════════════════════════════════════════════════════ */
        async function loadClassesDataFromFirebase() {
            try {
                const [classesSnapshot, yearSnapshot] = await Promise.all([
                    database.ref('classes').once('value'),
                    database.ref('schoolSettings/activeAcademicYear').once('value')
                ]);
                const activeYear = String(yearSnapshot.val() || '').trim();
                const canonical = [];
                classesSnapshot.forEach(child => {
                    const c = child.val() || {};
                    const name = String(c.name || c.class || c.classe || child.key).trim();
                    const year = String(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '').trim();
                    if (!name) return;
                    if (activeYear && year && year !== activeYear) return;
                    if (c.active === false) return;
                    canonical.push({
                        id: child.key,
                        name,
                        niveau: c.level || c.niveau || '',
                        level: c.level || c.niveau || '',
                        branch: c.branch || c.branche || '',
                        capacity: c.capacity || 0,
                        academicYear: year || activeYear
                    });
                });
                classesData = {
                    maternelle: canonical.filter(c => /^N/i.test(c.name)),
                    primaire: canonical.filter(c => /^P/i.test(c.name)),
                    all: canonical
                };
                console.log('Canonical classes loaded:', canonical.length, activeYear);
            } catch (error) {
                console.error('Error loading canonical classes:', error);
                classesData = { maternelle: [], primaire: [], all: [] };
            }
        }

        /* ════════════════════════════════════════════════════
           REMPLIR LE SELECT DES CLASSES DE MANIÈRE DYNAMIQUE
        ════════════════════════════════════════════════════ */
        function populateTeacherClassSelect() {
            const classSelect = document.getElementById('teacherClass');
            if (!classSelect) return;

            // Vider le select
            classSelect.innerHTML = '';

            // Créer optgroup pour Maternelle
            if (classesData.maternelle && classesData.maternelle.length > 0) {
                const matOptgroup = document.createElement('optgroup');
                matOptgroup.label = 'NURSERY (MATERNELLE)';

                classesData.maternelle.forEach(classe => {
                    const option = document.createElement('option');
                    option.value = classe.id || classe.niveau;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    matOptgroup.appendChild(option);
                });

                classSelect.appendChild(matOptgroup);
            }

            // Créer optgroup pour Primaire
            if (classesData.primaire && classesData.primaire.length > 0) {
                const primOptgroup = document.createElement('optgroup');
                primOptgroup.label = 'PRIMAIRE';

                classesData.primaire.forEach(classe => {
                    const option = document.createElement('option');
                    option.value = classe.id || classe.niveau;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    primOptgroup.appendChild(option);
                });

                classSelect.appendChild(primOptgroup);
            }

            console.log('✅ Select des classes rempli dynamiquement');
        }

        // Afficher le modal de création d'enseignant
        function showCreateTeacherModal() {
            populateTeacherClassSelect();  // Remplir les classes de manière dynamique
            document.getElementById('createTeacherModal').style.display = 'flex';
        }

        // Afficher le modal de création de comptable
        function showCreateAccountantModal() {
            document.getElementById('createAccountantModal').style.display = 'flex';
        }


        /* ════════════════════════════════════════════════════
           REMPLIR LE SELECT DE FILTRE DES CLASSES POUR LES ÉLÈVES
        ════════════════════════════════════════════════════ */
        function populateFilterStudentClassSelect() {
            const classSelect = document.getElementById('filterStudentClass');
            if (!classSelect) return;

            // Garder l'option par défaut
            const defaultOption = classSelect.querySelector('option[value=""]');
            classSelect.innerHTML = '';
            if (defaultOption) {
                classSelect.appendChild(defaultOption);
            }

            // Créer optgroup pour Maternelle
            if (classesData.maternelle && classesData.maternelle.length > 0) {
                const matOptgroup = document.createElement('optgroup');
                matOptgroup.label = 'NURSERY (MATERNELLE)';

                classesData.maternelle.forEach(classe => {
                    const option = document.createElement('option');
                    option.value = classe.id || classe.niveau;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    matOptgroup.appendChild(option);
                });

                classSelect.appendChild(matOptgroup);
            }

            // Créer optgroup pour Primaire
            if (classesData.primaire && classesData.primaire.length > 0) {
                const primOptgroup = document.createElement('optgroup');
                primOptgroup.label = 'PRIMAIRE';

                classesData.primaire.forEach(classe => {
                    const option = document.createElement('option');
                    option.value = classe.id || classe.niveau;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    primOptgroup.appendChild(option);
                });

                classSelect.appendChild(primOptgroup);
            }

            console.log('✅ Select de filtre des classes élèves rempli dynamiquement');
        }

        /* ════════════════════════════════════════════════════
           REMPLIR LE SELECT DES CLASSES POUR LES ÉLÈVES
        ════════════════════════════════════════════════════ */
        function populateStudentClassSelect() {
            const classSelect = document.getElementById('studentClass');
            if (!classSelect) return;

            // Garder l'option par défaut
            const defaultOption = classSelect.querySelector('option[value=""]');
            classSelect.innerHTML = '';
            if (defaultOption) {
                classSelect.appendChild(defaultOption);
            }

            // Créer optgroup pour Maternelle
            if (classesData.maternelle && classesData.maternelle.length > 0) {
                const matOptgroup = document.createElement('optgroup');
                matOptgroup.label = 'NURSERY (MATERNELLE)';

                classesData.maternelle.forEach(classe => {
                    const option = document.createElement('option');
                    option.value = classe.id || classe.niveau;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    matOptgroup.appendChild(option);
                });

                classSelect.appendChild(matOptgroup);
            }

            // Créer optgroup pour Primaire
            if (classesData.primaire && classesData.primaire.length > 0) {
                const primOptgroup = document.createElement('optgroup');
                primOptgroup.label = 'PRIMAIRE';

                classesData.primaire.forEach(classe => {
                    const option = document.createElement('option');
                    option.value = classe.id || classe.niveau;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    primOptgroup.appendChild(option);
                });

                classSelect.appendChild(primOptgroup);
            }

            console.log('✅ Select des classes élèves rempli dynamiquement');
        }

        // Afficher le modal de création d'élève
        function showCreateStudentModal() {
            populateStudentClassSelect();  // Remplir les classes de manière dynamique
            const branchInput=document.getElementById('studentBranch'); if(branchInput){branchInput.disabled=false;branchInput.value=requireDirectorBranch();}
            const classInput=document.getElementById('studentClass'); if(classInput)classInput.disabled=false;
            const title=document.querySelector('#createStudentModal .modal-title');if(title)title.textContent='Ajouter Nouvel Élève';
            document.getElementById('createStudentModal').style.display = 'flex';
        }

        // Afficher le modal de configuration des frais
        function showConfigureFeesModal() {
            document.getElementById('configureFeesModal').style.display = 'flex';
        }

        // Afficher le modal de configuration payroll
        function showConfigurePayrollModal() {
            document.getElementById('configurePayrollModal').style.display = 'flex';
        }

        // Créer un nouvel utilisateur
        function createNewUser() {
            const name = document.getElementById('newUserName').value;
            const email = document.getElementById('newUserEmail').value;
            const role = document.getElementById('newUserRole').value;
            const branch = document.getElementById('newUserBranch').value;
            const phone = document.getElementById('newUserPhone').value;
            const department = document.getElementById('newUserDepartment').value;
            const password = document.getElementById('newUserPassword').value;
            const passwordConfirm = document.getElementById('newUserPasswordConfirm').value;

            if (!name || !email || !role || !branch || !phone || !department || !password || !passwordConfirm) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires (*)', 'error');
                return;
            }

            if (password !== passwordConfirm) {
                showNotification('Erreur', 'Les mots de passe ne correspondent pas', 'error');
                return;
            }

            if (password.length < 6) {
                showNotification('Erreur', 'Le mot de passe doit contenir au moins 6 caractères', 'error');
                return;
            }

            // Créer l'utilisateur dans Firebase Auth
            createAccountWithEmailVerification(email, password)
                .then(async (userCredential) => {
                    const uid = userCredential.user.uid;
                    const verificationSentAt = new Date().toISOString();

                    // Structure des données utilisateur
                    const userData = {
                        name: name,
                        email: email,
                        role: role,
                        branch: branch,
                        phone: phone,
                        department: department,
                        status: 'active',
                        emailVerified: false,
                        verificationEmailSentAt: verificationSentAt,
                        createdAt: new Date().toISOString(),
                        createdBy: currentUser.email,
                        uid: uid
                    };

                    try {
                        // 1. Ajouter dans la collection générale users
                        await database.ref('users/' + uid).set(userData);

                        // 2. Ajouter dans la collection spécifique selon le rôle
                        if (role === 'teacher') {
                            await database.ref('teachers/' + uid).set(userData);
                        } else if (role === 'secretary') {
                            await database.ref('secretaries/' + uid).set(userData);
                        } else if (role === 'accountant') {
                            await database.ref('accountants/' + uid).set(userData);
                        }

                        // 3. Ajouter une activité de journalisation
                        const activityData = {
                            user: currentUserData.name || 'Directeur',
                            action: `Création d'un ${role}: ${name}`,
                            date: new Date().toLocaleDateString('fr-FR'),
                            time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                            timestamp: Date.now()
                        };

                        await database.ref('activities').push().set(activityData);
                        const alertResult = await notifyAccountCreation({
                            name,
                            email,
                            role,
                            createdBy: currentUser.email,
                            source: 'Directeur',
                            verificationSent: true
                        });

                        // 4. Fermer le modal et réinitialiser le formulaire
                        closeModal('createUserModal');
                        document.getElementById('newUserName').value = '';
                        document.getElementById('newUserEmail').value = '';
                        document.getElementById('newUserPhone').value = '';
                        document.getElementById('newUserDepartment').value = '';
                        document.getElementById('newUserPassword').value = '';
                        document.getElementById('newUserPasswordConfirm').value = '';

                        // 5. Recharger les données
                        loadAllUsers();
                        loadDashboardData();

                        const successMessage = alertResult.success
                            ? `Utilisateur ${name} créé avec succès. Email de vérification envoyé.`
                            : `Utilisateur ${name} créé avec succès. Email de vérification envoyé, mais l'alerte admin a échoué.`;
                        showNotification('Succès', successMessage, alertResult.success ? 'success' : 'warning');

                    } catch (error) {
                        console.error('Erreur lors de l\'ajout des données utilisateur:', error);
                        showNotification('Erreur', 'Erreur lors de la sauvegarde des données', 'error');
                    }
                })
                .catch((error) => {
                    console.error('Erreur lors de la création de l\'utilisateur:', error);
                    let errorMessage = 'Erreur lors de la création de l\'utilisateur';
                    if (error.code === 'auth/email-already-in-use') {
                        errorMessage = 'Cet email est déjà utilisé';
                    } else if (error.code === 'auth/invalid-email') {
                        errorMessage = 'Email invalide';
                    } else if (error.code === 'auth/weak-password') {
                        errorMessage = 'Mot de passe trop faible';
                    }
                    showNotification('Erreur', errorMessage, 'error');
                });
        }

        // Créer un nouveau secrétaire
        function createNewSecretary() {
            const name = document.getElementById('secretaryName').value;
            const email = document.getElementById('secretaryEmail').value;
            const branch = document.getElementById('secretaryBranch').value;
            const phone = document.getElementById('secretaryPhone').value;
            const department = document.getElementById('secretaryDepartment').value;
            const password = document.getElementById('secretaryPassword').value;
            const passwordConfirm = document.getElementById('secretaryConfirmPassword').value;

            if (!name || !email || !branch || !phone || !department || !password || !passwordConfirm) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires (*)', 'error');
                return;
            }

            if (password !== passwordConfirm) {
                showNotification('Erreur', 'Les mots de passe ne correspondent pas', 'error');
                return;
            }

            // Créer l'utilisateur dans Firebase Auth
            createAccountWithEmailVerification(email, password)
                .then(async (userCredential) => {
                    const uid = userCredential.user.uid;
                    const verificationSentAt = new Date().toISOString();

                    const secretaryData = {
                        name: name,
                        email: email,
                        role: 'secretary',
                        branch: branch,
                        phone: phone,
                        department: department,
                        status: 'active',
                        emailVerified: false,
                        verificationEmailSentAt: verificationSentAt,
                        createdAt: new Date().toISOString(),
                        createdBy: currentUser.email,
                        uid: uid
                    };

                    try {
                        await database.ref('users/' + uid).set(secretaryData);
                        await database.ref('secretaries/' + uid).set(secretaryData);

                        // Ajouter une activité
                        const activityData = {
                            user: currentUserData.name || 'Directeur',
                            action: `Création d'un secrétaire: ${name}`,
                            date: new Date().toLocaleDateString('fr-FR'),
                            time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                            timestamp: Date.now()
                        };

                        await database.ref('activities').push().set(activityData);
                        const alertResult = await notifyAccountCreation({
                            name,
                            email,
                            role: 'secretary',
                            createdBy: currentUser.email,
                            source: 'Directeur',
                            verificationSent: true
                        });

                        showNotification('Succès', alertResult.success ? `Secrétaire ${name} créé avec succès. Email de vérification envoyé.` : `Secrétaire ${name} créé avec succès. Email de vérification envoyé, alerte admin non envoyée.`, alertResult.success ? 'success' : 'warning');
                        closeModal('createSecretaryModal');

                        // Réinitialiser le formulaire
                        document.getElementById('secretaryName').value = '';
                        document.getElementById('secretaryEmail').value = '';
                        document.getElementById('secretaryPhone').value = '';
                        document.getElementById('secretaryDepartment').value = '';
                        document.getElementById('secretaryPassword').value = '';
                        document.getElementById('secretaryConfirmPassword').value = '';

                        // Recharger les secrétaires
                        loadSecretaries();
                        loadDashboardData();
                    } catch (error) {
                        console.error('Erreur:', error);
                        showNotification('Erreur', 'Erreur lors de la sauvegarde', 'error');
                    }
                })
                .catch((error) => {
                    console.error('Erreur:', error);
                    let errorMessage = 'Erreur lors de la création';
                    if (error.code === 'auth/email-already-in-use') {
                        errorMessage = 'Cet email est déjà utilisé';
                    }
                    showNotification('Erreur', errorMessage, 'error');
                });
        }

        // Créer un nouvel enseignant
        function createNewTeacher() {
            const name = document.getElementById('teacherName').value;
            const email = document.getElementById('teacherEmail').value;
            const branch = document.getElementById('teacherBranch').value;
            const phone = document.getElementById('teacherPhone').value;
            const section = document.getElementById('teacherSection').value;
            const teacherClass = document.getElementById('teacherClass').value;
            const password = document.getElementById('teacherPassword').value;
            const passwordConfirm = document.getElementById('teacherConfirmPassword').value;

            if (!name || !email || !branch || !phone || !section || !teacherClass || !password || !passwordConfirm) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires (*)', 'error');
                return;
            }

            if (password !== passwordConfirm) {
                showNotification('Erreur', 'Les mots de passe ne correspondent pas', 'error');
                return;
            }

            createAccountWithEmailVerification(email, password)
                .then(async (userCredential) => {
                    const uid = userCredential.user.uid;
                    const verificationSentAt = new Date().toISOString();

                    const teacherData = {
                        name: name,
                        email: email,
                        role: 'teacher',
                        branch: branch,
                        phone: phone,
                        section: section,
                        class: teacherClass,
                        status: 'active',
                        emailVerified: false,
                        verificationEmailSentAt: verificationSentAt,
                        createdAt: new Date().toISOString(),
                        createdBy: currentUser.email,
                        uid: uid
                    };

                    try {
                        await database.ref('users/' + uid).set(teacherData);
                        await database.ref('teachers/' + uid).set(teacherData);

                        // Ajouter une activité
                        const activityData = {
                            user: currentUserData.name || 'Directeur',
                            action: `Création d'un enseignant: ${name}`,
                            date: new Date().toLocaleDateString('fr-FR'),
                            time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                            timestamp: Date.now()
                        };

                        await database.ref('activities').push().set(activityData);
                        const alertResult = await notifyAccountCreation({
                            name,
                            email,
                            role: 'teacher',
                            createdBy: currentUser.email,
                            source: 'Directeur',
                            verificationSent: true
                        });

                        showNotification('Succès', alertResult.success ? `Enseignant ${name} créé avec succès. Email de vérification envoyé.` : `Enseignant ${name} créé avec succès. Email de vérification envoyé, alerte admin non envoyée.`, alertResult.success ? 'success' : 'warning');
                        closeModal('createTeacherModal');

                        // Réinitialiser le formulaire
                        document.getElementById('teacherName').value = '';
                        document.getElementById('teacherEmail').value = '';
                        document.getElementById('teacherPhone').value = '';
                        document.getElementById('teacherPassword').value = '';
                        document.getElementById('teacherConfirmPassword').value = '';

                        loadTeachers();
                        loadDashboardData();
                    } catch (error) {
                        console.error('Erreur:', error);
                        showNotification('Erreur', 'Erreur lors de la sauvegarde', 'error');
                    }
                })
                .catch((error) => {
                    console.error('Erreur:', error);
                    let errorMessage = 'Erreur lors de la création';
                    if (error.code === 'auth/email-already-in-use') {
                        errorMessage = 'Cet email est déjà utilisé';
                    }
                    showNotification('Erreur', errorMessage, 'error');
                });
        }

        // Variable pour stocker l'UID de l'enseignant en cours de modification
        let currentEditingTeacherUid = null;


        /* ════════════════════════════════════════════════════
           REMPLIR LE SELECT DES CLASSES POUR L'ÉDITION
        ════════════════════════════════════════════════════ */
        function populateEditTeacherClassSelect(selectedClasses = []) {
            const classSelect = document.getElementById('editTeacherClass');
            if (!classSelect) return;

            // Vider le select
            classSelect.innerHTML = '';

            // Créer optgroup pour Maternelle
            if (classesData.maternelle && classesData.maternelle.length > 0) {
                const matOptgroup = document.createElement('optgroup');
                matOptgroup.label = 'NURSERY (MATERNELLE)';

                classesData.maternelle.forEach(classe => {
                    const option = document.createElement('option');
                    const classValue = classe.id || classe.niveau;
                    option.value = classValue;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    option.selected = selectedClasses.includes(classValue);
                    matOptgroup.appendChild(option);
                });

                classSelect.appendChild(matOptgroup);
            }

            // Créer optgroup pour Primaire
            if (classesData.primaire && classesData.primaire.length > 0) {
                const primOptgroup = document.createElement('optgroup');
                primOptgroup.label = 'PRIMAIRE';

                classesData.primaire.forEach(classe => {
                    const option = document.createElement('option');
                    const classValue = classe.id || classe.niveau;
                    option.value = classValue;
                    option.textContent = classe.name || classe.id || classe.niveau;
                    option.selected = selectedClasses.includes(classValue);
                    primOptgroup.appendChild(option);
                });

                classSelect.appendChild(primOptgroup);
            }

            console.log('✅ Select d\'édition des classes rempli dynamiquement');
        }

        // Fonction pour charger les données de l'enseignant dans le formulaire d'édition
        function editTeacher(uid) {
            currentEditingTeacherUid = uid;

            // Récupérer les données de l'enseignant
            const teacher = teachersData.find(t => t.uid === uid);

            if (!teacher) {
                showNotification('Erreur', 'Enseignant non trouvé', 'error');
                return;
            }

            // Remplir le formulaire d'édition
            document.getElementById('editTeacherName').value = teacher.name || '';
            document.getElementById('editTeacherEmail').value = teacher.email || '';
            document.getElementById('editTeacherBranch').value = teacher.branch || '';
            document.getElementById('editTeacherPhone').value = teacher.phone || '';
            document.getElementById('editTeacherSection').value = teacher.section || '';
            document.getElementById('editTeacherStatus').value = teacher.status || 'active';

            // Préparer les classes sélectionnées
            const classes = Array.isArray(teacher.class) ? teacher.class : (teacher.class ? teacher.class.split(',').map(c => c.trim()) : []);

            // Remplir le select avec les classes et pré-sélectionner celles de l'enseignant
            populateEditTeacherClassSelect(classes);

            // Ouvrir le modal
            document.getElementById('editTeacherModal').style.display = 'flex';
        }

        // Fonction pour mettre à jour l'enseignant dans Firebase
        function updateTeacher() {
            const name = document.getElementById('editTeacherName').value;
            const branch = document.getElementById('editTeacherBranch').value;
            const phone = document.getElementById('editTeacherPhone').value;
            const section = document.getElementById('editTeacherSection').value;
            const status = document.getElementById('editTeacherStatus').value;

            const classSelect = document.getElementById('editTeacherClass');
            const selectedClasses = Array.from(classSelect.selectedOptions).map(option => option.value);

            if (!name || !branch || !phone || !section || selectedClasses.length === 0) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires (*)', 'error');
                return;
            }

            if (!currentEditingTeacherUid) {
                showNotification('Erreur', 'Aucun enseignant sélectionné', 'error');
                return;
            }

            // Préparer les données mises à jour
            const updatedData = {
                name: name,
                branch: branch,
                phone: phone,
                section: section,
                class: selectedClasses.join(', '),
                status: status,
                updatedAt: new Date().toISOString(),
                updatedBy: currentUser.email
            };

            try {
                // Mettre à jour dans Firebase
                database.ref('teachers/' + currentEditingTeacherUid).update(updatedData);
                database.ref('users/' + currentEditingTeacherUid).update(updatedData);

                // Ajouter une activité
                const activityData = {
                    user: currentUserData.name || 'Directeur',
                    action: `Modification d'un enseignant: ${name}`,
                    date: new Date().toLocaleDateString('fr-FR'),
                    time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                    timestamp: Date.now()
                };

                database.ref('activities').push().set(activityData);

                showNotification('Succès', 'Enseignant modifié avec succès', 'success');
                closeModal('editTeacherModal');
                loadTeachers();

                currentEditingTeacherUid = null;
            } catch (error) {
                console.error('Erreur:', error);
                showNotification('Erreur', 'Erreur lors de la modification', 'error');
            }
        }

        // Créer un nouveau comptable
        function createNewAccountant() {
            const name = document.getElementById('accountantName').value;
            const email = document.getElementById('accountantEmail').value;
            const branch = document.getElementById('accountantBranch').value;
            const phone = document.getElementById('accountantPhone').value;
            const department = document.getElementById('accountantDepartment').value;
            const password = document.getElementById('accountantPassword').value;
            const passwordConfirm = document.getElementById('accountantConfirmPassword').value;

            if (!name || !email || !branch || !phone || !department || !password || !passwordConfirm) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires (*)', 'error');
                return;
            }

            if (password !== passwordConfirm) {
                showNotification('Erreur', 'Les mots de passe ne correspondent pas', 'error');
                return;
            }

            createAccountWithEmailVerification(email, password)
                .then(async (userCredential) => {
                    const uid = userCredential.user.uid;
                    const verificationSentAt = new Date().toISOString();

                    const accountantData = {
                        name: name,
                        email: email,
                        role: 'accountant',
                        branch: branch,
                        phone: phone,
                        department: department,
                        status: 'active',
                        emailVerified: false,
                        verificationEmailSentAt: verificationSentAt,
                        createdAt: new Date().toISOString(),
                        createdBy: currentUser.email,
                        uid: uid
                    };

                    try {
                        await database.ref('users/' + uid).set(accountantData);
                        await database.ref('accountants/' + uid).set(accountantData);

                        // Ajouter une activité
                        const activityData = {
                            user: currentUserData.name || 'Directeur',
                            action: `Création d'un comptable: ${name}`,
                            date: new Date().toLocaleDateString('fr-FR'),
                            time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                            timestamp: Date.now()
                        };

                        await database.ref('activities').push().set(activityData);
                        const alertResult = await notifyAccountCreation({
                            name,
                            email,
                            role: 'accountant',
                            createdBy: currentUser.email,
                            source: 'Directeur',
                            verificationSent: true
                        });

                        showNotification('Succès', alertResult.success ? `Comptable ${name} créé avec succès. Email de vérification envoyé.` : `Comptable ${name} créé avec succès. Email de vérification envoyé, alerte admin non envoyée.`, alertResult.success ? 'success' : 'warning');
                        closeModal('createAccountantModal');

                        // Réinitialiser le formulaire
                        document.getElementById('accountantName').value = '';
                        document.getElementById('accountantEmail').value = '';
                        document.getElementById('accountantPhone').value = '';
                        document.getElementById('accountantDepartment').value = '';
                        document.getElementById('accountantPassword').value = '';
                        document.getElementById('accountantConfirmPassword').value = '';

                        loadAccountants();
                        loadDashboardData();
                    } catch (error) {
                        console.error('Erreur:', error);
                        showNotification('Erreur', 'Erreur lors de la sauvegarde', 'error');
                    }
                })
                .catch((error) => {
                    console.error('Erreur:', error);
                    let errorMessage = 'Erreur lors de la création';
                    if (error.code === 'auth/email-already-in-use') {
                        errorMessage = 'Cet email est déjà utilisé';
                    }
                    showNotification('Erreur', errorMessage, 'error');
                });
        }

        // Créer un nouvel élève
        // Toggle functions for conditional fields
        function toggleRegistrationFee() {
            const checked = document.getElementById('studentRegisteredThisTrimester').checked;
            document.getElementById('registrationFeeGroup').style.display = checked ? 'block' : 'none';
            if (!checked) {
                document.getElementById('studentRegistrationFee').value = '';
            }
        }

        function toggleCoachingFee() {
            const checked = document.getElementById('studentCoachingEnrolled').checked;
            document.getElementById('coachingFeeGroup').style.display = checked ? 'block' : 'none';
            if (!checked) {
                document.getElementById('studentCoachingMonthlyFee').value = '';
            }
        }

        function toggleTransportFee() {
            const checked = document.getElementById('studentTransportEnrolled').checked;
            document.getElementById('transportFeeGroup').style.display = checked ? 'block' : 'none';
            if (!checked) {
                document.getElementById('studentTransportMonthlyFee').value = '';
            }
        }

        async function generateStudentUID(branchId, className, fullName) {
            const branchCodeMap = {
                kacyiru: 'KA',
                kimisagara: 'KI',
                gisozi_maternelle: 'GI',
                gisozi_primaire: 'GI'
            };

            const branchCode = branchCodeMap[branchId] || branchId.slice(0, 2).toUpperCase();
            const names = fullName.trim().split(/\s+/);
            const initials = `${(names[0] || 'X').charAt(0)}${(names[names.length - 1] || 'X').charAt(0)}`.toUpperCase();

            let uid;
            let exists = true;
            const studentRef = database.ref('students');

            while (exists) {
                const randomDigits = Math.floor(Math.random() * 1e8).toString().padStart(8, '0');
                uid = `EDF-${branchCode}-${className}-${initials}${randomDigits}`;
                const snapshot = await studentRef.orderByChild('reference').equalTo(uid).once('value');
                exists = snapshot.exists();
            }

            return uid;
        }

        async function createNewStudent() {
            const lastName = document.getElementById('studentLastName').value;
            const firstName = document.getElementById('studentFirstName').value;
            const birthDate = document.getElementById('studentBirthDate').value;
            const branch = document.getElementById('studentBranch').value;
            const studentClass = document.getElementById('studentClass').value;
            const parentPhone1 = document.getElementById('studentParentPhone1').value;
            const parentPhone2 = document.getElementById('studentParentPhone2').value || '';
            const parentEmail = document.getElementById('studentParentEmail').value || '';
            const address = document.getElementById('studentAddress').value || '';

            // New fields
            const registeredThisTrimester = document.getElementById('studentRegisteredThisTrimester').checked;
            const registrationFee = registeredThisTrimester ? parseFloat(document.getElementById('studentRegistrationFee').value) || 0 : 0;
            const coachingEnrolled = document.getElementById('studentCoachingEnrolled').checked;
            const coachingMonthlyFee = coachingEnrolled ? parseFloat(document.getElementById('studentCoachingMonthlyFee').value) || 0 : 0;
            const transportEnrolled = document.getElementById('studentTransportEnrolled').checked;
            const transportMonthlyFee = transportEnrolled ? parseFloat(document.getElementById('studentTransportMonthlyFee').value) || 0 : 0;

            if (!lastName || !firstName || !birthDate || !branch || !studentClass || !parentPhone1) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires (*)', 'error');
                return;
            }

            // Générer un matricule unique
            const matricule = 'EFS' + new Date().getFullYear() + Math.floor(Math.random() * 10000).toString().padStart(5, '0');

            // Mapper les noms de branches
            const branchNames = {
                'kacyiru': 'KACYIRU',
                'kimisagara': 'KIMISAGARA',
                'gisozi_maternelle': 'GISOZI MATERNELLE',
                'gisozi_primaire': 'GISOZI PRIMAIRE'
            };

            const studentReference = await generateStudentUID(branch, studentClass, `${firstName} ${lastName}`);

            const studentData = {
                matricule: matricule,
                reference: studentReference,
                fullName: `${firstName} ${lastName}`,
                lastName: lastName,
                firstName: firstName,
                dateOfBirth: birthDate,
                branch: branch,
                branchName: branchNames[branch] || branch,
                class: studentClass,
                parentPhone1: parentPhone1,
                parentPhone2: parentPhone2,
                parentEmail: parentEmail,
                address: address,
                status: 'active',
                createdAt: new Date().toISOString(),
                createdBy: currentUser.email,
                // New fields
                registeredThisTrimester: registeredThisTrimester,
                registrationFee: registrationFee,
                coachingEnrolled: coachingEnrolled,
                coachingMonthlyFee: coachingMonthlyFee,
                transportEnrolled: transportEnrolled,
                transportMonthlyFee: transportMonthlyFee
            };

            try {
                database.ref('students').push().set(studentData, (error) => {
                    if (error) {
                        console.error('Erreur:', error);
                        showNotification('Erreur', 'Erreur lors de la création', 'error');
                    } else {
                        // Ajouter une activité
                        const activityData = {
                            user: currentUserData.name || 'Directeur',
                            action: `Création d'un élève: ${firstName} ${lastName}`,
                            date: new Date().toLocaleDateString('fr-FR'),
                            time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                            timestamp: Date.now()
                        };

                        database.ref('activities').push().set(activityData);

                        showNotification('Succès', `Élève ${firstName} ${lastName} créé. ID permanent: ${studentReference}`, 'success');
                        closeModal('createStudentModal');

                        // Réinitialiser le formulaire
                        document.getElementById('studentLastName').value = '';
                        document.getElementById('studentFirstName').value = '';
                        document.getElementById('studentBirthDate').value = '';
                        document.getElementById('studentParentPhone1').value = '';
                        document.getElementById('studentParentPhone2').value = '';
                        document.getElementById('studentParentEmail').value = '';
                        document.getElementById('studentAddress').value = '';
                        document.getElementById('studentRegisteredThisTrimester').checked = false;
                        document.getElementById('studentRegistrationFee').value = '';
                        document.getElementById('studentCoachingEnrolled').checked = false;
                        document.getElementById('studentCoachingMonthlyFee').value = '';
                        document.getElementById('studentTransportEnrolled').checked = false;
                        document.getElementById('studentTransportMonthlyFee').value = '';
                        // Hide the conditional fields
                        document.getElementById('registrationFeeGroup').style.display = 'none';
                        document.getElementById('coachingFeeGroup').style.display = 'none';
                        document.getElementById('transportFeeGroup').style.display = 'none';

                        loadStudents();
                        loadDashboardData();
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
                showNotification('Erreur', error.message, 'error');
            }
        }

        // Sauvegarder la configuration des frais
        function saveFeesConfiguration() {
            const branch = document.getElementById('feesBranch').value;
            const trimester = document.getElementById('feesTrimester').value;
            const academicYear = document.getElementById('feesAcademicYear').value;

            if (!branch || !trimester || !academicYear) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires', 'error');
                return;
            }

            const feesConfig = {
                branch: branch,
                trimester: trimester,
                academicYear: academicYear,
                schoolFees: {
                    minervale: parseInt(document.getElementById('feeMinervale').value) || 150000,
                    transport: parseInt(document.getElementById('feeTransport').value) || 50000,
                    coaching: parseInt(document.getElementById('feeCoaching').value) || 80000,
                    uniform: parseInt(document.getElementById('feeUniform').value) || 30000
                },
                additionalFees: {
                    lunch: parseInt(document.getElementById('feeLunch').value) || 20000,
                    breakfast: parseInt(document.getElementById('feeBreakfast').value) || 10000,
                    schoolMaterial: parseInt(document.getElementById('feeSchoolMaterial').value) || 15000,
                    insurance: parseInt(document.getElementById('feeInsurance').value) || 10000
                },
                total: 0,
                createdAt: new Date().toISOString(),
                createdBy: currentUser.email
            };

            // Calculer le total
            feesConfig.total = Object.values(feesConfig.schoolFees).reduce((a, b) => a + b, 0) +
                              Object.values(feesConfig.additionalFees).reduce((a, b) => a + b, 0);

            try {
                const configKey = getFeesConfigKey(branch, trimester, academicYear);
                database.ref('feesConfiguration/' + configKey).set(feesConfig, (error) => {
                    if (error) {
                        console.error('Erreur:', error);
                        showNotification('Erreur', 'Erreur lors de la sauvegarde', 'error');
                    } else {
                        // Ajouter une activité
                        const activityData = {
                            user: currentUserData.name || 'Directeur',
                            action: `Configuration des frais pour ${branch} - T${trimester} ${academicYear}`,
                            date: new Date().toLocaleDateString('fr-FR'),
                            time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                            timestamp: Date.now()
                        };

                        database.ref('activities').push().set(activityData);

                        showNotification('Succès', `Configuration enregistrée pour ${branch} - T${trimester} ${academicYear}`, 'success');
                        closeModal('configureFeesModal');
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
                showNotification('Erreur', error.message, 'error');
            }
        }

        function getFeesConfigKey(branch, trimester, academicYear) {
            return `EDEN_FAMILY_SCHOOL_${branch.toUpperCase()}_${trimester}_${academicYear}`;
        }

        function loadFeesConfiguration() {
            const branch = document.getElementById('feesBranch').value;
            const trimester = document.getElementById('feesTrimester').value;
            const academicYear = document.getElementById('feesAcademicYear').value;

            if (!branch || !trimester || !academicYear) {
                return;
            }

            const configKey = getFeesConfigKey(branch, trimester, academicYear);
            database.ref('feesConfiguration/' + configKey).once('value', (snapshot) => {
                if (snapshot.exists()) {
                    populateFeesConfiguration(snapshot.val());
                } else {
                    // Fallback to old key format if needed
                    const fallbackKey = `${branch}_${trimester}_${academicYear}`;
                    database.ref('feesConfiguration/' + fallbackKey).once('value', (fallbackSnapshot) => {
                        if (fallbackSnapshot.exists()) {
                            populateFeesConfiguration(fallbackSnapshot.val());
                        } else {
                            clearFeesConfigurationFields();
                        }
                    });
                }
                // Apply branch-specific rules after loading
                applyBranchFeeRules(branch, trimester);
            });
        }

        function populateFeesConfiguration(config) {
            if (config.schoolFees) {
                document.getElementById('feeMinervale').value = config.schoolFees.minervale || '';
                document.getElementById('feeTransport').value = config.schoolFees.transport || '';
                document.getElementById('feeCoaching').value = config.schoolFees.coaching || '';
                document.getElementById('feeUniform').value = config.schoolFees.uniform || '';
            } else {
                document.getElementById('feeMinervale').value = '';
                document.getElementById('feeTransport').value = '';
                document.getElementById('feeCoaching').value = '';
                document.getElementById('feeUniform').value = '';
            }

            if (config.additionalFees) {
                document.getElementById('feeLunch').value = config.additionalFees.lunch || '';
                document.getElementById('feeBreakfast').value = config.additionalFees.breakfast || '';
                document.getElementById('feeSchoolMaterial').value = config.additionalFees.schoolMaterial || '';
                document.getElementById('feeInsurance').value = config.additionalFees.insurance || '';
            } else {
                document.getElementById('feeLunch').value = '';
                document.getElementById('feeBreakfast').value = '';
                document.getElementById('feeSchoolMaterial').value = '';
                document.getElementById('feeInsurance').value = '';
            }
        }

        function clearFeesConfigurationFields() {
            document.getElementById('feeMinervale').value = '';
            document.getElementById('feeTransport').value = '';
            document.getElementById('feeCoaching').value = '';
            document.getElementById('feeUniform').value = '';
            document.getElementById('feeLunch').value = '';
            document.getElementById('feeBreakfast').value = '';
            document.getElementById('feeSchoolMaterial').value = '';
            document.getElementById('feeInsurance').value = '';
        }

        function applyBranchFeeRules(branchId, trimester) {
            if (!branchId || !trimester) return;

            // Minervale (Fees) - always visible and required for all branches
            const minervaleGroup = document.getElementById('feeMinervale').closest('.form-group');
            minervaleGroup.style.display = 'block';
            document.getElementById('feeMinervale').required = true;

            // Breakfast - mandatory for kacyiru, kimisagara, gisozi_maternelle; hide for gisozi_primaire
            const breakfastGroup = document.getElementById('feeBreakfast').closest('.form-group');
            const breakfastInput = document.getElementById('feeBreakfast');
            if (['kacyiru', 'kimisagara', 'gisozi_maternelle'].includes(branchId)) {
                breakfastGroup.style.display = 'block';
                breakfastInput.required = true;
            } else {
                breakfastGroup.style.display = 'none';
                breakfastInput.required = false;
                breakfastInput.value = '';
            }

            // Lunch - mandatory for gisozi_primaire; hide for others
            const lunchGroup = document.getElementById('feeLunch').closest('.form-group');
            const lunchInput = document.getElementById('feeLunch');
            if (branchId === 'gisozi_primaire') {
                lunchGroup.style.display = 'block';
                lunchInput.required = true;
            } else {
                lunchGroup.style.display = 'none';
                lunchInput.required = false;
                lunchInput.value = '';
            }

            // School Supplies, Insurance, Uniform - mandatory in Trimester 1, optional in 2 and 3
            const schoolMaterialInput = document.getElementById('feeSchoolMaterial');
            const insuranceInput = document.getElementById('feeInsurance');
            const uniformInput = document.getElementById('feeUniform');

            const isTrimester1 = trimester === '1';
            schoolMaterialInput.required = isTrimester1;
            insuranceInput.required = isTrimester1;
            uniformInput.required = isTrimester1;

            // Coaching and Transport - always visible, optional
            const coachingGroup = document.getElementById('feeCoaching').closest('.form-group');
            const transportGroup = document.getElementById('feeTransport').closest('.form-group');
            coachingGroup.style.display = 'block';
            transportGroup.style.display = 'block';
            document.getElementById('feeCoaching').required = false;
            document.getElementById('feeTransport').required = false;
        }

        // Sauvegarder configuration payroll
        function savePayrollConfiguration() {
            showNotification('Info', 'Configuration payroll enregistrée', 'success');
            closeModal('configurePayrollModal');
        }

        // Charger le tableau de bord
        function loadDashboardData() {
            try {
                // Charger les utilisateurs
                const usersRef = database.ref('users');
                usersRef.once('value', (snapshot) => {
                    let totalUsers = 0, totalTeachers = 0, totalSecretaries = 0, totalAccountants = 0;

                    if (snapshot.exists()) {
                        const users = snapshot.val();
                        totalUsers = Object.keys(users).length;

                        Object.values(users).forEach(user => {
                            if (user.role === 'teacher') totalTeachers++;
                            else if (user.role === 'secretary') totalSecretaries++;
                            else if (user.role === 'accountant') totalAccountants++;
                        });
                    }

                    document.getElementById('totalUsers').textContent = totalUsers;
                    document.getElementById('totalTeachers').textContent = totalTeachers;
                    document.getElementById('totalSecretaries').textContent = totalSecretaries;
                    document.getElementById('totalAccountants').textContent = totalAccountants;
                });

                // Charger les élèves
                const studentsRef = database.ref('students');
                studentsRef.once('value', (snapshot) => {
                    let totalStudents = 0;
                    let branchCounts = {
                        kacyiru: 0, kimisagara: 0,
                        gisozi_maternelle: 0, gisozi_primaire: 0
                    };

                    if (snapshot.exists()) {
                        const students = snapshot.val();
                        totalStudents = Object.keys(students).length;

                        Object.values(students).forEach(student => {
                            if (student.branch && branchCounts.hasOwnProperty(student.branch)) {
                                branchCounts[student.branch]++;
                            }
                        });
                    }

                    document.getElementById('totalStudents').textContent = totalStudents;
                    document.getElementById('kacyiruStudents').textContent = branchCounts.kacyiru + ' élèves';
                    document.getElementById('kimisagaraStudents').textContent = branchCounts.kimisagara + ' élèves';
                    document.getElementById('gisoziMaternelleStudents').textContent = branchCounts.gisozi_maternelle + ' élèves';
                    document.getElementById('gisoziPrimaireStudents').textContent = branchCounts.gisozi_primaire + ' élèves';

                    // Initialiser les graphiques avec les vraies données
                    initializeChartsWithData(branchCounts);
                });

                // Charger les paiements pour le revenu
                const paymentsRef = database.ref('payments');
                paymentsRef.once('value', (snapshot) => {
                    let totalRevenue = 0;

                    if (snapshot.exists()) {
                        const payments = snapshot.val();
                        Object.values(payments).forEach(payment => {
                            if (payment.status === 'paid' && payment.amount) {
                                totalRevenue += parseInt(payment.amount) || 0;
                            }
                        });
                    }

                    document.getElementById('totalRevenue').textContent = totalRevenue.toLocaleString() + ' RWF';
                });

                // Charger les activités récentes depuis Firebase
                loadRecentActivity();

            } catch (error) {
                console.error('Erreur:', error);
                showNotification('Erreur', 'Erreur lors du chargement', 'error');
            }
        }

        // Initialiser les graphiques
        function initializeChartsWithData(branchCounts) {
            try {
                const usersRef = database.ref('users');
                usersRef.once('value', (snapshot) => {
                    let teachers = 0, secretaries = 0, accountants = 0;
                    let branchUsers = {kacyiru: 0, kimisagara: 0, gisozi_maternelle: 0, gisozi_primaire: 0};

                    if (snapshot.exists()) {
                        const users = snapshot.val();
                        Object.values(users).forEach(user => {
                            if (user.role === 'teacher') teachers++;
                            else if (user.role === 'secretary') secretaries++;
                            else if (user.role === 'accountant') accountants++;

                            if (user.branch && branchUsers.hasOwnProperty(user.branch)) {
                                branchUsers[user.branch]++;
                            }
                        });
                    }

                    // Mettre à jour les badges
                    document.getElementById('kacyiruUsers').textContent = branchUsers.kacyiru + ' utilisateurs';
                    document.getElementById('kimisagaraUsers').textContent = branchUsers.kimisagara + ' utilisateurs';
                    document.getElementById('gisoziMaternelleUsers').textContent = branchUsers.gisozi_maternelle + ' utilisateurs';
                    document.getElementById('gisoziPrimaireUsers').textContent = branchUsers.gisozi_primaire + ' utilisateurs';

                    // Graphique des rôles
                    const rolesCtx = document.getElementById('rolesChart');
                    if (rolesCtx) {
                        new Chart(rolesCtx.getContext('2d'), {
                            type: 'doughnut',
                            data: {
                                labels: ['Enseignants', 'Secrétaires', 'Comptables'],
                                datasets: [{
                                    data: [teachers, secretaries, accountants],
                                    backgroundColor: ['#10b981', '#f59e0b', '#7c3aed'],
                                    borderWidth: 2
                                }]
                            },
                            options: {
                                responsive: true,
                                plugins: {
                                    legend: { position: 'bottom' }
                                }
                            }
                        });
                    }

                    // Graphique des branches
                    const branchesCtx = document.getElementById('branchesChart');
                    if (branchesCtx) {
                        new Chart(branchesCtx.getContext('2d'), {
                            type: 'bar',
                            data: {
                                labels: ['KACYIRU', 'KIMISAGARA', 'GISOZI MAT', 'GISOZI PRI'],
                                datasets: [{
                                    label: 'Nombre d\'élèves',
                                    data: [
                                        branchCounts.kacyiru || 0,
                                        branchCounts.kimisagara || 0,
                                        branchCounts.gisozi_maternelle || 0,
                                        branchCounts.gisozi_primaire || 0
                                    ],
                                    backgroundColor: ['#3b82f6', '#ef4444', '#10b981', '#f59e0b']
                                }]
                            },
                            options: {
                                responsive: true,
                                scales: {
                                    y: { beginAtZero: true }
                                }
                            }
                        });
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Charger l'activité récente DEPUIS FIREBASE
        function loadRecentActivity() {
            try {
                const tbody = document.getElementById('recentActivity');
                if (!tbody) return;

                tbody.innerHTML = '';

                const activitiesRef = database.ref('activities');
                // Charger les 10 dernières activités triées par timestamp
                activitiesRef.orderByChild('timestamp').limitToLast(10).once('value', (snapshot) => {
                    if (snapshot.exists()) {
                        const activities = snapshot.val();
                        // Convertir en tableau et trier par timestamp décroissant
                        const activitiesArray = Object.values(activities).sort((a, b) => b.timestamp - a.timestamp);

                        activitiesArray.forEach(activity => {
                            const row = document.createElement('tr');
                            row.innerHTML = `
                                <td>${activity.user || 'Système'}</td>
                                <td>${activity.action || 'Action'}</td>
                                <td>${activity.date || 'N/A'}</td>
                                <td>${activity.time || 'N/A'}</td>
                            `;
                            tbody.appendChild(row);
                        });
                    } else {
                        // Aucune activité trouvée
                        const row = document.createElement('tr');
                        row.innerHTML = `
                            <td colspan="4" class="text-center text-muted">Aucune activité récente</td>
                        `;
                        tbody.appendChild(row);
                    }
                });
            } catch (error) {
                console.error('Erreur lors du chargement des activités:', error);
            }
        }

        // Charger tous les utilisateurs
        function loadAllUsers() {
            try {
                const usersRef = database.ref('users');
                usersRef.on('value', (snapshot) => {
                    usersData = [];
                    const tbody = document.getElementById('usersTable');

                    if (!tbody) return;

                    tbody.innerHTML = '';

                    if (snapshot.exists()) {
                        const users = snapshot.val();
                        Object.entries(users).forEach(([uid, user]) => {
                            // Exclure l'utilisateur directeur actuel
                            if (user.role === 'director') return;

                            usersData.push({ uid, ...user });

                            const roleLabels = {
                                'teacher': 'Enseignant',
                                'secretary': 'Secrétaire',
                                'accountant': 'Comptable',
                                'director': 'Directeur'
                            };

                            const branchNames = {
                                'kacyiru': 'KACYIRU',
                                'kimisagara': 'KIMISAGARA',
                                'gisozi_maternelle': 'GISOZI MATERNELLE',
                                'gisozi_primaire': 'GISOZI PRIMAIRE'
                            };

                            const row = document.createElement('tr');
                            row.innerHTML = `
                                <td>${user.name || 'N/A'}</td>
                                <td>${user.email || 'N/A'}</td>
                                <td><span class="badge-modern badge-primary">${roleLabels[user.role] || user.role}</span></td>
                                <td>${branchNames[user.branch] || user.branch || 'N/A'}</td>
                                <td>${user.phone || 'N/A'}</td>
                                <td><span class="badge-modern ${user.status === 'active' ? 'badge-success' : 'badge-danger'}">${user.status === 'active' ? 'Actif' : 'Inactif'}</span></td>
                                <td>${user.createdAt ? new Date(user.createdAt).toLocaleDateString('fr-FR') : 'N/A'}</td>
                                <td>
                                    <button class="btn-modern btn-primary-modern btn-sm"><i class="fas fa-edit"></i></button>
                                    <button class="btn-modern btn-danger-modern btn-sm" onclick="deleteUser('${uid}')"><i class="fas fa-trash"></i></button>
                                </td>
                            `;
                            tbody.appendChild(row);
                        });
                    }

                    if (tbody.children.length === 0) {
                        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Aucun utilisateur trouvé</td></tr>';
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Charger les secrétaires
        function loadSecretaries() {
            try {
                const secretariesRef = database.ref('secretaries');
                secretariesRef.on('value', (snapshot) => {
                    secretariesData = [];
                    const tbody = document.getElementById('secretariesTable');

                    if (!tbody) return;

                    tbody.innerHTML = '';

                    if (snapshot.exists()) {
                        const secretaries = snapshot.val();
                        Object.entries(secretaries).forEach(([uid, secretary]) => {
                            secretariesData.push({ uid, ...secretary });

                            const branchNames = {
                                'kacyiru': 'KACYIRU',
                                'kimisagara': 'KIMISAGARA',
                                'gisozi_maternelle': 'GISOZI MATERNELLE',
                                'gisozi_primaire': 'GISOZI PRIMAIRE'
                            };

                            const row = document.createElement('tr');
                            row.innerHTML = `
                                <td>${secretary.name || 'N/A'}</td>
                                <td>${secretary.email || 'N/A'}</td>
                                <td>${secretary.phone || 'N/A'}</td>
                                <td>${branchNames[secretary.branch] || secretary.branch || 'N/A'}</td>
                                <td>${secretary.department || 'Secrétariat'}</td>
                                <td><span class="badge-modern ${secretary.status === 'active' ? 'badge-success' : 'badge-danger'}">${secretary.status === 'active' ? 'Actif' : 'Inactif'}</span></td>
                                <td>
                                    <button class="btn-modern btn-primary-modern btn-sm"><i class="fas fa-edit"></i></button>
                                    <button class="btn-modern btn-danger-modern btn-sm" onclick="deleteSecretary('${uid}')"><i class="fas fa-trash"></i></button>
                                </td>
                            `;
                            tbody.appendChild(row);
                        });
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Charger les enseignants
        function loadTeachers() {
            try {
                const teachersRef = database.ref('teachers');
                teachersRef.on('value', (snapshot) => {
                    teachersData = [];
                    const tbody = document.getElementById('teachersTable');

                    if (!tbody) return;

                    tbody.innerHTML = '';

                    if (snapshot.exists()) {
                        const teachers = snapshot.val();
                        Object.entries(teachers).forEach(([uid, teacher]) => {
                            teachersData.push({ uid, ...teacher });

                            const branchNames = {
                                'kacyiru': 'KACYIRU',
                                'kimisagara': 'KIMISAGARA',
                                'gisozi_maternelle': 'GISOZI MATERNELLE',
                                'gisozi_primaire': 'GISOZI PRIMAIRE'
                            };

                            const row = document.createElement('tr');
                            row.innerHTML = `
                                <td>${teacher.name || 'N/A'}</td>
                                <td>${teacher.email || 'N/A'}</td>
                                <td>${teacher.phone || 'N/A'}</td>
                                <td>${branchNames[teacher.branch] || teacher.branch || 'N/A'}</td>
                                <td>${teacher.section === 'maternelle' ? 'Maternelle' : 'Primaire'}</td>
                                <td>${teacher.class || 'N/A'}</td>
                                <td><span class="badge-modern ${teacher.status === 'active' ? 'badge-success' : 'badge-danger'}">${teacher.status === 'active' ? 'Actif' : 'Inactif'}</span></td>
                                <td>
                                    <button class="btn-modern btn-primary-modern btn-sm" onclick="editTeacher('${uid}')"><i class="fas fa-edit"></i></button>
                                    <button class="btn-modern btn-danger-modern btn-sm" onclick="deleteTeacher('${uid}')"><i class="fas fa-trash"></i></button>
                                </td>
                            `;
                            tbody.appendChild(row);
                        });
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Charger les comptables
        function loadAccountants() {
            try {
                const accountantsRef = database.ref('accountants');
                accountantsRef.on('value', (snapshot) => {
                    accountantsData = [];
                    const tbody = document.getElementById('accountantsTable');

                    if (!tbody) return;

                    tbody.innerHTML = '';

                    if (snapshot.exists()) {
                        const accountants = snapshot.val();
                        Object.entries(accountants).forEach(([uid, accountant]) => {
                            accountantsData.push({ uid, ...accountant });

                            const branchNames = {
                                'kacyiru': 'KACYIRU',
                                'kimisagara': 'KIMISAGARA',
                                'gisozi_maternelle': 'GISOZI MATERNELLE',
                                'gisozi_primaire': 'GISOZI PRIMAIRE'
                            };

                            const row = document.createElement('tr');
                            row.innerHTML = `
                                <td>${accountant.name || 'N/A'}</td>
                                <td>${accountant.email || 'N/A'}</td>
                                <td>${accountant.phone || 'N/A'}</td>
                                <td>${branchNames[accountant.branch] || accountant.branch || 'N/A'}</td>
                                <td>${accountant.department || 'Comptabilité'}</td>
                                <td><span class="badge-modern ${accountant.status === 'active' ? 'badge-success' : 'badge-danger'}">${accountant.status === 'active' ? 'Actif' : 'Inactif'}</span></td>
                                <td>
                                    <button class="btn-modern btn-primary-modern btn-sm"><i class="fas fa-edit"></i></button>
                                    <button class="btn-modern btn-danger-modern btn-sm" onclick="deleteAccountant('${uid}')"><i class="fas fa-trash"></i></button>
                                </td>
                            `;
                            tbody.appendChild(row);
                        });
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Charger les élèves
        function loadStudents() {
            try {
                populateFilterStudentClassSelect();  // Remplir le select de filtre des classes
                const studentsRef = database.ref('students');
                studentsRef.on('value', (snapshot) => {
                    studentsData = [];
                    const tbody = document.getElementById('studentsTable');

                    if (!tbody) return;

                    tbody.innerHTML = '';

                    if (snapshot.exists()) {
                        const students = snapshot.val();
                        Object.entries(students).forEach(([key, student]) => {
                            studentsData.push({ key, ...student });

                            const branchNames = {
                                'kacyiru': 'KACYIRU',
                                'kimisagara': 'KIMISAGARA',
                                'gisozi_maternelle': 'GISOZI MATERNELLE',
                                'gisozi_primaire': 'GISOZI PRIMAIRE'
                            };

                            const row = document.createElement('tr');
                            row.innerHTML = `
                                <td>${student.reference || student.matricule || 'N/A'}</td>
                                <td>${student.fullName || `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'N/A'}</td>
                                <td>${student.dateOfBirth || 'N/A'}</td>
                                <td>${branchNames[student.branch] || student.branch || 'N/A'}</td>
                                <td>${student.class || 'N/A'}</td>
                                <td>${student.parentPhone1 || 'N/A'}</td>
                                <td><span class="badge-modern ${student.status === 'active' ? 'badge-success' : 'badge-danger'}">${student.status === 'active' ? 'Actif' : 'Inactif'}</span></td>
                                <td>
                                    <button class="btn-modern btn-primary-modern btn-sm"><i class="fas fa-edit"></i></button>
                                    <button class="btn-modern btn-danger-modern btn-sm" onclick="deleteStudent('${key}')"><i class="fas fa-trash"></i></button>
                                </td>
                            `;
                            tbody.appendChild(row);
                        });
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Filtrer les élèves
        function filterStudents() {
            const branch = document.getElementById('filterStudentBranch').value;
            const studentClass = document.getElementById('filterStudentClass').value;
            const search = document.getElementById('searchStudents').value.toLowerCase();

            const tbody = document.getElementById('studentsTable');
            if (!tbody) return;

            tbody.innerHTML = '';

            let filteredStudents = studentsData;

            if (branch) {
                filteredStudents = filteredStudents.filter(s => s.branch === branch);
            }

            if (studentClass) {
                filteredStudents = filteredStudents.filter(s => s.class === studentClass);
            }

            if (search) {
                filteredStudents = filteredStudents.filter(s =>
                    (s.fullName && s.fullName.toLowerCase().includes(search)) ||
                    (s.matricule && s.matricule.toLowerCase().includes(search)) ||
                    (s.parentPhone1 && s.parentPhone1.includes(search))
                );
            }

            if (filteredStudents.length === 0) {
                tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Aucun élève trouvé</td></tr>';
                return;
            }

            filteredStudents.forEach(student => {
                const branchNames = {
                    'kacyiru': 'KACYIRU',
                    'kimisagara': 'KIMISAGARA',
                    'gisozi_maternelle': 'GISOZI MATERNELLE',
                    'gisozi_primaire': 'GISOZI PRIMAIRE'
                };

                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${student.matricule || 'N/A'}</td>
                    <td>${student.fullName || `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'N/A'}</td>
                    <td>${student.dateOfBirth || 'N/A'}</td>
                    <td>${branchNames[student.branch] || student.branch || 'N/A'}</td>
                    <td>${student.class || 'N/A'}</td>
                    <td>${student.parentPhone1 || 'N/A'}</td>
                    <td><span class="badge-modern ${student.status === 'active' ? 'badge-success' : 'badge-danger'}">${student.status === 'active' ? 'Actif' : 'Inactif'}</span></td>
                    <td>
                        <button class="btn-modern btn-primary-modern btn-sm"><i class="fas fa-edit"></i></button>
                        <button class="btn-modern btn-danger-modern btn-sm" onclick="deleteStudent('${student.key}')"><i class="fas fa-trash"></i></button>
                    </td>
                `;
                tbody.appendChild(row);
            });
        }

        // Afficher les détails d'une branche
        function viewBranchDetails(branch) {
            // Mettre à jour la sélection visuelle
            document.querySelectorAll('.branch-card').forEach(card => {
                card.classList.remove('selected');
            });

            const branchCardIds = {
                kacyiru: 'branchKacyiru',
                kimisagara: 'branchKimisagara',
                gisozi_maternelle: 'branchGisoziMaternelle',
                gisozi_primaire: 'branchGisoziPrimaire'
            };
            const branchCard = document.getElementById(branchCardIds[branch]);
            if (branchCard) {
                branchCard.classList.add('selected');
            }

            // If the fee configuration form exists, update it to the selected branch and reload config
            const feeBranchInput = document.getElementById('feesBranch');
            if (feeBranchInput) {
                feeBranchInput.value = branch;
                loadFeesConfiguration();
                // Apply rules for the newly selected branch
                const currentTrimester = document.getElementById('feesTrimester').value;
                applyBranchFeeRules(branch, currentTrimester);
            }

            // Afficher les détails
            const detailsDiv = document.getElementById('branchDetails');
            const title = document.getElementById('branchDetailsTitle');

            const branchNames = {
                'kacyiru': 'KACYIRU',
                'kimisagara': 'KIMISAGARA',
                'gisozi_maternelle': 'GISOZI MATERNELLE',
                'gisozi_primaire': 'GISOZI PRIMAIRE'
            };

            title.innerHTML = `<i class="fas fa-chart-bar"></i> Détails de la Branche - ${branchNames[branch] || branch}`;
            detailsDiv.style.display = 'block';

            // Mettre à jour les statistiques
            updateBranchStatistics(branch);
        }

        // Mettre à jour les statistiques de la branche
        function updateBranchStatistics(branch) {
            // Compter les utilisateurs
            const branchUsers = usersData.filter(u => u.branch === branch);
            const branchStudents = studentsData.filter(s => s.branch === branch);
            const branchTeachers = branchUsers.filter(u => u.role === 'teacher');

            document.getElementById('branchTotalUsers').textContent = branchUsers.length;
            document.getElementById('branchTotalStudents').textContent = branchStudents.length;
            document.getElementById('branchTotalTeachers').textContent = branchTeachers.length;

            // Calculer le revenu
            const paymentsRef = database.ref('payments');
            paymentsRef.once('value', (snapshot) => {
                let branchRevenue = 0;

                if (snapshot.exists()) {
                    const payments = snapshot.val();
                    Object.values(payments).forEach(payment => {
                        if (payment.branch === branch && payment.status === 'paid' && payment.amount) {
                            branchRevenue += parseInt(payment.amount) || 0;
                        }
                    });
                }

                document.getElementById('branchTotalRevenue').textContent = branchRevenue.toLocaleString() + ' RWF';
            });

            // Mettre à jour le tableau des élèves
            updateBranchStudentsTable(branchStudents);

            // Initialiser le graphique des classes
            initializeBranchClassesChart(branchStudents, branch);
        }

        // Mettre à jour le tableau des élèves de la branche
        function updateBranchStudentsTable(students) {
            const tbody = document.getElementById('branchStudentsTable');
            tbody.innerHTML = '';

            if (students.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Aucun élève dans cette branche</td></tr>';
                return;
            }

            students.forEach(student => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${student.matricule || 'N/A'}</td>
                    <td>${student.fullName || `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'N/A'}</td>
                    <td>${student.class || 'N/A'}</td>
                    <td>${student.parentPhone1 || 'N/A'}</td>
                    <td><span class="badge-modern ${student.status === 'active' ? 'badge-success' : 'badge-danger'}">${student.status === 'active' ? 'Actif' : 'Inactif'}</span></td>
                `;
                tbody.appendChild(row);
            });
        }

        // Initialiser le graphique des classes
        function initializeBranchClassesChart(students, branch) {
            const ctx = document.getElementById('branchClassesChart');
            if (!ctx) return;

            // Compter les élèves par classe
            const classCounts = {};
            students.forEach(student => {
                const className = student.class || 'Non spécifié';
                classCounts[className] = (classCounts[className] || 0) + 1;
            });

            const labels = Object.keys(classCounts);
            const data = Object.values(classCounts);

            // Couleurs
            const colors = [
                '#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4',
                '#f97316', '#84cc16', '#ec4899', '#a855f7', '#6366f1', '#14b8a6'
            ];

            new Chart(ctx.getContext('2d'), {
                type: 'pie',
                data: {
                    labels: labels,
                    datasets: [{
                        data: data,
                        backgroundColor: colors.slice(0, labels.length)
                    }]
                },
                options: {
                    responsive: true,
                    plugins: {
                        legend: {
                            position: 'bottom'
                        }
                    }
                }
            });
        }

        // Télécharger le rapport de la branche
        function downloadBranchReport() {
            showNotification('Info', 'Rapport en cours de génération...', 'success');
        }

        // Charger les données financières
        function loadFinancialData() {
            try {
                // Charger les paiements
                const paymentsRef = database.ref('payments');
                paymentsRef.once('value', (snapshot) => {
                    let totalIncome = 0;
                    let pendingPayments = 0;
                    let paymentsByBranch = {
                        kacyiru: 0, kimisagara: 0,
                        gisozi_maternelle: 0, gisozi_primaire: 0
                    };

                    if (snapshot.exists()) {
                        const payments = snapshot.val();
                        Object.values(payments).forEach(payment => {
                            const amount = parseInt(payment.amount) || 0;

                            if (payment.status === 'paid') {
                                totalIncome += amount;
                                if (payment.branch && paymentsByBranch.hasOwnProperty(payment.branch)) {
                                    paymentsByBranch[payment.branch] += amount;
                                }
                            } else if (payment.status === 'pending') {
                                pendingPayments++;
                            }
                        });
                    }

                    document.getElementById('totalIncome').textContent = totalIncome.toLocaleString() + ' RWF';
                    document.getElementById('pendingPayments').textContent = pendingPayments;

                    // Graphique des paiements par branche
                    const paymentsCtx = document.getElementById('paymentsByBranchChart');
                    if (paymentsCtx) {
                        new Chart(paymentsCtx.getContext('2d'), {
                            type: 'bar',
                            data: {
                                labels: ['KACYIRU', 'KIMISAGARA', 'GISOZI MAT', 'GISOZI PRI'],
                                datasets: [{
                                    label: 'Montant (RWF)',
                                    data: [
                                        paymentsByBranch.kacyiru,
                                        paymentsByBranch.kimisagara,
                                        paymentsByBranch.gisozi_maternelle,
                                        paymentsByBranch.gisozi_primaire
                                    ],
                                    backgroundColor: ['#3b82f6', '#ef4444', '#10b981', '#f59e0b']
                                }]
                            },
                            options: {
                                responsive: true,
                                scales: {
                                    y: {
                                        beginAtZero: true,
                                        ticks: {
                                            callback: function(value) {
                                                return (value / 1000) + 'K';
                                            }
                                        }
                                    }
                                }
                            }
                        });
                    }
                });

                // Charger les dépenses
                const expensesRef = database.ref('expenses');
                expensesRef.once('value', (snapshot) => {
                    let totalExpenses = 0;
                    let expensesByCategory = {};

                    if (snapshot.exists()) {
                        const expenses = snapshot.val();
                        Object.values(expenses).forEach(expense => {
                            const amount = parseInt(expense.amount) || 0;
                            const category = expense.category || 'Autre';

                            totalExpenses += amount;
                            expensesByCategory[category] = (expensesByCategory[category] || 0) + amount;
                        });
                    }

                    document.getElementById('totalExpenses').textContent = totalExpenses.toLocaleString() + ' RWF';
                    const netBalance = parseInt(document.getElementById('totalIncome').textContent.replace(/[^0-9]/g, '')) - totalExpenses;
                    document.getElementById('netBalance').textContent = netBalance.toLocaleString() + ' RWF';

                    // Mettre à jour le tableau des dépenses
                    const tbody = document.getElementById('expensesTable');
                    if (tbody) {
                        tbody.innerHTML = '';

                        Object.entries(expensesByCategory).forEach(([category, amount]) => {
                            const percentage = totalExpenses > 0 ? ((amount / totalExpenses) * 100).toFixed(2) : 0;
                            const row = document.createElement('tr');
                            row.innerHTML = `
                                <td>${category}</td>
                                <td>${amount.toLocaleString()} RWF</td>
                                <td>${percentage}%</td>
                            `;
                            tbody.appendChild(row);
                        });
                    }

                    // Graphique des dépenses
                    const expensesCtx = document.getElementById('expensesChart');
                    if (expensesCtx) {
                        const labels = Object.keys(expensesByCategory);
                        const data = Object.values(expensesByCategory);

                        new Chart(expensesCtx.getContext('2d'), {
                            type: 'doughnut',
                            data: {
                                labels: labels,
                                datasets: [{
                                    data: data,
                                    backgroundColor: ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6']
                                }]
                            },
                            options: {
                                responsive: true,
                                plugins: {
                                    legend: {
                                        position: 'bottom'
                                    }
                                }
                            }
                        });
                    }
                });

            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Charger les derniers paiements
        function loadRecentPayments() {
            try {
                const tbody = document.getElementById('recentPaymentsTable');
                if (!tbody) return;

                tbody.innerHTML = '';

                const paymentsRef = database.ref('payments');
                paymentsRef.limitToLast(10).once('value', (snapshot) => {
                    if (snapshot.exists()) {
                        const payments = snapshot.val();
                        const paymentsArray = Object.values(payments).reverse();

                        paymentsArray.forEach(payment => {
                            const row = document.createElement('tr');

                            const branchNames = {
                                'kacyiru': 'KACYIRU',
                                'kimisagara': 'KIMISAGARA',
                                'gisozi_maternelle': 'GISOZI MATERNELLE',
                                'gisozi_primaire': 'GISOZI PRIMAIRE'
                            };

                            row.innerHTML = `
                                <td>${payment.studentName || 'Élève'}</td>
                                <td>${parseInt(payment.amount || 0).toLocaleString()} RWF</td>
                                <td>${branchNames[payment.branch] || payment.branch || 'N/A'}</td>
                                <td>${payment.paymentDate || new Date().toLocaleDateString('fr-FR')}</td>
                                <td><span class="badge-modern ${payment.status === 'paid' ? 'badge-success' : 'badge-warning'}">${payment.status === 'paid' ? 'Payé' : 'En attente'}</span></td>
                            `;
                            tbody.appendChild(row);
                        });
                    } else {
                        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Aucun paiement trouvé</td></tr>';
                    }
                });
            } catch (error) {
                console.error('Erreur:', error);
            }
        }

        // Charger la répartition des dépenses
        function loadExpensesBreakdown() {
            // Cette fonction est déjà appelée dans loadFinancialData
        }

        // Afficher l'onglet académique
        function showAcademicTab(tab) {
            // Masquer tous les onglets
            document.querySelectorAll('.academic-tab').forEach(t => {
                t.style.display = 'none';
            });

            // Afficher l'onglet sélectionné
            document.getElementById(`${tab}Tab`).style.display = 'block';
        }

        // Charger les données académiques
        function loadAcademicData() {
            // Simulation de données académiques
            // En production, vous chargeriez ces données depuis Firebase
            const homeworkTbody = document.getElementById('homeworkTable');
            if (homeworkTbody) {
                homeworkTbody.innerHTML = `
                    <tr>
                        <td>Mathématiques</td>
                        <td>P1A</td>
                        <td>Jean Ndayisenga</td>
                        <td>2024-03-14</td>
                        <td>2024-03-18</td>
                        <td><span class="badge-modern badge-warning">En cours</span></td>
                        <td><button class="btn-modern btn-primary-modern btn-sm"><i class="fas fa-eye"></i></button></td>
                    </tr>
                `;
            }
        }

        // Télécharger tous les bulletins
        function downloadAllReports() {
            showNotification('Info', 'Téléchargement des bulletins en cours...', 'success');
        }

        // Charger la galerie
        function loadGallery() {
            // Simulation de données de galerie
            const grid = document.getElementById('galleryGrid');
            if (grid) {
                grid.innerHTML = `
                    <div class="gallery-item">
                        <img src="https://via.placeholder.com/400x300/3b82f6/ffffff?text=Activit%C3%A9+Acad%C3%A9mique" class="gallery-img">
                        <div class="gallery-info">
                            <h6 class="fw-bold">Cérémonie de remise des diplômes</h6>
                            <p class="text-muted mb-1"><i class="far fa-calendar"></i> 2024-02-15</p>
                            <p class="mb-0"><span class="badge-modern badge-primary">Événement</span></p>
                        </div>
                    </div>
                `;
            }
        }

        // Afficher l'onglet de la galerie
        function showGalleryTab(category) {
            // En production, vous filtreriez les données par catégorie
            loadGallery();
        }

        // Charger les messages
        function loadMessages() {
            // Simulation de messages
            const list = document.getElementById('messagesList');
            if (list) {
                list.innerHTML = `
                    <div class="message-item unread">
                        <div class="d-flex justify-content-between align-items-start">
                            <div>
                                <h6 class="fw-bold mb-1">Parent d'élève</h6>
                                <p class="mb-1 text-muted">parent@exemple.com</p>
                                <h6 class="mb-1">Demande de rendez-vous</h6>
                                <p class="mb-0 text-truncate" style="max-width: 500px;">Bonjour, je souhaiterais prendre rendez-vous...</p>
                            </div>
                            <div class="text-end">
                                <small class="text-muted">2024-03-15</small>
                                <br>
                                <small class="text-muted">09:30</small>
                            </div>
                        </div>
                    </div>
                `;
            }
        }

        // Envoyer un message
        function sendMessage() {
            showNotification('Succès', 'Message envoyé avec succès', 'success');
            closeModal('newMessageModal');
        }

        // Uploader un élément de galerie
        function uploadGalleryItem() {
            showNotification('Succès', 'Photo ajoutée à la galerie', 'success');
            closeModal('uploadGalleryModal');
        }

        // Générer un rapport
        function generateReport() {
            const type = document.getElementById('reportType').value;
            const branch = document.getElementById('reportBranch').value;
            const period = document.getElementById('reportPeriod').value;

            showNotification('Info', `Génération du rapport ${type} pour ${branch} (${period})...`, 'success');
        }

        // Générer rapport utilisateurs
        function generateUserReport() {
            showNotification('Info', 'Rapport utilisateurs généré', 'success');
        }

        // Générer rapport activités
        function generateActivityReport() {
            showNotification('Info', 'Rapport activités généré', 'success');
        }

        // Générer rapport financier
        function generateFinancialReport() {
            showNotification('Info', 'Rapport financier généré', 'success');
        }

        // Sauvegarder les paramètres généraux
        function saveGeneralSettings() {
            showNotification('Succès', 'Paramètres généraux sauvegardés', 'success');
        }

        // Sauvegarder les paramètres de branche
        function saveBranchSettings() {
            showNotification('Succès', 'Paramètres de branche sauvegardés', 'success');
        }

        function toggleDirectorPasswordVisibility(inputId, triggerBtn) {
            const input = document.getElementById(inputId);
            if (!input) return;
            const reveal = input.type === 'password';
            input.type = reveal ? 'text' : 'password';
            if (triggerBtn) triggerBtn.textContent = reveal ? 'Masquer' : 'Afficher';
        }

        async function updateDirectorProfile() {
            const user = auth.currentUser;
            if (!user) {
                showNotification('Erreur', 'Aucun utilisateur connecté', 'error');
                return;
            }

            const newName = (document.getElementById('directorProfileName')?.value || '').trim();
            if (!newName) {
                showNotification('Erreur', 'Le nom ne peut pas être vide', 'error');
                return;
            }

            try {
                const updates = {
                    name: newName,
                    displayName: newName,
                    updatedAt: Date.now()
                };

                await Promise.all([
                    database.ref('directors/' + user.uid).update(updates),
                    database.ref('users/' + user.uid).update(updates)
                ]);

                if (currentUserData && typeof currentUserData === 'object') {
                    currentUserData.name = newName;
                    currentUserData.displayName = newName;
                }

                document.getElementById('directorName').textContent = newName;
                showNotification('Succès', 'Profil directeur mis à jour', 'success');
            } catch (error) {
                console.error('Erreur updateDirectorProfile:', error);
                showNotification('Erreur', error.message || 'Impossible de mettre à jour le profil', 'error');
            }
        }

        function getDirectorFriendlyAuthError(error) {
            const code = (error && error.code) || '';
            switch (code) {
                case 'auth/invalid-email':
                    return 'Adresse email invalide.';
                case 'auth/email-already-in-use':
                    return 'Cet email est déjà utilisé par un autre compte.';
                case 'auth/weak-password':
                    return 'Le nouveau mot de passe est trop faible.';
                case 'auth/wrong-password':
                case 'auth/invalid-credential':
                    return 'Mot de passe actuel incorrect.';
                case 'auth/requires-recent-login':
                    return 'Session expirée. Reconnectez-vous puis réessayez.';
                default:
                    return (error && error.message) || 'Erreur lors de la mise à jour des identifiants.';
            }
        }

        async function updateDirectorCredentials() {
            const user = auth.currentUser;
            if (!user) {
                showNotification('Erreur', 'Aucun utilisateur connecté', 'error');
                return;
            }

            const newEmailInput = document.getElementById('directorNewEmail');
            const currentPasswordInput = document.getElementById('currentPassword');
            const newPasswordInput = document.getElementById('newPassword');
            const confirmPasswordInput = document.getElementById('confirmPassword');
            const updateBtn = document.getElementById('updateDirectorCredsBtn');

            const newEmail = (newEmailInput?.value || '').trim();
            const currentPassword = (currentPasswordInput?.value || '').trim();
            const newPassword = (newPasswordInput?.value || '').trim();
            const confirmPassword = (confirmPasswordInput?.value || '').trim();

            const currentEmail = (user.email || '').trim();
            const wantsEmailChange = !!newEmail && newEmail.toLowerCase() !== currentEmail.toLowerCase();
            const wantsPasswordChange = !!newPassword;

            if (!wantsEmailChange && !wantsPasswordChange) {
                showNotification('Info', 'Aucun changement détecté', 'success');
                return;
            }

            if (!currentPassword) {
                showNotification('Erreur', 'Entrez le mot de passe actuel', 'error');
                return;
            }

            if (wantsPasswordChange) {
                if (newPassword.length < 6) {
                    showNotification('Erreur', 'Le nouveau mot de passe doit contenir au moins 6 caractères', 'error');
                    return;
                }
                if (newPassword !== confirmPassword) {
                    showNotification('Erreur', 'La confirmation du mot de passe ne correspond pas', 'error');
                    return;
                }
            }

            const originalBtnHtml = updateBtn ? updateBtn.innerHTML : '';
            if (updateBtn) {
                updateBtn.disabled = true;
                updateBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Mise à jour...';
            }

            try {
                const credential = firebase.auth.EmailAuthProvider.credential(currentEmail || newEmail, currentPassword);
                await user.reauthenticateWithCredential(credential);

                if (wantsEmailChange) {
                    await user.updateEmail(newEmail);
                    await Promise.all([
                        database.ref('directors/' + user.uid).update({ email: newEmail, updatedAt: Date.now() }),
                        database.ref('users/' + user.uid).update({ email: newEmail, updatedAt: Date.now() })
                    ]);
                    if (currentUserData && typeof currentUserData === 'object') currentUserData.email = newEmail;
                    const currentEmailEl = document.getElementById('directorProfileEmail');
                    if (currentEmailEl) currentEmailEl.value = newEmail;
                }

                if (wantsPasswordChange) {
                    await user.updatePassword(newPassword);
                }

                if (currentPasswordInput) currentPasswordInput.value = '';
                if (newPasswordInput) newPasswordInput.value = '';
                if (confirmPasswordInput) confirmPasswordInput.value = '';

                showNotification('Succès', 'Identifiants mis à jour avec succès', 'success');
            } catch (error) {
                console.error('Erreur updateDirectorCredentials:', error);
                showNotification('Erreur', getDirectorFriendlyAuthError(error), 'error');
            } finally {
                if (updateBtn) {
                    updateBtn.disabled = false;
                    updateBtn.innerHTML = originalBtnHtml;
                }
            }
        }

        // Changer le mot de passe
        function changePassword() {
            // Kept for backward compatibility with old onclick bindings.
            updateDirectorCredentials();
        }

        // Afficher une notification
        function showNotification(title, message, type = 'info') {
            const notification = document.createElement('div');
            notification.className = 'toast-notification';

            let borderColor = 'var(--primary)';
            if (type === 'success') borderColor = 'var(--success)';
            if (type === 'error') borderColor = 'var(--danger)';

            notification.style.borderLeftColor = borderColor;
            notification.innerHTML = `
                <div>
                    <div class="fw-bold">${title}</div>
                    <small>${message}</small>
                </div>
                <button class="btn-close" onclick="this.parentElement.remove()" style="margin-left: auto;"></button>
            `;

            document.body.appendChild(notification);

            setTimeout(() => {
                if (notification.parentElement) {
                    notification.remove();
                }
            }, 5000);
        }

        // Fonctions de suppression
        function deleteUser(uid) {
            if (confirm('Êtes-vous sûr de vouloir supprimer cet utilisateur ?')) {
                database.ref('users/' + uid).remove();
                showNotification('Succès', 'Utilisateur supprimé', 'success');

                // Ajouter une activité
                const activityData = {
                    user: currentUserData.name || 'Directeur',
                    action: 'Suppression d\'un utilisateur',
                    date: new Date().toLocaleDateString('fr-FR'),
                    time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                    timestamp: Date.now()
                };

                database.ref('activities').push().set(activityData);
            }
        }

        function deleteSecretary(uid) {
            if (confirm('Êtes-vous sûr de vouloir supprimer ce secrétaire ?')) {
                database.ref('secretaries/' + uid).remove();
                database.ref('users/' + uid).remove();
                showNotification('Succès', 'Secrétaire supprimé', 'success');

                // Ajouter une activité
                const activityData = {
                    user: currentUserData.name || 'Directeur',
                    action: 'Suppression d\'un secrétaire',
                    date: new Date().toLocaleDateString('fr-FR'),
                    time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                    timestamp: Date.now()
                };

                database.ref('activities').push().set(activityData);
            }
        }

        function deleteTeacher(uid) {
            if (confirm('Êtes-vous sûr de vouloir supprimer cet enseignant ?')) {
                database.ref('teachers/' + uid).remove();
                database.ref('users/' + uid).remove();
                showNotification('Succès', 'Enseignant supprimé', 'success');

                // Ajouter une activité
                const activityData = {
                    user: currentUserData.name || 'Directeur',
                    action: 'Suppression d\'un enseignant',
                    date: new Date().toLocaleDateString('fr-FR'),
                    time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                    timestamp: Date.now()
                };

                database.ref('activities').push().set(activityData);
            }
        }

        function deleteAccountant(uid) {
            if (confirm('Êtes-vous sûr de vouloir supprimer ce comptable ?')) {
                database.ref('accountants/' + uid).remove();
                database.ref('users/' + uid).remove();
                showNotification('Succès', 'Comptable supprimé', 'success');

                // Ajouter une activité
                const activityData = {
                    user: currentUserData.name || 'Directeur',
                    action: 'Suppression d\'un comptable',
                    date: new Date().toLocaleDateString('fr-FR'),
                    time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                    timestamp: Date.now()
                };

                database.ref('activities').push().set(activityData);
            }
        }

        function deleteStudent(key) {
            if (confirm('Êtes-vous sûr de vouloir supprimer cet élève ?')) {
                database.ref('students/' + key).remove();
                showNotification('Succès', 'Élève supprimé', 'success');

                // Ajouter une activité
                const activityData = {
                    user: currentUserData.name || 'Directeur',
                    action: 'Suppression d\'un élève',
                    date: new Date().toLocaleDateString('fr-FR'),
                    time: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute:'2-digit'}),
                    timestamp: Date.now()
                };

                database.ref('activities').push().set(activityData);
            }
        }

        // 🔒 VÉRIFICATION DE SÉCURITÉ - Protéger la page.
        // protectPage() déduit le nom de la page depuis l'URL et vérifie
        // le rôle dans SECURITY_CONFIG.ALLOWED_PAGES. Ne pas lui passer
        // 'director.html' comme requiredRole : ce paramètre attend un rôle.
        if (typeof protectPage === 'function') {
            if (!protectPage()) {
                throw new Error('Accès non autorisé');
            }
        }

        // Initialiser l'application
        function initApp() {
            console.log('Application initialisée - Portail Directeur');
            // Vérifier si l'utilisateur est déjà connecté
            const user = auth.currentUser;
            if (user) {
                console.log('Utilisateur déjà connecté:', user.email);
                loadDirectorData(user.uid);
            } else {
                console.log('Aucun utilisateur connecté');
            }
        }

        // Initialiser au chargement
        document.addEventListener('DOMContentLoaded', initApp);

        // ===== Navigation Scroll Animation =====
        let lastScrollTop = 0;
        let scrollDirection = 'down';
        const navWrapper = document.querySelector('.nav-header-wrapper');
        let isNavScrolled = false;
        let isNavHidden = false;
        let scrollThresholdStart = 100;
        let scrollThresholdHide = 300;

        window.addEventListener('scroll', function() {
            const currentScroll = window.pageYOffset || document.documentElement.scrollTop;

            // Determine scroll direction
            if (currentScroll > lastScrollTop) {
                scrollDirection = 'down';
            } else {
                scrollDirection = 'up';
            }

            // Calculate progressive border radius on both scroll down and up
            let borderRadius = 0;
            if (currentScroll > scrollThresholdStart && currentScroll <= scrollThresholdHide) {
                const progress = (currentScroll - scrollThresholdStart) / (scrollThresholdHide - scrollThresholdStart);
                borderRadius = Math.min(20 * progress, 20);
            } else if (currentScroll > scrollThresholdHide) {
                borderRadius = 20;
            }

            // Set the CSS variable for border radius
            navWrapper.style.setProperty('--nav-border-radius', borderRadius + 'px');

            // At the top - reset everything
            if (currentScroll <= scrollThresholdStart) {
                if (isNavScrolled || isNavHidden) {
                    navWrapper.classList.remove('nav-scrolled', 'nav-hidden');
                    navWrapper.style.setProperty('--nav-border-radius', '0px');
                    isNavScrolled = false;
                    isNavHidden = false;
                }
            }
            // After scrolling past threshold - make nav scrolled
            else if (currentScroll > scrollThresholdStart && currentScroll <= scrollThresholdHide) {
                if (!isNavScrolled && !isNavHidden) {
                    navWrapper.classList.remove('nav-hidden');
                    navWrapper.classList.add('nav-scrolled');
                    isNavScrolled = true;
                    isNavHidden = false;
                } else if (isNavHidden && scrollDirection === 'up') {
                    navWrapper.classList.remove('nav-hidden');
                    navWrapper.classList.add('nav-scrolled');
                    isNavHidden = false;
                    isNavScrolled = true;
                }
            }
            // Far down - hide nav when scrolling down
            else if (currentScroll > scrollThresholdHide) {
                if (scrollDirection === 'down' && !isNavHidden) {
                    navWrapper.classList.remove('nav-scrolled');
                    navWrapper.classList.add('nav-hidden');
                    isNavHidden = true;
                    isNavScrolled = false;
                } else if (scrollDirection === 'up' && isNavHidden) {
                    navWrapper.classList.remove('nav-hidden');
                    navWrapper.classList.add('nav-scrolled');
                    isNavHidden = false;
                    isNavScrolled = true;
                }
            }

            lastScrollTop = currentScroll <= 0 ? 0 : currentScroll;
        });

        /* ============================================================
           ISOLATION STRICTE PAR BRANCHE — SURCHARGES DU PORTAIL DIRECTEUR
           Toutes les lectures métier passent par des requêtes branchées.
        ============================================================ */

        async function loadClassesDataFromFirebase() {
            try {
                const [rootClasses, branchClassesSnapshot, yearSnapshot] = await Promise.all([
                    getDirectorBranchData('classes'),
                    database.ref('branches/' + currentDirectorBranch + '/classes').once('value'),
                    database.ref('schoolSettings/activeAcademicYear').once('value')
                ]);
                const branchClasses = branchClassesSnapshot.exists() ? (branchClassesSnapshot.val() || {}) : {};
                const classes = { ...rootClasses, ...branchClasses };
                const activeYear = String(yearSnapshot.val() || '').trim();
                const canonical = Object.entries(classes).map(([id, value]) => {
                    const c = value || {};
                    const name = String(c.name || c.class || c.classe || id).trim();
                    const year = String(c.academicYear || c.anneeAcademique || c.schoolYear || c.year || '').trim();
                    return {
                        id, name, niveau: c.level || c.niveau || '', level: c.level || c.niveau || '',
                        branch: c.branch || c.branche || currentDirectorBranch,
                        capacity: c.capacity || 0, academicYear: year || activeYear
                    };
                }).filter(c => c.name && (!activeYear || !c.academicYear || c.academicYear === activeYear));
                classesData = {
                    maternelle: canonical.filter(c => /^N/i.test(c.name)),
                    primaire: canonical.filter(c => /^P/i.test(c.name)),
                    all: canonical
                };
                console.info('Classes de la branche chargées :', currentDirectorBranch, canonical.length);
                populateFilterStudentClassSelect();
            } catch (error) {
                console.error('Erreur chargement classes de la branche :', error);
                classesData = { maternelle: [], primaire: [], all: [] };
                showNotification('Erreur', 'Impossible de charger les classes de votre branche.', 'error');
            }
        }

        function directorBranchStorageGroup() {
            const branch = requireDirectorBranch();
            if (branch === 'gisozi_maternelle' || branch === 'gisozi_primaire') return 'gisozi';
            if (branch === 'kacyiru_maternelle' || branch === 'kacyiru_creche') return 'kacyiru';
            return branch;
        }

        async function getDirectorBranchPartitionData(path) {
            const branch = requireDirectorBranch();
            const ref = database.ref(path);
            if (branch === 'gisozi_maternelle' || branch === 'gisozi_primaire') {
                const prefix = branch === 'gisozi_maternelle' ? 'N' : 'P';
                const classFields = path.endsWith('/students') ? ['studentClass', 'class', 'classe'] : ['studentClass'];
                const queries = [
                    ref.orderByChild('directorBranch').equalTo(branch).once('value'),
                    ...classFields.map(field => ref.orderByChild(field).startAt(prefix).endAt(prefix + '\uf8ff').once('value'))
                ];
                const snapshots = await Promise.all(queries);
                const records = {};
                snapshots.forEach(snapshot => {
                    if (snapshot.exists()) Object.assign(records, snapshot.val() || {});
                });
                return Object.entries(records).map(([key, value]) => {
                    const record = value || {};
                    if (normalizeDirectorBranch(record.directorBranch) === branch) return { key, ...record };
                    const className = String(record.studentClass || record.class || record.classe || '').trim().toUpperCase();
                    if (className.startsWith(prefix)) return { key, ...record, directorBranch: branch, _legacyGisoziClassScope: true };
                    return null;
                }).filter(Boolean);
            }

            const snapshot = await ref.once('value');
            const records = snapshot.exists() ? snapshot.val() : {};
            return Object.entries(records || {}).map(([key, value]) => ({
                key, ...(value || {}),
                branch: (value && (value.branch || value.branche || value.directorBranch)) || branch
            })).filter(recordBelongsToDirectorBranch);
        }

        async function getDirectorPaymentsData() {
            const rootPaths = ['payments', 'studentFees', 'feesPayments', 'coachingPayments', 'transportPayments', 'registrationPayments'];
            const rootResults = await Promise.all(rootPaths.map(path => getDirectorBranchData(path)));
            const combined = [];
            rootResults.forEach((records, index) => {
                Object.entries(records || {}).forEach(([key, value]) => {
                    if (recordBelongsToDirectorBranch(value)) combined.push({ ...value, _key: key, _source: rootPaths[index] });
                });
            });
            const group = directorBranchStorageGroup();
            const types = ['fees', 'coaching', 'transport', 'registration'];
            const nested = await Promise.all(types.map(type =>
                getDirectorBranchPartitionData('branches/' + group + '/payments/' + type)
            ));
            nested.forEach((records, index) => records.forEach(record => {
                if (recordBelongsToDirectorBranch(record)) combined.push({ ...record, _source: 'branches/' + group + '/payments/' + types[index] });
            }));
            return combined;
        }

        async function getDirectorExpensesData() {
            const rootPaths = ['dailyExpenses', 'expenses'];
            const rootResults = await Promise.all(rootPaths.map(path => getDirectorBranchData(path)));
            const combined = [];
            rootResults.forEach((records, index) => {
                Object.entries(records || {}).forEach(([key, value]) => {
                    if (recordBelongsToDirectorBranch(value)) combined.push({ ...value, _key: key, _source: rootPaths[index] });
                });
            });
            const group = directorBranchStorageGroup();
            const nested = await getDirectorBranchPartitionData('branches/' + group + '/expenses');
            nested.forEach(record => {
                if (recordBelongsToDirectorBranch(record)) combined.push({ ...record, _source: 'branches/' + group + '/expenses' });
            });
            return combined;
        }

        async function getDirectorStudentsData() {
            const branch = requireDirectorBranch();
            const isGisoziSplit = branch === 'gisozi_maternelle' || branch === 'gisozi_primaire';
            const [rootStudents, branchSnapshot, legacyGisoziStudents] = await Promise.all([
                getDirectorBranchData('students'),
                database.ref('branches/' + branch + '/students').once('value'),
                isGisoziSplit ? getDirectorBranchPartitionData('branches/gisozi/students') : Promise.resolve([])
            ]);
            const branchStudents = branchSnapshot.exists() ? (branchSnapshot.val() || {}) : {};
            const legacyStudents = Object.fromEntries(legacyGisoziStudents.map(item => [item.key, item]));
            const merged = { ...rootStudents, ...branchStudents, ...legacyStudents };
            Object.keys(merged).forEach(key => {
                const student = merged[key] || {};
                if (!student.branch && !student.branche && !student.directorBranch) {
                    merged[key] = { ...student, branch };
                }
                if (!recordBelongsToDirectorBranch(merged[key])) delete merged[key];
            });
            return merged;
        }

        async function loadDashboardData() {
            try {
                const [users, students, payments] = await Promise.all([
                    getDirectorBranchData('users'),
                    getDirectorStudentsData(),
                    getDirectorPaymentsData()
                ]);
                const scopedUsers = Object.entries(users).filter(([uid, user]) =>
                    recordBelongsToDirectorBranch(user) && uid !== (currentUser && currentUser.uid)
                );
                let teachers = 0, secretaries = 0, accountants = 0, revenue = 0;
                scopedUsers.forEach(([, user]) => {
                    const role = String(user.role || '').toLowerCase();
                    if (role === 'teacher' || role === 'enseignant') teachers++;
                    if (role === 'secretary' || role === 'secretaire') secretaries++;
                    if (role === 'accountant' || role === 'comptable') accountants++;
                });
                payments.filter(recordBelongsToDirectorBranch).forEach(payment => {
                    if (String(payment.status || '').toLowerCase() === 'paid' || payment.paymentDate) revenue += Number(payment.amount) || 0;
                });
                const setText = (id, value) => {
                    const el = document.getElementById(id);
                    if (el) el.textContent = value;
                };
                setText('totalUsers', scopedUsers.length);
                setText('totalTeachers', teachers);
                setText('totalSecretaries', secretaries);
                setText('totalAccountants', accountants);
                setText('totalStudents', Object.values(students).filter(recordBelongsToDirectorBranch).length);
                setText('totalRevenue', revenue.toLocaleString('fr-FR') + ' RWF');
                initializeChartsWithData(scopedUsers.map(([, user]) => user));
                loadRecentActivity();
            } catch (error) {
                console.error('Dashboard branch error:', error);
                showNotification('Erreur', 'Impossible de charger le tableau de bord de votre branche.', 'error');
            }
        }

        function initializeChartsWithData(users = []) {
            const canvas = document.getElementById('rolesChart');
            if (!canvas || typeof Chart === 'undefined') return;
            const counts = { teacher: 0, secretary: 0, accountant: 0 };
            users.filter(recordBelongsToDirectorBranch).forEach(user => {
                const role = String(user.role || '').toLowerCase();
                if (role === 'teacher' || role === 'enseignant') counts.teacher++;
                if (role === 'secretary' || role === 'secretaire') counts.secretary++;
                if (role === 'accountant' || role === 'comptable') counts.accountant++;
            });
            if (Chart.getChart) {
                const previous = Chart.getChart(canvas);
                if (previous) previous.destroy();
            }
            new Chart(canvas.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: ['Enseignants', 'Secrétaires', 'Comptables'],
                    datasets: [{ data: [counts.teacher, counts.secretary, counts.accountant],
                        backgroundColor: ['#10b981', '#f59e0b', '#7c3aed'], borderWidth: 2 }]
                },
                options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
            });
        }

        async function loadRecentActivity() {
            const tbody = document.getElementById('recentActivity');
            if (!tbody) return;
            tbody.innerHTML = '';
            try {
                const activities = await getDirectorBranchData('activities');
                const rows = Object.entries(activities)
                    .filter(([, item]) => recordBelongsToDirectorBranch(item))
                    .sort((a, b) => Number((b[1] || {}).timestamp || 0) - Number((a[1] || {}).timestamp || 0))
                    .slice(0, 10);
                if (!rows.length) {
                    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Aucune activité enregistrée pour cette branche.</td></tr>';
                    return;
                }
                rows.forEach(([, activity]) => {
                    const row = document.createElement('tr');
                    row.innerHTML = '<td>' + escapeDirectorHtml(activity.user || 'Système') + '</td>' +
                        '<td>' + escapeDirectorHtml(activity.action || 'Action') + '</td>' +
                        '<td>' + escapeDirectorHtml(activity.date || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(activity.time || 'N/A') + '</td>';
                    tbody.appendChild(row);
                });
            } catch (error) {
                console.error('Activities branch error:', error);
                tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Activités indisponibles.</td></tr>';
            }
        }

        function loadAllUsers() {
            listenDirectorBranchData('users', snapshot => {
                usersData = [];
                const tbody = document.getElementById('usersTable');
                if (!tbody) return;
                tbody.innerHTML = '';
                const roleLabels = { teacher: 'Enseignant', secretary: 'Secrétaire', accountant: 'Comptable',
                    director: 'Directeur', Directeur: 'Directeur' };
                Object.entries(snapshot.val() || {}).forEach(([uid, user]) => {
                    if (!recordBelongsToDirectorBranch(user) || uid === (currentUser && currentUser.uid)) return;
                    if (['director', 'directeur'].includes(String(user.role || '').toLowerCase())) return;
                    usersData.push({ uid, ...user });
                    const row = document.createElement('tr');
                    row.innerHTML = '<td>' + escapeDirectorHtml(user.name || user.nom || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(user.email || 'N/A') + '</td>' +
                        '<td><span class="badge-modern badge-primary">' + escapeDirectorHtml(roleLabels[user.role] || user.role || 'N/A') + '</span></td>' +
                        '<td>' + escapeDirectorHtml(directorBranchLabel()) + '</td>' +
                        '<td>' + escapeDirectorHtml(user.phone || user.telephone || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(user.status || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(user.createdAt ? new Date(user.createdAt).toLocaleDateString('fr-FR') : 'N/A') + '</td>' +
                        '<td><button class="btn-modern btn-danger-modern btn-sm" onclick="deleteUser(\'' + uid + '\')"><i class="fas fa-trash"></i></button></td>';
                    tbody.appendChild(row);
                });
                if (!tbody.children.length) tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Aucun utilisateur dans votre branche.</td></tr>';
            });
        }

        function renderBranchStaff(path, targetId, kind) {
            listenDirectorBranchData(path, snapshot => {
                const target = document.getElementById(targetId);
                if (!target) return;
                target.innerHTML = '';
                const data = snapshot.val() || {};
                const list = Object.entries(data).filter(([, item]) => recordBelongsToDirectorBranch(item));
                if (kind === 'secretary') secretariesData = list.map(([uid, item]) => ({ uid, ...item }));
                if (kind === 'teacher') teachersData = list.map(([uid, item]) => ({ uid, ...item }));
                if (kind === 'accountant') accountantsData = list.map(([uid, item]) => ({ uid, ...item }));
                list.forEach(([uid, item]) => {
                    const row = document.createElement('tr');
                    if (kind === 'teacher') {
                        row.innerHTML = '<td>' + escapeDirectorHtml(item.name || item.nom || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(item.email || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(item.phone || item.telephone || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(directorBranchLabel()) + '</td>' +
                            '<td>' + escapeDirectorHtml(item.section || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(item.class || item.classe || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(item.status || 'N/A') + '</td>' +
                            '<td><button class="btn-modern btn-primary-modern btn-sm" onclick="editTeacher(\'' + uid + '\')"><i class="fas fa-edit"></i></button> ' +
                            '<button class="btn-modern btn-danger-modern btn-sm" onclick="deleteTeacher(\'' + uid + '\')"><i class="fas fa-trash"></i></button></td>';
                    } else {
                        const removeFn = kind === 'secretary' ? 'deleteSecretary' : 'deleteAccountant';
                        row.innerHTML = '<td>' + escapeDirectorHtml(item.name || item.nom || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(item.email || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(item.phone || item.telephone || 'N/A') + '</td>' +
                            '<td>' + escapeDirectorHtml(directorBranchLabel()) + '</td>' +
                            '<td>' + escapeDirectorHtml(item.department || (kind === 'secretary' ? 'Secrétariat' : 'Comptabilité')) + '</td>' +
                            '<td>' + escapeDirectorHtml(item.status || 'N/A') + '</td>' +
                            '<td><button class="btn-modern btn-danger-modern btn-sm" onclick="' + removeFn + '(\'' + uid + '\')"><i class="fas fa-trash"></i></button></td>';
                    }
                    target.appendChild(row);
                });
                if (!target.children.length) target.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Aucun enregistrement dans votre branche.</td></tr>';
            });
        }

        function loadSecretaries() { renderBranchStaff('secretaries', 'secretariesTable', 'secretary'); }
        function loadTeachers() { renderBranchStaff('teachers', 'teachersTable', 'teacher'); }
        function loadAccountants() { renderBranchStaff('accountants', 'accountantsTable', 'accountant'); }

        async function loadStudents() {
            populateFilterStudentClassSelect();
            try {
                const records = await getDirectorStudentsData();
                studentsData = Object.entries(records || {})
                    .filter(([, student]) => recordBelongsToDirectorBranch(student))
                    .map(([key, student]) => ({ key, ...student }));
                filterStudents();
            } catch (error) {
                console.error('Students branch error:', error);
                const tbody = document.getElementById('studentsTable');
                if (tbody) tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Élèves indisponibles pour votre branche.</td></tr>';
            }
        }

        function filterStudents() {
            const classSelect = document.getElementById('filterStudentClass');
            const searchInput = document.getElementById('searchStudents');
            const selectedClass = classSelect ? classSelect.value : '';
            const search = (searchInput ? searchInput.value : '').trim().toLowerCase();
            const tbody = document.getElementById('studentsTable');
            if (!tbody) return;
            tbody.innerHTML = '';
            const filtered = studentsData.filter(student => {
                if (!recordBelongsToDirectorBranch(student)) return false;
                if (selectedClass && String(student.class || student.classe || '') !== selectedClass) return false;
                if (!search) return true;
                const haystack = [student.fullName, student.firstName, student.lastName, student.matricule,
                    student.reference, student.parentPhone1].join(' ').toLowerCase();
                return haystack.includes(search);
            });
            if (!filtered.length) {
                tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Aucun élève trouvé dans votre branche.</td></tr>';
                return;
            }
            filtered.forEach(student => {
                const row = document.createElement('tr');
                row.innerHTML = '<td>' + escapeDirectorHtml(student.reference || student.matricule || 'N/A') + '</td>' +
                    '<td>' + escapeDirectorHtml(student.fullName || ((student.firstName || '') + ' ' + (student.lastName || '')).trim() || 'N/A') + '</td>' +
                    '<td>' + escapeDirectorHtml(student.dateOfBirth || 'N/A') + '</td>' +
                    '<td>' + escapeDirectorHtml(directorBranchLabel()) + '</td>' +
                    '<td>' + escapeDirectorHtml(student.class || student.classe || 'N/A') + '</td>' +
                    '<td>' + escapeDirectorHtml(student.parentPhone1 || 'N/A') + '</td>' +
                    '<td>' + escapeDirectorHtml(student.status || 'N/A') + '</td>' +
                    '<td><button class="btn-modern btn-danger-modern btn-sm" onclick="deleteStudent(\'' + student.key + '\')"><i class="fas fa-trash"></i></button></td>';
                tbody.appendChild(row);
            });
        }

        // MY CLASS : vue des élèves de la branche du directeur + saisie du SDMS CODE.
        async function loadDirectorMyClass() {
            const select = document.getElementById('directorMyClassSelect');
            if (!select) return;
            const current = select.value;
            select.innerHTML = '<option value="">Toutes les classes de ma branche</option>';
            (classesData.all || []).filter(c => normalizeDirectorBranch(c.branch) === requireDirectorBranch())
                .forEach(c => { const o=document.createElement('option'); o.value=String(c.name || c.id || ''); o.textContent=c.name || c.id; select.appendChild(o); });
            if (current && [...select.options].some(o=>o.value===current)) select.value=current;
            await loadStudents();
            renderDirectorMyClass();
        }

        function renderDirectorMyClass() {
            const body=document.getElementById('directorMyClassStudents'); if(!body)return;
            const cls=document.getElementById('directorMyClassSelect')?.value||'';
            const q=(document.getElementById('directorMyClassSearch')?.value||'').trim().toLowerCase();
            const rows=(studentsData||[]).filter(s=>recordBelongsToDirectorBranch(s) && (!cls || String(s.class||s.classe||'')===cls) && (!q || [s.fullName,s.firstName,s.lastName,s.reference,s.matricule,s.sdmsCode,s.sdms_code].join(' ').toLowerCase().includes(q)));
            const count=document.getElementById('directorMyClassCount'); if(count)count.textContent=rows.length+' élève(s)';
            body.innerHTML='';
            if(!rows.length){body.innerHTML='<tr><td colspan="5" class="text-center text-muted">Aucun élève dans cette sélection.</td></tr>';return;}
            rows.forEach(s=>{const tr=document.createElement('tr');const code=s.sdmsCode||s.sdms_code||s.sdms||'';tr.innerHTML='<td>'+escapeDirectorHtml(s.reference||s.matricule||'—')+'</td><td>'+escapeDirectorHtml(s.fullName||((s.firstName||'')+' '+(s.lastName||'')).trim())+'</td><td>'+escapeDirectorHtml(s.class||s.classe||'—')+'</td><td><input class="form-control-modern form-control-sm" id="sdms-'+escapeDirectorHtml(s.key)+'" value="'+escapeDirectorHtml(code)+'" placeholder="Entrer le SDMS CODE"></td><td><button class="btn-modern btn-success-modern btn-sm" onclick="saveDirectorSdmsCode(\''+String(s.key).replace(/'/g,"\\'")+'\')"><i class="fas fa-save"></i> Enregistrer</button></td>';body.appendChild(tr);});
        }

        async function saveDirectorSdmsCode(studentKey) {
            const student=(studentsData||[]).find(s=>String(s.key)===String(studentKey));
            if(!student || !recordBelongsToDirectorBranch(student)){showNotification('Erreur','Élève introuvable ou hors de votre branche.','error');return;}
            const input=document.getElementById('sdms-'+studentKey);const code=(input?.value||'').trim();
            try{await database.ref('students/'+studentKey+'/sdmsCode').set(code||null);student.sdmsCode=code;showNotification('Succès',code?'SDMS CODE enregistré.':'SDMS CODE supprimé.','success');}
            catch(e){console.error(e);showNotification('Erreur',e.message||'Enregistrement du SDMS CODE impossible.','error');}
        }

        function addStudentToDirectorClass(){
            const cls=document.getElementById('directorMyClassSelect')?.value||'';
            showCreateStudentModal();
            const branch=requireDirectorBranch();const branchInput=document.getElementById('studentBranch');
            if(branchInput){branchInput.value=branch;branchInput.disabled=true;}
            const classInput=document.getElementById('studentClass');
            if(classInput && cls){classInput.value=cls;classInput.disabled=true;}
            const title=document.querySelector('#createStudentModal .modal-title');if(title)title.textContent='Ajouter un élève à My Class';
        }

        async function loadFinancialData() {
            try {
                const [payments, expenses] = await Promise.all([
                    getDirectorPaymentsData(),
                    getDirectorExpensesData()
                ]);
                let income = 0, pending = 0, totalExpenses = 0;
                const categories = {};
                payments.filter(recordBelongsToDirectorBranch).forEach(payment => {
                    const amount = Number(payment.amount) || 0;
                    if (String(payment.status || '').toLowerCase() === 'paid') income += amount;
                    else if (String(payment.status || '').toLowerCase() === 'pending') pending++;
                });
                expenses.filter(recordBelongsToDirectorBranch).forEach(expense => {
                    const amount = Number(expense.amount) || 0;
                    const category = expense.category || 'Autre';
                    totalExpenses += amount;
                    categories[category] = (categories[category] || 0) + amount;
                });
                const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
                setText('totalIncome', income.toLocaleString('fr-FR') + ' RWF');
                setText('pendingPayments', pending);
                setText('totalExpenses', totalExpenses.toLocaleString('fr-FR') + ' RWF');
                setText('netBalance', (income - totalExpenses).toLocaleString('fr-FR') + ' RWF');
                const tbody = document.getElementById('expensesTable');
                if (tbody) {
                    tbody.innerHTML = '';
                    Object.entries(categories).forEach(([category, amount]) => {
                        const row = document.createElement('tr');
                        const percentage = totalExpenses ? (amount / totalExpenses * 100).toFixed(1) : '0.0';
                        row.innerHTML = '<td>' + escapeDirectorHtml(category) + '</td><td>' + amount.toLocaleString('fr-FR') +
                            ' RWF</td><td>' + percentage + '%</td>';
                        tbody.appendChild(row);
                    });
                    if (!tbody.children.length) tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">Aucune dépense pour cette branche.</td></tr>';
                }
                const canvas = document.getElementById('expensesChart');
                if (canvas && typeof Chart !== 'undefined') {
                    if (Chart.getChart) { const old = Chart.getChart(canvas); if (old) old.destroy(); }
                    new Chart(canvas.getContext('2d'), {
                        type: 'doughnut',
                        data: { labels: Object.keys(categories), datasets: [{ data: Object.values(categories),
                            backgroundColor: ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6'] }] },
                        options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
                    });
                }
                loadRecentPayments();
            } catch (error) {
                console.error('Financial branch error:', error);
                showNotification('Erreur', 'Impossible de charger les finances de votre branche.', 'error');
            }
        }

        async function loadRecentPayments() {
            const tbody = document.getElementById('recentPaymentsTable');
            if (!tbody) return;
            tbody.innerHTML = '';
            try {
                const payments = await getDirectorPaymentsData();
                const recent = payments.filter(recordBelongsToDirectorBranch)
                    .sort((a, b) => String(b.paymentDate || b.createdAt || '').localeCompare(String(a.paymentDate || a.createdAt || '')))
                    .slice(0, 10);
                if (!recent.length) {
                    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Aucun paiement pour votre branche.</td></tr>';
                    return;
                }
                recent.forEach(payment => {
                    const row = document.createElement('tr');
                    row.innerHTML = '<td>' + escapeDirectorHtml(payment.studentName || 'Élève') + '</td>' +
                        '<td>' + (Number(payment.amount) || 0).toLocaleString('fr-FR') + ' RWF</td>' +
                        '<td>' + escapeDirectorHtml(directorBranchLabel()) + '</td>' +
                        '<td>' + escapeDirectorHtml(payment.paymentDate || payment.createdAt || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(payment.status || 'N/A') + '</td>';
                    tbody.appendChild(row);
                });
            } catch (error) {
                console.error('Recent payments branch error:', error);
                tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Paiements indisponibles.</td></tr>';
            }
        }

        function viewBranchDetails(branch) {
            if (normalizeDirectorBranch(branch) !== requireDirectorBranch()) {
                showNotification('Accès refusé', 'Vous ne pouvez consulter que votre branche.', 'error');
                return false;
            }
            return false;
        }

        function updateBranchStatistics(branch) {
            if (normalizeDirectorBranch(branch) !== requireDirectorBranch()) return;
            const branchUsers = usersData.filter(recordBelongsToDirectorBranch);
            const branchStudents = studentsData.filter(recordBelongsToDirectorBranch);
            const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
            setText('branchTotalUsers', branchUsers.length);
            setText('branchTotalStudents', branchStudents.length);
            setText('branchTotalTeachers', branchUsers.filter(user => user.role === 'teacher').length);
            updateBranchStudentsTable(branchStudents);
        }

        async function generateStudentUID(branch, className, fullName) {
            const assignedBranch = requireDirectorBranch();
            if (normalizeDirectorBranch(branch) !== assignedBranch) throw new Error('Création d’élève hors branche interdite.');
            const branchCodeMap = { kacyiru: 'KAC', kimisagara: 'KIM', gisozi_maternelle: 'GZM', gisozi_primaire: 'GZP' };
            const branchCode = branchCodeMap[assignedBranch];
            const names = String(fullName || '').trim().split(/\s+/);
            const initials = ((names[0] || 'X').charAt(0) + (names[names.length - 1] || 'X').charAt(0)).toUpperCase();
            const existing = await getDirectorBranchData('students');
            let uid = '';
            let exists = true;
            while (exists) {
                uid = 'EDF-' + branchCode + '-' + String(className || 'CLS').replace(/\s+/g, '').toUpperCase() +
                    '-' + initials + Math.floor(Math.random() * 1e8).toString().padStart(8, '0');
                exists = Object.values(existing).some(student => recordBelongsToDirectorBranch(student) && student.reference === uid);
            }
            return uid;
        }

        function filterUsers() {
            const role = (document.getElementById('filterRole') || {}).value || '';
            const status = (document.getElementById('filterStatus') || {}).value || '';
            const search = ((document.getElementById('searchUsers') || {}).value || '').toLowerCase();
            const tbody = document.getElementById('usersTable');
            if (!tbody) return;
            Array.from(tbody.querySelectorAll('tr')).forEach(row => {
                const text = row.textContent.toLowerCase();
                const matchesSearch = !search || text.includes(search);
                const matchesRole = !role || text.includes(role);
                const matchesStatus = !status || text.toLowerCase().includes(status);
                row.style.display = matchesSearch && matchesRole && matchesStatus ? '' : 'none';
            });
        }

        async function createNewUser() {
            const branch = requireDirectorBranch();
            const name = document.getElementById('newUserName').value.trim();
            const email = document.getElementById('newUserEmail').value.trim();
            const role = document.getElementById('newUserRole').value;
            const phone = document.getElementById('newUserPhone').value.trim();
            const department = document.getElementById('newUserDepartment').value.trim();
            const password = document.getElementById('newUserPassword').value;
            const confirmPassword = document.getElementById('newUserPasswordConfirm').value;
            if (!name || !email || !role || !phone || !department || !password || !confirmPassword) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires.', 'error'); return;
            }
            if (password !== confirmPassword || password.length < 6) {
                showNotification('Erreur', password !== confirmPassword ? 'Les mots de passe ne correspondent pas.' : 'Le mot de passe doit contenir au moins 6 caractères.', 'error'); return;
            }
            if (!['teacher', 'secretary', 'accountant'].includes(role)) {
                showNotification('Erreur', 'Ce rôle ne peut pas être créé depuis ce portail.', 'error'); return;
            }
            try {
                const credential = await createAccountWithEmailVerification(email, password);
                const uid = credential.user.uid;
                const data = { uid, name, email, role, branch, branche: branch, phone, department, status: 'active',
                    emailVerified: false, createdAt: new Date().toISOString(), createdBy: currentUser.email };
                await database.ref('users/' + uid).set(data);
                await database.ref(({ teacher: 'teachers', secretary: 'secretaries', accountant: 'accountants' })[role] + '/' + uid).set(data);
                await database.ref('activities').push().set({
                    user: currentUserData.name || 'Directeur', action: 'Création de compte ' + role + ' : ' + name,
                    branch, branche: branch, date: new Date().toLocaleDateString('fr-FR'),
                    time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), timestamp: Date.now()
                });
                closeModal('createUserModal');
                ['newUserName','newUserEmail','newUserPhone','newUserDepartment','newUserPassword','newUserPasswordConfirm'].forEach(id => {
                    const el = document.getElementById(id); if (el) el.value = '';
                });
                loadAllUsers(); loadDashboardData();
                showNotification('Succès', 'Compte créé dans ' + directorBranchLabel() + '.', 'success');
            } catch (error) {
                console.error('Create branch user error:', error);
                showNotification('Erreur', error.message || 'Création impossible.', 'error');
            }
        }

        async function createNewSecretary() {
            const branch = requireDirectorBranch();
            const name = document.getElementById('secretaryName').value.trim();
            const email = document.getElementById('secretaryEmail').value.trim();
            const phone = document.getElementById('secretaryPhone').value.trim();
            const department = document.getElementById('secretaryDepartment').value.trim();
            const password = document.getElementById('secretaryPassword').value;
            const confirmPassword = document.getElementById('secretaryConfirmPassword').value;
            if (!name || !email || !phone || !department || !password || !confirmPassword) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires.', 'error'); return;
            }
            if (password !== confirmPassword || password.length < 6) {
                showNotification('Erreur', 'Vérifiez la confirmation et la longueur du mot de passe.', 'error'); return;
            }
            try {
                const credential = await createAccountWithEmailVerification(email, password);
                const uid = credential.user.uid;
                const data = { uid, name, email, role: 'secretary', branch, branche: branch, phone, department,
                    status: 'active', emailVerified: false, createdAt: new Date().toISOString(), createdBy: currentUser.email };
                await database.ref('users/' + uid).set(data);
                await database.ref('secretaries/' + uid).set(data);
                await database.ref('activities').push().set({
                    user: currentUserData.name || 'Directeur', action: 'Création secrétaire : ' + name, branch, branche: branch,
                    date: new Date().toLocaleDateString('fr-FR'), time: new Date().toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}), timestamp: Date.now()
                });
                closeModal('createSecretaryModal'); loadSecretaries(); loadAllUsers(); loadDashboardData();
                showNotification('Succès', 'Secrétaire créé pour ' + directorBranchLabel() + '.', 'success');
            } catch (error) { console.error(error); showNotification('Erreur', error.message || 'Création impossible.', 'error'); }
        }

        async function createNewTeacher() {
            const branch = requireDirectorBranch();
            const name = document.getElementById('teacherName').value.trim();
            const email = document.getElementById('teacherEmail').value.trim();
            const phone = document.getElementById('teacherPhone').value.trim();
            const section = document.getElementById('teacherSection').value;
            const teacherClass = document.getElementById('teacherClass').value;
            const password = document.getElementById('teacherPassword').value;
            const confirmPassword = document.getElementById('teacherConfirmPassword').value;
            if (!name || !email || !phone || !section || !teacherClass || !password || !confirmPassword) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires.', 'error'); return;
            }
            const selectedClass = (classesData.all || []).find(c => String(c.id) === String(teacherClass) || c.name === teacherClass);
            if (!selectedClass || normalizeDirectorBranch(selectedClass.branch) !== branch) {
                showNotification('Erreur', 'La classe sélectionnée ne fait pas partie de votre branche.', 'error'); return;
            }
            if (password !== confirmPassword || password.length < 6) {
                showNotification('Erreur', 'Vérifiez la confirmation et la longueur du mot de passe.', 'error'); return;
            }
            try {
                const credential = await createAccountWithEmailVerification(email, password);
                const uid = credential.user.uid;
                const data = { uid, name, email, role: 'teacher', branch, branche: branch, phone, section,
                    class: selectedClass.name, classId: selectedClass.id, status: 'active', emailVerified: false,
                    createdAt: new Date().toISOString(), createdBy: currentUser.email };
                await database.ref('users/' + uid).set(data);
                await database.ref('teachers/' + uid).set(data);
                await database.ref('activities').push().set({
                    user: currentUserData.name || 'Directeur', action: 'Création enseignant : ' + name, branch, branche: branch,
                    date: new Date().toLocaleDateString('fr-FR'), time: new Date().toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}), timestamp: Date.now()
                });
                closeModal('createTeacherModal'); loadTeachers(); loadAllUsers(); loadDashboardData();
                showNotification('Succès', 'Enseignant créé pour ' + directorBranchLabel() + '.', 'success');
            } catch (error) { console.error(error); showNotification('Erreur', error.message || 'Création impossible.', 'error'); }
        }

        async function createNewAccountant() {
            const branch = requireDirectorBranch();
            const name = document.getElementById('accountantName').value.trim();
            const email = document.getElementById('accountantEmail').value.trim();
            const phone = document.getElementById('accountantPhone').value.trim();
            const department = document.getElementById('accountantDepartment').value.trim();
            const password = document.getElementById('accountantPassword').value;
            const confirmPassword = document.getElementById('accountantConfirmPassword').value;
            if (!name || !email || !phone || !department || !password || !confirmPassword) {
                showNotification('Erreur', 'Veuillez remplir tous les champs obligatoires.', 'error'); return;
            }
            if (password !== confirmPassword || password.length < 6) {
                showNotification('Erreur', 'Vérifiez la confirmation et la longueur du mot de passe.', 'error'); return;
            }
            try {
                const credential = await createAccountWithEmailVerification(email, password);
                const uid = credential.user.uid;
                const data = { uid, name, email, role: 'accountant', branch, branche: branch, phone, department,
                    status: 'active', emailVerified: false, createdAt: new Date().toISOString(), createdBy: currentUser.email };
                await database.ref('users/' + uid).set(data);
                await database.ref('accountants/' + uid).set(data);
                await database.ref('activities').push().set({
                    user: currentUserData.name || 'Directeur', action: 'Création comptable : ' + name, branch, branche: branch,
                    date: new Date().toLocaleDateString('fr-FR'), time: new Date().toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}), timestamp: Date.now()
                });
                closeModal('createAccountantModal'); loadAccountants(); loadAllUsers(); loadDashboardData();
                showNotification('Succès', 'Comptable créé pour ' + directorBranchLabel() + '.', 'success');
            } catch (error) { console.error(error); showNotification('Erreur', error.message || 'Création impossible.', 'error'); }
        }

        async function createNewStudent() {
            const branch = requireDirectorBranch();
            const lastName = document.getElementById('studentLastName').value.trim();
            const firstName = document.getElementById('studentFirstName').value.trim();
            const birthDate = document.getElementById('studentBirthDate').value;
            const studentClass = document.getElementById('studentClass').value;
            const parentPhone1 = document.getElementById('studentParentPhone1').value.trim();
            const parentPhone2 = document.getElementById('studentParentPhone2').value.trim();
            const parentEmail = document.getElementById('studentParentEmail').value.trim();
            const address = document.getElementById('studentAddress').value.trim();
            const selectedClass = (classesData.all || []).find(c => String(c.id) === String(studentClass) || c.name === studentClass);
            if (!lastName || !firstName || !birthDate || !studentClass || !parentPhone1) {
                showNotification('Erreur', 'Veuillez remplir les champs obligatoires.', 'error'); return;
            }
            if (!selectedClass || normalizeDirectorBranch(selectedClass.branch) !== branch) {
                showNotification('Erreur', 'La classe sélectionnée ne fait pas partie de votre branche.', 'error'); return;
            }
            try {
                const registered = document.getElementById('studentRegisteredThisTrimester').checked;
                const coaching = document.getElementById('studentCoachingEnrolled').checked;
                const transport = document.getElementById('studentTransportEnrolled').checked;
                const fullName = firstName + ' ' + lastName;
                const reference = await generateStudentUID(branch, selectedClass.name, fullName);
                const studentData = {
                    matricule: 'EFS' + new Date().getFullYear() + Math.floor(Math.random() * 100000).toString().padStart(5, '0'),
                    reference, fullName, firstName, lastName, dateOfBirth: birthDate, branch, branche: branch,
                    branchName: directorBranchLabel(), class: selectedClass.name, classId: selectedClass.id,
                    parentPhone1, parentPhone2, parentEmail, address, status: 'active',
                    createdAt: new Date().toISOString(), createdBy: currentUser.email,
                    registeredThisTrimester: registered,
                    registrationFee: registered ? Number(document.getElementById('studentRegistrationFee').value) || 0 : 0,
                    coachingEnrolled: coaching,
                    coachingMonthlyFee: coaching ? Number(document.getElementById('studentCoachingMonthlyFee').value) || 0 : 0,
                    transportEnrolled: transport,
                    transportMonthlyFee: transport ? Number(document.getElementById('studentTransportMonthlyFee').value) || 0 : 0
                };
                await database.ref('students').push().set(studentData);
                await database.ref('activities').push().set({
                    user: currentUserData.name || 'Directeur', action: 'Inscription élève : ' + fullName, branch, branche: branch,
                    date: new Date().toLocaleDateString('fr-FR'), time: new Date().toLocaleTimeString('fr-FR', {hour:'2-digit',minute:'2-digit'}), timestamp: Date.now()
                });
                closeModal('createStudentModal'); loadStudents(); loadDashboardData();
                if (document.getElementById('myClass')?.classList.contains('active')) setTimeout(renderDirectorMyClass, 250);
                showNotification('Succès', fullName + ' a été inscrit dans ' + directorBranchLabel() + '.', 'success');
            } catch (error) { console.error(error); showNotification('Erreur', error.message || 'Inscription impossible.', 'error'); }
        }

        function saveFeesConfiguration() {
            const branch = requireDirectorBranch();
            const trimester = document.getElementById('feesTrimester').value;
            const academicYear = document.getElementById('feesAcademicYear').value;
            if (!trimester || !academicYear) {
                showNotification('Erreur', 'Sélectionnez le trimestre et l’année scolaire.', 'error'); return;
            }
            const feesConfig = {
                branch, branche: branch, trimester, academicYear,
                schoolFees: {
                    minervale: Number(document.getElementById('feeMinervale').value) || 0,
                    transport: Number(document.getElementById('feeTransport').value) || 0,
                    coaching: Number(document.getElementById('feeCoaching').value) || 0,
                    uniform: Number(document.getElementById('feeUniform').value) || 0
                },
                additionalFees: {
                    lunch: Number(document.getElementById('feeLunch').value) || 0,
                    breakfast: Number(document.getElementById('feeBreakfast').value) || 0,
                    schoolMaterial: Number(document.getElementById('feeSchoolMaterial').value) || 0,
                    insurance: Number(document.getElementById('feeInsurance').value) || 0
                },
                createdAt: new Date().toISOString(), createdBy: currentUser.email
            };
            feesConfig.total = Object.values(feesConfig.schoolFees).reduce((a,b)=>a+b,0) +
                Object.values(feesConfig.additionalFees).reduce((a,b)=>a+b,0);
            const key = getFeesConfigKey(branch, trimester, academicYear);
            database.ref('feesConfiguration/' + key).set(feesConfig)
                .then(() => { showNotification('Succès', 'Frais enregistrés pour ' + directorBranchLabel() + '.', 'success'); closeModal('configureFeesModal'); })
                .catch(error => { console.error(error); showNotification('Erreur', error.message || 'Enregistrement impossible.', 'error'); });
        }

        function loadFeesConfiguration() {
            const branch = requireDirectorBranch();
            const trimester = document.getElementById('feesTrimester').value;
            const academicYear = document.getElementById('feesAcademicYear').value;
            if (!trimester || !academicYear) return;
            const key = getFeesConfigKey(branch, trimester, academicYear);
            database.ref('feesConfiguration/' + key).once('value')
                .then(snapshot => {
                    if (snapshot.exists() && recordBelongsToDirectorBranch(snapshot.val())) populateFeesConfiguration(snapshot.val());
                    else clearFeesConfigurationFields();
                    applyBranchFeeRules(branch, trimester);
                })
                .catch(error => {
                    console.error('Fees branch read error:', error);
                    clearFeesConfigurationFields();
                    showNotification('Erreur', 'Configuration des frais indisponible pour votre branche.', 'error');
                });
        }

        async function loadAcademicData() {
            const tbody = document.getElementById('homeworkTable');
            if (!tbody) return;
            tbody.innerHTML = '';
            try {
                const lessons = await getDirectorBranchData('lesson_preparations');
                const rows = Object.values(lessons).filter(recordBelongsToDirectorBranch)
                    .sort((a,b) => String(b.lessonDate || '').localeCompare(String(a.lessonDate || '')));
                if (!rows.length) {
                    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Aucune préparation pédagogique enregistrée pour votre branche.</td></tr>';
                    return;
                }
                rows.forEach(item => {
                    const row = document.createElement('tr');
                    row.innerHTML = '<td>' + escapeDirectorHtml(item.subject || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(item.class || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(item.teacherName || item.teacher || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(item.lessonDate || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(item.dueDate || 'N/A') + '</td>' +
                        '<td>' + escapeDirectorHtml(item.status || 'Enregistré') + '</td><td>—</td>';
                    tbody.appendChild(row);
                });
            } catch (error) {
                console.error('Academic branch error:', error);
                tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Données académiques indisponibles.</td></tr>';
            }
        }

        async function loadGallery() {
            const grid = document.getElementById('galleryGrid');
            if (!grid) return;
            grid.innerHTML = '';
            try {
                const gallery = await getDirectorBranchData('gallery');
                const items = Object.values(gallery).filter(recordBelongsToDirectorBranch);
                if (!items.length) {
                    grid.innerHTML = '<p class="text-muted">Aucune image publiée pour votre branche.</p>';
                    return;
                }
                items.forEach(item => {
                    const card = document.createElement('div');
                    card.className = 'gallery-item';
                    const image = item.imageUrl || item.image || item.url || '';
                    card.innerHTML = (image ? '<img class="gallery-img" src="' + escapeDirectorHtml(image) + '" alt="' + escapeDirectorHtml(item.title || 'Galerie') + '">' : '') +
                        '<div class="gallery-info"><h6 class="fw-bold">' + escapeDirectorHtml(item.title || 'Activité') + '</h6>' +
                        '<p class="text-muted mb-1">' + escapeDirectorHtml(item.date || item.eventDate || '') + '</p>' +
                        '<span class="badge-modern badge-primary">' + escapeDirectorHtml(item.category || 'Activité') + '</span></div>';
                    grid.appendChild(card);
                });
            } catch (error) {
                console.error('Gallery branch error:', error);
                grid.innerHTML = '<p class="text-muted">Galerie indisponible.</p>';
            }
        }

        async function loadMessages() {
            const list = document.getElementById('messagesList');
            if (!list) return;
            list.innerHTML = '';
            try {
                const messages = await getDirectorBranchData('messages');
                const items = Object.values(messages).filter(recordBelongsToDirectorBranch)
                    .sort((a,b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
                if (!items.length) {
                    list.innerHTML = '<p class="text-muted">Aucun message destiné à votre branche.</p>';
                    return;
                }
                items.forEach(item => {
                    const card = document.createElement('div');
                    card.className = 'message-item' + (item.read ? '' : ' unread');
                    card.innerHTML = '<h6 class="fw-bold">' + escapeDirectorHtml(item.senderName || item.sender || 'Message') + '</h6>' +
                        '<p class="text-muted mb-1">' + escapeDirectorHtml(item.senderEmail || '') + '</p>' +
                        '<strong>' + escapeDirectorHtml(item.subject || 'Sans sujet') + '</strong>' +
                        '<p class="mb-0">' + escapeDirectorHtml(item.content || item.message || '') + '</p>';
                    list.appendChild(card);
                });
            } catch (error) {
                console.error('Messages branch error:', error);
                list.innerHTML = '<p class="text-muted">Messages indisponibles.</p>';
            }
        }

        function generateReport() {
            const type = document.getElementById('reportType').value;
            const period = document.getElementById('reportPeriod').value;
            showNotification('Rapport', 'Le rapport ' + type + ' sera limité à ' + directorBranchLabel() + ' (' + period + ').', 'info');
        }

        function saveBranchSettings() {
            showNotification('Information', 'Les paramètres de branche sont gérés par l’administration IT. Votre branche reste : ' + directorBranchLabel() + '.', 'info');
        }

        async function updateTeacher() {
            const uid = currentEditingTeacherUid;
            const existing = teachersData.find(item => item.uid === uid && recordBelongsToDirectorBranch(item));
            if (!existing) { showNotification('Accès refusé', 'Cet enseignant ne relève pas de votre branche.', 'error'); return; }
            const name = document.getElementById('editTeacherName').value.trim();
            const phone = document.getElementById('editTeacherPhone').value.trim();
            const section = document.getElementById('editTeacherSection').value;
            const status = document.getElementById('editTeacherStatus').value;
            const classSelect = document.getElementById('editTeacherClass');
            const selectedClasses = Array.from(classSelect.selectedOptions).map(option => option.value);
            if (!name || !phone || !section || !selectedClasses.length) {
                showNotification('Erreur', 'Veuillez remplir les champs obligatoires.', 'error'); return;
            }
            const classNames = selectedClasses.map(id => (classesData.all || []).find(c => c.id === id)?.name || id);
            const update = { name, branch: currentDirectorBranch, branche: currentDirectorBranch, phone, section,
                class: classNames.join(', '), classIds: selectedClasses, status, updatedAt: new Date().toISOString() };
            try {
                await Promise.all([
                    database.ref('teachers/' + uid).update(update),
                    database.ref('users/' + uid).update(update)
                ]);
                await database.ref('activities').push().set({
                    user: currentUserData.name || 'Directeur', action: 'Modification enseignant : ' + name,
                    branch: currentDirectorBranch, branche: currentDirectorBranch, timestamp: Date.now(),
                    date: new Date().toLocaleDateString('fr-FR'), time: new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})
                });
                closeModal('editTeacherModal'); currentEditingTeacherUid = null; loadTeachers();
                showNotification('Succès', 'Enseignant mis à jour dans votre branche.', 'success');
            } catch (error) { console.error(error); showNotification('Erreur', error.message || 'Modification impossible.', 'error'); }
        }

        function editTeacher(uid) {
            const teacher = teachersData.find(item => item.uid === uid && recordBelongsToDirectorBranch(item));
            if (!teacher) { showNotification('Accès refusé', 'Enseignant hors de votre branche.', 'error'); return; }
            currentEditingTeacherUid = uid;
            document.getElementById('editTeacherName').value = teacher.name || '';
            document.getElementById('editTeacherEmail').value = teacher.email || '';
            document.getElementById('editTeacherBranch').value = currentDirectorBranch;
            document.getElementById('editTeacherPhone').value = teacher.phone || '';
            document.getElementById('editTeacherSection').value = teacher.section || '';
            document.getElementById('editTeacherStatus').value = teacher.status || 'active';
            const classes = Array.isArray(teacher.class) ? teacher.class : (teacher.class ? teacher.class.split(',').map(x => x.trim()) : []);
            populateEditTeacherClassSelect(classes);
            lockDirectorBranchSelect('editTeacherBranch', false);
            document.getElementById('editTeacherModal').style.display = 'flex';
        }

        async function deleteBranchRecord(collection, uid, localRecords, label) {
            const item = (localRecords || []).find(record => record.uid === uid && recordBelongsToDirectorBranch(record));
            if (!item) { showNotification('Accès refusé', 'Cet élément ne relève pas de votre branche.', 'error'); return; }
            if (!confirm('Supprimer ' + label + ' ? Cette action est définitive.')) return;
            try {
                await database.ref(collection + '/' + uid).remove();
                if (collection !== 'students') await database.ref('users/' + uid).remove();
                await database.ref('activities').push().set({
                    user: currentUserData.name || 'Directeur', action: 'Suppression ' + label,
                    branch: currentDirectorBranch, branche: currentDirectorBranch, timestamp: Date.now(),
                    date: new Date().toLocaleDateString('fr-FR'), time: new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})
                });
                showNotification('Succès', label + ' supprimé de votre branche.', 'success');
                if (collection === 'students') { loadStudents(); loadDashboardData(); }
                else if (collection === 'teachers') { loadTeachers(); loadAllUsers(); loadDashboardData(); }
                else if (collection === 'secretaries') { loadSecretaries(); loadAllUsers(); loadDashboardData(); }
                else if (collection === 'accountants') { loadAccountants(); loadAllUsers(); loadDashboardData(); }
                else { loadAllUsers(); loadDashboardData(); }
            } catch (error) { console.error(error); showNotification('Erreur', error.message || 'Suppression impossible.', 'error'); }
        }

        function deleteUser(uid) { deleteBranchRecord('users', uid, usersData, 'cet utilisateur'); }
        function deleteSecretary(uid) { deleteBranchRecord('secretaries', uid, secretariesData, 'ce secrétaire'); }
        function deleteTeacher(uid) { deleteBranchRecord('teachers', uid, teachersData, 'cet enseignant'); }
        function deleteAccountant(uid) { deleteBranchRecord('accountants', uid, accountantsData, 'ce comptable'); }
        function deleteStudent(key) {
            const student = studentsData.find(item => item.key === key && recordBelongsToDirectorBranch(item));
            if (!student) { showNotification('Accès refusé', 'Cet élève ne relève pas de votre branche.', 'error'); return; }
            deleteBranchRecord('students', key, studentsData.map(item => ({ ...item, uid: item.key })), 'cet élève');
        }

        let directorGradeViewerReady = false;
        let directorGradeStudents = [];
        let directorGradeTests = [];
        let directorGradeBulletins = [];

        function directorGradeClassOf(record) {
            return String(record.class || record.className || record.classe || record.studentClass || '').trim();
        }
        function directorGradeNameOf(student) {
            return String(student.name || student.nom || [student.firstName, student.lastName].filter(Boolean).join(' ') || student.fullName || 'Élève').trim();
        }
        function directorGradeTermOf(record) {
            return String(record.trimester || record.trimestre || record.term || '').replace('T','').trim();
        }
        function directorGradeSafeText(value) {
            return escapeDirectorHtml(value == null ? '' : String(value));
        }
        async function loadDirectorGradeViewer() {
            const rows = document.getElementById('directorGradeRows');
            if (rows) rows.innerHTML = '<tr><td colspan="7">Chargement des résultats scolaires…</td></tr>';
            try {
                const [studentsResult, cotResult, reportResult] = await Promise.allSettled([getDirectorStudentsData(), database.ref('cotations').once('value'), database.ref('reports').once('value')]);
                if (studentsResult.status !== 'fulfilled') throw studentsResult.reason;
                const students = studentsResult.value;
                const cotSnap = cotResult.status === 'fulfilled' ? cotResult.value : null;
                const reportSnap = reportResult.status === 'fulfilled' ? reportResult.value : null;
                if (!cotSnap) console.warn('Lecture cotations impossible:', cotResult.reason);
                if (!reportSnap) console.warn('Lecture reports impossible:', reportResult.reason);
                directorGradeStudents = Object.entries(students || {}).map(([key, s]) => ({ id: String(s.id || s._id || key), key, ...s }))
                    .filter(s => recordBelongsToDirectorBranch(s));
                const allowedClasses = new Set((classesData.all || []).map(c => String(c.name || '').trim().toUpperCase()));
                const studentById = new Map();
                directorGradeStudents.forEach(s => {
                    studentById.set(String(s.id), s);
                    studentById.set(String(s.key), s);
                });
                const normalizeKey = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
                const branchKey = normalizeKey(currentDirectorBranch || '');
                directorGradeTests = [];
                if (cotSnap && cotSnap.exists()) cotSnap.forEach(child => {
                    const key = String(child.key || '');
                    const keyIsBranchScoped = !!branchKey && key.toLowerCase().startsWith(branchKey + '_');
                    const rootValue = child.val() || {};
                    const candidates = rootValue.entries ? [[key, rootValue]] : Object.entries(rootValue);
                    candidates.forEach(([assessmentId, rec]) => {
                        if (!rec || typeof rec !== 'object' || !rec.entries) return;
                        const cls = directorGradeClassOf(rec) || (classesData.all || []).map(c => c.name)
                            .find(name => key.toLowerCase().includes('_' + normalizeKey(name) + '_')) || '';
                        if (!cls || !allowedClasses.has(String(cls).toUpperCase())) return;
                        if (!recordBelongsToDirectorBranch(rec) && !keyIsBranchScoped) return;
                        const keyType = key.toUpperCase().match(/_(TJ|EX)$/);
                        const typeCode = String(rec.type || (keyType && keyType[1]) || '').toUpperCase();
                        const assessmentType = typeCode === 'EX' || /exam/i.test(typeCode) ? 'exams' :
                            typeCode === 'TJ' || /test|travail/i.test(typeCode) ? 'tests' : '';
                        if (!assessmentType) return;
                        Object.entries(rec.entries || {}).forEach(([sid, subEntries]) => {
                            const student = studentById.get(String(sid));
                            if (!student) return;
                            Object.entries(subEntries || {}).forEach(([subBranch, entry]) => {
                                const score = Number(entry && typeof entry === 'object' ? entry.score : entry);
                                if (!Number.isFinite(score)) return;
                                const config = rec.exerciseConfig || {};
                                const normalizedSub = normalizeKey(subBranch);
                                const rawMax = config[normalizedSub] ?? config[subBranch] ?? (assessmentType === 'exams' ? rec.maxScore : 100);
                                const max = Number(rawMax);
                                directorGradeTests.push({
                                    studentId: String(student.id), studentName: directorGradeNameOf(student),
                                    className: cls, subject: rec.subject || key.split('_').slice(2,-2).join(' ') || '—',
                                    type: assessmentType, assessment: rec.label || (assessmentType === 'exams' ? 'Examen du trimestre' : 'Test'),
                                    subBranch, score, maxScore: Number.isFinite(max) && max > 0 ? max : null,
                                    term: directorGradeTermOf(rec) || ((key.match(/_T([123])_(?:TJ|EX)$/i) || [])[1] || ''),
                                    date: rec.startDate || rec.createdAt || rec.updatedAt || ''
                                });
                            });
                        });
                    });
                });
                directorGradeBulletins = [];
                if (reportSnap && reportSnap.exists()) reportSnap.forEach(child => {
                    const b = child.val() || {};
                    const studentId = String(b.studentId || b.id || b._id || '');
                    const student = studentById.get(studentId);
                    if (!student) return;
                    if (b.reportType && !String(b.reportType).toLowerCase().includes('bulletin')) return;
                    directorGradeBulletins.push({
                        studentId, studentName: directorGradeNameOf(student),
                        className: directorGradeClassOf(student) || directorGradeClassOf(b),
                        term: directorGradeTermOf(b), year: b.schoolYear || b.annee || '',
                        status: b.status || 'Enregistré', subjectCount: Object.keys(b.skills || b.notes || {}).length,
                        average: b.average ?? b.moyenne ?? b.generalAverage ?? null,
                        teacherName: b.teacherName || b.savedBy || ''
                    });
                });
                const classSelect = document.getElementById('directorGradeClass');
                if (classSelect) {
                    const current = classSelect.value;
                    classSelect.innerHTML = '<option value="">Toutes les classes</option>' + (classesData.all || []).map(c =>
                        '<option value="' + directorGradeSafeText(c.name) + '">' + directorGradeSafeText(c.name) + '</option>').join('');
                    if ([...classSelect.options].some(o => o.value === current)) classSelect.value = current;
                }
                const studentSelect = document.getElementById('directorGradeStudent');
                if (studentSelect) {
                    const current = studentSelect.value;
                    studentSelect.innerHTML = '<option value="">Tous les élèves de la branche</option>' + directorGradeStudents
                        .sort((a,b) => directorGradeNameOf(a).localeCompare(directorGradeNameOf(b), 'fr'))
                        .map(s => '<option value="' + directorGradeSafeText(s.id) + '">' + directorGradeSafeText(directorGradeNameOf(s)) + '</option>').join('');
                    if ([...studentSelect.options].some(o => o.value === current)) studentSelect.value = current;
                }
                filterDirectorGradeStudents();
                directorGradeViewerReady = true;
                renderDirectorGradeViewer();
            } catch (error) {
                console.error('Consultation des résultats scolaires:', error);
                if (rows) rows.innerHTML = '<tr><td colspan="7">Erreur de chargement : ' + directorGradeSafeText(error.message) + '</td></tr>';
                showNotification('Erreur', 'Chargement des résultats impossible.', 'error');
            }
        }

        function filterDirectorGradeStudents() {
            const className = document.getElementById('directorGradeClass')?.value || '';
            const select = document.getElementById('directorGradeStudent');
            if (!select) return;
            const current = select.value;
            const list = directorGradeStudents.filter(s => !className || directorGradeClassOf(s).toUpperCase() === className.toUpperCase());
            select.innerHTML = '<option value="">Toute la classe</option>' + list.sort((a,b) => directorGradeNameOf(a).localeCompare(directorGradeNameOf(b), 'fr')).map(s => '<option value="' + directorGradeSafeText(s.id) + '">' + directorGradeSafeText(directorGradeNameOf(s)) + '</option>').join('');
            if ([...select.options].some(o => o.value === current)) select.value = current;
        }
        function renderDirectorGradeViewer() {
            if (!directorGradeViewerReady) return;
            const type = document.getElementById('directorGradeType')?.value || 'tests';
            const cls = document.getElementById('directorGradeClass')?.value || '';
            const sid = document.getElementById('directorGradeStudent')?.value || '';
            const term = document.getElementById('directorGradeTerm')?.value || '';
            const profile = document.getElementById('directorGradeProfile');
            const records = (type === 'bulletins' ? directorGradeBulletins : directorGradeTests.filter(r => r.type === type)).filter(r => (!cls || String(r.className).toUpperCase() === cls.toUpperCase()) && (!sid || String(r.studentId) === sid) && (!term || !r.term || r.term === term));
            if (!records.length) { document.getElementById('directorGradeSummary').innerHTML = '<div class="alert alert-info w-100">Aucune note enregistrée pour cette sélection.</div>'; profile.innerHTML = '<div class="alert alert-warning">Aucun résultat détaillé disponible. Vérifiez que les cotations ont été enregistrées.</div>'; return; }
            const totalPoints = records.reduce((n,r) => n + Number(type === 'bulletins' ? (r.average || 0) : r.score || 0), 0);
            document.getElementById('directorGradeSummary').innerHTML = '<div class="col-md-4"><div class="card-modern"><small>Évaluations / résultats</small><h3>' + records.length + '</h3></div></div><div class="col-md-4"><div class="card-modern"><small>Total des points</small><h3>' + totalPoints.toFixed(2) + '</h3></div></div><div class="col-md-4"><div class="card-modern"><small>Élèves affichés</small><h3>' + new Set(records.map(r=>r.studentId)).size + '</h3></div></div>';
            const groups = new Map();
            records.forEach(r => { const key=String(r.studentId); if(!groups.has(key)) groups.set(key,{name:r.studentName,cls:r.className,rows:[]}); groups.get(key).rows.push(r); });
            profile.innerHTML = [...groups.values()].map(g => {
                const sum=g.rows.reduce((n,r)=>n+Number(type==='bulletins'?(r.average||0):r.score||0),0);
                const subjects=new Map(); g.rows.forEach(r=>{const subject=r.subject||'Matière non précisée';if(!subjects.has(subject))subjects.set(subject,[]);subjects.get(subject).push(r);});
                const detail=[...subjects.entries()].map(([subject,items])=>{const subs=new Map();items.forEach(r=>{const sub=r.subBranch||(type==='bulletins'?'Moyenne générale':'Total');if(!subs.has(sub))subs.set(sub,{score:0,max:0,count:0});const v=subs.get(sub);v.score+=Number(type==='bulletins'?(r.average||0):r.score||0);v.max+=Number(r.maxScore||0);v.count++;});return '<div class="mb-3"><h6 class="fw-bold">'+directorGradeSafeText(subject)+'</h6><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Sous-branche</th><th>Points obtenus</th><th>Barème</th><th>Évaluations</th></tr></thead><tbody>'+[...subs.entries()].map(([sub,v])=>'<tr><td>'+directorGradeSafeText(sub)+'</td><td><strong>'+v.score.toFixed(2)+'</strong></td><td>'+(v.max?v.max.toFixed(2):'—')+'</td><td>'+v.count+'</td></tr>').join('')+'</tbody></table></div></div>';}).join('');
                return '<section class="card-modern mb-3 p-3"><div class="d-flex justify-content-between flex-wrap"><div><h5 class="fw-bold mb-1">'+directorGradeSafeText(g.name)+'</h5><span class="text-muted">'+directorGradeSafeText(g.cls||'')+' · '+directorGradeSafeText(type==='tests'?'Tests':type==='exams'?'Examens':'Bulletins')+'</span></div><div class="text-end"><small>Total des points</small><h3>'+sum.toFixed(2)+'</h3></div></div><hr>'+detail+'</section>';
            }).join('');
        }
        function downloadDirectorGradeProfile() {
            const type=document.getElementById('directorGradeType')?.value||'tests', cls=document.getElementById('directorGradeClass')?.value||'', sid=document.getElementById('directorGradeStudent')?.value||'', term=document.getElementById('directorGradeTerm')?.value||'';
            const rows=(type==='bulletins'?directorGradeBulletins:directorGradeTests.filter(r=>r.type===type)).filter(r=>(!cls||String(r.className).toUpperCase()===cls.toUpperCase())&&(!sid||String(r.studentId)===sid)&&(!term||!r.term||r.term===term));
            const csv=[['Élève','Classe','Matière','Sous-branche','Évaluation','Points obtenus','Barème','Trimestre'],...rows.map(r=>[r.studentName,r.className,r.subject,r.subBranch||'',r.assessment||'Bulletin',type==='bulletins'?r.average:r.score,r.maxScore||'',r.term||''])].map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');
            const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='resultats-'+(cls||'branche')+'-'+(sid||'classe')+'.csv';a.click();URL.revokeObjectURL(url);
        }
    
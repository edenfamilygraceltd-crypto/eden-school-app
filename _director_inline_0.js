
        // Définir logout de manière précoce pour éviter les problèmes de timing
        let auth = null;
        let currentUser = null;
        let currentUserData = null;

        function logout() {
            if (!auth) {
                console.error('Firebase auth not initialized yet. Please try again.');
                alert('Erreur: Authentification non initialisée. Veuillez réessayer.');
                return;
            }

            if (confirm('Êtes-vous sûr de vouloir vous déconnecter ?')) {
                auth.signOut().then(() => {
                    console.log('Déconnexion réussie');
                    if (typeof showNotification === 'function') {
                        showNotification('Déconnexion', 'Vous avez été déconnecté avec succès', 'success');
                    }
                    setTimeout(() => {
                        window.location.href = 'Auth.html';
                    }, 500);
                }).catch((error) => {
                    console.error('Erreur lors de la déconnexion:', error);
                    if (typeof showNotification === 'function') {
                        showNotification('Erreur', 'Erreur lors de la déconnexion: ' + error.message, 'error');
                    } else {
                        alert('Erreur: ' + error.message);
                    }
                });
            }
        }
    
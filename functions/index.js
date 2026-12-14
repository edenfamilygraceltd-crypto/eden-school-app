const { onRequest } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getDatabase } = require("firebase-admin/database");
const logger = require("firebase-functions/logger");

initializeApp({
  databaseURL: "https://edensmart-app-default-rtdb.firebaseio.com"
});

const auth = getAuth();
const db = getDatabase();

exports.api = onRequest({ region: "us-central1", maxInstances: 10 }, async (req, res) => {
  if (req.method !== "POST" || req.path !== "/api/admin/update-account") {
    return res.status(404).json({ success: false, error: "Route introuvable." });
  }

  try {
    const authorization = String(req.headers.authorization || "");
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) return res.status(401).json({ success: false, error: "Authentification requise." });

    const caller = await auth.verifyIdToken(tokenMatch[1], true);
    const callerSnapshot = await db.ref("users/" + caller.uid).get();
    const callerProfile = callerSnapshot.val() || {};
    const callerRole = String(callerProfile.role || "").trim().toLowerCase();
    if (!["it admin", "admin"].includes(callerRole)) {
      return res.status(403).json({ success: false, error: "Accès réservé à l'IT Admin." });
    }

    const { uid, email, password, displayName } = req.body || {};
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!uid || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: "UID ou adresse email invalide." });
    }
    if (password && String(password).length < 6) {
      return res.status(400).json({ success: false, error: "Le mot de passe doit contenir au moins 6 caractères." });
    }

    const authChanges = { email: cleanEmail };
    if (password) authChanges.password = String(password);
    if (displayName) authChanges.displayName = String(displayName).trim();
    await auth.updateUser(String(uid), authChanges);

    const profileUpdates = { email: cleanEmail, updatedAt: new Date().toISOString() };
    if (displayName) {
      profileUpdates.nom = String(displayName).trim();
      profileUpdates.name = String(displayName).trim();
    }

    const profilePaths = ["users/" + uid, "directors/" + uid, "teachers/" + uid, "secretaries/" + uid, "accountant/" + uid];
    const patch = {};
    for (const profilePath of profilePaths) {
      const snapshot = await db.ref(profilePath).get();
      if (snapshot.exists()) patch[profilePath] = profileUpdates;
    }
    if (Object.keys(patch).length) await db.ref().update(patch);
    if (password) await auth.revokeRefreshTokens(String(uid));

    return res.json({ success: true, message: "Compte Firebase mis à jour avec succès." });
  } catch (error) {
    logger.error("Erreur update-account", error);
    let status = 500;
    if (error.code === "auth/user-not-found") status = 404;
    else if (error.code === "auth/email-already-exists") status = 409;
    else if (error.code === "auth/invalid-email") status = 400;
    else if (error.code === "auth/id-token-expired" || error.code === "auth/invalid-id-token") status = 401;
    return res.status(status).json({ success: false, error: error.message || "Erreur interne du serveur." });
  }
});

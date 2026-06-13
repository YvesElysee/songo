/**
 * -------------------------------------------------------------------------
 * SONGO - SERVEUR NODE.JS / SOCKET.IO (Remplace serveur.php)
 * -------------------------------------------------------------------------
 * Mballa Yves Elysée - Backend temps réel pour le jeu traditionnel Songo
 * Déploiement tout-en-un sur Render (backend + frontend statique)
 * -------------------------------------------------------------------------
 */

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*" },
    pingInterval: 10000,
    pingTimeout: 5000,
});

// Servir les fichiers statiques (HTML, CSS, JS) depuis /public
app.use(express.static(path.join(__dirname, "public")));

// Fallback → index.html
app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ======================== GESTION DES PARTIES ========================

// Stockage en mémoire des parties actives
const parties = {};

/**
 * Crée un état initial de partie Songo (14 cases × 5 graines)
 */
function creerPartieVierge() {
    return {
        plateau: Array(14).fill(5),
        scoreJ1: 0,
        scoreJ2: 0,
        tour: 1,
        statut: "En cours",
        joueurs: {},    // socketId → rôle (1 ou 2)
        nbJoueurs: 0,
    };
}

/**
 * Trouve une room disponible ou en crée une nouvelle
 */
function trouverOuCreerRoom() {
    for (const roomId in parties) {
        if (parties[roomId].nbJoueurs < 2) {
            return roomId;
        }
    }
    const newRoomId = "songo_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);
    parties[newRoomId] = creerPartieVierge();
    return newRoomId;
}

// ======================== LOGIQUE DU JEU ========================

/**
 * Port fidèle de la logique PHP : semailles, captures, rafle, solidarité
 */
function executerCoup(gameState, indexCase, idJoueur) {
    // 1. Contrôle du tour
    if (idJoueur !== gameState.tour) {
        return { success: false, message: "Ce n'est pas votre tour !" };
    }

    // 2. Validation des index
    if (indexCase < 0 || indexCase > 13) {
        return { success: false, message: "Case inexistante." };
    }

    // 3. Règles territoriales
    if (idJoueur === 1 && (indexCase < 0 || indexCase > 6)) {
        return { success: false, message: "Jouez dans votre camp (Sud) !" };
    }
    if (idJoueur === 2 && (indexCase < 7 || indexCase > 13)) {
        return { success: false, message: "Jouez dans votre camp (Nord) !" };
    }

    // 4. Case non vide
    let grainesASemer = gameState.plateau[indexCase];
    if (grainesASemer === 0) {
        return { success: false, message: "La case choisie est vide !" };
    }

    // 5. Règle de solidarité
    const debutAdversaire = idJoueur === 1 ? 7 : 0;
    const finAdversaire = idJoueur === 1 ? 13 : 6;

    let campAdverseVide = true;
    for (let k = debutAdversaire; k <= finAdversaire; k++) {
        if (gameState.plateau[k] > 0) {
            campAdverseVide = false;
            break;
        }
    }

    if (campAdverseVide) {
        let indexSimule = indexCase;
        let grainesSimulees = grainesASemer;
        let nourritAdversaire = false;

        while (grainesSimulees > 0) {
            indexSimule = (indexSimule - 1 + 14) % 14;
            if (indexSimule === indexCase) continue;
            if (indexSimule >= debutAdversaire && indexSimule <= finAdversaire) {
                nourritAdversaire = true;
            }
            grainesSimulees--;
        }

        if (!nourritAdversaire) {
            const debutMonCamp = idJoueur === 1 ? 0 : 7;
            const finMonCamp = idJoueur === 1 ? 6 : 13;
            let unCoupNourricierExiste = false;

            for (let c = debutMonCamp; c <= finMonCamp; c++) {
                let gMonCamp = gameState.plateau[c];
                if (gMonCamp > 0) {
                    let idxS = c;
                    while (gMonCamp > 0) {
                        idxS = (idxS - 1 + 14) % 14;
                        if (idxS === c) continue;
                        if (idxS >= debutAdversaire && idxS <= finAdversaire) {
                            unCoupNourricierExiste = true;
                            break;
                        }
                        gMonCamp--;
                    }
                    if (unCoupNourricierExiste) break;
                }
            }

            if (unCoupNourricierExiste) {
                return { success: false, message: "Règle de Solidarité violée ! Vous devez nourrir votre adversaire." };
            }
        }
    }

    // 6. Semailles
    gameState.plateau[indexCase] = 0;
    let currentIndex = indexCase;

    if (grainesASemer > 13) {
        // Tour complet + distribution exclusive dans le camp adverse
        for (let i = 0; i < 14; i++) {
            if (i !== indexCase) {
                gameState.plateau[i]++;
            }
        }
        grainesASemer -= 13;

        currentIndex = idJoueur === 1 ? 13 : 6;
        while (grainesASemer > 0) {
            gameState.plateau[currentIndex]++;
            grainesASemer--;
            if (grainesASemer > 0) {
                currentIndex--;
                if (idJoueur === 1 && currentIndex < 7) currentIndex = 13;
                if (idJoueur === 2 && currentIndex < 0) currentIndex = 6;
            }
        }
    } else {
        // Distribution standard
        while (grainesASemer > 0) {
            currentIndex = (currentIndex - 1 + 14) % 14;
            if (currentIndex === indexCase) continue;
            gameState.plateau[currentIndex]++;
            grainesASemer--;
        }
    }

    // 7. Captures et rafle
    let cibleAdverse = false;
    if (idJoueur === 1 && currentIndex >= 7 && currentIndex <= 13) cibleAdverse = true;
    if (idJoueur === 2 && currentIndex >= 0 && currentIndex <= 6) cibleAdverse = true;

    let gainPotentiel = 0;
    const casesAVider = [];
    let indexRafle = currentIndex;
    let rafleAdverse = cibleAdverse;

    while (rafleAdverse && gameState.plateau[indexRafle] >= 2 && gameState.plateau[indexRafle] <= 4) {
        if (idJoueur === 1 && indexRafle === 7) break;
        if (idJoueur === 2 && indexRafle === 6) break;

        gainPotentiel += gameState.plateau[indexRafle];
        casesAVider.push(indexRafle);

        indexRafle = (indexRafle + 1) % 14;
        rafleAdverse =
            (idJoueur === 1 && indexRafle >= 7 && indexRafle <= 13) ||
            (idJoueur === 2 && indexRafle >= 0 && indexRafle <= 6);
    }

    // Validation anti-famine
    let grainesRestantes = 0;
    for (let i = debutAdversaire; i <= finAdversaire; i++) {
        grainesRestantes += gameState.plateau[i];
    }

    let messageCapture = "";

    if (gainPotentiel > 0 && gainPotentiel === grainesRestantes) {
        // On ne capture pas pour ne pas affamer
        gameState.tour = idJoueur === 1 ? 2 : 1;
        return {
            success: true,
            message: "Prise annulée : Interdiction d'affamer l'adversaire !",
            gameState,
        };
    }

    // Encaissement
    if (casesAVider.length > 0) {
        let totalCapture = 0;
        for (const idx of casesAVider) {
            const val = gameState.plateau[idx];
            totalCapture += val;
            if (idJoueur === 1) {
                gameState.scoreJ1 += val;
            } else {
                gameState.scoreJ2 += val;
            }
            gameState.plateau[idx] = 0;
        }
        messageCapture = `Rafle ! ${totalCapture} graine(s) capturée(s) !`;
    }

    // Fin de partie
    if (gameState.scoreJ1 >= 40 || gameState.scoreJ2 >= 40) {
        gameState.statut = "Terminé";
    }

    // Changement de tour
    gameState.tour = idJoueur === 1 ? 2 : 1;

    return {
        success: true,
        message: messageCapture || null,
        gameState,
    };
}

// ======================== SOCKET.IO ========================

io.on("connection", (socket) => {
    console.log(`[CONNEXION] ${socket.id}`);

    // Le joueur demande à rejoindre une partie
    socket.on("rejoindre", () => {
        const roomId = trouverOuCreerRoom();
        const partie = parties[roomId];

        // Attribution du rôle
        partie.nbJoueurs++;
        const role = partie.nbJoueurs === 1 ? 1 : 2;
        partie.joueurs[socket.id] = role;

        socket.join(roomId);
        socket.roomId = roomId;
        socket.role = role;

        console.log(`[ROOM ${roomId}] Joueur ${role} (${socket.id}) a rejoint. Total: ${partie.nbJoueurs}/2`);

        // Envoi du rôle au joueur
        socket.emit("roleAssigne", {
            role: role,
            roomId: roomId,
            nbJoueurs: partie.nbJoueurs,
        });

        // Envoi de l'état actuel
        socket.emit("etatPartie", {
            plateau: partie.plateau,
            scoreJ1: partie.scoreJ1,
            scoreJ2: partie.scoreJ2,
            tour: partie.tour,
            statut: partie.statut,
            nbJoueurs: partie.nbJoueurs,
        });

        // Notifier tous les joueurs de la room
        if (partie.nbJoueurs === 2) {
            io.to(roomId).emit("partieComplete", { message: "Les deux joueurs sont connectés ! La partie commence." });
            io.to(roomId).emit("etatPartie", {
                plateau: partie.plateau,
                scoreJ1: partie.scoreJ1,
                scoreJ2: partie.scoreJ2,
                tour: partie.tour,
                statut: partie.statut,
                nbJoueurs: partie.nbJoueurs,
            });
        }
    });

    // Le joueur joue un coup
    socket.on("jouerCoup", (data) => {
        const roomId = socket.roomId;
        if (!roomId || !parties[roomId]) return;

        const partie = parties[roomId];
        const role = partie.joueurs[socket.id];

        if (!role) return;

        const resultat = executerCoup(partie, data.index, role);

        if (resultat.success) {
            // Broadcast de l'état mis à jour à toute la room
            io.to(roomId).emit("etatPartie", {
                plateau: partie.plateau,
                scoreJ1: partie.scoreJ1,
                scoreJ2: partie.scoreJ2,
                tour: partie.tour,
                statut: partie.statut,
                nbJoueurs: partie.nbJoueurs,
            });

            // Envoyer le résultat au joueur qui a joué (pour l'animation)
            socket.emit("coupValide", {
                index: data.index,
                message: resultat.message,
            });

            // Si capture, notifier l'adversaire aussi
            if (resultat.message) {
                socket.to(roomId).emit("alerteArbitrage", { message: resultat.message });
            }
        } else {
            socket.emit("erreur", { message: resultat.message });
        }
    });

    // Réinitialisation
    socket.on("reset", () => {
        const roomId = socket.roomId;
        if (!roomId || !parties[roomId]) return;

        const partie = parties[roomId];
        partie.plateau = Array(14).fill(5);
        partie.scoreJ1 = 0;
        partie.scoreJ2 = 0;
        partie.tour = 1;
        partie.statut = "En cours";

        io.to(roomId).emit("etatPartie", {
            plateau: partie.plateau,
            scoreJ1: partie.scoreJ1,
            scoreJ2: partie.scoreJ2,
            tour: partie.tour,
            statut: partie.statut,
            nbJoueurs: partie.nbJoueurs,
        });

        io.to(roomId).emit("alerteArbitrage", { message: "Le tablier a été réinitialisé !" });
    });

    // Ping/Pong pour mesurer la latence
    socket.on("pingCheck", (timestamp) => {
        socket.emit("pongCheck", timestamp);
    });

    // Déconnexion
    socket.on("disconnect", () => {
        const roomId = socket.roomId;
        console.log(`[DÉCONNEXION] ${socket.id}`);

        if (roomId && parties[roomId]) {
            const partie = parties[roomId];
            delete partie.joueurs[socket.id];
            partie.nbJoueurs--;

            if (partie.nbJoueurs <= 0) {
                // Supprimer la room si vide
                delete parties[roomId];
                console.log(`[ROOM ${roomId}] Supprimée (vide).`);
            } else {
                // Notifier le joueur restant
                io.to(roomId).emit("adversaireDeconnecte", {
                    message: "Votre adversaire s'est déconnecté. En attente d'un nouveau joueur...",
                });
                io.to(roomId).emit("etatPartie", {
                    plateau: partie.plateau,
                    scoreJ1: partie.scoreJ1,
                    scoreJ2: partie.scoreJ2,
                    tour: partie.tour,
                    statut: partie.statut,
                    nbJoueurs: partie.nbJoueurs,
                });
            }
        }
    });
});

// ======================== DÉMARRAGE ========================

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`\n🎮 Serveur Songo démarré sur le port ${PORT}`);
    console.log(`📡 WebSocket actif - Latence temps réel`);
    console.log(`🌐 http://localhost:${PORT}\n`);
});

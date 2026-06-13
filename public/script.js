// Mballa Yves Elysée - Songo Frontend WebSocket (remplace le polling PHP)

// ======================== CONNEXION SOCKET.IO ========================
const socket = io();
let roleJoueur = 0;
let animationEnCours = false;
let partieComplete = false;
let dernierEtatPartie = null;

// ======================== ÉLÉMENTS DOM ========================
const ecranLobby = document.getElementById("ecran-lobby");
const wrapperPrincipal = document.getElementById("wrapper-principal");
const lobbyTexteStatut = document.getElementById("lobby-texte-statut");
const lobbyInfoRole = document.getElementById("lobby-info-role");
const badgeRole = document.getElementById("badge-role");
const lobbyRoleTexte = document.getElementById("lobby-role-texte");
const lobbyAttente = document.getElementById("lobby-attente");
const panneau = document.getElementById("panneau-notification");
const texteErreur = document.getElementById("texte-erreur");
const pingValeur = document.getElementById("ping-valeur");
const connexionDot = document.querySelector(".connexion-dot");
const texteConnexion = document.getElementById("texte-connexion");

// ======================== LOBBY ========================
socket.on("connect", () => {
    lobbyTexteStatut.textContent = "Connecté ! Recherche d'une partie...";
    socket.emit("rejoindre");
    demarrerPing();
});

socket.on("roleAssigne", (data) => {
    roleJoueur = data.role;
    lobbyInfoRole.classList.remove("hidden");
    badgeRole.textContent = "J" + data.role;
    lobbyRoleTexte.textContent = "Vous êtes Joueur " + data.role + " (" + (data.role === 1 ? "Sud" : "Nord") + ")";

    if (data.nbJoueurs < 2) {
        lobbyAttente.classList.remove("hidden");
        lobbyTexteStatut.textContent = "En attente d'un adversaire...";
    }
});

socket.on("partieComplete", () => {
    partieComplete = true;
    ecranLobby.classList.add("hidden");
    wrapperPrincipal.classList.remove("hidden");
    const statutTerminal = document.getElementById("statut-terminal");
    if (statutTerminal) {
        statutTerminal.textContent = "Joueur " + roleJoueur + " (" + (roleJoueur === 1 ? "Sud" : "Nord") + ") — WebSocket actif";
    }
});

socket.on("adversaireDeconnecte", (data) => {
    partieComplete = false;
    afficherAlerteArbitrage(data.message);
});

socket.on("etatPartie", (data) => {
    if (!partieComplete && data.nbJoueurs >= 2) {
        partieComplete = true;
        ecranLobby.classList.add("hidden");
        wrapperPrincipal.classList.remove("hidden");
    }
    dernierEtatPartie = data;
    if (animationEnCours) return;
    mettreAJourPlateau(data);
});

socket.on("coupValide", (data) => {
    if (data.message) afficherAlerteArbitrage(data.message);
});

socket.on("alerteArbitrage", (data) => {
    afficherAlerteArbitrage(data.message);
});

socket.on("erreur", (data) => {
    afficherAlerteArbitrage(data.message);
});

socket.on("disconnect", () => {
    connexionDot.classList.remove("en-ligne");
    connexionDot.classList.add("hors-ligne");
    texteConnexion.textContent = "Déconnecté";
});

socket.on("connect", () => {
    if (connexionDot) {
        connexionDot.classList.remove("hors-ligne");
        connexionDot.classList.add("en-ligne");
        texteConnexion.textContent = "Connecté";
    }
});

// ======================== MISE À JOUR PLATEAU ========================
function mettreAJourPlateau(data) {
    const casesTrous = document.querySelectorAll(".case-trou");
    casesTrous.forEach((caseElement) => {
        const indexCase = parseInt(caseElement.getAttribute("data-index"), 10);
        const compteur = caseElement.querySelector(".compteur-graines");
        if (compteur) {
            animerCompteurGraines(compteur, data.plateau[indexCase]);
        }
        caseElement.classList.remove("case-active", "case-verrouillee");
        if (data.statut === "Terminé") {
            caseElement.classList.add("case-verrouillee");
            return;
        }
        if (data.tour === roleJoueur) {
            if (roleJoueur === 1 && indexCase >= 0 && indexCase <= 6 && data.plateau[indexCase] > 0) {
                caseElement.classList.add("case-active");
            } else if (roleJoueur === 2 && indexCase >= 7 && indexCase <= 13 && data.plateau[indexCase] > 0) {
                caseElement.classList.add("case-active");
            } else {
                caseElement.classList.add("case-verrouillee");
            }
        } else {
            caseElement.classList.add("case-verrouillee");
        }
    });
    document.getElementById("score-j1").textContent = data.scoreJ1;
    document.getElementById("score-j2").textContent = data.scoreJ2;
    const affichageTour = document.getElementById("affichage-central-tour");
    if (affichageTour) {
        if (data.statut === "Terminé") {
            const vainqueur = data.scoreJ1 >= 40 ? "Joueur 1 (Sud)" : "Joueur 2 (Nord)";
            affichageTour.textContent = "PARTIE TERMINÉE ! Vainqueur : " + vainqueur;
            affichageTour.style.background = "#2a9d8f";
        } else if (data.tour === roleJoueur) {
            affichageTour.textContent = "C'EST À VOUS DE JOUER !";
            affichageTour.style.background = "#2e7d32";
        } else {
            affichageTour.textContent = "ATTENTE DU COUP ADVERSE...";
            affichageTour.style.background = "#e63946";
        }
    }
}

// ======================== ALERTES ========================
function afficherAlerteArbitrage(msg) {
    if (!panneau || !texteErreur) return;
    texteErreur.textContent = msg;
    panneau.classList.remove("hidden");
    setTimeout(() => panneau.classList.add("hidden"), 5000);
}

// ======================== SON ========================
function jouerSonGraine() {
    try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(280, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.06);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.06);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.06);
    } catch (e) { /* silencieux */ }
}

// ======================== ANIMATION COMPTEUR ========================
function animerCompteurGraines(compteurElement, cible) {
    if (compteurElement.animInterval) clearInterval(compteurElement.animInterval);
    let actuel = parseInt(compteurElement.textContent, 10) || 0;
    if (actuel === cible) return;
    compteurElement.animInterval = setInterval(() => {
        if (actuel < cible) { actuel++; jouerSonGraine(); }
        else if (actuel > cible) { actuel--; jouerSonGraine(); }
        compteurElement.textContent = actuel;
        if (actuel === cible) {
            clearInterval(compteurElement.animInterval);
            compteurElement.animInterval = null;
        }
    }, 200);
}

// ======================== ANIMATION SEMAILLES ========================
function animerSemaillesSequentielles(indexDepart) {
    animationEnCours = true;
    const caseDepart = document.querySelector(`.case-trou[data-index="${indexDepart}"]`);
    const compteurDepart = caseDepart ? caseDepart.querySelector(".compteur-graines") : null;
    let grainesADistribuer = compteurDepart ? (parseInt(compteurDepart.textContent, 10) || 0) : 0;
    if (grainesADistribuer === 0) { animationEnCours = false; return; }
    if (compteurDepart) {
        compteurDepart.textContent = "0";
    }
    let currentIndex = indexDepart;
    let grainesSemees = 0;
    const VITESSE = 300;

    function deposerSuivante() {
        if (grainesSemees < grainesADistribuer) {
            // Avancer à la case suivante (sens horaire modulo 14)
            currentIndex = (currentIndex - 1 + 14) % 14;
            if (currentIndex === indexDepart) {
                currentIndex = (currentIndex - 1 + 14) % 14;
            }
            const caseCourante = document.querySelector(`.case-trou[data-index="${currentIndex}"]`);
            const compteur = caseCourante ? caseCourante.querySelector(".compteur-graines") : null;
            if (compteur) {
                let val = parseInt(compteur.textContent, 10) || 0;
                compteur.textContent = val + 1;
                jouerSonGraine();
                compteur.classList.add("pop");
                setTimeout(() => compteur.classList.remove("pop"), 150);
            }
            grainesSemees++;
            setTimeout(deposerSuivante, VITESSE);
        } else {
            animationEnCours = false;
            if (dernierEtatPartie) {
                mettreAJourPlateau(dernierEtatPartie);
            }
        }
    }
    setTimeout(deposerSuivante, VITESSE);
}

// ======================== ÉVÉNEMENTS DOM ========================
document.addEventListener("DOMContentLoaded", () => {
    const casesTrous = document.querySelectorAll(".case-trou");
    casesTrous.forEach((caseElement) => {
        caseElement.addEventListener("click", () => {
            if (animationEnCours) return;
            const indexCase = parseInt(caseElement.getAttribute("data-index"), 10);
            animerSemaillesSequentielles(indexCase);
            socket.emit("jouerCoup", { index: indexCase });
        });
    });

    const btnRecommencer = document.getElementById("btn-recommencer");
    if (btnRecommencer) {
        btnRecommencer.addEventListener("click", () => {
            if (confirm("Voulez-vous réinitialiser le tablier ?")) {
                socket.emit("reset");
            }
        });
    }
});

// ======================== PING ========================
function demarrerPing() {
    setInterval(() => {
        const start = Date.now();
        socket.emit("pingCheck", start);
    }, 3000);
}

socket.on("pongCheck", (timestamp) => {
    const latence = Date.now() - timestamp;
    if (pingValeur) pingValeur.textContent = latence + " ms";
});

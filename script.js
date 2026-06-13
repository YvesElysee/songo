//Mballa Yves Elysée 24G2879

// Ici je définis le fichier PHP central qui gère l'état et l'arbitrage du jeu sur le serveur XAMPP
const ENDPOINT_PHP = "serveur.php";
// Ici je déclare la variable globale qui stockera le rôle attribué à ce navigateur (1 pour Sud, 2 pour Nord)
let roleJoueur = 1;
let animationEnCours = false;

// Affiche une alerte visuelle claire à l'écran via le DOM
function afficherAlerteArbitrage(msg) { if (animationEnCours) return;
    // Sélectionner les éléments d'affichage par leur identifiant unique (ID) via le DOM natif
    const panneau = document.getElementById("panneau-notification");
    const texteErreur = document.getElementById("texte-erreur");

    if (panneau && texteErreur) {
        // Ici j'injecte le message d'erreur ou d'information reçu du serveur dans le conteneur de texte
        texteErreur.textContent = msg;
        // Ici j'affiche le conteneur d'alerte en retirant la classe CSS "hidden"
        panneau.classList.remove("hidden");

        // Ici je programme la dissimulation automatique du panneau après un délai de 6 secondes
        setTimeout(function () {
            panneau.classList.add("hidden");
        }, 6000);
    }
}

//Requête AJAX (GET avec fetch) : Synchronise en continu le plateau via le DOM
function rafraichirTableauDeJeu() {
    if (animationEnCours) return;
    // Requête HTTP GET vers le serveur PHP pour obtenir l'état actuel de la partie en JSON
    fetch(ENDPOINT_PHP)
        .then(response => {
            // Ici je vérifie si la réponse réseau est valide, sinon je lève une exception de sécurité
            if (!response.ok) throw new Error("Réseau instable");
            return response.json(); // Ici je convertis la réponse brute reçue du serveur en objet JavaScript exploitable
        })
        .then(data => {
            // Ici je sélectionne toutes les cases du tablier via querySelectorAll
            const casesTrous = document.querySelectorAll(".case-trou");

            // Ici je parcours chaque case du plateau avec un forEach natif
            casesTrous.forEach(caseElement => {
                // Ici je récupère l'index physique de la case courante via son attribut data-index
                let indexCase = parseInt(caseElement.getAttribute("data-index"), 10);

                // Ici je cherche le conteneur du compteur de graines à l'intérieur de cette case
                const compteur = caseElement.querySelector(".compteur-graines");
                if (compteur) {
                    // [MODIFICATION ICI] : Au lieu de faire un changement brut avec compteur.textContent,
                    // j'appelle le moteur d'animation fluide avec génération de son
                    animerCompteurGraines(compteur, data.plateau[indexCase]);
                }

                // Ici je nettoie et réinitialise totalement les classes CSS dynamiques de la case courante
                caseElement.classList.remove("case-active", "case-verrouillee");

                // Ici je gère l'interactivité : si c'est au tour du joueur local, j'allume ses cases cliquables
                if (data.tour === roleJoueur) {
                    // Camp du Joueur 1 (Indices 0 à 6) : La case s'allume si elle contient au moins une graine
                    if (roleJoueur === 1 && indexCase >= 0 && indexCase <= 6 && data.plateau[indexCase] > 0) {
                        caseElement.classList.add("case-active");
                        // Camp du Joueur 2 (Indices 7 à 13) : La case s'allume si elle contient au moins une graine
                    } else if (roleJoueur === 2 && indexCase >= 7 && indexCase <= 13 && data.plateau[indexCase] > 0) {
                        caseElement.classList.add("case-active");
                    }
                } else {
                    // Si ce n'est pas le tour de ce terminal, toutes les cases passent en mode verrouillé (anti-triche graphique)
                    caseElement.classList.add("case-verrouillee");
                }
            });

            // Ici j'écris les scores cumulés provenant du serveur dans leurs conteneurs ID respectifs du DOM
            document.getElementById("score-j1").textContent = data.scoreJ1;
            document.getElementById("score-j2").textContent = data.scoreJ2;

            // Ici je sélectionne le bandeau d'affichage central pour mettre à jour l'état de la table
            const affichageTour = document.getElementById("affichage-central-tour");
            if (affichageTour) {
                // Si le serveur indique que le match est fini, on affiche le vainqueur comptable
                if (data.statut === "Terminé") {
                    let vainqueur = (data.scoreJ1 >= 40) ? "Joueur 1 (Sud)" : "Joueur 2 (Nord)";
                    affichageTour.textContent = "PARTIE TERMINÉE ! Vainqueur : " + vainqueur;
                    affichageTour.style.background = "#2a9d8f"; // Fond vert émeraude de victoire
                } else {
                    // Si c'est au tour de l'utilisateur sur ce navigateur
                    if (data.tour === roleJoueur) {
                        affichageTour.textContent = "C'EST À VOUS DE JOUER !";
                        affichageTour.style.background = "#2e7d32"; // Vert d'action
                    } else {
                        // Si on attend l'action de l'adversaire connecté sur l'autre terminal
                        affichageTour.textContent = "ATTENTE DU COUP DU JOUEUR " + data.tour + "...";
                        affichageTour.style.background = "#e63946"; // Rouge d'attente
                    }
                }
            }
        })
        .catch(error => {
            // Capture et affichage des erreurs d'interruption réseau dans la console
            console.error("Erreur critique : Connexion perdue avec le serveur XAMPP.", error);
        });
}

/**
 * Requête AJAX (POST avec fetch) : Émet le coup joué par l'utilisateur
 */
function executerSemailles(indexSelectionne) {
    // Utilisation de URLSearchParams pour encoder proprement les données au format standard x-www-form-urlencoded
    const donneesFormulaire = new URLSearchParams();
    donneesFormulaire.append("index", indexSelectionne); // Ici j'associe l'indice de la case cliquée
    donneesFormulaire.append("joueur", roleJoueur);      // Ici j'associe l'identité numérique du joueur local

    // Envoi asynchrone de l'action de boules au fichier serveur.php
    fetch(ENDPOINT_PHP, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: donneesFormulaire // Injection des paramètres encodés dans le corps de la requête
    })
        .then(response => response.json()) // Conversion automatique de la réponse d'arbitrage en objet JSON
        .then(reponse => {
            // Si le serveur PHP valide la légitimité éthique et technique du coup joué
            if (reponse.success) {
                animerSemaillesSequentielles(indexSelectionne, reponse);// Synchronisation instantanée du tablier pour voir la distribution des graines
                if (reponse.message) {
                    afficherAlerteArbitrage(reponse.message); // Affichage d'un éventuel message d'arbitrage (ex: rafle effectuée)
                }
            } else {
                // Si le coup viole une règle du Songo, on affiche directement l'erreur renvoyée par l'arbitre PHP
                afficherAlerteArbitrage(reponse.message);
            }
        })
        .catch(error => console.error("Erreur lors de l'envoi du coup :", error));
}

document.addEventListener("DOMContentLoaded", function () {
    // Boîte de dialogue de configuration initiale du rôle de jeu à l'ouverture du terminal
    let saisie = prompt("Entrez votre rôle de joueur pour ce terminal (Tapez 1 pour le Bas, ou 2 pour le Haut) :");
    // Si la saisie convertie vaut 2, le rôle devient 2 (Nord), sinon par défaut c'est fixé à 1 (Sud)
    roleJoueur = (parseInt(saisie, 10) === 2) ? 2 : 1;

    // Mise à jour de l'étiquette textuelle de configuration réseau dans le haut de l'interface
    const statutTerminal = document.getElementById("statut-terminal");
    if (statutTerminal) {
        statutTerminal.textContent = "Terminal configuré pour : Joueur " + roleJoueur + " (" + (roleJoueur === 1 ? "Sud" : "Nord") + ")";
    }

    // Premier chargement initial des données pour remplir le tablier dès la connexion
    rafraichirTableauDeJeu();

    // SHORT POLLING : Lancement d'un cycle de synchronisation automatique asynchrone toutes les 700ms vers PHP
    setInterval(rafraichirTableauDeJeu, 700);

    // Écouteur d'événements sur les cases : application d'un écouteur click natif sur chaque trou du Songo
    const casesTrous = document.querySelectorAll(".case-trou");
    casesTrous.forEach(caseElement => {
        caseElement.addEventListener("click", function () {
            if (animationEnCours) return;
            // Lors du clic, lecture immédiate de l'attribut data-index pour identifier la case sélectionnée
            let indexCase = parseInt(caseElement.getAttribute("data-index"), 10);
            executerSemailles(indexCase); // Transmission immédiate du coup à la fonction réseau POST
        });
    });

    // Contrôleur unique pour le bouton de remise à zéro de la partie globale sur le serveur
    const btnRecommencer = document.getElementById("btn-recommencer");
    if (btnRecommencer) {
        btnRecommencer.addEventListener("click", function () {
            // Demande de confirmation d'arbitrage avant de réinitialiser le fichier JSON distant
            if (confirm("Voulez-vous réinitialiser le tablier complet pour une nouvelle partie de Songo ?")) {
                // Envoi d'une requête HTTP GET avec le paramètre d'URL de nettoyage ?reset=1
                fetch(ENDPOINT_PHP + "?reset=1")
                    .then(() => rafraichirTableauDeJeu()) // Resynchronisation graphique immédiate après le vidage serveur
                    .catch(error => console.error("Erreur de réinitialisation :", error));
            }
        });
    }
});

// voici ma fonction générateur de son 
function jouerSonGraine() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext(); //C'est la creation d'un studio vituel ici
        const osc = ctx.createOscillator(); //C'est ici que j'ai definis le type de son que va emetre mon songho et 
        const gain = ctx.createGain();

        osc.type = "triangle"; //J'ai choisis le type triangle parceque dans un studion virtuel cela correspond à un bip 
        osc.frequency.setValueAtTime(280, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.06);//Ici j'ai definis une frequence pour rapidement baisser le son 

        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.06);//Ici j'ai definis le volume pour eviter deborder 

        osc.connect(gain);
        gain.connect(ctx.destination);//ICI j'ai lier mon son au haut parleurs de mon ordinateur 

        osc.start();
        osc.stop(ctx.currentTime + 0.06);
    } catch (e) {
        console.log("Audi");
    }//Ici c'est pour commencer et terminer le son 
}

// Voici ma fonction d'animation progressive pour ma table
function animerCompteurGraines(compteurElement, cible) {
    if (compteurElement.animationInterval) {
        clearInterval(compteurElement.animationInterval);
    }

    let actuel = parseInt(compteurElement.textContent, 10) || 0;
    if (actuel === cible) return;

    compteurElement.animationInterval = setInterval(() => {
        if (actuel < cible) {
            actuel++;
            jouerSonGraine();
        } else if (actuel > cible) {
            actuel--;
            jouerSonGraine();
        }

        compteurElement.textContent = actuel;
        if (actuel === cible) {
            clearInterval(compteurElement.animationInterval);
            compteurElement.animationInterval = null;
        }
    }, 250);
}
/**
 * Anime la distribution des graines une par une le long du circuit (Semailles traditionnelles)
 */
function animerSemaillesSequentielles(indexDepart, reponseServeur) {
    animationEnCours = true; // On lève le verrou pour figer le polling réseau et les clics

    const caseDepart = document.querySelector(`.case-trou[data-index="${indexDepart}"]`);
    const compteurDepart = caseDepart ? caseDepart.querySelector(".compteur-graines") : null;
    let grainesADistribuer = compteurDepart ? (parseInt(compteurDepart.textContent, 10) || 0) : 0;

    // Si la case était déjà vide, on applique directement le serveur et on s'arrête
    if (grainesADistribuer === 0) {
        animationEnCours = false;
        rafraichirTableauDeJeu();
        return;
    }

    // 1. Ramassage visuel : on vide immédiatement la case sur laquelle on a appuyé
    if (compteurDepart) {
        compteurDepart.textContent = "0";
    }

    let currentIndex = indexDepart;
    let grainesSemees = 0;
    const VITESSE_SEMAILLE = 350; // 350ms entre chaque case

    // 2. Fonction interne récursive pour égrener pas à pas
    function deposerGraineSuivante() {
        if (grainesSemees < grainesADistribuer) {
            // Avancer à la case suivante (sens horaire modulo 14)
            currentIndex = (currentIndex - 1 + 14) % 14;

            // Règle stricte du Songo : Saut de la case de départ si on effectue un tour complet
            if (currentIndex === indexDepart) {
                currentIndex = (currentIndex - 1 + 14) % 14;
            }

            // Ajouter une graine visuellement dans la case courante du DOM
            const caseCourante = document.querySelector(`.case-trou[data-index="${currentIndex}"]`);
            const compteurCourant = caseCourante ? caseCourante.querySelector(".compteur-graines") : null;
            if (compteurCourant) {
                let grainesActuelles = parseInt(compteurCourant.textContent, 10) || 0;
                compteurCourant.textContent = grainesActuelles + 1;
                jouerSonGraine(); // Émission du son synchrone à chaque dépôt
            }

            grainesSemees++;
            // Planifier le dépôt dans la case suivante
            setTimeout(deposerGraineSuivante, VITESSE_SEMAILLE);
        } else {
            // 3. La distribution visuelle est terminée !
            animationEnCours = false; // On libère le verrou
            
            // On synchronise avec le serveur pour appliquer l'état réel final (rafles/captures et scores mis à jour)
            rafraichirTableauDeJeu(); 
            
            if (reponseServeur.message) {
                afficherAlerteArbitrage(reponseServeur.message);
            }
        }
    }

    // Lancement du premier dépôt après un petit temps d'attente initial
    setTimeout(deposerGraineSuivante, VITESSE_SEMAILLE);
}

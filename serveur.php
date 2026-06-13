<?php
/**
 * -------------------------------------------------------------------------
 * SYSTEME DE GESTION DU JEU TRADITIONNEL DE SONGO (BACKEND MULTI-CLIENT)
 * -------------------------------------------------------------------------
 
 */

header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST");
header("Access-Control-Allow-Headers: Content-Type");

// Emplacement du fichier de persistance partagé sur le serveur htdocs
$fichier_jeu = __DIR__ . "/etat_jeu.json";

/**
 * Initialise l'état global du tablier dans le fichier partagé
 */
function reinitialiserFichierPartie($fichier) {
    $nouvelle_partie = [
        "plateau" => array_fill(0, 14, 5), // 14 cases garnies de 5 graines
        "scoreJ1" => 0,
        "scoreJ2" => 0,
        "tour"    => 1,
        "statut"  => "En cours"
    ];
    @file_put_contents($fichier, json_encode($nouvelle_partie));
    return $nouvelle_partie;
}

/**
 * Charge l'état du jeu ou le crée s'il n'existe pas
 */
if (!file_exists($fichier_jeu) || isset($_GET['reset'])) {
    $gameState = reinitialiserFichierPartie($fichier_jeu);
    if (isset($_GET['reset'])) {
        echo json_encode(array_merge(["success" => true, "message" => "Le tablier a été réinitialisé."], $gameState));
        exit;
    }
} else {
    $gameState = json_decode(file_get_contents($fichier_jeu), true);
}

/**
 * ROUTE D'INTERROGATION (GET) : Appelée en boucle par les clients (Polling)
 */
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    echo json_encode($gameState);
    exit;
}

/**
 * ROUTE DE TRAITEMENT DU COUP (POST)
 */
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $indexCase = isset($_POST['index']) ? intval($_POST['index']) : -1;
    $idJoueur  = isset($_POST['joueur']) ? intval($_POST['joueur']) : -1;

    // 1. Contrôle du tour de rôle global
    if ($idJoueur !== $gameState['tour']) {
        echo json_encode(["success" => false, "message" => "Interdit : Ce n'est pas votre tour de jouer ! En attente de l'adversaire."]);
        exit;
    }

    // 2. Validation des index
    if ($indexCase < 0 || $indexCase > 13) {
        echo json_encode(["success" => false, "message" => "Erreur : Case inexistante."]);
        exit;
    }

    // 3. Règles territoriales
    if ($idJoueur === 1 && ($indexCase < 0 || $indexCase > 6)) {
        echo json_encode(["success" => false, "message" => "Règle territoriale : Jouez dans votre camp (Bas)."]);
        exit;
    }
    if ($idJoueur === 2 && ($indexCase < 7 || $indexCase > 13)) {
        echo json_encode(["success" => false, "message" => "Règle territoriale : Jouez dans votre camp (Haut)."]);
        exit;
    }

    // 4. Présence de matière première
    $grainesA_Semer = $gameState['plateau'][$indexCase];
    if ($grainesA_Semer === 0) {
        echo json_encode(["success" => false, "message" => "La case choisie est vide !"]);
        exit;
    }

    // 5. APPLICATION DE LA RÈGLE DE SOLIDARITÉ
    $campAdverseVide = true;
    $debutAdversaire = ($idJoueur === 1) ? 7 : 0;
    $finAdversaire   = ($idJoueur === 1) ? 13 : 6;
    
    for ($k = $debutAdversaire; $k <= $finAdversaire; $k++) {
        if ($gameState['plateau'][$k] > 0) {
            $campAdverseVide = false;
            break;
        }
    }

    if ($campAdverseVide) {
        $indexSimule = $indexCase;
        $grainesSimulees = $grainesA_Semer;
        $nourritAdversaire = false;
        
        while ($grainesSimulees > 0) {
            $indexSimule = ($indexSimule - 1 + 14) % 14; 
            if ($indexSimule === $indexCase) continue; 
            if ($indexSimule >= $debutAdversaire && $indexSimule <= $finAdversaire) {
                $nourritAdversaire = true;
            }
            $grainesSimulees--;
        }

        if (!$nourritAdversaire) {
            $unCoupNourricierExiste = false;
            $debutMonCamp = ($idJoueur === 1) ? 0 : 7;
            $finMonCamp   = ($idJoueur === 1) ? 6 : 13;

            for ($c = $debutMonCamp; $c <= $finMonCamp; $c++) {
                $gMonCamp = $gameState['plateau'][$c];
                if ($gMonCamp > 0) {
                    $idxS = $c;
                    while ($gMonCamp > 0) {
                        $idxS = ($idxS - 1 + 14) % 14;
                        if ($idxS === $c) continue;
                        if ($idxS >= $debutAdversaire && $idxS <= $finAdversaire) {
                            $unCoupNourricierExiste = true;
                            break 2;
                        }
                        $gMonCamp--;
                    }
                }
            }

            if ($unCoupNourricierExiste) {
                echo json_encode(["success" => false, "message" => "Règle de Solidarité violée ! Vous devez nourrir votre adversaire affamé."]);
                exit;
            }
        }
    }

    // 6. LOGIQUE DES SEMAILLES HORAIRES (Avec règle spéciale > 13 graines intégrée !)
    $gameState['plateau'][$indexCase] = 0; 
    $currentIndex = $indexCase;

    if ($grainesA_Semer > 13) {
        // Étape A : Tour complet automatique (remplit toutes les cases sauf la case de départ)
        for ($i = 0; $i < 14; $i++) {
            if ($i !== $indexCase) {
                $gameState['plateau'][$i]++;
            }
        }
        $grainesA_Semer -= 13; // 13 graines distribuées pour le premier tour complet

        // Étape B : Distribution EXCLUSIVE dans le camp adverse depuis sa gauche
        $currentIndex = ($idJoueur === 1) ? 13 : 6; 
        
        while ($grainesA_Semer > 0) {
            $gameState['plateau'][$currentIndex]++;
            $grainesA_Semer--;
            
            if ($grainesA_Semer > 0) {
                $currentIndex--; 
                
                // Bouclage exclusif : reste confiné dans le camp adverse
                if ($idJoueur === 1 && $currentIndex < 7) {
                    $currentIndex = 13; 
                }
                if ($idJoueur === 2 && $currentIndex < 0) {
                    $currentIndex = 6;  
                }
            }
        }
    } else {
        // Distribution standard pour 13 graines ou moins
        while ($grainesA_Semer > 0) {
            $currentIndex = ($currentIndex - 1 + 14) % 14; 
            if ($currentIndex === $indexCase) continue; 
            
            $gameState['plateau'][$currentIndex]++;
            $grainesA_Semer--;
        }
    }

    // 7. CAPTURE ET RAFLE (Rétrograde : Sens anti-horaire)
    $cibleAdverse = false;
    if ($idJoueur === 1 && $currentIndex >= 7 && $currentIndex <= 13) $cibleAdverse = true;
    if ($idJoueur === 2 && $currentIndex >= 0 && $currentIndex <= 6) $cibleAdverse = true;

    $gainPotentiel = 0;
    $casesA_Vider = [];
    $indexRafle = $currentIndex;
    $rafleAdverse = $cibleAdverse;

    while ($rafleAdverse && $gameState['plateau'][$indexRafle] >= 2 && $gameState['plateau'][$indexRafle] <= 4) {
        if ($idJoueur === 1 && $indexRafle === 7) break; 
        if ($idJoueur === 2 && $indexRafle === 6) break;

        $gainPotentiel += $gameState['plateau'][$indexRafle];
        $casesA_Vider[] = $indexRafle;

        $indexRafle = ($indexRafle + 1) % 14; 
        $rafleAdverse = ($idJoueur === 1 && $indexRafle >= 7 && $indexRafle <= 13) || 
                       ($idJoueur === 2 && $indexRafle >= 0 && $indexRafle <= 6);
    }

    // Validation anti-famine totale
    $grainesRestantesCampAdverse = 0;
    for ($i = $debutAdversaire; $i <= $finAdversaire; $i++) {
        $grainesRestantesCampAdverse += $gameState['plateau'][$i];
    }

    if ($gainPotentiel > 0 && $gainPotentiel === $grainesRestantesCampAdverse) {
        $gameState['tour'] = ($idJoueur === 1) ? 2 : 1;
        @file_put_contents($fichier_jeu, json_encode($gameState));
        echo json_encode(array_merge(["success" => true, "message" => "Prise annulée : Interdiction d'affamer l'adversaire !"], $gameState));
        exit;
    }

    // Encaissement des points
    if (!empty($casesA_Vider)) {
        foreach ($casesA_Vider as $indexPrise) {
            if ($idJoueur === 1) {
                $gameState['scoreJ1'] += $gameState['plateau'][$indexPrise];
            } else {
                $gameState['scoreJ2'] += $gameState['plateau'][$indexPrise];
            }
            $gameState['plateau'][$indexPrise] = 0;
        }
    }

    // Fin de partie comptable
    if ($gameState['scoreJ1'] >= 40 || $gameState['scoreJ2'] >= 40) {
        $gameState['statut'] = "Terminé";
    }

    // Changement de tour
    $gameState['tour'] = ($idJoueur === 1) ? 2 : 1;

    // Sauvegarde immédiate dans le fichier partagé
    @file_put_contents($fichier_jeu, json_encode($gameState));

    echo json_encode(array_merge(["success" => true], $gameState));
    exit;
}
?>


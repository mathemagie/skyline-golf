# Skyline Golf

Double-clique sur **Jouer.command** dans le Finder sur Mac, ou ouvre **index.html** dans un navigateur compatible WebGL 2. Le jeu fonctionne hors connexion. Garde le dossier fonts, le script game.js et la feuille style.css à côté du fichier HTML.

## Jouer

Vise une vitre du Mirage. Maintiens le clic environ une seconde et relâche quand la jauge arrive dans le vert. Si tu rates le moment, garde le bouton enfoncé pour attendre le cycle suivant. La ligne pointillée suit la trajectoire selon la puissance. Sur écran tactile, le viseur se place au-dessus de ton doigt pour rester visible.

Tu as 50 balles pour viser les 60 vitres du Mirage, réparties sur 6 étages de 10 fenêtres. Chaque vitre affiche sa valeur de base, 100 points pour une vitre ordinaire ou 300 pour une étoile dorée. Le nombre disparaît quand tu la brises. La deuxième réussite consécutive ajoute 25 points, la troisième 50, et ainsi de suite. Un tir manqué ou une vitre déjà cassée interrompt la série. Score maximal de 36 225 points. Le record reste dans le navigateur si le stockage local est disponible.

Clique sur le bouton **Plein écran** en haut à droite ou appuie sur **F**. Pour revenir à la fenêtre, réutilise le bouton, appuie sur **F** ou sur **Échap**.

Les flèches déplacent le viseur, la barre d’espace charge puis déclenche le tir. R recommence la partie et M coupe ou réactive le son.

## Manette PlayStation 4

Connecte la DualShock 4 au Mac en USB ou en Bluetooth. Ouvre [Skyline Golf](https://mathemagie.github.io/skyline-golf/) dans Chrome, active l’onglet et appuie sur **OPTIONS**. Une icône de manette apparaît dans la barre d’aide quand la manette est détectée. Si le navigateur bloque le son, clique une fois sur le bouton d’aide.

| Commande | Action |
| --- | --- |
| Stick gauche | Viser librement, avec une sensibilité réduite pendant la charge |
| Croix directionnelle | Passer au centre de la vitre voisine |
| R2 ou ✕ | Maintenir pour charger, relâcher dans le vert pour tirer |
| ○ | Annuler la charge sans perdre de balle ou fermer l’aide |
| □ | Couper ou réactiver le son |
| OPTIONS | Ouvrir ou fermer l’aide |
| △ dans l’aide | Recommencer la partie |
| ✕ dans un menu | Reprendre ou rejouer |

Le jeu lit la première manette exposée avec le [mappage standard de la Gamepad API](https://www.w3.org/TR/gamepad/#remapping). Si la manette se déconnecte ou si tu quittes l’onglet pendant une charge, le tir est annulé. Relâche les boutons avant de reprendre.

## Développement

Le jeu utilise Three.js avec une caméra en perspective. Le ciel et les textures sont dessinés par le code de src/art.js. Le bâtiment, les vitrages, le club et la balle sont des objets 3D créés dans src/world.js. Les tirs et le guide de visée utilisent la même formule balistique dans src/physics.js. Le fichier src/game.js contrôle les tours, les éclats, l’interface et les effets audio synthétisés. Le rendu s’arrête lorsque la vue est immobile. Le module src/gamepad.js lit les commandes à chaque image, même quand le rendu est en pause.

Avec Node.js et Chrome installés, exécute `npm ci` puis `npm test`. La commande reconstruit game.js avec esbuild et lance les tests de collision et une partie automatisée dans Chrome via Playwright. Le test simule aussi une DualShock 4 avec une partie complète, des annulations et une reconnexion. Pour le lancer sur le site publié, utilise `GAME_URL=https://mathemagie.github.io/skyline-golf/ node test.mjs`. Pour reconstruire uniquement, utilise `npm run build`.

Three.js est distribué sous licence MIT (THREE-LICENSE.txt). Les polices Barlow, Barlow Condensed et Yellowtail sont distribuées avec leurs licences dans fonts.

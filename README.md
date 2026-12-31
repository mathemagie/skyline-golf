# Skyline Golf

Double-clique sur **Jouer.command** dans le Finder sur Mac, ou ouvre **index.html** dans un navigateur compatible WebGL 2. Le jeu fonctionne hors connexion. Garde le dossier fonts, le script game.js, la feuille style.css et les aperçus intro-wide.webp et intro-tall.webp à côté du fichier HTML.

## Jouer

Vise une vitre du Mirage. Maintiens le clic environ une seconde et relâche quand la jauge arrive dans le vert. Si tu rates le moment, garde le bouton enfoncé pour attendre le cycle suivant. La ligne pointillée suit la trajectoire selon la puissance. Sur écran tactile, le viseur se place au-dessus de ton doigt pour rester visible.

La jauge disparaît pendant le vol. Si tu rates une vitre, le jeu te conseille de viser son centre, de relâcher dans le vert ou de choisir une vitre encore numérotée. Le bouton **?** affiche les gestes à suivre et le barème. Déplie **Clavier et manette** pour voir les raccourcis. Les commandes sont déjà visibles si tu ouvres l’aide avec la manette.

Tu as 20 balles pour viser les 60 vitres du Mirage, réparties sur 6 étages de 10 fenêtres. Chaque vitre affiche sa valeur de base, 100 points pour une vitre ordinaire ou 300 pour une étoile dorée. Le nombre disparaît quand tu la brises. La deuxième réussite consécutive ajoute 25 points, la troisième 50, et ainsi de suite. Un tir manqué ou une vitre déjà cassée interrompt la série.

**Tir parfait ×2** · Relâche à 100 % quand la jauge s’allume en or. La fenêtre dure 100 ms, de 1,00 s à 1,10 s à chaque cycle de 2,10 s. Si tu brises une vitre, tu doubles la valeur de la vitre et le bonus de série. Par exemple, une vitre ordinaire au deuxième tir réussi rapporte 250 points au lieu de 125. Le maximum est de **14 700 points** avec 20 tirs parfaits et les trois étoiles.

**Ton record** · Après chaque impact, le jeu compare ton score à celui de ta meilleure partie après le même nombre de tirs, ratés compris. Le navigateur conserve les 20 scores intermédiaires si le stockage local est disponible. Les anciens records sur 50 balles restent sauvegardés séparément.

**Fin de partie** · Le bilan indique le nombre de points qu’il te manquait pour dépasser ton record, par pas de 25 points. Si tu as déjà atteint le maximum, le défi consiste à l’égaler.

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

Le jeu utilise Three.js avec une caméra en perspective. Le ciel et les textures sont dessinés par le code de src/art.js. Le bâtiment, les vitrages, le club et la balle sont des objets 3D créés dans src/world.js. Les tirs et le guide de visée utilisent la même formule balistique dans src/physics.js. Le fichier src/game.js contrôle les tours, les éclats, l’interface et les effets audio synthétisés. Le rendu s’arrête lorsque la vue est immobile. Le module src/record.js conserve le record et les scores intermédiaires. Le module src/gamepad.js lit les commandes à chaque image, même quand le rendu est en pause.

Avec Node.js et Chrome installés, exécute `npm ci` puis `npm test`. La commande reconstruit game.js avec esbuild et lance les tests de collision et une partie automatisée dans Chrome via Playwright. Le test simule aussi une DualShock 4 avec une partie complète, des annulations et une reconnexion. Pour le lancer sur le site publié, utilise `GAME_URL=https://mathemagie.github.io/skyline-golf/ node test.mjs`. Pour reconstruire uniquement, utilise `npm run build`.

### Performances et chargement

Une capture du Mirage occupe l’écran jusqu’au premier rendu WebGL, en portrait ou en paysage. Les vitres ordinaires partagent une géométrie. Les vitres dorées et cassées, les points de visée, la traînée et les éclats sont dessinés par groupes.

Les deux textures de grain dans `src/` sont préparées avec Blood puis intégrées dans `game.js` par esbuild. Elles sont fournies avec les sources. Pour les régénérer, installe Blood (version testée 0.0.28) et `cwebp`, puis lance `npm run textures && npm run build`. Le jeu et les tests JavaScript fonctionnent sans ces deux outils.

`npm run benchmark` mesure dans Chrome à 1 100 × 688 la médiane de cinq chargements après échauffement, de la navigation à la demande de la première image. Il compte aussi les appels de dessin WebGL pour un tir identique. Ce délai exclut le rendu GPU. Pour comparer deux versions locales, utilise `npm run benchmark -- /chemin/avant/index.html index.html`.

Three.js est distribué sous licence MIT (THREE-LICENSE.txt). Les polices Barlow, Barlow Condensed et Yellowtail sont distribuées avec leurs licences dans fonts.

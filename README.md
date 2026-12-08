# Anagramme

Solveur de Scrabble en français. Saisis le plateau et ton chevalet, ou importe une capture du plateau, puis affiche les coups classés par score.

## Utilisation

Ouvre `index.html` dans un navigateur. **Charger un exemple** remplit le plateau et le chevalet pour essayer le solveur.

- **Chevalet**. Ajoute jusqu’à deux jokers avec le bouton **+ Joker** ou saisis `?`. Le solveur pose au plus sept tuiles par coup.
- **Filtres**. Utilise **Commence par** et **Finit par** séparément ou ensemble.
- **Capture**. Sélectionne une image PNG, JPEG ou WebP de 10 Mo maximum et de 4 096 pixels maximum par côté. Cadre la grille, lis les lettres, puis vérifie les cases et les jokers avant de lancer la recherche. Le navigateur traite l’image localement et télécharge le moteur de reconnaissance à la demande.
- **Lexique**. Pour utiliser ta propre liste, importe un fichier texte avec un mot par ligne.

Le lexique français général fourni est dérivé de Grammalecte et distribué sous MPL 2.0. Les crédits et les conditions accompagnent le fichier. [Source du lexique](https://lettresenvrac.com/a-propos/) · [Crédits](CREDITS-LEXIQUE.txt) · [MPL 2.0](MPL-2.0.txt).

L’interface utilise Bootstrap 5.3.8 et la reconnaissance d’images utilise Tesseract.js. [Licence de Bootstrap](vendor/LICENSE-BOOTSTRAP.txt) · [Tesseract.js](https://github.com/naptha/tesseract.js).

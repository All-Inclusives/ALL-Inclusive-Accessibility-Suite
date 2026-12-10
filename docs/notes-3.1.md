# Version 3.1 — textes à coller dans les fiches

## 1. Notes de version

Champ **« Nouveautés »** du Chrome Web Store, et **« Notes de version »** sur addons.mozilla.org.
Version courte, sous la limite de 500 caractères du Chrome Web Store.

```
Nouveau : Lecture adaptée — lignes alternées.
Coloriez une ligne sur deux, au choix : le fond (deux couleurs, opacité réglable) ou le texte lui-même (deux couleurs).
Les lignes coloriées sont celles réellement affichées, calculées par bloc de texte : chaque colonne garde son alternance.
Corrections : plus de clignotement lors d'un réglage, panneau défilable, export renommé AIAS-Réglages.json.
```

Version longue, pour addons.mozilla.org (limite de 3000 caractères) :

```
Nouveau : Lecture adaptée — lignes alternées

Coloriez une ligne sur deux, au choix :
- le fond, avec deux couleurs et une opacité réglable ;
- le texte lui-même, avec deux couleurs au choix.
Les deux modes peuvent être actifs en même temps.

Les lignes coloriées sont celles que vous voyez réellement : l'extension demande au navigateur la position exacte de chaque ligne affichée, et non les balises de la page. L'alternance est calculée pour chaque bloc de texte, donc chaque colonne garde la sienne — indispensable sur une page à plusieurs colonnes.

Corrections :
- plus de clignotement de la page lors d'un changement de réglage ;
- le panneau défile correctement et son pied de page reste accessible ;
- le fichier d'export s'appelle désormais AIAS-Réglages.json.
```

## 2. Paragraphe à ajouter à la description

À insérer dans la description longue de la fiche, sous les sections existantes.

```
### Lignes alternées : colorier ce qu'on lit vraiment

Beaucoup d'outils proposent de colorier « une ligne sur deux ». Encore faut-il savoir ce
qu'est une ligne : en HTML, il n'y en a pas. Une ligne n'existe qu'au moment où le navigateur
place le texte à l'écran, et elle change dès qu'on modifie la largeur de la fenêtre, la taille
de police ou le niveau de zoom.

Plutôt que de deviner à partir des balises de la page — ce qui colorierait des paragraphes
entiers — l'extension demande au navigateur la position exacte de chaque ligne affichée. Le
coloriage suit donc réellement ce que vous lisez, y compris dans les titres, les listes et les
légendes.

Une page peut aussi contenir plusieurs colonnes de texte indépendantes : un sommaire à gauche,
un article à droite, un encadré sur le côté. Une alternance unique pour toute la page finirait
toujours par tomber au milieu des lignes de l'une d'elles. L'alternance est donc calculée bloc
par bloc : chaque colonne garde son propre rythme, et les bandes ne débordent jamais d'une
colonne sur l'autre.

Deux usages, cumulables :
- colorier le fond, avec deux couleurs et une opacité réglable ;
- colorier le texte lui-même, avec deux couleurs au choix.
```

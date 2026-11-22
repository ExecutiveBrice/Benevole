# Chargement initial du client

Mesures du build de production du 3 novembre 2026, avec les mêmes options
d’optimisation JavaScript/CSS et l’intégration des polices Google désactivée
dans les deux builds pour permettre une comparaison sans accès réseau.

| Mesure Angular CLI | Avant | Après | Réduction |
| --- | ---: | ---: | ---: |
| Fichiers initiaux JS + CSS, taille brute | 1,71 Mo | 678,16 ko | environ 60 % |
| Transfert initial compressé estimé | 393,24 ko | 142,04 ko | environ 64 % |

Ces chiffres excluent les images, les fichiers de polices et les réponses API.
La compression est une estimation du CLI : son bénéfice sur le réseau suppose
que le serveur fournisse effectivement les fichiers compressés. Les durées de
premier affichage et d’interactivité restent à mesurer en conditions réelles.

La somme de **tous** les fichiers JS/CSS passe de 1 729 059 à 1 740 182 octets
(environ +0,6 %). Le changement réduit surtout le téléchargement et le travail
JavaScript au démarrage grâce au découpage à la demande.

## Changements appliqués

- L’accueil reste dans le bundle initial. Les autres pages utilisent
  `loadComponent`, avec leurs chemins et contrôles d’accès existants.
  L’éditeur de texte et le recadrage d’image restent dans les pages de gestion.
- `xlsx` et `file-saver` sont chargés au premier export Excel. Une erreur de
  chargement affiche un message permettant de réessayer.
- Le panneau Infos utilise `@defer (on viewport)` : son composant, son QR code
  et ses appels API démarrent lorsqu’il entre dans la zone visible. Le formulaire
  de connexion reste chargé pour traiter les liens personnels dès l’ouverture.
- Le JavaScript Bootstrap global est supprimé : les interactions utilisent
  ng-bootstrap. Les deux fournisseurs d’animations Angular sont retirés, aucun
  composant ne déclarant d’animation Angular. Les animations CSS sont conservées.
- L’accueil récupère sa configuration dans la réponse `getAll` existante,
  ce qui supprime la requête supplémentaire `getById(0)`. Les modules de
  formulaires inutilisés y sont retirés.
- Les polices locales utilisent `font-display: swap`. La feuille Google Fonts
  se charge sans bloquer le rendu, avec préconnexion aux deux domaines.
  Roboto, non utilisé, et les axes variables inutilisés sont retirés.
  Material Symbols est limité aux icônes utilisées, y compris les deux états de
  visibilité du mot de passe. Ajouter toute nouvelle icône à `icon_names` dans
  `client/src/index.html`.
- Le service worker v8 ne précharge que les dépendances **statiques** du shell.
  Les imports dynamiques sont mis en cache lorsqu’ils sont demandés sous son
  contrôle. Une page différée non encore mise en cache nécessite le réseau.
  Les données de l’API restent hors du cache du service worker.
- Le budget initial avertit à 700 ko et échoue à 800 ko, contre un plafond
  d’erreur de 3 Mo auparavant.

Ces choix suivent les mécanismes Angular de
[chargement des routes à la demande](https://angular.dev/best-practices/performance/lazy-loaded-routes)
et de [chargement différé des composants](https://angular.dev/guide/templates/defer).
Le paramètre `icon_names` est documenté dans le
[guide Material Symbols](https://developers.google.com/fonts/docs/material_symbols?hl=en).

## Optimisations complémentaires proposées

1. **Compression et cache HTTP sur le serveur statique.** Le Compose utilise
   l’image Nginx sans configuration montée pour ces réglages. Ajouter gzip pour
   JS/CSS/SVG/JSON ; envisager Brotli si le serveur le prend en charge.
   Servir les fichiers hashés avec `Cache-Control: public, max-age=31536000,
   immutable`, et `index.html`/`sw.js` avec revalidation. Vérifier les en-têtes
   réels derrière Traefik avant de modifier le déploiement. Documentation :
   [gzip Nginx](https://nginx.org/en/docs/http/ngx_http_gzip_module.html),
   [en-têtes Nginx](https://nginx.org/en/docs/http/ngx_http_headers_module.html).
2. **Vignettes pour la liste des évènements.** L’accueil télécharge actuellement
   une affiche JPEG en base64 pour chaque évènement. Prévoir un endpoint binaire
   avec de petites variantes WebP/AVIF et des URL versionnées, puis demander les
   affiches hors écran à leur entrée dans la zone visible. Ajouter uniquement
   `loading="lazy"` aux images actuelles ne différerait pas leurs requêtes
   `HttpClient`, déjà lancées pour toute la liste.
3. **API dédiée au premier écran.** La liste reçoit tous les champs des
   évènements, dont les messages HTML et modèles de mail. Un DTO réduit
   (identifiant, nom, date et URL de vignette) allégerait cette réponse.
   Pour un évènement, étudier un endpoint qui regroupe les données publiques
   nécessaires au planning afin de réduire les allers-retours actuels.
4. **Polices et CSS.** Convertir les TTF en WOFF2 et héberger localement le
   sous-ensemble d’icônes pour supprimer la dépendance Google à l’exécution.
   Remplacer ensuite Bootstrap complet par les parties effectivement utilisées,
   avec vérification visuelle des pages de gestion et des fenêtres modales.
5. **Mesure sur mobile.** Comparer les deux versions avec un cache vide et un
   réseau ralenti, sur la liste puis sur un lien direct d’évènement. Relever
   FCP/LCP, temps d’affichage du planning, requêtes et octets transférés.
   Mesurer séparément une réouverture avec le service worker installé.

Avec les routes différées, conserver les anciens fichiers hashés pendant une
transition de déploiement : un onglet déjà ouvert peut demander plus tard une
page de sa version précédente.

## Vérification

Depuis `client/` :

```sh
npm run build:stats
npm run test:startup
npm test -- --watch=false --browsers=ChromeHeadless
```

Le graphe des fichiers générés est dans `dist/browser-stats.json`.
Vérifications effectuées : build de production réussi, absence de `xlsx`,
`file-saver`, `ngx-editor`, `ngx-image-cropper` et `qrcode` dans le graphe initial,
absence de l’éditeur/Excel/recadrage/QR dans les dépendances statiques de la page
évènement, 36 tests Node réussis et 68 tests Angular réussis sous Chrome.
Le test Excel vérifie le téléchargement et relit le classeur pour contrôler
les données et les accents. Le chargement réseau des icônes Google et les
temps d’affichage en production n’ont pas été mesurés dans cet environnement.

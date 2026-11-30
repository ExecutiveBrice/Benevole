# Bénévoles

Bénévoles est une application web qui aide les associations et les collectifs à organiser les équipes d’un événement. L’organisateur définit les missions, les horaires et le nombre de places. Les bénévoles s’inscrivent depuis leur téléphone ou leur ordinateur. L’équipe organisatrice suit les inscriptions et ajuste la répartition depuis un espace de gestion.

## Pour les bénévoles

1. Choisissez votre événement sur l’accueil ou ouvrez le lien ou le QR code communiqué par l’organisation.
2. Dans **Connexion**, inscrivez-vous ou retrouvez votre fiche. Selon l’événement, vous vous identifiez par prénom ou par adresse e-mail. Le formulaire d’inscription peut aussi demander votre nom et votre numéro de téléphone.
3. Dans **Planning**, ouvrez une activité, choisissez un créneau disponible et vérifiez qu’il apparaît dans **Mes créneaux**. Vous pouvez aussi retirer un choix depuis ce récapitulatif. Selon la configuration, le planning peut proposer des préparatifs, des activités, des disponibilités sans stand précis et des tâches de fin d’événement.
4. Dans **Infos**, retrouvez les coordonnées, l’adresse et l’affiche lorsqu’elles sont renseignées. Vous pouvez aussi télécharger l’événement pour l’ajouter à votre calendrier ou partager son lien d’inscription.

Sur mobile, les boutons **Connexion**, **Planning** et **Infos** permettent de passer d’une section à l’autre. Vous pouvez ajouter Bénévoles à l’écran d’accueil depuis un navigateur compatible.

Si les confirmations sont activées pour l’événement, vous pouvez autoriser les notifications du navigateur. Après une modification de vos choix, la confirmation est envoyée après cinq minutes sans changement par défaut, au prochain passage du serveur. L’organisation peut fournir un lien personnel pour associer vos notifications à un autre appareil ou pour une inscription existante. Sur iPhone et iPad, ouvrez l’application depuis son icône sur l’écran d’accueil pour activer les notifications. [Guide des notifications](docs/notifications.md)

## Pour les organisateurs

### Créer un événement et attribuer les accès

1. Depuis l’accueil, utilisez **Demander la création d’un évènement** et renseignez au minimum le nom de l’événement, le nom du contact et son adresse e-mail.
2. Avec un compte super-administrateur, ouvrez **Paramétrage** depuis l’accueil. Dans **Demandes de création**, choisissez **Valider et créer**. L’événement est créé avec des paramètres de base et reste bloqué pendant sa préparation.
3. Si vous déléguez la gestion, ouvrez **Ajouter et gérer les administrateurs**, créez un compte et sélectionnez les événements auxquels il doit avoir accès. Le compte super-administrateur accède à tous les événements et gère les comptes. Les invitations par e-mail nécessitent la configuration de Brevo.

### Préparer et ouvrir le planning

1. Depuis la gestion de l’événement, ouvrez **Créneaux** et créez les plages horaires. Par exemple, créez `09 h – 11 h` et `11 h – 13 h`.
2. Dans **Stands**, créez une mission, par exemple **Accueil**, puis associez-lui ses créneaux. Saisissez le nombre de places pour chaque créneau associé. Vous pouvez signaler un créneau dans la rubrique **Les besoins** du planning.
3. Dans **Paramètres**, renseignez la date, l’adresse, les contacts et les consignes. Vous pouvez personnaliser les messages, le logo, l’affiche et les couleurs. Choisissez les informations demandées aux bénévoles et activez, si besoin, les confirmations Web Push ou le récapitulatif quotidien par e-mail.
4. Dans **Paramètres**, cliquez sur **Débloquer le site** pour ouvrir le planning aux bénévoles. Vérifiez la page publique, puis partagez le lien ou le QR code de la section **Infos**.

### Suivre les inscriptions

| Écran | Actions |
| --- | --- |
| **Bénévoles** | Consulter les fiches, corriger les coordonnées, ajouter ou retirer une inscription et créer un lien personnel pour les notifications. |
| **Répartition par stand** | Visualiser le remplissage par stand et créneau, puis ajouter ou retirer des bénévoles. |
| **Synthèse** | Consulter les inscriptions regroupées. Les écrans **Bénévoles** et **Répartition par stand** proposent un téléchargement Excel. |
| **Communication** | Choisir des destinataires et préparer un e-mail avec ou sans rappel de leurs créneaux. L’envoi dépend de la configuration de l’événement et de Brevo. |

Le champ **Vidange de la base des bénévoles** programme la suppression des fiches et inscriptions de l’événement. Exportez les données que vous devez conserver avant cette échéance.

## Installation locale

### Prérequis

- JDK **21** et **Maven** pour l’API Spring Boot.
- **Node.js 24**, version **24.15.0** ou ultérieure de cette branche, et npm pour le client Angular.
- **PostgreSQL**. L’exemple ci-dessous utilise Docker et la même version que le fichier Compose, PostgreSQL 18. Une instance PostgreSQL déjà disponible convient également.

### 1. Récupérer le projet et démarrer PostgreSQL

```sh
git clone https://github.com/ExecutiveBrice/Benevole.git
cd Benevole

docker run -d --name benevoles-postgres \
  -p 127.0.0.1:8106:5432 \
  -e POSTGRES_DB=db_benevole \
  -e POSTGRES_USER=benevoles \
  -e POSTGRES_PASSWORD=benevolespass \
  -v benevoles-postgres:/var/lib/postgresql \
  postgres:18.0-alpine
```

Les identifiants de l’exemple correspondent aux valeurs locales de l’API. Si vous utilisez une autre instance, exportez `DB_URL`, `DB_USER` et `DB_PASSWORD` avec ses paramètres. Pour redémarrer le conteneur de l’exemple, utilisez `docker start benevoles-postgres`.

### 2. Démarrer l’API et créer le premier compte

Depuis la racine, dans un premier terminal. Remplacez le mot de passe d’exemple par un mot de passe d’au moins douze caractères.

```sh
cd app
export APP_BOOTSTRAP_ADMIN_USERNAME='admin@example.org'
export APP_BOOTSTRAP_ADMIN_PASSWORD='mot-de-passe-local-a-remplacer'
export APP_FRONTEND_URL='http://localhost:4200/#/'
mvn spring-boot:run -Dspring-boot.run.arguments="--image-storage-dir=$PWD/target/images"
```

L’API écoute sur `http://localhost:8006`. Hibernate initialise le schéma au démarrage. Le compte est créé avec les droits de super-administrateur si cette adresse est absente de la base. Après sa création, les deux variables d’initialisation peuvent être retirées des prochains démarrages.

### 3. Démarrer le client

Depuis la racine, dans un second terminal.

```sh
cd client
npm install
npm start
```

Ouvrez [l’application locale](http://localhost:4200/). Pour un premier essai sur une base vide, soumettez une demande depuis l’accueil, connectez-vous via **Paramétrage** et validez-la. Créez un créneau, associez-le à un stand avec au moins une place et débloquez l’événement. Vous pouvez alors tester une inscription côté bénévole.

## Configuration et déploiement

| Réglage | Utilisation |
| --- | --- |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Connexion PostgreSQL en local. Compose fournit au serveur ses propres variables `SPRING_DATASOURCE_*` à partir de `DB_NAME`, `DB_USER` et `DB_PASSWORD`. |
| `APP_BOOTSTRAP_ADMIN_USERNAME`, `APP_BOOTSTRAP_ADMIN_PASSWORD` | Création du premier compte. Renseignez les deux variables ensemble. |
| `APP_FRONTEND_URL` | Base utilisée pour les liens générés par le serveur. Compose la construit à partir de `DNS_NAME` sous la forme `https://domaine.example/benevoles/#/`. |
| `APP_JWT_SECRET` | Clé de signature des sessions administrateur. En production, utilisez une valeur aléatoire d’au moins 32 caractères. |
| `image-storage-dir` | Répertoire accessible en écriture où sont stockés les logos et les affiches. |
| `BREVO_APIKEY_PRIVATE` | Clé API pour les invitations, la réinitialisation des mots de passe, les communications et les récapitulatifs par e-mail. L’adresse d’expédition est fixée dans [`EmailService.java`](app/src/main/java/com/wild/corp/service/EmailService.java) et doit être autorisée par votre compte Brevo. Adaptez-la si nécessaire. |
| `APP_PUSH_PUBLIC_KEY`, `APP_PUSH_PRIVATE_KEY`, `APP_PUSH_SUBJECT` | Configuration Web Push facultative. Lancez `node scripts/generate-vapid.mjs` depuis la racine et conservez la même paire de clés entre les déploiements. [Guide des notifications](docs/notifications.md) |
| `APP_CONFIRMATION_DELAY_MINUTES` | Durée d’inactivité avant l’envoi d’une confirmation, fixée à 5 minutes par défaut. |

Le [fichier Docker Compose](docker-compose.yml) déploie le client via Nginx, l’API Spring Boot et PostgreSQL. Il suppose un Traefik déjà configuré sur le réseau Docker externe `traefik_web`, avec l’entrée HTTPS `websecure` et le résolveur TLS `myresolver`. Le client est servi sous `/benevoles/` et l’API sous `/benevoles/api/`.

Le build de production du client échoue actuellement avec `npm run build`. La taille initiale mesurée de 1,25 Mo dépasse le budget Angular de 800 ko. Le déploiement ci-dessous nécessite un build de production réussi. Pour essayer l’application localement, utilisez `npm start`.

1. Créez un `.env` à la racine avec `DNS_NAME`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `APP_JWT_SECRET` et les paramètres du premier compte. Ajoutez les clés Brevo et Web Push si vous utilisez ces services. Gardez ce fichier hors du dépôt.
2. Préparez le dossier hôte des images et donnez au conteneur les droits d’écriture nécessaires. Le montage Compose actuel relie `/home/ubuntu/benevole/img/` sur l’hôte à `/home/ubuntu/benevole/` dans le conteneur. Pour utiliser ce chemin côté application, ajoutez `SPRING_APPLICATION_JSON='{"image-storage-dir":"/home/ubuntu/benevole"}'` dans le `.env`.
3. Sur un serveur public, retirez la publication du port `8106` de `db_benevole` et son routage Traefik TCP si la base doit rester accessible uniquement à l’API. Sauvegardez le volume PostgreSQL et le répertoire des images.
4. Depuis la racine, générez le client statique et préparez les deux fichiers attendus par le Dockerfile avant de démarrer les services.

```sh
(cd client && npm install && npm run build)
(cd app && mvn package)
cp app/target/benevoles.jar app/benevoles.jar
cp app/src/main/resources/application.yml app/application.yml
docker compose config --quiet
docker compose up -d --build
```

Après le déploiement, ouvrez `https://<votre-domaine>/benevoles/` et vérifiez l’accès à l’accueil, à l’espace organisateur et aux pages d’événement. Les fichiers copiés à côté du Dockerfile sont des fichiers de préparation du déploiement.

## Développement et dépannage

| Dossier | Contenu |
| --- | --- |
| [`client/`](client/) | Interface Angular et Bootstrap, ressources publiques et service worker. |
| [`app/`](app/) | API REST Spring Boot, stockage PostgreSQL, gestion des comptes, e-mails et notifications. |
| [`docs/`](docs/) | [Notifications Web Push](docs/notifications.md) et [performances du client](docs/performance-client.md). |

Depuis la racine, lancez les tests et la compilation avec les commandes suivantes. Les tests Angular en mode `ChromeHeadless` nécessitent Chrome ou Chromium.

```sh
(cd app && mvn test)
(cd client && npm run test:startup)
(cd client && npm test -- --watch=false --browsers=ChromeHeadless)
(cd client && npm run build)
```

- **Accueil vide ou erreur de chargement** — vérifiez que PostgreSQL est prêt et que l’API écoute sur le port `8006`. En production, vérifiez le routage de `/benevoles/api/` et l’emplacement de `client/dist/browser`.
- **Connexion administrateur impossible sur une base neuve** — vérifiez les deux variables d’initialisation et redémarrez l’API. Si le compte existe déjà, utilisez **Mot de passe oublié ?** avec une instance configurée pour l’envoi d’e-mails.
- **Notification ou e-mail absent** — vérifiez les options de l’événement, la clé Brevo pour les e-mails et l’autorisation du navigateur pour les notifications. Les changements de créneaux sont confirmés par Web Push sur les appareils abonnés. [Dépannage des notifications](docs/notifications.md)

## Licence

Le code et la documentation propres au projet sont disponibles gratuitement sous la **Licence Bénévoles – Usage non commercial 1.0**. Elle autorise l’utilisation, la modification et le partage gratuit à des fins exclusivement non commerciales, selon les conditions du fichier de licence. Une autorisation écrite préalable des titulaires des droits est requise pour tout usage commercial. [Texte de la licence](LICENSE)

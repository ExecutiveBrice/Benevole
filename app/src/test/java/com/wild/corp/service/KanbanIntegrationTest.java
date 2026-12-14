package com.wild.corp.service;

import com.wild.corp.BenevoleWebApp;
import com.wild.corp.model.Administrateur;
import com.wild.corp.model.Benevole;
import com.wild.corp.model.Evenement;
import com.wild.corp.repositories.AdministrateurRepository;
import com.wild.corp.repositories.BenevoleRepository;
import com.wild.corp.repositories.EvenementRepository;
import com.wild.corp.repositories.KanbanPhotoRepository;
import com.wild.corp.repositories.KanbanTableauRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.ContentDisposition;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;

import static com.wild.corp.service.Kanban.*;
import static org.junit.jupiter.api.Assertions.*;

class KanbanIntegrationTest {
    @Test
    void lesTableauxSontIsolesEtConservesApresDesactivation() throws Exception {
        try (var context = new SpringApplicationBuilder(BenevoleWebApp.class).run(
                "--server.port=0",
                "--spring.datasource.url=jdbc:h2:mem:kanban",
                "--spring.datasource.driver-class-name=org.h2.Driver",
                "--spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
                "--spring.jpa.hibernate.ddl-auto=create-drop",
                "--spring.sql.init.mode=never")) {
            var service = context.getBean(KanbanService.class);
            var evenements = context.getBean(EvenementRepository.class);
            var comptes = context.getBean(AdministrateurRepository.class);
            var photos = context.getBean(KanbanPhotoRepository.class);
            var tableaux = context.getBean(KanbanTableauRepository.class);
            int source = creerEvenement(evenements, "Événement source");
            int cible = creerEvenement(evenements, "Autre événement");
            creerCompte(comptes, "admin", true);
            int membre = creerCompte(comptes, "membre", false);
            context.getBean(JdbcTemplate.class).update(
                    "insert into administrateur_evenement (administrateur_id, evenement_id) values (?, ?)", membre, cible);
            assertFalse(evenements.findById(source).orElseThrow().isKanbanActif());
            assertStatut(HttpStatus.NOT_FOUND, () -> service.lire(source, null, false));

            var board = service.regler(source, "admin", new Reglages(true, "Préparation du festival", null, 0));
            assertTrue(evenements.findById(source).orElseThrow().isKanbanActif());
            assertStatut(HttpStatus.FORBIDDEN, () -> service.lire(source, "membre", true));
            assertEquals(Role.LECTEUR, service.lire(source, "membre", false).role());
            var benevole = new Benevole();
            benevole.setPrenom("Camille");
            benevole.setNom("Martin");
            benevole.setEmail("camille@example.test");
            benevole.setEvenement(evenements.findById(source).orElseThrow());
            int benevoleId = context.getBean(BenevoleRepository.class).save(benevole).getId();
            String contributeur = "kanban:" + source + ":" + benevoleId;
            assertTrue(service.contributeurParEmail(source, benevole.getEmail()).isEmpty());
            assertEquals(Role.LECTEUR, service.lire(source, contributeur, false).role());
            assertEquals(List.of(new Personne(-benevoleId, "Camille Martin")),
                    service.lire(source, "admin", true).benevoles());
            assertStatut(HttpStatus.FORBIDDEN, () -> service.lire(source, contributeur, true));
            var selection = new SelectionContributeurs(List.of(-benevoleId), board.revision());
            assertStatut(HttpStatus.FORBIDDEN, () -> service.choisirContributeurs(source, contributeur, selection));
            assertStatut(HttpStatus.BAD_REQUEST, () -> service.choisirContributeurs(source, "admin",
                    new SelectionContributeurs(List.of(0), selection.revision())));
            board = service.choisirContributeurs(source, "admin", selection);
            assertEquals(List.of(new Personne(-benevoleId, "Camille Martin")), board.assignables());

            var initiale = board.colonnes().get(1).id();
            board = service.regler(source, "admin", new Reglages(true, board.description(), initiale, board.revision()));
            var finale = board.colonnes().stream().filter(Colonne::finale).findFirst().orElseThrow().id();
            var jpeg = new ByteArrayOutputStream();
            ImageIO.write(new BufferedImage(10, 10, BufferedImage.TYPE_INT_RGB), "jpeg", jpeg);
            var tache = new SaisieTache("Installer le bar", "Prévoir les tables", null, null,
                    LocalDate.of(2026, 12, 12), 0, List.of(Base64.getEncoder().encodeToString(jpeg.toByteArray())), null, null);
            assertStatut(HttpStatus.FORBIDDEN, () -> service.enregistrerTache(source, "membre", null, tache));
            board = service.enregistrerTache(source, contributeur, null, tache);
            var carte = board.taches().getFirst();
            assertEquals(initiale, carte.colonne());
            var photo = carte.photos().getFirst();
            assertArrayEquals(jpeg.toByteArray(), service.lirePhoto(source, null, carte.id(), photo));
            assertEquals(-benevoleId, service.lire(source, null, false).taches().getFirst().createur());

            int port = ((WebServerApplicationContext) context).getWebServer().getPort();
            String url = "http://localhost:" + port + "/kanban/" + source;
            try (var client = HttpClient.newHttpClient()) {
                var requete = HttpRequest.newBuilder(URI.create(url + "/configuration")).GET().build();
                assertEquals(401, client.send(requete, HttpResponse.BodyHandlers.discarding()).statusCode());
                var jwt = context.getBean(JwtService.class);
                var echange = HttpRequest.newBuilder(URI.create(url + "/session")).header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString("{\"email\":\"camille@example.test\"}")).build();
                var session = client.send(echange, HttpResponse.BodyHandlers.ofString());
                assertEquals(200, session.statusCode());
                var jeton = context.getBean(tools.jackson.databind.ObjectMapper.class)
                        .readTree(session.body()).get("value").asString();
                assertNull(jwt.validate(jeton));
                var lecture = HttpRequest.newBuilder(URI.create(url)).header("X-Kanban-Session", jeton).build();
                var reponse = client.send(lecture, HttpResponse.BodyHandlers.ofString());
                assertEquals(200, reponse.statusCode());
                assertTrue(reponse.body().contains("\"role\":\"CONTRIBUTEUR\""), reponse.body());
                assertFalse(reponse.body().contains("\"priorite\""), reponse.body());

                var creation = HttpRequest.newBuilder(URI.create(url + "/taches?colonne=" + finale))
                        .header("Origin", "http://localhost:4200")
                        .header("X-Kanban-Session", jeton).header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString("{\"titre\":\"Préparer la salle\",\"version\":0}")).build();
                var reponseCreation = client.send(creation, HttpResponse.BodyHandlers.ofString());
                assertEquals(200, reponseCreation.statusCode(), reponseCreation.body());
                var creee = service.lire(source, contributeur, false).taches().stream()
                        .filter(nouvelle -> nouvelle.titre().equals("Préparer la salle")).findFirst().orElseThrow();
                assertEquals(initiale, creee.colonne());
                assertEquals("/kanban/" + source + "/taches/" + creee.id(),
                        reponseCreation.headers().firstValue("Location").orElseThrow());
                assertTrue(reponseCreation.headers().firstValue("Access-Control-Expose-Headers").orElseThrow()
                        .contains("Location"));
                assertEquals(403, joindre(client, url, carte.id(), jwt.createKanbanSession(source, benevoleId + 1).value(),
                        "fichier.txt", new byte[1]).statusCode());
                String fichiers = url + "/taches/" + creee.id() + "/pieces-jointes";
                byte[] limite = new byte[1_000_000];
                byte[] document = "Compte rendu".getBytes(StandardCharsets.UTF_8);
                assertEquals(200, joindre(client, url, creee.id(), jeton, "limite.txt", limite).statusCode());
                assertEquals(413, joindre(client, url, creee.id(), jeton, "trop-lourd.txt", new byte[1_000_001]).statusCode());
                for (int i = 0; i < 20; i++) {
                    assertEquals(200, joindre(client, url, creee.id(), jeton, "rapport-" + i + ".txt", document).statusCode());
                }
                assertEquals(200, joindre(client, url, creee.id(), jeton, "photo.jpg", jpeg.toByteArray()).statusCode());
                var pieces = service.lire(source, null, false).taches().stream()
                        .filter(nouvelle -> nouvelle.id().equals(creee.id())).findFirst().orElseThrow().piecesJointes();
                assertEquals(22, pieces.size());
                var telechargement = client.send(HttpRequest.newBuilder(URI.create(fichiers + "/" + pieces.getFirst().id())).build(),
                        HttpResponse.BodyHandlers.ofByteArray());
                assertEquals(200, telechargement.statusCode());
                assertEquals("limite.txt", ContentDisposition.parse(
                        telechargement.headers().firstValue("Content-Disposition").orElseThrow()).getFilename());
                assertArrayEquals(limite, telechargement.body());
                var apercu = client.send(HttpRequest.newBuilder(URI.create(fichiers + "/" + pieces.getLast().id() + "?apercu=true")).build(),
                        HttpResponse.BodyHandlers.ofByteArray());
                assertEquals("image/jpeg", apercu.headers().firstValue("Content-Type").orElseThrow());
                assertArrayEquals(jpeg.toByteArray(), apercu.body());
                assertStatut(HttpStatus.NOT_FOUND, () -> service.lirePieceJointe(source, null, carte.id(), pieces.getFirst().id()));
                var commentaire = HttpRequest.newBuilder(URI.create(url + "/taches/" + creee.id() + "/commentaires"))
                        .header("X-Kanban-Session", jeton).header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString("{\"texte\":\"Tables installées\"}")).build();
                assertEquals(200, client.send(commentaire, HttpResponse.BodyHandlers.discarding()).statusCode());
                assertEquals("Camille Martin", service.commentaires(source, null, creee.id()).getFirst().auteur());
                String image = Base64.getEncoder().encodeToString(jpeg.toByteArray());
                var ajoutPhoto = HttpRequest.newBuilder(URI.create(url + "/taches/" + creee.id() + "/photos"))
                        .header("X-Kanban-Session", jeton).header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString("{\"photos\":[\"" + image + "\"]}")).build();
                assertEquals(200, client.send(ajoutPhoto, HttpResponse.BodyHandlers.discarding()).statusCode());
                var actualisee = service.lire(source, contributeur, false).taches().stream()
                        .filter(nouvelle -> nouvelle.id().equals(creee.id())).findFirst().orElseThrow();
                assertEquals(1, actualisee.photos().size());
                var apresRetrait = service.enregistrerTache(source, contributeur, actualisee.id(),
                        new SaisieTache(actualisee.titre(), null, null, null, null, actualisee.version(), null, null,
                                List.of(pieces.getFirst().id()))).taches().stream()
                        .filter(nouvelle -> nouvelle.id().equals(creee.id())).findFirst().orElseThrow();
                assertEquals(21, apresRetrait.piecesJointes().size());
                assertStatut(HttpStatus.NOT_FOUND, () -> service.lirePieceJointe(source, null, creee.id(), pieces.getFirst().id()));
                board = service.supprimerTache(source, contributeur, apresRetrait.id(), apresRetrait.version());
            }

            assertStatut(HttpStatus.FORBIDDEN, () -> service.commenter(source, null, carte.id(), new SaisieCommentaire("Test")));
            board = service.commenter(source, contributeur, carte.id(), new SaisieCommentaire("**Tables** installées"));
            assertEquals("Camille Martin", service.commentaires(source, null, carte.id()).getFirst().auteur());
            var obsolete = new Deplacement(finale, 0, carte.version(), board.revision());
            assertStatut(HttpStatus.CONFLICT, () -> service.deplacerTache(source, "admin", carte.id(), obsolete));
            board = service.deplacerTache(source, "admin", carte.id(),
                    new Deplacement(finale, 0, board.taches().getFirst().version(), board.revision()));
            assertEquals(100, board.progression());
            service.regler(cible, "admin", new Reglages(true, "", null, 0));
            assertEquals(Role.GESTIONNAIRE, service.lire(cible, "membre", false).role());
            assertEquals(Role.LECTEUR, service.lire(cible, contributeur, false).role());
            assertTrue(service.contributeurParEmail(cible, benevole.getEmail()).isEmpty());
            assertTrue(service.lire(cible, null, false).taches().isEmpty());
            assertStatut(HttpStatus.NOT_FOUND, () -> service.lirePhoto(cible, null, carte.id(), photo));

            service.regler(source, "admin", new Reglages(false, board.description(), initiale, board.revision()));
            assertStatut(HttpStatus.NOT_FOUND, () -> service.lirePhoto(source, null, carte.id(), photo));
            var config = service.lire(source, "admin", true);
            service.regler(source, "admin", new Reglages(true, config.description(), initiale, config.revision()));
            var historique = tableaux.findById(source).orElseThrow();
            historique.setContenu(historique.getContenu()
                    .replaceFirst("^\\{", "{\"nom\":\"Ancien titre\",\"lectureSeule\":true,")
                    .replace(",\"piecesJointes\":[]", "")
                    .replace("\"taches\":[{", "\"taches\":[{\"priorite\":\"HAUTE\","));
            tableaux.save(historique);
            assertEquals(carte.id(), service.lire(source, null, false).taches().getFirst().id());
            assertEquals(2, service.commenter(source, contributeur, carte.id(), new SaisieCommentaire("Le tableau est à jour"))
                    .taches().getFirst().nombreCommentaires());
            assertFalse(tableaux.findById(source).orElseThrow().getContenu().contains("\"priorite\""));
            var avantRetrait = service.lire(source, "admin", true);
            service.choisirContributeurs(source, "admin", new SelectionContributeurs(List.of(), avantRetrait.revision()));
            assertTrue(service.contributeurParEmail(source, benevole.getEmail()).isEmpty());
            assertEquals(Role.LECTEUR, service.lire(source, contributeur, false).role());
            assertStatut(HttpStatus.FORBIDDEN, () -> service.commenter(source, contributeur, carte.id(), new SaisieCommentaire("Test")));

            evenements.deleteById(source);
            assertFalse(tableaux.existsById(source));
            assertEquals(0, photos.count());
        }
    }

    private HttpResponse<String> joindre(HttpClient client, String url, java.util.UUID tache,
                                         String jeton, String nom, byte[] donnees) throws Exception {
        var requete = HttpRequest.newBuilder(URI.create(url + "/taches/" + tache + "/pieces-jointes?nom=" + nom))
                .header("X-Kanban-Session", jeton).header("Content-Type", "application/octet-stream")
                .POST(HttpRequest.BodyPublishers.ofByteArray(donnees)).build();
        return client.send(requete, HttpResponse.BodyHandlers.ofString());
    }

    private int creerEvenement(EvenementRepository depot, String nom) {
        var evenement = new Evenement();
        evenement.setEventName(nom);
        return depot.save(evenement).getId();
    }

    private int creerCompte(AdministrateurRepository depot, String identifiant, boolean global) {
        var compte = new Administrateur();
        compte.setUsername(identifiant);
        compte.setPasswordHash("hash-inutilise");
        compte.setSuperadmin(global);
        return depot.save(compte).getId();
    }

    private void assertStatut(HttpStatus statut, org.junit.jupiter.api.function.Executable action) {
        assertEquals(statut, assertThrows(ResponseStatusException.class, action).getStatusCode());
    }
}

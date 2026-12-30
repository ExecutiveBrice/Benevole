package com.wild.corp.service;

import com.wild.corp.BenevoleWebApp;
import com.wild.corp.model.Evenement;
import com.wild.corp.model.Ressources.AdministrateurCreationRessource;
import com.wild.corp.model.Ressources.AdministrateurMiseAJourRessource;
import com.wild.corp.repositories.EvenementRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class AdministrateurBenevoleIntegrationTest {
    @Test
    void lesFichesSontCreeesPourLesEvenementsAttribuesEtLesAccesRestentDistincts() throws Exception {
        try (var context = new SpringApplicationBuilder(BenevoleWebApp.class).run(
                "--server.port=0",
                "--spring.datasource.url=jdbc:h2:mem:administrateurBenevole;MODE=PostgreSQL",
                "--spring.datasource.driver-class-name=org.h2.Driver",
                "--spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
                "--spring.jpa.hibernate.ddl-auto=create-drop",
                "--spring.sql.init.schema-locations=classpath:email-quota.sql",
                "--app.bootstrap-admin.username=",
                "--app.bootstrap-admin.password=",
                "--BREVO_APIKEY_PRIVATE=")) {
            var evenements = context.getBean(EvenementRepository.class);
            int attribue = evenements.save(new Evenement()).getId();
            int autre = evenements.save(new Evenement()).getId();
            var administrateurs = context.getBean(AdministrateurService.class);
            var benevoles = context.getBean(BenevoleService.class);
            String email = "camille@example.test";
            String motDePasse = "mot-de-passe-de-test";
            var compte = administrateurs.creer(
                    new AdministrateurCreationRessource("Camille@example.test", false, Set.of(attribue)));
            String superadmin = "superadmin@example.test";
            administrateurs.creer(new AdministrateurCreationRessource(superadmin, true, Set.of()));
            int fiche = benevoles.findByEmail(email, attribue).getId();
            assertNull(benevoles.findByEmail(email, autre));

            var serveur = (WebServerApplicationContext) context;
            String url = "http://localhost:" + serveur.getWebServer().getPort();
            try (var client = HttpClient.newHttpClient()) {
                var connexionBenevole = HttpRequest.newBuilder(URI.create(
                        url + "/benevole/byMail?email=camille%40example.test&eventId=" + attribue)).GET().build();
                var gestion = HttpRequest.newBuilder(URI.create(url + "/administrateurs/moi")).GET().build();
                var connexionAdmin = HttpRequest.newBuilder(URI.create(url + "/auth/connexion"))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(
                                "{\"username\":\"" + email + "\",\"password\":\"" + motDePasse + "\"}"))
                        .build();

                assertEquals(200, client.send(connexionBenevole, HttpResponse.BodyHandlers.discarding()).statusCode());
                assertEquals(401, client.send(gestion, HttpResponse.BodyHandlers.discarding()).statusCode());
                administrateurs.mettreAJour(compte.id(),
                        new AdministrateurMiseAJourRessource(email, motDePasse, true, false, Set.of(attribue)));
                assertEquals(200, client.send(connexionAdmin, HttpResponse.BodyHandlers.discarding()).statusCode());
                verifierAccesQuota(context.getBean(JwtService.class), client, url, email, superadmin, fiche);
                assertEquals(fiche, benevoles.findByEmail(email, attribue).getId());
                assertEquals(1, benevoles.findByEvenementId(attribue).size());

                benevoles.deleteById(fiche);
                assertEquals(200, client.send(connexionAdmin, HttpResponse.BodyHandlers.discarding()).statusCode());
                assertNotNull(benevoles.findByEmail(email, attribue));
                assertNull(benevoles.findByEmail(email, autre));
            }
        }
    }

    private void verifierAccesQuota(JwtService jwt, HttpClient client, String url, String admin,
                                   String superadmin, int fiche) throws Exception {
        URI quota = URI.create(url + "/email/quota");
        String jetonAdmin = "Bearer " + jwt.createToken(admin).value();
        String jetonSuperadmin = "Bearer " + jwt.createToken(superadmin).value();
        var modification = HttpRequest.newBuilder(quota)
                .header("Content-Type", "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString("{\"maximum\":200}"));

        assertEquals(401, client.send(HttpRequest.newBuilder(quota).GET().build(),
                HttpResponse.BodyHandlers.discarding()).statusCode());
        assertEquals(403, client.send(modification.copy().header("Authorization", jetonAdmin).build(),
                HttpResponse.BodyHandlers.discarding()).statusCode());
        assertEquals(200, client.send(modification.header("Authorization", jetonSuperadmin).build(),
                HttpResponse.BodyHandlers.discarding()).statusCode());
        var lecture = client.send(HttpRequest.newBuilder(quota).header("Authorization", jetonAdmin).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(200, lecture.statusCode());
        var etat = JsonMapper.builder().build().readTree(lecture.body());
        assertEquals(200, etat.get("restants").asInt());
        assertFalse(etat.has("dateRemiseAZero"));

        var modificationAncienClient = modification
                .PUT(HttpRequest.BodyPublishers.ofString("{\"maximum\":0,\"dateRemiseAZero\":\"2000-01-01\"}"))
                .build();
        assertEquals(200, client.send(modificationAncienClient, HttpResponse.BodyHandlers.discarding()).statusCode());

        var envoi = HttpRequest.newBuilder(URI.create(url + "/email/"))
                .header("Authorization", jetonAdmin)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"to\":[%d],\"subject\":\"Infos\",\"text\":\"Bonjour\"}".formatted(fiche)))
                .build();
        var refus = client.send(envoi, HttpResponse.BodyHandlers.ofString());
        assertEquals(429, refus.statusCode());
        assertTrue(refus.body().contains("Quota quotidien insuffisant"));
    }
}

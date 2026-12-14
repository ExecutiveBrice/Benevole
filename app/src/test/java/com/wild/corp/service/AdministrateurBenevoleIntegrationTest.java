package com.wild.corp.service;

import com.wild.corp.BenevoleWebApp;
import com.wild.corp.model.Evenement;
import com.wild.corp.model.Ressources.AdministrateurCreationRessource;
import com.wild.corp.model.Ressources.AdministrateurMiseAJourRessource;
import com.wild.corp.repositories.EvenementRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;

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
                "--spring.datasource.url=jdbc:h2:mem:administrateurBenevole",
                "--spring.datasource.driver-class-name=org.h2.Driver",
                "--spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
                "--spring.jpa.hibernate.ddl-auto=create-drop",
                "--spring.sql.init.mode=never",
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
                assertEquals(fiche, benevoles.findByEmail(email, attribue).getId());
                assertEquals(1, benevoles.findByEvenementId(attribue).size());

                benevoles.deleteById(fiche);
                assertEquals(200, client.send(connexionAdmin, HttpResponse.BodyHandlers.discarding()).statusCode());
                assertNotNull(benevoles.findByEmail(email, attribue));
                assertNull(benevoles.findByEmail(email, autre));
            }
        }
    }
}

package com.wild.corp.service;

import com.wild.corp.BenevoleWebApp;
import com.wild.corp.model.Administrateur;
import com.wild.corp.model.Benevole;
import com.wild.corp.model.Evenement;
import com.wild.corp.repositories.AdministrateurRepository;
import com.wild.corp.repositories.BenevoleRepository;
import com.wild.corp.repositories.EvenementRepository;
import com.wild.corp.repositories.SondageParticipationRepository;
import com.wild.corp.repositories.SondageVersionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;

import static com.wild.corp.service.Sondage.*;
import static com.wild.corp.service.Sondage.TypeQuestion.*;
import static org.junit.jupiter.api.Assertions.*;

class SondageIntegrationTest {
    @Test
    void publieUnSondageEtConserveLesReponsesParVersion() throws Exception {
        try (var contexte = new SpringApplicationBuilder(BenevoleWebApp.class).run(
                "--server.port=0",
                "--spring.datasource.url=jdbc:h2:mem:sondage;MODE=PostgreSQL",
                "--spring.datasource.driver-class-name=org.h2.Driver");
             var client = HttpClient.newHttpClient()) {
            var evenements = contexte.getBean(EvenementRepository.class);
            var source = evenements.save(new Evenement());
            var autre = evenements.save(new Evenement());
            var comptes = contexte.getBean(AdministrateurRepository.class);
            int compteSource = creerAdministrateur(comptes, "source@example.test", source);
            creerAdministrateur(comptes, "autre@example.test", autre);
            var jwt = contexte.getBean(JwtService.class);
            var admin = jwt.createToken("source@example.test").value();
            var adminAutre = jwt.createToken("autre@example.test").value();
            var benevoles = contexte.getBean(BenevoleRepository.class);
            var benevole = new Benevole();
            benevole.setEvenement(source);
            benevole.setEmail("benevole@example.test");
            benevoles.save(benevole);

            var json = contexte.getBean(ObjectMapper.class);
            int port = ((WebServerApplicationContext) contexte).getWebServer().getPort();
            String url = "http://localhost:" + port + "/sondages/" + source.getId();
            assertEquals(404, appeler(client, json, url, "GET", null, null).statusCode());
            assertEquals(401, appeler(client, json, url + "/configuration", "GET", null, null).statusCode());
            assertEquals(403, appeler(client, json, url + "/configuration", "GET", adminAutre, null).statusCode());
            assertEquals(400, appeler(client, json, url + "/configuration", "PUT", admin, Map.of()).statusCode());

            var questionnaire = new Questionnaire(List.of(
                    new Question("Reviendrez-vous ?", CHOIX_UNIQUE, true, List.of("Oui", "Non")),
                    new Question("Quelles animations ?", CHOIX_MULTIPLES, true, List.of("Musique", "Dessin", "Jeux")),
                    new Question("Une suggestion ?", REPONSE_LIBRE, false, List.of())));
            var enregistrement = appeler(client, json, url + "/configuration", "PUT", admin,
                    new Reglages(null, false, false, questionnaire));
            assertEquals(200, enregistrement.statusCode(), enregistrement.body());
            int version = json.readValue(enregistrement.body(), Configuration.class).version();
            assertFalse(evenements.findById(source.getId()).orElseThrow().isSondageActif());

            var publication = appeler(client, json, url + "/configuration", "PUT", admin,
                    new Reglages(version, false, true, questionnaire));
            assertEquals(200, publication.statusCode(), publication.body());
            assertEquals(version, json.readValue(publication.body(), Configuration.class).version());
            assertTrue(evenements.findById(source.getId()).orElseThrow().isSondageActif());
            assertFalse(evenements.findById(autre.getId()).orElseThrow().isSondageActif());
            assertEquals(200, appeler(client, json, url, "GET", null, null).statusCode());

            String etat = url + "/participation";
            var identification = new Identification("BENEVOLE@example.test");
            assertEquals(Participation.A_REPONDRE, json.readValue(
                    appeler(client, json, etat, "POST", null, identification).body(), Vue.class).participation());
            String reponse = url + "/reponse";
            var valide = List.of(new Reponse(List.of(0), ""), new Reponse(List.of(0, 2), ""), new Reponse(List.of(), "Merci !"));
            assertEquals(403, appeler(client, json, reponse, "PUT", null,
                    new SaisieReponses("autre@example.test", version, valide)).statusCode());
            var incorrecte = List.of(new Reponse(List.of(0, 1), ""), valide.get(1), valide.get(2));
            assertEquals(400, appeler(client, json, reponse, "PUT", null,
                    new SaisieReponses(benevole.getEmail(), version, incorrecte)).statusCode());
            var bulletin = requete(json, reponse, "PUT", null, new SaisieReponses(benevole.getEmail(), version, valide));
            var premier = client.sendAsync(bulletin, HttpResponse.BodyHandlers.ofString());
            var second = client.sendAsync(bulletin, HttpResponse.BodyHandlers.ofString());
            assertEquals(204, premier.get().statusCode());
            assertEquals(204, second.get().statusCode());
            assertEquals(Participation.REPONDU, json.readValue(
                    appeler(client, json, etat, "POST", null, identification).body(), Vue.class).participation());

            String resultats = url + "/resultats/" + version;
            assertEquals(401, appeler(client, json, resultats, "GET", null, null).statusCode());
            assertEquals(403, appeler(client, json, resultats, "GET", adminAutre, null).statusCode());
            var bilan = json.readValue(appeler(client, json, resultats, "GET", admin, null).body(), Resultats.class);
            assertEquals(1, bilan.participations());
            assertEquals(List.of(1, 0), bilan.questions().get(0).nombresParChoix());
            assertEquals(List.of(1, 0, 1), bilan.questions().get(1).nombresParChoix());
            assertEquals(List.of("Merci !"), bilan.questions().get(2).textes());

            assertEquals(200, appeler(client, json, url + "/configuration", "PUT", admin,
                    new Reglages(version, true, false, questionnaire)).statusCode());
            assertEquals(404, appeler(client, json, reponse, "PUT", null,
                    new SaisieReponses(benevole.getEmail(), version, valide)).statusCode());
            var nouveau = new Questionnaire(List.of(questionnaire.questions().getFirst()));
            var modification = appeler(client, json, url + "/configuration", "PUT", admin,
                    new Reglages(version, false, true, nouveau));
            assertEquals(200, modification.statusCode(), modification.body());
            var configuration = json.readValue(modification.body(), Configuration.class);
            assertNotEquals(version, configuration.version());
            assertEquals(List.of(configuration.version(), version), configuration.editions().stream().map(Edition::version).toList());
            assertEquals(bilan, json.readValue(appeler(client, json, resultats, "GET", admin, null).body(), Resultats.class));
            assertEquals(409, appeler(client, json, reponse, "PUT", null,
                    new SaisieReponses(benevole.getEmail(), version, valide)).statusCode());

            var versions = contexte.getBean(SondageVersionRepository.class);
            var participations = contexte.getBean(SondageParticipationRepository.class);
            comptes.deleteById(compteSource);
            evenements.deleteById(source.getId());
            assertEquals(0, versions.count());
            assertEquals(0, participations.count());
        }
    }

    private static int creerAdministrateur(AdministrateurRepository comptes, String email, Evenement evenement) {
        var compte = new Administrateur();
        compte.setUsername(email);
        compte.setPasswordHash("hash-inutilise");
        compte.getEvenements().add(evenement);
        return comptes.save(compte).getId();
    }

    private static HttpResponse<String> appeler(HttpClient client, ObjectMapper json, String url, String methode,
                                                String jeton, Object corps) throws Exception {
        return client.send(requete(json, url, methode, jeton, corps), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpRequest requete(ObjectMapper json, String url, String methode, String jeton, Object corps) {
        var requete = HttpRequest.newBuilder(URI.create(url));
        if (jeton != null) {
            requete.header("Authorization", "Bearer " + jeton);
        }
        if (corps == null) {
            return requete.method(methode, HttpRequest.BodyPublishers.noBody()).build();
        }
        return requete.header("Content-Type", "application/json")
                .method(methode, HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corps))).build();
    }
}

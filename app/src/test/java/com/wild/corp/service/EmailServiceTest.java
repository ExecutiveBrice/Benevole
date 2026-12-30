package com.wild.corp.service;

import com.wild.corp.model.Benevole;
import com.wild.corp.model.Evenement;
import com.wild.corp.model.Ressources.EmailRessource;
import com.wild.corp.service.QuotaEmailService.Reservation;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.exc.MismatchedInputException;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class EmailServiceTest {
    @Test
    void lesDestinatairesSontLusCommeUnTableauJson() {
        JsonMapper mapper = new JsonMapper();

        assertEquals(Set.of(12, 34), mapper.readValue("{\"to\":[12,34]}", EmailRessource.class).getTo());
        assertThrows(MismatchedInputException.class,
                () -> mapper.readValue("{\"to\":\"12,34\"}", EmailRessource.class));
    }

    @Test void mailDeGestionEnvoyeAuBenevoleSelectionne() {
        Evenement evenement = new Evenement(); evenement.setId(7);
        evenement.setContactEmail("organisateur@example.test");
        Benevole benevole = new Benevole(); benevole.setEvenement(evenement); benevole.setEmail("alice@example.test");
        List<List<String>> envois = new ArrayList<>();
        EmailService service = new EmailService() {
            @Override boolean envoyerViaBrevo(List<String> to, String body, String subject) {
                envois.add(List.copyOf(to));
                return true;
            }
        };
        service.quotaEmailService = new QuotaTest(1);
        service.benevoleService = new BenevoleService() {
            @Override public Benevole findById(Integer id) { return benevole; }
        };
        service.configService = new ConfigService() {
            @Override public String getEventUrl(Integer id) { return "https://benevoles.example.test/" + id; }
        };
        EmailRessource message = new EmailRessource(); message.setTo(Set.of(1)); message.setText("Bonjour");
        message.setSubject("Informations"); message.setRappel(false);
        assertEquals(new EmailService.EnvoiGestion(1, 1), service.sendGestionMessage(message));
        assertEquals(List.of(List.of("alice@example.test")), envois);
    }

    @Test
    void envoiPartielCompteSeulementLesMessagesAcceptes() {
        Evenement evenement = new Evenement();
        evenement.setId(7);
        List<String> tentatives = new ArrayList<>();
        EmailService service = new EmailService() {
            @Override
            boolean envoyerViaBrevo(List<String> to, String body, String subject) {
                tentatives.add(to.getFirst());
                return to.contains("benevole1@example.test");
            }
        };
        QuotaTest quota = new QuotaTest(3);
        service.quotaEmailService = quota;
        service.benevoleService = new BenevoleService() {
            @Override
            public Benevole findById(Integer id) {
                Benevole benevole = new Benevole();
                benevole.setEvenement(evenement);
                benevole.setEmail(id == 3 ? null : "benevole" + id + "@example.test");
                return benevole;
            }
        };
        service.configService = new ConfigService() {
            @Override public String getEventUrl(Integer id) { return "https://benevoles.example.test/" + id; }
        };
        EmailRessource message = new EmailRessource();
        message.setTo(Set.of(1, 2, 3));
        message.setText("Bonjour");
        message.setSubject("Informations");

        assertEquals(new EmailService.EnvoiGestion(3, 1), service.sendGestionMessage(message));
        assertEquals(2, tentatives.size());
        assertEquals(Set.of("benevole1@example.test", "benevole2@example.test"), Set.copyOf(tentatives));
        assertEquals(2, quota.restants);
        assertTrue(service.sendSingleMessage(List.of("benevole1@example.test"), "Bonjour", "Infos", "", ""));
        assertEquals(1, quota.restants);
        assertThrows(QuotaEmailService.QuotaDepasse.class, () -> service.sendGestionMessage(message));
        assertEquals(3, tentatives.size());
    }

    private static class QuotaTest extends QuotaEmailService {
        int restants;

        QuotaTest(int restants) {
            super(null);
            this.restants = restants;
        }

        @Override public Reservation reserver(int nombre) {
            if (nombre > restants) throw new QuotaDepasse(restants, nombre);
            restants -= nombre;
            return new Reservation(LocalDate.of(2026, 12, 30), nombre);
        }

        @Override public void liberer(Reservation reservation, int acceptes) {
            restants += reservation.nombre() - acceptes;
        }
    }
}

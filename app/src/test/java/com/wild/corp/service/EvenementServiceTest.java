package com.wild.corp.service;

import com.wild.corp.BenevoleWebApp;
import com.wild.corp.model.Evenement;
import com.wild.corp.repositories.EvenementRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;

import java.lang.reflect.Proxy;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class EvenementServiceTest {
    @Test
    void enregistreIndependammentLeMasquageDuPlanningEtSonMessage() {
        try (var context = new SpringApplicationBuilder(BenevoleWebApp.class).run(
                "--server.port=0",
                "--spring.datasource.url=jdbc:h2:mem:parametres-planning",
                "--spring.datasource.driver-class-name=org.h2.Driver",
                "--spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
                "--spring.jpa.hibernate.ddl-auto=create-drop",
                "--spring.sql.init.mode=never")) {
            var repository = context.getBean(EvenementRepository.class);
            var service = context.getBean(EvenementService.class);
            var evenement = repository.save(new Evenement());
            int id = evenement.getId();
            assertFalse(service.findById(id).isPlanningMasque());

            assertTrue(service.updateParametresPlanning(id, true, null));
            assertTrue(service.updateParametresPlanning(id, null, "Ouverture lundi"));
            assertTrue(service.findById(id).isPlanningMasque());
            assertEquals("Ouverture lundi", service.findById(id).getMessagePlanningMasque());

            service.update(evenement);
            assertTrue(service.findById(id).isPlanningMasque());
            assertEquals("Ouverture lundi", service.findById(id).getMessagePlanningMasque());

            assertTrue(service.updateParametresPlanning(id, false, null));
            assertFalse(service.findById(id).isPlanningMasque());
            assertEquals("Ouverture lundi", service.findById(id).getMessagePlanningMasque());
            assertTrue(service.updateParametresPlanning(id, null, ""));
            assertEquals("", service.findById(id).getMessagePlanningMasque());
        }
    }

    @Test
    void enregistreEtEffaceLesInformationsPratiques() throws Exception {
        Evenement existant = new Evenement();
        existant.setId(1);
        EvenementRepository repository = (EvenementRepository) Proxy.newProxyInstance(
                EvenementRepository.class.getClassLoader(), new Class<?>[]{EvenementRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> Optional.of(existant);
                    case "save" -> args[0];
                    default -> throw new UnsupportedOperationException(method.getName());
                });
        EvenementService service = new EvenementService();
        var field = EvenementService.class.getDeclaredField("evenementRepository");
        field.setAccessible(true);
        field.set(service, repository);

        Evenement modification = new Evenement();
        modification.setId(1);
        modification.setRecapitulatifQuotidien(true);
        modification.setDateEvenement(LocalDate.of(2027, 3, 28));
        modification.setAdresse("12 rue des Fleurs, Paris");
        modification.setIndicationsDebut("Accueil à 8h30\nEntrée côté jardin");
        modification.setIndicationsFin("Rangement puis départ libre");
        Evenement resultat = service.update(modification);
        assertTrue(resultat.getRecapitulatifQuotidien());
        assertEquals(LocalDate.of(2027, 3, 28), resultat.getDateEvenement());
        assertEquals(modification.getAdresse(), resultat.getAdresse());
        assertEquals(modification.getIndicationsDebut(), resultat.getIndicationsDebut());
        assertEquals(modification.getIndicationsFin(), resultat.getIndicationsFin());

        Evenement effacement = new Evenement();
        effacement.setId(1);
        resultat = service.update(effacement);
        assertFalse(resultat.getRecapitulatifQuotidien());
        assertNull(resultat.getDateEvenement());
        assertEquals("", resultat.getAdresse());
        assertEquals("", resultat.getIndicationsDebut());
        assertEquals("", resultat.getIndicationsFin());
    }
}

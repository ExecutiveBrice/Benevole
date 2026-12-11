package com.wild.corp.service;

import com.wild.corp.model.Benevole;
import com.wild.corp.model.Evenement;
import com.wild.corp.repositories.BenevoleRepository;
import com.wild.corp.repositories.EvenementRepository;
import com.wild.corp.repositories.MouvementBenevoleRepository;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static com.wild.corp.service.TestSupport.inject;
import static com.wild.corp.service.TestSupport.stub;
import static org.junit.jupiter.api.Assertions.*;

class BenevoleServiceTest {
    @Test void uneInscriptionCreeUneNouvelleFicheMemeSiUnIdEstFourni() {
        BenevoleRepository repository = stub(BenevoleRepository.class, (method, args) -> {
            if (method.equals("findByEmailAndEvenementId")) return null;
            if (method.equals("save")) {
                Benevole benevole = (Benevole) args[0];
                assertNull(benevole.getId()); benevole.setId(99); return benevole;
            }
            throw new UnsupportedOperationException(method);
        });
        Evenement event = new Evenement(); event.setId(7);
        EvenementRepository events = stub(EvenementRepository.class, (method, args) -> Optional.of(event));
        BenevoleService service = new BenevoleService();
        inject(service, "mouvementBenevoleService", new MouvementBenevoleService(
                stub(MouvementBenevoleRepository.class, (method, args) -> args[0])));
        inject(service, "benevoleRepository", repository);
        inject(service, "evenementRepository", events);
        Benevole forged = new Benevole(); forged.setId(1); forged.setEmail("new@example.test");
        var result = service.add(forged, 7);
        assertEquals(99, result.getId());
        assertTrue(result.getCroisements().isEmpty());
    }
}

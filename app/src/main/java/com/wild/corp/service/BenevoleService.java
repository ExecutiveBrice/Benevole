package com.wild.corp.service;


import com.wild.corp.model.Benevole;
import com.wild.corp.model.Croisement;
import com.wild.corp.model.Evenement;
import com.wild.corp.model.MouvementBenevole;
import com.wild.corp.repositories.BenevoleRepository;
import com.wild.corp.repositories.EvenementRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Slf4j
@Service("BenevoleService")
@Transactional
public class BenevoleService {

    @Autowired
    private BenevoleRepository benevoleRepository;

    @Autowired
    private CroisementService croisementService;

    @Autowired
    private EvenementRepository evenementRepository;

    @Autowired
    private MouvementBenevoleService mouvementBenevoleService;

    public Benevole persist(Benevole benevole) {
        return benevoleRepository.save(benevole);
    }

    public Benevole add(Benevole benevole, Integer evenementId) {
        Evenement evenement = evenementRepository.findForUpdate(evenementId).orElseThrow();
        if(findByEmail(benevole.getEmail(), evenementId) != null){
            throw new RuntimeException("existe déjà");
        }
        return creerFiche(benevole, evenement);
    }

    public void assurerFicheAdministrateur(String email, Integer evenementId) {
        if (findByEmail(email, evenementId) != null) {
            return;
        }
        Evenement evenement = evenementRepository.findForUpdate(evenementId).orElseThrow();
        if (findByEmail(email, evenementId) == null) {
            Benevole benevole = new Benevole();
            benevole.setEmail(email);
            benevole.setPrenom(email.split("@", 2)[0]);
            creerFiche(benevole, evenement);
        }
    }

    private Benevole creerFiche(Benevole benevole, Evenement evenement) {
        // Créer une nouvelle fiche même si la requête contient déjà un identifiant.
        benevole.setId(null);
        benevole.setCroisements(new java.util.ArrayList<>());
        benevole.setEvenement(evenement);
        Benevole created = persist(benevole);
        mouvementBenevoleService.enregistrer(created, MouvementBenevole.Type.CREATION, null);
        return created;
    }

    public void update(Benevole benevole) {

        Benevole pBenevole = findById(benevole.getId());


        pBenevole.setEmail(benevole.getEmail());
        pBenevole.setNom(benevole.getNom());
        pBenevole.setPrenom(benevole.getPrenom());
        pBenevole.setTelephone(benevole.getTelephone());

        persist(pBenevole);
    }

    public Benevole addToCroisement(Integer benevoleId, Integer croisementId, Boolean force) {
        Benevole benevole = benevoleRepository.findByIdForUpdate(benevoleId).orElseThrow();
        Croisement croisement = croisementService.findById(croisementId);
        if (benevole.getCroisements().stream().anyMatch(croisementFind -> croisementId.equals(croisementFind.getId()))) {
            throw new RuntimeException("existe déjà");
        } else {
            if (croisement.getBenevoles().size() < croisement.getLimite() || force) {
                benevole.getCroisements().add(croisement);
                mouvementBenevoleService.enregistrer(benevole, MouvementBenevole.Type.INSCRIPTION, croisement);
            }else{
                throw new RuntimeException("pas de place");
            }
        }
        persist(benevole);

        return benevole;
    }

    public Benevole removeToCroisement(Integer benevoleId, Integer croisementId) {
        Benevole benevole = benevoleRepository.findByIdForUpdate(benevoleId).orElseThrow();
        Croisement removed = benevole.getCroisements().stream()
                .filter(croisement -> croisementId.equals(croisement.getId())).findFirst().orElse(null);
        if (removed != null) {
            benevole.getCroisements().removeIf(croisement -> croisementId.equals(croisement.getId()));
            mouvementBenevoleService.enregistrer(benevole, MouvementBenevole.Type.DESINSCRIPTION, removed);
        }
        persist(benevole);

        return benevole;
    }

    public List<Benevole> findAll() {
        return benevoleRepository.findAll();
    }

    public Benevole findById(Integer benevoleId) {
        Optional<Benevole> benevoleOpt = benevoleRepository.findById(benevoleId);
        if (benevoleOpt.isPresent()){
            return benevoleOpt.get();
        }else {
            return null;
        }

    }

    public void deleteById(Integer benevoleId) {
        benevoleRepository.findByIdForUpdate(benevoleId).ifPresent(benevole -> {
            benevole.getCroisements().forEach(croisement -> mouvementBenevoleService.enregistrer(
                    benevole, MouvementBenevole.Type.DESINSCRIPTION, croisement));
            mouvementBenevoleService.enregistrer(benevole, MouvementBenevole.Type.SUPPRESSION, null);
            benevoleRepository.delete(benevole);
        });
    }

    /** La purge automatique de fin d'évènement n'est pas un mouvement d'inscription. */
    public void deleteForReset(Integer benevoleId) {
        benevoleRepository.deleteById(benevoleId);
    }

    public Benevole findByEmail(String email, Integer evenementId) {
        Benevole benevole = benevoleRepository.findByEmailAndEvenementId(email, evenementId);
        return benevole != null ? benevole
                : benevoleRepository.findFirstByEmailIgnoreCaseAndEvenementIdOrderByIdAsc(email, evenementId);
    }

    public List<Benevole> findByEvenementId(Integer evenementId) {
        List<Benevole> benevoles = benevoleRepository.findByEvenementId(evenementId);
        return benevoles;
    }
}

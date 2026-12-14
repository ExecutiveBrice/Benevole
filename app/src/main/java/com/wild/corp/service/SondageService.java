package com.wild.corp.service;

import com.wild.corp.model.Administrateur;
import com.wild.corp.model.Benevole;
import com.wild.corp.model.Evenement;
import com.wild.corp.model.SondageParticipation;
import com.wild.corp.model.SondageVersion;
import com.wild.corp.repositories.AdministrateurRepository;
import com.wild.corp.repositories.BenevoleRepository;
import com.wild.corp.repositories.EvenementRepository;
import com.wild.corp.repositories.SondageParticipationRepository;
import com.wild.corp.repositories.SondageVersionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

import static com.wild.corp.service.Sondage.*;
import static com.wild.corp.service.Sondage.TypeQuestion.CHOIX_UNIQUE;
import static com.wild.corp.service.Sondage.TypeQuestion.REPONSE_LIBRE;

@Service
@Transactional
public class SondageService {
    private static final Questionnaire VIDE = new Questionnaire("", "", List.of());
    private static final TypeReference<List<Reponse>> REPONSES = new TypeReference<>() {};

    private final EvenementRepository evenements;
    private final AdministrateurRepository comptes;
    private final BenevoleRepository benevoles;
    private final SondageVersionRepository versions;
    private final SondageParticipationRepository participations;
    private final ObjectMapper json;

    public SondageService(EvenementRepository evenements, AdministrateurRepository comptes, BenevoleRepository benevoles,
                          SondageVersionRepository versions, SondageParticipationRepository participations,
                          ObjectMapper json) {
        this.evenements = evenements;
        this.comptes = comptes;
        this.benevoles = benevoles;
        this.versions = versions;
        this.participations = participations;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Vue lire(int id, String email) {
        Evenement evenement = evenement(id, false);
        SondageVersion version = versionPublique(evenement);
        Benevole benevole = email == null ? null : benevoles.findFirstByEmailIgnoreCaseAndEvenementIdOrderByIdAsc(email, id);
        Participation statut = Participation.IDENTIFICATION;
        if (benevole != null) {
            statut = participations.existsByVersionIdAndBenevoleId(version.getId(), benevole.getId())
                    ? Participation.REPONDU : Participation.A_REPONDRE;
        }
        return new Vue(version.getId(), questionnaire(version), statut);
    }

    @Transactional(readOnly = true)
    public Configuration lireConfiguration(int id, String username) {
        verifierAdministration(id, username);
        Evenement evenement = evenement(id, false);
        return configuration(id, evenement.isSondageActif(), versions.findFirstByEvenementIdOrderByIdDesc(id).orElse(null));
    }

    public Configuration configurer(int id, String username, Reglages saisie) {
        verifierAdministration(id, username);
        Evenement evenement = evenement(id, true);
        SondageVersion courante = versions.findFirstByEvenementIdOrderByIdDesc(id).orElse(null);
        Integer versionCourante = courante == null ? null : courante.getId();
        if (!Objects.equals(versionCourante, saisie.version()) || evenement.isSondageActif() != saisie.actifInitial()) {
            throw erreur(HttpStatus.CONFLICT, "Le paramétrage a changé. Rechargez la page avant de l’enregistrer.");
        }

        Questionnaire questionnaire = normaliser(saisie.questionnaire());
        if (saisie.actif() && (questionnaire.titre().isEmpty() || questionnaire.questions().isEmpty())) {
            throw invalide("Pour activer le sondage, ajoutez un titre et au moins une question.");
        }

        if (!questionnaire.equals(questionnaire(courante))) {
            SondageVersion precedente = courante;
            courante = versions.save(new SondageVersion(evenement, json.writeValueAsString(questionnaire)));
            if (precedente != null && !participations.existsByVersionId(precedente.getId())) {
                versions.delete(precedente);
            }
        }
        if (evenement.isSondageActif() != saisie.actif()) {
            evenements.updateSondageActif(id, saisie.actif());
        }
        return configuration(id, saisie.actif(), courante);
    }

    public void repondre(int id, SaisieReponses saisie) {
        // Le même verrou sérialise la publication et les réponses à la version courante.
        SondageVersion version = versionPublique(evenement(id, true));
        if (!version.getId().equals(saisie.version())) {
            throw erreur(HttpStatus.CONFLICT, "Le sondage a changé. Rechargez la page pour voir les nouvelles questions.");
        }
        Benevole benevole = benevoles.findFirstByEmailIgnoreCaseAndEvenementIdOrderByIdAsc(saisie.email().strip(), id);
        if (benevole == null) {
            throw erreur(HttpStatus.FORBIDDEN, "Identifiez-vous comme bénévole de cet événement pour répondre.");
        }
        if (participations.existsByVersionIdAndBenevoleId(version.getId(), benevole.getId())) {
            return;
        }

        List<Question> questions = questionnaire(version).questions();
        if (saisie.reponses().size() != questions.size()) {
            throw invalide("La liste des réponses ne correspond pas au questionnaire.");
        }
        List<Reponse> reponses = new ArrayList<>();
        for (int i = 0; i < questions.size(); i++) {
            reponses.add(validerReponse(questions.get(i), saisie.reponses().get(i), i + 1));
        }
        participations.save(new SondageParticipation(version, benevole.getId(), json.writeValueAsString(reponses)));
    }

    @Transactional(readOnly = true)
    public Resultats resultats(int id, int versionId, String username) {
        verifierAdministration(id, username);
        SondageVersion version = versions.findByIdAndEvenementId(versionId, id)
                .orElseThrow(() -> erreur(HttpStatus.NOT_FOUND, "Version du sondage introuvable."));
        List<Question> questions = questionnaire(version).questions();
        List<List<Reponse>> bulletins = participations.findByVersionIdOrderByIdAsc(versionId).stream()
                .map(bulletin -> json.readValue(bulletin.getReponses(), REPONSES)).toList();
        List<ResultatQuestion> resultats = new ArrayList<>();
        for (int i = 0; i < questions.size(); i++) {
            Question question = questions.get(i);
            int[] nombres = new int[question.choix().size()];
            List<String> textes = new ArrayList<>();
            for (List<Reponse> bulletin : bulletins) {
                Reponse reponse = bulletin.get(i);
                for (int choix : reponse.choix()) {
                    nombres[choix]++;
                }
                if (!reponse.texte().isEmpty()) {
                    textes.add(reponse.texte());
                }
            }
            List<Integer> nombresParChoix = new ArrayList<>();
            for (int nombre : nombres) {
                nombresParChoix.add(nombre);
            }
            resultats.add(new ResultatQuestion(question, nombresParChoix, textes));
        }
        return new Resultats(bulletins.size(), resultats);
    }

    private Configuration configuration(int id, boolean actif, SondageVersion courante) {
        List<Edition> editions = versions.findByEvenementIdOrderByIdDesc(id).stream()
                .map(version -> new Edition(version.getId(), questionnaire(version).titre(), version.getCreation()))
                .toList();
        return new Configuration(courante == null ? null : courante.getId(), actif, questionnaire(courante), editions);
    }

    private Evenement evenement(int id, boolean verrouiller) {
        return (verrouiller ? evenements.findForUpdate(id) : evenements.findById(id))
                .orElseThrow(() -> erreur(HttpStatus.NOT_FOUND, "Événement introuvable."));
    }

    private SondageVersion versionPublique(Evenement evenement) {
        if (evenement.isSondageActif() && !evenement.isLock()) {
            return versions.findFirstByEvenementIdOrderByIdDesc(evenement.getId())
                    .orElseThrow(() -> erreur(HttpStatus.NOT_FOUND, "Le sondage est indisponible."));
        }
        throw erreur(HttpStatus.NOT_FOUND, "Le sondage est indisponible.");
    }

    private void verifierAdministration(int id, String username) {
        Administrateur compte = comptes.findByUsername(username).filter(Administrateur::isEnabled).orElse(null);
        if (compte == null || !compte.isSuperadmin() && !comptes.existsByIdAndEvenements_Id(compte.getId(), id)) {
            throw erreur(HttpStatus.FORBIDDEN, "Vous n’êtes pas administrateur de cet événement.");
        }
    }

    private Questionnaire questionnaire(SondageVersion version) {
        return version == null ? VIDE : json.readValue(version.getQuestionnaire(), Questionnaire.class);
    }

    private static Questionnaire normaliser(Questionnaire questionnaire) {
        List<Question> questions = new ArrayList<>();
        for (Question question : questionnaire.questions()) {
            List<String> choix = question.type() == REPONSE_LIBRE ? List.of()
                    : question.choix().stream().map(String::strip).toList();
            if (question.type() != REPONSE_LIBRE) {
                long choixDistincts = choix.stream().map(texte -> texte.toLowerCase(Locale.ROOT)).distinct().count();
                if (choix.size() < 2 || choixDistincts != choix.size()) {
                    throw invalide("Question " + (questions.size() + 1) + " : saisissez au moins deux choix distincts.");
                }
            }
            questions.add(new Question(question.libelle().strip(), question.type(), question.obligatoire(), choix));
        }
        return new Questionnaire(questionnaire.titre().strip(), questionnaire.description().strip(), questions);
    }

    private static Reponse validerReponse(Question question, Reponse reponse, int numero) {
        List<Integer> choix = reponse.choix();
        String texte = reponse.texte().strip();
        if (question.type() == REPONSE_LIBRE) {
            if (!choix.isEmpty() || question.obligatoire() && texte.isEmpty()) {
                throw invalide("Question " + numero + " : saisissez une réponse libre.");
            }
        } else if (!texte.isEmpty() || question.obligatoire() && choix.isEmpty()
                || question.type() == CHOIX_UNIQUE && choix.size() > 1
                || new HashSet<>(choix).size() != choix.size()
                || choix.stream().anyMatch(index -> index >= question.choix().size())) {
            throw invalide("Question " + numero + " : vérifiez les choix sélectionnés.");
        }
        return new Reponse(choix, texte);
    }

    private static ResponseStatusException invalide(String message) {
        return erreur(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException erreur(HttpStatus statut, String message) {
        return new ResponseStatusException(statut, message);
    }
}

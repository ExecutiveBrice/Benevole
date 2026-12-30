package com.wild.corp.service;

import com.wild.corp.model.Administrateur;
import com.wild.corp.model.Benevole;
import com.wild.corp.model.Evenement;
import com.wild.corp.model.KanbanCommentaire;
import com.wild.corp.model.KanbanPhoto;
import com.wild.corp.model.KanbanTableau;
import com.wild.corp.repositories.AdministrateurRepository;
import com.wild.corp.repositories.BenevoleRepository;
import com.wild.corp.repositories.EvenementRepository;
import com.wild.corp.repositories.KanbanCommentaireRepository;
import com.wild.corp.repositories.KanbanPhotoRepository;
import com.wild.corp.repositories.KanbanTableauRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import javax.imageio.ImageIO;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.UnaryOperator;
import java.util.stream.Collectors;

import static com.wild.corp.service.Kanban.*;
import static com.wild.corp.service.Kanban.Role.*;

@Service
@Transactional
public class KanbanService {
    private static final int TAILLE_MAX_FICHIER = 1_000_000;
    private final EvenementRepository evenements;
    private final AdministrateurRepository comptes;
    private final BenevoleRepository benevoles;
    private final BenevoleService benevoleService;
    private final KanbanTableauRepository tableaux;
    private final KanbanPhotoRepository photos;
    private final KanbanCommentaireRepository commentaires;
    private final ObjectMapper json;

    public KanbanService(EvenementRepository evenements, AdministrateurRepository comptes, BenevoleRepository benevoles,
                         BenevoleService benevoleService, KanbanTableauRepository tableaux, KanbanPhotoRepository photos,
                         KanbanCommentaireRepository commentaires, ObjectMapper json) {
        this.evenements = evenements;
        this.comptes = comptes;
        this.benevoles = benevoles;
        this.benevoleService = benevoleService;
        this.tableaux = tableaux;
        this.photos = photos;
        this.commentaires = commentaires;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Vue lire(int id, String username, boolean configuration) {
        Acces acces = charger(id, username, configuration, false);
        return vue(acces, configuration || acces.entite() != null);
    }

    @Transactional(readOnly = true)
    public Optional<Integer> benevoleParEmail(int id, String email) {
        if (email == null || email.isBlank()) return Optional.empty();
        return evenements.findById(id)
                .filter(evenement -> evenement.isKanbanActif() && !evenement.isLock())
                .flatMap(evenement -> Optional.ofNullable(benevoleService.findByEmail(email.strip(), id))
                        .map(Benevole::getId));
    }

    public Vue regler(int id, String username, Reglages saisie) {
        Acces acces = charger(id, username, true, true);
        verifierRevision(acces, saisie.revision());
        if (saisie.actif() != acces.evenement().isKanbanActif() && !acces.admin()) {
            throw erreur(HttpStatus.FORBIDDEN, "Seul un administrateur de l’événement peut activer ou désactiver le Kanban");
        }
        if (saisie.actif() != acces.evenement().isKanbanActif()) {
            evenements.updateKanbanActif(id, saisie.actif());
            acces.evenement().setKanbanActif(saisie.actif());
        }
        return enregistrer(acces, tableau -> {
            UUID initiale = saisie.colonneInitiale() == null ? tableau.colonneInitiale() : saisie.colonneInitiale();
            colonne(tableau, initiale);
            return new Tableau(texte(saisie.description(), 4000, false),
                    initiale, tableau.colonnes(), tableau.types(), tableau.taches(), tableau.contributeurs());
        });
    }

    public Vue choisirContributeurs(int id, String username, SelectionContributeurs saisie) {
        Acces acces = charger(id, username, true, true);
        verifierRevision(acces, saisie.revision());
        if (saisie.ids() == null || !acces.membres().keySet().containsAll(saisie.ids())) {
            throw invalide("Sélectionnez des bénévoles inscrits à cet événement");
        }
        return enregistrer(acces, tableau -> new Tableau(tableau.description(), tableau.colonneInitiale(),
                tableau.colonnes(), tableau.types(), tableau.taches(), new HashSet<>(saisie.ids())));
    }

    public Vue enregistrerColonne(int id, String username, UUID colonneId, SaisieColonne saisie) {
        return configurer(id, username, saisie.revision(), tableau -> {
            if (saisie.couleur() == null || !saisie.couleur().matches("#[a-fA-F0-9]{6}")) {
                throw invalide("Couleur de colonne invalide");
            }
            String nom = texte(saisie.nom(), 100, true);
            Colonne colonne = new Colonne(colonneId == null ? UUID.randomUUID() : colonneId, nom, saisie.couleur());
            if (colonneId == null) {
                verifierLimite(tableau.colonnes().size(), 40, "Le tableau a atteint sa limite de colonnes");
                tableau.colonnes().add(colonne);
            } else {
                int position = tableau.colonnes().indexOf(colonne(tableau, colonneId));
                tableau.colonnes().set(position, colonne);
            }
            if (Boolean.TRUE.equals(saisie.initiale())) {
                return new Tableau(tableau.description(), colonne.id(), tableau.colonnes(),
                        tableau.types(), tableau.taches(), tableau.contributeurs());
            }
            return tableau;
        });
    }

    public Vue supprimerColonne(int id, String username, UUID colonneId, long revision) {
        return configurer(id, username, revision, tableau -> {
            Colonne colonne = colonne(tableau, colonneId);
            if (colonneId.equals(tableau.colonneInitiale())) {
                throw conflit("Choisissez une autre colonne pour les nouvelles tâches");
            }
            if (tableau.taches().stream().anyMatch(tache -> tache.colonne().equals(colonneId))) {
                throw conflit("Déplacez les tâches de cette colonne avant de la supprimer");
            }
            tableau.colonnes().remove(colonne);
            return tableau;
        });
    }

    public Vue ordonnerColonnes(int id, String username, Ordre ordre) {
        return configurer(id, username, ordre.revision(), tableau -> {
            if (ordre.ids() == null || ordre.ids().size() != tableau.colonnes().size()
                    || new HashSet<>(ordre.ids()).size() != tableau.colonnes().size()) {
                throw invalide("L’ordre doit contenir chaque colonne une seule fois");
            }
            List<Colonne> colonnes = ordre.ids().stream().map(colonneId -> colonne(tableau, colonneId)).toList();
            tableau.colonnes().clear();
            tableau.colonnes().addAll(colonnes);
            return tableau;
        });
    }

    public Vue enregistrerType(int id, String username, UUID typeId, SaisieType saisie) {
        return configurer(id, username, saisie.revision(), tableau -> {
            String nom = texte(saisie.nom(), 100, true);
            if (tableau.types().stream().anyMatch(type -> !type.id().equals(typeId) && type.nom().equalsIgnoreCase(nom))) {
                throw conflit("Ce type de tâche existe déjà");
            }
            if (typeId == null) {
                verifierLimite(tableau.types().size(), 100, "Le tableau a atteint sa limite de types");
                tableau.types().add(new Type(UUID.randomUUID(), nom));
            } else {
                int position = tableau.types().indexOf(type(tableau, typeId));
                tableau.types().set(position, new Type(typeId, nom));
            }
            return tableau;
        });
    }

    public Vue supprimerType(int id, String username, UUID typeId, long revision) {
        return configurer(id, username, revision, tableau -> {
            if (tableau.taches().stream().anyMatch(tache -> typeId.equals(tache.type()))) {
                throw conflit("Retirez ce type des tâches qui l’utilisent avant de le supprimer");
            }
            tableau.types().remove(type(tableau, typeId));
            return tableau;
        });
    }

    public Vue enregistrerTache(int id, String username, UUID tacheId, SaisieTache saisie) {
        return enregistrerTache(id, username, tacheId, tacheId != null ? tacheId : UUID.randomUUID(), saisie);
    }

    public TacheCreee creerTache(int id, String username, SaisieTache saisie) {
        UUID tacheId = UUID.randomUUID();
        return new TacheCreee(tacheId, enregistrerTache(id, username, null, tacheId, saisie));
    }

    private Vue enregistrerTache(int id, String username, UUID tacheId, UUID cle, SaisieTache saisie) {
        Acces acces = charger(id, username, false, true);
        exiger(acces.role(), CONTRIBUTEUR);
        return enregistrer(acces, tableau -> {
            Tache ancienne = tacheId == null ? null : tache(tableau, tacheId);
            if (ancienne == null) {
                verifierLimite(tableau.taches().size(), 1000, "Le tableau a atteint sa limite de tâches");
            } else {
                verifierVersion(ancienne, saisie.version());
            }
            UUID destination = ancienne != null ? ancienne.colonne() : tableau.colonneInitiale();
            colonne(tableau, destination);
            if (saisie.type() != null) {
                type(tableau, saisie.type());
            }
            if (saisie.responsable() != null && (ancienne == null || !saisie.responsable().equals(ancienne.responsable()))
                    && assignables(acces).stream().noneMatch(personne -> personne.id().equals(saisie.responsable()))) {
                throw invalide("Cette personne ne peut pas être affectée à une tâche");
            }
            List<UUID> images = modifierPhotos(acces.entite(), cle, ancienne == null ? List.of() : ancienne.photos(),
                    saisie.photos(), saisie.retirerPhotos());
            List<PieceJointe> fichiers = ancienne == null ? List.of() : ancienne.piecesJointes();
            if (saisie.retirerPiecesJointes() != null && !saisie.retirerPiecesJointes().isEmpty()) {
                var retraits = new HashSet<>(saisie.retirerPiecesJointes());
                if (!fichiers.stream().map(PieceJointe::id).collect(Collectors.toSet()).containsAll(retraits)) {
                    throw invalide("Une pièce jointe ne fait pas partie de cette tâche");
                }
                photos.deleteByTableauIdAndTacheAndIdIn(id, cle, List.copyOf(retraits));
                fichiers = fichiers.stream().filter(fichier -> !retraits.contains(fichier.id())).toList();
            }
            Tache nouvelle = new Tache(cle, destination, texte(saisie.titre(), 160, true),
                    texte(saisie.description(), 8000, false), saisie.type(),
                    saisie.responsable(), ancienne == null ? acces.acteur() : ancienne.createur(),
                    saisie.echeance(), ancienne == null ? 1 : ancienne.version() + 1,
                    images, ancienne == null ? 0 : ancienne.nombreCommentaires(), fichiers);
            if (ancienne == null) {
                tableau.taches().add(nouvelle);
            } else {
                tableau.taches().set(tableau.taches().indexOf(ancienne), nouvelle);
            }
            return tableau;
        });
    }

    public Vue deplacerTache(int id, String username, UUID tacheId, Deplacement saisie) {
        Acces acces = charger(id, username, false, true);
        exiger(acces.role(), CONTRIBUTEUR);
        verifierRevision(acces, saisie.revision());
        return enregistrer(acces, tableau -> {
            Tache tache = tache(tableau, tacheId);
            verifierVersion(tache, saisie.version());
            colonne(tableau, saisie.colonne());
            tableau.taches().remove(tache);
            List<Tache> destination = tableau.taches().stream().filter(carte -> carte.colonne().equals(saisie.colonne())).toList();
            if (saisie.position() < 0 || saisie.position() > destination.size()) {
                throw invalide("Position de tâche invalide");
            }
            int index = saisie.position() == destination.size() ? tableau.taches().size() :
                    tableau.taches().indexOf(destination.get(saisie.position()));
            tableau.taches().add(index, tache.deplacer(saisie.colonne()));
            return tableau;
        });
    }

    public Vue supprimerTache(int id, String username, UUID tacheId, int version) {
        Acces acces = charger(id, username, false, true);
        exiger(acces.role(), CONTRIBUTEUR);
        return enregistrer(acces, tableau -> {
            Tache tache = tache(tableau, tacheId);
            verifierVersion(tache, version);
            tableau.taches().remove(tache);
            commentaires.deleteByTableauIdAndTache(id, tacheId);
            photos.deleteByTableauIdAndTache(id, tacheId);
            return tableau;
        });
    }

    @Transactional(readOnly = true)
    public List<Commentaire> commentaires(int id, String username, UUID tacheId) {
        Tableau tableau = charger(id, username, false, false).tableau();
        tache(tableau, tacheId);
        return commentaires.findByTableauIdAndTacheOrderByDateAscIdAsc(id, tacheId).stream()
                .map(avis -> new Commentaire(avis.getId(), avis.getAuteur(), avis.getTexte(), avis.getDate())).toList();
    }

    public Vue commenter(int id, String username, UUID tacheId, SaisieCommentaire saisie) {
        Acces acces = charger(id, username, false, true);
        if (!acces.peutCommenter()) {
            throw erreur(HttpStatus.FORBIDDEN, "Vous ne disposez pas des droits nécessaires");
        }
        return enregistrer(acces, tableau -> {
            Tache tache = tache(tableau, tacheId);
            verifierLimite(tache.nombreCommentaires(), 100, "Cette tâche a atteint sa limite de commentaires");
            String auteur = acces.acteur() == null ? "Administration" : acces.membres().get(acces.acteur()).nom();
            KanbanCommentaire commentaire = new KanbanCommentaire();
            commentaire.setTableau(acces.entite());
            commentaire.setTache(tacheId);
            commentaire.setAuteur(auteur);
            commentaire.setTexte(texte(saisie.texte(), 3000, true));
            commentaire.setDate(Instant.now());
            commentaires.save(commentaire);
            tableau.taches().set(tableau.taches().indexOf(tache),
                    tache.avecContributions(tache.photos(), tache.nombreCommentaires() + 1, tache.piecesJointes()));
            return tableau;
        });
    }

    public Vue ajouterPhotos(int id, String username, UUID tacheId, AjoutPhotos saisie) {
        Acces acces = charger(id, username, false, true);
        exiger(acces.role(), CONTRIBUTEUR);
        return enregistrer(acces, tableau -> {
            Tache tache = tache(tableau, tacheId);
            if (saisie.photos() == null || saisie.photos().isEmpty()) {
                throw invalide("Sélectionnez une photo");
            }
            List<UUID> images = modifierPhotos(acces.entite(), tacheId, tache.photos(), saisie.photos(), null);
            tableau.taches().set(tableau.taches().indexOf(tache),
                    tache.avecContributions(images, tache.nombreCommentaires(), tache.piecesJointes()));
            return tableau;
        });
    }

    @Transactional(readOnly = true)
    public byte[] lirePhoto(int id, String username, UUID tache, UUID photo) {
        if (!tache(charger(id, username, false, false).tableau(), tache).photos().contains(photo)) {
            throw introuvable("Photo");
        }
        return photos.findByTableauIdAndTacheAndId(id, tache, photo).orElseThrow(() -> introuvable("Photo")).getImage();
    }

    public Vue ajouterPieceJointe(int id, String username, UUID tacheId, String nom, InputStream contenu) {
        String nomFichier = texte(nom, 255, true);
        if (nomFichier.chars().anyMatch(c -> c == '/' || c == '\\' || Character.isISOControl(c))) {
            throw invalide("Nom de fichier invalide");
        }
        byte[] donnees;
        try {
            donnees = contenu.readNBytes(TAILLE_MAX_FICHIER + 1);
        } catch (IOException exception) {
            throw invalide("Le fichier n'a pas pu être lu");
        }
        if (donnees.length > TAILLE_MAX_FICHIER) {
            throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "Chaque fichier doit peser au plus 1 Mo");
        }
        Acces acces = charger(id, username, false, true);
        exiger(acces.role(), CONTRIBUTEUR);
        Tache tache = tache(acces.tableau(), tacheId);
        return enregistrer(acces, tableau -> {
            UUID fichierId = enregistrerFichier(acces.entite(), tacheId, donnees);
            List<PieceJointe> fichiers = new ArrayList<>(tache.piecesJointes());
            fichiers.add(new PieceJointe(fichierId, nomFichier, typeApercu(donnees)));
            tableau.taches().set(tableau.taches().indexOf(tache),
                    tache.avecContributions(tache.photos(), tache.nombreCommentaires(), fichiers));
            return tableau;
        });
    }

    @Transactional(readOnly = true)
    public ContenuPieceJointe lirePieceJointe(int id, String username, UUID tacheId, UUID fichierId) {
        Tache tache = tache(charger(id, username, false, false).tableau(), tacheId);
        PieceJointe fichier = tache.piecesJointes().stream().filter(piece -> piece.id().equals(fichierId))
                .findFirst().orElseThrow(() -> introuvable("Pièce jointe"));
        byte[] donnees = photos.findByTableauIdAndTacheAndId(id, tacheId, fichierId)
                .orElseThrow(() -> introuvable("Pièce jointe")).getImage();
        return new ContenuPieceJointe(fichier, donnees);
    }

    private String typeApercu(byte[] donnees) {
        if (commencePar(donnees, 0, 0xff, 0xd8, 0xff)) return "image/jpeg";
        if (commencePar(donnees, 0, 0x89, 'P', 'N', 'G', 13, 10, 26, 10)) return "image/png";
        if (commencePar(donnees, 0, 'G', 'I', 'F', '8', '7', 'a')
                || commencePar(donnees, 0, 'G', 'I', 'F', '8', '9', 'a')) return "image/gif";
        if (commencePar(donnees, 0, 'R', 'I', 'F', 'F') && commencePar(donnees, 8, 'W', 'E', 'B', 'P')) {
            return "image/webp";
        }
        return null;
    }

    private boolean commencePar(byte[] donnees, int debut, int... signature) {
        if (donnees.length < debut + signature.length) return false;
        for (int i = 0; i < signature.length; i++) {
            if (Byte.toUnsignedInt(donnees[debut + i]) != signature[i]) return false;
        }
        return true;
    }

    private Vue configurer(int id, String username, long revision, UnaryOperator<Tableau> action) {
        Acces acces = charger(id, username, true, true);
        verifierRevision(acces, revision);
        return enregistrer(acces, action);
    }

    private Vue enregistrer(Acces acces, UnaryOperator<Tableau> action) {
        KanbanTableau entite = acces.entite();
        if (entite == null) {
            entite = new KanbanTableau();
            entite.setEvenement(acces.evenement());
            entite.setContenu(json.writeValueAsString(acces.tableau()));
            entite = tableaux.save(entite);
            acces = new Acces(acces.evenement(), entite, acces.tableau(), acces.acteur(), acces.membres(), acces.admin(), acces.role());
        }
        Tableau tableau = action.apply(acces.tableau());
        entite.setContenu(json.writeValueAsString(tableau));
        entite.setRevision(entite.getRevision() + 1);
        return vue(new Acces(acces.evenement(), entite, tableau, acces.acteur(), acces.membres(), acces.admin(), acces.role()), true);
    }

    private record Acces(Evenement evenement, KanbanTableau entite, Tableau tableau, Integer acteur,
                         Map<Integer, Personne> membres, boolean admin, Role role) {
        boolean peutCommenter() {
            return admin || acteur != null;
        }
    }

    private Acces charger(int id, String username, boolean configuration, boolean ecriture) {
        Evenement evenement = (ecriture ? evenements.findForUpdate(id) : evenements.findById(id))
                .orElseThrow(() -> introuvable("Événement"));
        if (!configuration && (!evenement.isKanbanActif() || evenement.isLock())) {
            throw introuvable("Tableau");
        }
        String prefixe = "kanban:" + id + ":";
        boolean identiteBenevole = username != null && username.startsWith("kanban:");
        Administrateur compte = username == null || identiteBenevole ? null :
                comptes.findByUsername(username).filter(Administrateur::isEnabled).orElse(null);
        boolean admin = compte != null && (compte.isSuperadmin() || comptes.existsByIdAndEvenements_Id(compte.getId(), id));
        Map<Integer, Personne> membres = new java.util.LinkedHashMap<>();
        Integer acteur = null;
        for (Benevole benevole : benevoles.findByEvenementId(id)) {
            // Les anciens identifiants d'administrateurs étaient positifs.
            int cle = -benevole.getId();
            String nom = (Objects.toString(benevole.getPrenom(), "") + " " + Objects.toString(benevole.getNom(), "")).strip();
            membres.put(cle, new Personne(cle, nom.isBlank() ? "Bénévole" : nom));
            if ((prefixe + benevole.getId()).equals(username)
                    || compte != null && benevole.getEmail().equalsIgnoreCase(compte.getUsername())) {
                acteur = cle;
            }
        }
        KanbanTableau entite = tableaux.findById(id).orElse(null);
        Tableau tableau = entite == null ? Tableau.initial(id) : json.readValue(entite.getContenu(), Tableau.class);
        Role role = admin ? GESTIONNAIRE
                : acteur != null && tableau.contributeurs().contains(acteur) ? CONTRIBUTEUR : LECTEUR;
        if (configuration) {
            exiger(role, GESTIONNAIRE);
        }
        return new Acces(evenement, entite, tableau, acteur, membres, admin, role);
    }

    private Vue vue(Acces acces, boolean afficherColonnes) {
        Tableau tableau = acces.tableau();
        List<Personne> assignables = acces.role().permet(CONTRIBUTEUR) ? assignables(acces) : List.of();
        List<Tache> taches = tableau.taches();
        Map<Integer, Personne> personnes = new java.util.LinkedHashMap<>();
        for (Tache tache : taches) {
            ajouterPersonne(acces, personnes, tache.responsable());
            ajouterPersonne(acces, personnes, tache.createur());
        }
        return new Vue(acces.evenement().isKanbanActif(), acces.admin(), acces.role(), acces.peutCommenter(),
                acces.entite() == null ? 0 : acces.entite().getRevision(), tableau.description(),
                afficherColonnes ? tableau.colonneInitiale() : null, afficherColonnes ? tableau.colonnes() : List.of(),
                tableau.types(), taches, List.copyOf(personnes.values()), assignables,
                acces.admin() ? benevolesTries(acces) : List.of());
    }

    private void ajouterPersonne(Acces acces, Map<Integer, Personne> personnes, Integer id) {
        if (id != null) {
            personnes.computeIfAbsent(id, cle -> acces.membres().getOrDefault(cle, new Personne(cle, "Ancien membre")));
        }
    }

    private List<Personne> assignables(Acces acces) {
        return benevolesTries(acces).stream()
                .filter(personne -> acces.tableau().contributeurs().contains(personne.id())).toList();
    }

    private List<Personne> benevolesTries(Acces acces) {
        return acces.membres().values().stream()
                .sorted(java.util.Comparator.comparing(Personne::nom, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    private List<UUID> modifierPhotos(KanbanTableau entite, UUID tache, List<UUID> existantes,
                                      List<String> ajouts, List<UUID> suppressions) {
        List<UUID> images = new ArrayList<>(existantes);
        if (suppressions != null && !suppressions.isEmpty()) {
            if (!images.containsAll(suppressions)) {
                throw invalide("Une photo ne fait pas partie de cette tâche");
            }
            photos.deleteByTableauIdAndTacheAndIdIn(entite.getEvenement().getId(), tache, suppressions);
            images.removeAll(suppressions);
        }
        if (ajouts != null && !ajouts.isEmpty()) {
            for (String ajout : ajouts) {
                images.add(enregistrerFichier(entite, tache, image(ajout)));
            }
        }
        return images;
    }

    private UUID enregistrerFichier(KanbanTableau entite, UUID tache, byte[] image) {
        KanbanPhoto photo = new KanbanPhoto();
        photo.setTableau(entite);
        photo.setTache(tache);
        photo.setImage(image);
        return photos.save(photo).getId();
    }

    private byte[] image(String contenu) {
        if (contenu == null || contenu.length() > 1_333_336) {
            throw invalide("Chaque photo doit peser au plus 1 Mo");
        }
        try {
            byte[] donnees = Base64.getDecoder().decode(contenu);
            if (donnees.length > TAILLE_MAX_FICHIER) {
                throw invalide("Chaque photo doit peser au plus 1 Mo");
            }
            if (donnees.length < 4
                    || (donnees[0] & 255) != 255 || (donnees[1] & 255) != 216) {
                throw invalide("Photo JPEG invalide");
            }
            try (var flux = new javax.imageio.stream.MemoryCacheImageInputStream(new ByteArrayInputStream(donnees))) {
                var lecteurs = ImageIO.getImageReadersByFormatName("JPEG");
                var lecteur = lecteurs.next();
                try {
                    lecteur.setInput(flux);
                    if (lecteur.getWidth(0) > 2048 || lecteur.getHeight(0) > 2048 || lecteur.read(0) == null) {
                        throw invalide("Photo JPEG invalide ou supérieure à 2 048 pixels par côté");
                    }
                } finally {
                    lecteur.dispose();
                }
            }
            return donnees;
        } catch (IllegalArgumentException | IOException exception) {
            throw invalide("Photo JPEG invalide");
        }
    }

    private Colonne colonne(Tableau tableau, UUID id) {
        return tableau.colonnes().stream().filter(colonne -> colonne.id().equals(id)).findFirst()
                .orElseThrow(() -> introuvable("Colonne"));
    }

    private Type type(Tableau tableau, UUID id) {
        return tableau.types().stream().filter(type -> type.id().equals(id)).findFirst()
                .orElseThrow(() -> introuvable("Type de tâche"));
    }

    private Tache tache(Tableau tableau, UUID id) {
        return tableau.taches().stream().filter(tache -> tache.id().equals(id)).findFirst()
                .orElseThrow(() -> introuvable("Tâche"));
    }

    private void exiger(Role role, Role minimum) {
        if (!role.permet(minimum)) {
            throw erreur(HttpStatus.FORBIDDEN, "Vous n’avez pas les droits pour cette action");
        }
    }

    private void verifierVersion(Tache tache, int version) {
        if (version != tache.version()) {
            throw conflit("Cette tâche a changé depuis son ouverture. Rechargez le tableau.");
        }
    }

    private void verifierRevision(Acces acces, long revision) {
        if (revision != (acces.entite() == null ? 0 : acces.entite().getRevision())) {
            throw conflit("Le tableau a changé. Rechargez-le avant de réessayer.");
        }
    }

    private String texte(String saisie, int maximum, boolean requis) {
        String valeur = Objects.toString(saisie, "").strip();
        if ((requis && valeur.isEmpty()) || valeur.length() > maximum) {
            throw invalide(requis ? "Le texte doit contenir entre 1 et " + maximum + " caractères"
                    : "Le texte doit contenir au plus " + maximum + " caractères");
        }
        return valeur;
    }

    private void verifierLimite(int taille, int limite, String message) {
        if (taille >= limite) {
            throw conflit(message);
        }
    }

    private ResponseStatusException introuvable(String ressource) {
        return erreur(HttpStatus.NOT_FOUND, ressource + " introuvable");
    }

    private ResponseStatusException invalide(String message) {
        return erreur(HttpStatus.BAD_REQUEST, message);
    }

    private ResponseStatusException conflit(String message) {
        return erreur(HttpStatus.CONFLICT, message);
    }

    private ResponseStatusException erreur(HttpStatus statut, String message) {
        return new ResponseStatusException(statut, message);
    }
}

package com.wild.corp.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public final class Kanban {
    private Kanban() {}

    public enum Role {
        LECTEUR, CONTRIBUTEUR, GESTIONNAIRE;

        public boolean permet(Role minimum) {
            return compareTo(minimum) >= 0;
        }
    }

    public record Colonne(UUID id, String nom, String couleur, boolean finale) {}
    public record Type(UUID id, String nom) {}
    public record Personne(Integer id, String nom) {}
    public record Commentaire(UUID id, String auteur, String texte, Instant date) {}
    public record PieceJointe(UUID id, String nom, String type) {}
    public record ContenuPieceJointe(PieceJointe pieceJointe, byte[] donnees) {}
    public record TacheCreee(UUID id, Vue vue) {}

    @JsonIgnoreProperties("priorite")
    public record Tache(UUID id, UUID colonne, String titre, String description,
                        UUID type, Integer responsable, Integer createur, LocalDate echeance,
                        int version, List<UUID> photos, int nombreCommentaires, List<PieceJointe> piecesJointes) {
        public Tache {
            piecesJointes = piecesJointes == null ? List.of() : piecesJointes;
        }

        Tache deplacer(UUID destination) {
            return new Tache(id, destination, titre, description, type, responsable,
                    createur, echeance, version + 1, photos, nombreCommentaires, piecesJointes);
        }

        Tache avecContributions(List<UUID> images, int commentaires, List<PieceJointe> fichiers) {
            return new Tache(id, colonne, titre, description, type, responsable,
                    createur, echeance, version + 1, images, commentaires, fichiers);
        }
    }

    @JsonIgnoreProperties({"nom", "lectureSeule", "membres"})
    public record Tableau(String description, UUID colonneInitiale, List<Colonne> colonnes,
                          List<Type> types, List<Tache> taches, Set<Integer> contributeurs) {
        public Tableau {
            contributeurs = contributeurs == null ? Set.of() : Set.copyOf(contributeurs);
        }

        static Tableau initial() {
            Colonne aFaire = new Colonne(UUID.randomUUID(), "À faire", "#64748b", false);
            return new Tableau("", aFaire.id(), new ArrayList<>(List.of(
                    aFaire,
                    new Colonne(UUID.randomUUID(), "En cours", "#2563eb", false),
                    new Colonne(UUID.randomUUID(), "Terminé", "#15803d", true)
            )), new ArrayList<>(), new ArrayList<>(), Set.of());
        }
    }

    public record Vue(boolean actif, boolean administrationEvenement, Role role, long revision,
                      String description, UUID colonneInitiale, List<Colonne> colonnes,
                      List<Type> types, List<Tache> taches, List<Personne> personnes,
                      List<Personne> assignables, List<Personne> benevoles, int progression) {}

    public record Reglages(boolean actif, String description, UUID colonneInitiale, long revision) {}
    public record SelectionContributeurs(List<Integer> ids, long revision) {}
    public record Ordre(List<UUID> ids, long revision) {}
    public record SaisieColonne(String nom, String couleur, boolean finale, long revision) {}
    public record SaisieType(String nom, long revision) {}
    @JsonIgnoreProperties("priorite")
    public record SaisieTache(String titre, String description, UUID type,
                             Integer responsable, LocalDate echeance, int version,
                             List<String> photos, List<UUID> retirerPhotos, List<UUID> retirerPiecesJointes) {}
    public record Deplacement(UUID colonne, int position, int version, long revision) {}
    public record SaisieCommentaire(String texte) {}
    public record AjoutPhotos(List<String> photos) {}
}

package com.wild.corp.service;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class Sondage {
    private Sondage() {}

    public enum TypeQuestion { CHOIX_UNIQUE, CHOIX_MULTIPLES, REPONSE_LIBRE }
    public enum Participation { IDENTIFICATION, A_REPONDRE, REPONDU }

    public record Question(@NotBlank @Size(max = 300) String libelle, @NotNull TypeQuestion type,
                           boolean obligatoire, @NotNull @Size(max = 30) List<@NotBlank @Size(max = 200) String> choix) {}

    public record Questionnaire(@NotNull @Size(max = 160) String titre, @NotNull @Size(max = 2000) String description,
                                @NotNull @Size(max = 50) List<@NotNull @Valid Question> questions) {}

    public record Reglages(@Positive Integer version, boolean actifInitial, boolean actif,
                           @NotNull @Valid Questionnaire questionnaire) {}

    public record Vue(int version, Questionnaire questionnaire, Participation participation) {}
    public record Edition(int version, String titre, Instant creation) {}
    public record Configuration(Integer version, boolean actif, Questionnaire questionnaire, List<Edition> editions) {}
    public record Identification(@NotBlank @Email @Size(max = 255) String email) {}

    public record Reponse(@NotNull @Size(max = 30) List<@NotNull @PositiveOrZero Integer> choix,
                          @NotNull @Size(max = 4000) String texte) {}

    public record SaisieReponses(@NotBlank @Email @Size(max = 255) String email, @NotNull @Positive Integer version,
                                 @NotNull @Size(max = 50) List<@NotNull @Valid Reponse> reponses) {}

    public record ResultatQuestion(Question question, List<Integer> nombresParChoix, List<String> textes) {}
    public record Resultats(int participations, List<ResultatQuestion> questions) {}
}

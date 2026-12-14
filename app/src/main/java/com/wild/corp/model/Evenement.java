package com.wild.corp.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.Date;
import java.util.List;
import java.util.Set;

@Entity
@Data
@NoArgsConstructor
@Table(name = "EVENEMENT")
@JsonIgnoreProperties(ignoreUnknown = true)
public class Evenement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    private String contact;

    private String contactTel;

    private String contactEmail;

    private String eventName;

    private LocalDate dateEvenement;

    @Column(columnDefinition = "TEXT")
    private String adresse;

    @Column(columnDefinition = "TEXT")
    private String indicationsDebut;

    @Column(columnDefinition = "TEXT")
    private String indicationsFin;

    private Date startDate;

    private Date endDate;

    private String sitepersourl;

    private boolean afficherMessageAccueil;

    @Column(columnDefinition = "TEXT")
    private String messageAccueil;

    private boolean afficherMessagePlanning;

    @Column(columnDefinition = "TEXT")
    private String messagePlanning;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(nullable = false, updatable = false, columnDefinition = "boolean default false")
    private boolean planningMasque;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(updatable = false, columnDefinition = "TEXT")
    private String messagePlanningMasque;

    private boolean afficherMessageInfo;

    @Column(columnDefinition = "TEXT")
    private String messageInfo;

    private boolean afficherBenevoles;

    private Boolean basique;

    private Boolean needtel;

    private Boolean recapitulatifQuotidien = false;

    private boolean lock;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(nullable = false, updatable = false, columnDefinition = "boolean default false")
    private boolean kanbanActif;

    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    @Column(nullable = false, updatable = false, columnDefinition = "boolean default false")
    private boolean sondageActif;

    private String couleurFond;

    private String couleurBandeau;

    private String couleurText;

    private String couleurTitre;

    private String couleurTexteTitre;

    private String couleurCard;

    private String couleurBloc;

    private String titleFont;

    private String pageTitleFont;

    private String bodyFont;

    @JsonIgnore
    @OneToMany(mappedBy="evenement", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Benevole> benevoles;

    @JsonIgnore
    @OneToMany(mappedBy="evenement" , cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Creneau> creneaus;

    @JsonIgnore
    @OneToMany(mappedBy="evenement" , cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Stand> stands;

    @JsonIgnore
    @OneToMany(mappedBy = "evenement", cascade = CascadeType.ALL, orphanRemoval = true)
    @lombok.ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<MouvementBenevole> mouvements;

    /**
     * Administrateurs autorisés à gérer cet événement.
     * La table de jointure est définie côté {@link Administrateur}.
     */
    @JsonIgnore
    @ManyToMany(mappedBy = "evenements")
    private Set<Administrateur> administrateurs;


}

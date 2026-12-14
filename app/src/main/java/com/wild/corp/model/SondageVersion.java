package com.wild.corp.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SondageVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Evenement evenement;

    @Column(nullable = false, columnDefinition = "text")
    private String questionnaire;

    @Column(nullable = false)
    private Instant creation;

    public SondageVersion(Evenement evenement, String questionnaire) {
        this.evenement = evenement;
        this.questionnaire = questionnaire;
        this.creation = Instant.now();
    }
}

package com.wild.corp.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"version_id", "benevole_id"}))
public class SondageParticipation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private SondageVersion version;

    @Column(name = "benevole_id", nullable = false)
    private Integer benevoleId;

    @Column(nullable = false, columnDefinition = "text")
    private String reponses;

    public SondageParticipation(SondageVersion version, Integer benevoleId, String reponses) {
        this.version = version;
        this.benevoleId = benevoleId;
        this.reponses = reponses;
    }
}

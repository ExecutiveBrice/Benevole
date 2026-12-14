package com.wild.corp.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(indexes = @Index(name = "idx_kanban_commentaire_tache", columnList = "tableau_id, tache, publie_le"))
@Getter
@Setter
@NoArgsConstructor
public class KanbanCommentaire {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tableau_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private KanbanTableau tableau;

    @Column(nullable = false)
    private UUID tache;

    @Column(nullable = false)
    private String auteur;

    @Column(nullable = false, length = 3000)
    private String texte;

    @Column(name = "publie_le", nullable = false)
    private Instant date;
}

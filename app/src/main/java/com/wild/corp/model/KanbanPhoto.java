package com.wild.corp.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.util.UUID;

@Entity
@Table(indexes = @Index(name = "idx_kanban_photo_tache", columnList = "tableau_id, tache"))
@Getter
@Setter
@NoArgsConstructor
public class KanbanPhoto {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tableau_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private KanbanTableau tableau;

    @Column(nullable = false)
    private UUID tache;

    @Column(nullable = false, length = 1_000_000)
    private byte[] image;
}

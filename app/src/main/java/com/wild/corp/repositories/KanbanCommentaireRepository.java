package com.wild.corp.repositories;

import com.wild.corp.model.KanbanCommentaire;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface KanbanCommentaireRepository extends JpaRepository<KanbanCommentaire, UUID> {
    List<KanbanCommentaire> findByTableauIdAndTacheOrderByDateAscIdAsc(Integer tableau, UUID tache);
    void deleteByTableauIdAndTache(Integer tableau, UUID tache);
}

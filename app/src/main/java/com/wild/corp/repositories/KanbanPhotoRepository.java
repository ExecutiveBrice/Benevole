package com.wild.corp.repositories;

import com.wild.corp.model.KanbanPhoto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface KanbanPhotoRepository extends JpaRepository<KanbanPhoto, UUID> {
    Optional<KanbanPhoto> findByTableauIdAndTacheAndId(Integer tableauId, UUID tache, UUID id);
    void deleteByTableauIdAndTacheAndIdIn(Integer tableauId, UUID tache, List<UUID> ids);
    void deleteByTableauIdAndTache(Integer tableauId, UUID tache);
}

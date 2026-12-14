package com.wild.corp.repositories;

import com.wild.corp.model.KanbanTableau;
import org.springframework.data.jpa.repository.JpaRepository;

public interface KanbanTableauRepository extends JpaRepository<KanbanTableau, Integer> {
}

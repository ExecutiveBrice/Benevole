package com.wild.corp.repositories;

import com.wild.corp.model.SondageParticipation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SondageParticipationRepository extends JpaRepository<SondageParticipation, Long> {
    boolean existsByVersionId(int version);
    boolean existsByVersionIdAndBenevoleId(int version, int benevole);
    List<SondageParticipation> findByVersionIdOrderByIdAsc(int version);
}

package com.wild.corp.repositories;

import com.wild.corp.model.SondageVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SondageVersionRepository extends JpaRepository<SondageVersion, Integer> {
    Optional<SondageVersion> findFirstByEvenementIdOrderByIdDesc(int evenement);
    Optional<SondageVersion> findByIdAndEvenementId(int version, int evenement);
    List<SondageVersion> findByEvenementIdOrderByIdDesc(int evenement);
}

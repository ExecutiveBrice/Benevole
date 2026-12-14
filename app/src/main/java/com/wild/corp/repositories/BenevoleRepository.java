package com.wild.corp.repositories;

import com.wild.corp.model.Benevole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface BenevoleRepository extends JpaRepository<Benevole, Integer> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Benevole b WHERE b.id = :id")
    Optional<Benevole> findByIdForUpdate(@Param("id") Integer id);

    Benevole findByEmailAndEvenementId(String email, Integer evenementId);

    Benevole findFirstByEmailIgnoreCaseAndEvenementIdOrderByIdAsc(String email, Integer evenementId);

    List<Benevole> findByEvenementId(Integer evenementId);

    List<Benevole> findAll();
}

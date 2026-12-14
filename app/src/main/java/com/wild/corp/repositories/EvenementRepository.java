package com.wild.corp.repositories;



import com.wild.corp.model.Evenement;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface EvenementRepository extends JpaRepository<Evenement, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Evenement e where e.id = :id")
    Optional<Evenement> findForUpdate(@Param("id") Integer id);

    @Modifying
    @Query("update Evenement e set e.kanbanActif = :actif where e.id = :id")
    void updateKanbanActif(@Param("id") int id, @Param("actif") boolean actif);

    @Modifying
    @Query("update Evenement e set e.sondageActif = :actif where e.id = :id")
    void updateSondageActif(@Param("id") int id, @Param("actif") boolean actif);

    @Modifying
    @Query("""
        update Evenement e
        set e.planningMasque = coalesce(:masque, e.planningMasque),
            e.messagePlanningMasque = coalesce(:message, e.messagePlanningMasque)
        where e.id = :id
        """)
    int updateParametresPlanning(@Param("id") int id, @Param("masque") Boolean masque, @Param("message") String message);


    List<Evenement> findAllById(Integer evenementId);

    void deleteById(Integer evenementId);

/*
    @Query("SELECT c FROM Child c WHERE c.name = :name AND c.firstName = :firstName")
    Evenement findByNameAndFirstname(@Param("name") String name, @Param("firstName") String firstName);
*/

    List<Evenement> findAll();
}

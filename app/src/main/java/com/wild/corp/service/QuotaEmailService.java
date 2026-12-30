package com.wild.corp.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.ZoneId;

@Service
public class QuotaEmailService {
    private static final ZoneId PARIS = ZoneId.of("Europe/Paris");
    private static final String LIRE = """
            SELECT maximum, utilises, jour FROM email_quota WHERE id = 1
            """;

    private final JdbcTemplate jdbc;

    public QuotaEmailService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public record Etat(Integer maximum, Long restants) {}

    record Reservation(LocalDate jour, int nombre) {}

    public static class QuotaDepasse extends ResponseStatusException {
        QuotaDepasse(long restants, int demandes) {
            super(HttpStatus.TOO_MANY_REQUESTS,
                    "Quota quotidien insuffisant : %d e-mail(s) disponible(s) pour %d demandé(s)."
                            .formatted(restants, demandes));
        }
    }

    private record Compteur(Integer maximum, long utilises, LocalDate jour) {
        Etat etat() {
            Long restants = maximum == null ? null : Math.max(0L, maximum - utilises);
            return new Etat(maximum, restants);
        }

        Compteur nouveauJour(LocalDate nouveauJour) {
            return new Compteur(maximum, 0, nouveauJour);
        }
    }

    public Etat consulter() {
        Compteur compteur = lire(LIRE);
        LocalDate aujourdHui = LocalDate.now(PARIS);
        return (compteur.jour().isBefore(aujourdHui) ? compteur.nouveauJour(aujourdHui) : compteur).etat();
    }

    @Transactional
    public Etat configurer(int maximum) {
        Compteur compteur = verrouiller();
        jdbc.update("UPDATE email_quota SET maximum = ? WHERE id = 1", maximum);
        return new Compteur(maximum, compteur.utilises(), compteur.jour()).etat();
    }

    // La réservation est confirmée avant l'appel à Brevo, sans garder le verrou pendant l'envoi.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Reservation reserver(int nombre) {
        Compteur compteur = verrouiller();
        Long restants = compteur.etat().restants();
        if (restants != null && nombre > restants) {
            throw new QuotaDepasse(restants, nombre);
        }
        jdbc.update("UPDATE email_quota SET utilises = utilises + ? WHERE id = 1", nombre);
        return new Reservation(compteur.jour(), nombre);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void liberer(Reservation reservation, int acceptes) {
        int nonEnvoyes = reservation.nombre() - acceptes;
        if (nonEnvoyes > 0) {
            jdbc.update("UPDATE email_quota SET utilises = utilises - ? WHERE id = 1 AND jour = ?",
                    nonEnvoyes, reservation.jour());
        }
    }

    private Compteur verrouiller() {
        Compteur compteur = lire(LIRE + " FOR UPDATE");
        LocalDate aujourdHui = LocalDate.now(PARIS);
        if (compteur.jour().isBefore(aujourdHui)) {
            jdbc.update("UPDATE email_quota SET utilises = 0, jour = ? WHERE id = 1", aujourdHui);
            return compteur.nouveauJour(aujourdHui);
        }
        return compteur;
    }

    private Compteur lire(String requete) {
        return jdbc.queryForObject(requete, (ligne, numero) -> new Compteur(
                ligne.getObject("maximum", Integer.class),
                ligne.getLong("utilises"),
                ligne.getObject("jour", LocalDate.class)));
    }
}

package com.wild.corp.service;

import liquibase.integration.spring.SpringLiquibase;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

class QuotaEmailServiceTest {
    @EnableTransactionManagement(proxyTargetClass = true)
    static class Transactions {}

    @Test
    void lesReservationsConcurrentesRespectentLePlafondEtLeRenouvellement() throws Exception {
        var db = new EmbeddedDatabaseBuilder().setType(EmbeddedDatabaseType.H2)
                .setName("quotaConcurrent;MODE=PostgreSQL").build();
        try (var contexte = new AnnotationConfigApplicationContext()) {
            var jdbc = new JdbcTemplate(db);
            jdbc.execute("""
                    CREATE TABLE email_quota (
                        id INTEGER PRIMARY KEY,
                        maximum INTEGER,
                        date_remise_a_zero DATE,
                        utilises BIGINT NOT NULL DEFAULT 0,
                        periode BIGINT NOT NULL DEFAULT 0
                    )
                    """);
            jdbc.update("INSERT INTO email_quota (id, maximum, date_remise_a_zero, utilises) VALUES (1, 6, ?, 1)",
                    LocalDate.of(2000, 1, 1));
            var migration = new SpringLiquibase();
            migration.setDataSource(db);
            migration.setChangeLog("classpath:db/changelog/db.changelog-master.xml");
            migration.afterPropertiesSet();
            contexte.register(Transactions.class);
            contexte.registerBean(QuotaEmailService.class, () -> new QuotaEmailService(jdbc));
            contexte.registerBean(DataSourceTransactionManager.class, () -> new DataSourceTransactionManager(db));
            contexte.refresh();
            var service = contexte.getBean(QuotaEmailService.class);
            var aujourdHui = LocalDate.now(ZoneId.of("Europe/Paris"));
            assertEquals(new QuotaEmailService.Etat(6, 5L), service.consulter());

            var depart = new CountDownLatch(1);
            try (var threads = Executors.newFixedThreadPool(2)) {
                var premier = threads.submit(() -> reserver(service, depart));
                var second = threads.submit(() -> reserver(service, depart));
                depart.countDown();
                var reservation1 = premier.get(5, TimeUnit.SECONDS);
                var reservation2 = second.get(5, TimeUnit.SECONDS);
                assertTrue((reservation1 == null) ^ (reservation2 == null));
                var reservation = reservation1 == null ? reservation2 : reservation1;
                assertEquals(2L, service.consulter().restants());
                service.liberer(reservation, 2);
                assertEquals(3L, service.consulter().restants());
            }

            assertEquals(0L, service.configurer(3).restants());
            LocalDate veille = aujourdHui.minusDays(1);
            jdbc.update("UPDATE email_quota SET jour = ? WHERE id = 1", veille);
            var ancienneReservation = new QuotaEmailService.Reservation(veille, 3);
            assertEquals(3L, service.consulter().restants());
            service.reserver(1);
            service.liberer(ancienneReservation, 0);
            migration.afterPropertiesSet();
            assertEquals(2L, service.consulter().restants());
        } finally {
            db.shutdown();
        }
    }

    private QuotaEmailService.Reservation reserver(QuotaEmailService service, CountDownLatch depart)
            throws InterruptedException {
        depart.await();
        try {
            return service.reserver(3);
        } catch (QuotaEmailService.QuotaDepasse e) {
            return null;
        }
    }
}

package com.wild.corp.controller;


import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.wild.corp.model.Ressources.EmailRessource;
import com.wild.corp.service.AdministrateurService;
import com.wild.corp.service.EmailService;
import com.wild.corp.service.EmailService.EnvoiGestion;
import com.wild.corp.service.QuotaEmailService;
import com.wild.corp.service.QuotaEmailService.Etat;
import com.wild.corp.service.QuotaEmailService.QuotaDepasse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@CrossOrigin(origins = "*", maxAge = 3600)
@RequestMapping("/email")
@RequiredArgsConstructor
public class MailController {

    private final EmailService emailService;
    private final QuotaEmailService quotaEmailService;
    private final AdministrateurService administrateurService;

    @JsonIgnoreProperties("dateRemiseAZero")
    public record ParametrageQuota(@NotNull @PositiveOrZero Integer maximum) {}

    @GetMapping("/quota")
    public Etat quota() {
        return quotaEmailService.consulter();
    }

    @PutMapping("/quota")
    public Etat configurerQuota(Authentication authentication, @Valid @RequestBody ParametrageQuota parametrage) {
        administrateurService.verifierAccesGlobal(authentication.getName());
        return quotaEmailService.configurer(parametrage.maximum());
    }

    @PostMapping("/")
    public ResponseEntity<EnvoiGestion> send(@Valid @RequestBody EmailRessource email) {
        EnvoiGestion resultat = emailService.sendGestionMessage(email);
        HttpStatus statut = resultat.acceptes() > 0 ? HttpStatus.OK : HttpStatus.BAD_GATEWAY;
        return ResponseEntity.status(statut).body(resultat);
    }
    @ExceptionHandler(QuotaDepasse.class)
    public ResponseEntity<ProblemDetail> quotaDepasse(QuotaDepasse exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(exception.getBody());
    }
}

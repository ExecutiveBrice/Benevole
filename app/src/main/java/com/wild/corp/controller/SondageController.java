package com.wild.corp.controller;

import com.wild.corp.service.SondageService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import static com.wild.corp.service.Sondage.*;

@RestController
@RequestMapping("/sondages/{evenement}")
@CrossOrigin(origins = "*", maxAge = 3600)
public class SondageController {
    private final SondageService sondages;

    public SondageController(SondageService sondages) {
        this.sondages = sondages;
    }

    @GetMapping
    public ResponseEntity<Vue> lire(@PathVariable int evenement) {
        return prive(sondages.lire(evenement, null));
    }

    @PostMapping("/participation")
    public ResponseEntity<Vue> participation(@PathVariable int evenement, @Valid @RequestBody Identification demande) {
        return prive(sondages.lire(evenement, demande.email()));
    }

    @PutMapping("/reponse")
    public ResponseEntity<Void> repondre(@PathVariable int evenement, @Valid @RequestBody SaisieReponses reponses) {
        sondages.repondre(evenement, reponses);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/configuration")
    public ResponseEntity<Configuration> configuration(@PathVariable int evenement, Authentication auth) {
        return prive(sondages.lireConfiguration(evenement, auth.getName()));
    }

    @PutMapping("/configuration")
    public ResponseEntity<Configuration> configurer(@PathVariable int evenement, Authentication auth,
                                                    @Valid @RequestBody Reglages reglages) {
        return prive(sondages.configurer(evenement, auth.getName(), reglages));
    }

    @GetMapping("/resultats/{version}")
    public ResponseEntity<Resultats> resultats(@PathVariable int evenement, @PathVariable int version, Authentication auth) {
        return prive(sondages.resultats(evenement, version, auth.getName()));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> erreur(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).cacheControl(CacheControl.noStore()).body(exception.getBody());
    }

    private static <T> ResponseEntity<T> prive(T contenu) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(contenu);
    }
}

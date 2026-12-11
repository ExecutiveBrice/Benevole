package com.wild.corp.controller;


import com.wild.corp.model.Ressources.EmailRessource;
import com.wild.corp.service.EmailService;
import com.wild.corp.service.EmailService.EnvoiGestion;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@CrossOrigin(origins = "*", maxAge = 3600)
@RequestMapping("/email")
public class MailController {

    @Autowired
    private EmailService emailService;

    @PostMapping("/")
    public ResponseEntity<EnvoiGestion> send(@Valid @RequestBody EmailRessource email) {
        EnvoiGestion resultat = emailService.sendGestionMessage(email);
        HttpStatus statut = resultat.acceptes() > 0 ? HttpStatus.OK : HttpStatus.BAD_GATEWAY;
        return ResponseEntity.status(statut).body(resultat);
    }



}

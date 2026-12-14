package com.wild.corp.controller;

import com.wild.corp.service.KanbanService;
import com.wild.corp.service.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static com.wild.corp.service.Kanban.*;

@RestController
@RequestMapping("/kanban/{evenement}")
@CrossOrigin(origins = "*", exposedHeaders = HttpHeaders.LOCATION, maxAge = 3600)
public class KanbanController {
    private final KanbanService kanban;
    private final JwtService jwt;

    public KanbanController(KanbanService kanban, JwtService jwt) {
        this.kanban = kanban;
        this.jwt = jwt;
    }

    public record IdentificationBenevole(String email) {}

    @PostMapping("/session")
    public ResponseEntity<JwtService.JwtToken> session(@PathVariable int evenement, @RequestBody IdentificationBenevole demande) {
        return kanban.contributeurParEmail(evenement, demande.email())
                .map(benevole -> prive(jwt.createKanbanSession(evenement, benevole)))
                .orElseGet(() -> ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build());
    }

    @GetMapping
    public ResponseEntity<Vue> lire(@PathVariable int evenement, Authentication auth) {
        return prive(kanban.lire(evenement, nom(auth), false));
    }

    @GetMapping("/configuration")
    public ResponseEntity<Vue> config(@PathVariable int evenement, Authentication auth) {
        return prive(kanban.lire(evenement, nom(auth), true));
    }

    @PutMapping("/configuration")
    public ResponseEntity<Vue> config(@PathVariable int evenement, Authentication auth, @RequestBody Reglages saisie) {
        return prive(kanban.regler(evenement, nom(auth), saisie));
    }

    @PutMapping("/contributeurs")
    public ResponseEntity<Vue> choisirContributeurs(@PathVariable int evenement, Authentication auth,
                                                    @RequestBody SelectionContributeurs saisie) {
        return prive(kanban.choisirContributeurs(evenement, nom(auth), saisie));
    }

    @PostMapping("/colonnes")
    public ResponseEntity<Vue> creerColonne(@PathVariable int evenement, Authentication auth, @RequestBody SaisieColonne saisie) {
        return prive(kanban.enregistrerColonne(evenement, nom(auth), null, saisie));
    }

    @PutMapping("/colonnes/{colonne}")
    public ResponseEntity<Vue> modifierColonne(@PathVariable int evenement, @PathVariable UUID colonne,
                                               Authentication auth, @RequestBody SaisieColonne saisie) {
        return prive(kanban.enregistrerColonne(evenement, nom(auth), colonne, saisie));
    }

    @DeleteMapping("/colonnes/{colonne}")
    public ResponseEntity<Vue> supprimerColonne(@PathVariable int evenement, @PathVariable UUID colonne,
                                                Authentication auth, @RequestParam long revision) {
        return prive(kanban.supprimerColonne(evenement, nom(auth), colonne, revision));
    }

    @PatchMapping("/colonnes/ordre")
    public ResponseEntity<Vue> ordonner(@PathVariable int evenement, Authentication auth, @RequestBody Ordre saisie) {
        return prive(kanban.ordonnerColonnes(evenement, nom(auth), saisie));
    }

    @PostMapping("/types")
    public ResponseEntity<Vue> creerType(@PathVariable int evenement, Authentication auth, @RequestBody SaisieType saisie) {
        return prive(kanban.enregistrerType(evenement, nom(auth), null, saisie));
    }

    @PutMapping("/types/{type}")
    public ResponseEntity<Vue> modifierType(@PathVariable int evenement, @PathVariable UUID type,
                                            Authentication auth, @RequestBody SaisieType saisie) {
        return prive(kanban.enregistrerType(evenement, nom(auth), type, saisie));
    }

    @DeleteMapping("/types/{type}")
    public ResponseEntity<Vue> supprimerType(@PathVariable int evenement, @PathVariable UUID type,
                                             Authentication auth, @RequestParam long revision) {
        return prive(kanban.supprimerType(evenement, nom(auth), type, revision));
    }

    @PostMapping("/taches")
    public ResponseEntity<Vue> creerTache(@PathVariable int evenement, Authentication auth,
                                          @RequestBody SaisieTache saisie) {
        TacheCreee creee = kanban.creerTache(evenement, nom(auth), saisie);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .location(URI.create("/kanban/" + evenement + "/taches/" + creee.id())).body(creee.vue());
    }

    @PutMapping("/taches/{tache}")
    public ResponseEntity<Vue> modifierTache(@PathVariable int evenement, @PathVariable UUID tache,
                                             Authentication auth, @RequestBody SaisieTache saisie) {
        return prive(kanban.enregistrerTache(evenement, nom(auth), tache, saisie));
    }

    @PatchMapping("/taches/{tache}/position")
    public ResponseEntity<Vue> deplacerTache(@PathVariable int evenement, @PathVariable UUID tache,
                                             Authentication auth, @RequestBody Deplacement saisie) {
        return prive(kanban.deplacerTache(evenement, nom(auth), tache, saisie));
    }

    @DeleteMapping("/taches/{tache}")
    public ResponseEntity<Vue> supprimerTache(@PathVariable int evenement, @PathVariable UUID tache,
                                              Authentication auth, @RequestParam int version) {
        return prive(kanban.supprimerTache(evenement, nom(auth), tache, version));
    }

    @GetMapping("/taches/{tache}/commentaires")
    public ResponseEntity<List<Commentaire>> commentaires(@PathVariable int evenement, @PathVariable UUID tache,
                                                          Authentication auth) {
        return prive(kanban.commentaires(evenement, nom(auth), tache));
    }

    @PostMapping("/taches/{tache}/commentaires")
    public ResponseEntity<Vue> commenter(@PathVariable int evenement, @PathVariable UUID tache,
                                         Authentication auth, @RequestBody SaisieCommentaire saisie) {
        return prive(kanban.commenter(evenement, nom(auth), tache, saisie));
    }

    @PostMapping("/taches/{tache}/photos")
    public ResponseEntity<Vue> ajouterPhotos(@PathVariable int evenement, @PathVariable UUID tache,
                                             Authentication auth, @RequestBody AjoutPhotos saisie) {
        return prive(kanban.ajouterPhotos(evenement, nom(auth), tache, saisie));
    }

    @GetMapping("/taches/{tache}/photos/{photo}")
    public ResponseEntity<byte[]> photo(@PathVariable int evenement, @PathVariable UUID tache,
                                         @PathVariable UUID photo, Authentication auth) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.IMAGE_JPEG)
                .header("X-Content-Type-Options", "nosniff").body(kanban.lirePhoto(evenement, nom(auth), tache, photo));
    }

    @PostMapping(path = "/taches/{tache}/pieces-jointes", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE)
    public ResponseEntity<Vue> ajouterPieceJointe(@PathVariable int evenement, @PathVariable UUID tache,
                                                  @RequestParam String nom, Authentication auth,
                                                  HttpServletRequest requete) throws IOException {
        return prive(kanban.ajouterPieceJointe(evenement, nom(auth), tache, nom, requete.getInputStream()));
    }

    @GetMapping("/taches/{tache}/pieces-jointes/{fichier}")
    public ResponseEntity<byte[]> pieceJointe(@PathVariable int evenement, @PathVariable UUID tache,
                                               @PathVariable UUID fichier, Authentication auth,
                                               @RequestParam(defaultValue = "false") boolean apercu) {
        ContenuPieceJointe contenu = kanban.lirePieceJointe(evenement, nom(auth), tache, fichier);
        PieceJointe piece = contenu.pieceJointe();
        var reponse = ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff");
        if (apercu && piece.type() != null) {
            reponse.contentType(MediaType.parseMediaType(piece.type()));
        } else {
            reponse.contentType(MediaType.APPLICATION_OCTET_STREAM);
            reponse.header(HttpHeaders.CONTENT_DISPOSITION,
                    ContentDisposition.attachment().filename(piece.nom(), StandardCharsets.UTF_8).build().toString());
        }
        return reponse.body(contenu.donnees());
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> erreur(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).cacheControl(CacheControl.noStore()).body(exception.getBody());
    }

    private static <T> ResponseEntity<T> prive(T contenu) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(contenu);
    }

    private String nom(Authentication auth) {
        if (auth == null) return null;
        return auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_KANBAN_BENEVOLE"))
                ? "kanban:" + auth.getName() : auth.getName();
    }
}

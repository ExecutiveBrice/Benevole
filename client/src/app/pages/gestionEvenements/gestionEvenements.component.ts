import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { DemandeCreationEvenement, Evenement } from '../../models';
import {
  AdministrateurConnecte,
  AdministrateurCreation,
  AdministrateurMiseAJour,
  AdministrateurService,
  AuthService,
  DemandeCreationEvenementService,
  EvenementService,
  MailService,
  QuotaMail,
  ToastService
} from '../../services';
import { ModalAccessGestionComponent } from '../../components/modalAccessGestion/modalAccessGestion.component';
import { QuotaEmailComponent } from '../../components/quotaEmail/quotaEmail.component';
import { BootstrapModalService } from '../../services/bootstrap-modal.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-gestionEvenements',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  templateUrl: './gestionEvenements.component.html',
  styleUrls: ['./gestionEvenements.component.scss'],
  imports: [DatePipe, FormsModule, QuotaEmailComponent],
  providers: [EvenementService],
})
export class GestionEvenementsComponent implements OnInit {
  authorize = false;
  superadmin = false;
  verificationEnCours = false;
  connexionDialogOpen = false;
  evenements: Evenement[] = [];
  demandesCreation: DemandeCreationEvenement[] = [];
  demandeEnValidation?: number;
  administrateurs: AdministrateurConnecte[] = [];
  nomNouvelEvenement = '';
  afficherAdministrateurs = false;
  ajouterAdministrateur = false;
  administrateurEnEdition?: AdministrateurConnecte;
  motDePasseEdition = '';
  nouvelAdministrateur: AdministrateurCreation = this.creerNouvelAdministrateur();
  quotaMail: QuotaMail | null | undefined = null;
  maximumMails: number | null = null;
  enregistrementQuota = false;
  dialog = inject(BootstrapModalService);
  private readonly mailService = inject(MailService);

  constructor(
    private toastr: ToastService,
    public route: ActivatedRoute,
    public router: Router,
    public evenementService: EvenementService,
    private authService: AuthService,
    private administrateurService: AdministrateurService,
    private demandeCreationService: DemandeCreationEvenementService,
  ) {}

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.verifierSession();
    } else {
      this.authorizeAccess();
    }
  }

  authorizeAccess(): void {
    if (this.authService.isAuthenticated()) {
      this.verifierSession();
      return;
    }
    if (this.connexionDialogOpen) {
      return;
    }

    this.connexionDialogOpen = true;
    this.dialog.open(ModalAccessGestionComponent, {
      hasBackdrop: true,
      disableClose: true,
      backdropClass: 'backdropBackground',
      data: {
        title: 'Accès au paramétrage',
        question: 'Saisissez vos identifiants administrateur :',
      },
    }).afterClosed().subscribe(result => {
      this.connexionDialogOpen = false;
      if (result === true) {
        this.verifierSession();
      } else {
        this.router.navigate(['/']);
      }
    });
  }

  private verifierSession(): void {
    this.authorize = false;
    this.verificationEnCours = true;
    this.administrateurService.moi().subscribe({
      next: administrateur => {
        this.verificationEnCours = false;
        if (!administrateur.enabled || !administrateur.superadmin) {
          this.toastr.error('Le paramétrage global est réservé aux super-administrateurs.', 'Accès refusé');
          this.router.navigate(['/'], { queryParams: { liste: '1' } });
          return;
        }
        this.superadmin = administrateur.superadmin;
        this.authorize = true;
        this.getAllEvenements();
        this.getDemandesCreation();
        this.chargerQuotaMail();
      },
      error: (error: HttpErrorResponse) => {
        this.verificationEnCours = false;
        if (error.status === 401) {
          this.toastr.error('La connexion a expiré.', 'Connexion requise');
          this.authorizeAccess();
        } else {
          this.toastr.error('La vérification de votre connexion a échoué. Veuillez réessayer.', 'Erreur');
        }
      }
    });
  }

  chargerQuotaMail(): void {
    this.quotaMail = null;
    this.mailService.getQuota().subscribe({
      next: quota => this.appliquerQuotaMail(quota),
      error: () => this.quotaMail = undefined,
    });
  }

  enregistrerQuotaMail(): void {
    if (this.enregistrementQuota) return;
    const maximum = this.maximumMails;
    if (maximum === null || !Number.isInteger(maximum) || maximum < 0 || maximum > 2147483647) {
      this.toastr.error('Saisissez un nombre entier valide pour le plafond quotidien.', 'Paramétrage global');
      return;
    }

    this.enregistrementQuota = true;
    this.mailService.configurerQuota(maximum)
      .pipe(finalize(() => this.enregistrementQuota = false))
      .subscribe({
        next: quota => {
          this.appliquerQuotaMail(quota);
          this.toastr.success('Quota e-mail enregistré.', 'Paramétrage global');
        },
        error: (error: HttpErrorResponse) => this.toastr.error(
          error.error?.detail || (error.status === 400
            ? 'Indiquez un plafond quotidien entier et supérieur ou égal à zéro.'
            : 'Impossible d’enregistrer le quota e-mail.'), 'Paramétrage global'),
      });
  }

  private appliquerQuotaMail(quota: QuotaMail): void {
    this.quotaMail = quota;
    this.maximumMails = quota.maximum;
  }

  afficherGestionAdministrateurs(): void {
    this.afficherAdministrateurs = true;
    this.ajouterAdministrateur = false;
    this.administrateurEnEdition = undefined;
    this.getAllAdministrateurs();
  }

  retourTableauDeBord(): void {
    this.afficherAdministrateurs = false;
    this.ajouterAdministrateur = false;
    this.administrateurEnEdition = undefined;
    this.chargerQuotaMail();
  }

  goToGestion(evenement: Evenement): void {
    this.router.navigate([evenement.id + '/gestion/']);
  }

  delete(evenement: Evenement): void {
    this.evenementService.delete(evenement).subscribe({
      next: () => this.getAllEvenements(),
      error: (error: HttpErrorResponse) => this.afficherErreur(error)
    });
  }

  ajouterEvenement(): void {
    const eventName = this.nomNouvelEvenement.trim();
    if (!eventName) {
      this.toastr.error('Saisissez le nom de l’évènement.', 'Informations manquantes');
      return;
    }

    const evenement = new Evenement();
    evenement.eventName = eventName;
    this.evenementService.ajout(evenement).subscribe({
      next: () => {
        this.nomNouvelEvenement = '';
        this.toastr.success('Évènement ajouté.', 'Paramétrage global');
        this.getAllEvenements();
      },
      error: (error: HttpErrorResponse) => this.afficherErreur(error)
    });
  }

  getAllEvenements(): void {
    this.administrateurService.mesEvenements().subscribe({
      next: data => this.evenements = (data ?? []).filter(evenement => evenement.id !== 0),
      error: (error: HttpErrorResponse) => this.afficherErreur(error)
    });
  }

  getDemandesCreation(): void {
    this.demandeCreationService.getAll().subscribe({
      next: demandes => this.demandesCreation = demandes,
      error: (error: HttpErrorResponse) => this.afficherErreur(error)
    });
  }

  validerDemande(demande: DemandeCreationEvenement): void {
    if (this.demandeEnValidation !== undefined) return;
    this.demandeEnValidation = demande.id;
    this.demandeCreationService.valider(demande.id).subscribe({
      next: evenement => {
        this.demandeEnValidation = undefined;
        this.toastr.success(`L’évènement « ${evenement.eventName} » a été créé.`, 'Demande validée');
        this.getAllEvenements();
        this.getDemandesCreation();
      },
      error: (error: HttpErrorResponse) => {
        this.demandeEnValidation = undefined;
        this.afficherErreur(error);
      }
    });
  }

  getAllAdministrateurs(): void {
    this.administrateurService.getAll().subscribe({
      next: administrateurs => this.administrateurs = administrateurs,
      error: (error: HttpErrorResponse) => this.afficherErreur(error)
    });
  }

  ouvrirAjoutAdministrateur(): void {
    this.ajouterAdministrateur = true;
    this.administrateurEnEdition = undefined;
    this.nouvelAdministrateur = this.creerNouvelAdministrateur();
  }

  editerAdministrateur(administrateur: AdministrateurConnecte): void {
    this.ajouterAdministrateur = false;
    this.motDePasseEdition = '';
    this.administrateurEnEdition = { ...administrateur, evenementIds: [...administrateur.evenementIds] };
  }

  enregistrerNouvelAdministrateur(): void {
    if (!this.nouvelAdministrateur.superadmin && this.nouvelAdministrateur.evenementIds.length === 0) {
      this.toastr.error('Sélectionnez au moins un évènement ou accordez le rôle super-administrateur.', 'Informations manquantes');
      return;
    }
    this.administrateurService.creer(this.nouvelAdministrateur).subscribe({
      next: () => {
        this.toastr.success('Administrateur ajouté. Un e-mail lui a été envoyé pour choisir son mot de passe.', 'Paramétrage global');
        this.ajouterAdministrateur = false;
        this.getAllAdministrateurs();
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 429) {
          this.toastr.error('Le quota e-mail est épuisé. L’invitation n’a pas été envoyée.', 'Quota e-mail');
        } else {
          this.afficherErreur(error);
        }
      }
    });
  }

  enregistrerAdministrateur(): void {
    const administrateur = this.administrateurEnEdition;
    if (!administrateur) return;
    if (!administrateur.superadmin && administrateur.evenementIds.length === 0) {
      this.toastr.error('Sélectionnez au moins un évènement ou accordez le rôle super-administrateur.', 'Informations manquantes');
      return;
    }
    const request: AdministrateurMiseAJour = {
      username: administrateur.username,
      password: this.motDePasseEdition || null,
      enabled: administrateur.enabled,
      superadmin: administrateur.superadmin,
      evenementIds: administrateur.evenementIds
    };
    this.administrateurService.mettreAJour(administrateur.id, request).subscribe({
      next: () => {
        this.toastr.success('Administrateur mis à jour.', 'Paramétrage global');
        this.administrateurEnEdition = undefined;
        this.getAllAdministrateurs();
      },
      error: (error: HttpErrorResponse) => this.afficherErreur(error)
    });
  }

  basculerEvenement(evenementId: number, administrateur: AdministrateurCreation | AdministrateurConnecte): void {
    const index = administrateur.evenementIds.indexOf(evenementId);
    if (index === -1) administrateur.evenementIds.push(evenementId);
    else administrateur.evenementIds.splice(index, 1);
  }

  evenementSelectionne(evenementId: number, administrateur: AdministrateurCreation | AdministrateurConnecte): boolean {
    return administrateur.evenementIds.includes(evenementId);
  }

  nomsEvenements(administrateur: AdministrateurConnecte): string {
    return this.evenements.filter(e => administrateur.evenementIds.includes(e.id))
      .map(e => e.eventName).join(', ') || 'Aucun évènement';
  }

  private creerNouvelAdministrateur(): AdministrateurCreation {
    return { username: '', superadmin: false, evenementIds: [] };
  }

  private afficherErreur(error: HttpErrorResponse): void {
    this.toastr.error(error.error?.message || error.error || error.message, 'Erreur');
  }
}

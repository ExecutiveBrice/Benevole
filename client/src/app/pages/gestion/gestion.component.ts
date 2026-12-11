
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { TransmissionService, CroisementService, EvenementService, StandService, MailService, BenevoleService, FileService, ConfigService, AuthService, AdministrateurService } from '../../services';
import { DomSanitizer } from '@angular/platform-browser';
import { Benevole, Email, Evenement, Stand } from '../../models';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { Editor, NgxEditorModule, Toolbar } from 'ngx-editor';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { OrderByPipe } from '../../services/sort.pipe';
import { ToastService } from '../../services';
import { HttpErrorResponse } from '@angular/common/http';
import { LocalStand } from '../../models/local/stand';
import { ModalAccessGestionComponent } from '../../components/modalAccessGestion/modalAccessGestion.component';
import { BootstrapModalService } from '../../services/bootstrap-modal.service';
import { finalize } from 'rxjs';


@Component({
  selector: 'app-gestion',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  imports: [
    NgxEditorModule,
    FormsModule,
    RouterModule,
    ReactiveFormsModule, FormsModule, ],
  providers: [
    EvenementService,
    BenevoleService,
    CroisementService,
    StandService,
    MailService,

    FileService,
    ConfigService
  ],

  templateUrl: './gestion.component.html',
  styleUrls: ['./gestion.component.scss']
})

export class GestionComponent implements OnInit {


  editor: Editor = new Editor();
  toolbar: Toolbar = [
    ['bold', 'italic'],
    ['underline', 'strike'],
    ['blockquote'],
    ['ordered_list', 'bullet_list'],
    ['text_color', 'background_color'],
    ['align_left', 'align_center', 'align_right', 'align_justify'],
    ['horizontal_rule', 'format_clear'],
  ];



  authorize: boolean = false
  connexionDialogOpen = false;
  private ouvrirConnexionDepuisFooter = false;
  rappel!: boolean

  emailStands: LocalStand[] = []
  benevoles: Benevole[] = [];

  sendingProgress = false;

  selectedDeviceObj: any
  evenement?: Evenement;
  idEvenement!: number
  isValidAccessForEvent?: number
  emailInfo: Email = {
    to: [],
    subject: "",
    text: "Bla bla",
    rappel: false
  }



  dialog = inject(BootstrapModalService);
  private administrateurService = inject(AdministrateurService);

  constructor(
    public route: ActivatedRoute,
    private toastr: ToastService,
    public router: Router,
    public evenementService: EvenementService,
    private authService: AuthService,
    public transmissionService: TransmissionService,
    public benevoleService: BenevoleService,
    public croisementService: CroisementService,
    public standService: StandService,
    public configService: ConfigService,
    public mailService: MailService,
    public fileService: FileService,
    public sanitizer: DomSanitizer,
    public formBuilder: FormBuilder) { }


  ngOnInit() {
    this.idEvenement = parseInt(this.route.snapshot.paramMap.get('id')!);
    this.ouvrirConnexionDepuisFooter = this.route.snapshot.queryParamMap.get('connexion') === '1';

    if (this.authService.isAuthenticated()) {
      this.authorize = true;
      this.loadPage();
    } else if (this.ouvrirConnexionDepuisFooter) {
      this.authorizeAccess();
    } else {
      this.retourEvenement();
    }




  }



  loadPage() {
    console.log("loadpage");

    this.getEvenement(this.idEvenement);
    this.getBenevoles();
    this.getAllStands();

  }

  authorizeAccess(): void {
    if (this.connexionDialogOpen) {
      return;
    }
    this.connexionDialogOpen = true;
    this.dialog.open(ModalAccessGestionComponent, {
      hasBackdrop: true, disableClose: true, backdropClass: 'backdropBackground',
      data: {
        title: 'Accès mode gestionnaire',
        question: 'Saisissez vos identifiants administrateur :',
      },
    }).afterClosed().subscribe(result => {
      this.connexionDialogOpen = false;
      if (result === true) {
        this.verifierAccesApresConnexion();
      } else {
        this.router.navigate(['/' + this.idEvenement]);
      }
    });
  }

  private verifierAccesApresConnexion(): void {
    this.administrateurService.peutGererEvenement(this.idEvenement).subscribe({
      next: autorise => {
        this.authorize = autorise;
        if (autorise) {
          this.loadPage();
        } else {
          this.toastr.error('Vous n’êtes pas administrateur de cet évènement.', 'Accès refusé');
          this.retourEvenement();
        }
      },
      error: () => {
        this.toastr.error('La vérification de vos droits a échoué. Veuillez réessayer.', 'Accès refusé');
        this.retourEvenement();
      }
    });
  }

  private retourEvenement(): void {
    this.router.navigate(['/', this.idEvenement]);
  }

  logout(): void {
    this.authService.logout();
    this.authorize = false;
    this.retourEvenement();
  }


  getAllStands(): void {

    this.standService.getAll(this.idEvenement).subscribe({
      next: (stands: Stand[]) => {
        if (stands != null) {
          stands.forEach(stand => {
            const localStand: LocalStand = new LocalStand;
            localStand.nom = stand.nom
            localStand.benevoles = stand.croisements.flatMap(crois => crois.benevoles).flatMap(ben => ben.id)
            this.emailStands.push(localStand)
          })

          console.log(this.emailStands);


        }
      },
      error: (error: HttpErrorResponse) => {
        console.log(error)
        this.toastr.error(error.error, 'Erreur');
      }
    })
  }


  getEvenement(idEvenement: number): void {
    this.evenementService.getById(idEvenement).subscribe({
      next: (data) => {
      this.evenement = data;
      this.transmissionService.dataTransmission(data);
    },
      error: (error: HttpErrorResponse) => {
        console.log('😢 Oh no!', error);
        this.toastr.error(error.message, 'Erreur');
      }
    });
  }



  update(evenement: Evenement): void {
    this.evenementService.update(evenement).subscribe({
      next: (data) => {
    },
      error: (error: HttpErrorResponse) => {
        console.log('😢 Oh no!', error);
        this.toastr.error(error.message, 'Erreur');
      }
    });
  }

  getBenevoles(): void {
    const benevolesWithChoice: LocalStand = new LocalStand;
    benevolesWithChoice.nom = "Les bénévoles AVEC au moins un choix"
    const benevolesWithoutChoice: LocalStand = new LocalStand;
    benevolesWithoutChoice.nom = "Les bénévoles SANS choix"
    const benevolesToChange: LocalStand = new LocalStand;
    benevolesToChange.nom = "Les bénévoles à positionner"
    const allBenevoles: LocalStand = new LocalStand;
    allBenevoles.nom = "Tous les bénévoles"

    this.benevoleService.getByEvenementId(this.idEvenement).subscribe(benevoles => {
      this.benevoles = benevoles;
      benevoles.forEach(benevole => {
        allBenevoles.benevoles.push(benevole.id);
        if (benevole.croisements.length > 0) {
          benevolesWithChoice.benevoles.push(benevole.id);
        }
        if (benevole.croisements.length == 0) {
          benevolesWithoutChoice.benevoles.push(benevole.id);
        }
        if (benevole.croisements) {
          benevole.croisements.forEach(croisement => {
            if (croisement.stand.type == 1 || croisement.stand.type == 3) {
              benevolesToChange.benevoles.push(benevole.id);
            }
          });
        }
      });

      this.emailStands.push(benevolesWithChoice)
      this.emailStands.push(benevolesWithoutChoice)
      this.emailStands.push(benevolesToChange)
      this.emailStands.push(allBenevoles)
    },
      error => {
        console.log('😢 Oh no!', error);
      });
  }



  envoiMail() {
    if (this.sendingProgress) return;
    if (!this.emailInfo.to.length) {
      this.toastr.error("Il faut choisir une mailing-liste avec au moins un bénévole", 'Erreur');
      return;
    }
    if (!this.emailInfo.subject?.trim() || !this.emailInfo.text?.trim()) {
      this.toastr.error("Renseignez l’objet et le contenu du message.", 'Erreur');
      return;
    }

    this.sendingProgress = true;
    this.mailService.sendMail(this.emailInfo)
      .pipe(finalize(() => this.sendingProgress = false))
      .subscribe({
        next: ({ acceptes, total }) => {
          const bilan = `${acceptes} e-mail(s) sur ${total} accepté(s) par Brevo.`;
          if (acceptes === total) {
            this.toastr.success(bilan);
          } else {
            this.toastr.warning(bilan, 'Envoi partiel');
          }
        },
        error: (error: HttpErrorResponse) => {
          const message = error.status === 502 && error.error?.acceptes === 0
            ? "Aucun e-mail n’a été accepté. Consultez les journaux du serveur."
            : "Impossible de confirmer l’envoi des e-mails.";
          this.toastr.error(message, 'Erreur');
        }
      });
  }



}

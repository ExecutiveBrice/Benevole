import {ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild} from '@angular/core';
import {FormControl, FormsModule, Validators, ReactiveFormsModule, FormBuilder} from '@angular/forms';
import {Benevole, Croisement, Evenement} from '../../models';
import {BenevoleService, BenevoleSessionService, TransmissionService} from '../../services';
import { ToastService } from '../../services';
import {HttpErrorResponse} from '@angular/common/http';
import {Router} from "@angular/router";

interface GroupeCreneaux {
  type: number;
  titre: string;
  nombre: number;
  stands: { id: number; nom: string; croisements: Croisement[] }[];
}

@Component({
  selector: 'app-connexion',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule],
  templateUrl: './connexion.component.html',
  styleUrl: './connexion.component.scss'
})
export class ConnexionComponent implements OnInit {

  @Input() evenement!: Evenement;
  private benevoleCourant: Benevole | undefined;
  groupesCreneaux: GroupeCreneaux[] = [];

  @Input() set benevole(benevole: Benevole | undefined) {
    this.benevoleCourant = benevole;
    this.groupesCreneaux = this.regrouperCreneaux(benevole?.croisements ?? []);
  }

  get benevole(): Benevole | undefined {
    return this.benevoleCourant;
  }
  @Output() actionEmitter: EventEmitter<boolean> = new EventEmitter;
  @ViewChild('firstConnexionField') firstConnexionField?: ElementRef<HTMLInputElement>;

  benevoleEmail!:string;
  constructor(
    public benevoleService: BenevoleService,
    public transmissionService: TransmissionService,
    private benevoleSessionService: BenevoleSessionService,
    private router: Router,
    private toastr: ToastService,
    public formBuilder: FormBuilder,
    private changeDetectorRef: ChangeDetectorRef,) {
  }

  ngOnInit(): void {
    if (this.evenement.needtel) {
      this.formulaireBenevole.get('telephone')?.enable()
    } else {
      this.formulaireBenevole.get('telephone')?.disable()
    }
    if (!this.evenement.basique) {
      this.formulaireBenevole.get('nom')?.enable()
    } else {
      this.formulaireBenevole.get('nom')?.disable()
    }
    this.transmissionService.benevoleStream.subscribe(benevole => {
      this.benevole = benevole;
      // Le bénévole est mis à jour depuis le composant planning. Demander un
      // rendu du panneau « Mes tâches » pour refléter immédiatement ce choix.
      this.changeDetectorRef.markForCheck();
    });
    this.transmissionService.connexionFocusStream.subscribe(() => {
      // Attendre le rendu du changement de panneau avant de donner le focus.
      setTimeout(() => this.firstConnexionField?.nativeElement.focus());
    });

    this.benevoleEmail = this.benevoleSessionService.getEmail() ?? '';
    if (this.benevoleEmail != null) {
      this.formulaire.get('email')?.setValue( this.benevoleEmail)
      this.find();
    }
  }
  exit(){
    this.benevole = undefined;
    this.userExist = false;
    this.inconnu = false;
    this.benevoleEmail = '';
    this.formulaire.reset();
    this.formulaireBenevole.reset();
    this.transmissionService.deconnexionBenevole();
    this.changeDetectorRef.markForCheck();
    this.router.navigate(['/']);
  }

  formulaire = this.formBuilder.group({
    email: new FormControl(this.benevole?.email, [Validators.required, Validators.email])
  })

  formulaireBenevole = this.formBuilder.group({
    email: new FormControl(this.benevole?.email, [Validators.required, Validators.email]),
    nom: new FormControl(this.benevole?.nom, [Validators.required, Validators.minLength(2)]),
    prenom: new FormControl(this.benevole?.prenom, [Validators.required, Validators.minLength(2)]),
    telephone: new FormControl(this.benevole?.telephone, [Validators.required, Validators.minLength(2)])
  })

  userExist: boolean = false;
  inconnu: boolean = false;

  private regrouperCreneaux(croisements: Croisement[]): GroupeCreneaux[] {
    // Même ordre que le planning. « Les besoins » est un repère transversal :
    // un badge évite de dupliquer une inscription dans le récapitulatif.
    const categories = [
      { type: 5, titre: 'Les préparatifs' },
      { type: 2, titre: 'Les stands' },
      { type: 1, titre: 'Les dispos' },
      { type: 6, titre: 'Les postparatifs' },
      { type: 0, titre: 'Autres créneaux' }
    ];
    const typesConnus = new Set([5, 2, 1, 6]);

    return categories.map(categorie => {
      const selection = croisements.filter(croisement =>
        categorie.type === 0
          ? !typesConnus.has(croisement.stand.type)
          : croisement.stand.type === categorie.type
      ).sort((a, b) =>
        (a.stand.ordre ?? 0) - (b.stand.ordre ?? 0)
        || (a.creneau.ordre ?? 0) - (b.creneau.ordre ?? 0)
      );
      const stands: GroupeCreneaux['stands'] = [];
      for (const croisement of selection) {
        let stand = stands.find(stand => stand.id === croisement.stand.id);
        if (!stand) {
          stand = {
            id: croisement.stand.id,
            nom: croisement.stand.nom === 'tous' ? "N’importe quel stand" : croisement.stand.nom,
            croisements: []
          };
          stands.push(stand);
        }
        stand.croisements.push(croisement);
      }
      return { ...categorie, nombre: selection.length, stands };
    }).filter(groupe => groupe.nombre > 0);
  }

  find(): void {

    if (this.formulaire.valid) {

      this.benevole = this.formulaire.value as Benevole;

      this.benevole.email = this.benevole?.email.toLowerCase();
      this.benevole.email = this.benevole?.email.trimEnd();
      this.benevole.email = this.benevole?.email.trimStart();

      this.benevoleService.getByMail(this.benevole.email, this.evenement?.id).subscribe({
        next: (benevole) => {

          if (benevole == null) {
            this.formulaireBenevole.get("email")?.setValue(this.benevole?.email);
            this.inconnu = true
          } else {
            this.benevole = benevole;
            this.userExist = true
            this.formulaireBenevole.get("nom")?.setValue(benevole.nom);
            this.formulaireBenevole.get("prenom")?.setValue(benevole.prenom);
            this.transmissionService.benevoleTransmission(benevole);
            this.actionEmitter.emit(false);
          }
        },
        error: (error: HttpErrorResponse) => {
          console.log(error)

          this.toastr.error(error.message, 'Erreur');

        }

      })
    }
  }


  connexionBasique() {
    let email = this.formulaireBenevole.get('prenom')?.value?.toLowerCase().trimEnd().trimStart().normalize("NFD").replace(/[\u0300-\u036f]/g, "") + "@nomail.com";
    this.formulaireBenevole.get("email")?.setValue(email);
    this.formulaireBenevole.get("nom")?.setValue("");


    this.benevoleService.getByMail(email, this.evenement?.id).subscribe({
      next: (benevole) => {
        console.log(benevole)
        if (benevole == null) {
          this.addBenevole()

        } else {
          this.benevole = benevole;
          this.userExist = true
          this.formulaireBenevole.get("nom")?.setValue(benevole.nom);
          this.formulaireBenevole.get("prenom")?.setValue(benevole.prenom);
          this.transmissionService.benevoleTransmission(benevole);
          this.actionEmitter.emit(false);
        }
      },
      error: (error: HttpErrorResponse) => {
        console.log(error)

        this.toastr.error(error.message, 'Erreur');

      }

    })


  }


  addBenevole(): void {
    console.log(this.formulaireBenevole)
    if (this.formulaireBenevole.valid) {
      this.benevole = this.formulaireBenevole.value as Benevole;
      this.benevole.email = this.benevole.email.toLowerCase();
      this.benevole.email = this.benevole.email.trimEnd();
      this.benevole.email = this.benevole.email.trimStart();

      this.benevoleService.add(this.benevole, this.evenement?.id).subscribe({
        next: (benevole) => {
          benevole.croisements = [];
          this.benevole = benevole;

          this.userExist = true;
          this.transmissionService.benevoleTransmission(benevole);
          this.actionEmitter.emit(false);
        },
        error: (error: HttpErrorResponse) => {
          console.log(error)

          this.toastr.error(error.message, 'Erreur');

        }

      })
    }
  }

  retraitCroisement(croisement: Croisement) {
    if (this.benevole) {
      this.benevoleService.removeToCroisement(this.benevole?.id, croisement.id).subscribe({
        next: (benevole) => {
          this.transmissionService.benevoleTransmission(benevole);
          this.toastr.success("Votre choix à bien été retirée", "Merci,")
        },
        error: (error: HttpErrorResponse) => {
          console.log(error)
          this.toastr.error(error.message, 'Erreur');
        }
      })
    }
  }


}

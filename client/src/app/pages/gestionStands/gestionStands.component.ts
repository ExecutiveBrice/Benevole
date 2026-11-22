
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { BenevoleService, ConfigService, ExcelService, AuthService } from '../../services';
import { CroisementService, StandService, MailService, EvenementService, TransmissionService } from '../../services';
import { DomSanitizer } from '@angular/platform-browser';
import { Benevole, Croisement, Evenement, Stand } from '../../models';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { DatePipe, NgClass } from '@angular/common';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ModalAddBenComponent } from '../../components/modalAddBen/modalAddBen.component';
import { OrderByPipe } from "../../services/sort.pipe";
import { ImageCropperComponent } from 'ngx-image-cropper';
import { HttpErrorResponse } from '@angular/common/http';
import { ModalComponent } from '../../components/modal/modal.component';
import { ToastService } from '../../services';
import { map, Observable, startWith } from 'rxjs';
import { AsyncPipe } from '@angular/common';
import { BootstrapModalService } from '../../services/bootstrap-modal.service';
import { NgbNavModule } from '@ng-bootstrap/ng-bootstrap';

@Component({
  selector: 'app-gestionStands',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: true,
  templateUrl: './gestionStands.component.html',
  styleUrls: ['./gestionStands.component.scss'],
  imports: [
    NgbNavModule,
    RouterModule, ReactiveFormsModule, FormsModule, OrderByPipe, ],
  providers: [
    EvenementService,
    CroisementService,
    StandService,
    ExcelService,
    BenevoleService,
    ConfigService
  ],
})

export class GestionStandsComponent implements OnInit {
  authorize: boolean = false;
  stands: Stand[] = [];
  evenement: Evenement = new Evenement();
  idEvenement!: number

  get nombreCreneauxChoisis(): number {
    return this.stands.reduce((total, stand) => total + (stand.croisements ?? [])
      .reduce((inscriptions, croisement) => inscriptions + (croisement.benevoles?.length ?? 0), 0), 0);
  }

  get nombreCreneauxTotal(): number {
    return this.stands.reduce((total, stand) => total + (stand.croisements ?? [])
      .reduce((places, croisement) => places + (croisement.limite ?? 0), 0), 0);
  }

  constructor(
    public route: ActivatedRoute,
    public router: Router,
    private toastr: ToastService,
    public excelService: ExcelService,
    public evenementService: EvenementService,
    public transmissionService: TransmissionService,
    public benevoleService: BenevoleService,
    public croisementService: CroisementService,
    public standService: StandService,
    private authService: AuthService,
    public mailService: MailService,
    public sanitizer: DomSanitizer) {

  }


  ngOnInit() {
    this.idEvenement = parseInt(this.route.snapshot.paramMap.get('id')!)

    if (this.authService.isAuthenticated()) {
      this.authorize = true;
      this.getEvenement(this.idEvenement);
      this.getAll();
    } else {
      this.router.navigate(['/', this.idEvenement, 'gestion']);
    }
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

  benevoles!: Benevole[]
  getAll(): void {

    this.benevoleService.getByEvenementId(this.idEvenement).subscribe({
      next: (benevoles) => {
        this.benevoles = benevoles;

        this.standService.getAll(this.idEvenement).subscribe({
          next: (stands) => {
            this.stands = stands;
            console.log(this.stands);


            stands.forEach(stand => {
              stand.croisements.forEach(croisement => {
                croisement.benevoles.forEach(benevole => {
                  const ben = this.benevoles.find(ben => ben.id == benevole.id)!
                  benevole.telephone = ben.telephone
                  benevole.email = ben.email


                })

              });


            });

          },
          error: (error: HttpErrorResponse) => {
            this.toastr.error(error.message, 'Erreur');
          }
        })
      },
      error: (error: HttpErrorResponse) => {
        this.toastr.error(error.message, 'Erreur');
      }
    })


  }


  addBen(croisement: Croisement, stand: Stand) {
    this.dialog.open(ModalAddBenComponent, {
      height: '50%',
      width: '50%',
      hasBackdrop: true, disableClose: true, backdropClass: 'backdropBackground',
      data: {
        title: 'Ajout au stand ' + stand.nom + ' de ' + croisement.creneau.plage,
        benevoles: this.benevoles,
        needtel: this.evenement.needtel
      },
    }).afterClosed().subscribe(benevole => {
      console.log(benevole);

      if (!benevole) {
        return;
      }

      if (benevole.id == null) {

        benevole.email = benevole.email.toLowerCase();
        benevole.email = benevole.email.trimEnd();
        benevole.email = benevole.email.trimStart();

        this.benevoleService.add(benevole, this.idEvenement).subscribe({
          next: (data) => {
            benevole = data;
            if (!this.benevoles.some(existing => existing.id === benevole.id)) {
              this.benevoles.push(benevole);
            }

            this.updateCroisement(croisement, benevole,stand);
          },
            error: (error: HttpErrorResponse) => {
              console.log(error)

                this.toastr.error(error.message, 'Erreur');

            }

        })

      } else {

        this.updateCroisement(croisement, benevole, stand);
      }
    });
  }


updateCroisement(croisement: Croisement,benevole :Benevole, stand: Stand) {

  this.benevoleService.addToCroisement(benevole.id, croisement.id, true).subscribe({
    next: (data) => {
      console.log(data);
      croisement.benevoles.push(data)
      this.toastr.success(benevole.nom + ' ' + benevole.prenom + ' à bien été ajouté à l\'horaire ' + croisement.creneau.plage + ' du stand ' + stand.nom, 'Succès');
    },
    error: (error: HttpErrorResponse) => {
      console.log(error)
      if (error.status == 406) {
        this.toastr.error("Limite atteinte", 'Erreur');
      } else if (error.status == 409) {
        this.toastr.error("Déjà inscrit", 'Erreur');
      }else {
        this.toastr.error(error.message, 'Erreur');
      }

    }
  })
}

  async exportAsXLSX() {
    try {
      await this.excelService.multiExportAsExcelFile(this.stands, 'Stands');
    } catch {
      this.toastr.error('Impossible de télécharger le fichier Excel. Vérifiez votre connexion puis réessayez.', 'Export Excel');
    }

  }


  dialog = inject(BootstrapModalService);
  delete(benevole: Benevole, croisement: Croisement, stand: Stand): void {
    console.log(croisement);

    this.dialog.open(ModalComponent, {
      data: {
        title: 'Suppression',
        question: 'Souhaitez vous retirer ' + benevole.nom + ' ' + benevole.prenom + ' de l\'horaire ' + croisement.creneau.plage + ' du stand ' + stand.nom,
      },
    }).afterClosed().subscribe(result => {
      if (result !== undefined && result == 'accept') {

        this.benevoleService.removeToCroisement(benevole.id, croisement.id).subscribe({
          next: (data) => {
            console.log(data);
            croisement.benevoles = croisement.benevoles.filter(ben => ben.id != benevole.id);
            this.toastr.success(benevole.nom + ' ' + benevole.prenom + ' à bien été retiré de l\'horaire ' + croisement.creneau.plage + ' du stand ' + stand.nom, 'Succès');
          },
          error: (error: HttpErrorResponse) => {
            console.log(error)
            this.toastr.error(error.message, 'Erreur');
          }
        })
      }
    });
  }






}

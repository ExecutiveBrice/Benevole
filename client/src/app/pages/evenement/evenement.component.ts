
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit, signal, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { BenevoleService, TransmissionService, EvenementService, FileService, ConfigService, DernierEvenementService } from '../../services';
import { CroisementService, StandService, MailService } from '../../services';
import { DomSanitizer } from '@angular/platform-browser';
import { Benevole, Evenement } from '../../models';
import { Router, ActivatedRoute } from '@angular/router';
import { ToastService } from '../../services';
import { HttpErrorResponse } from '@angular/common/http';
import { ConnexionComponent } from "../../components/connexion/connexion.component";
import { PlanningComponent } from "../../components/planning/planning.component";
import { InfoComponent } from "../../components/info/info.component";

@Component({
  selector: 'app-evenement',
  standalone: true,
  templateUrl: './evenement.component.html',
  styleUrls: ['./evenement.component.scss'],

  imports: [ConnexionComponent, PlanningComponent, InfoComponent],
  providers: [
    StandService,
    CroisementService,
    ConfigService,
    BenevoleService
  ],
  encapsulation: ViewEncapsulation.None // <------ This is Important
})

export class EvenementComponent implements OnInit {
  evenement: Evenement | undefined;
  protected readonly erreurChargement = signal('');
  idEvenement!: number
  benevole: Benevole | undefined = undefined;
  isShowing: boolean = false
  clignotage: boolean = false;
  activeMobilePanel = 1;
  private swipeStart: { x: number; y: number; identifier: number } | undefined;
  private readonly destroyRef = inject(DestroyRef);

  onPanelTouchStart(event: TouchEvent): void {
    this.swipeStart = undefined;
    if (!window.matchMedia('(max-width: 991.98px)').matches || event.touches.length !== 1) {
      return;
    }

    const touch = event.touches[0];
    this.swipeStart = { x: touch.clientX, y: touch.clientY, identifier: touch.identifier };
  }

  onPanelTouchMove(event: TouchEvent): void {
    if (!this.swipeStart) return;
    if (event.touches.length !== 1) {
      this.cancelPanelSwipe();
      return;
    }

    const touch = event.touches[0];
    const deltaX = Math.abs(touch.clientX - this.swipeStart.x);
    const deltaY = Math.abs(touch.clientY - this.swipeStart.y);
    // Un défilement vertical ne doit pas devenir un changement d'onglet.
    if (deltaY > 10 && deltaY > deltaX) {
      this.cancelPanelSwipe();
    }
  }

  onPanelTouchEnd(event: TouchEvent): void {
    const start = this.swipeStart;
    this.cancelPanelSwipe();
    if (!start || event.touches.length !== 0 || !window.matchMedia('(max-width: 991.98px)').matches) return;

    const touch = Array.from(event.changedTouches).find(item => item.identifier === start.identifier);
    if (!touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 60 || Math.abs(deltaX) < Math.abs(deltaY) * 1.5) return;

    const panel = Math.max(0, Math.min(2, this.activeMobilePanel + (deltaX < 0 ? 1 : -1)));
    if (panel !== this.activeMobilePanel) {
      this.transmissionService.selectMobileEventPanel(panel);
    }
  }

  cancelPanelSwipe(): void {
    this.swipeStart = undefined;
  }

  constructor(public benevoleService: BenevoleService,
    public evenementService: EvenementService,
    public route: ActivatedRoute,
    private toastr: ToastService,
    public router: Router,
    public croisementService: CroisementService,
    public standService: StandService,
    public mailService: MailService,
    public transmissionService: TransmissionService,
    private dernierEvenementService: DernierEvenementService,

    public sanitizer: DomSanitizer,
    private changeDetectorRef: ChangeDetectorRef,
  ) { }

  showError() {
    this.toastr.error(" Cette plage horaire est déjà complète,<br>Choisissez en une autre", 'Erreur');
  }

  showSuccess() {
    this.toastr.success("Vous pouvez revenir quand vous le souhaitez pour modifier vos choix<br>en vous connectant (<a href=" + "this.using_address" + ">sur le site d'inscription</a>)<br>Vous pouvez fermer cette fenêtre", "<strong>Merci de votre participation</strong>")
  }


  ngOnInit() {

    this.transmissionService.selectMobileEventPanel(1);
    // Ne pas conserver l'alerte d'un autre évènement après une navigation.
    this.transmissionService.setConnexionHighlight(false);
    this.transmissionService.mobileEventPanelStream.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(panel => {
      this.activeMobilePanel = panel;
      this.changeDetectorRef.markForCheck();
    });

    this.route.paramMap.pipe(switchMap(params => {
      this.idEvenement = Number(params.get('id'));
      this.evenement = undefined;
      this.erreurChargement.set('');
      this.transmissionService.selectMobileEventPanel(this.route.snapshot.queryParamMap.has('identification') ? 0 : 1);
      this.transmissionService.setConnexionHighlight(false);
      return this.evenementService.getById(this.idEvenement).pipe(
        catchError((error: HttpErrorResponse) => {
          this.erreurChargement.set(error.status === 404
            ? 'Cet événement est introuvable.'
            : 'Impossible de charger cet événement. Rechargez la page pour réessayer.');
          return EMPTY;
        }),
      );
    }), takeUntilDestroyed(this.destroyRef)).subscribe(data => {
      if (!data) {
        this.erreurChargement.set('Cet événement est introuvable.');
        return;
      }
      this.evenement = data;
      this.dernierEvenementService.save(data.id);
      document.documentElement.style.setProperty('--background-color', data.couleurFond);
      this.transmissionService.dataTransmission(data);
      this.changeDetectorRef.markForCheck();
    });
  }







  isBenevoleExiste(clignotage:boolean){
    this.clignotage = clignotage;
    this.transmissionService.setConnexionHighlight(clignotage);
  }




}

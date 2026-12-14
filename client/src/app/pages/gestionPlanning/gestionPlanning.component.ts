import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { Evenement, ParametresPlanning } from '../../models';
import { EvenementService } from '../../services';

@Component({
  selector: 'app-gestion-planning',
  imports: [FormsModule, RouterLink],
  providers: [EvenementService],
  template: `
    <div class="page-container">
      <header class="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
        <h1 class="h3 mb-0">Paramétrage du planning</h1>
        <a class="btn btn-outline-secondary" routerLink="..">Retour à la gestion</a>
      </header>
      @if (erreur()) {
        <p class="alert alert-danger" role="alert">{{ erreur() }}</p>
      }
      @if (evenement(); as currentEvenement) {
        <div class="card mb-3">
          <div class="card-body">
            <div class="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
              <span role="status">{{ currentEvenement.planningMasque ? 'Planning désactivé' : 'Planning activé' }}</span>
              <button class="btn btn-outline-primary" type="button" [disabled]="enregistrement()"
                (click)="enregistrer({ planningMasque: !currentEvenement.planningMasque })">
                {{ currentEvenement.planningMasque ? 'Activer le planning' : 'Désactiver le planning' }}
              </button>
            </div>
            <form (ngSubmit)="enregistrer({ messagePlanningMasque: message().trim() })">
              <label for="messagePlanningMasque" class="form-label">Message affiché quand le planning est désactivé</label>
              <textarea id="messagePlanningMasque" name="messagePlanningMasque" class="form-control mb-2" rows="3"
                [ngModel]="message()" (ngModelChange)="message.set($event)" [disabled]="enregistrement()"
                placeholder="Le planning est temporairement indisponible."></textarea>
              <button class="btn btn-primary" type="submit"
                [disabled]="enregistrement() || message().trim() === (currentEvenement.messagePlanningMasque ?? '')">
                Enregistrer le message
              </button>
              @if (confirmation()) {
                <span class="ms-2" role="status">{{ confirmation() }}</span>
              }
            </form>
          </div>
        </div>
      } @else if (!erreur()) {
        <p role="status">Chargement du paramétrage du planning.</p>
      }
      <div class="card">
        <div class="card-body d-flex flex-wrap gap-2">
          <a class="btn btn-outline-secondary" routerLink="../majstands">Définir les stands</a>
          <a class="btn btn-outline-secondary" routerLink="../majcreneaux">Définir les créneaux</a>
        </div>
      </div>
    </div>
  `,
})
export class GestionPlanningComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly evenementService = inject(EvenementService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly evenement = signal<Evenement | undefined>(undefined);
  protected readonly message = signal('');
  protected readonly enregistrement = signal(false);
  protected readonly erreur = signal('');
  protected readonly confirmation = signal('');

  ngOnInit(): void {
    this.route.paramMap.pipe(
      switchMap(params => {
        this.evenement.set(undefined);
        this.erreur.set('');
        this.confirmation.set('');
        this.enregistrement.set(false);
        return this.evenementService.getById(Number(params.get('id'))).pipe(catchError(() => of(null)));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(evenement => {
      if (!evenement) {
        this.erreur.set('Impossible de charger le paramétrage du planning. Rechargez la page pour réessayer.');
        return;
      }
      this.message.set(evenement.messagePlanningMasque ?? '');
      this.evenement.set(evenement);
    });
  }

  protected enregistrer(parametres: ParametresPlanning): void {
    const evenement = this.evenement();
    if (!evenement || this.enregistrement()) return;

    this.enregistrement.set(true);
    this.erreur.set('');
    this.confirmation.set('');
    this.evenementService.updateParametresPlanning(evenement.id, parametres).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        if (this.evenement() !== evenement) return;
        this.evenement.set({ ...evenement, ...parametres });
        this.enregistrement.set(false);
        if (parametres.messagePlanningMasque != null) {
          this.message.set(parametres.messagePlanningMasque);
          this.confirmation.set('Message enregistré.');
        }
      },
      error: () => {
        if (this.evenement() !== evenement) return;
        this.enregistrement.set(false);
        this.erreur.set('Impossible d’enregistrer le paramétrage du planning. Réessayez.');
      },
    });
  }
}

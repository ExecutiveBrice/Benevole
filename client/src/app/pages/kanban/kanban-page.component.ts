import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import { EvenementService } from '../../services/evenement.service';
import { TransmissionService } from '../../services/transmission.service';
import { KanbanBoardComponent } from './kanban-board.component';

@Component({
  imports: [KanbanBoardComponent, RouterLink],
  template: `
    @if (page(); as currentPage) {
      @if (currentPage.evenement?.kanbanActif && !currentPage.evenement?.lock) {
        @for (id of [currentPage.id]; track id) {
          <app-kanban-board [eventId]="id" />
        }
      } @else {
        <div class="page-container mb-3">
          <a class="btn btn-outline-secondary" [routerLink]="['/', currentPage.id]">Retour &agrave; l'&eacute;v&eacute;nement</a>
          @if (currentPage.evenement === undefined) {
            <p class="mt-3" role="status">Chargement du Kanban&hellip;</p>
          } @else {
            <p class="alert alert-warning mt-3" role="alert">Le Kanban de cet &eacute;v&eacute;nement est indisponible.</p>
          }
        </div>
      }
    }
  `,
})
export class KanbanPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly evenements = inject(EvenementService);
  private readonly transmission = inject(TransmissionService);

  protected readonly page = toSignal(this.route.paramMap.pipe(
    switchMap(params => {
      const id = Number(params.get('id'));
      return this.evenements.getById(id).pipe(
        tap(evenement => {
          if (evenement) this.transmission.dataTransmission(evenement);
        }),
        catchError(() => of(null)),
        startWith(undefined),
        map(evenement => ({ id, evenement })),
      );
    }),
  ));
}

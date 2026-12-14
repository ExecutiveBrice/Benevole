import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, EMPTY, switchMap } from 'rxjs';
import { BenevoleSessionService } from '../../services/benevole-session.service';
import { EvenementService } from '../../services/evenement.service';
import { TransmissionService } from '../../services/transmission.service';
import { messageSondage, Reponse, SondageApi, VueSondage } from './sondage-api.service';

@Component({
  imports: [FormsModule, RouterLink],
  templateUrl: './sondage-page.component.html',
})
export class SondagePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(SondageApi);
  private readonly session = inject(BenevoleSessionService);
  private readonly evenements = inject(EvenementService);
  private readonly transmission = inject(TransmissionService);
  private email: string | null = null;
  private lecture = 0;

  protected id = 0;
  protected reponses: Reponse[] = [];
  protected readonly vue = signal<VueSondage | null>(null);
  protected readonly chargement = signal(true);
  protected readonly envoi = signal(false);
  protected readonly erreur = signal('');
  protected readonly questionnaireModifie = signal(false);
  protected readonly confirmation = signal(false);

  ngOnInit(): void {
    this.route.paramMap.pipe(
      switchMap(params => {
        this.id = Number(params.get('id'));
        this.charger();
        return this.evenements.getById(this.id).pipe(catchError(() => EMPTY));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(evenement => {
      if (evenement) this.transmission.dataTransmission(evenement);
    });
  }

  protected charger(): void {
    const lecture = ++this.lecture;
    this.email = this.session.getEmail()?.trim() || null;
    this.vue.set(null);
    this.erreur.set('');
    this.questionnaireModifie.set(false);
    this.confirmation.set(false);
    this.envoi.set(false);
    this.chargement.set(true);
    this.api.lire(this.id, this.email).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: vue => {
        if (lecture !== this.lecture) return;
        this.reponses = vue.questionnaire.questions.map(() => ({ choix: [], texte: '' }));
        this.vue.set(vue);
        this.chargement.set(false);
      },
      error: erreur => {
        if (lecture !== this.lecture) return;
        this.erreur.set(messageSondage(erreur, 'Impossible de charger le sondage.'));
        this.chargement.set(false);
      },
    });
  }

  protected selectionner(question: number, choix: number, selectionne: boolean): void {
    const reponse = this.reponses[question];
    reponse.choix = selectionne ? [...reponse.choix, choix] : reponse.choix.filter(index => index !== choix);
  }

  protected envoyer(vue: VueSondage): void {
    if (!this.email || this.envoi() || this.questionnaireModifie()) return;
    const manquante = vue.questionnaire.questions.findIndex((question, index) =>
      question.obligatoire && !this.reponses[index].choix.length && !this.reponses[index].texte.trim());
    if (manquante >= 0) {
      this.erreur.set(`Répondez à la question « ${vue.questionnaire.questions[manquante].libelle} ».`);
      return;
    }

    this.envoi.set(true);
    this.erreur.set('');
    this.api.repondre(this.id, vue.version, this.email, this.reponses).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (this.vue() !== vue) return;
        this.envoi.set(false);
        this.confirmation.set(true);
        this.vue.set({ ...vue, participation: 'REPONDU' });
        this.reponses = [];
      },
      error: erreur => {
        if (this.vue() !== vue) return;
        this.envoi.set(false);
        this.erreur.set(messageSondage(erreur, 'Impossible d’envoyer vos réponses. Réessayez.'));
        this.questionnaireModifie.set(erreur.status === 409 || erreur.status === 404);
      },
    });
  }
}

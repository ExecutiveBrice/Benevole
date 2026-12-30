import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, EMPTY, switchMap } from 'rxjs';
import { EvenementService } from '../../services/evenement.service';
import { TransmissionService } from '../../services/transmission.service';
import {
  ConfigurationSondage, messageSondage, Question, Questionnaire, ResultatsSondage, SondageApi,
} from './sondage-api.service';

@Component({
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './sondage-config.component.html',
})
export class SondageConfigComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(SondageApi);
  private readonly evenements = inject(EvenementService);
  private readonly transmission = inject(TransmissionService);
  private lecture = 0;
  private lectureResultats = 0;

  protected id = 0;
  protected questions: Question[] = [];
  protected versionResultats: number | null = null;
  protected readonly configuration = signal<ConfigurationSondage | null>(null);
  protected readonly resultats = signal<ResultatsSondage | null>(null);
  protected readonly chargement = signal(true);
  protected readonly enregistrement = signal(false);
  protected readonly erreur = signal('');
  protected readonly confirmation = signal(false);
  protected readonly chargementResultats = signal(false);
  protected readonly erreurResultats = signal('');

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
    this.configuration.set(null);
    this.chargement.set(true);
    this.enregistrement.set(false);
    this.erreur.set('');
    this.confirmation.set(false);
    this.api.configuration(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: configuration => {
        if (lecture !== this.lecture) return;
        this.appliquer(configuration);
        if (configuration.version === null && this.questions.length === 0) {
          this.questions = [
            {
              libelle: 'Êtes-vous content de l’événement ?',
              type: 'CHOIX_UNIQUE',
              obligatoire: true,
              choix: ['Oui', 'Non'],
            },
            {
              libelle: 'Quels aspects de l’événement étaient adaptés à vos attentes ?',
              type: 'CHOIX_MULTIPLES',
              obligatoire: false,
              choix: ['Horaires adaptés', 'Tarifs adaptés', 'Animations adaptées'],
            },
            {
              libelle: 'Commentaire',
              type: 'REPONSE_LIBRE',
              obligatoire: false,
              choix: [],
            },
          ];
        }
        this.chargement.set(false);
      },
      error: erreur => {
        if (lecture !== this.lecture) return;
        this.erreur.set(messageSondage(erreur, 'Impossible de charger le paramétrage du sondage.'));
        this.chargement.set(false);
      },
    });
  }

  protected ajouterQuestion(): void {
    this.questions.push({
      libelle: '', type: 'CHOIX_UNIQUE', obligatoire: true, choix: ['Oui', 'Non'],
    });
  }

  protected changerActivation(configuration: ConfigurationSondage, actif: boolean): void {
    if (configuration.actif === actif) return;
    this.enregistrerConfiguration(configuration, actif);
  }

  protected enregistrer(configuration: ConfigurationSondage): void {
    this.enregistrerConfiguration(configuration, configuration.actif, {
      questions: this.questions.map(question => ({
        ...question,
        libelle: question.libelle.trim(),
        choix: question.type === 'REPONSE_LIBRE' ? [] : question.choix.map(choix => choix.trim()),
      })),
    });
  }

  protected chargerResultats(): void {
    if (this.versionResultats === null) return;
    const lecture = ++this.lectureResultats;
    this.resultats.set(null);
    this.chargementResultats.set(true);
    this.erreurResultats.set('');
    this.api.resultats(this.id, this.versionResultats).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: resultats => {
        if (lecture !== this.lectureResultats) return;
        this.resultats.set(resultats);
        this.chargementResultats.set(false);
      },
      error: erreur => {
        if (lecture !== this.lectureResultats) return;
        this.erreurResultats.set(messageSondage(erreur, 'Impossible de charger les résultats.'));
        this.chargementResultats.set(false);
      },
    });
  }

  private enregistrerConfiguration(configuration: ConfigurationSondage, actif: boolean, modification?: Questionnaire): void {
    if (this.enregistrement()) return;
    const questionnaire = modification ?? configuration.questionnaire;
    this.erreur.set('');
    this.confirmation.set(false);
    if (actif && !questionnaire.questions.length) {
      this.erreur.set('Enregistrez au moins une question pour que le sondage puisse être actif.');
      return;
    }

    this.enregistrement.set(true);
    this.api.configurer(this.id, configuration, actif, questionnaire).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: actualisee => {
        if (this.configuration() !== configuration) return;
        if (modification) {
          this.appliquer(actualisee);
          this.confirmation.set(true);
        } else {
          this.configuration.set(actualisee);
        }
        this.enregistrement.set(false);
      },
      error: erreur => {
        if (this.configuration() !== configuration) return;
        this.enregistrement.set(false);
        this.erreur.set(messageSondage(erreur, 'Impossible d’enregistrer le paramétrage du sondage.'));
      },
    });
  }

  private appliquer(configuration: ConfigurationSondage): void {
    this.configuration.set(configuration);
    this.questions = structuredClone(configuration.questionnaire.questions);
    this.versionResultats = configuration.version;
    this.lectureResultats++;
    this.resultats.set(null);
    this.chargementResultats.set(false);
    this.erreurResultats.set('');
  }
}

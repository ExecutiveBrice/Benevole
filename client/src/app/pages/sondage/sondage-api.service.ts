import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

export type TypeQuestion = 'CHOIX_UNIQUE' | 'CHOIX_MULTIPLES' | 'REPONSE_LIBRE';

export interface Question {
  libelle: string;
  type: TypeQuestion;
  obligatoire: boolean;
  choix: string[];
}

export interface Questionnaire {
  titre: string;
  description: string;
  questions: Question[];
}

export interface Edition {
  version: number;
  titre: string;
  creation: string;
}

export interface ConfigurationSondage {
  actif: boolean;
  version: number | null;
  questionnaire: Questionnaire;
  editions: Edition[];
}

export interface VueSondage {
  version: number;
  questionnaire: Questionnaire;
  participation: 'IDENTIFICATION' | 'A_REPONDRE' | 'REPONDU';
}

export interface Reponse {
  choix: number[];
  texte: string;
}

export interface ResultatsSondage {
  participations: number;
  questions: { question: Question; nombresParChoix: number[]; textes: string[] }[];
}

@Injectable({ providedIn: 'root' })
export class SondageApi {
  private readonly http = inject(HttpClient);

  lire(id: number, email: string | null) {
    const url = this.url(id);
    return email
      ? this.http.post<VueSondage>(url + '/participation', { email })
      : this.http.get<VueSondage>(url);
  }

  configurer(id: number, configuration: ConfigurationSondage, actif: boolean, questionnaire: Questionnaire) {
    return this.http.put<ConfigurationSondage>(this.url(id) + '/configuration', {
      version: configuration.version, actifInitial: configuration.actif, actif, questionnaire,
    });
  }

  configuration(id: number) {
    return this.http.get<ConfigurationSondage>(this.url(id) + '/configuration');
  }

  repondre(id: number, version: number, email: string, reponses: Reponse[]) {
    return this.http.put<void>(this.url(id) + '/reponse', { version, email, reponses });
  }

  resultats(id: number, version: number) {
    return this.http.get<ResultatsSondage>(`${this.url(id)}/resultats/${version}`);
  }

  private url(id: number): string {
    return `${environment.url}sondages/${id}`;
  }
}

export function messageSondage(erreur: HttpErrorResponse, messageParDefaut: string): string {
  if ([400, 403, 404, 409].includes(erreur.status) && typeof erreur.error?.detail === 'string') {
    return erreur.error.detail;
  }
  return erreur.status === 0 ? 'Le serveur est inaccessible. Réessayez dans quelques instants.' : messageParDefaut;
}

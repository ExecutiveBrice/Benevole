import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { BenevoleSessionService } from '../../services/benevole-session.service';

export type Role = 'LECTEUR' | 'CONTRIBUTEUR' | 'GESTIONNAIRE';

export interface Colonne {
  id: string;
  nom: string;
  couleur: string;
  finale: boolean;
}

export interface TypeTache { id: string; nom: string }
export interface Personne { id: number; nom: string }
export interface PieceJointe { id: string; nom: string; type: string | null }

export interface Tache {
  id: string;
  colonne: string;
  titre: string;
  description: string;
  type: string | null;
  responsable: number | null;
  createur: number | null;
  echeance: string | null;
  version: number;
  photos: string[];
  piecesJointes: PieceJointe[];
  nombreCommentaires: number;
}

export interface Tableau {
  actif: boolean;
  administrationEvenement: boolean;
  role: Role;
  revision: number;
  description: string;
  colonneInitiale: string | null;
  colonnes: Colonne[];
  types: TypeTache[];
  taches: Tache[];
  personnes: Personne[];
  assignables: Personne[];
  benevoles: Personne[];
  progression: number;
}

export interface Commentaire { id: string; auteur: string; texte: string; date: string }

interface JetonKanban { value: string; expiresAt: number }

@Injectable({ providedIn: 'root' })
export class KanbanApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly benevoleSession = inject(BenevoleSessionService);
  private session?: { id: number; email: string; jeton: JetonKanban };
  private accesAdmin?: { id: number; authorization: string };

  private async headers(id: number): Promise<Record<string, string>> {
    if (this.accesAdmin?.id === id && this.accesAdmin.authorization === this.auth.authorizationHeader()) return {};
    const email = this.benevoleSession.getEmail();
    if (!email) return {};
    const session = this.session;
    if (session?.id === id && session.email === email && session.jeton.expiresAt * 1000 > Date.now()) {
      return { 'X-Kanban-Session': session.jeton.value };
    }
    const jeton = await firstValueFrom(this.http.post<JetonKanban | null>(this.url(id, '/session'), { email }));
    if (!jeton || this.benevoleSession.getEmail() !== email) return {};
    this.session = { id, email, jeton };
    return { 'X-Kanban-Session': jeton.value };
  }

  url(id: number, chemin = ''): string {
    return `${environment.url}kanban/${id}${chemin}`;
  }

  async lire(id: number, config = false): Promise<Tableau> {
    const url = this.url(id, config ? '/configuration' : '');
    if (config) return firstValueFrom(this.http.get<Tableau>(url));

    const authorization = this.auth.authorizationHeader();
    if (authorization) {
      const tableau = await firstValueFrom(this.http.get<Tableau>(url));
      if (tableau.role !== 'LECTEUR') {
        this.accesAdmin = { id, authorization };
        return tableau;
      }
      this.accesAdmin = undefined;
      const headers = await this.headers(id);
      return headers['X-Kanban-Session'] ? firstValueFrom(this.http.get<Tableau>(url, { headers })) : tableau;
    }
    return firstValueFrom(this.http.get<Tableau>(url, { headers: await this.headers(id) }));
  }

  commentaires(id: number, tache: string): Promise<Commentaire[]> {
    return firstValueFrom(this.http.get<Commentaire[]>(this.url(id, `/taches/${tache}/commentaires`)));
  }

  async creerTache(id: number, corps: object): Promise<{ tableau: Tableau; tache: string }> {
    const reponse = await firstValueFrom(this.http.post<Tableau>(this.url(id, '/taches'), corps,
      { headers: await this.headers(id), observe: 'response' }));
    const tache = reponse.headers.get('Location')?.split('/').pop();
    if (!reponse.body || !tache) throw new Error("Impossible de retrouver la tâche créée.");
    return { tableau: reponse.body, tache };
  }

  async ajouterPieceJointe(id: number, tache: string, fichier: File): Promise<Tableau> {
    return firstValueFrom(this.http.post<Tableau>(this.url(id, `/taches/${tache}/pieces-jointes`), fichier, {
      headers: { ...await this.headers(id), 'Content-Type': 'application/octet-stream' },
      params: { nom: fichier.name },
    }));
  }

  async modifier(id: number, methode: 'POST' | 'PUT' | 'PATCH' | 'DELETE', chemin: string, corps?: object): Promise<Tableau> {
    const headers = chemin.startsWith('/taches') ? await this.headers(id) : {};
    return firstValueFrom(this.http.request<Tableau>(methode, this.url(id, chemin), { body: corps, headers }));
  }
}

export function messageKanban(erreur: unknown): string {
  if (erreur instanceof HttpErrorResponse) {
    return erreur.error?.detail ?? ({
      0: 'Le serveur est inaccessible.',
      401: 'Connectez-vous pour effectuer cette action.',
      403: 'Vous ne disposez pas des droits nécessaires.',
      404: 'Cette ressource est indisponible.',
      413: 'Chaque fichier doit peser au plus 1 Mo.',
    } as Record<number, string>)[erreur.status] ?? 'La requête Kanban a échoué.';
  }
  return erreur instanceof Error ? erreur.message : 'La requête Kanban a échoué.';
}

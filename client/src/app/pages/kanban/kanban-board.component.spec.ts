import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { BenevoleSessionService } from '../../services/benevole-session.service';
import { Tableau } from './kanban-api.service';
import { KanbanBoardComponent } from './kanban-board.component';

describe('Commentaires du Kanban', () => {
  const url = `${environment.url}kanban/42`;
  const commentaires = `${url}/taches/salle/commentaires`;
  const tableau: Tableau = {
    actif: true, administrationEvenement: false, role: 'LECTEUR', peutCommenter: false, revision: 1,
    description: '', colonneInitiale: 'a-faire', colonnes: [{ id: 'a-faire', nom: 'À faire', couleur: '#64748b' }],
    types: [], personnes: [], assignables: [], benevoles: [], taches: [{
      id: 'salle', titre: 'Préparer la salle', description: '', colonne: 'a-faire', type: null,
      responsable: null, createur: null, echeance: null, version: 1, photos: [], piecesJointes: [], nombreCommentaires: 0,
    }],
  };

  function ouvrirTache(email: string | null) {
    TestBed.configureTestingModule({
      imports: [KanbanBoardComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { authorizationHeader: () => null } },
        { provide: BenevoleSessionService, useValue: { getEmail: () => email } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(KanbanBoardComponent);
    const page: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('eventId', 42);
    fixture.detectChanges();
    if (email) {
      const session = http.expectOne({ method: 'POST', url: `${url}/session` });
      expect(session.request.body).toEqual({ email });
      session.flush({ value: 'session-kanban', expiresAt: Math.floor(Date.now() / 1000) + 60 });
    }
    flushMicrotasks();
    http.expectOne({ method: 'GET', url }).flush({ ...tableau, peutCommenter: !!email });
    flushMicrotasks();
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('.task-title')!.click();
    http.expectOne({ method: 'GET', url: commentaires }).flush([]);
    flushMicrotasks();
    fixture.detectChanges();
    flushMicrotasks();
    return { fixture, http, page };
  }

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('permet à un bénévole lecteur de publier un commentaire', fakeAsync(() => {
    const { fixture, http, page } = ouvrirTache('camille@example.test');
    expect(page.textContent).not.toContain('Ajouter une tâche');
    const champ = page.querySelector<HTMLTextAreaElement>('#kanban-commentaire')!;
    champ.value = 'La salle est prête';
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const publier = champ.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(publier.disabled).toBeFalse();
    publier.click();
    flushMicrotasks();

    const publication = http.expectOne({ method: 'POST', url: commentaires });
    expect(publication.request.headers.get('X-Kanban-Session')).toBe('session-kanban');
    expect(publication.request.body).toEqual({ texte: 'La salle est prête' });
    publication.flush({ ...tableau, peutCommenter: true, taches: [{ ...tableau.taches[0], nombreCommentaires: 1 }] });
    flushMicrotasks();
    http.expectOne({ method: 'GET', url: commentaires }).flush([
      { id: 'avis', auteur: 'Camille Martin', texte: 'La salle est prête', date: '2026-12-30T12:00:00Z' },
    ]);
    flushMicrotasks();
    fixture.detectChanges();
    expect(page.querySelector('.kanban-comment')?.textContent).toContain('La salle est prête');
  }));

  it('masque le formulaire pour un lecteur anonyme', fakeAsync(() => {
    const { page } = ouvrirTache(null);
    expect(page.querySelector('dialog[open]')?.textContent).toContain('Commentaires');
    expect(page.querySelector('#kanban-commentaire')).toBeNull();
  }));
});

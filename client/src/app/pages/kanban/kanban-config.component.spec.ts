import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TransmissionService } from '../../services/transmission.service';
import { Tableau } from './kanban-api.service';
import { KanbanConfigComponent } from './kanban-config.component';

describe('Paramétrage Kanban', () => {
  it('ajoute une colonne avec la révision du tableau et préserve le réglage de visibilité en cours', async () => {
    TestBed.configureTestingModule({
      imports: [KanbanConfigComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(), TransmissionService,
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 42 })) } },
      ],
    });
    const fixture = TestBed.createComponent(KanbanConfigComponent);
    const http = TestBed.inject(HttpTestingController);
    const url = `${environment.url}kanban/42`;
    const tableau: Tableau = {
      actif: true, administrationEvenement: true, role: 'GESTIONNAIRE', revision: 3,
      description: '', colonneInitiale: 'a-faire',
      colonnes: [{ id: 'a-faire', nom: 'À faire', couleur: '#64748b', finale: false }],
      types: [], taches: [], personnes: [], assignables: [], benevoles: [], progression: 0,
    };
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: `${url}/configuration` }).flush(tableau);
    await fixture.whenStable();
    http.expectOne(`${environment.url}evenement/getById?id=42`).flush({ id: 42 });
    fixture.detectChanges();
    await fixture.whenStable();

    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('textarea[name="description"]')).toBeNull();
    const actif = page.querySelector<HTMLInputElement>('input[name="actif"]')!;
    actif.click();
    const bouton = Array.from(page.querySelectorAll('button'))
      .find(element => element.textContent?.trim() === 'Ajouter une colonne');
    bouton!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const nom = page.querySelector<HTMLInputElement>('input[name="nom"]')!;
    nom.value = 'En validation';
    nom.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    nom.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const ajout = http.expectOne({ method: 'POST', url: `${url}/colonnes` });
    const colonne = { id: 'validation', nom: 'En validation', couleur: '#64748b', finale: false };
    expect(ajout.request.body).toEqual({ nom: colonne.nom, couleur: colonne.couleur, finale: false, revision: 3 });
    ajout.flush({ ...tableau, revision: 4, colonnes: [...tableau.colonnes, colonne] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('input[name="nom"]')).toBeNull();
    expect(page.querySelector('select[name="colonne"]')?.textContent).toContain(colonne.nom);
    expect(actif.checked).toBeFalse();
    http.verify();
  });
});

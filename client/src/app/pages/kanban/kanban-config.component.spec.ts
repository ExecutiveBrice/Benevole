import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TransmissionService } from '../../services/transmission.service';
import { Tableau } from './kanban-api.service';
import { KanbanConfigComponent } from './kanban-config.component';

describe('Paramétrage Kanban', () => {
  const url = `${environment.url}kanban/42`;
  const tableau: Tableau = {
    actif: true, administrationEvenement: true, role: 'GESTIONNAIRE', peutCommenter: true, revision: 3,
    description: 'Préparation du festival', colonneInitiale: 'a-faire',
    colonnes: [
      { id: 'a-faire', nom: 'À faire', couleur: '#64748b' },
      { id: 'en-cours', nom: 'En cours', couleur: '#2563eb' },
      { id: 'termine', nom: 'Terminé', couleur: '#15803d' },
    ],
    types: [], taches: [], personnes: [], assignables: [], benevoles: [],
  };
  let fixture: ComponentFixture<KanbanConfigComponent>;
  let http: HttpTestingController;
  let page: HTMLElement;
  const bouton = (libelle: string) => Array.from(page.querySelectorAll('button'))
    .find(element => element.textContent?.trim() === libelle);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [KanbanConfigComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(), TransmissionService,
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 42 })) } },
      ],
    });
    fixture = TestBed.createComponent(KanbanConfigComponent);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: `${url}/configuration` }).flush(tableau);
    await fixture.whenStable();
    http.expectOne(`${environment.url}evenement/getById?id=42`).flush({ id: 42 });
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('enregistre immédiatement l’activation ou la désactivation du tableau', async () => {
    const activer = bouton('Activer le tableau de suivi')!;
    const desactiver = bouton('Désactiver le tableau de suivi')!;
    const entete = page.querySelector('h1')!.closest('header')!;
    expect(activer.closest('header')).toBe(entete);
    expect(desactiver.closest('header')).toBe(entete);
    expect(Array.from(page.querySelectorAll('h2')).some(titre => titre.textContent?.trim() === 'Tableau')).toBeFalse();
    expect(page.textContent).not.toContain('Paramètres à jour.');
    expect(page.querySelector('input[name="actif"]')).toBeNull();
    expect(bouton('Enregistrer le tableau')).toBeUndefined();
    expect(activer.disabled).toBeTrue();
    expect(desactiver.disabled).toBeFalse();

    desactiver.click();
    const desactivation = http.expectOne({ method: 'PUT', url: `${url}/configuration` });
    expect(desactivation.request.body).toEqual({ actif: false, description: tableau.description, revision: 3 });
    fixture.detectChanges();
    expect(activer.disabled).toBeTrue();
    expect(desactiver.disabled).toBeTrue();

    desactivation.flush({ ...tableau, actif: false, revision: 4 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(activer.disabled).toBeFalse();
    expect(desactiver.disabled).toBeTrue();

    activer.click();
    const activation = http.expectOne({ method: 'PUT', url: `${url}/configuration` });
    expect(activation.request.body).toEqual({ actif: true, description: tableau.description, revision: 4 });
    activation.flush({ ...tableau, revision: 5 });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(activer.disabled).toBeTrue();
    expect(desactiver.disabled).toBeFalse();
    expect(page.textContent).not.toContain('Paramètres à jour.');
  });

  it('affiche les colonnes par défaut et permet de choisir celle des nouvelles tâches', async () => {
    expect(page.querySelector('textarea[name="description"]')).toBeNull();
    expect(page.querySelector('select[name="colonne"]')).toBeNull();
    const boutonColonne = (libelle: string) => page.querySelector<HTMLButtonElement>(`button[aria-label="${libelle}"]`)!;
    for (const colonne of tableau.colonnes) {
      expect(boutonColonne(`Modifier la colonne « ${colonne.nom} »`)).not.toBeNull();
      expect(boutonColonne(`Supprimer la colonne « ${colonne.nom} »`)).not.toBeNull();
    }
    const ligneColonne = (nom: string) => boutonColonne(`Modifier la colonne « ${nom} »`).closest('li')!;
    expect(ligneColonne('À faire').textContent).toContain('Nouvelles tâches');
    bouton('Ajouter une colonne')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const nom = page.querySelector<HTMLInputElement>('input[name="nom"]')!;
    nom.value = 'En validation';
    nom.dispatchEvent(new Event('input'));
    const ajouterCommeInitiale = nom.form!.querySelector<HTMLInputElement>('input[name="initiale"]')!;
    expect(ajouterCommeInitiale.checked).toBeFalse();
    ajouterCommeInitiale.click();
    fixture.detectChanges();
    nom.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const ajout = http.expectOne({ method: 'POST', url: `${url}/colonnes` });
    const colonne = { id: 'validation', nom: 'En validation', couleur: '#64748b' };
    expect(ajout.request.body).toEqual({ nom: colonne.nom, couleur: colonne.couleur, initiale: true, revision: 3 });
    const apresAjout = { ...tableau, revision: 4, colonneInitiale: colonne.id, colonnes: [...tableau.colonnes, colonne] };
    ajout.flush(apresAjout);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('input[name="nom"]')).toBeNull();
    expect(ligneColonne('En validation').textContent).toContain('Nouvelles tâches');
    expect(ligneColonne('À faire').textContent).not.toContain('Nouvelles tâches');

    boutonColonne('Modifier la colonne « Terminé »').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const edition = page.querySelector<HTMLInputElement>('input[name="nomColonne"]')!;
    const couleur = page.querySelector<HTMLInputElement>('input[name="couleurColonne"]')!;
    expect(edition.value).toBe('Terminé');
    expect(couleur.value).toBe('#15803d');
    edition.value = 'Livré';
    edition.dispatchEvent(new Event('input'));
    couleur.value = '#9333ea';
    couleur.dispatchEvent(new Event('input'));
    const modifierCommeInitiale = edition.form!.querySelector<HTMLInputElement>('input[name="initiale"]')!;
    expect(modifierCommeInitiale.checked).toBeFalse();
    modifierCommeInitiale.click();
    fixture.detectChanges();
    edition.form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const modification = http.expectOne({ method: 'PUT', url: `${url}/colonnes/termine` });
    expect(modification.request.body).toEqual({ nom: 'Livré', couleur: '#9333ea', initiale: true, revision: 4 });
    const apresModification = {
      ...apresAjout, revision: 5, colonneInitiale: 'termine',
      colonnes: apresAjout.colonnes.map(item => item.id === 'termine' ? { ...item, nom: 'Livré', couleur: '#9333ea' } : item),
    };
    modification.flush(apresModification);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(ligneColonne('Livré').textContent).toContain('Nouvelles tâches');
    expect(ligneColonne('En validation').textContent).not.toContain('Nouvelles tâches');

    boutonColonne('Modifier la colonne « Livré »').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const initiale = page.querySelector<HTMLInputElement>('input[name="initiale"]')!;
    expect(initiale.checked).toBeTrue();
    expect(initiale.disabled).toBeTrue();
    initiale.form!.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    fixture.detectChanges();

    spyOn(window, 'confirm').and.returnValue(true);
    boutonColonne('Supprimer la colonne « En validation »').click();
    expect(window.confirm).toHaveBeenCalledWith('Supprimer la colonne « En validation » ?');
    const retrait = http.expectOne({ method: 'DELETE', url: `${url}/colonnes/validation?revision=5` });
    const apresRetrait = { ...apresModification, revision: 6, colonnes: apresModification.colonnes.filter(item => item.id !== 'validation') };
    retrait.flush(apresRetrait);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(boutonColonne('Supprimer la colonne « En validation »')).toBeNull();
    expect(ligneColonne('Livré').textContent).toContain('Nouvelles tâches');
  });
});

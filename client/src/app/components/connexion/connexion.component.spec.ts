import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Benevole, Croisement, Evenement } from '../../models';
import { BenevoleService, BenevoleSessionService, ToastService, TransmissionService } from '../../services';
import { PushNotificationService } from '../../services/push-notification.service';
import { environment } from '../../../environments/environment';
import { ConnexionComponent } from './connexion.component';

describe('Récapitulatif des créneaux', () => {
  let fixture: ComponentFixture<ConnexionComponent>;
  let requests: HttpTestingController;
  let transmission: TransmissionService;
  let benevole: Benevole;

  function choix(id: number, type: number, nom: string, standOrdre = 1, creneauOrdre = 1): Croisement {
    return Object.assign(new Croisement(), {
      id, stand: { id: type * 10 + standOrdre, type, nom, ordre: standOrdre },
      creneau: { id, ordre: creneauOrdre, plage: `${creneauOrdre + 8}h – ${creneauOrdre + 9}h` }
    });
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConnexionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), BenevoleService,
        TransmissionService, ToastService,
        { provide: BenevoleSessionService, useValue: { getEmail: () => null, saveEmail: () => {} } },
        { provide: PushNotificationService, useValue: {} }]
    }).compileComponents();
    fixture = TestBed.createComponent(ConnexionComponent);
    requests = TestBed.inject(HttpTestingController);
    transmission = TestBed.inject(TransmissionService);
    fixture.componentRef.setInput('evenement', Object.assign(new Evenement(), { id: 1 }));
    benevole = Object.assign(new Benevole(), { id: 2, prenom: 'Camille', email: 'camille@example.org' });
    fixture.componentRef.setInput('benevole', benevole);
    fixture.componentInstance.userExist = true;
    fixture.detectChanges();
  });

  afterEach(() => requests.verify());

  function textes(selector: string): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll(selector),
      (element: any) => element.textContent.trim());
  }

  it('reprend les catégories et le tri du planning sans dupliquer les besoins ni modifier les données', () => {
    const selection = [
      choix(1, 6, 'Rangement'), choix(2, 2, 'Buvette', 2),
      choix(3, 1, 'tous'), choix(4, 5, 'Installation'),
      choix(5, 2, 'Accueil', 1, 2), { ...choix(6, 2, 'Accueil'), besoin: true }
    ];
    fixture.componentRef.setInput('benevole', { ...benevole, croisements: selection });
    fixture.detectChanges();

    expect(textes('.recap-category-header h4')).toEqual([
      'Les préparatifs', 'Les stands', 'Les dispos', 'Les postparatifs'
    ]);
    expect(textes('.recap-count')).toEqual(['1', '3', '1', '1']);
    expect(textes('.recap-stand-name')).toEqual([
      'Installation', 'Accueil', 'Buvette', 'N’importe quel stand', 'Rangement'
    ]);
    const accueil = fixture.nativeElement.querySelectorAll('.recap-stand')[1];
    expect(Array.from(accueil.querySelectorAll('.recap-time'), (element: any) => element.textContent.trim()))
      .toEqual(['9h – 10h', '10h – 11h']);
    expect(textes('.recap-slot').length).toBe(6);
    expect(textes('.recap-need')).toEqual(['Besoin']);
    expect(textes('.recap-total')).toEqual(['6 créneaux']);
    expect(selection.map(croisement => croisement.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('actualise les groupes depuis le planning et retire le créneau associé au bouton', () => {
    const croisement = choix(7, 2, 'Accueil');
    transmission.benevoleTransmission({ ...benevole, croisements: [croisement] });
    fixture.detectChanges();
    expect(textes('.recap-total')).toEqual(['1 créneau']);

    const bouton: HTMLButtonElement = fixture.nativeElement.querySelector('.recap-remove');
    expect(bouton.getAttribute('aria-label')).toContain('9h – 10h — Accueil');
    bouton.click();
    requests.expectOne(`${environment.url}benevole/removeToCroisement?benevoleId=2&croisementId=7`)
      .flush({ ...benevole, croisements: [] });
    fixture.detectChanges();

    expect(textes('.recap-category')).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Ajoutez un moment de bénévolat');
  });

  it('conserve les créneaux d’une catégorie inconnue et vide les groupes à la déconnexion', () => {
    transmission.benevoleTransmission({ ...benevole, croisements: [choix(8, 9, 'Autre mission')] });
    fixture.detectChanges();
    expect(textes('.recap-category-header h4')).toEqual(['Autres créneaux']);

    fixture.componentRef.setInput('benevole', undefined);
    fixture.detectChanges();
    expect(textes('.recap-slot')).toEqual([]);
    expect(fixture.componentInstance.groupesCreneaux).toEqual([]);
  });
});

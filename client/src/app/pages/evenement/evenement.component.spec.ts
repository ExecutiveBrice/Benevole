import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { DernierEvenementService, EvenementService, TransmissionService } from '../../services';
import { EvenementComponent } from './evenement.component';

describe('EvenementComponent', () => {
  let fixture: ComponentFixture<EvenementComponent>;
  let http: HttpTestingController;
  let url: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EvenementComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        EvenementService, TransmissionService,
        { provide: DernierEvenementService, useValue: { save: jasmine.createSpy('save') } },
        { provide: ActivatedRoute, useValue: {
          paramMap: of(convertToParamMap({ id: 42 })), snapshot: { queryParamMap: convertToParamMap({}) },
        } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    url = TestBed.inject(EvenementService).apiUrl;
    fixture = TestBed.createComponent(EvenementComponent);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  for (const [messagePlanningMasque, messageAttendu] of [
    ['Les inscriptions ouvriront lundi.', 'Les inscriptions ouvriront lundi.'],
    ['   ', 'Le planning est temporairement indisponible.'],
  ]) {
    it(`remplace le planning masqué par « ${messageAttendu} »`, () => {
      http.expectOne(`${url}/getById?id=42`).flush({ id: 42, planningMasque: true, messagePlanningMasque });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('app-planning')).toBeNull();
      expect(fixture.nativeElement.querySelector('.planning-hidden-message')?.textContent?.trim()).toBe(messageAttendu);
      expect(fixture.nativeElement.querySelector('app-connexion')).not.toBeNull();
    });
  }

  it('utilise le statut de verrouillage renvoyé avec l’événement', () => {
    http.expectOne({ method: 'GET', url: `${url}/getById?id=42` })
      .flush({ id: 42, lock: true, couleurFond: '#ffffff' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('bloqué temporairement');
  });

  it('affiche un message si l’événement a été supprimé', () => {
    http.expectOne(`${url}/getById?id=42`).flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('introuvable');
  });

  it('affiche un message si le serveur échoue', () => {
    http.expectOne(`${url}/getById?id=42`).flush(null, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger');
  });
});

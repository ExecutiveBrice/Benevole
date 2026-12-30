import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { EvenementService } from '../../services/evenement.service';
import { TransmissionService } from '../../services/transmission.service';
import { ConfigurationSondage } from './sondage-api.service';
import { SondageConfigComponent } from './sondage-config.component';

describe('Paramétrage du sondage', () => {
  const url = `${environment.url}sondages/42/configuration`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SondageConfigComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(), EvenementService, TransmissionService,
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 42 })) } },
      ],
    });
  });

  it('préremplit les trois questions d’un nouveau sondage et les enregistre', async () => {
    const fixture = TestBed.createComponent(SondageConfigComponent);
    const http = TestBed.inject(HttpTestingController);
    const page: HTMLElement = fixture.nativeElement;
    const configuration: ConfigurationSondage = {
      actif: false, version: null, editions: [], questionnaire: { questions: [] },
    };

    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(configuration);
    http.expectOne(`${environment.url}evenement/getById?id=42`).flush({ id: 42 });
    fixture.detectChanges();
    await fixture.whenStable();

    const intitules = page.querySelectorAll<HTMLInputElement>('input[id^="libelle-"]');
    expect(Array.from(intitules, intitule => intitule.value)).toEqual([
      'Êtes-vous content de l’événement ?',
      'Quels aspects de l’événement étaient adaptés à vos attentes ?',
      'Commentaire',
    ]);

    const enregistrer = page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(enregistrer.disabled).toBeFalse();
    enregistrer.click();

    const enregistrement = http.expectOne({ method: 'PUT', url });
    const questionnaire = {
      questions: [
        { libelle: intitules[0].value, type: 'CHOIX_UNIQUE', obligatoire: true, choix: ['Oui', 'Non'] },
        {
          libelle: intitules[1].value,
          type: 'CHOIX_MULTIPLES',
          obligatoire: false,
          choix: ['Horaires adaptés', 'Tarifs adaptés', 'Animations adaptées'],
        },
        { libelle: intitules[2].value, type: 'REPONSE_LIBRE', obligatoire: false, choix: [] },
      ],
    };
    expect(enregistrement.request.body).toEqual({ version: null, actifInitial: false, actif: false, questionnaire });
    enregistrement.flush({ ...configuration, version: 3, questionnaire });
    fixture.detectChanges();
    expect(page.querySelector('form [role="status"]')?.textContent?.trim()).toBe('Sondage enregistré.');
    http.verify();
  });

  it('active et désactive immédiatement le questionnaire enregistré en conservant le brouillon', async () => {
    const fixture = TestBed.createComponent(SondageConfigComponent);
    const http = TestBed.inject(HttpTestingController);
    const page: HTMLElement = fixture.nativeElement;
    const configuration: ConfigurationSondage = {
      actif: false, version: 3, editions: [],
      questionnaire: {
        questions: [{ libelle: 'Reviendrez-vous ?', type: 'CHOIX_UNIQUE', obligatoire: true, choix: ['Oui', 'Non'] }],
      },
    };

    fixture.detectChanges();
    http.expectOne({ method: 'GET', url }).flush(configuration);
    http.expectOne(`${environment.url}evenement/getById?id=42`).flush({ id: 42 });
    fixture.detectChanges();
    await fixture.whenStable();

    const boutons = Array.from(page.querySelectorAll<HTMLButtonElement>('header button'));
    const activer = boutons.find(bouton => bouton.textContent.trim() === 'Activer le sondage')!;
    const desactiver = boutons.find(bouton => bouton.textContent.trim() === 'Désactiver le sondage')!;
    const question = page.querySelector<HTMLInputElement>('#libelle-0')!;
    expect(page.querySelectorAll('input[id^="libelle-"]').length).toBe(1);
    expect(page.querySelector('input[name="actif"], input[name="titre"], textarea[name="description"]')).toBeNull();
    expect(activer.disabled).toBeFalse();
    expect(desactiver.disabled).toBeTrue();

    question.value = 'Votre avis sur le festival ?';
    question.dispatchEvent(new Event('input'));
    activer.click();
    const activation = http.expectOne({ method: 'PUT', url });
    expect(activation.request.body).toEqual({
      version: 3, actifInitial: false, actif: true, questionnaire: configuration.questionnaire,
    });
    fixture.detectChanges();
    expect(activer.disabled).toBeTrue();
    expect(desactiver.disabled).toBeTrue();

    activation.flush({ ...configuration, actif: true });
    fixture.detectChanges();
    expect(activer.disabled).toBeTrue();
    expect(desactiver.disabled).toBeFalse();
    expect(question.value).toBe('Votre avis sur le festival ?');

    desactiver.click();
    const desactivation = http.expectOne({ method: 'PUT', url });
    expect(desactivation.request.body).toEqual({
      version: 3, actifInitial: true, actif: false, questionnaire: configuration.questionnaire,
    });
    desactivation.flush(configuration);
    fixture.detectChanges();
    expect(activer.disabled).toBeFalse();
    expect(desactiver.disabled).toBeTrue();
    expect(question.value).toBe('Votre avis sur le festival ?');
    http.verify();
  });
});

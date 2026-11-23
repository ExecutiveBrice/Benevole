import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { AdministrateurConnecte } from '../services/administrateur.service';
import { AuthService } from '../services/auth.service';
import { accesEvenement } from './acces-evenement.guard';
import { accesGlobal } from './acces-global.guard';

@Component({ standalone: true, template: '' })
class PageTestComponent {}

describe('Droits d’accès aux routes de gestion', () => {
  let auth: jasmine.SpyObj<AuthService>;
  let requests: HttpTestingController;
  let harness: RouterTestingHarness;
  const administrateur: AdministrateurConnecte = {
    id: 1, username: 'admin@example.org', enabled: true, superadmin: false, evenementIds: [1, 3]
  };
  const pagesEvenement = ['', '/majconfig', '/majstands', '/majcreneaux', '/stands', '/benevoles'];

  beforeEach(async () => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['isAuthenticated']);
    auth.isAuthenticated.and.returnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: ':id/gestion', component: PageTestComponent, canActivate: [accesEvenement] },
          { path: ':id/gestion/:page', component: PageTestComponent, canActivate: [accesEvenement] },
          { path: 'evenements/management', component: PageTestComponent, canActivate: [accesGlobal] },
          { path: ':id', component: PageTestComponent },
          { path: '', component: PageTestComponent }
        ]),
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: auth }
      ]
    });
    requests = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => requests.verify());

  for (const page of pagesEvenement) {
    const chemin = (id: number) => `/${id}/gestion${page}`;

    it(`autorise un évènement attribué sur /gestion${page}`, fakeAsync(() => {
      harness.navigateByUrl(chemin(3));
      flushMicrotasks();
      requests.expectOne(`${environment.url}administrateurs/moi`).flush(administrateur);
      flushMicrotasks();
      expect(TestBed.inject(Router).url).toBe(chemin(3));
    }));

    it(`refuse un autre évènement, même avec connexion=1, sur /gestion${page}`, fakeAsync(() => {
      harness.navigateByUrl(chemin(2) + '?connexion=1');
      flushMicrotasks();
      requests.expectOne(`${environment.url}administrateurs/moi`).flush(administrateur);
      flushMicrotasks();
      expect(TestBed.inject(Router).url).toBe('/2');
    }));
  }

  it('réévalue les affectations en passant d’un évènement à un autre', fakeAsync(() => {
    harness.navigateByUrl('/1/gestion/majconfig');
    flushMicrotasks();
    requests.expectOne(`${environment.url}administrateurs/moi`).flush(administrateur);
    flushMicrotasks();
    harness.navigateByUrl('/2/gestion/majconfig');
    flushMicrotasks();
    requests.expectOne(`${environment.url}administrateurs/moi`).flush(administrateur);
    flushMicrotasks();
    expect(TestBed.inject(Router).url).toBe('/2');
  }));

  for (const url of ['/2/gestion/majconfig', '/evenements/management']) {
    it(`autorise un super-administrateur sur ${url}`, fakeAsync(() => {
      harness.navigateByUrl(url);
      flushMicrotasks();
      requests.expectOne(`${environment.url}administrateurs/moi`).flush({ ...administrateur, superadmin: true, evenementIds: [] });
      flushMicrotasks();
      expect(TestBed.inject(Router).url).toBe(url);
    }));

    for (const status of [0, 401, 403, 500]) {
      it(`refuse ${url} si la vérification échoue (${status})`, fakeAsync(() => {
        harness.navigateByUrl(url);
        flushMicrotasks();
        const request = requests.expectOne(`${environment.url}administrateurs/moi`);
        if (status === 0) {
          request.error(new ProgressEvent('error'));
        } else {
          request.flush({}, { status, statusText: 'Erreur' });
        }
        flushMicrotasks();
        expect(TestBed.inject(Router).url).toBe(url.startsWith('/2/') ? '/2' : '/?liste=1');
      }));
    }

    it(`refuse un compte désactivé sur ${url}`, fakeAsync(() => {
      harness.navigateByUrl(url);
      flushMicrotasks();
      requests.expectOne(`${environment.url}administrateurs/moi`).flush({ ...administrateur, superadmin: true, enabled: false });
      flushMicrotasks();
      expect(TestBed.inject(Router).url).not.toBe(url);
    }));
  }

  it('refuse la page globale à un administrateur d’évènement', fakeAsync(() => {
    harness.navigateByUrl('/evenements/management?connexion=1');
    flushMicrotasks();
    requests.expectOne(`${environment.url}administrateurs/moi`).flush(administrateur);
    flushMicrotasks();
    expect(TestBed.inject(Router).url).toBe('/?liste=1');
  }));

  it('laisse ouvrir les connexions sans session', fakeAsync(() => {
    auth.isAuthenticated.and.returnValue(false);
    harness.navigateByUrl('/1/gestion?connexion=1');
    flushMicrotasks();
    expect(TestBed.inject(Router).url).toBe('/1/gestion?connexion=1');
    harness.navigateByUrl('/evenements/management');
    flushMicrotasks();
    expect(TestBed.inject(Router).url).toBe('/evenements/management');
    requests.expectNone(`${environment.url}administrateurs/moi`);
  }));

  it('refuse les autres pages de gestion sans session', fakeAsync(() => {
    auth.isAuthenticated.and.returnValue(false);
    for (const page of pagesEvenement) {
      harness.navigateByUrl(`/1/gestion${page}`);
      flushMicrotasks();
      expect(TestBed.inject(Router).url).toBe('/1');
    }
    requests.expectNone(`${environment.url}administrateurs/moi`);
  }));
});

import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { AdministrateurService, AuthService, BenevoleSessionService, DemandeCreationEvenementService, EvenementService, MailService, ToastService } from '../../services';
import { GestionEvenementsComponent } from './gestionEvenements.component';
import { jwtAuthenticationInterceptor } from '../../services/auth.interceptor';
import { environment } from '../../../environments/environment';
import { BootstrapModalService } from '../../services/bootstrap-modal.service';

describe('Session sur le paramétrage global', () => {
  let component: GestionEvenementsComponent;
  let auth: jasmine.SpyObj<AuthService>;
  let administrators: jasmine.SpyObj<AdministrateurService>;
  let dialog: jasmine.SpyObj<BootstrapModalService>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    auth = jasmine.createSpyObj('AuthService', ['isAuthenticated', 'logout']);
    auth.isAuthenticated.and.returnValue(true);
    administrators = jasmine.createSpyObj('AdministrateurService', ['moi', 'mesEvenements']);
    administrators.mesEvenements.and.returnValue(of([]));
    dialog = jasmine.createSpyObj('BootstrapModalService', ['open']);
    router = jasmine.createSpyObj('Router', ['navigate']);
    TestBed.configureTestingModule({ providers: [
      { provide: BootstrapModalService, useValue: dialog },
      { provide: MailService, useValue: jasmine.createSpyObj('MailService', ['getQuota']) },
    ] });
    component = TestBed.runInInjectionContext(() => new GestionEvenementsComponent(
      new ToastService(), {} as ActivatedRoute, router, {} as EvenementService, auth, administrators, {} as DemandeCreationEvenementService
    ));
  });

  it('refuse la page globale à un administrateur d’évènement', () => {
    administrators.moi.and.returnValue(of({ id: 1, username: 'admin@example.org', superadmin: false, enabled: true, evenementIds: [1] }));
    component.ngOnInit();
    expect(component.authorize).toBeFalse();
    expect(component.superadmin).toBeFalse();
    expect(administrators.mesEvenements).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/'], { queryParams: { liste: '1' } });
    expect(auth.logout).not.toHaveBeenCalled();
    expect(dialog.open).not.toHaveBeenCalled();
  });

  it('vérifie aussi les droits après la boîte de connexion globale', () => {
    auth.isAuthenticated.and.returnValue(false);
    dialog.open.and.returnValue({ afterClosed: () => of(true) } as any);
    administrators.moi.and.returnValue(of({ id: 1, username: 'admin@example.org', superadmin: false, enabled: true, evenementIds: [1] }));
    component.ngOnInit();
    expect(component.authorize).toBeFalse();
    expect(administrators.mesEvenements).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/'], { queryParams: { liste: '1' } });
  });

  it('conserve la session si le serveur est temporairement inaccessible', () => {
    administrators.moi.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    component.ngOnInit();
    expect(component.verificationEnCours).toBeFalse();
    expect(auth.logout).not.toHaveBeenCalled();
    expect(dialog.open).not.toHaveBeenCalled();
  });
});

describe('Parcours complet de connexion au paramétrage global', () => {
  let requests: HttpTestingController;
  const administrator = { id: 1, username: 'admin@example.org', superadmin: true, enabled: true, evenementIds: [] };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestionEvenementsComponent],
      providers: [
        provideHttpClient(withInterceptors([jwtAuthenticationInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideNoopAnimations(),
        { provide: BootstrapModalService, useValue: { open: () => ({ afterClosed: () => of() }) } }
      ]
    }).overrideComponent(GestionEvenementsComponent, {
      set: { providers: [{ provide: EvenementService, useValue: { getAll: () => of([]) } }] }
    }).compileComponents();
    requests = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).logout();
  });

  afterEach(() => {
    requests.verify();
    TestBed.inject(AuthService).logout();
  });

  it('demande une connexion avant d’afficher la page protégée', () => {
    const fixture = TestBed.createComponent(GestionEvenementsComponent);
    fixture.autoDetectChanges();
    expect(fixture.componentInstance.connexionDialogOpen).toBeTrue();
    fixture.destroy();
  });

  it('enregistre le plafond quotidien depuis le formulaire super-administrateur', async () => {
    spyOn(TestBed.inject(BenevoleSessionService), 'saveEmail');
    TestBed.inject(AuthService).login(administrator.username, 'mot-de-passe-de-test').subscribe();
    requests.expectOne(`${environment.url}auth/connexion`).flush({
      token: 'jeton-de-test', expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });
    const fixture = TestBed.createComponent(GestionEvenementsComponent);
    fixture.detectChanges();
    requests.expectOne(`${environment.url}administrateurs/moi`).flush(administrator);
    requests.expectOne(`${environment.url}administrateurs/moi/evenements`).flush([]);
    requests.expectOne(`${environment.url}demandes-evenements`).flush([]);
    const lecture = requests.expectOne({ method: 'GET', url: `${environment.url}email/quota` });
    expect(lecture.request.headers.get('Authorization')).toBe('Bearer jeton-de-test');
    lecture.flush({ maximum: null, restants: null });
    fixture.detectChanges();
    await fixture.whenStable();
    const plafond: HTMLInputElement = fixture.nativeElement.querySelector('#maximumMails');
    const formulaire = plafond.form!;
    expect(formulaire.querySelector('input[type="date"]')).toBeNull();
    plafond.value = '200';
    plafond.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    formulaire.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const miseAJour = requests.expectOne({ method: 'PUT', url: `${environment.url}email/quota` });
    expect(miseAJour.request.body).toEqual({ maximum: 200 });
    miseAJour.flush({ maximum: 200, restants: 187 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('187 / 200');
    expect(fixture.nativeElement.textContent).toContain('Renouvellement chaque jour à minuit');
  });
});

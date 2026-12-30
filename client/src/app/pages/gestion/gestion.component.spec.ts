import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService, MailService, QuotaMail, ToastService, TransmissionService } from '../../services';
import { BootstrapModalService } from '../../services/bootstrap-modal.service';
import { GestionComponent } from './gestion.component';

describe('Droits après connexion à un évènement', () => {
  let component: GestionComponent;
  let requests: HttpTestingController;
  let router: jasmine.SpyObj<Router>;
  let fermeture: Subject<boolean>;

  beforeEach(() => {
    fermeture = new Subject<boolean>();
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: BootstrapModalService, useValue: { open: () => ({ afterClosed: () => fermeture }) } }
      ]
    });
    requests = TestBed.inject(HttpTestingController);
    const auth = jasmine.createSpyObj<AuthService>('AuthService', ['isAuthenticated']);
    auth.isAuthenticated.and.returnValue(false);
    const route = { snapshot: { paramMap: convertToParamMap({ id: '2' }), queryParamMap: convertToParamMap({ connexion: '1' }) } } as ActivatedRoute;
    component = TestBed.runInInjectionContext(() => new GestionComponent(
      route, new ToastService(), router, {} as never, auth, {} as never, {} as never,
      {} as never, {} as never, {} as never, {} as never, {} as never, {} as never, new FormBuilder()
    ));
    spyOn(component, 'loadPage');
    component.ngOnInit();
  });

  afterEach(() => {
    requests.verify();
    component.editor.destroy();
  });

  for (const autorise of [true, false]) {
    it(`${autorise ? 'ouvre' : 'refuse'} la gestion selon les affectations du compte connecté`, () => {
      fermeture.next(true);
      expect(component.authorize).toBeFalse();
      expect(component.loadPage).not.toHaveBeenCalled();
      requests.expectOne(`${environment.url}administrateurs/moi`).flush({
        id: 1, username: 'admin@example.org', enabled: true, superadmin: false, evenementIds: autorise ? [2] : [1]
      });
      expect(component.authorize).toBe(autorise);
      if (autorise) {
        expect(component.loadPage).toHaveBeenCalledTimes(1);
        expect(router.navigate).not.toHaveBeenCalled();
      } else {
        expect(component.loadPage).not.toHaveBeenCalled();
        expect(router.navigate).toHaveBeenCalledWith(['/', 2]);
      }
    });
  }

  it('refuse de charger la gestion si la vérification des droits échoue', () => {
    fermeture.next(true);
    requests.expectOne(`${environment.url}administrateurs/moi`).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(component.authorize).toBeFalse();
    expect(component.loadPage).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/', 2]);
  });
});

describe('Envoi des e-mails de gestion', () => {
  it('transmet les identifiants sélectionnés et affiche le bilan partiel', async () => {
    TestBed.configureTestingModule({
      imports: [GestionComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), TransmissionService]
    });
    const mailService = TestBed.inject(MailService);
    const quota = new Subject<QuotaMail>();
    Object.defineProperty(mailService, 'quota$', { value: quota });
    spyOn(GestionComponent.prototype, 'ngOnInit');
    const fixture = TestBed.createComponent(GestionComponent);
    const component = fixture.componentInstance;
    component.authorize = true;
    component.emailStands = [{ nom: 'Accueil', benevoles: [12, 34] }];
    component.emailInfo.subject = 'Informations';
    fixture.detectChanges();
    await fixture.whenStable();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#emailStand');
    select.selectedIndex = 0;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const bouton: HTMLButtonElement = fixture.nativeElement.querySelector('button.btn-primary');
    expect(bouton.disabled).toBeTrue();
    quota.next({ maximum: 3, restants: 1 });
    fixture.detectChanges();
    expect(bouton.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Quota quotidien insuffisant pour les 2 destinataires sélectionnés.');
    quota.next({ maximum: 3, restants: 2 });
    fixture.detectChanges();
    expect(bouton.disabled).toBeFalse();
    bouton.click();

    const requests = TestBed.inject(HttpTestingController);
    const request = requests.expectOne({ method: 'POST', url: `${environment.url}email/` });
    expect(request.request.body.to).toEqual([12, 34]);
    request.flush({ total: 2, acceptes: 1 });
    expect(TestBed.inject(ToastService).toasts).toContain(jasmine.objectContaining({
      type: 'warning',
      title: 'Envoi partiel'
    }));
    requests.verify();
    component.editor.destroy();
  });
});

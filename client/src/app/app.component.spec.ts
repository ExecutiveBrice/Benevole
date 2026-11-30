import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { PushNotificationService } from './services/push-notification.service';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    spyOnProperty(TestBed.inject(PushNotificationService), 'supported').and.returnValue(false);
  });

  it('should render the application title', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.event-title')?.textContent).toContain('Bénévoles');
  });

  it('should dismiss the install dialog for the session even without a native install prompt', () => {
    const dismissalKey = 'install-modal-dismissed';
    sessionStorage.removeItem(dismissalKey);
    spyOn(window, 'matchMedia').and.callFake(query => ({
      matches: query === '(max-width: 991.98px)',
    } as MediaQueryList));

    const fixture = TestBed.createComponent(AppComponent);
    const compiled = fixture.nativeElement as HTMLElement;
    try {
      fixture.detectChanges();
      const dismissButton = compiled.querySelector<HTMLButtonElement>('.install-modal-actions button');
      expect(dismissButton?.textContent?.trim()).toBe('Plus tard');
      dismissButton?.click();
      fixture.detectChanges();
      expect(compiled.querySelector('.install-modal')).toBeNull();

      window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }));
      fixture.detectChanges();
      expect(compiled.querySelector('.install-modal')).toBeNull();
    } finally {
      sessionStorage.removeItem(dismissalKey);
    }
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, of } from 'rxjs';

import { InfoComponent } from './info.component';
import { ConfigService, FileService } from '../../services';
import { Evenement } from '../../models';

describe('InfoComponent', () => {
  let fixture: ComponentFixture<InfoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InfoComponent],
      providers: [
        provideRouter([]),
        { provide: FileService, useValue: {
          get: (_eventId: number, filename: string) => of(filename === 'affiche.jpeg' ? 'image-base64' : '')
        } },
        { provide: ConfigService, useValue: { getParams: () => EMPTY } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(InfoComponent);
    fixture.componentRef.setInput('evenement', { id: 1 } as Evenement);
    fixture.detectChanges();
  });

  it('affiche le visuel reçu du serveur', () => {
    const image = fixture.nativeElement.querySelector('img[alt="Affiche"]') as HTMLImageElement;

    expect(image.src).toBe('data:image/jpeg;base64,image-base64');
  });

  it('masque le lien quand le Kanban est inactif', () => {
    expect(fixture.nativeElement.querySelector('a[href="/1/kanban"]')).toBeNull();
  });

  it('affiche le lien vers le Kanban de cet evenement en bas de la carte Organisation', () => {
    fixture.componentRef.setInput('evenement', { id: 42, kanbanActif: true } as Evenement);
    fixture.detectChanges();

    const lien = fixture.nativeElement.querySelector('section:first-child .card-body .row > :last-child > a');
    expect(lien?.textContent.trim()).toBe('Ouvrir le Kanban');
    expect(lien?.getAttribute('href')).toBe('/42/kanban');
  });
});

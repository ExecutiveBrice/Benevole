import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AccueilComponent } from './accueil.component';
import { Evenement } from '../../models';
import { EvenementService, FileService, ToastService, TransmissionService } from '../../services';

describe('AccueilComponent – chargement initial', () => {
  it('réutilise la configuration de la liste sans requête supplémentaire pour l’évènement 0', () => {
    const accueil = { id: 0, eventName: 'Accueil' } as Evenement;
    const event = { id: 7, eventName: 'Festival' } as Evenement;
    const events = jasmine.createSpyObj('EvenementService', ['getAll', 'getById']);
    events.getAll.and.returnValue(of([accueil, event]));
    const files = jasmine.createSpyObj('FileService', ['get']);
    files.get.and.returnValue(of('affiche'));
    const transmission = jasmine.createSpyObj('TransmissionService', ['dataTransmission']);
    TestBed.configureTestingModule({
      imports: [AccueilComponent],
      providers: [
        provideRouter([]),
        { provide: EvenementService, useValue: events },
        { provide: FileService, useValue: files },
        { provide: TransmissionService, useValue: transmission },
        { provide: ToastService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(AccueilComponent);
    fixture.detectChanges();

    expect(events.getAll).toHaveBeenCalledTimes(1);
    expect(events.getById).not.toHaveBeenCalled();
    expect(transmission.dataTransmission).toHaveBeenCalledOnceWith(accueil);
    expect(files.get).toHaveBeenCalledOnceWith(7, 'affiche.jpeg');
    expect(fixture.componentInstance.evenements).toEqual([event]);
    expect(fixture.nativeElement.querySelectorAll('.event-card').length).toBe(1);
  });
});

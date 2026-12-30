import { Component, input } from '@angular/core';
import { QuotaMail } from '../../services/mail.service';

@Component({
  selector: 'app-quota-email',
  standalone: true,
  template: `
    <div role="status">
      @let etat = quota();
      @if (etat) {
        @if (etat.restants === null) {
          <strong>Quota e-mail global non configuré</strong>
        } @else {
          <strong>E-mails restants aujourd’hui, tous évènements confondus : {{ etat.restants }} / {{ etat.maximum }}</strong>
          <span class="d-block text-body-secondary">Renouvellement chaque jour à minuit (heure de Paris).</span>
        }
      } @else if (etat === undefined) {
        Quota e-mail indisponible.
      } @else {
        Chargement du quota e-mail…
      }
    </div>
  `,
})
export class QuotaEmailComponent {
  readonly quota = input.required<QuotaMail | null | undefined>();
}

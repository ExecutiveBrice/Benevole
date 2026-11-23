import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AdministrateurService } from '../services/administrateur.service';
import { AuthService } from '../services/auth.service';

/** Laisse ouvrir la connexion, mais réserve le paramétrage global aux super-administrateurs. */
export const accesGlobal: CanActivateFn = () => {
  if (!inject(AuthService).isAuthenticated()) {
    return true;
  }

  const retourListe = inject(Router).createUrlTree(['/'], { queryParams: { liste: '1' } });
  return inject(AdministrateurService).moi().pipe(
    map(administrateur => administrateur.enabled && administrateur.superadmin ? true : retourListe),
    catchError(() => of(retourListe)),
  );
};

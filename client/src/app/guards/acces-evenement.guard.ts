import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { AdministrateurService } from '../services/administrateur.service';
import { catchError, map, of } from 'rxjs';

/** Vérifie les affectations du compte avant d'ouvrir les pages de gestion. */
export const accesEvenement: CanActivateFn = route => {
  const router = inject(Router);
  const retourEvenement = router.createUrlTree(['/', route.paramMap.get('id')]);
  if (inject(AuthService).isAuthenticated()) {
    return inject(AdministrateurService).peutGererEvenement(Number(route.paramMap.get('id'))).pipe(
      map(autorise => autorise ? true : retourEvenement),
      catchError(() => of(retourEvenement)),
    );
  }

  if (route.routeConfig?.path === ':id/gestion' && route.queryParamMap.get('connexion') === '1') {
    return true;
  }

  return retourEvenement;
};

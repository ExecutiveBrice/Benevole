import { accesEvenement } from './guards/acces-evenement.guard';
import { Routes } from '@angular/router';
import { AccueilComponent } from './pages/accueil/accueil.component';
import { redirectToLastEvent } from './guards/dernier-evenement.guard';

export const routes: Routes = [

  { path: ':id/gestion', loadComponent: () => import('./pages/gestion/gestion.component').then(m => m.GestionComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/majconfig', loadComponent: () => import('./pages/gestionMajConfig/gestionMajConfig.component').then(m => m.GestionMajConfigComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/majstands', loadComponent: () => import('./pages/gestionMajStands/gestionMajStands.component').then(m => m.GestionMajStandsComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/majcreneaux', loadComponent: () => import('./pages/gestionMajCreneaux/gestionMajCreneaux.component').then(m => m.GestionMajCreneauxComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/stands', loadComponent: () => import('./pages/gestionStands/gestionStands.component').then(m => m.GestionStandsComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/benevoles', loadComponent: () => import('./pages/gestionBenevoles/gestionBenevoles.component').then(m => m.GestionBenevolesComponent), canActivate: [accesEvenement]},
  { path: 'evenements/management', loadComponent: () => import('./pages/gestionEvenements/gestionEvenements.component').then(m => m.GestionEvenementsComponent)},
  { path: 'aide', loadComponent: () => import('./pages/aide/aide.component').then(m => m.AideComponent)},
  { path: 'mot-de-passe', loadComponent: () => import('./pages/passwordReset/passwordReset.component').then(m => m.PasswordResetComponent)},
  { path: ':id', loadComponent: () => import('./pages/evenement/evenement.component').then(m => m.EvenementComponent)},
  { path: '', component: AccueilComponent, canActivate: [redirectToLastEvent]},
  { path: '**', redirectTo: ''}
];

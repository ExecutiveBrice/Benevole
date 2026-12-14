import { accesEvenement } from './guards/acces-evenement.guard';
import { accesGlobal } from './guards/acces-global.guard';
import { Routes } from '@angular/router';
import { AccueilComponent } from './pages/accueil/accueil.component';
import { redirectToLastEvent } from './guards/dernier-evenement.guard';
import { PasswordResetComponent } from './pages/passwordReset/passwordReset.component';
import { AideComponent } from './pages/aide/aide.component';
import { EvenementComponent } from './pages/evenement/evenement.component';

export const routes: Routes = [

    // { path: '', redirectTo: '/', pathMatch: 'full' },
  { path: ':id/gestion', loadComponent: () => import('./pages/gestion/gestion.component').then(m => m.GestionComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/majconfig', loadComponent: () => import('./pages/gestionMajConfig/gestionMajConfig.component').then(m => m.GestionMajConfigComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/kanban', loadComponent: () => import('./pages/kanban/kanban-config.component').then(m => m.KanbanConfigComponent)},
  { path: ':id/gestion/sondage', loadComponent: () => import('./pages/sondage/sondage-config.component').then(m => m.SondageConfigComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/planning', loadComponent: () => import('./pages/gestionPlanning/gestionPlanning.component').then(m => m.GestionPlanningComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/majstands', loadComponent: () => import('./pages/gestionMajStands/gestionMajStands.component').then(m => m.GestionMajStandsComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/majcreneaux', loadComponent: () => import('./pages/gestionMajCreneaux/gestionMajCreneaux.component').then(m => m.GestionMajCreneauxComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/stands', loadComponent: () => import('./pages/gestionStands/gestionStands.component').then(m => m.GestionStandsComponent), canActivate: [accesEvenement]},
  { path: ':id/gestion/benevoles', loadComponent: () => import('./pages/gestionBenevoles/gestionBenevoles.component').then(m => m.GestionBenevolesComponent), canActivate: [accesEvenement]},
  { path: 'evenements/management', loadComponent: () => import('./pages/gestionEvenements/gestionEvenements.component').then(m => m.GestionEvenementsComponent), canActivate: [accesGlobal]},
  { path: 'aide', component: AideComponent},
  { path: 'mot-de-passe', component: PasswordResetComponent},
  { path: ':id/kanban', loadComponent: () => import('./pages/kanban/kanban-page.component').then(m => m.KanbanPageComponent)},
  { path: ':id/sondage', loadComponent: () => import('./pages/sondage/sondage-page.component').then(m => m.SondagePageComponent)},
  { path: ':id', component: EvenementComponent},
  { path: '', component: AccueilComponent, canActivate: [redirectToLastEvent]},
  { path: '**', redirectTo: ''}
];

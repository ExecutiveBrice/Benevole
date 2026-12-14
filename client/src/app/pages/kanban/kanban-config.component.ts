import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TransmissionService } from '../../services/transmission.service';
import { EvenementService } from '../../services/evenement.service';
import { Colonne, KanbanApi, messageKanban, Tableau, TypeTache } from './kanban-api.service';

@Component({
  imports: [FormsModule, RouterLink],
  templateUrl: './kanban-config.component.html',
  providers: [EvenementService],
})
export class KanbanConfigComponent implements OnInit {
  private readonly api = inject(KanbanApi);
  private readonly evenement = inject(EvenementService);
  private readonly transmission = inject(TransmissionService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private requete = 0;
  protected id = 0;
  protected readonly tableau = signal<Tableau | null>(null);
  protected readonly occupe = signal(false);
  protected readonly erreur = signal('');
  protected readonly message = signal('');
  protected readonly contributeursSauves = computed(() => new Set(this.tableau()?.assignables.map(personne => personne.id)));
  protected readonly selectionContributeurs = signal(new Set<number>());
  protected reglages = { actif: false, description: '', colonneInitiale: null as string | null };
  protected nouvelleColonne: Omit<Colonne, 'id'> | null = null;
  protected type = { id: '', nom: '' };

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.id = Number(params.get('id'));
      this.occupe.set(false);
      this.tableau.set(null);
      this.nouvelleColonne = null;
      this.editerType();
      void this.charger();
    });
  }

  protected async charger(): Promise<void> {
    const id = this.id;
    if (!await this.executer(() => this.api.lire(id, true), true)) return;
    this.selectionContributeurs.set(this.contributeursSauves());
    this.evenement.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: evenement => { if (evenement && id === this.id) this.transmission.dataTransmission(evenement); },
      error: () => undefined,
    });
  }

  protected async sauverReglages(): Promise<void> {
    await this.modifier('PUT', '/configuration', this.reglages, true);
  }

  protected choisirContributeur(id: number, selectionne: boolean): void {
    const selection = new Set(this.selectionContributeurs());
    if (selectionne) selection.add(id);
    else selection.delete(id);
    this.selectionContributeurs.set(selection);
  }

  protected async sauverContributeurs(): Promise<void> {
    if (await this.modifier('PUT', '/contributeurs', { ids: [...this.selectionContributeurs()] })) {
      this.selectionContributeurs.set(this.contributeursSauves());
    }
  }

  protected ouvrirAjoutColonne(): void {
    this.nouvelleColonne = { nom: '', couleur: '#64748b', finale: false };
  }

  protected async ajouterColonne(): Promise<void> {
    const colonne = this.nouvelleColonne;
    if (!colonne || !colonne.nom.trim()) return;
    if (await this.modifier('POST', '/colonnes', colonne)) this.nouvelleColonne = null;
  }

  protected editerType(type?: TypeTache): void {
    this.type = type ? { ...type } : { id: '', nom: '' };
  }

  protected async sauverType(): Promise<void> {
    const { id, nom } = this.type;
    if (await this.modifier(id ? 'PUT' : 'POST', id ? `/types/${id}` : '/types', { nom })) this.editerType();
  }

  protected async supprimerType(type: TypeTache): Promise<void> {
    if (window.confirm(`Supprimer le type « ${type.nom} » ?`)) {
      await this.modifier('DELETE', `/types/${type.id}`);
      if (this.type.id === type.id) this.editerType();
    }
  }

  private modifier(methode: 'POST' | 'PUT' | 'DELETE', chemin: string, corps?: object, actualiser = false): Promise<boolean> {
    const revision = this.tableau()?.revision;
    return this.executer(() => methode === 'DELETE'
      ? this.api.modifier(this.id, methode, `${chemin}?revision=${revision}`)
      : this.api.modifier(this.id, methode, chemin, { ...corps, revision }), actualiser);
  }

  private async executer(action: () => Promise<Tableau>, actualiser: boolean): Promise<boolean> {
    if (this.occupe()) return false;
    const requete = ++this.requete;
    this.occupe.set(true);
    this.erreur.set('');
    this.message.set('');
    try {
      const tableau = await action();
      if (requete !== this.requete || this.destroyRef.destroyed) return false;
      this.tableau.set(tableau);
      if (actualiser) {
        const { actif, description, colonneInitiale } = tableau;
        this.reglages = { actif, description, colonneInitiale };
      } else {
        this.reglages.colonneInitiale ??= tableau.colonneInitiale;
      }
      if (tableau.role !== 'GESTIONNAIRE') {
        this.tableau.set(null);
        this.message.set('Vos droits sur le tableau ont été modifiés.');
      } else {
        this.message.set('Paramètres à jour.');
      }
      return true;
    } catch (erreur) {
      if (requete === this.requete) this.erreur.set(messageKanban(erreur));
      return false;
    } finally {
      if (requete === this.requete) this.occupe.set(false);
    }
  }
}

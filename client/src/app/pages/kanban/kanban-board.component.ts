import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Colonne, Commentaire, KanbanApi, messageKanban, Tableau, Tache } from './kanban-api.service';
import { commentaireHtml } from './kanban-content';
import { KanbanDrop, KanbanSortableDirective } from './kanban-sortable.directive';

const nouvelleTache = () => ({
  titre: '', description: '',
  type: null as string | null, responsable: null as number | null, echeance: null as string | null,
});
const TAILLE_MAX_FICHIER = 1_000_000;

@Component({
  selector: 'app-kanban-board',
  imports: [DatePipe, FormsModule, RouterLink, KanbanSortableDirective, NgTemplateOutlet],
  providers: [KanbanApi],
  templateUrl: './kanban-board.component.html',
  styleUrl: './kanban-board.component.scss',
})
export class KanbanBoardComponent implements OnInit {
  readonly eventId = input.required<number>();
  private readonly api = inject(KanbanApi);
  private readonly taskDialog = viewChild.required<ElementRef<HTMLDialogElement>>('taskDialog');
  private readonly columnDialog = viewChild.required<ElementRef<HTMLDialogElement>>('columnDialog');
  protected readonly tableau = signal<Tableau | null>(null);
  protected readonly erreur = signal('');
  protected readonly erreurDialogue = signal('');
  protected readonly erreurCommentaires = signal('');
  protected readonly message = signal('');
  protected readonly occupe = signal(false);
  protected readonly lectureCommentaires = signal(false);
  protected readonly commentaires = signal<Commentaire[]>([]);
  protected readonly commentaireHtml = commentaireHtml;
  protected readonly recherche = signal('');
  protected readonly filtreType = signal('');
  protected readonly filtrePersonne = signal('');
  protected readonly filtreActif = computed(() => !!(
    this.recherche().trim() || this.filtreType() || this.filtrePersonne()
  ));
  protected readonly cartes = computed(() => {
    const groupes = new Map<string, Tache[]>();
    const recherche = this.recherche().trim().toLocaleLowerCase('fr');
    for (const tache of this.tableau()?.taches ?? []) {
      if ((recherche && !tache.titre.toLocaleLowerCase('fr').includes(recherche))
          || (this.filtreType() && tache.type !== this.filtreType())
          || (this.filtrePersonne() && ![tache.responsable, tache.createur].includes(Number(this.filtrePersonne())))) continue;
      const cartes = groupes.get(tache.colonne) ?? [];
      cartes.push(tache);
      groupes.set(tache.colonne, cartes);
    }
    return groupes;
  });
  protected readonly peutGerer = computed(() => this.tableau()?.role === 'GESTIONNAIRE');
  protected readonly peutModifier = computed(() => this.peutGerer() || this.tableau()?.role === 'CONTRIBUTEUR');
  protected readonly aujourdhui = new Date();
  protected tache?: Tache;
  protected edition = false;
  protected brouillon = nouvelleTache();
  protected colonne = { id: '', nom: '', couleur: '#64748b', finale: false };
  protected destination = '';
  protected position = 0;
  protected aRetirer = new Set<string>();
  protected piecesJointesARetirer = new Set<string>();
  protected fichiers: File[] = [];
  protected commentaire = '';

  ngOnInit(): void {
    void this.charger();
  }

  protected async charger(): Promise<void> {
    await this.executer(() => this.api.lire(this.eventId()));
  }

  protected async rechargerTache(): Promise<void> {
    const id = this.tache?.id;
    this.erreurDialogue.set('');
    if (!await this.executer(() => this.api.lire(this.eventId()), true)) return;
    const actualisee = this.tableau()?.taches.find(tache => tache.id === id);
    if (id && !actualisee) {
      this.fermerTache();
      return;
    }
    this.preparerTache(actualisee);
  }

  protected ouvrirTache(tache?: Tache): void {
    this.preparerTache(tache);
    this.taskDialog().nativeElement.showModal();
  }

  private preparerTache(tache?: Tache): void {
    this.tache = tache;
    this.edition = !tache;
    this.brouillon = tache ? this.saisieTache(tache) : nouvelleTache();
    this.aRetirer = new Set();
    this.piecesJointesARetirer = new Set();
    this.fichiers = [];
    this.commentaire = '';
    this.commentaires.set([]);
    this.erreurCommentaires.set('');
    this.erreurDialogue.set('');
    this.destination = tache?.colonne ?? '';
    this.position = this.tableau()?.taches.filter(carte => carte.colonne === this.destination)
      .findIndex(carte => carte.id === tache?.id) ?? 0;
    if (tache) void this.chargerCommentaires(tache.id);
  }

  protected fermerTache(): void {
    this.taskDialog().nativeElement.close();
  }

  protected editerTache(): void {
    this.fichiers = [];
    this.erreurDialogue.set('');
    this.edition = true;
  }

  protected async chargerCommentaires(id: string): Promise<void> {
    this.lectureCommentaires.set(true);
    this.erreurCommentaires.set('');
    try {
      const commentaires = await this.api.commentaires(this.eventId(), id);
      if (this.tache?.id === id) this.commentaires.set(commentaires);
    } catch (erreur) {
      if (this.tache?.id === id) this.erreurCommentaires.set(messageKanban(erreur));
    } finally {
      if (this.tache?.id === id) this.lectureCommentaires.set(false);
    }
  }

  protected async sauverTache(): Promise<void> {
    const succes = await this.executer(async () => {
      const saisie = {
        ...this.brouillon, echeance: this.brouillon.echeance || null, version: this.tache?.version ?? 0,
        retirerPhotos: [...this.aRetirer], retirerPiecesJointes: [...this.piecesJointesARetirer],
      };
      const id = this.tache?.id;
      const { tableau, tache } = id
        ? { tableau: await this.api.modifier(this.eventId(), 'PUT', `/taches/${id}`, saisie), tache: id }
        : await this.api.creerTache(this.eventId(), saisie);
      this.tableau.set(tableau);
      this.actualiserTache(tache);
      this.aRetirer.clear();
      this.piecesJointesARetirer.clear();
      return this.envoyerFichiers(tache, tableau);
    }, true);
    if (succes) this.fermerTache();
  }

  protected async supprimerTache(tache: Tache): Promise<void> {
    if (!window.confirm(`Supprimer « ${tache.titre} » et ses contributions ?`)) return;
    if (await this.executer(() => this.api.modifier(this.eventId(), 'DELETE',
      `/taches/${tache.id}?version=${tache.version}`), true)) this.fermerTache();
  }

  protected choisirDestination(): void {
    this.position = this.positions().length - 1;
  }

  protected positions(): number[] {
    const nombre = this.tableau()?.taches.filter(tache => tache.colonne === this.destination && tache.id !== this.tache?.id).length ?? 0;
    return Array.from({ length: nombre + 1 }, (_, index) => index);
  }

  protected async deplacer(tache: Tache, colonne: string, position: number, dialogue = false): Promise<void> {
    const revision = this.tableau()?.revision;
    if (await this.executer(() => this.api.modifier(this.eventId(), 'PATCH',
      `/taches/${tache.id}/position`, { colonne, position, version: tache.version, revision }), dialogue)) {
      if (dialogue) this.fermerTache();
    }
  }

  protected deposerTache(depot: KanbanDrop): void {
    const tache = this.tableau()?.taches.find(carte => carte.id === depot.id);
    if (tache && depot.destination) void this.deplacer(tache, depot.destination, depot.index);
  }

  protected deposerColonne(depot: KanbanDrop): void {
    void this.ordonnerColonne(depot.id, depot.index);
  }

  protected indexColonne(): number {
    return this.tableau()?.colonnes.findIndex(colonne => colonne.id === this.colonne.id) ?? -1;
  }

  protected async ordonnerColonne(id: string, position: number, dialogue = false): Promise<void> {
    const tableau = this.tableau();
    if (!tableau) return;
    const ids = tableau.colonnes.map(colonne => colonne.id);
    const index = ids.indexOf(id);
    if (index < 0 || position < 0 || position >= ids.length) return;
    ids.splice(index, 1);
    ids.splice(position, 0, id);
    await this.executer(() => this.api.modifier(this.eventId(), 'PATCH', '/colonnes/ordre',
      { ids, revision: tableau.revision }), dialogue);
  }

  protected ouvrirColonne(colonne: Colonne): void {
    this.erreurDialogue.set('');
    this.colonne = { ...colonne };
    this.columnDialog().nativeElement.showModal();
  }

  protected async sauverColonne(): Promise<void> {
    const { id, ...saisie } = this.colonne;
    if (await this.executer(() => this.api.modifier(this.eventId(), 'PUT',
      `/colonnes/${id}`, { ...saisie, revision: this.tableau()?.revision }), true)) {
      this.columnDialog().nativeElement.close();
    }
  }

  protected async supprimerColonne(): Promise<void> {
    if (!window.confirm(`Supprimer la colonne « ${this.colonne.nom} » ?`)) return;
    if (await this.executer(() => this.api.modifier(this.eventId(), 'DELETE',
      `/colonnes/${this.colonne.id}?revision=${this.tableau()?.revision}`), true)) this.columnDialog().nativeElement.close();
  }

  protected modifierFichiers(event: Event): void {
    const entree = event.target as HTMLInputElement;
    const tropVolumineux: string[] = [];
    for (const fichier of entree.files ?? []) {
      if (fichier.size > TAILLE_MAX_FICHIER) tropVolumineux.push(fichier.name);
      else this.fichiers.push(fichier);
    }
    entree.value = '';
    this.erreurDialogue.set(tropVolumineux.length
      ? `Fichiers dépassant 1 Mo : ${tropVolumineux.join(', ')}` : '');
  }

  protected retirerFichierSelectionne(index: number): void {
    this.fichiers.splice(index, 1);
  }

  protected marquerRetrait(retraits: Set<string>, id: string, event: Event): void {
    if ((event.target as HTMLInputElement).checked) retraits.add(id);
    else retraits.delete(id);
  }

  protected async publierFichiers(tache: Tache): Promise<void> {
    const tableau = this.tableau();
    if (tableau) await this.executer(() => this.envoyerFichiers(tache.id, tableau), true);
  }

  private async envoyerFichiers(tache: string, tableau: Tableau): Promise<Tableau> {
    while (this.fichiers.length) {
      const fichier = this.fichiers[0];
      try {
        tableau = await this.api.ajouterPieceJointe(this.eventId(), tache, fichier);
      } catch (erreur) {
        throw new Error(`${fichier.name} — ${messageKanban(erreur)}`);
      }
      this.fichiers.shift();
      this.tableau.set(tableau);
      this.actualiserTache(tache);
    }
    return tableau;
  }

  protected async publierCommentaire(tache: Tache): Promise<void> {
    if (await this.executer(() => this.api.modifier(this.eventId(), 'POST', `/taches/${tache.id}/commentaires`,
      { texte: this.commentaire }), true)) {
      this.actualiserTache(tache.id);
      this.commentaire = '';
      await this.chargerCommentaires(tache.id);
    }
  }

  protected formater(champ: HTMLTextAreaElement, format: 'gras' | 'italique' | 'liste' | 'ordre'): void {
    const debut = champ.selectionStart;
    const fin = champ.selectionEnd;
    const texte = champ.value.slice(debut, fin) || (format === 'liste' || format === 'ordre' ? 'Élément' : 'Texte');
    const marque = format === 'gras' ? '**' : '*';
    const insertion = format === 'liste' || format === 'ordre'
      ? texte.split('\n').map((ligne, index) => (format === 'liste' ? '- ' : `${index + 1}. `) + ligne).join('\n')
      : marque + texte + marque;
    champ.setRangeText(insertion, debut, fin, 'select');
    this.commentaire = champ.value;
    champ.focus();
  }

  protected nomPersonne(id: number | null): string {
    return this.tableau()?.personnes.find(personne => personne.id === id)?.nom ?? 'Sans responsable';
  }

  protected responsableHistorique(id: number | null): boolean {
    return id !== null && !this.tableau()?.assignables.some(personne => personne.id === id);
  }

  protected nomType(id: string | null): string | undefined {
    return this.tableau()?.types.find(type => type.id === id)?.nom;
  }

  protected enRetard(tache: Tache, colonne: Colonne): boolean {
    if (!tache.echeance || colonne.finale) return false;
    return new Date(tache.echeance + 'T23:59:59') < this.aujourdhui;
  }

  protected photoUrl(tache: string, photo: string): string {
    return this.api.url(this.eventId(), `/taches/${tache}/photos/${photo}`);
  }

  protected pieceJointeUrl(tache: string, fichier: string, apercu = false): string {
    return this.api.url(this.eventId(), `/taches/${tache}/pieces-jointes/${fichier}${apercu ? '?apercu=true' : ''}`);
  }

  protected extensionFichier(nom: string): string {
    const point = nom.lastIndexOf('.');
    return (point > 0 ? nom.slice(point + 1).trim() : '') || 'Fichier';
  }

  protected nombreFichiers(tache: Tache): number {
    return tache.photos.length + tache.piecesJointes.length;
  }

  private actualiserTache(id: string): void {
    this.tache = this.tableau()?.taches.find(tache => tache.id === id);
    if (this.tache) this.brouillon = this.saisieTache(this.tache);
  }

  private saisieTache({ titre, description, type, responsable, echeance }: Tache) {
    return { titre, description, type, responsable, echeance };
  }

  private async executer(action: () => Promise<Tableau>, dialogue = false): Promise<boolean> {
    if (this.occupe()) return false;
    const zone = dialogue ? this.erreurDialogue : this.erreur;
    this.occupe.set(true);
    this.message.set('');
    zone.set('');
    try {
      this.tableau.set(await action());
      this.message.set('Tableau à jour.');
      return true;
    } catch (erreur) {
      zone.set(messageKanban(erreur));
      return false;
    } finally {
      this.occupe.set(false);
    }
  }
}

import { afterNextRender, DestroyRef, Directive, effect, ElementRef, inject, input, output } from '@angular/core';
import Sortable, { SortableEvent } from './vendor/Sortable.min.js';

export interface KanbanDrop {
  id: string;
  destination?: string;
  index: number;
}

@Directive({ selector: '[kanbanSortable]' })
export class KanbanSortableDirective {
  kanbanSortable = input.required<'colonnes' | 'taches'>();
  dragDisabled = input(false);
  kanbanDrop = output<KanbanDrop>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private sortable?: Sortable;

  constructor() {
    afterNextRender(() => {
      const colonnes = this.kanbanSortable() === 'colonnes';
      this.sortable = new Sortable(this.element, {
        group: colonnes ? 'colonnes-kanban' : 'taches-kanban',
        draggable: colonnes ? '.kanban-column' : '.kanban-card',
        handle: colonnes ? '.column-handle' : '.kanban-card',
        animation: 150,
        fallbackTolerance: 4,
        forceFallback: true,
        disabled: this.dragDisabled(),
        onEnd: event => this.deposer(event),
      });
    });
    effect(() => {
      const disabled = this.dragDisabled();
      this.sortable?.option('disabled', disabled);
    });
    inject(DestroyRef).onDestroy(() => this.sortable?.destroy());
  }

  private deposer(event: SortableEvent): void {
    const { item, from, to, newDraggableIndex, oldIndex } = event;
    if (newDraggableIndex === undefined || oldIndex === undefined ||
        (from === to && event.newIndex === oldIndex)) return;
    const id = item.dataset['id'];
    // Rétablit le DOM avant qu'Angular applique l'ordre renvoyé par le serveur.
    item.remove();
    from.insertBefore(item, from.children[oldIndex] ?? null);
    if (id) this.kanbanDrop.emit({ id, destination: to.dataset['id'], index: newDraggableIndex });
  }
}

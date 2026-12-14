export interface SortableEvent {
  item: HTMLElement;
  from: HTMLElement;
  to: HTMLElement;
  oldIndex?: number;
  newIndex?: number;
  newDraggableIndex?: number;
}

export default class Sortable {
  constructor(element: HTMLElement, options: {
    group: string;
    draggable: string;
    handle: string;
    animation: number;
    fallbackTolerance: number;
    forceFallback: boolean;
    disabled: boolean;
    onEnd: (event: SortableEvent) => void;
  });
  option(name: 'disabled', value: boolean): void;
  destroy(): void;
}

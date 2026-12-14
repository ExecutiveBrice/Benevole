
export class Evenement {
  id!: number;
  contact!: string;
  eventName!: string;
  dateEvenement?: string | null;
  adresse?: string;
  indicationsDebut?: string;
  indicationsFin?: string;
  contactEmail!: string;
  contactTel!: string;
  startDate!: Date;
  endDate!: Date;
  sitepersourl!: string;

  messageAccueil!: string;
  afficherMessageAccueil!: boolean;
  messagePlanning!: string;
  afficherMessagePlanning!: boolean;
  planningMasque?: boolean;
  messagePlanningMasque?: string | null;
  messageInfo!: string;
  afficherMessageInfo!: boolean;

  afficherBenevoles!: boolean;

  retour!: string;
  rappel!: string;
  lock!: boolean;
  kanbanActif?: boolean;
  sondageActif?: boolean;
  needtel!: boolean;
  basique!: boolean;
  recapitulatifQuotidien: boolean = false;
  couleurFond!: string;
  couleurBandeau!: string;
  couleurText!: string;
  couleurTitre!: string;
  couleurTexteTitre!: string;
  couleurBloc!: string;
  couleurCard!: string;

  titleFont!: string;
  pageTitleFont!: string;
  bodyFont!: string;

  affiche!: string;
}

export type ParametresPlanning = Pick<Evenement, 'planningMasque' | 'messagePlanningMasque'>;

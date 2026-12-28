/**
 * Unpriced preview concepts for future original, generic football goods.
 * Contains ZERO club names, stadium names, slogans, fake prices, or fake checkout links.
 */
export interface ShopPreviewItem {
  id: string;
  title: string;
  format: string;
  category: 'Digital Download' | 'Print Poster' | 'Apparel' | 'Stationery';
  summary: string;
  fulfillmentNote: string;
  diagramType: 'pdf' | 'poster' | 'tee' | 'notebook';
}

export const SHOP_PREVIEW_ITEMS: ShopPreviewItem[] = [
  {
    id: 'season-match-log-pdf',
    title: 'Season Match Log & Player Ratings PDF',
    format: 'Printable A4 / Letter Digital Workbook',
    category: 'Digital Download',
    summary:
      'Clean 38-matchday printable tracker with scorelines, tactical shape notes, formation boxes, and personal ratings columns.',
    fulfillmentNote: 'Planned digital delivery via external merchant (e.g., Payhip / Gumroad).',
    diagramType: 'pdf',
  },
  {
    id: 'tactical-grid-poster-4231',
    title: '4-2-3-1 Tactical Grid Poster',
    format: 'Minimalist Geometric Wall Print',
    category: 'Print Poster',
    summary:
      'Original Swiss-grid pitch diagram illustrating half-space channels, pressing traps, and 4-2-3-1 build-up zones in Editorial Crimson and Deep Charcoal.',
    fulfillmentNote: 'Planned print-on-demand fulfillment via third-party POD partner.',
    diagramType: 'poster',
  },
  {
    id: 'red-and-black-report-minimalist-tee',
    title: 'Red & Black Report Minimalist Tee',
    format: 'Heavyweight Cotton Crewneck',
    category: 'Apparel',
    summary:
      'Original publication merchandise featuring the Red & Black Report two-bar geometric mark—independent fan-hub apparel with zero third-party club marks.',
    fulfillmentNote: 'Planned print-on-demand fulfillment via third-party POD partner.',
    diagramType: 'tee',
  },
  {
    id: 'matchday-analysis-notebook',
    title: 'Matchday Analysis Notebook',
    format: 'Dot-Grid & Half-Pitch Pages',
    category: 'Stationery',
    summary:
      'Pocket tactical notebook alternating dot-grid note pages with clean half-pitch diagrams for sketching formations during live matches.',
    fulfillmentNote: 'Planned fulfillment via third-party print partner.',
    diagramType: 'notebook',
  },
];

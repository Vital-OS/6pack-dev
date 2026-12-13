// Eine Übungswelt = ein Domain-Eintrag: Übungsliste, Anzeigename, Verfügbarkeit.
// Der Video-Controller ist domänen-agnostisch; die Datenschicht (cloud.js) spricht
// heute noch die 6Pack-Collection an — die Verdrahtung weiterer Collections kommt
// mit der jeweiligen Aktivierung (KB-Einträge + Rules-Fragment per VitalOS-CI).
import { SIXPACK_EXERCISE_DETAILS } from '../sixpackData.generated.js';

export const DOMAINS = [
  {
    id: 'sixpack',
    label: '6Pack',
    exercises: SIXPACK_EXERCISE_DETAILS,
    enabled: true,
  },
  {
    id: 'calisthenics',
    label: 'Calisthenics',
    // Soll wie der 6Pack aus fitness/kb/exercises/ kommen; heutige Quelle der
    // Videolinks: skills/exerciseVideos.json (Namen → Caliverse-URLs).
    exercises: {},
    enabled: false,
  },
];

export function activeDomain(id) {
  return DOMAINS.find(domain => domain.id === id && domain.enabled) || DOMAINS[0];
}

export function nameIn(domain, id) {
  return domain.exercises[id]?.name || id;
}

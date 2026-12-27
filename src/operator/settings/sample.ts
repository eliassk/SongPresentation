import type { AppState, Song } from '../../shared/types';

/** Shown in previews while nothing is on the screens. */
export const sampleSong: Song = {
  id: 'sample',
  number: 408,
  collectionKey: 'DP',
  collection: 'Drogi Pańskie',
  author: 'Jan Przykład',
  title: { pl: 'Jasny dzień', no: 'En lys dag', en: 'A bright day' },
  order: ['1', '2'],
  lyrics: {
    pl: { 1: ['Nad miastem wstaje jasny dzień', 'i cichy wiatr porusza las', 'idziemy razem w dobrą stronę', 'a droga łączy wszystkich nas'], 2: ['Za oknem słychać pierwszy głos', 'i światło wchodzi w każdy dom'] },
    no: { 1: ['Over byen gryr en lys dag', 'og stille vind går gjennom trær', 'vi går sammen, veien venter', 'og fører alle til hverandre'], 2: ['Utenfor høres første stemme', 'og lyset når hvert hjem'] },
    en: { 1: ['Over the town a bright day rises', 'a quiet wind moves through the trees', 'we walk together, all one way', 'and on the road we meet'], 2: ['Outside the window, one first voice', 'and light comes into every home'] },
  },
};
export const samplePoem: Song = {
  id: 'sample-poem',
  header: 'title',
  title: { pl: 'Wierszyk' },
  order: ['1', '2'],
  lyrics: { pl: { 1: ['Cicho pada biały śnieg,', 'gwiazdka mruga z nieba.'], 2: ['Dzwonią dzwonki, sanki mkną,', 'radość w każdym domu.'] } },
};
export const sampleNotes = { 1: { text: 'Zosia', marks: {} } };

/** What a screen shows right now, or the sample. */
export function shown(st: AppState) {
  const s = st.liveSong;
  return { song: s ?? sampleSong, slideIndex: s ? st.live.slideIndex : 0, disabled: s ? (st.disabled[s.id] ?? []) : [], notes: s ? st.notes[s.id] : { 1: { text: '', marks: { 0: st.markPresets[0] ?? 'Solo' } } } };
}

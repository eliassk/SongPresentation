import { t } from '../../shared/i18n.svelte';
import { eventName, toast } from '../store.svelte';
import type { EventInfo } from '../../shared/types';

export interface Pending { event: unknown; name: string; items: number; added: number; changed: string[] }

export async function eventApi(route: string, body: unknown) {
  const res = await fetch('/api/event/' + route, { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

export function saveAs(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]+/g, '-');
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
}

export async function saveEvent(ev: EventInfo) {
  try {
    const file = await eventApi('export', { id: ev.id });
    saveAs(eventName(ev) + '.songevent.json', new Blob([JSON.stringify(file)], { type: 'application/json' }));
  } catch (e) {
    toast(t('Not saved'), t((e as Error).message), true);
  }
}

export async function readEvent(file: File): Promise<Pending | null> {
  try {
    let event: unknown;
    try {
      event = JSON.parse(await file.text());
    } catch {
      throw new Error('This is not an event file.');
    }
    return { event, ...(await eventApi('check', { event })) };
  } catch (e) {
    toast(t('Could not open the file'), t((e as Error).message), true);
    return null;
  }
}

import { flushSync, tick } from 'svelte';

const EDGE = 56;
const SPEED = 14;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Run {
  rows: HTMLElement[];
  tops: number[];
  heights: number[];
  gap: number;
  scroller: HTMLElement;
  /** Pointer in the scrolled content where the drag began. */
  start: number;
  y: number;
  frame: number;
}

/**
 * Drag to reorder. The row follows the pointer, the others make room, and the list scrolls at its edges.
 * Every row that can move MUST contain a .grip. A mouse MAY take the row anywhere, a finger only its grip.
 * The order changes once, on release. Escape puts the row back.
 */
export function sorter(onmove: (from: number, to: number) => void) {
  let from = $state(-1);
  let to = $state(-1);

  function list(node: HTMLElement) {
    let run: Run | null = null;
    let finish: (() => void) | null = null;
    let stop: (() => void) | null = null;
    const rowsNow = () => ([...node.children] as HTMLElement[]).filter((r) => r.querySelector('.grip'));

    function down(e: PointerEvent) {
      const el = e.target as HTMLElement;
      const grip = el.closest('.grip');
      if (e.button || stop || (!grip && (e.pointerType !== 'mouse' || el.closest('button, select, input, textarea, a, label')))) return;
      // A row that is still landing takes its place at once. The rows MUST be read after that.
      const landing = !!finish;
      finish?.();
      if (landing) flushSync();
      const rows = rowsNow();
      const under = (r: DOMRect) => e.clientY >= r.top && e.clientY < r.bottom;
      const at = rows.findIndex((r) => (landing ? under(r.getBoundingClientRect()) : r.contains(el)));
      if (at < 0 || rows.length < 2) return;
      const { pointerId, clientY } = e;

      const over = (m: PointerEvent) => {
        if (m.pointerId !== pointerId) return;
        if (!run) {
          if (Math.abs(m.clientY - clientY) < 4) return;
          lift(rows, at, clientY);
          node.setPointerCapture(pointerId);
        }
        run!.y = m.clientY;
        place();
      };
      const up = (m: PointerEvent) => {
        if (m.pointerId !== pointerId) return;
        stop!();
        if (run) land(m.type === 'pointerup');
      };
      const key = (k: KeyboardEvent) => {
        if (k.key !== 'Escape' || !run) return;
        // Escape MUST NOT close the dialog around the list as well.
        k.preventDefault();
        k.stopPropagation();
        stop!();
        land(false);
      };
      stop = () => {
        removeEventListener('pointermove', over);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        removeEventListener('keydown', key, true);
        if (node.hasPointerCapture(pointerId)) node.releasePointerCapture(pointerId);
        stop = null;
      };
      addEventListener('pointermove', over);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
      addEventListener('keydown', key, true);
    }

    function lift(rows: HTMLElement[], at: number, y: number) {
      let scroller: HTMLElement | null = node;
      while (scroller && !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
      scroller ??= document.documentElement;
      const rects = rows.map((r) => r.getBoundingClientRect());
      const top = scroller.scrollTop;
      run = { rows, scroller, y, start: y + top, tops: rects.map((r) => r.top + top), heights: rects.map((r) => r.height), gap: rects[1].top - rects[0].bottom, frame: requestAnimationFrame(scroll) };
      from = to = at;
      node.classList.add('sorting');
      rows[at].classList.add('lifted');
    }

    /** Puts every row where it belongs for the pointer as it is now. */
    function place() {
      const { rows, tops, heights, gap, scroller, start, y } = run!;
      const last = rows.length - 1;
      const top = Math.max(tops[0], Math.min(tops[last] + heights[last] - heights[from], tops[from] + y + scroller.scrollTop - start));
      const bottom = top + heights[from];
      let next = from;
      while (next < last && bottom > tops[next + 1] + heights[next + 1] / 2) next++;
      while (next > 0 && top < tops[next - 1] + heights[next - 1] / 2) next--;
      to = next;
      const size = heights[from] + gap;
      rows.forEach((r, i) => {
        const d = i === from ? top - tops[from] : i > from && i <= to ? -size : i < from && i >= to ? size : 0;
        r.style.transform = d ? `translateY(${d}px)` : '';
      });
    }

    function scroll() {
      if (!run) return;
      run.frame = requestAnimationFrame(scroll);
      const { scroller, y } = run;
      const r = scroller.getBoundingClientRect();
      const top = Math.max(r.top, 0) + EDGE;
      const bottom = Math.min(r.bottom, innerHeight) - EDGE;
      const d = y < top ? (y - top) / EDGE : y > bottom ? (y - bottom) / EDGE : 0;
      if (!d) return;
      const before = scroller.scrollTop;
      scroller.scrollTop += Math.max(-1, Math.min(1, d)) * SPEED;
      if (scroller.scrollTop !== before) place();
    }

    function land(keep: boolean) {
      const { rows, tops, heights, frame } = run!;
      cancelAnimationFrame(frame);
      run = null;
      // Another operator MAY have changed the list in the meantime.
      const same = rowsNow();
      const done = keep && same.length === rows.length && same.every((r, i) => r === rows[i]) ? to : from;
      const start = from;
      const end = done > start ? tops[done] + heights[done] - heights[start] : tops[done];
      if (done === start) rows.forEach((r, i) => i !== start && (r.style.transform = ''));
      node.classList.add('landing');
      rows[start].style.transform = `translateY(${end - tops[start]}px)`;
      finish = () => {
        clearTimeout(timer);
        finish = null;
        node.classList.remove('sorting', 'landing');
        for (const r of rows) {
          r.classList.remove('lifted');
          r.style.transform = '';
        }
        from = to = -1;
        if (done !== start) onmove(start, done);
      };
      const timer = setTimeout(() => finish?.(), calm() ? 0 : 160);
    }

    async function keydown(e: KeyboardEvent) {
      const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!d || run || !(e.target as HTMLElement).closest('.grip')) return;
      e.preventDefault();
      finish?.();
      const rows = rowsNow();
      const at = rows.findIndex((r) => r.contains(e.target as HTMLElement));
      if (at < 0 || !rows[at + d]) return;
      onmove(at, at + d);
      await tick();
      const row = rowsNow()[at + d];
      row?.querySelector<HTMLElement>('.grip')?.focus();
      row?.scrollIntoView({ block: 'nearest' });
    }

    node.classList.add('sortable');
    node.addEventListener('pointerdown', down);
    node.addEventListener('keydown', keydown);
    return {
      destroy() {
        stop?.();
        if (run) cancelAnimationFrame(run.frame);
        run = null;
        finish?.();
        from = to = -1;
        node.removeEventListener('pointerdown', down);
        node.removeEventListener('keydown', keydown);
      },
    };
  }

  return {
    list,
    /** Place a row has right now, also while another one is dragged past it. */
    slot: (i: number) => (from < 0 ? i : i === from ? to : i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i),
  };
}

export function moved<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

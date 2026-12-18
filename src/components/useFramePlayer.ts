import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { stepIndexAt } from "../catalog/time";
import { usePortolan } from "../context/PortolanContext";
import { useT } from "../i18n/I18n";

/** Something that holds decoded frames by step key and blends between them (a GL layer). */
export interface FrameTarget<F> {
  hasFrame(key: string): boolean;
  addFrame(key: string, frame: F): void;
  show(key: string, duration: number, linear: boolean): void;
  /** How many frames it keeps, if limited: the player never reads further ahead than fits. */
  capacity?(): number;
}

export interface FramePlayerOptions<F> {
  collectionId: string;
  /** The live target; null while there is none. */
  target: MutableRefObject<FrameTarget<F> | null>;
  /** Step keys in time order (canonical instants). */
  times: string[];
  /** Whether the target is up and the steps are known. */
  drawable: boolean;
  /** Decode a step's frame. */
  decode: (key: string) => Promise<F>;
  /** Called with a message when the step on screen can't be decoded. */
  onFailed: (message: string) => void;
  /** Frames decoded ahead while playing. */
  prefetch: number;
  /** Cross-fade length for a jump, ms. */
  jumpDuration: number;
  /** Re-run when these change (map, failure state, ...). */
  deps: unknown[];
}

/**
 * Follow the shared time with a series of decoded frames: show the current step, decode the next few (neighbours when
 * paused), at most two at a time, newest wish first. Scrubbing asks for many steps in a second; ones the slider has
 * already left are dropped before they start, so memory and the GPU stay bounded on phones.
 */
export function useFramePlayer<F>({ collectionId, target, times, drawable, decode, onFailed, prefetch, jumpDuration, deps }: FramePlayerOptions<F>): {
  reset: () => void;
  attach: (next: FrameTarget<F> | null) => void;
} {
  const { time, playing, playInterval, setProblem, setLayerLoading } = usePortolan();
  const pending = useRef(new Map<string, Promise<void>>());
  const wanted = useRef(new Set<string>());
  const queue = useRef<{ key: string; resolve: () => void; reject: (e: unknown) => void }[]>([]);
  const active = useRef(0);
  const known = useRef(new Set<string>());
  known.current = new Set(times);

  // Bumped when a target is attached, so the player runs again for it. Without this a layer made after the player's
  // effect (the usual order) waited for some other change, and a layer switched off and on again, its items already
  // cached, never got one: it stayed blank.
  const [attached, setAttached] = useState(0);

  // Drop waiting work: call when the target is replaced or removed.
  // In-flight work carries on through older closures, so decode is read from a ref: a decoder that changed (a new
  // colouring layer for wind streaks, say) is used for every frame from then on.
  const decodeRef = useRef(decode);
  decodeRef.current = decode;
  const tr = useRef(useT());
  tr.current = useT();

  const reset = () => {
    pending.current.clear();
    for (const job of queue.current.splice(0)) job.resolve();
  };

  /** Make `next` the target (null when the layer goes), dropping work queued for the old one. */
  const attach = (next: FrameTarget<F> | null) => {
    reset();
    target.current = next;
    setAttached((n) => n + 1);
  };

  const pump = () => {
    while (active.current < 2 && queue.current.length > 0) {
      const job = queue.current.pop()!;
      const t = target.current;
      if (!t || !known.current.has(job.key) || !wanted.current.has(job.key) || t.hasFrame(job.key)) {
        pending.current.delete(job.key);
        job.resolve();
        continue;
      }
      active.current++;
      decodeRef
        .current(job.key)
        .then((frame) => {
          if (target.current === t) t.addFrame(job.key, frame);
          job.resolve();
        })
        .catch((e: unknown) => {
          const message = tr.current("layer.stepFailed", { step: job.key, message: e instanceof Error ? e.message : String(e) });
          setProblem(collectionId, message);
          if (!target.current?.hasFrame(job.key)) onFailed(message);
          job.reject(e);
        })
        .finally(() => {
          pending.current.delete(job.key);
          active.current--;
          pump();
        });
    }
  };
  const load = (key: string): Promise<void> => {
    const t = target.current;
    if (!t || !known.current.has(key) || t.hasFrame(key)) return Promise.resolve();
    let p = pending.current.get(key);
    // Already waiting: move it to the front of the line.
    const waiting = queue.current.findIndex((j) => j.key === key);
    if (p && waiting >= 0) queue.current.push(...queue.current.splice(waiting, 1));
    if (!p) {
      p = new Promise<void>((resolve, reject) => queue.current.push({ key, resolve, reject }));
      p.catch(() => {});
      pending.current.set(key, p);
      pump();
    }
    return p;
  };

  useEffect(() => {
    if (!drawable || times.length === 0 || !target.current) return;
    const i = stepIndexAt(times, time);
    const key = times[i]!;
    const t = target.current;
    let live = true;
    // Read no further ahead than the target keeps, or frames are dropped before they are shown and decoded again.
    const room = Math.max(1, (t.capacity?.() ?? Infinity) - 3);
    const ahead = Math.min(playing ? prefetch : 2, room);
    const keys = [key, ...Array.from({ length: Math.min(ahead, times.length - 1) }, (_, k) => times[(i + k + 1) % times.length]!)];
    if (!playing && i > 0) keys.push(times[i - 1]!);
    wanted.current = new Set(keys);
    // Neighbours queue first so the current step, pushed last, is decoded first.
    for (const k of keys.slice(1).reverse()) void load(k).catch(() => {});
    if (!t.hasFrame(key)) setLayerLoading(collectionId, true);
    load(key).then(
      () => {
        if (live && target.current === t && t.hasFrame(key)) t.show(key, playing ? playInterval : jumpDuration, playing);
        if (live) setLayerLoading(collectionId, false);
      },
      () => live && setLayerLoading(collectionId, false),
    );
    return () => {
      live = false;
    };
    // load and decode read refs and memoised values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawable, times, time, playing, playInterval, prefetch, jumpDuration, attached, ...deps]);
  return { reset, attach };
}

import { cleanup, render, waitFor } from "@testing-library/react";
import { useEffect, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useFramePlayer, type FrameTarget } from "./useFramePlayer";

const portolan = { time: "2026-12-09T01:00:00.000Z", playing: false, playInterval: 1000, setProblem: vi.fn(), setLayerLoading: vi.fn() };
vi.mock("../context/PortolanContext", () => ({ usePortolan: () => portolan }));

afterEach(cleanup);

const TIMES = ["2026-12-09T00:00:00.000Z", "2026-12-09T01:00:00.000Z", "2026-12-09T02:00:00.000Z"];

function fakeTarget() {
  const frames = new Set<string>();
  const shown: string[] = [];
  const target: FrameTarget<string> = {
    hasFrame: (k) => frames.has(k),
    addFrame: (k) => void frames.add(k),
    show: (k) => void shown.push(k),
  };
  return { target, shown };
}

/**
 * A layer the way AnimatedRasterLayer and WindLayer build theirs: the player's hook first, the GL layer made in a later
 * effect. With the items already in (cached from an earlier toggle), nothing else changes after mount.
 */
function Layer({ make }: { make: () => FrameTarget<string> }) {
  const target = useRef<FrameTarget<string> | null>(null);
  const player = useFramePlayer<string>({
    collectionId: "c",
    target,
    times: TIMES,
    drawable: true,
    decode: (k) => Promise.resolve(k),
    onFailed: vi.fn(),
    prefetch: 2,
    jumpDuration: 0,
    deps: [],
  });
  useEffect(() => {
    player.attach(make());
    return () => player.attach(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

describe("useFramePlayer", () => {
  it("shows the current step on a layer made after the player, as on a second toggle with cached items", async () => {
    const first = fakeTarget();
    const view = render(<Layer make={() => first.target} />);
    await waitFor(() => expect(first.shown).toEqual([TIMES[1]]));
    view.unmount();
    // Off, then on again: a fresh layer, the same times, no other change.
    const second = fakeTarget();
    render(<Layer make={() => second.target} />);
    await waitFor(() => expect(second.shown).toEqual([TIMES[1]]));
  });
});

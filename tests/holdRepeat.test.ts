import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHoldRepeat } from "@/lib/holdRepeat";

describe("createHoldRepeat", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("gọi action ngay khi start", () => {
    const action = vi.fn();
    createHoldRepeat(action).start();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("lặp sau 400ms, mỗi 80ms", () => {
    const action = vi.fn();
    createHoldRepeat(action).start();
    vi.advanceTimersByTime(399);
    expect(action).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(action).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(160);
    expect(action).toHaveBeenCalledTimes(4);
  });

  it("stop dừng lặp và gọi stop hai lần không lỗi", () => {
    const action = vi.fn();
    const hold = createHoldRepeat(action);
    hold.start();
    vi.advanceTimersByTime(500);
    hold.stop();
    const n = action.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(action).toHaveBeenCalledTimes(n);
    expect(() => hold.stop()).not.toThrow();
  });

  it("start hai lần không chồng timer", () => {
    const action = vi.fn();
    const hold = createHoldRepeat(action);
    hold.start();
    hold.start();
    vi.advanceTimersByTime(400);
    expect(action).toHaveBeenCalledTimes(3);
  });

  it("action trả false thì tự dừng", () => {
    const action = vi.fn(() => false as const);
    createHoldRepeat(action).start();
    vi.advanceTimersByTime(1000);
    expect(action).toHaveBeenCalledTimes(1);
  });
});

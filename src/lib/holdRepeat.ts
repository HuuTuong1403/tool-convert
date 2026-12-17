// Giữ chuột để lặp hành động: gọi ngay, sau `delay` ms lặp mỗi `interval` ms.
// Khi action trả về false thì dừng ngay (vd. không có vùng chọn).
export function createHoldRepeat(
  action: () => void | false,
  opts: { delay?: number; interval?: number } = {}
): { start(): void; stop(): void } {
  const { delay = 400, interval = 80 } = opts;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      clearInterval(timer);
      timer = null;
    }
  };

  const stop = () => clear();

  const start = () => {
    clear();
    if (action() === false) return;
    timer = setTimeout(() => {
      const tick = () => {
        if (action() === false) stop();
      };
      tick();
      if (timer === null) return;
      timer = setInterval(tick, interval);
    }, delay);
  };

  return { start, stop };
}

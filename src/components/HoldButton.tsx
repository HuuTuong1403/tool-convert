"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { createHoldRepeat } from "@/lib/holdRepeat";

type HoldButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  "onClick" | "onPointerDown"
> & { action: () => void | false };

// Nút giữ chuột để lặp hành động; preventDefault giữ nguyên vùng chọn trong preview.
export function HoldButton({ action, ...props }: HoldButtonProps) {
  const actionRef = React.useRef(action);
  React.useEffect(() => {
    actionRef.current = action;
  }, [action]);

  const hold = React.useMemo(
    () => createHoldRepeat(() => actionRef.current()),
    []
  );

  React.useEffect(() => {
    const onBlur = () => hold.stop();
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("blur", onBlur);
      hold.stop();
    };
  }, [hold]);

  return (
    <Button
      {...props}
      // Giữ selection trong preview (cùng kiểu keepSelection)
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        hold.start();
      }}
      onPointerUp={hold.stop}
      onPointerLeave={hold.stop}
      onPointerCancel={hold.stop}
      // Kích hoạt bằng bàn phím (detail === 0); chuột đã xử lý ở pointerdown
      onClick={(e) => {
        if (e.detail === 0) actionRef.current();
      }}
    />
  );
}

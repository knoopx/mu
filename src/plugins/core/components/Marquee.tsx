import { type JSX, type ReactNode, useEffect, useRef, useState } from "react";
import {
  motion,
  useGpuix,
  useWindowSize,
  type PublicInstance,
  type StyleDesc,
} from "@gpuix/react";
import {
  MARQUEE_HOLD_MS,
  marqueeOverflow,
  marqueeTravelSeconds,
} from "../lib/ui/marquee";

const MEASURE_RETRY_MS = 16;
const MEASURE_RETRY_LIMIT = 24;

export interface MarqueeProps {
  children: ReactNode;

  contentKey?: string;

  style?: Partial<StyleDesc>;
}

export function Marquee(props: MarqueeProps): JSX.Element {
  const { renderer } = useGpuix();
  const { width: windowWidth } = useWindowSize();
  const viewportRef = useRef<PublicInstance | null>(null);
  const contentRef = useRef<PublicInstance | null>(null);
  const [overflow, setOverflow] = useState(0);

  const [atFarEnd, setAtFarEnd] = useState(false);
  const holdRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (renderer === null) return;
    let retry: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;
    const measure = (): boolean => {
      const viewport = viewportRef.current;
      const content = contentRef.current;
      if (viewport === null || content === null) return false;
      const viewportBox = renderer.getElementBounds?.(viewport.id) ?? null;
      const contentBox = renderer.getElementBounds?.(content.id) ?? null;
      if (viewportBox === null || contentBox === null) return false;
      setOverflow(marqueeOverflow(contentBox.width, viewportBox.width));
      return true;
    };
    if (!measure()) {
      retry = setInterval(() => {
        attempts += 1;
        if (measure() || attempts >= MEASURE_RETRY_LIMIT) {
          if (retry !== null) clearInterval(retry);
          retry = null;
        }
      }, MEASURE_RETRY_MS);
    }
    return () => {
      if (retry !== null) clearInterval(retry);
    };
  }, [renderer, windowWidth, props.contentKey]);

  useEffect(() => {
    if (holdRef.current !== null) {
      clearTimeout(holdRef.current);
      holdRef.current = null;
    }
    if (overflow <= 0) {
      setAtFarEnd(true);
      return;
    }
    setAtFarEnd(false);
    holdRef.current = setTimeout(() => {
      holdRef.current = null;
      setAtFarEnd(true);
    }, MARQUEE_HOLD_MS);
  }, [overflow]);

  useEffect(
    () => () => {
      if (holdRef.current !== null) clearTimeout(holdRef.current);
    },
    [],
  );

  const travel = marqueeTravelSeconds(overflow);
  const turnAround = (): void => {
    if (overflow <= 0) return;
    if (holdRef.current !== null) clearTimeout(holdRef.current);
    holdRef.current = setTimeout(() => {
      holdRef.current = null;
      setAtFarEnd((far) => !far);
    }, MARQUEE_HOLD_MS);
  };

  return (
    <div
      ref={viewportRef}
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        overflow: "hidden",
        minWidth: 0,
        ...props.style,
      }}
    >
      <motion.div
        ref={contentRef}
        animate={{ left: atFarEnd ? -overflow : 0 }}
        transition={{ duration: travel, ease: "linear" }}
        onMotionComplete={turnAround}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        {props.children}
      </motion.div>
    </div>
  );
}

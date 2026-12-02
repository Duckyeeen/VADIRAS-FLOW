import { useEffect, useRef } from 'react';
import {
  createVadirScene,
  type AccountVisualMode,
  type VadirSceneController,
} from '../scene/vadirScene';

interface CobaltBackdropCanvasProps {
  mode: AccountVisualMode;
}

export function CobaltBackdropCanvas({ mode }: CobaltBackdropCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<VadirSceneController | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let controller: VadirSceneController | null = null;
    try {
      controller = createVadirScene(container, { reducedMotion });
      controllerRef.current = controller;
    } catch {
      // Fall back silently to the pure CSS cobalt gradient if WebGL is unavailable
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        controller?.resize(width, height);
      }
    });
    resizeObserver.observe(container);

    const handlePointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      controller?.setPointer(nx, ny);
    };

    const handlePointerLeave = () => {
      controller?.setPointer(0, 0);
    };

    const parent = container.parentElement;
    parent?.addEventListener('pointermove', handlePointerMove, { passive: true });
    parent?.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      parent?.removeEventListener('pointermove', handlePointerMove);
      parent?.removeEventListener('pointerleave', handlePointerLeave);
      resizeObserver.disconnect();
      controller?.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setMode(mode);
  }, [mode]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none overflow-hidden"
      aria-hidden="true"
    />
  );
}

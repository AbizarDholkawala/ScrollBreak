import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import overlayCss from './overlay.css?inline';
import { OverlayApp } from './OverlayApp';
import type { OverlayViewState } from '../../types';

const HOST_ID = 'scrollbreak-shadow-host';

function normalizeRemToPx(css: string): string {
  // YouTube sets html { font-size: 10px } which otherwise shrinks Tailwind rem utilities inside Shadow DOM.
  return css.replace(/(-?\d*\.?\d+)rem\b/g, (_match, val: string) => {
    const px = Number.parseFloat(val) * 16;
    return `${px}px`;
  });
}

export interface OverlayController {
  render(state: OverlayViewState): void;
  hide(): void;
  destroy(): void;
}

export function createShadowOverlayController(handlers: {
  onPrimaryExit: (href: string) => void;
  onCloseTab: () => void;
  onOpenOptions: () => void;
}): OverlayController {
  let host: HTMLElement | null = null;
  let root: Root | null = null;
  let mountPoint: HTMLElement | null = null;
  let pendingState: OverlayViewState | null = null;

  const ensureMounted = (): boolean => {
    const parent = document.body || document.documentElement;
    if (!parent) return false;

    if (root && host && host.isConnected) {
      if (document.body && host.parentElement !== document.body) {
        document.body.appendChild(host);
      }
      return true;
    }

    const existing = document.getElementById(HOST_ID);
    if (existing) {
      existing.remove();
    }

    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.position = 'fixed';
    host.style.inset = '0';
    host.style.zIndex = '2147483647';
    host.style.pointerEvents = 'none';
    parent.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = normalizeRemToPx(overlayCss);
    shadow.appendChild(styleEl);

    mountPoint = document.createElement('div');
    mountPoint.id = 'scrollbreak-mount';
    shadow.appendChild(mountPoint);

    root = createRoot(mountPoint);
    return true;
  };

  const renderTree = (state: OverlayViewState | null) => {
    if (!ensureMounted() || !root) {
      pendingState = state;
      return;
    }
    root.render(
      <React.StrictMode>
        <OverlayApp
          viewState={state}
          onPrimaryExit={handlers.onPrimaryExit}
          onCloseTab={handlers.onCloseTab}
          onOpenOptions={handlers.onOpenOptions}
          onDismissToast={() => renderTree(null)}
        />
      </React.StrictMode>,
    );
  };

  const onDomReady = () => {
    if (pendingState !== null) {
      const next = pendingState;
      pendingState = null;
      renderTree(next);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  }

  return {
    render(state: OverlayViewState) {
      renderTree(state);
    },
    hide() {
      pendingState = null;
      if (root) {
        renderTree(null);
      }
    },
    destroy() {
      document.removeEventListener('DOMContentLoaded', onDomReady);
      if (root) {
        root.unmount();
        root = null;
      }
      if (host) {
        host.remove();
        host = null;
      }
      mountPoint = null;
    },
  };
}

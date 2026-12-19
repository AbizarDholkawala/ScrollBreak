import type { RuntimeMessage } from '../types';

export function sendRuntimeMessage(message: RuntimeMessage): Promise<void> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, () => {
        // Swallow lastError if service worker was waking or closed
        void chrome.runtime.lastError;
        resolve();
      });
    } catch {
      resolve();
    }
  });
}

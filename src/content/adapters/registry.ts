import type { AdapterHostContext, BasePlatformAdapter } from './base';
import { InstagramAdapter } from './instagram';
import { YouTubeAdapter } from './youtube';
import type { PlatformId } from '../../types';

export function detectPlatformFromHost(hostname: string): PlatformId | null {
  const host = hostname.toLowerCase();
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    return 'instagram';
  }
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    return 'youtube';
  }
  return null;
}

export function createAdapterForHost(
  hostname: string,
  ctx: AdapterHostContext,
): BasePlatformAdapter | null {
  const platform = detectPlatformFromHost(hostname);
  switch (platform) {
    case 'instagram':
      return new InstagramAdapter(ctx);
    case 'youtube':
      return new YouTubeAdapter(ctx);
    default:
      return null;
  }
}

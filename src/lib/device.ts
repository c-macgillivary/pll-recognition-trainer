export interface DeviceInfo {
  userAgent: string;
  /** navigator.userAgentData.mobile, in browsers that have it. */
  uaMobile?: boolean;
  maxTouchPoints: number;
  /** The only pointer is a finger: no mouse or trackpad. */
  touchOnly: boolean;
}

/**
 * Phones and tablets. The trainer is answered on a keyboard, so these get a notice that
 * mobile isn't supported yet.
 */
export function isMobile(d: DeviceInfo): boolean {
  if (d.uaMobile) return true;
  if (/Android|iPhone|iPad|iPod|Mobi/i.test(d.userAgent)) return true;
  // iPads ask for the desktop site, so they look like a Mac, except for the touch screen.
  if (/Macintosh/.test(d.userAgent) && d.maxTouchPoints > 1) return true;
  return d.touchOnly;
}

export function currentDevice(): DeviceInfo {
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  return {
    userAgent: nav.userAgent,
    uaMobile: nav.userAgentData?.mobile,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    touchOnly: typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches,
  };
}

export type Platform = 'desktop' | 'mobile';

/** This device: phones and tablets are 'mobile'. Tests (no browser) count as desktop. */
export const PLATFORM: Platform =
  typeof navigator !== 'undefined' && isMobile(currentDevice()) ? 'mobile' : 'desktop';

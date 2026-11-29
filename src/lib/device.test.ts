import { describe, expect, it } from 'vitest';
import { isMobile, type DeviceInfo } from './device';

const desktop: DeviceInfo = {
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
  maxTouchPoints: 0,
  touchOnly: false,
};

describe('isMobile', () => {
  it('leaves desktops and laptops alone', () => {
    expect(isMobile(desktop)).toBe(false);
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15';
    expect(isMobile({ ...desktop, userAgent: mac })).toBe(false);
    // A touchscreen laptop still has a trackpad.
    expect(isMobile({ ...desktop, maxTouchPoints: 10 })).toBe(false);
  });

  it('spots phones and tablets', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1';
    const android = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36';
    const androidTablet = 'Mozilla/5.0 (Linux; Android 16; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36';
    const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15';
    expect(isMobile({ ...desktop, userAgent: iphone, maxTouchPoints: 5 })).toBe(true);
    expect(isMobile({ ...desktop, userAgent: android, maxTouchPoints: 5 })).toBe(true);
    expect(isMobile({ ...desktop, userAgent: androidTablet, maxTouchPoints: 10 })).toBe(true);
    expect(isMobile({ ...desktop, userAgent: ipad, maxTouchPoints: 5 })).toBe(true);
    expect(isMobile({ ...desktop, uaMobile: true })).toBe(true);
    expect(isMobile({ ...desktop, touchOnly: true })).toBe(true);
  });
});

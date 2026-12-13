import { describe, expect, it } from 'vitest';
import { deviceLabel } from './device-label';

const UA = {
  chromeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsungAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  firefoxLinux: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

describe('deviceLabel', () => {
  it.each([
    [UA.chromeWindows, 'Chrome · Windows'],
    [UA.edgeWindows, 'Edge · Windows'],
    [UA.safariIphone, 'Safari · iOS'],
    [UA.chromeIphone, 'Chrome · iOS'],
    [UA.chromeAndroid, 'Chrome · Android'],
    [UA.samsungAndroid, 'Samsung Internet · Android'],
    [UA.safariMac, 'Safari · macOS'],
    [UA.firefoxLinux, 'Firefox · Linux'],
  ])('%s → %s', (ua, label) => {
    expect(deviceLabel(ua)).toBe(label);
  });

  it('handles missing or unknown user agents', () => {
    expect(deviceLabel(undefined)).toBe('Dispositivo desconhecido');
    expect(deviceLabel('')).toBe('Dispositivo desconhecido');
    expect(deviceLabel('curl/8.0')).toBe('Navegador · sistema desconhecido');
  });
});

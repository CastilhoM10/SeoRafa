/**
 * Human label for a session's device, shown in "Meus dispositivos" (ex.: "Chrome · Windows").
 * Deliberately simple: good enough to recognise a device, not a full UA parser.
 */

const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/CriOS\/|Chrome\//, 'Chrome'],
  [/Version\/.*Safari\//, 'Safari'],
];

// Order matters: iOS UAs contain "like Mac OS X", Android UAs contain "Linux".
const SYSTEMS: [RegExp, string][] = [
  [/iPhone|iPad|iPod/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

const match = (ua: string, rules: [RegExp, string][]) => rules.find(([re]) => re.test(ua))?.[1];

export function deviceLabel(userAgent: string | null | undefined): string {
  if (!userAgent) return 'Dispositivo desconhecido';
  const browser = match(userAgent, BROWSERS) ?? 'Navegador';
  const system = match(userAgent, SYSTEMS) ?? 'sistema desconhecido';
  return `${browser} · ${system}`;
}

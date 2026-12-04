import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/** Le plantage TestFlight 13–14 : ExpoFont cherchait `_classTypes` dans un ExpoModulesCore trop ancien. */
export function fontLaunchSafe(coreVersion: string, fontVersion: string): boolean {
  const [major, minor, patch] = coreVersion.split('.').map(Number);
  const coreOk = major > 58 || (major === 58 && (minor > 0 || patch >= 30));
  return coreOk && fontVersion.startsWith('58.0.12');
}

test('le démarrage charge ExpoFont sans l’ancien cœur natif', () => {
  const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8')) as {
    packages: Record<string, { version?: string }>;
  };
  const core = lock.packages['node_modules/expo-modules-core']?.version ?? '';
  const font = lock.packages['node_modules/expo-font']?.version ?? '';
  assert.equal(fontLaunchSafe(core, font), true);
  assert.equal(fontLaunchSafe('58.0.26', '58.0.12'), false);
  const coreApi = readFileSync(new URL('../../node_modules/expo-modules-core/ios/Core/Protocols/AnyModule.swift', import.meta.url), 'utf8');
  const fontPod = readFileSync(new URL('../../node_modules/expo-font/ios/ExpoFont.podspec', import.meta.url), 'utf8');
  assert.match(coreApi, /static var _classTypes/);
  assert.match(fontPod, /s\.dependency 'ExpoModulesCore'/);
  const layout = readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
  const fonts = readFileSync(new URL('../ui/fonts.tsx', import.meta.url), 'utf8');
  assert.match(layout, /<FontProvider>/);
  assert.match(fonts, /useFonts/);
  assert.match(fonts, /from 'expo-font'/);
  assert.match(fonts, /EMPTY/);
});

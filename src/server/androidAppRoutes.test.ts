import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  APK_UPLOAD_DIR,
  __resetAndroidAppConfigCacheForTests,
  isValidApkZipMagic,
  loadAndroidAppConfig,
  resolveApkDiskPath,
  saveAndroidAppConfig,
} from './androidAppRoutes.ts';

const CONFIG_PATH = path.resolve(process.cwd(), 'data', 'android-app-config.json');
const HAD_ORIGINAL_CONFIG = fs.existsSync(CONFIG_PATH);
const ORIGINAL_CONFIG_RAW = HAD_ORIGINAL_CONFIG ? fs.readFileSync(CONFIG_PATH, 'utf8') : null;

describe('androidAppRoutes helpers & persistence', () => {
  after(() => {
    __resetAndroidAppConfigCacheForTests();
    if (HAD_ORIGINAL_CONFIG && ORIGINAL_CONFIG_RAW !== null) {
      fs.writeFileSync(CONFIG_PATH, ORIGINAL_CONFIG_RAW, 'utf8');
    } else if (fs.existsSync(CONFIG_PATH)) {
      fs.unlinkSync(CONFIG_PATH);
    }
  });

  it('validates ZIP/APK PK magic bytes strictly', () => {
    assert.equal(isValidApkZipMagic(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])), true);
    assert.equal(isValidApkZipMagic(Buffer.from('not-an-apk-file')), false);
    assert.equal(isValidApkZipMagic(Buffer.from([0x50, 0x4b])), false);
  });

  it('prevents path traversal when resolving APK disk paths', () => {
    assert.equal(resolveApkDiskPath('../secret.apk'), null);
    assert.equal(resolveApkDiskPath('../../etc/passwd'), null);
    assert.equal(resolveApkDiskPath('not-apk.txt'), null);
    assert.equal(resolveApkDiskPath('nonexistent-file-12345.apk'), null);
  });

  it('persists and reloads Android app & landing popup config safely', async () => {
    __resetAndroidAppConfigCacheForTests();
    const initial = await loadAndroidAppConfig();

    const saved = await saveAndroidAppConfig({
      ...initial,
      versionName: '2.3.4',
      versionCode: 24,
      popupEnabled: true,
      popupPosition: 'modal',
      popupDelaySeconds: 4,
      popupTitle: 'Coba RuangRT Android v2.3.4',
      showOnlyOnMobile: true,
    });

    assert.equal(saved.versionName, '2.3.4');
    assert.equal(saved.versionCode, 24);
    assert.equal(saved.popupPosition, 'modal');
    assert.equal(saved.popupDelaySeconds, 4);
    assert.equal(saved.showOnlyOnMobile, true);

    __resetAndroidAppConfigCacheForTests();
    const reloaded = await loadAndroidAppConfig();
    assert.equal(reloaded.versionName, '2.3.4');
    assert.equal(reloaded.popupTitle, 'Coba RuangRT Android v2.3.4');
    assert.equal(reloaded.popupPosition, 'modal');
  });

  it('resolves existing APK file inside APK_UPLOAD_DIR only', () => {
    fs.mkdirSync(APK_UPLOAD_DIR, { recursive: true });
    const dummyName = `test-ruangrt-${Date.now()}.apk`;
    const dummyPath = path.join(APK_UPLOAD_DIR, dummyName);
    fs.writeFileSync(dummyPath, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]));
    try {
      assert.equal(resolveApkDiskPath(dummyName), dummyPath);
    } finally {
      if (fs.existsSync(dummyPath)) fs.unlinkSync(dummyPath);
    }
  });

  it('persists custom 3-phone mockup screens and rejects path traversal URLs', async () => {
    __resetAndroidAppConfigCacheForTests();
    const initial = await loadAndroidAppConfig();
    assert.equal(initial.mockupScreens.length, 3);

    const saved = await saveAndroidAppConfig({
      ...initial,
      mockupScreens: [
        {
          imageUrl: '/uploads/mockups/custom-1.jpg',
          label: 'Layar Peta Baru',
          caption: 'Peta warga RT terbaru',
        },
        {
          imageUrl: '../../etc/passwd',
          label: 'Layar Tengah',
          caption: 'Harus fallback ke default aman',
        },
        {
          imageUrl: '/assets/app-mockups/screen-4-warga.jpg',
          label: 'Portal Warga',
          caption: 'Tampilan warga',
        },
      ],
    });

    assert.equal(saved.mockupScreens[0].imageUrl, '/uploads/mockups/custom-1.jpg');
    assert.equal(saved.mockupScreens[0].label, 'Layar Peta Baru');
    assert.equal(saved.mockupScreens[1].imageUrl, '/assets/app-mockups/screen-2-beranda.jpg');
    assert.equal(saved.mockupScreens[2].imageUrl, '/assets/app-mockups/screen-4-warga.jpg');
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectInstallEnvironment,
  buildAndroidChromeIntentUrl,
} from './installPrompt';

test('detectInstallEnvironment identifies Android Chrome correctly', () => {
  const env = detectInstallEnvironment(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    'Linux armv8l',
    5,
    false
  );
  assert.equal(env.os, 'android');
  assert.equal(env.browser, 'chrome');
  assert.equal(env.isAndroid, true);
  assert.equal(env.isIOS, false);
  assert.equal(env.isInAppBrowser, false);
  assert.equal(env.recommendedTab, 'android');
});

test('detectInstallEnvironment identifies Android Samsung Internet', () => {
  const env = detectInstallEnvironment(
    'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36',
    'Linux armv8l',
    5,
    false
  );
  assert.equal(env.os, 'android');
  assert.equal(env.browser, 'samsung');
  assert.equal(env.isInAppBrowser, false);
  assert.equal(env.recommendedTab, 'android');
});

test('detectInstallEnvironment identifies Android WhatsApp & Instagram in-app browsers', () => {
  const wa = detectInstallEnvironment(
    'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.8',
    'Linux armv8l',
    5,
    false
  );
  assert.equal(wa.os, 'android');
  assert.equal(wa.browser, 'in-app');
  assert.equal(wa.isInAppBrowser, true);
  assert.equal(wa.inAppName, 'WhatsApp');
  assert.equal(wa.recommendedTab, 'android');

  const ig = detectInstallEnvironment(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 Instagram 326.0.0.21.97',
    'iPhone',
    5,
    false
  );
  assert.equal(ig.os, 'ios');
  assert.equal(ig.browser, 'in-app');
  assert.equal(ig.isInAppBrowser, true);
  assert.equal(ig.inAppName, 'Instagram');
  assert.equal(ig.recommendedTab, 'ios');
});

test('detectInstallEnvironment identifies iPhone Safari, iPhone Chrome, and iPadOS desktop UA', () => {
  const iphoneSafari = detectInstallEnvironment(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    'iPhone',
    5,
    false
  );
  assert.equal(iphoneSafari.os, 'ios');
  assert.equal(iphoneSafari.browser, 'safari');
  assert.equal(iphoneSafari.isIOS, true);
  assert.equal(iphoneSafari.recommendedTab, 'ios');

  const iphoneChrome = detectInstallEnvironment(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1',
    'iPhone',
    5,
    false
  );
  assert.equal(iphoneChrome.os, 'ios');
  assert.equal(iphoneChrome.browser, 'chrome');
  assert.equal(iphoneChrome.recommendedTab, 'ios');

  const ipadDesktopUA = detectInstallEnvironment(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    'MacIntel',
    5,
    false
  );
  assert.equal(ipadDesktopUA.os, 'ios');
  assert.equal(ipadDesktopUA.isIOS, true);
  assert.equal(ipadDesktopUA.recommendedTab, 'ios');
});

test('detectInstallEnvironment identifies macOS Safari, Windows Chrome, Firefox, and iframe', () => {
  const macSafari = detectInstallEnvironment(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    'MacIntel',
    0,
    false
  );
  assert.equal(macSafari.os, 'macos');
  assert.equal(macSafari.browser, 'safari');
  assert.equal(macSafari.recommendedTab, 'desktop');

  const winChrome = detectInstallEnvironment(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Win32',
    0,
    true
  );
  assert.equal(winChrome.os, 'windows');
  assert.equal(winChrome.browser, 'chrome');
  assert.equal(winChrome.isEmbeddedIframe, true);
  assert.equal(winChrome.recommendedTab, 'desktop');

  const firefox = detectInstallEnvironment(
    'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0',
    'Linux x86_64',
    0,
    false
  );
  assert.equal(firefox.os, 'linux');
  assert.equal(firefox.browser, 'firefox');
  assert.equal(firefox.recommendedTab, 'desktop');
});

test('buildAndroidChromeIntentUrl formats HTTPS URLs for Android Chrome intent cleanly', () => {
  assert.equal(
    buildAndroidChromeIntentUrl('https://jiyoo.in/shop?section=retail#top'),
    'intent://jiyoo.in/shop?section=retail#top#Intent;scheme=https;package=com.android.chrome;end'
  );
  assert.equal(buildAndroidChromeIntentUrl('not-a-url'), 'not-a-url');
});

/* global window */
window.__jiyooDeferredPrompt = null;
window.__jiyooAppInstalled = false;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  window.__jiyooDeferredPrompt = e;
});
window.addEventListener('appinstalled', function () {
  window.__jiyooDeferredPrompt = null;
  window.__jiyooAppInstalled = true;
});

(() => {
  const $ = (id) => document.getElementById(id);

  const year = $('year');
  if (year) year.textContent = String(new Date().getFullYear());

  const menuButton = $('menu-toggle');
  const mainNav = $('main-nav');
  if (menuButton && mainNav) {
    document.body.classList.add('menu-ready');

    const closeMenu = () => {
      menuButton.setAttribute('aria-expanded', 'false');
      mainNav.classList.remove('is-open');
    };

    menuButton.addEventListener('click', () => {
      const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
      menuButton.setAttribute('aria-expanded', String(!isOpen));
      mainNav.classList.toggle('is-open', !isOpen);
    });

    mainNav.addEventListener('click', (event) => {
      if (event.target.closest('a')) closeMenu();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menuButton.focus();
      }
    });
  }

  const playButton = $('play-button');
  const apkButton = $('apk-button');
  if (!playButton || !apkButton) return;

  const disable = (element, label) => {
    element.classList.add('is-disabled');
    element.setAttribute('aria-disabled', 'true');
    element.setAttribute('tabindex', '-1');
    element.removeAttribute('href');
    const badge = element.querySelector('.button-status');
    if (badge) badge.textContent = label;
  };

  const enable = (element, url, label) => {
    if (!url || !/^https:\/\//i.test(url)) return false;
    element.classList.remove('is-disabled');
    element.removeAttribute('aria-disabled');
    element.removeAttribute('tabindex');
    element.href = url;
    element.target = '_blank';
    element.rel = 'noopener noreferrer';
    const badge = element.querySelector('.button-status');
    if (badge) badge.textContent = label;
    return true;
  };

  disable(playButton, 'Coming soon');
  disable(apkButton, 'Not released');

  fetch('./release.json', { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error('Release information unavailable');
      return response.json();
    })
    .then((release) => {
      const isReleased = release.status === 'released' && typeof release.version === 'string' && release.version.trim().length > 0;
      const validHash = typeof release.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(release.sha256);
      const validSize = Number.isSafeInteger(release.apkBytes) && release.apkBytes > 0;
      const apkReady = isReleased && validHash && validSize && Boolean(release.apkUrl) && /^https:\/\//i.test(release.apkUrl);
      const playActive = isReleased && enable(playButton, release.playStoreUrl, 'Official listing');
      const apkActive = apkReady && enable(apkButton, release.apkUrl, 'Verified download');

      if (isReleased && (playActive || apkActive)) {
        const version = `Version ${release.version}`;
        $('release-status').textContent = `${version}${release.releaseDate ? ` · ${release.releaseDate}` : ''}`;
        $('download-hint').textContent = 'Install only from the official Project Signal website or verified Google Play listing.';
        if (apkActive) {
          $('checksum').hidden = false;
          $('checksum').textContent = `APK SHA-256: ${release.sha256}`;
          if (!playActive) $('download-hint').textContent = 'Direct download is available. Check the APK checksum before installing.';
        }
        if (release.minimumAndroid) {
          $('download-hint').textContent += ` Minimum Android: ${release.minimumAndroid}.`;
        }
        if (release.supportEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(release.supportEmail)) {
          $('support-link').href = `mailto:${release.supportEmail}`;
          $('support-link').textContent = 'Contact support';
        }
      }
    })
    .catch(() => {
      $('release-status').textContent = 'In development · release details not available';
      $('download-hint').textContent = 'Release details could not be loaded. Downloads remain unavailable until an official release is published.';
    });
})();

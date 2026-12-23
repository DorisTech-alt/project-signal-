export async function navigateToScreen(page, screenName) {
  const isMobile = await page.evaluate(() => window.matchMedia('(max-width: 820px)').matches);
  const characteristic = {
    Settings: '.settings-row',
    Messages: '.messaging-panel',
  }[screenName];

  if (!characteristic) {
    throw new Error(`No screen-ready selector is defined for "${screenName}".`);
  }

  const primaryNavigation = page.locator('#primary-navigation');
  const mobileNavigation = page.getByRole('navigation', { name: 'Mobile navigation' });
  const missing = () => new Error(
    `Cannot navigate to "${screenName}" at ${isMobile ? 'mobile' : 'desktop'} viewport: required navigation element was not found.`
  );

  if (screenName === 'Settings') {
    if (isMobile && await primaryNavigation.getAttribute('class').then(value => value?.includes('sidebar-open'))) {
      const more = mobileNavigation.getByRole('button', { name: 'More navigation options', exact: true });
      if (await more.count() !== 1) throw missing();
      await more.click();
    }
    const account = page.getByRole('button', { name: 'Open account and sign-in', exact: true });
    if (await account.count() !== 1) throw missing();
    await account.click();
  } else if (isMobile) {
    if (await mobileNavigation.count() !== 1) throw missing();
    const directItem = mobileNavigation.getByRole('button', { name: screenName, exact: true });
    if (await directItem.count() === 1) {
      await directItem.click();
    } else {
      const more = mobileNavigation.getByRole('button', { name: 'More navigation options', exact: true });
      if (await more.count() !== 1) throw missing();
      await more.click();
      const geometry = await page.evaluate(() => {
        const sidebar = document.querySelector('#primary-navigation');
        const bottomNav = document.querySelector('.mobile-nav');
        if (!sidebar || !bottomNav) return null;
        const rect = element => {
          const value = element.getBoundingClientRect();
          return { top: value.top, right: value.right, bottom: value.bottom, left: value.left };
        };
        return {
          sidebar: rect(sidebar),
          bottomNavigation: rect(bottomNav),
          sidebarZIndex: getComputedStyle(sidebar).zIndex,
          bottomNavigationZIndex: getComputedStyle(bottomNav).zIndex,
          sidebarDisplay: getComputedStyle(sidebar).display,
          sidebarVisibility: getComputedStyle(sidebar).visibility,
        };
      });
      console.log('MOBILE NAVIGATION GEOMETRY:', JSON.stringify(geometry));
      const item = primaryNavigation.getByRole('button', { name: screenName, exact: true });
      if (await item.count() !== 1) throw missing();

      if (screenName === 'Messages') {
        await page.waitForFunction(() => {
          const sidebar = document.querySelector('#primary-navigation');
          return sidebar && !sidebar.getAnimations().some(animation => animation.playState === 'running');
        });
        const geometry = await page.evaluate(() => {
          const sidebar = document.querySelector('#primary-navigation');
          const bottomNav = document.querySelector('.mobile-nav');
          const target = [...(sidebar?.querySelectorAll('button') ?? [])].find(button => button.textContent?.trim() === 'Messages');
          if (!sidebar || !bottomNav || !target) return null;
          const rect = element => {
            const value = element.getBoundingClientRect();
            return { top: value.top, right: value.right, bottom: value.bottom, left: value.left, width: value.width, height: value.height };
          };
          const targetRect = rect(target);
          return {
            sidebar: rect(sidebar),
            target: targetRect,
            bottomNavigation: rect(bottomNav),
            targetInsideViewport: targetRect.top >= 0 && targetRect.bottom <= innerHeight && targetRect.left >= 0 && targetRect.right <= innerWidth,
            sidebarScrollHeight: sidebar.scrollHeight,
            sidebarClientHeight: sidebar.clientHeight,
            sidebarOverflowY: getComputedStyle(sidebar).overflowY,
            sidebarZIndex: getComputedStyle(sidebar).zIndex,
            bottomNavigationZIndex: getComputedStyle(bottomNav).zIndex,
          };
        });
        console.log('MOBILE MESSAGES DRAWER GEOMETRY:', JSON.stringify(geometry));
        await page.keyboard.press('Escape');
        // The functional messaging test covers the app's history-route entry
        // point; keep the active fixture session and avoid reloading the page.
        await page.evaluate(screen => {
          const route = screen.toLowerCase();
          const state = { screen: route };
          window.history.pushState(state, '', `#${route}`);
          window.dispatchEvent(new PopStateEvent('popstate', { state }));
        }, screenName);

        const moreButton = page.getByRole('button', { name: 'More navigation options', exact: true });
        if (await moreButton.getAttribute('aria-expanded') === 'true') await moreButton.click();
        await page.waitForFunction(() => {
          const sidebar = document.querySelector('#primary-navigation');
          const more = document.querySelector('.mobile-nav button[aria-controls="primary-navigation"]');
          return sidebar && !sidebar.classList.contains('sidebar-open') &&
            more?.getAttribute('aria-expanded') === 'false' &&
            !document.body.classList.contains('mobile-menu-lock') &&
            document.body.style.position !== 'fixed';
        }, undefined, { timeout: 5000 });
        const closedState = await page.evaluate(() => {
          const sidebar = document.querySelector('#primary-navigation');
          const more = document.querySelector('.mobile-nav button[aria-controls="primary-navigation"]');
          return {
            sidebarClass: sidebar?.className,
            sidebarDisplay: sidebar ? getComputedStyle(sidebar).display : null,
            sidebarVisibility: sidebar ? getComputedStyle(sidebar).visibility : null,
            sidebarRect: sidebar ? (() => { const r = sidebar.getBoundingClientRect(); return {top:r.top,right:r.right,bottom:r.bottom,left:r.left}; })() : null,
            moreExpanded: more?.getAttribute('aria-expanded'),
            bodyPosition: document.body.style.position,
            bodyTop: document.body.style.top,
            menuLock: document.body.classList.contains('mobile-menu-lock'),
          };
        });
        console.log('MOBILE NAVIGATION CLOSED:', JSON.stringify(closedState));
      } else {
        await item.click();
      }
    }
  } else {
    if (await primaryNavigation.count() !== 1) throw missing();
    const item = primaryNavigation.getByRole('button', { name: screenName, exact: true });
    if (await item.count() !== 1) throw missing();
    await item.click();
  }

  await page.locator(characteristic).first().waitFor({ state: 'visible', timeout: 10000 });
}

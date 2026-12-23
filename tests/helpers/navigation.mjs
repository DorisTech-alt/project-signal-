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
      await item.click();
    }
  } else {
    if (await primaryNavigation.count() !== 1) throw missing();
    const item = primaryNavigation.getByRole('button', { name: screenName, exact: true });
    if (await item.count() !== 1) throw missing();
    await item.click();
  }

  await page.locator(characteristic).first().waitFor({ state: 'visible', timeout: 10000 });
}

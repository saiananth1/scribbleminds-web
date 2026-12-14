for (const menu of document.querySelectorAll('.site-header details')) {
  const closeOutside = (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  };
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open && menu.getClientRects().length) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
  });
}

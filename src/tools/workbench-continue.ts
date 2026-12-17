import { continueHref, type ContinueTarget } from './continue-links';
import { toolIconPath } from './tool-icon';

/** Compact "Or continue in" list for workbench result panels (no blob handoff). */
export function appendWorkbenchContinue(host: HTMLElement, targets: readonly ContinueTarget[], isApp: boolean) {
  const nav = document.createElement('nav');
  nav.className = 'compress-continue';
  nav.setAttribute('data-compress-continue', '');
  nav.setAttribute('aria-label', 'Or continue in');
  const heading = document.createElement('p');
  heading.className = 'compress-continue-heading';
  heading.textContent = 'Or continue in';
  const list = document.createElement('ul');
  list.className = 'compress-continue-list';
  for (const target of targets) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = continueHref(target, isApp);
    link.setAttribute('aria-label', `Continue in ${target.label}`);
    const glyph = document.createElement('span');
    glyph.className = 'compress-continue-glyph';
    glyph.setAttribute('aria-hidden', 'true');
    const icon = document.createElement('img');
    icon.src = toolIconPath(target.slug);
    icon.width = 28;
    icon.height = 28;
    icon.alt = '';
    icon.loading = 'lazy';
    icon.decoding = 'async';
    glyph.append(icon);
    const name = document.createElement('span');
    name.className = 'compress-continue-name';
    name.textContent = target.label;
    const chevron = document.createElement('span');
    chevron.className = 'compress-continue-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '›';
    link.append(glyph, name, chevron);
    item.append(link);
    list.append(item);
  }
  nav.append(heading, list);
  host.append(nav);
}
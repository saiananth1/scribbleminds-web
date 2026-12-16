import type { PageSize } from './page-layout';

const ns = 'http://www.w3.org/2000/svg';

/** Keep type in page units as the rendered sheet zooms or resizes. */
export function textLayer({ width, height }: PageSize) {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;white-space:pre;fill:currentColor';
  return svg;
}

export function addLine(svg: SVGSVGElement, text: string, x: number, y: number, size: number, length: number) {
  const label = document.createElementNS(ns, 'text');
  label.setAttribute('x', String(x));
  label.setAttribute('y', String(y));
  label.setAttribute('font-size', String(size));
  label.setAttribute('textLength', String(length));
  label.setAttribute('lengthAdjust', 'spacingAndGlyphs');
  label.textContent = text;
  svg.append(label);
  return label;
}

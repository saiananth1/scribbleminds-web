import { ToolError } from '../types';

export function encodeCanvas(canvas: HTMLCanvasElement, type: 'image/jpeg' | 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob?.size && blob.type === type) resolve(blob);
      else reject(new ToolError('Your browser could not export this page. Try a smaller page or another browser.'));
    }, type, quality);
  });
}

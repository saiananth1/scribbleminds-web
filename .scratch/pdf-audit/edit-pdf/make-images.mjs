// Creates the throwaway image fixtures used by the edit-pdf audit.
import sharp from 'sharp';

await sharp({ create: { width: 160, height: 80, channels: 4, background: { r: 34, g: 81, b: 255, alpha: 1 } } })
  .png().toFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf/logo.png');
await sharp({ create: { width: 120, height: 120, channels: 3, background: { r: 213, g: 31, b: 49 } } })
  .jpeg().toFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf/red.jpg');
console.log('fixtures written');

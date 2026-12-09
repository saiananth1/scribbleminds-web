import { imageLimits } from '../../pdf/limits';
import { pdfWorkspace } from '../../pdf/tool-definitions';

export default pdfWorkspace('images', {
  title: 'Images to PDF',
  description: 'Arrange JPEG or PNG images and save them as one PDF, with one image per page.',
  searchTerms: ['jpg to pdf', 'png to pdf', 'photos to pdf', 'combine images'],
  limitations: [imageLimits, 'Images are saved as JPEG with a white background and scaled down if above 2,400 pixels on either side or 5 megapixels. The PDF can be up to 80 MB.'],
  instructions: ['Choose the JPEG or PNG images to include.', 'Arrange and rotate the images, then choose the paper size.', 'Select Create PDF and download the result.'],
});

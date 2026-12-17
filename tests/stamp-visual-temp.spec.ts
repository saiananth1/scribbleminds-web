import {test} from '@playwright/test';
test('result capture', async ({page},info)=>{
await page.goto('/app/pdf-header-footer/');
await page.locator('input[type=file]').setInputFiles('tests/fixtures/examples/pdf-header-footer/agreement-input.pdf');
await page.getByLabel('Apply to').selectOption('odd');
await page.locator('[data-wb-run]').click();
await page.locator('[data-wb-actions] a').waitFor();
await page.locator('.wb-pdf-result').screenshot({path:'/tmp/result-'+info.project.name+'.png'});
});

E2E_BASE_URL=http://127.0.0.1:4472 npx playwright test tests/{tool-entry,number-watermark-previews,pdf-page-bounds,pdf-tools,document-conversions,png-to-jpg,ui-smallpdf-layout,ticket-12-scan-images-converter,compress-levels,json-formatter,sign-placement,pdf-annotator,edit-pdf}.spec.ts --workers=2 --timeout=60000 --output=.scratch/minimal-final-test-results > .scratch/minimal-final-tests.log 2>&1
result=$?
tail -20 .scratch/minimal-final-tests.log
exit $result

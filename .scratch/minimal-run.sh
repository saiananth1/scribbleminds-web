E2E_BASE_URL=http://127.0.0.1:4472 npx playwright test tests/{number-watermark-previews,pdf-page-bounds,pdf-tools,document-conversions,png-to-jpg,ui-smallpdf-layout,ticket-12-scan-images-converter,compress-levels,json-formatter,sign-placement,pdf-annotator,edit-pdf}.spec.ts --workers=3 --timeout=40000 --output=.scratch/minimal-test-results > .scratch/minimal-tests.log 2>&1
result=$?
tail -20 .scratch/minimal-tests.log
exit $result

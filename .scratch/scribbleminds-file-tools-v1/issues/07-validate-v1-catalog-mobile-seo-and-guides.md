# 07. Validate the V1 catalog, mobile workflows, SEO, and guides

Status: ready-for-agent
Blocked-by: [03](03-browser-image-conversion-and-editing.md), [04](04-verified-accounts-and-private-sharing.md), [05](05-advanced-pdf-workflows.md), [06](06-document-and-archival-conversions.md)

Reconcile the public catalog against the [V1 spec](../spec.md), validate the rendered experience against the [design system](../../../DESIGN.md), and use fixture results to confirm actual capabilities and limits described by the [processing feasibility notes](../../../docs/research/tool-processing-feasibility.md).

Source reconciliation: Smallpdf for all PDF tools and app-shell patterns; CloudConvert for image conversion pairs, with iLoveIMG/ImageResizer retained for the editing suite. See [Tool sources and catalog provenance](../../../docs/research/tool-sources.md).

## End-to-end acceptance

- From direct URLs and catalog navigation, guests can use every agreed processing tool free of charge. Exercise each published conversion direction from input through a verified download on supported desktop and mobile browsers. Cover invalid inputs, failure and retry, keyboard operation, 320px reflow, and the processing and sharing network boundaries.
- Exercise the sender and recipient journeys with originals and eligible tool results, including a signed PDF. Recheck direct download and storage access, wrong-account and forwarded-link denial, every expiry preset, revocation, and automatic deletion against the spec.
- Each working tool or useful pair has a pre-rendered, indexable default-English page with specific metadata, real input and output guidance, relevant how-to or FAQ content, and truthful structured data where applicable. Guides link users to working tools for portal format and file-size tasks. Verify locale-ready routing and strings, and confirm the public catalog excludes private links, AI features such as PDF chat, summarization, translation, and quiz generation, and the other out-of-scope workflows.

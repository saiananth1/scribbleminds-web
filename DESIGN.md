---
name: Scribbleminds
colors:
  canvas: "#FFFFFF"
  surface: "#FFFFFF"
  canvas-soft: "#F7F7F7"
  canvas-softer: "#FAFAFA"
  ink: "#000000"
  text: "#333333"
  text-muted: "#666666"
  hint: "#757575"
  primary: "#2251FF"
  primary-pressed: "#1C44DC"
  primary-tint: "#D9E8FC"
  on-primary: "#FFFFFF"
  deep-blue: "#051C2C"
  on-dark: "#FFFFFF"
  hover-gray: "#F1F3FD"
  active-gray: "#E3E6FC"
  hairline: "#E6E6E6"
  hairline-strong: "#D0D0D0"
  control-border: "#737C87"
  error: "#D51F31"
  error-surface: "#FFF2F3"
  disabled-bg: "#E6E6E6"
  disabled-text: "#666666"
  tag-bg: "#F1F3FD"
  tag-checked: "#D9E8FC"
  cyan: "#00A9F4"
  accent-pink: "#E6A0C8"
  accent-pale-blue: "#AAE6F0"
typography:
  family: 'Inter, "Helvetica Neue", Arial, sans-serif'
  display: { size: "64px", weight: 300, lineHeight: 1.15, letterSpacing: "-0.035em" }
  display-tablet: { size: "48px", weight: 300, lineHeight: 1.17, letterSpacing: "-0.035em" }
  display-mobile: { size: "36px", weight: 300, lineHeight: 1.2, letterSpacing: "-0.025em" }
  tool-title: { size: "44px", weight: 300, lineHeight: 1.16, letterSpacing: "-0.025em" }
  tool-title-mobile: { size: "32px", weight: 400, lineHeight: 1.2, letterSpacing: "-0.02em" }
  heading-lg: { size: "32px", weight: 500, lineHeight: 1.25 }
  heading: { size: "24px", weight: 500, lineHeight: 1.33 }
  body-lg: { size: "18px", weight: 400, lineHeight: 1.55 }
  body: { size: "16px", weight: 400, lineHeight: 1.5 }
  body-sm: { size: "14px", weight: 400, lineHeight: 1.43 }
  button: { size: "16px", weight: 500, lineHeight: 1.25 }
  eyebrow: { size: "12px", weight: 700, lineHeight: 1.33, letterSpacing: "0.06em" }
  caption: { size: "12px", weight: 400, lineHeight: 1.4 }
rounded:
  none: "0px"
  xs: "2px"
  full: "9999px"
spacing:
  xxs: "4px"
  xs: "8px"
  sm: "16px"
  md: "24px"
  lg: "32px"
  xl: "40px"
  xxl: "48px"
  section: "64px"
  section-lg: "80px"
layout:
  catalog-max: "80rem"
  workspace-max: "80rem"
  reading-max: "68ch"
  narrow-max: "30rem"
  touch-target: "44px"
  tablet: "768px"
  desktop: "1024px"
  wide: "1312px"
---

# Scribbleminds design system

## Overview

Scribbleminds pairs the restraint of the supplied McKinsey editorial reference with a layout built around selecting a file and getting a result. Large, light headings sit on white. Electric blue identifies actions and selected states. Deep navy anchors the footer and occasional guide sections. Square controls, thin separators, and deliberate space provide structure.

Reference patterns for tool scope and app workflows come from [Smallpdf](https://smallpdf.com/pdf-tools) (PDF tools and the logged-in app shell: left rail, slim header, post-upload workspace) and [CloudConvert's image converter](https://cloudconvert.com/image-converter) (image format breadth and conversion pairs), with iLoveIMG and ImageResizer as secondary benchmarks for the image editing suite. These sources are adapted to the tokens below with original copy, icons, and styling; see [Tool sources and catalog provenance](docs/research/tool-sources.md) for the per-tool mapping.

The Scribbleminds homepage opens with tool search and two directories for PDF and images. Tool pages place file selection and processing controls above instructions. Preview areas show the user's work. Guides can use original photography or sample files when the image helps explain a task.

Search-quality principle: every indexable page must earn its indexing. A page ships only when it runs a real tool and carries tool-specific content — actual formats, limits, defaults, worked examples, and failure modes — in a composition that fits its job. Shared marketing skeletons across many pages are treated as a defect (scaled-content risk), guarded by tests. App and private-sharing surfaces stay out of search. See [Google updates, spam policies, and our monthly routine](docs/research/google-updates.md) and the [Google update readiness spec](.scratch/google-update-readiness/spec.md).

The [V1 product spec](.scratch/scribbleminds-file-tools-v1/spec.md) defines what ships. This document defines how those screens look and behave.

## Colors and depth

Use the front-matter values as the design tokens.

| Role | Tokens | Usage |
| --- | --- | --- |
| Action | `{colors.primary}`, `{colors.primary-pressed}`, `{colors.on-primary}` | Primary buttons, links, and active indicators. Use pressed blue for the activated state. |
| Selected surface | `{colors.primary-tint}`, `{colors.hover-gray}`, `{colors.active-gray}` | Selected file, active filter, drag-over feedback, and interactive row states. Pair a tint with a border, icon, or label. |
| Canvas | `{colors.canvas}`, `{colors.surface}`, `{colors.canvas-soft}`, `{colors.canvas-softer}` | White pages and controls. Use soft gray for preview backgrounds and supporting sections. |
| Text | `{colors.ink}`, `{colors.text}`, `{colors.text-muted}` | Black headings, dark-gray body copy, and muted metadata. Use the hint token on white for supplementary hints. |
| Lines | `{colors.hairline}`, `{colors.hairline-strong}`, `{colors.control-border}` | Hairlines separate rows and surfaces. Use the darker control border wherever the outline identifies an interactive field or drop zone. |
| Dark sections | `{colors.deep-blue}`, `{colors.on-dark}`, `{colors.primary-tint}` | Navy footer and guide bands. Use white for text and underlined pale-blue links. |
| Errors and availability | `{colors.error}`, `{colors.error-surface}`, `{colors.disabled-bg}`, `{colors.disabled-text}` | Pair error color with a written cause and recovery step. Pair disabled controls with a reason when the reason is relevant. |
| Illustration | `{colors.cyan}`, `{colors.accent-pink}`, `{colors.accent-pale-blue}` | Optional colors within explanatory artwork. Keep interactive elements in the action palette. |

Separate surfaces with a tonal change or a border. Use a dim backdrop only where a dialog needs to distinguish itself from the page. Photography can fill a square-cornered guide frame. Keep its title and links beside or below the image so they stay readable at every crop.

## Typography

Use [Inter](https://rsms.me/inter/) for both display and interface text. Use its 300 weight for large editorial headlines, 400 for body and input text, 500 for section headings and buttons, and 700 for short category labels. Use the open font files with the system fallback stack above. Choose fonts with suitable glyph coverage as locales are added.

- Apply the 64px display token to the catalog hero on desktop, 48px on tablet, and 36px on phones. Use the smaller tool-title tokens for transactional pages.
- Keep normal instructions and input text at 16px. Use 14px for processing notes or secondary metadata and 12px for brief captions.
- Set guide copy to a comfortable line length. Allow headings, buttons, tool names, and filenames to wrap. Show tabular numerals for file sizes and times where rows need to align.

## Layout and shapes

Use the 8px spacing scale, with 4px for compact label and tag spacing. Buttons, inputs, file cards, and image frames use `{rounded.none}`. Small format or filter tags can use `{rounded.xs}`. A 48px outlined circular arrow can accompany a secondary guide link. Tool and file actions use labeled square buttons.

| Viewport | Catalog | Tool and account screens |
| --- | --- | --- |
| Under 768px | Single column, 16px side gutters, full-width search. | Stack file input, settings, preview, and result in task order. Show management actions beneath the file metadata. |
| 768–1023px | Two columns with 24px gutters. | Use one wide panel or split the workspace when controls and preview both remain usable. |
| 1024–1311px | Up to three columns with 32px outer gutters. | Place settings and preview side by side for editing tools. Simple converters use one panel. |
| 1312px and wider | Center the catalog in the max-width container. | Cap the workspace width. Keep sign-in and share forms at the narrow width. |

Arrange the visual layout in the same order as keyboard navigation. Allow a file preview to pan or zoom inside its own region. Keep the page itself free of horizontal scrolling on narrow screens.

## Components and page patterns

| Component | Design and behavior |
| --- | --- |
| Header and navigation | White bar with the Scribbleminds wordmark, **PDF tools**, **Image tools**, and account actions. Move the links into a labeled menu on narrow screens. Use an explicit current-page state. |
| Catalog search and filters | Place search after the catalog heading. Offer a visible label and task-based PDF and Image links. Use text on tool cards for the action and outcome. Keep each card's primary destination clear. |
| Primary and secondary buttons | The primary button is solid blue with white text. Secondary buttons use a white fill and blue outline. Use labels that identify the action, such as **Choose files**, **Compress PDF**, and **Download PDF**. Use at least 44px for interactive target width and height. |
| Inputs and selects | Put the label above the field. Use the control border and a visible keyboard focus ring. Place format, size, and expiry guidance near the field it explains. Mark invalid fields with text and associate the error with the input. |
| Drop zone and file list | Place a real file picker in a square, clearly bounded panel. Show supported formats beside it and use a tint to indicate an active drop target. Show selected filenames and relevant sizes. Where users can reorder files or pages, provide move controls alongside drag. |
| Editor and preview | Give thumbnails, crop regions, and preview canvases a defined background and boundary. Keep zoom, rotation, and page selection reachable by keyboard and touch. For adjustable regions, offer controls that can be operated without dragging. |
| Processing and results | Show the job's current state in the tool panel. Show percentages only when measurable. Announce meaningful status changes without shifting focus on each update. On success, give download the primary position and show the final format and size when useful. |
| Guide and footer | Use a navy footer with concise tool navigation and relevant support links. Place guides and related tools below the working tool. Use images in guides where an example helps explain a decision or result. |

## Processing and sharing states

| State | What the user sees |
| --- | --- |
| On-device tool | A short processing note beside file selection, such as “This tool processes files on your device.” Use that wording only for tools verified to handle the file locally. |
| Server-backed tool | Explain that the file will be uploaded and why, with any relevant limits and temporary retention details before the upload action. Make the action explicit, such as **Upload and convert**. |
| Input or processing failure | State the issue and how to recover. Keep valid input and settings available for correction or retry when possible. For a form with several errors, focus a short summary with links to invalid fields and show inline errors as well. |
| Create a share link | Ask for the recipient email and an expiry of 24, 48, or 72 hours, 7, 14, or 30 days, or 3 months. Explain before upload that the file will be hosted and only the intended verified account can open the link. Show the resulting expiry and a **Copy link** action. |
| Open a share link | Ask the recipient to sign in with the email the file was shared with. Use neutral feedback for a wrong account or unavailable file. Show the filename, preview, and download only after access is authorized. |
| Manage a share | In **Shared files**, show the filename, recipient, expiry, and available actions to the sender. Give **Revoke access** a clear label and state the effect at confirmation. Reflect the new status immediately after successful revocation. |

## Accessibility and review

- Use the public tool and sharing workflows in the product spec as the review surface. Check the catalog, file selection, processing, download, sign-in, and recipient access on both desktop and mobile.
- Aim for WCAG 2.2 AA. Verify at least 4.5:1 contrast for normal text and 3:1 for large text and necessary control boundaries or state indicators. Give focus a high-contrast ring that remains visible alongside borders and beneath sticky regions. Blue works on clear light surfaces. Use a light focus indication on navy and a two-color treatment where one ring would blend into the control. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- Provide text for status, selection, and errors. Give icon-only controls accessible names. Use empty alternative text for decorative images and describe images that convey necessary information.
- Test reflow at 320px, common mobile and tablet widths, and desktop. Check long filenames, longer translated labels, keyboard navigation, and the flow with motion reduced. Keep animation limited to short state transitions and respect the user's motion preference.

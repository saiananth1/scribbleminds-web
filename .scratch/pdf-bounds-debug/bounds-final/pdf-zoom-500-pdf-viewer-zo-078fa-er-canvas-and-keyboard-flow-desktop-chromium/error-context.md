# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pdf-zoom-500.spec.ts >> pdf viewer zoom reaches 500% with sharper canvas and keyboard flow
- Location: tests/pdf-zoom-500.spec.ts:17:1

# Error details

```
Test timeout of 120000ms exceeded.
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - link "Skip to main content" [ref=e2] [cursor=pointer]:
    - /url: "#main-content"
  - banner [ref=e3]:
    - generic [ref=e4]:
      - generic [ref=e5]:
        - button "Reset tool" [ref=e6] [cursor=pointer]
        - generic [ref=e10]: PDF Viewer
      - link "Sign in" [ref=e12] [cursor=pointer]:
        - /url: /app/sign-in/
  - main [ref=e13]:
    - region "PDF Viewer" [ref=e15]:
      - group "Document preview" [ref=e17]:
        - generic [ref=e19]:
          - list "Pages" [ref=e21]:
            - listitem [ref=e22]:
              - button "Preview page 1" [ref=e23] [cursor=pointer]
              - generic [ref=e25]: Page 1
            - listitem [ref=e26]:
              - button "Preview page 2" [ref=e27] [cursor=pointer]
              - generic [ref=e29]: Page 2
          - generic [ref=e30]:
            - region "Scrollable PDF preview" [ref=e31]:
              - img "Preview of page 1" [ref=e33]
            - generic [ref=e34]:
              - generic [ref=e35]:
                - button "Previous page" [disabled] [ref=e36]
                - generic [ref=e39]:
                  - spinbutton "Page number" [ref=e40]: "1"
                  - generic [ref=e41]: of 2
                - button "Next page" [ref=e42] [cursor=pointer]
              - generic [ref=e46]:
                - button "Zoom out" [ref=e47] [cursor=pointer]: −
                - generic [ref=e48]: 500%
                - button "Zoom in" [disabled] [ref=e49]: +
                - button "Fit width" [ref=e50] [cursor=pointer]: Fit
            - status [ref=e51]: Page 1 ready.
          - complementary [ref=e52]:
            - heading "PDF Viewer" [level=2] [ref=e55]
            - generic [ref=e56]:
              - button "Print PDF" [ref=e57] [cursor=pointer]
              - link "Download original PDF" [ref=e58] [cursor=pointer]:
                - /url: blob:http://127.0.0.1:4472/761e4035-6561-45db-8234-052cbd2bc63a
              - button "Upload again" [ref=e59] [cursor=pointer]
            - status [ref=e62]: zoom.pdf · 2 pages
            - alert
            - group [ref=e63]:
              - generic "Local processing & limits" [ref=e64] [cursor=pointer]
    - navigation "Workspace tools" [ref=e68]:
      - generic [ref=e69]:
        - link "Scribbleminds home" [ref=e70] [cursor=pointer]:
          - /url: /app/
        - list [ref=e74]:
          - listitem [ref=e75]:
            - link "Compress" [ref=e76] [cursor=pointer]:
              - /url: /app/compress-pdf/
          - listitem [ref=e80]:
            - link "Convert" [ref=e81] [cursor=pointer]:
              - /url: /app/pdf-converter/
          - listitem [ref=e85]:
            - link "Organize" [ref=e86] [cursor=pointer]:
              - /url: /app/organize-pdf/
          - listitem [ref=e93]:
            - link "Edit" [ref=e94] [cursor=pointer]:
              - /url: /app/edit-pdf/
          - listitem [ref=e99]:
            - link "Sign" [ref=e100] [cursor=pointer]:
              - /url: /app/sign-pdf/
          - listitem [ref=e104]:
            - link "More" [ref=e105] [cursor=pointer]:
              - /url: /app/
      - list [ref=e110]:
        - listitem [ref=e111]:
          - link "Documents" [ref=e112] [cursor=pointer]:
            - /url: /app/documents/
        - listitem [ref=e117]:
          - link "Account" [ref=e118] [cursor=pointer]:
            - /url: /app/sign-in/
  - generic [ref=e125]:
    - button "Menu" [ref=e126]
    - button "Inspect" [ref=e132]
    - button "Audit" [ref=e136]
    - button "Settings" [ref=e144]
```
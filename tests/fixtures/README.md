# PDF fixtures (Phase 3)
Generated with qpdf 11 from a 3-page reportlab PDF ("Page N secret-token-N").
Open password for every encrypted fixture is `userpw`; owner password is `ownerpw`.
- plain.pdf — unencrypted
- aes128.pdf / aes256.pdf / rc4_128.pdf — user password required
- owner_only.pdf — encrypted, empty user password, no restrictions
- restricted.pdf — empty user password, print/copy/modify/assemble forbidden
- restricted_userpw.pdf — user password required AND the same restrictions
- corrupt.pdf — not a PDF
- large_120p_aes256.pdf — 120 A4 pages (40x the 3-page source), AES-256, user password required (sequential-processing / page-count test)
- hugepage_aes256.pdf — one 20000x20000 pt page, AES-256, user password required (oversize-page rejection test)
Added in the Phase 3a verification pass with qpdf 11.9.0 (`qpdf --encrypt userpw ownerpw 256`); the huge page was created with pdf-lib.
- pages300_aes256.pdf / pages301_aes256.pdf — exactly 300 / 301 A4 pages, AES-256, user password required (page-cap boundary tests against the real MAX_UNLOCK_PAGES)

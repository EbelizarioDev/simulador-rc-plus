# extra-livery.png

- generator: `tools/art/generate.ts`
- pixels: `src/render/airframe.ts` (`airframeTextureRasters`, livery kind)
- size: 2048 x 2048, 8-bit RGB
- commit: df9becffa1eb1d013d8fddddd056589137181745
- sha256: e5d882d0e2e0301bb63475bb8a380add5b7645158a0a667f64ef6e84af2127c3
- reproducible: yes — the same profile and generator produce these exact bytes
- third-party: **none**. No photograph, drawing, scan, font file or third-party texture is
  embedded. The livery scheme, the registration and the panel lines are declared in
  `src/render/geometry.ts` and painted by the repository, and the 5x7 glyphs are the table in
  `src/render/airframe.ts`.
- licence: **CC-BY 4.0** — Creative Commons Attribution 4.0 International. The code of
  simulator-rc is MIT (`LICENSE`); these airframe textures are CC-BY 4.0 on their own terms,
  which is the owner's ruling (`S6` of `odd/tasks/polish-delivery.md`,
  `docs/adr/0006-publication-licence.md`).
- attribution: "Airframe textures © 2026 EbelizarioDev, CC-BY 4.0" — reuse is allowed; cite
  that line and the licence with it.

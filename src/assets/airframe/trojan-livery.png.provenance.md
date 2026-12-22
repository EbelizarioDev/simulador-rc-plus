# trojan-livery.png

- generator: `tools/art/generate.ts`
- pixels: `src/render/airframe.ts` (`airframeTextureRasters`, livery kind)
- size: 2048 x 2048, 8-bit RGB
- commit: 2836f8e4d6e936a399acde91a0e47fcb32510873
- sha256: 0669246825a6a7db508620a4e661c02b6c90f5c02d838fd171438cc86833a00a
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

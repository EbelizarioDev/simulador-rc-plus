# The Ranger's other sizes are airframes, grouped as one family

The owner asked for the three sizes the Ranger is sold in: "hay 3 versiones del Ranger, 850mm 1220mm
y 1800mm, vamos a añadir las otras 2 versiones", and "la más grande tiene flaps pero las otras 2 no"
(S6 of `odd/tasks/selector-y-piezas.md`). The 850 and the 1800 are two more data files in the
registry, not configurations of the 1220 and not a scale factor applied to it.

- **Data.** A size change moves mass, wing loading, CG, propeller, gear stations and flaps by
  unrelated ratios, so each file states its own numbers. Published figures come first. An unpublished
  one is provisional, says so, and names its basis: the 1220's value scaled by span or length, the
  same power system on the Super Cub, or proportions read off the 1800's manual drawings.
- **Registry.** An entry may name a `family` and its `version` inside it. `aircraftFamilies()` groups
  the list for a menu, versions by wingspan, and an entry without a family is a family of one. The
  1220 stays first, is still the default, and is the only size with generated configurations. The parts any of them can take came later, in
  [0009](0010-parts-and-the-flap-position.md).
- **Drawing.** The 850 and the 1800 are copies of the real models, which the owner asked for after
  seeing the first version reuse the 1220's shapes and paint: "es diferente su dseño, replicalo", and
  the same for the 1800 (L7 and L8). `src/render/ranger-drawings.ts` holds the side views in the units
  of the kit drawings in each instruction manual, `ranger-shapes.ts` builds them, and
  `ranger-livery.ts` paints them with shader masks declared in those same units. No photograph is
  shipped and the maker's logo is left out. The 1220 keeps its own code, meshes and paint.
- **Colour.** Each size has one accent, orange on the 850, red on the 1220 and green on the 1800, and
  the colour picker replaces that accent alone. `factoryAccent(model)` says which it is.

## Consequences

- The published length runs from the spinner to the tip of the swept fin. On the drawn sizes the
  fuselage ends before it, so the tail hard point and the tail-wheel conversions moved forward with
  the real stern.
- The gear stations of both come from the drawings and photographs. The 1800's would leave a third of
  its weight on the nose wheel, so the pair is set about 25 mm forward of where it is seen.
- The 850 takes its published area and loading, which fix its weight at 290 g. Its real tailplane is
  larger than the one flown, and its manual suggests about three times the throws. Both are recorded
  in the data file and left alone, because they would change how it handles.

- The core has one wheel radius for a tricycle. The 1800's smaller nose tyre is drawn with its axle
  lowered so that it meets the strip at the point the core solves.
- The core's flaps add lift inside the clean wing's CLmax, so they lower the 1800's attitude and its
  speed at a given power but not its 1 g stall speed, as on the Super Cub.
- The flaps take 1.8 s from clean to landing, drawn and in the core alike
  ([0009](0010-parts-and-the-flap-position.md)).

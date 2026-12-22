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
- **Drawing.** All three are copies of the real models. The owner asked for the 850 and the 1800 after
  seeing the first version reuse the 1220's shapes and paint: "es diferente su dseño, replicalo", and
  the same for the 1800 (L7 and L8). Then he asked for the 1220, "ya que es el que usamos como
  entrenador principal", because the other two were "mucho mejor modeladas". `src/render/ranger-drawings.ts` holds the side views in the units
  of the kit drawings in each instruction manual, `ranger-shapes.ts` builds them, and
  `ranger-livery.ts` paints them with shader masks declared in those same units. No photograph is
  shipped and the maker's logo is left out.
- **Colour.** Each size has one accent, orange on the 850, red on the 1220 and green on the 1800, and
  the colour picker replaces that accent alone. `factoryAccent(model)` says which it is.

## The 1220 is redrawn, not remeasured

The 1220 is the school's and the records' aircraft, so its redraw changes no data. `dimensions`, which
the flight's ground effect, the collisions and the missions read, are still `airframeDimensions` of its
file. `RANGER_1220_DRAWING` carries what the V2's manual (MAN-G0275) and the photographs show, and is
placed by the wing: its leading edge at the CG the file gives it and its middle at the height the flight
uses. Every difference between the two is recorded here, in millimetres from the CG, and waits for a tape
on the real airframe:

| | Data | Drawing and photographs | Drawn |
| --- | --- | --- | --- |
| Spinner tip, ahead of the CG | 339 | 275 | 275 |
| End of the published length, behind | 608 | 672, the fin's tip | 672 |
| Stern that can touch the strip | 608 behind, 15 below | the rudder's foot, 559 behind, 5 below the thrust line | 559 behind, 8 above |
| Propeller | 276 ahead | 240 ahead | 240 |
| Root chord, outline's area | 187, 22.8 dm² | 223, the published 25.4 dm² | 223 |
| Nose axle | 120 ahead | 142 to 148 ahead | 120 |
| Main axles | 23 behind | about 64 behind | 23 |
| Half track | 128 | about 157 | 128 |
| Tyres | 56 all three | 65 main, 50 nose | 65 and 50, on the data's contact points |
| Strip below the thrust line | 133 | about 160 | 146: the thrust line is drawn 13 above the CG |

The gear figures come from cameras fitted to seven photographs, good to about 5 mm. The core's estimate of
0.254 m² already is the published area; the 187 mm chord was the drawing's alone, and the wing's collision
box still has it. When the core's tail touches the strip, the drawn stern is still about
32 mm above it.
The manual gives a flying weight of about 1000 g. The 1200 g sometimes quoted includes the floats, and the
file flies 1090 g with the owner's larger pack.

## Consequences

- The published length runs from the spinner to the tip of the swept fin. The fuselage ends before it,
  so on the 850 and the 1800 the tail hard point and the tail-wheel conversions moved forward with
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

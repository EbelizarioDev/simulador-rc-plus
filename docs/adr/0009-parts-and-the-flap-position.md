# Parts that go on any airframe, and flaps that lift the nose

The pilot asked for parts that are not tied to one model, "la conversión a taildragger y el añadido de
flaps" (S7 of `odd/tasks/selector-y-piezas.md`), for foam and balsa to differ for real (S10), and for the
flaps to do what they do in life: "necesito que no apunten hacia abajo, en la vida real es literalmente lo
contrario, apuntan la nariz hacia arriba y reducen la velocidad, lo que apunta la nariz hacia abajo es la
reducción de velocidad" (S8).

## Decisions

- **Parts.** `src/data/config/parts.json` says which airframe takes which part and with what sizes, and
  `src/data/config/parts.ts` fits them without naming any aircraft. `composeAircraft` returns the
  registry's own object for the factory selection and the generated configuration for the eight the 1220
  already had. The drawing is built from the airframe's dimensions: the kit from the wing's planform and
  section, the tail wheel from its tyre and the hull above it.
- **One flap position.** `FlightState.flap` is where the panels are. It follows the lever over 1.8 s and it
  is what the lift, the drag, the moment and the drawing read. Being state, a rewind restores it. A state
  without it has not flown, and its flaps are at the lever.
- **Nose up.** The model gave the flap's lift a nose-down moment at the flap's own chord and nothing else.
  Measured from trimmed cruise with full flaps, that term alone took the Super Cub to a vertical dive in
  two seconds, and removing it alone turned the first response nose-up. A real flap also strengthens the
  downwash on the tailplane, and on a high wing its drag acts above the CG. Both raise the nose. The net is
  now written as downwash at the tail with one provisional factor (`NET_FLAP_DOWNWASH` in
  `src/core/aero.ts`). No flap term lowers the nose. It comes down when the drag has taken the speed.
- **Balsa.** The structure alone gets lighter, on the same motor and battery, so the thrust stays in
  newtons. Its ratios are in `src/data/config/structure.json`, provisional, each with its basis.

## Consequences

- The flap's lift and drag relations did not change, nor did the CLmax they are held under, so the stall
  speed is still the clean wing's.
- The T-28 has a low wing, where the flap's drag does not raise the nose. It uses the same factor because
  the pilot asked for the same behaviour, and its downwash term is the larger one.
- Flying with the flaps in is unchanged to the last bit on every aircraft.

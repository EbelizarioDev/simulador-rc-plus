# The engine's state is part of the flight state

The owner approved a complete nitro engine with an optional flame-out (S12 of
`odd/tasks/selector-y-piezas.md`): more thrust, more weight, fuel that burns and lightens the aircraft,
an idle that keeps pulling, a late answer and smoke. The core had one constant mass and no engine.

- **State.** `FlightState.engine` holds the share of fuel or charge used and whether the engine is
  flooded. An airframe with no `powerplant` group has no such field and flies as before. Because it
  travels with the state, reset, rewind and replay need no code of their own.
- **Mass.** The loader adds the engine to the motor's station and a full tank halfway to the CG.
  `weighed` takes the burned fuel off the mass and the inertia for one step. The trim and the
  aerodynamics keep the full-tank airframe, so its solved trim is not solved again.
- **Battery.** Its output is exactly 1 for the first 80 % of the charge. School, records and ghosts on
  the default Ranger are therefore bit for bit the ones from before this change.
- **Stopping.** A closed lever only idles a combustion engine, so the controls carry an `ignition`
  switch. The engine emergency and a lost propeller use it.
- **Data.** Each aircraft file describes the electric version. `powerplants.ts` replaces its figures
  with the nitro ones and says which engine the aircraft comes with.

## Consequences

- The CG does not drift as the tank empties, and a stopped propeller adds no drag. Both are declared
  in `power.json`.
- Idle thrust is held under the wheels' rolling resistance, so an idling aircraft stands still. In
  the air it is a small effect; on the ground the free roll is two to three times longer.
- On nitro, the trim holds level flight only with a full tank. As fuel burns the aircraft climbs
  slowly at the same lever.
- Every figure is provisional. A scale, a tachometer, a pull test and a timed tank would settle them.

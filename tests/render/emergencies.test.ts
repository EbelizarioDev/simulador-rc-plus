import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { appliedThrottle, applyFault, cutAt, faultLabel } from '../../src/app/emergencies';
import { FlightHistory, snapshot } from '../../src/app/history';
import { Pilot } from '../../src/app/input';
import { ReplayTimeline, telemetryCsv } from '../../src/app/replay';
import { FIXED_STEP_SECONDS } from '../../src/core/simulation';
import { aircraftById, defaultAircraft, PA18_ID } from '../../src/data/aircraft/registry';
import approach from '../../src/lessons/definitions/approach-and-landing.json' with { type: 'json' };

const command = { throttle:.81, rudder:-.4, aileron:.87, elevator:-.25, flap:.5 };
const ticks = Math.round(cutAt / FIXED_STEP_SECONDS);
const frames = (flight: AppFlight, n: number, history?: FlightHistory) => {
  for (let i=0;i<n;i++) {
    flight.stepOnce();
    history?.observe(flight,false);
  }
};

describe('free-flight emergencies', () => {
  it('limits only the requested channel, including small throttle values', () => {
    expect(applyFault('normal',command)).toBe(command);
    expect(applyFault('armed',command)).toBe(command);
    expect(applyFault('cut',command)).toEqual({...command,throttle:0});
    expect(applyFault('limited',command)).toEqual({...command,throttle:.35});
    expect(appliedThrottle('limited',.28)).toBe(.28);
    expect(applyFault('ailerons',command)).toEqual({...command,aileron:0});
    expect(command.throttle).toBe(.81);
    expect(command.aileron).toBe(.87);
  });

  it('keeps applying the fault to new pilot commands and restores the current lever', () => {
    const flight = new AppFlight();
    flight.controls = command;
    flight.setEmergency('limited');
    expect(flight.readings().controls.throttle).toBe(.35);
    flight.controls = { ...command, throttle:.16 };
    expect(flight.controls.throttle).toBe(.16);
    flight.setEmergency('ailerons');
    flight.controls = { ...command, aileron:-1 };
    expect(flight.controls.aileron).toBe(0);
    expect(flight.commanded.aileron).toBe(-1);
    flight.setEmergency('normal');
    expect(flight.controls.aileron).toBe(-1);
    expect(flight.controls).toBe(flight.commanded);
  });

  it.each([defaultAircraft(),aircraftById(PA18_ID)])('starts a reachable approach on $id, with real thrust lag', ({aircraft}) => {
    const f = new AppFlight(false,aircraft);
    f.startGlide();
    expect(f.state.position).toEqual({x:-205,y:0,z:-21});
    expect(faultLabel(f.emergency,f.state.time)).toBe('Corte en 3 s');
    frames(f,ticks-1);
    expect(f.emergency).toBe('armed');
    expect(f.controls.throttle).toBeGreaterThan(0);
    expect(faultLabel(f.emergency,f.state.time)).toBe('Corte en 1 s');
    f.stepOnce();
    expect(f.state.time).toBeCloseTo(3,10);
    expect(f.emergency).toBe('cut');
    expect(f.controls.throttle).toBe(0);
    expect(f.commanded.throttle).toBeGreaterThan(0);
    const residual = f.state.thrust;
    f.stepOnce();
    expect(f.state.thrust).toBeGreaterThan(0);
    expect(f.state.thrust).toBeLessThan(residual);
    frames(f,500);
    expect(f.state.thrust).toBeLessThan(residual*.01);
    for (let i=0;i<5000 && f.readings().airborne && !f.crashed;i++) f.stepOnce();
    expect(f.readings().airborne).toBe(false);
    expect(f.crashed).toBe(false);
    expect(f.propellerLost).toBe(false);
    expect(f.state.position.x).toBeGreaterThan(-20);
    expect(f.state.position.x).toBeLessThan(50);
    expect(Math.abs(f.state.position.y)).toBeLessThan(2);
  });

  it('rewinds across the timer without changing its instant or getting power back after a cut', () => {
    const f = new AppFlight(true), pilot = new Pilot(), h = new FlightHistory();
    f.startGlide();
    h.observe(f,false);
    frames(f,ticks+80,h);
    const reference = f.state;
    const after = h.track.find(c => c.emergency === 'cut')!;
    const before = h.track[h.track.indexOf(after)-1]!;
    expect(before.emergency).toBe('armed');
    expect(after.state.time).toBeCloseTo(3,10);
    expect(new ReplayTimeline(h.track).marks.filter(m => m.label === 'Motor apagado')).toHaveLength(1);
    pilot.restore(h.rewind(f,after)!);
    expect(f.emergency).toBe('cut');
    expect(pilot.throttle).toBe(after.commanded.throttle);
    expect(f.controls.throttle).toBe(0);
    frames(f,80);
    expect(f.state).toEqual(reference);
    h.rewind(f,before);
    expect(f.emergency).toBe('armed');
    frames(f,Math.round((reference.time - before.state.time)/FIXED_STEP_SECONDS),h);
    expect(f.state).toEqual(reference);
    expect(f.emergency).toBe('cut');
  });

  it('records exact changes even within a sampling interval or while paused', () => {
    const f = new AppFlight(), h = new FlightHistory();
    h.observe(f,false);
    f.stepOnce();
    f.controls = { ...command, flap:0 };
    f.setEmergency('cut');
    h.observe(f,false);
    expect(h.track).toHaveLength(2);
    f.setEmergency('limited');
    h.observe(f,false);
    expect(h.track).toHaveLength(2);
    f.stepOnce();
    f.setEmergency('ailerons');
    h.observe(f,false);
    f.stepOnce();
    f.setEmergency('normal');
    h.observe(f,false);
    expect(h.track.map(c => c.emergency)).toEqual(['normal','limited','ailerons','normal']);
    expect(new ReplayTimeline(h.track).marks.map(m => m.label)).toEqual([
      'Motor limitado al 35 %','Alerones en neutro','Mandos restablecidos',
    ]);
    const rows = telemetryCsv(h.track,'ranger','stock').trim().split('\r\n').map(r=>r.split(','));
    const i = (key: string) => rows[0]!.indexOf(key);
    expect(rows[2]![i('motor')]).toBe('0.35');
    expect(rows[2]![i('gas_solicitado')]).toBe('0.81');
    expect(rows[3]![i('aleron')]).toBe('0');
    expect(rows[3]![i('aleron_solicitado')]).toBe('0.87');
    expect(rows[3]![i('emergencia')]).toBe('ailerons');
  });

  it('clears simulated failures on reset, free starts, graded placements and aircraft changes', () => {
    const flight = new AppFlight();
    for (const reset of [() => flight.reset(), () => flight.startAt(approach.start),
      () => flight.startPractice('final',approach.start), () => flight.selectAircraft(aircraftById(PA18_ID).aircraft)]) {
      flight.startGlide();
      flight.setEmergency('cut');
      reset();
      expect(snapshot(flight,false).emergency).toBe('normal');
      expect(flight.controls).toBe(flight.commanded);
    }
  });
});

import { describe, it, expect } from 'vitest';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { AppFlight } from '../../src/app/flight';
import { flyExample } from '../../src/app/instructor';
import { initialState } from '../../src/core/simulation';
import { aircraftById, PA18_ID, defaultAircraft } from '../../src/data/aircraft/registry';
import { CameraRig, SIDE_VIEW_POSITION } from '../../src/render/cameras';
import { nedToThree } from '../../src/render/frame';
import { airframeDimensions } from '../../src/render/geometry';
import { frameObserver, observerZoom } from '../../src/render/observer-framing';
import {
  PilotSpots, eyeHeight, fieldOverview, homeSpot, landmarks, pickSpot, safeSpot, walk, walkArea,
} from '../../src/render/pilot-position';
import { RcPilot } from '../../src/render/rc-pilot';

const sites = ['club','guamuchil','mesa'] as const;
const devices = [
  { width:1280, height:720, top:82, bottom:123 },
  { width:390, height:844, top:111, bottom:180 },
  { width:844, height:390, top:60, bottom:87 },
  { width:640, height:320, top:60, bottom:83 },
];

describe('walking and selecting a pilot station', () => {
  it.each(sites)('round-trips the map projection even after rotating a phone at %s', field => {
    const camera = new PerspectiveCamera(55,1,.05,4000);
    const { north, south, west, east } = walkArea(field);
    for (const device of devices) {
      const heading = fieldOverview(camera,field,device);
      const { width,height,top,bottom } = device;
      for (const spot of [...landmarks(field), {north,east},{north,east:west},{north:south,east},
        {north:south,east:west}]) {
        const point = new Vector3(spot.north,0,spot.east).project(camera);
        const u = (point.x+1)/2, v = (1-point.y)/2;
        expect(u*width).toBeGreaterThan(0);
        expect(u*width).toBeLessThan(width);
        expect(v*height).toBeGreaterThan(top);
        expect(v*height).toBeLessThan(height-bottom);
        const target = pickSpot(camera,u,v);
        expect(target.north).toBeCloseTo(spot.north,7);
        expect(target.east).toBeCloseTo(spot.east,7);
        const right = walk(spot,0,1,heading,2);
        expect(new Vector3(right.north,0,right.east).project(camera).x).toBeGreaterThan(point.x);
        const up = walk(spot,1,0,heading,2);
        expect(new Vector3(up.north,0,up.east).project(camera).y).toBeGreaterThan(point.y);
      }
    }
  });

  it('remembers each site independently and never overwrites it in a graded attempt', () => {
    const positions = new PilotSpots();
    for (const site of sites) {
      expect(positions.at(site)).toMatchObject(site === 'guamuchil' ? {north:12,east:-21} : homeSpot);
      const pos = landmarks(site)[sites.indexOf(site)+1]!;
      positions.save(site,pos);
      expect(positions.at(site)).toEqual({north:pos.north,east:pos.east});
    }
    positions.lesson = true;
    positions.save('club',{north:111,east:11});
    for (const site of sites) expect(positions.at(site)).toEqual(homeSpot);
    positions.lesson = false;
    expect(positions.at('club')).toEqual({north:-20,east:-11});
    expect(positions.at('guamuchil')).toEqual({north:-27,east:14});
    expect(positions.at('mesa')).toEqual({north:12,east:14});
  });

  it('limits diagonal speed and keeps the pilot in bounds and clear of a parked model', () => {
    const p = walk({north:0,east:0},1,1,.9,3);
    expect(Math.hypot(p.north,p.east)).toBeCloseTo(3,8);
    for (const site of sites) {
      const b = walkArea(site);
      expect(safeSpot(site,{north:980,east:-498})).toEqual({north:b.north,east:b.west});
      const spot = safeSpot(site,{north:0,east:0});
      expect(Math.hypot(spot.north,spot.east)).toBeGreaterThanOrEqual(2);
      const atEdge = safeSpot(site,{north:9,east:b.east},{x:9,y:b.east,z:-.3});
      expect(atEdge.east).toBeLessThanOrEqual(b.east-2);
      for (const land of landmarks(site)) {
        expect(safeSpot(site,land)).toEqual({north:land.north,east:land.east});
      }
    }
  });

  it('moves the listener and camera to the same eye point and leaves side view alone', () => {
    const flight = new AppFlight(), dims = airframeDimensions(flight.aircraft);
    const rig = new CameraRig(1.7,dims);
    rig.setMode('pilot-station');
    for (const p of landmarks('guamuchil')) {
      rig.pilotSpot = p;
      rig.update(flight.state,0);
      const eye = new Vector3(p.north,eyeHeight,p.east);
      expect(rig.camera.position).toEqual(eye);
      expect(rig.listenerDistanceTo(flight.state)).toBeCloseTo(eye.distanceTo(nedToThree(flight.state.position)),8);
    }
    rig.setMode('side');
    rig.update(flight.state,0);
    expect(rig.camera.position.toArray()).toEqual(SIDE_VIEW_POSITION);
  });

  it('places the 3D pilot at ground level, articulates the legs and looks at the aircraft', () => {
    const avatar = new RcPilot();
    const target = new Vector3(14,.3,-11), sun = new Vector3(19,20,-3);
    avatar.pose(homeSpot,target,sun);
    const body = avatar.group.children[0]!;
    const box = new Box3().setFromObject(body);
    expect(box.min.y).toBeCloseTo(0,4);
    expect(box.max.y).toBeGreaterThan(eyeHeight);
    expect(box.max.y).toBeLessThan(1.86);
    expect(new Vector3(0,0,1).applyQuaternion(body.quaternion).x).toBeCloseTo(1,6);
    const step = body.getObjectByName('rc-thigh')!;
    avatar.pose(homeSpot,target,sun,{heading:0,phase:.77});
    expect(Math.abs(step.rotation.x)).toBeGreaterThan(.08);
    avatar.pose(homeSpot,target,sun);
    expect(Math.abs(step.rotation.x)).toBe(0);
  });
});

describe('optional approach framing', () => {
  it.each(devices)('keeps a ground reference through the example final at $width by $height', ({width,height}) => {
    const dims = airframeDimensions(defaultAircraft().aircraft);
    const rig = new CameraRig(width/height,dims);
    rig.setMode('pilot-station');
    const camera = rig.camera;
    let tested = 0;
    for (const frame of flyExample('landing').frames) {
      if (!frame.instruments.airborne) break;
      rig.update(frame.state,0);
      const position = nedToThree(frame.state.position);
      camera.zoom = frameObserver(camera,position,dims.wing.span,true,true);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const point = position.clone().project(camera);
      expect(Math.abs(point.y)).toBeLessThan(.78);
      const ground = position.clone().setY(0).project(camera);
      expect(Math.abs(ground.y)).toBeLessThan(1);
      if (position.y < .6) {
        expect(camera.zoom).toBeCloseTo(observerZoom(position.distanceTo(camera.position),
          width/height,dims.wing.span,camera.fov),7);
        expect(point.y).toBeCloseTo(0,6);
      }
      tested++;
    }
    expect(tested).toBeGreaterThan(200);
  });

  it('avoids losing the Cub on a steep or overhead pass with manual and automatic zoom', () => {
    const dims = airframeDimensions(aircraftById(PA18_ID).aircraft);
    const rig = new CameraRig(.65,dims);
    const cam = rig.camera;
    rig.setMode('pilot-station');
    for (const x of [0,.01,.5,3,10,100,200]) for (const altitude of [1,2,4,15,24,70]) {
      const state = initialState({position:{x:homeSpot.north+x,y:homeSpot.east,z:-altitude}});
      rig.update(state,0);
      for (const auto of [false,true]) {
        const position = nedToThree(state.position);
        cam.zoom = frameObserver(cam,position,dims.wing.span,auto,true);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        expect(Math.abs(position.project(cam).y)).toBeLessThan(.78);
        if (!auto) expect(cam.zoom).toBe(1);
      }
    }
  });
});

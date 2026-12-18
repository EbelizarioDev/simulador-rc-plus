import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import type { FieldProps } from './field-props';
import { vehicleFinish } from './vehicle-finish';

interface Car {
  readonly name: string;
  readonly length: number; readonly width: number; readonly height: number;
  readonly wheelbase: number; readonly front: number; readonly tyre: number;
  readonly x: number; readonly z: number; readonly yaw: number;
}

// World X runs along the runway and negative Z is the pits side. Dimensions
// are in metres. The origin of each body is the centre of its footprint.
export const parking: readonly Car[] = [
  { name: 'Honda Accord Coupé 1999', length:4.745, width:1.785, height:1.395, wheelbase:2.670,
    front:1.396, tyre:.316, x:43.70, z:-18.65, yaw:-2.055 },
  { name: 'Volkswagen Vento 2016', length:4.384, width:1.699, height:1.467, wheelbase:2.553,
    front:1.342, tyre:.304, x:47.93, z:-18.95, yaw:-1.23 },
];

type Point = [number,number,number];
type Part = 'body' | 'glasshouse' | 'front' | 'back' | 'wheel' | 'black' | 'mirror' | 'chrome';
const parts: Part[] = ['body','glasshouse','front','back','wheel','black','mirror','chrome'];

function pose(car: Car, [x,y,z]: Point): Point {
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  return [car.x + c*x + s*z,y,car.z - s*x + c*z];
}

/** Each site already owns an instanced layer of contact shadows. */
export function parkingShadows(props: FieldProps, offset = { x: 0, z: 0 }): void {
  for (const car of parking) {
    for (const end of [car.front,car.front-car.wheelbase]) {
      for (const side of [-1,1]) {
        const [x,,z] = pose(car,[end,0,side*(car.width/2-.107)]);
        props.addShade(x+offset.x,z+offset.z,.67,.73);
      }
    }
    for (const along of [-1.46,0,1.46]) {
      const [x,,z] = pose(car,[along,0,0]);
      props.addShade(x+offset.x,z+offset.z,3.32,3.91);
      props.addShade(x+offset.x,z+offset.z,3.45,3.92,.98);
    }
  }
}

/** Both parked cars share one indexed mesh and one material. Local positions
 * remain available to shade the windows, lights, grilles and wheel faces. */
export function parkedCars(): Mesh {
  const xyz: number[] = [], local: number[] = [], trim: number[] = [], indices: number[] = [];
  for (const [id,car] of parking.entries()) {
    const coupe = id === 0;
    const h = car.length/2, w = car.width/2, front = car.front, rear = front-car.wheelbase;
    const radius = car.tyre, well = radius+.045;
    const belt = (x: number) => (coupe ? .842 : .89) - x*(coupe ? .046 : .038)
      - Math.max(0,x-1.36)**2*.076 - Math.max(0,-x-1.85)*.125;
    const half = (x: number) => w - .077*Math.max(0,(Math.abs(x)-h+.52)/.52)**2;

    const vertex = (p: Point, part: Part, u=0, params=p) => {
      xyz.push(...pose(car,p));
      local.push(...params);
      trim.push(id,parts.indexOf(part),u,belt(p[0]));
      return xyz.length/3-1;
    };
    const quad = (a: number, b: number, c: number, d: number, flip=false) => {
      if (flip) indices.push(a,d,c,a,c,b);
      else indices.push(a,b,c,a,c,d);
    };
    const join = (a: number[], b: number[], flip=false) => {
      for (let i=1;i<a.length;i++) quad(a[i-1]!,a[i]!,b[i]!,b[i-1]!,flip);
    };
    const solid = (centre: Point, size: Point, part: Part) => {
      const [x,y,z] = centre, [dx,dy,dz] = size.map(n=>n*.5) as Point;
      const p: Point[] = [[x-dx,y-dy,z-dz],[x+dx,y-dy,z-dz],[x+dx,y+dy,z-dz],[x-dx,y+dy,z-dz],
        [x-dx,y-dy,z+dz],[x+dx,y-dy,z+dz],[x+dx,y+dy,z+dz],[x-dx,y+dy,z+dz]];
      for (const [a,b,c,d] of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[2,3,7,6]] as const) {
        quad(vertex(p[a]!,part),vertex(p[b]!,part),vertex(p[c]!,part),vertex(p[d]!,part));
      }
    };

    // A shoulder crease above four cut-out arches. Chamfer each bumper towards
    // the sides, and wrap the headlamps around the resulting corners.
    const xs = [-h,-h+.13,-h+.43,-.63,0,.76,h-.36,h-.11,h];
    for (const axle of [front,rear]) {
      xs.push(axle-well-.018,axle+well+.018);
      for (let i=0;i<=12;i++) xs.push(axle+well*Math.cos(Math.PI*i/12));
    }
    xs.sort((a,b)=>a-b);
    const bottom = (x: number) => {
      const d = Math.min(Math.abs(x-front),Math.abs(x-rear));
      return d>well+.001 ? .174+.08*Math.max(0,Math.abs(x)-1.8)
        : radius+Math.sqrt(Math.max(0,well*well-d*d));
    };
    const outer = (x: number,side: number): Point[] => {
      const z = side*half(x), low=bottom(x), shoulder=belt(x);
      const corner = Math.sign(x)*Math.max(0,Math.abs(x)-h+.40)*.42;
      const edge = (r: number,y: number): Point => [
        x-corner*(r**4 + Math.max(0,y-.45)*.77),y,r*z,
      ];
      return [edge(.72,low-.015), edge(.960,low),edge(.991,low+.021),
        edge(1,low+(shoulder-low)*.54),edge(.995,shoulder-.047),
        edge(.971,shoulder-.003),edge(.884,shoulder+.028),
        edge(.55,shoulder+.045),edge(0,shoulder+.052)];
    };
    for (const s of [-1,1]) {
      let last: number[] | undefined;
      for (const x of xs) {
        const slice=outer(x,s).map((p,i)=>vertex(p,'body',i));
        if (last) join(last,slice,s===1);
        last = slice;
      }
    }
    solid([0,.435,0],[car.length-.45,.506,car.width*.72],'black');

    for (const end of [-1,1]) {
      const face = end===1 ? 'front':'back';
      const x = end*h;
      let previous: number[] | undefined;
      // Match every point of the bonnet and the wing on the shared edge.
      for (const k of [-3,-2,-1,0,1,2,3]) {
        const profile = outer(x,Math.sign(k)||1);
        const top = profile[8-Math.abs(k)]!;
        const v = [bottom(x),.345,.461,top[1]-.082,top[1]];
        const row = v.map((y,i)=>{
          if (Math.abs(k)===3) return vertex(profile[i+1]!,face);
          if (i===4) return vertex(top,face);
          return vertex([x-end*.168*((top[2]/half(x))**4+Math.max(0,y-.45)*.77),y,top[2]],face);
        });
        if (previous) join(previous,row,end<0);
        previous = row;
      }
    }

    // A lower, long rear quarter on the two-door Accord. The Vento's higher
    // passenger cell has a shorter backlight and a separate rear door.
    const roof: [number,number][] = coupe ? [
      [-1.67,.0],[-1.38,.19],[-.98,.67],[-.76,.88],[-.52,.983],[-.29,1],
      [.045,.974],[.21,.90],[.386,.718],[.74,.32],[1.056,0],
    ] : [
      [-1.57,0],[-1.38,.22],[-1.09,.72],[-.89,.928],[-.52,.993],[-.17,1],
      [.08,.979],[.26,.889],[.49,.642],[.86,.18],[.98,0],
    ];
    for (const s of [-1,1]) {
      let previous: number[] | undefined;
      for (const [x,rise] of roof) {
        const low = belt(x)+.002, height = (car.height-low)*rise;
        const width = w*(.896-.167*rise);
        const row: [number,number,number][] = [
          [.951*w,0,1.57],[.925*w-.112*rise,.71,1.22],
          [width+.039,.926,1.07],[width,.982,.985],[width*.81,.996,.8],[0,1,0],
        ];
        const slice = row.map(([z,k,u])=>vertex([x,low+height*k,s*z],'glasshouse',u));
        if (previous) join(previous,slice,s===1);
        previous=slice;
      }

      // Slender mirror stalks, body-coloured caps and a dark inset facing aft.
      const mirrorX = coupe ? .726 : .75;
      solid([mirrorX,.917+(coupe ? 0 : .042),s*(w-.033)],[.10,.054,.162],'black');
      const cy = .95+(coupe ? 0 : .042), cz = s*(w+.064);
      const shell: number[] = [], lip: number[] = [];
      const tip = vertex([mirrorX+.076,cy,cz],'mirror');
      const lens = vertex([mirrorX-.069,cy,cz],'black');
      for (let i=0;i<=10;i++) {
        const a=i*Math.PI/5, dy=.059*Math.sin(a), dz=.107*Math.cos(a);
        shell.push(vertex([mirrorX-.043,cy+dy,cz+dz],'mirror'));
        lip.push(vertex([mirrorX+.03,cy+dy*.88,cz+dz*.88],'mirror'));
        if (i) {
          const pane = (j: number) => vertex([mirrorX-.044,cy+.059*Math.sin(j*Math.PI/5),
            cz+.107*Math.cos(j*Math.PI/5)],'black');
          indices.push(tip,lip[i]!,lip[i-1]!,lens,pane(i-1),pane(i));
        }
      }
      join(shell,lip,true);
      for (const x of (coupe ? [-.395] : [.02,-.923])) {
        solid([x,belt(x)-.1,s*(w-.011)],[.152,.038,.021],'black');
        solid([x,belt(x)-.099,s*(w-.002)],[.156,.031,.029],coupe?'chrome':'mirror');
      }

      // Recessed wheel faces, rounded outer shoulder and dark inner barrel.
      for (const axle of [front,rear]) {
        const centre = w-.119, width = .10;
        const profile = [[.612,.79],[.692,1],[.89,1],[1,.68],[1,-.84],[.9,-1]] as const;
        const hub = vertex([axle,radius,s*(centre+.79*width)],'wheel',.79,[0,0,.79]);
        const cap = vertex([axle,radius,s*(centre-width)],'wheel',-1,[0,0,-1]);
        let previous: number[] | undefined;
        const n = 20;
        for (let i=0;i<=n;i++) {
          const a=i*2*Math.PI/n;
          const slice=profile.map(([r,side])=>{
            const dx=r*Math.cos(a), dy=r*Math.sin(a);
            return vertex([axle+dx*radius,radius+dy*radius,s*(centre+side*width)],
              'wheel',side,[dx,dy,side]);
          });
          if (previous) {
            join(previous,slice,s<0);
            const [a,b] = s>0 ? [previous,slice] : [slice,previous];
            indices.push(hub,a[0]!,b[0]!,cap,b[5]!,a[5]!);
          }
          previous = slice;
        }
      }
    }
    if (coupe) {
      // Small factory-style boot spoiler and centre brake light.
      for (const s of [-1,1]) solid([-2.14,1.012,s*.48],[.107,.118,.043],'mirror');
      solid([-2.152,1.078,0],[.153,.035,1.43],'mirror');
    }
    solid([-h+.071,.194,-.53],[.183,.066,.089],'chrome');
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geometry.setAttribute('vehicleLocal',new Float32BufferAttribute(local,3));
  geometry.setAttribute('vehicleTrim',new Float32BufferAttribute(trim,4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const result = new Mesh(geometry,vehicleFinish());
  result.name = 'clubParking';
  result.userData.vehicles = parking.map(c=>c.name);
  return result;
}

/** A short look over the flight line from outside the working strip. */
export function parkingTarget(): Vector3 {
  return new Vector3((parking[0]!.x+parking[1]!.x)/2,.73,parking[0]!.z);
}

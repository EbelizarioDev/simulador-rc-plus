import {
  BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, LatheGeometry, Mesh,
  MeshStandardMaterial, Quaternion, Vector2, Vector3, type Group, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import type { PropellerDimensions } from './geometry';

export type Point = [number, number, number];
export const TAU = 2 * Math.PI;

/** Loft a closed section through a series of stations. The first axis follows the
 * stations and the second wraps round the section without duplicating its seam. */
export function loft(count: number, sides: number, sample: (i: number, angle: number) => Point): BufferGeometry {
  const vertices = new Float32Array(count * sides * 3);
  const faces: number[] = [];
  for (let row = 0; row < count; row++) {
    for (let j = 0; j < sides; j++) {
      const a = row * sides + j;
      vertices.set(sample(row, TAU * j / sides), a * 3);
      if (row === 0) continue;
      const b = row * sides + (j + 1) % sides;
      faces.push(a-sides, a, b, b, b-sides, a-sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(vertices,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

export function standard(color: number, roughness: number, metalness = 0): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

export function mount(parent: Group | Mesh, name: string, geometry: BufferGeometry, material: Material): Mesh {
  const part = new Mesh(geometry,material);
  part.name = name;
  part.castShadow = part.receiveShadow = true;
  parent.add(part);
  return part;
}

function spinner(length: number, radius: number): BufferGeometry {
  const rings = [0,.003,.014,.036,.08,.14,.23,.35,.49,.64,.79,.9,.97,.99,1,1.052,1.06,1.061];
  return loft(rings.length,48,(i,a) => {
    const t = rings[i]!;
    const r = radius*(t>1.06 ? .01 : t>=1 ? .995 : Math.sqrt(1-(1-t)**1.5));
    return [(1-t)*length,r*Math.cos(a),r*Math.sin(a)];
  });
}

function blades(p: PropellerDimensions): BufferGeometry {
  // Fraction of radius, local chord and aft sweep. Pitch imposes a continuously
  // varying blade angle. The roots terminate inside the spinner.
  const sections = [
    [.12,.50,0], [.2,.68,0], [.32,.95,.01], [.44,1,.02], [.56,1,.04],
    [.68,.94,.055], [.80,.81,.085], [.90,.65,.12], [.95,.54,.15],
    [.975,.46,.18], [.99,.34,.2], [.998,.18,.216], [1,.008,.23],
  ] as const;
  const result: BufferGeometry[] = [];
  for (let k=0;k<p.blades;k++) {
    const blade=loft(sections.length,16,(i,theta) => {
      const [f,w,sweep] = sections[i]!;
      const radius = f*p.radius;
      const angle = Math.atan2(p.pitch,TAU*radius);
      const chord = p.bladeChord*w*.5*Math.sin(theta);
      const thickness = p.bladeThickness*.53*Math.cos(theta)*(1-.6*f)*(1-.32*Math.sin(theta))*Math.sqrt(w);
      return [thickness*Math.cos(angle)+chord*Math.sin(angle),radius,
        chord*Math.cos(angle)-thickness*Math.sin(angle)+sweep*p.bladeChord];
    });
    result.push(blade.rotateX(TAU*k/p.blades));
  }
  return mergeGeometries(result);
}

export function rod(start: Point, end: Point, radius: number, top = radius, facets = 12): BufferGeometry {
  const a = new Vector3(...start), b = new Vector3(...end);
  const tube = new CylinderGeometry(top,radius,a.distanceTo(b),facets);
  const direction = new Vector3().subVectors(b,a).normalize();
  const up = new Vector3(0,1,0);
  tube.applyQuaternion(new Quaternion().setFromUnitVectors(up,direction));
  return tube.translate(...a.lerp(b,.5).toArray());
}

export function rotor(model: AirframeModel): void {
  const { propeller, parts, dimensions: { propeller: p } } = model;
  const cub = model.dimensions.profile.textureStem === 'cub';
  const length = cub ? model.dimensions.noseX - p.stationX : p.hubLength * 2;
  const radius = cub ? .027 : p.hubRadius * 1.53;
  const rotor = propeller.getObjectByName('propellerBlades') as Mesh;
  rotor.geometry = blades(p);
  // Both use black blades. The Cub tips are painted on the blades themselves.
  parts.propellerTips.visible = false;
  const black = rotor.material as MeshStandardMaterial;
  black.color.setHex(0x24252a);
  if (cub) {
    black.customProgramCacheKey = () => 'cub-prop-tips';
    black.onBeforeCompile = shader => {
      shader.vertexShader = 'varying float bladeRadius;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n bladeRadius = length(position.yz);');
      shader.fragmentShader = 'varying float bladeRadius;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', 'if(bladeRadius>.143) diffuseColor.rgb=vec3(.92);');
    };
  }
  black.roughness = .44;
  black.side = DoubleSide;
  black.forceSinglePass = true;
  mount(propeller,'spinner',spinner(length,radius),standard(cub ? 0xadb5c1 : 0xf4f5f7,.32,cub ? .58 : .07));
  mount(propeller,'backplate',rod([-.013,0,0],[-.003,0,0],.023,.022,40),standard(0x2e3034,.39,.35));
  const screws: BufferGeometry[]=[];
  for(const s of [-1,1]){
    const x = cub ? length * .6 : .032;
    screws.push(rod([x,0,s*.015],[x,0,s*(cub ? .0208 : .0191)],.0019,.0019,8));
  }
  mount(propeller,'spinner-bolts',mergeGeometries(screws),standard(0x343b40,.45,.4));
  const disc = parts.propellerDisc.material as MeshStandardMaterial;
  disc.color.setHex(0x33363c);
  disc.forceSinglePass = true;
  disc.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vRotor;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRotor=2.*uv-1.;');
    shader.fragmentShader = 'varying vec2 vRotor;\n'+shader.fragmentShader
      .replace('#include <color_fragment>', `
        float radial=length(vRotor);
        diffuseColor.a *= (1.-smoothstep(.84,1.,radial))*clamp(.52/max(.2,radial),.3,1.6);
      `);
  };
}

// Revolve a tyre or hub section about the actual axle. Small changes of radius
// model the tyre shoulder, tread channels, the rim flange and the recessed hub.
export function turn(profile: [number,number][], r: number, halfWidth: number): BufferGeometry {
  return new LatheGeometry(profile.map(([x,y]) => new Vector2(r*x,halfWidth*y)),40)
    .rotateX(Math.PI/2);
}

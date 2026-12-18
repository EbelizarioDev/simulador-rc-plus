import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial,
  RepeatWrapping, type Scene,
} from 'three';
import { layeredNoise, variation } from './noise';
import { sportsGround } from './guamuchil-ground';
import { STRIP_SURFACES, type StripSurface } from './world';

/** One packed map feeds the pasture, the runway, its paint and the distant terrain.
 * Red is continuous relief, green is fine grain, blue holds blades of grass. */
function detailMap(): DataTexture {
  const n = 384;
  const pixels = new Uint8Array(n * n * 4);
  const patch = layeredNoise(2542, 5, 6, .58);
  const grain = variation(7281);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x);
      pixels[i] = patch(x / n, y / n) * 255;
      pixels[i + 1] = 255 * grain();
      pixels[i + 2] = 80 + grain() * 40;
      pixels[i + 3] = 255;
    }
  }
  for (let i = 0; i < n * n / 3; i++) {
    const x = grain() * n, y = grain() * n, angle = grain() * Math.PI * 2;
    const length = 2 + 6 * grain(), color = 255 * grain();
    for (let t = 0; t <= length; t++) {
      const col = Math.floor(x + Math.cos(angle) * t + n) % n;
      const row = Math.floor(y + Math.sin(angle) * t + n) % n;
      pixels[4 * (row * n + col) + 2] = color;
    }
  }
  const map = new DataTexture(pixels, n, n);
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

const pasture = `
  float dry = smoothstep(.46,.79, broad * .7 + local * .3);
  diffuseColor.rgb *= mix(vec3(.68,.92,.90), vec3(1.75,1.22,.76), dry);
  diffuseColor.rgb *= (.74 + .41 * local + .19 * (broad - .5)) * blade;
`;
const grass = `
  float cut = (.91 + .19 * local) * (.975 + .05 * broad);
  diffuseColor.rgb *= vec3(.88, .95, .94) * cut * blade;
  diffuseColor.rgb += vec3(.034,.022,.0) * smoothstep(.5,.78,local);
`;
const asphalt = `
  // Rolling lanes, fine aggregate and transverse construction seams. Fade the seams
  // once narrower than a pixel so they never flicker down the length of the strip.
  float stone = .80 + .23 * local + .18 * broad + .27 * (fine.g - .5);
  float wear = abs(abs(fieldPosition.z) - 1.06);
  float seam = abs(mod(fieldPosition.x + .02 * fine.r, 9.) - 4.5);
  stone -= .12 * (1. - smoothstep(.06,.45,wear)) * (.55 + broad);
  stone -= .36 * (1. - smoothstep(.007,.018,seam))
    * (1. - smoothstep(.01,.09,fwidth(fieldPosition.x)));
  diffuseColor.rgb *= stone;
`;
const paint = `
  diffuseColor.rgb *= (.78 + .23 * fine.g + .14 * local);
`;
const ridge = `
  float rock = texture2D(terrain, vec2(length(fieldPosition.xz) + fieldPosition.x,
    fieldPosition.y * 3.0 + fieldPosition.z * .24) / 80.).r;
  diffuseColor.rgb *= (.38 + .6 * broad + .74 * rock);
`;
const basin = `
  vec2 p = fieldPosition.xz;
  // Sun-baked soil, dry washes and mottled sage among the desert gravel.
  float bed = texture2D(terrain,(p + 6. * broad + .4 * local) / 33.).r;
  float clump = smoothstep(.41,.73,.48 * bed + .33 * local + .19 * broad);
  vec3 earth = mix(vec3(.76,.50,.30),vec3(1.3,1.03,.69),smoothstep(.28,.76,broad));
  earth = mix(earth,vec3(.34,.34,.17),clump * .74);
  // A cleared shoulder and a compacted taxiway connect to a service yard.
  float edge = max(abs(p.x - 60.) - 90., abs(p.y) - 6.);
  float shoulder = 1. - smoothstep(.95,2.4, edge + .28 * fine.r + .55 * local);
  float drive = max(abs(p.x - 39.) - 3.2, abs(p.y + 22.) - 17.);
  float yard = max(abs(p.x - 33.) - 36.,abs(p.y + 44.) - 13.);
  float road = 1. - smoothstep(-.6, .64, min(drive, yard) + .31 * (local - .5));
  float track = 1. - smoothstep(.09, .24, abs(abs(p.x - 39.) - 1.04));
  earth = mix(earth,vec3(.70,.56,.42) * (1. - .13 * track),road);
  earth = mix(earth,vec3(.94,.75,.52),shoulder);
  diffuseColor.rgb *= earth * (.82 + .32 * local + .37 * (fine.g - .5)) * (.45 + .55 * blade);
`;
const sandstone = `
  float y = fieldPosition.y + .93 * local + 2.5 * broad;
  vec2 p = vec2(fieldPosition.x + fieldPosition.z * .77, y * 3.);
  float rock = texture2D(terrain, p / 66.).r;
  float bands = texture2D(terrain, vec2(p.x * .003, y * .029)).r;
  float strata = smoothstep(.39,.58,bands + .10 * (local - .5));
  float cracks = texture2D(terrain, vec2(p.x * .085, y * .013)).r;
  diffuseColor.rgb *= .35 + .48 * rock + .33 * strata + .35 * local + .22 * cracks;
`;

function decorate(material: MeshStandardMaterial, map: DataTexture, name: string, fragment: string): void {
  material.customProgramCacheKey = () => 'field-' + name;
  material.onBeforeCompile = shader => {
    shader.uniforms.terrain = { value: map };
    shader.vertexShader = 'varying vec3 fieldPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n fieldPosition = position;',
    );
    shader.fragmentShader = 'varying vec3 fieldPosition; uniform sampler2D terrain;\n'
      + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float broad = texture2D(terrain, fieldPosition.xz / 109.0).r;
        float local = texture2D(terrain, fieldPosition.xz / 12.2).r;
        vec3 fine = texture2D(terrain, fieldPosition.xz / 1.32).rgb;
        float blade = 1. + .5 * (fine.b - .44) + .26 * (fine.r - .5);
        ${fragment}
      `);
  };
}

/** Cosmetic only. The ground datum, contact model and scoring boundaries stay identical. */
export class FieldSurface {
  private readonly ground: Mesh;
  private readonly meadow: MeshStandardMaterial;
  private readonly sand = new MeshStandardMaterial({ color: 0xb69774, roughness: 1 });
  private readonly field = new MeshStandardMaterial({ roughness: 1 });
  readonly rock = new MeshStandardMaterial({ vertexColors: true, roughness: .96 });
  private readonly strip: Mesh;
  private readonly grass: MeshStandardMaterial;
  private readonly paved = new MeshStandardMaterial({
    color: STRIP_SURFACES.asphalt.color, roughness: STRIP_SURFACES.asphalt.roughness,
  });

  constructor(scene: Scene) {
    const map = detailMap();
    const surface = (name: string) => scene.getObjectByName(name) as Mesh;
    this.strip = surface('strip');
    this.grass = this.strip.material as MeshStandardMaterial;
    decorate(this.grass, map, 'mown', grass);
    decorate(this.paved, map, 'asphalt', asphalt);
    this.ground = surface('ground');
    this.meadow = this.ground.material as MeshStandardMaterial;
    decorate(this.meadow, map, 'pasture', pasture);
    decorate(this.sand, map, 'desert', basin);
    decorate(this.field, map, 'guamuchil', sportsGround);
    decorate(this.rock, map, 'sandstone', sandstone);
    decorate(surface('stripMarkings').material as MeshStandardMaterial, map, 'paint', paint);
    decorate(surface('ridge').material as MeshStandardMaterial, map, 'ridge', ridge);
  }

  set(surface: StripSurface): void {
    this.strip.material = surface === 'asphalt' ? this.paved : this.grass;
  }

  terrain(kind: 'valley' | 'desert' | 'pitch', finish: StripSurface): void {
    this.ground.material = kind === 'pitch' ? this.field : kind === 'desert' ? this.sand : this.meadow;
    // There is a strip-shaped hole in the ground mesh. Fill it with the same
    // continuous turf shader when the football field replaces the runway.
    if (kind === 'pitch') this.strip.material = this.field;
    else this.set(finish);
  }
}

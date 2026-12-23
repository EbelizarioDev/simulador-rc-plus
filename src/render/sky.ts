import {
  BackSide, BoxGeometry, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  Mesh, RepeatWrapping, ShaderMaterial, Vector3, type AmbientLight,
} from 'three';
import {
  AMBIENT_COLOUR, AMBIENT_INTENSITY, ENVIRONMENT_INTENSITY, SUN_COLOUR_HEX, SUN_INTENSITY, SUN_OFFSET, type World,
} from './world';
import { layeredNoise } from './noise';

export type Daylight = 'day' | 'evening' | 'cloudy' | 'night';

const light = {
  day: {
    offset: [SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z], sun: SUN_COLOUR_HEX, key: SUN_INTENSITY,
    horizon: 0xd5e3ee, zenith: 0x2372bc, middle: 0x80b6e6, shade: 0x9eb5d0, cloud: 0xfffef9,
    fill: AMBIENT_COLOUR, strength: 1, coverage: .566, glow: .14,
  },
  evening: {
    offset: [73, 16, 31], sun: 0xffb26c, key: 8.5,
    horizon: 0xffc89b, zenith: 0x2f4f87, middle: 0x968fab, shade: 0x68648b, cloud: 0xffceac,
    fill: new Color(.27, .28, .38), strength: 1.35, coverage: .532, glow: .78,
  },
  cloudy: {
    offset: [26, 55, -59], sun: 0xf5f7ff, key: 2.15,
    horizon: 0xd0d9df, zenith: 0x6588b2, middle: 0xb0c5da, shade: 0x74859b, cloud: 0xf1f6ff,
    fill: new Color(.49, .54, .63), strength: 1.55, coverage: .315, glow: .035,
  },
  // Here the sun is the moon, low over the far end of the strip and to its left.
  night: {
    offset: [66, 24, -34], sun: 0xb4c8ff, key: .95,
    horizon: 0x1d2a40, zenith: 0x050a18, middle: 0x0e1830, shade: 0x0a111f, cloud: 0x2a3850,
    fill: new Color(.20, .27, .46), strength: .72, coverage: .6, glow: .05,
  },
} as const;

// The cloud deck has two resolutions in one small, repeatable noise texture. Its upper and
// lower surfaces are shaded by sampling at an offset towards the same sun that lights the plane.
function moisture(): DataTexture {
  const n = 256, pixels = new Uint8Array(n * n * 4);
  const large = layeredNoise(4150, 6, 6, .58);
  const small = layeredNoise(123, 24, 4, .57);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      pixels[i] = 255 * large(x / n, y / n);
      pixels[i + 1] = 255 * small(x / n, y / n);
      pixels[i + 2] = 255 * small(y / n, x / n);
      pixels[i + 3] = 255;
    }
  }
  const map = new DataTexture(pixels, n, n);
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

// Sky is drawn at the far plane, after opaque objects. Translation is dropped from the view
// matrix so even the replay's distant overview can never fly through the cube.
const vertexShader = /* glsl */ `
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = clip.xyww;
  }
`;
const fragmentShader = /* glsl */ `
  varying vec3 ray;
  uniform sampler2D moisture;
  uniform vec3 horizon, zenith, middle, sun, sunColor, shade, cloud;
  uniform float coverage, glow, detail, night;
  void main() {
    vec3 d = normalize(ray);
    float up = max(0., d.y);
    vec3 sky = mix(horizon, middle, smoothstep(.0, .29, pow(up, .81)));
    sky = mix(sky, zenith, smoothstep(.05, .93, pow(up, .78)));
    float cosSun = max(0., dot(d, sun));
    vec3 warmth = mix(sunColor, vec3(1.), .27);
    sky += warmth * (glow * pow(cosSun, 9.) + (night < .5 ? .36 : .1) * pow(cosSun, 220.));
    if (night < .5) {
      sky += vec3(4.,3.4,2.7) * pow(cosSun, 10000.);
      sky += vec3(1.5) * smoothstep(.999906, .99996, cosSun);
    } else {
      // One star at most in each cell of a grid around the eye, fainter towards the haze.
      vec3 grid = d * 62.;
      vec3 cell = floor(grid);
      vec3 seed = fract(sin(vec3(dot(cell,vec3(127.1,311.7,74.7)), dot(cell,vec3(269.5,183.3,246.1)),
        dot(cell,vec3(113.5,271.9,124.6)))) * 43758.5453);
      float star = length(normalize(cell + .2 + .6 * seed) - d) * 62.;
      // A point a pixel or two wide, also through the zoom of the views from the ground.
      float size = 62. * length(fwidth(d)) * (.55 + .5 * seed.x * seed.x);
      sky += mix(vec3(.62,.74,1.), vec3(1.,.9,.76), seed.y) * step(.86, seed.z) * (.25 + .9 * seed.x * seed.x)
        * smoothstep(size, size * .3, star) * smoothstep(.02, .3, up) * (1. - .8 * pow(cosSun, 60.));
      // The moon, with its seas.
      float disc = smoothstep(.99986, .99990, cosSun);
      vec3 side = normalize(cross(sun, vec3(0.,1.,0.)));
      float seas = texture2D(moisture, vec2(dot(d,side), dot(d,cross(side,sun))) * 9.).r;
      sky = mix(sky, vec3(.80,.83,.88) * (.62 + .62 * smoothstep(.36,.6,seas)), disc);
    }

    // Perspective of a layer several hundred metres above the strip. The texture remains
    // anchored in the scene when changing from a tracking camera to the pilot station.
    vec2 uv = (cameraPosition.xz + d.xz * max(65., 590. - cameraPosition.y)
      / max(.036, d.y + .055)) / 3850.;
    vec3 weather = texture2D(moisture, uv).rgb;
    float body = weather.r;
    float lightSide = body;
    if (detail > .5) {
      vec3 erosion = texture2D(moisture, uv * 3.63 + vec2(.448,.63)).rgb;
      vec2 curl = .033 * (weather.gb - .5) + .011 * (erosion.gb - .5);
      body = texture2D(moisture, uv + curl).r + .23 * (erosion.r - .5)
        + .1 * (erosion.b - .5) + .06 * (texture2D(moisture, uv * 14.).g - .5);
      lightSide = texture2D(moisture, uv + curl + .022 * (sun.xz + d.xz)).r;
    }
    float amount = smoothstep(coverage - .067, coverage + .069, body);
    float shadow = clamp(3. * (lightSide - coverage) - .7 * (body - lightSide), 0., 1.);
    vec3 vapor = mix(cloud, shade, shadow + .1);
    vapor += warmth * ((night < .5 ? .45 : .1) * pow(cosSun, 8.)) * (1. - shadow);
    sky = mix(sky, vapor, amount * smoothstep(.016, .137, up) * .97);
    gl_FragColor = vec4(sky, 1.);
    #include <colorspace_fragment>
  }
`;

export class Sky {
  readonly offset = new Vector3();
  private readonly uniforms = {
    moisture: { value: moisture() }, sun: { value: new Vector3() }, sunColor: { value: new Color() },
    horizon: { value: new Color() }, middle: { value: new Color() }, zenith: { value: new Color() },
    shade: { value: new Color() }, cloud: { value: new Color() },
    coverage: { value: .5 }, glow: { value: .1 }, detail: { value: 1 }, night: { value: 0 },
  };

  constructor(private readonly world: World) {
    const background = new Mesh(new BoxGeometry(2, 2, 2), new ShaderMaterial({
      vertexShader, fragmentShader, uniforms: this.uniforms,
      side: BackSide, depthWrite: false, toneMapped: false,
    }));
    background.name = 'daylight';
    background.frustumCulled = false;
    background.renderOrder = 950;
    world.scene.add(background);
    this.set('day');
  }

  set(mode: Daylight, arid = false): void {
    const { scene, sun } = this.world;
    const profile = light[mode], night = mode === 'night';
    const sky = this.uniforms;
    for (const band of ['horizon', 'middle', 'zenith', 'shade', 'cloud'] as const) {
      sky[band].value.setHex(profile[band]);
    }
    sky.coverage.value = profile.coverage + (arid && mode !== 'cloudy' ? .077 : 0);
    if (arid && !night) {
      sky.horizon.value.lerp(new Color(mode === 'evening' ? 0xff9861 : 0xffdfbb), .31);
      sky.middle.value.lerp(new Color(0x569ab8), .16);
    }
    sky.glow.value = profile.glow;
    sky.night.value = night ? 1 : 0;
    // The map that lights the scene from all around is a midday sky.
    scene.environmentIntensity = night ? .035 : ENVIRONMENT_INTENSITY;
    this.offset.fromArray(profile.offset);
    sun.position.copy(this.offset);
    sun.color.setHex(profile.sun);
    sun.intensity = profile.key;
    sky.sun.value.copy(this.offset).normalize();
    sky.sunColor.value.copy(sun.color);
    const fill = scene.getObjectByName('skyFill') as AmbientLight;
    fill.color.copy(profile.fill);
    fill.intensity = AMBIENT_INTENSITY * profile.strength;
    scene.fog?.color.copy(sky.horizon.value);
    if (scene.background instanceof Color) scene.background.copy(sky.horizon.value);
  }

  setEconomy(on: boolean): void {
    this.uniforms.detail.value = on ? 0 : 1;
  }
}

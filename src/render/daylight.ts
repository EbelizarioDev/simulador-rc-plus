/** Daylight detail for the flying field. All textures are generated once from fixed seeds. */
import {
  BackSide,
  BoxGeometry,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  type MeshStandardMaterial,
  type Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Random = () => number;
const NOISE_SIZE = 256;

/** A single tiled noise channel shared by the clouds and both grass surfaces. */
export function weatherNoise(random: Random): DataTexture {
  const bytes = new Uint8Array(NOISE_SIZE * NOISE_SIZE);
  for (let i = 0; i < bytes.length; i++) bytes[i] = random() * 256;
  const map = new DataTexture(bytes, NOISE_SIZE, NOISE_SIZE, RedFormat);
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Project the clouds onto a horizontal layer fading into the field's own fog colour. */
export function daySky(noise: DataTexture, horizon: number, sun: Vector3): Mesh {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      cloudNoise: { value: noise },
      sunDir: { value: sun.clone().normalize() },
      haze: { value: new Color(horizon) },
    },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        // Ignore camera translation and place the sky at the far depth.
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D cloudNoise;
      uniform vec3 sunDir;
      uniform vec3 haze;

      float sampleSky(vec2 uv) {
        const float size = ${NOISE_SIZE}.0;
        vec2 grid = uv * size;
        vec2 t = fract(grid);
        return texture2D(cloudNoise, (floor(grid) + .5 + t*t*(3. - 2.*t)) / size).r;
      }

      void main() {
        vec3 dir = normalize(ray);
        float h = max(dir.y, 0.);
        float glow = max(dot(dir, sunDir), 0.);
        vec3 sky = mix(haze, vec3(.043, .217, .53), 1. - exp(-3.25 * h));
        sky += vec3(.28, .21, .15) * pow(glow, 12.);
        vec2 uv = dir.xz / (h + .043) * vec2(.018, .027) + vec2(.373, .831)
                + cameraPosition.xz * .000026;
        float a = sampleSky(uv);
        float b = sampleSky(uv * 2.08 + .27);
        float c = sampleSky(uv * 4.31 + .05);
        float d = sampleSky(uv * 8.57 + .5);
        float e = sampleSky(uv * 17.59);
        float density = .45*a + .25*b + .155*c + .09*d + .055*e;
        float opacity = smoothstep(.539, .675, density) * smoothstep(.026, .24, h);
        float rim = smoothstep(.52, .72, density + .12 * (d - .5));
        vec3 cloud = mix(vec3(1., .985, .955), vec3(.60, .70, .82), rim * .76);
        sky = mix(sky, cloud, opacity * .86);
        sky += vec3(1., .89, .73) * (.62 * pow(glow, 120.) + smoothstep(.99991, .999982, glow));
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new Mesh(new BoxGeometry(2, 2, 2), material);
  sky.name = 'daySky';
  sky.frustumCulled = false;
  // Opaque land and aircraft pixels can reject the sky before sampling clouds.
  sky.renderOrder = 8;
  return sky;
}

/** Preserve the original texture, lighting and shadows. The unscaled UVs of
 * flatRects are world metres, even where the mowing pattern repeats more often. */
export function detailedGrass(
  base: MeshStandardMaterial,
  noise: DataTexture,
  mown: boolean,
): MeshStandardMaterial {
  const material = base.clone();
  material.defines = { ...material.defines, USE_UV: '' };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.turfNoise = { value: noise };
    shader.uniforms.turfContrast = { value: mown ? 0.48 : 1 };
    shader.fragmentShader = `
      uniform sampler2D turfNoise;
      uniform float turfContrast;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float broad = texture2D(turfNoise, vUv * .00018 + .67).r - .5;
      float tufts = texture2D(turfNoise, vUv * .00096 + .35).r - .5;
      float grain = texture2D(turfNoise, vUv * vec2(.196, .423)).r - .5;
      float mottling = (.47 * broad + .24 * tufts) * turfContrast;
      diffuseColor.rgb *= vec3(.95, .947, .98) + vec3(1.15, .71, .42) * mottling + .25 * grain;
    `);
  };
  return material;
}

/** Intersect five cutouts so the tree crowns have volume from the runway and overhead. */
export function foliage(random: Random) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  const clusters = Array.from({ length: 64 }, (_, i) => {
    const angle = i * 2.39996;
    const r = 0.75 * Math.sqrt(i / 64);
    const radius = 0.102 + random() * 0.14;
    return {
      x: r * Math.cos(angle),
      y: r * Math.sin(angle),
      radius,
      radiusSquared: radius * radius,
      light: 0.76 + 0.24 * random(),
    };
  });
  for (let y = 0; y < size; y++) {
    const v = 2 * y / size - 1;
    // The overlap must exceed -1 to contribute. Cull clusters outside this row.
    const row = clusters.filter((c) => Math.abs(v - c.y) < Math.SQRT2 * c.radius);
    for (let x = 0; x < size; x++) {
      const u = 2 * x / size - 1;
      let best = -1;
      let shade = 0;
      for (const c of row) {
        const dx = u - c.x;
        const dy = v - c.y;
        const overlap = 1 - (dx * dx + dy * dy) / c.radiusSquared;
        if (overlap > best) {
          best = overlap;
          shade = c.light * (0.55 + 0.23 * dy / c.radius + 0.32 * v + 0.17 * overlap);
        }
      }
      const offset = 4 * (y * size + x);
      const fleck = random();
      const tint = Math.max(0.07, Math.min(1, shade + 0.27 * (fleck - 0.4)));
      pixels[offset] = 255 * tint;
      pixels[offset + 1] = 251 * tint;
      pixels[offset + 2] = 212 * tint + 22;
      pixels[offset + 3] = best + 0.55 * fleck > 0.27 && random() > 0.042 ? 255 : 0;
    }
  }
  const map = new DataTexture(pixels, size, size);
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const material = new MeshBasicMaterial({ map, side: DoubleSide, alphaTest: 0.46, toneMapped: false });
  const planes = Array.from({ length: 4 }, (_, i) =>
    new PlaneGeometry(2.24, 2.1).rotateX(i % 2 ? 0.13 : -0.16).rotateY(i * Math.PI / 4),
  );
  planes.push(new PlaneGeometry(2, 2).rotateX(Math.PI / 2).translate(0, 0.18, 0));
  return { geometry: mergeGeometries(planes), material };
}

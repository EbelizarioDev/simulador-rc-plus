import { Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import type { AirframeModel } from './airframe';

/** Broad occlusion beneath a parked model, plus three independent contact patches.
 * The directional sun shadow remains responsible for height and direction in flight. */
export class ContactShade {
  private readonly shared = {
    size: { value: 1 }, opacity: { value: 0 }, axis: { value: new Vector2() },
    wheels: { value: [new Vector4(), new Vector4(), new Vector4()] as const },
  };
  private readonly point = new Vector3();
  readonly mesh = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
    uniforms: this.shared, depthWrite: false, transparent: true, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    vertexShader: `
      varying vec2 field;
      uniform float size;
      void main() {
        field = vec2(uv.x - .5, .5 - uv.y) * size;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 field;
      uniform float size, opacity;
      uniform vec2 axis;
      uniform vec4 wheels[3];
      void main() {
        vec2 local = vec2(dot(field,axis),dot(field,vec2(-axis.y,axis.x))) / size;
        vec2 wing = local * vec2(12.,5.2);
        vec2 body = (local + vec2(.045,0.)) * vec2(6.,11.);
        float t = .13 * exp(-dot(wing,wing)) + .21 * exp(-dot(body,body));
        for (int i=0; i<3; i++) {
          vec4 w = wheels[i];
          vec2 distanceToTyre = (field - w.xy) / w.z;
          float radius2 = dot(distanceToTyre,distanceToTyre);
          t += w.w * (.34 * exp(-radius2 * .44) + .48 * exp(-radius2 * 2.4));
        }
        gl_FragColor = vec4(.014,.026,.043, min(.86, t * opacity));
      }`,
  }));

  constructor() {
    this.mesh.name = 'contactShade';
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.visible = false;
  }

  place(model: AirframeModel, floor = 0): void {
    const { group, dimensions } = model;
    const { gear, wing } = dimensions;
    const height = group.position.y - floor;
    const opacity = Math.max(0, Math.min(1, 1 - (height - dimensions.restHeight) / (.52 * wing.span)));
    this.mesh.visible = opacity > 0;
    if (!this.mesh.visible) return;
    const size = this.shared.size.value = wing.span * 1.3;
    this.shared.opacity.value = opacity * opacity;
    this.mesh.position.set(group.position.x, floor, group.position.z);
    this.mesh.scale.setScalar(size);
    this.point.set(1, 0, 0).applyQuaternion(group.quaternion);
    this.shared.axis.value.set(this.point.x, this.point.z).normalize();
    if (this.shared.axis.value.lengthSq() < .5) this.shared.axis.value.set(1, 0);
    const locations = this.shared.wheels.value;
    for (let i = 0; i < locations.length; i++) {
      const radius = i === 2 ? gear.thirdWheelRadius : gear.wheelRadius;
      if (i === 2) this.point.set(gear.thirdStationX, gear.thirdAxleY, 0);
      else this.point.set(gear.mainStationX, gear.axleY, gear.halfTrack * (i ? 1 : -1));
      this.point.applyQuaternion(group.quaternion);
      const gap = Math.max(0, height + this.point.y - radius);
      const tyre = i === 2 ? model.thirdWheel : i ? model.wheels.mainRight : model.wheels.mainLeft;
      locations[i]!.set(this.point.x, this.point.z, radius + gap * .41, tyre.visible ? Math.exp(-gap * 35) : 0);
    }
  }
}

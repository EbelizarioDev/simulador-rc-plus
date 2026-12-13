import { Color, PerspectiveCamera, Vector4, type Scene, type WebGLRenderer } from 'three';
import type { AirframeModel } from './airframe';

const scopeLayer = 2;

export interface FrameBounds { left: number; bottom: number; width: number; height: number }

/** Leave room for the instrument strip and the flight-control buttons. */
export function scopeBounds(width: number, height: number): FrameBounds | undefined {
  if (width < 700 || height < 420) return;
  const w = Math.round(Math.min(294, width * .22, height * .37));
  return { left: 16, bottom: height < 520 ? 83 : 122, width: w, height: Math.round(w * .69) };
}

/** A second optical view on the same real model, from the same direction.
 * Only the airframe and the existing lights are visible on this layer. */
export class ObserverScope {
  private readonly inset = new PerspectiveCamera(18, 1, .05, 32);
  private readonly surface = new Color(0x274859);
  private readonly viewport = new Vector4();
  private readonly scissor = new Vector4();
  private current: number | undefined;

  constructor(private scene: Scene) {
    this.inset.layers.set(scopeLayer);
  }

  draw(renderer: WebGLRenderer, camera: PerspectiveCamera, model: AirframeModel, rect: FrameBounds): void {
    const { group, dimensions } = model;
    if (this.current !== group.id) {
      group.traverse(object => object.layers.enable(scopeLayer));
      for (const object of this.scene.children) {
        if ('isLight' in object) object.layers.enable(scopeLayer);
      }
      this.current = group.id;
    }
    const inset = this.inset;
    inset.aspect = rect.width / rect.height;
    inset.updateProjectionMatrix();
    inset.position.subVectors(camera.position, group.position).setLength(dimensions.wing.span * 3.87);
    inset.position.add(group.position);
    inset.quaternion.copy(camera.quaternion);
    const background = this.scene.background;
    const shadows = renderer.shadowMap.autoUpdate;
    const clipped = renderer.getScissorTest();
    renderer.getViewport(this.viewport);
    renderer.getScissor(this.scissor);
    try {
      this.scene.background = this.surface;
      renderer.shadowMap.autoUpdate = false;
      renderer.setViewport(rect.left, rect.bottom, rect.width, rect.height);
      renderer.setScissor(rect.left, rect.bottom, rect.width, rect.height);
      renderer.setScissorTest(true);
      renderer.render(this.scene, inset);
    } finally {
      renderer.setViewport(this.viewport);
      renderer.setScissor(this.scissor);
      renderer.setScissorTest(clipped);
      renderer.shadowMap.autoUpdate = shadows;
      this.scene.background = background;
    }
  }
}

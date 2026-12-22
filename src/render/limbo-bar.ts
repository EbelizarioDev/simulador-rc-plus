import {
  BoxGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, type Object3D,
} from 'three';
import {
  LIMBO_FLOOR_HEIGHT_M, LIMBO_GATE_X, LIMBO_HALF_WIDTH, LIMBO_START_HEIGHT_M,
} from '../sim/limbo';

export const LIMBO_BAR_LABEL = 'Barra de limbo';

const POST_WIDTH = .14;
const POST_HEIGHT = LIMBO_START_HEIGHT_M + .6;
const BAR_DEPTH = .16;
const BAR_THICKNESS = .12;
const BAR_SPAN = LIMBO_HALF_WIDTH * 2;
const STRIPE_M = 1;

function stripedBar(): BoxGeometry {
  const geometry = new BoxGeometry(BAR_DEPTH, BAR_THICKNESS, BAR_SPAN, 1, 1, BAR_SPAN / STRIPE_M);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const red = new Color(0xd7372c);
  const white = new Color(0xf1f4f5);
  for (let i = 0; i < position.count; i++) {
    const stripe = Math.min(
      Math.floor(BAR_SPAN / STRIPE_M) - 1,
      Math.max(0, Math.floor((position.getZ(i) + BAR_SPAN / 2) / STRIPE_M)),
    );
    const color = stripe % 2 === 0 ? red : white;
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** The gate is visible and physically indexed only while the limbo mission is active.
 * Moving the bar notifies the obstacle index so no stale position stays collidable. */
export class LimboBar {
  readonly group = new Group();
  readonly bar: Mesh;
  readonly posts: readonly Mesh[];
  private parent: Object3D | undefined;
  private currentHeight = LIMBO_START_HEIGHT_M;

  constructor(private readonly changed: () => void = () => {}) {
    this.group.name = 'limboGate';
    this.group.visible = false;
    this.bar = new Mesh(stripedBar(), new MeshStandardMaterial({ vertexColors: true, roughness: .58 }));
    this.bar.name = 'limboBar';
    const postGeometry = new BoxGeometry(POST_WIDTH, POST_HEIGHT, POST_WIDTH);
    const postMaterial = new MeshStandardMaterial({ color: 0x4b5a64, roughness: .74 });
    this.posts = [-LIMBO_HALF_WIDTH, LIMBO_HALF_WIDTH].map(east => {
      const post = new Mesh(postGeometry, postMaterial);
      post.name = 'limboPost';
      post.position.set(LIMBO_GATE_X, POST_HEIGHT / 2, east);
      return post;
    });
    this.bar.position.set(LIMBO_GATE_X, LIMBO_START_HEIGHT_M + BAR_THICKNESS / 2, 0);
    this.group.add(this.bar, ...this.posts);
  }

  get height(): number { return this.currentHeight; }

  /** The bar's underside sits at `height`; the box extends upward from it. */
  setHeight(height: number): void {
    this.currentHeight = Math.max(LIMBO_FLOOR_HEIGHT_M, height);
    this.bar.position.y = this.currentHeight + BAR_THICKNESS / 2;
    this.changed();
  }

  show(height: number): void {
    if (this.group.parent) this.parent = this.group.parent;
    else if (this.parent) this.parent.add(this.group);
    this.group.visible = true;
    this.setHeight(height);
  }

  hide(): void {
    this.parent = this.group.parent ?? this.parent;
    this.group.visible = false;
    this.group.removeFromParent();
    this.changed();
  }
}

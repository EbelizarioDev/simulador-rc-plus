import {
  BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, type Scene,
} from 'three';
import {
  RACE_LINE_HALF_WIDTH, RACE_NORTH_PYLON_X, RACE_SOUTH_PYLON_X, RACE_START_X,
} from '../sim/race';
import { FieldProps } from './field-props';

export const RACE_PYLON_LABEL = 'Pilón';
export const RACE_PYLON_HEIGHT_M = 14;
export const RACE_BANNER_NAME = 'raceBannerLine';
export const RACE_COURSE_NAME = 'raceCourse';

const PYLON_WIDTH = 1.15;
const PYLON_BANDS = 7;
const BANNER_DEPTH = 1.6;
const BANNER_TILE = 1;
const BANNER_ROWS = 2;
/** FieldObstacles indexes meshes by name; `racePylon` has its own entry there,
 * so a pylon strike is never reported as another mission's obstacle. */
const PYLON_INDEX_NAME = 'racePylon';

/** The pylon race course: two tall red/white checkered pylons and the
 * checkered start/finish banner across the runway. The pylons enter the
 * existing physical obstacle index only while the course is shown. */
export class RaceCourseView {
  readonly group = new Group();
  private shown = false;

  constructor(scene: Scene, private readonly obstaclesChanged: () => void = () => {}) {
    this.group.name = RACE_COURSE_NAME;
    this.group.visible = false;
    scene.add(this.group);
    const props = new FieldProps();
    props.obstacle = RACE_PYLON_LABEL;
    const bandHeight = RACE_PYLON_HEIGHT_M / PYLON_BANDS;
    for (const north of [RACE_NORTH_PYLON_X, RACE_SOUTH_PYLON_X]) {
      for (let band = 0; band < PYLON_BANDS; band++) {
        props.piece(band % 2 === 0 ? 0xd7372c : 0xf1f4f5,
          north, bandHeight * (band + .5), 0,
          PYLON_WIDTH, bandHeight, PYLON_WIDTH);
      }
      props.addShade(north, 0, 2.8, 2.8, RACE_PYLON_HEIGHT_M);
    }
    props.build(this.group, PYLON_INDEX_NAME);
    this.group.add(this.banner());
  }

  /** A flat checkered strip on the ground across the runway, not a solid. */
  private banner(): InstancedMesh {
    const tiles = Math.round(RACE_LINE_HALF_WIDTH * 2 / BANNER_TILE);
    const mesh = new InstancedMesh(
      new BoxGeometry(BANNER_DEPTH / BANNER_ROWS, .04, BANNER_TILE),
      new MeshStandardMaterial({ roughness: .62 }),
      tiles * BANNER_ROWS,
    );
    mesh.name = RACE_BANNER_NAME;
    const matrix = new Matrix4();
    const color = new Color();
    const black = 0x10181d, white = 0xf4f6f7;
    for (let row = 0; row < BANNER_ROWS; row++) {
      for (let tile = 0; tile < tiles; tile++) {
        const index = row * tiles + tile;
        const east = -RACE_LINE_HALF_WIDTH + (tile + .5) * BANNER_TILE;
        const north = RACE_START_X + (row - .5) * (BANNER_DEPTH / BANNER_ROWS);
        matrix.makeTranslation(north, .025, east);
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, color.setHex((row + tile) % 2 === 0 ? black : white));
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  show(): void {
    if (this.shown) return;
    this.shown = true;
    this.group.visible = true;
    this.obstaclesChanged();
  }

  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    this.group.visible = false;
    this.obstaclesChanged();
  }
}

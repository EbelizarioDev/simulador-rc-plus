import { InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Scene } from 'three';
import { BLOCK_NORTHS } from './stations';
import { FieldProps } from './field-props';
import { parkedCars, parkingShadows } from './parking';
import type { Daylight } from './sky';

/** Static, visual landmarks. The runway stays level and the pilot station at (10, -11)
 * keeps a clear view. All the furniture shares one draw, all the soft shadows another. */
export class Club {
  private readonly props = new FieldProps();
  private readonly leaves: MeshBasicMaterial;

  constructor(scene: Scene) {
    const canopies = scene.getObjectByName('treeCanopies') as InstancedMesh;
    this.leaves = canopies.material as MeshBasicMaterial;
    const { addShade, piece } = this.props;
    const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), scale = new Vector3();
    for (let i = 0; i < canopies.count; i++) {
      canopies.getMatrixAt(i, m);
      m.decompose(p, q, scale);
      addShade(p.x, p.z, scale.x * 2.9, scale.z * 2.9, p.y * .74);
      addShade(p.x, p.z, scale.x * 2, scale.z * 2);
    }

    const red = 0xc34332, ivory = 0xf4f1e9, metal = 0x495262, wood = 0x945831;
    const skyBlue = 0x456680, dark = 0x1d2835, cement = 0x978e7d;

    this.props.obstacle = 'Cobertizo';
    // Three open-sided shelters over the picnic benches. Sloping tin roofs, trusses,
    // feet and work mats give scale to the part of the field nearest the pilot.
    for (const x of [-4, 7, 18]) {
      const roof = x === 7 ? red : skyBlue;
      piece(cement, x, .021, -26, 6.2, .042, 5.2);
      for (const side of [-1, 1]) {
        const z = -26 + side * 2.04;
        for (const end of [-1, 1]) {
          const post = x + end * 2.52;
          piece(wood, post, 1.31, z, .16, 2.62, .16);
          piece(metal, post, .21, z, .22, .42, .22);
          piece(wood, post - end * .36, 2.27, z, .99, .09, .09, 0, 0, end * .7);
          piece(wood, post, 2.84, -26 + side * 1.12, .12, .12, 2.65, side * .29);
        }
        piece(wood, x, 2.56, z, 5.58, .17, .11);
        const roofZ = -26 + side * 1.24;
        piece(roof, x, 2.91, roofZ, 6.3, .10, 2.64, side * .29);
        for (let j = -9; j <= 9; j++) {
          piece(roof, x + j * .34, 2.966, roofZ, .048, .047, 2.64, side * .29);
        }
        piece(ivory, x, 2.50, -26 + side * 2.49, 6.37, .18, .065);
        piece(metal, x + side, .9, -26, .41, .16, .32);
      }
      piece(ivory, x, 3.31, -26, 6.43, .12, .19);
      addShade(x, -26, 9, 7.7, 2.7);
      addShade(x, -26, 7.9, 6.8);
    }

    this.props.obstacle = 'Hangar';
    // A small maintenance hangar with a split door, skylights, and a red belt.
    for (const x of [47, 65]) {
      const z = -47;
      piece(cement, x, .018, z + 5, 17, .036, 22);
      piece(0xc5c6bc, x, 2.65, z, 14, 5.3, 10);
      piece(red, x, 1.07, z, 14.1, .65, 10.14);
      piece(dark, x, 2.25, z + 5.08, 10.7, 4.5, .11);
      for (const side of [-1, 1]) {
        piece(skyBlue, x + side * 3.37, 2.15, z + 5.15, 3.75, 4.3, .085);
        piece(ivory, x + side * 3.37, 3.4, z + 5.21, 3.3, .66, .02);
        piece(metal, x + side * 3.64, 6.14, z, 7.66, .21, 10.95, 0, 0, -side * .23);
        piece(0xc5c6bc, x + side * 2.14, 5.93, z, 4.74, 1.07, 10, 0, 0, -side * .23);
        piece(ivory, x + side * 3.64, 6.12, z + 5.5, 7.66, .27, .11, 0, 0, -side * .23);
        for (let j = -3; j <= 3; j += 2) {
          piece(skyBlue, x + side * 7.03, 3.9, z + j * 1.17, .12, 1.1, 1.85);
        }
      }
      addShade(x, z, 23, 16, 3);
    }

    this.props.obstacle = 'Cerca';
    // Painted blocks, short rails and a break in the fence at each pilot position.
    for (const x of BLOCK_NORTHS) {
      for (const side of [-1, 1]) {
        const post = x + side * .83;
        piece(metal, post, .55, -9.62, .07, 1.1, .07);
        piece(ivory, post, 1.1, -9.62, .089, .16, .089);
        piece(red, post, .89, -9.62, .098, .23, .098);
      }
      piece(skyBlue, x, .18, -9.54, 1.8, .32, .043);
      piece(ivory, x, 1.03, -9.62, 1.73, .075, .075);
      addShade(x, -10, 3.7, 2.35);
    }
    for (let i = 0; i <= 18; i++) {
      const x = -13 + i * 3;
      if (i % 6 === 2) continue;
      piece(wood, x, .55, -16, .09, 1.10, .09);
      piece(ivory, x, 1.1, -16, .11, .18, .11);
      if (i < 18 && i % 6 !== 1) {
        for (const h of [.41, .93]) piece(wood, x + 1.5, h, -16, 3.1, .1, .06);
      }
    }
    this.props.obstacle = 'Baliza';
    // Low orange and white edge markers in pairs. Kept well outside the 12 m strip.
    for (let x = -30; x <= 150; x += 20) {
      for (const side of [-1, 1]) {
        const z = side * 6.88;
        piece(metal, x, .026, z, .42, .05, .42);
        for (let j = 0; j < 5; j++) {
          const width = .27 - .047 * j;
          piece(j === 2 ? ivory : 0xff580d, x, .096 + j * .091, z, width, .092, width);
        }
        addShade(x, z, .86, .75, .16);
      }
    }
    for (const x of [-18, 126]) {
      if (x === 126) {
        piece(metal, x, 2.12, 14, .09, 4.24, .09);
        for (let j = 0; j < 6; j++) piece(j % 2 ? red : ivory, x, 3.1 + j * .22, 14, .14, .22, .14);
      }
      addShade(x, x === -18 ? -22 : 14, 1.4, 1.4);
    }
    // The same flight line and vehicles are visible at both sites.
    scene.add(parkedCars());
    parkingShadows(this.props);
    this.props.build(scene, 'club');
  }

  light(sun: Vector3, daylight: Daylight): void {
    this.props.light(sun, daylight);
    const afternoon = daylight === 'evening';
    this.leaves.color.setRGB(1.06, 1.10, 1.14);
    if (afternoon) this.leaves.color.setRGB(.94, .64, .60);
    if (daylight === 'night') this.leaves.color.setRGB(.034, .047, .072);
    if (daylight === 'cloudy') this.leaves.color.setRGB(.77, .82, .96);
  }
}

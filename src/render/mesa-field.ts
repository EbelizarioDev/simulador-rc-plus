import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  type Vector3 } from 'three';
import { FieldProps } from './field-props';
import { parkingShadows } from './parking';
import { mesas } from './mesas';
import { addScrub } from './scrub';
import type { Daylight } from './sky';
import type { Vec3 } from '../core/frames';

const red = 0xae2f21, canvas = 0xe7d7ae, iron = 0x594236, shade = 0x241c24;
const steel = 0x8e969b, glass = 0x25485b, ivory = 0xfff3df;

/** Mesa Colorada. The buildings, wind pump and vegetation are visual landmarks.
 * The level twelve-metre runway, wind sock and station are shared with the club. */
export class MesaField {
  readonly group = new Group();
  private readonly props = new FieldProps();
  private readonly head = new Group();
  private readonly rotor = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({ roughness: .72 }), 32);

  constructor(rock: MeshStandardMaterial) {
    const mountains = new Mesh(mesas(), rock);
    mountains.name = 'sandstone';
    this.group.name = 'mesaColorada';
    this.group.add(mountains);
    addScrub(this.group, this.props);
    this.serviceYard();
    this.pump();
    this.stripLights();
    parkingShadows(this.props);
    this.props.build(this.group, 'mesaBuildings');
  }

  private serviceYard(): void {
    const { piece, addShade } = this.props;
    this.props.obstacle = 'Hangar';
    // Two vaulted hangars with a ribbed metal skin and sliding doors.
    for (const x of [31, 51]) {
      const z = -47, n = 18;
      const accent = x === 31 ? red : 0x43716f;
      piece(0xa3937e, x, .028, z + 3, 17, .056, 19);
      for (let i = 0; i < n; i++) {
        const a = (i + .5) * Math.PI / n;
        const px = x + 7 * Math.cos(a), py = 1.1 + 7 * Math.sin(a);
        const rotate = a + Math.PI / 2;
        piece(i % 2 ? 0xb4b4a1 : 0xaead96, px, py, z, 1.27, .22, 13, 0, 0, rotate);
        for (const side of [-1, 1]) piece(accent, px, py, z + side * 6.5, 1.28, .32, .24, 0, 0, rotate);
        const h = py - .54;
        piece(i > 3 && i < 14 ? shade : canvas, px, h * .5, z + 6.21, 1.26, h, .1);
        piece(canvas, px, h * .5, z - 6.29, 1.26, h, .1);
      }
      for (const side of [-1, 1]) {
        piece(steel, x + 7 * side, .56, z, .23, 1.15, 13);
        const dx = x + side * (x === 31 ? 4.95 : 2.66);
        piece(accent, dx, 2.6, z + 6.57, x === 31 ? 2.97 : 5.27, 5.2, .17);
        piece(ivory, dx, 3.2, z + 6.67, x === 31 ? 3 : 5.27, .44, .05);
        piece(glass, dx, 4.12, z + 6.67, 2.3, .83, .06);
        piece(steel, dx, 4.12, z + 6.72, .1, .84, .03);
      }
      piece(canvas, x, 5.48, z + 6.37, 11.3, .78, .23);
      piece(iron, x, 5.21, z + 6.61, 12.9, .11, .3);
      piece(glass, x, 6.29, z + 6.28, 6.64, .82, .13);
      piece(canvas, x, 7.08, z + 6.27, 4.8, .74, .18);
      addShade(x, z, 23, 22, 4.7);
      addShade(x, z, 21, 19);
    }
    this.props.obstacle = 'Torre y oficinas';
    // Stucco office, shaded veranda and a small glazed observation room.
    piece(0xc58955, 8, 1.83, -41, 12.8, 3.66, 8.5);
    piece(canvas, 8, 3.74, -41, 13.1, .22, 8.8);
    piece(red, 8, 3.3, -35.26, 13.8, .17, 3.45, .09);
    piece(0x986343, 8, .072, -35, 13.8, .14, 4.65);
    for (let i = 0; i < 5; i++) {
      const x = 2 + i * 3;
      piece(iron, x, 1.62, -33.86, .19, 3.24, .19);
      piece(glass, x, 1.63, -36.72, i === 2 ? 1.28 : 1.84, i === 2 ? 3.24 : 1.53, .1);
      piece(iron, x, 2.45, -36.54, 2.3, .12, .47);
    }
    piece(canvas, 5, 5.91, -41, 5.7, 4.25, 5.64);
    piece(iron, 5, 7.91, -41, 6.46, .42, 6.41);
    piece(glass, 5, 9.31, -41, 6.2, 2.53, 6.2);
    piece(ivory, 5, 10.62, -41, 7.2, .22, 7.2);
    piece(red, 5, 10.85, -41, 7.34, .32, 7.34);
    piece(steel, 4, 13.04, -41, .074, 4.5, .074);
    for (const side of [-1,1]) {
      for (let i = -3; i <= 3; i += 2) {
        piece(canvas, 5 + side * 3.1, 9.31, -41 + i, .13, 2.53, .13);
        piece(canvas, 5 + i, 9.31, -41 + side * 3.1, .13, 2.53, .13);
      }
      piece(red, 5, 6.75, -41 + 2.83 * side, 5.75, .84, .12);
    }
    addShade(5, -41, 13, 12, 9);
    addShade(8, -40, 22, 18, 3.3);
    addShade(8, -40, 20, 17);
  }

  private pump(): void {
    const { piece, addShade } = this.props;
    const x = 94, z = 28;
    this.props.obstacle = 'Molino';
    // Four tapered legs with cross braces and a sixteen-vane rotor.
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        piece(iron, x + i * 1.13, 5.8, z + j * 1.13, .14, 11.86, .14, -.119 * j, 0, .119 * i);
        for (let n = 0; n < 4; n++) {
          const y = n * 2.57 + 1.45;
          const a = 1.84 - y * .119;
          const angle = Math.atan2(2 * a, 2.56);
          const length = Math.hypot(2 * a, 2.56);
          piece(iron, x + a * i, y, z, .076, length, .076, j * angle);
          piece(iron, x, y, z + a * i, .076, length, .076, 0, 0, j * angle);
        }
      }
    }
    piece(steel, x, 11, z, 1.73, .2, 1.73);
    piece(iron, x, 11.93, z, .23, 1.87, .23);
    addShade(x, z, 6, 5, 1);
    this.head.position.set(x, 12.84, z);
    this.rotor.position.z = 1.68;
    const matrix = new Matrix4(), color = new Color();
    for (let i = 0; i < 16; i++) {
      const a = 2 * Math.PI * i / 16;
      const vane = (index: number, r: number, width: number, height: number, tint: number) => {
        matrix.makeRotationZ(a).multiply(new Matrix4().makeScale(width, height, .09));
        matrix.setPosition(Math.cos(a) * r, Math.sin(a) * r, 0);
        this.rotor.setMatrixAt(index, matrix);
        this.rotor.setColorAt(index, color.setHex(tint));
      };
      vane(i, 2.11, 1.67, .49, i % 4 === 0 ? red : 0xeee8d6);
      vane(i + 16, .68, 1.39, .064, iron);
    }
    this.rotor.name = 'windPump';
    this.head.add(this.rotor);
    for (const [w, h, d, pz, paint] of [[.24,.25,4.45,-.57,iron], [.13,1.3,1.18,-2.91,red]] as const) {
      const bar = new Mesh(new BoxGeometry(w,h,d), new MeshStandardMaterial({ color: paint }));
      bar.position.z = pz;
      this.head.add(bar);
    }
    this.group.add(this.head);
  }

  private stripLights(): void {
    const { piece, addShade } = this.props;
    this.props.obstacle = 'Luz de pista';
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 12; i++) {
        const x = -30 + i * 15, z = side * 6.84;
        piece(iron, x, .063, z, .44, .126, .44);
        piece(0xd7932b, x, .235, z, .13, .29, .13);
        piece(i === 0 || i === 12 ? 0xfa4f24 : 0xffecbb, x, .46, z, .24, .21, .24);
        addShade(x, z, 1, 1, .18);
      }
    }
    this.props.obstacle = 'Cerca';
    for (let i = -4; i < 8; i++) {
      const x = i * 4;
      piece(iron, x, .62, -15.12, .14, 1.25, .14);
      piece(ivory, x, 1.24, -15.12, .16, .28, .16);
      if (i !== 2) {
        piece(0xa8845c, x + 2, .53, -15.12, 4, .14, .12);
        piece(0xa8845c, x + 2, 1.04, -15.12, 4, .14, .12);
      }
    }
  }

  light(offset: Vector3, mode: Daylight): void {
    this.props.light(offset, mode);
  }

  wind(wind: Vec3, time: number): void {
    const speed = Math.hypot(wind.x, wind.y);
    if (speed < .12) {
      this.head.rotation.y = -1.03;
      this.rotor.rotation.z = 0;
    } else {
      this.head.rotation.y = Math.atan2(-wind.x, -wind.y);
      this.rotor.rotation.z = 1.3 * time;
    }
  }
}

import { Group, Mesh, MeshStandardMaterial, type MeshBasicMaterial, type Vector3 } from 'three';
import { FieldProps } from './field-props';
import { hills } from './hills';
import { variation } from './noise';
import { parkingShadows } from './parking';
import { camino, schoolParking } from './guamuchil-layout';
import { plantTrees } from './guamuchil-trees';
import { goals, netColour, signsAndStands } from './guamuchil-sports';
import type { Daylight } from './sky';

/** An interpretation of the sports grounds by COBAES 21. Relative layout from
 * the aerial view, metre-scale details from the pilot's description and estimates. */
export class Guamuchil {
  readonly group = new Group();
  private readonly nets: MeshBasicMaterial;
  private readonly props = new FieldProps();

  constructor(private readonly leaves: MeshBasicMaterial) {
    this.group.name = 'guamuchil';
    const ridge = new Mesh(hills(0,438,767,58,164),new MeshStandardMaterial({
      vertexColors:true, roughness:.99, color:0xd6b38c,
    }));
    ridge.name = 'sierra';
    this.group.add(ridge);
    this.props.obstacle = 'Portería';
    this.nets = goals(this.group,this.props);
    this.props.obstacle = 'Gradas y letreros';
    signsAndStands(this.props);
    this.props.obstacle = 'Edificio';
    this.school();
    this.outskirts();
    this.props.obstacle = 'Tronco';
    plantTrees(this.group,this.props,this.leaves);
    parkingShadows(this.props,schoolParking);
    this.props.build(this.group,'schoolGrounds');
  }

  private school(): void {
    const {piece,addShade} = this.props;
    const brick = 0xaf5135, sand = 0xe7d8b7, cement = 0xbdb59e, blue = 0x395463;
    // Red pitched roofs over the classrooms, with a shaded open corridor.
    for(const [x,z] of [[-103,-130],[-83,-113],[-60,-130],[-46,-106],
      [-27,-136],[-10,-117],[13,-134],[28,-111],[50,-147]] as const) {
      piece(sand,x,2.06,z,27,4.12,9.1);
      piece(0x963b32,x,.49,z,27.2,.99,9.25);
      for(const s of [-1,1]) {
        piece(brick,x,4.56,z+s*2.53,28.5,.22,5.31,s*.248);
        piece(blue,x,2.33,z+s*4.608,25.5,1.6,.11);
        piece(cement,x,3.54,z+s*5.21,28,.15,1.5);
        for(let i=-3;i<=3;i++) piece(sand,x+3.8*i,2.25,z+s*4.66,.28,2.31,.18);
      }
      piece(0x84372a,x,5.237,z,28.6,.26,.31);
      piece(0xc0bbb1,x,.08,z+5.3,28,.16,1.6);
      for(const d of [-13.3,13.3]) piece(sand,x+d,4.29,z,.56,1.45,4.67);
      addShade(x,z,43,17,2.6);
      addShade(x,z,40,16);
    }
    // A larger hall and hard courts west of the running track.
    for(const x of [68,96]) {
      piece(0xcac0a2,x,3.1,-123,22,6.2,37);
      piece(0xe2d8cb,x,6.24,-123,23,.42,37.75);
      piece(blue,x,4.4,-104.44,18,1.6,.16);
      addShade(x,-123,39,53,3.4);
    }
    for (const x of [82,108]) for(const z of [-185,-169]) {
      piece(0x374841,x,1.75,z,.16,3.5,.16);
      piece(0xefe5d1,x,3.21,z,.12,1.03,1.79);
      piece(0xae4f32,x+(x===82?.25:-.25),3,z,.56,.056,.56);
    }
    this.props.obstacle = 'Instalaciones deportivas';
    // Field perimeter posts, the baseball backstop, floodlights and a low bench.
    for(const x of [-21,7,42,60]) {
      for(const z of [-28.8,42.5]) {
        if (x>=36 && z<0) continue;
        piece(0x616965,x,5.86,z,.145,11.72,.145);
        piece(0x303d4b,x,11.65,z,2.03,.146,.137);
        for (const b of [-.78,-.26,.26,.78]) {
          piece(0x494951,x+b,11.94,z,.476,.62,.24,z<0 ? -.55 : .55);
          piece(0xe0dece,x+b,11.89,z-Math.sign(z)*.103,.39,.51,.04,z<0 ? -.55 : .55);
        }
        addShade(x,z,1.25,1.15);
      }
    }
    for (let i=-8;i<=8;i++) {
      const x = i*5.8+18;
      piece(0x637367,x,.64,58.4,.118,1.28,.118);
      if(i<8) piece(0x68705b,x+2.9,.85,58.4,5.83,.085,.084);
    }
    for(const x of [-8,2,12]) {
      piece(0x556d67,x,.49,39.4,6.1,.14,.56);
      for (const end of [-2.78,2.78]) piece(cement,x+end,.21,39.4,.31,.42,.46);
      addShade(x,39.4,9,1.7);
    }
    for(let i=0;i<=12;i++) {
      const a = Math.PI*.5*i/12-Math.PI/2;
      const x = 5+9*Math.sin(a), z = 71-9*Math.cos(a);
      piece(0x533f38,x,3,z,.16,6,.16);
      if(i<12) {
        for (const y of [1.1,3.9,5.9]) {
          piece(0x725842,x+.57*Math.cos(a),y,z+.57*Math.sin(a),1.33,.079,.09,0,-a);
        }
      }
    }
  }

  private outskirts(): void {
    const {piece,addShade} = this.props;
    const random = variation(342);
    this.props.obstacle = 'Farola';
    for(let i=-7;i<8;i++) {
      const z = i*29.8+5;
      const x = camino(z)-9.2;
      piece(0x687075,x,4.46,z,.16,8.92,.16);
      piece(0x687075,x+1.1,8.83,z,2.75,.10,.117,0,.43,.21);
      piece(0x49535b,x+2.23,9.10,z-.51,.78,.22,.36,0,.43);
    }
    const walls = [0xe3ca9a,0xa18869,0xc3a590,0xbfa088,0xe1d8c4,0xbfc9bb,0xc5a457];
    this.props.obstacle = 'Edificio';
    // Low, flat-roofed blocks on the city side, open fields towards the dam.
    for(let i=0;i<126;i++) {
      const x = 145-random()*477, z = -177-random()*236;
      const height = 3.8+random()*4.1, w = 10+random()*15, d = 12+random()*13;
      const color = walls[Math.floor(random()*walls.length)]!;
      piece(color,x,height*.5,z,w,height,d,0,.31);
      piece(0xe1d8bf,x,height,z,w+.55,.44,d+.49,0,.31);
      if(i%4===0) piece(0x424042,x+2,height+.73,z,1.45,1.35,1.46);
    }
    for(let i=0;i<28;i++) {
      const z = i*10.58-163, x = camino(z)-28;
      if(Math.abs(z)<28 || (z>55 && z<122)) continue;
      const h = random()*4.7+3.84;
      piece(walls[i%walls.length]!,x,h*.5,z,12,h,10,0,-.43);
      piece(0xd6c9af,x,h,z,12.5,.33,10.5,0,-.43);
      piece(0x465862,x+5.47,h-.97,z-2.53,.35,1.27,7.3,0,-.43);
      addShade(x,z,22,20,h*.58);
    }
  }

  light(offset: Vector3, mode: Daylight): void {
    this.props.light(offset,mode);
    this.leaves.color.setHex(mode==='cloudy' ? 0xd7dbee : mode==='evening' ? 0xffbfaa : 0xfff6e8);
    if (mode==='night') this.leaves.color.setRGB(.034,.047,.072);
    this.nets.color.setHex(mode==='night' ? 0x3c4656 : netColour);
  }
}

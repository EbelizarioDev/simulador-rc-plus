import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Group,
} from 'three';
import { crown } from './foliage';
import { variation } from './noise';
import type { FieldProps } from './field-props';
import { camino, pitch } from './guamuchil-layout';
import type { MeshBasicMaterial } from 'three';

/** Dry-season tree rows outside the oval, with gaps for the approach and
 * for the western entrance. All the broadleaf crowns share one draw call. */
export function plantTrees(group: Group, props: FieldProps, material: MeshBasicMaterial): void {
  const random = variation(2103);
  const matrices: Matrix4[] = [], tints: Color[] = [];
  const up = new Vector3(0,1,0);
  function head(x: number, y: number, z: number, r: number, h: number, tint: number) {
    const angle = new Quaternion().setFromAxisAngle(up,random()*Math.PI*2);
    matrices.push(new Matrix4().compose(new Vector3(x,y,z),angle,new Vector3(r,h,r)));
    tints.push(new Color(0x30482b).lerp(new Color(0x929244),tint));
  }
  function tree(x: number,z: number,r: number, tall = false) {
    const h = 1.5+random()*1.35 + r*(tall ? 1.5 : .61);
    const size = r * (tall ? .71 : 1.14);
    const tint = .1+.58*random();
    const trunk = .054*r+.06;
    props.piece(0x695240,x,h*.48,z,trunk,h*.96,trunk,0,random());
    head(x,h,z,size,r*(tall ? 1.32 : .79),tint);
    for (const side of [-1,1]) {
      const a = random()*1.25;
      head(x+side*size*.51*Math.cos(a),h+r*(random()-.36)*.61,
        z+side*size*.51*Math.sin(a),size*.74,r*(tall ? 1.20 : .66),tint+.15*random());
    }
    props.addShade(x,z,size*3.35,size*3.35,h*.74);
    props.addShade(x,z,size*2.13,size*2.16);
  }
  for (const s of [-1,1]) {
    for (let i=-5;i<=5;i++) {
      const x = pitch.x+i*7.94 + random()*2;
      if (s>0 && (i===-2 || i===3)) continue;
      const z = pitch.z+s*(51.7+random()*2.4);
      tree(x,z,2.75+random()*1.5,true);
      if (s<0) tree(x+2.9,z-7.7,2.45+random()*1.85);
    }
    for (let i=-6;i<=6;i++) {
      const a = Math.PI*i/13;
      const x = pitch.x+s*(pitch.straight*.5+52*Math.cos(a));
      const z = pitch.z+52*Math.sin(a);
      if (Math.abs(z)<12 || x < camino(z)+10 || (s<0 && z<0 && x>-53)) continue;
      tree(x,z,2.54+random()*1.5);
    }
  }
  // Campus shade, the service road and the far field boundary.
  for (let i=0;i<18;i++) {
    const z = -142+i*16;
    if (Math.abs(z)>15 && Math.abs(z+46)>7) tree(camino(z)+11,z,2.4+random()*2);
    if (i%3) tree(camino(z)-13,z+7,2.6+random()*2.5);
    if (i<10) tree(-57+i*13,-93+random()*4,3.5+random()*1.3);
    tree(123+random()*15,-227+i*20,3+random()*2.4);
  }
  for(let i=0;i<84;i++) {
    const angle = i*2.4;
    const rad = 230+random()*225;
    tree(Math.cos(angle)*rad, Math.sin(angle)*rad, 3.2+random()*5.7);
  }
  for (let i=0;i<26;i++) {
    const a = random()*Math.PI*2;
    head(pitch.x+Math.cos(a)*100, .65, pitch.z+Math.sin(a)*64,1.2+random()*2.1,.82,.33);
  }
  const trees = new InstancedMesh(crown(),material,matrices.length);
  trees.name = 'guamuchilCanopies';
  matrices.forEach((m,i) => { trees.setMatrixAt(i,m); trees.setColorAt(i,tints[i]!); });
  group.add(trees);

  // Pairs of long curved leaves on a central vein. The silhouette is visible
  // from the ground as well as above the roofs.
  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  const color = new Color();
  for (const [x,z,h] of [[-28,-79,10],[-40,-84,12],[9,-79,9.2],[22,-79,11],
    [60,-74,10],[-92,-68,11],[-99,-81,13],[-61,78,9],[-65,60,11]] as const) {
    props.piece(0x816749,x,h*.5,z,.31,h,.31,0,.7);
    props.addShade(x,z,7.1,7.1,h);
    for (let j=0;j<14;j++) {
      const a = j*2.4;
      const u = Math.cos(a), v = Math.sin(a);
      const rise = random()*1.3+1.7;
      const radius = 2.6+random()*1.7;
      const drop = j*.366 + .3;
      for (let k=0;k<=6;k++) {
        const t=k/6;
        const y = h + rise*Math.sin(t*1.87)-drop*t*t;
        const w = (.48+.12*(k%2))*Math.pow(Math.sin(t*Math.PI),.78);
        const id = vertices.length/3;
        for (const side of [-1,0,1]) {
          vertices.push(x+u*radius*t+v*w*side,y-Math.abs(side)*w*.47,z+v*radius*t-u*w*side);
          color.setHex(j>10 ? 0x858042 : k>4 ? 0x7f963a : 0x50692c).multiplyScalar(1.18-.4*Math.abs(side));
          colors.push(color.r,color.g,color.b);
        }
        if(k) for (const b of [id,id+1]) indices.push(b-3,b,b+1,b-3,b+1,b-2);
      }
    }
  }
  const fronds = new BufferGeometry();
  fronds.setAttribute('position',new Float32BufferAttribute(vertices,3));
  fronds.setAttribute('color',new Float32BufferAttribute(colors,3));
  fronds.setIndex(indices);
  fronds.computeVertexNormals();
  const palms = new Mesh(fronds,new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:1}));
  palms.name = 'guamuchilPalms';
  group.add(palms);
}

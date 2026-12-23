import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, type Group,
} from 'three';
import { catchBeams } from './lamps';
import type { FieldProps } from './field-props';
import { pitch } from './guamuchil-layout';
import type { Point } from './model-parts';

// Coordinates in a four by six grid. Solid strokes are part of the same
// instanced geometry as the surrounding buildings, even when viewed offline.
const signs: Record<string, string> = {
  C:'461605011040', O:'103041453616050110', B:'00063645443303 3342413000',
  A:'002640 1232', E:'46060040 0333', S:'46160504133342413000',
  '2':'0516364544230040', '1':'042620 0040', G:'451605011030414323',
  U:'060110304146', M:'0006224640', 'Ú':'060110304146 2738', H:'0006 0343 4046',
  I:'0646 2026 0040', L:'060040', P:'00063645443303', R:'00063645443303 2340',
  '→':'0343 254321',
};

function letters(props: FieldProps, text: string, color: number, at: Point,
  size: number, facing: 'south'|'east'|'north') {
  const [x,y,z] = at;
  const pitch = size/6, line = .89*pitch;
  for (const [i,char] of [...text].entries()) {
    const position = (i-(text.length-1)/2)*6.6-2;
    for (const stroke of (signs[char] ?? '').split(' ')) {
      for (let j=0;j+3<stroke.length;j+=2) {
        const a = Number(stroke[j]), b = Number(stroke[j+1]);
        const dx = Number(stroke[j+2])-a, dy = Number(stroke[j+3])-b;
        const across = (position+a+.5*dx)*pitch;
        const py = y+(b+.5*dy-3)*pitch;
        const length = Math.hypot(dx,dy)*pitch+.65*line;
        const tilt = Math.atan2(dy,dx);
        if (facing==='east') props.piece(color,x+across,py,z,length,line,.034,0,0,tilt);
        else {
          const dir = facing==='north' ? -1 : 1;
          props.piece(color,x,py,z+dir*across,.034,line,length,-dir*tilt);
        }
      }
    }
  }
}

export function signsAndStands(props: FieldProps): void {
  const {piece,addShade} = props;
  const cream = 0xfff5d7, maroon = 0x8a3031, iron = 0x464544, green = 0x175546;
  // A painted sign beside the far goal. Kept clear of the approach line.
  for(const z of [26,32]) piece(iron,70,2.31,z,.17,4.62,.17);
  piece(cream,70,3.55,29,.22,2.54,9.24);
  piece(maroon,69.87,3.55,29,.05,2.38,9.08);
  piece(0xdab16e,69.83,2.5,29,.05,.13,9.08);
  letters(props,'COBAES 21',cream,[69.82,3.99,29],.73,'south');
  letters(props,'GUAMÚCHIL',cream,[69.82,3.09,29],.43,'south');
  addShade(70,29,3,11,3.4);
  // Low bleachers and shade roof along the school touchline.
  for (const x of [36,49]) {
    for(let k=0;k<4;k++) {
      const h=.255*(k+1), z=-26.6-k*.77;
      piece(0xb4ac96,x,h/2,z,11.8,h,.78);
      piece(k===3 ? cream : maroon,x,h+.04,z+.28,11.87,.096,.28);
    }
    for (const d of [-5.64,0,5.64]) {
      piece(iron,x+d,1.88,-29.66,.107,3.76,.108);
      piece(iron,x+d,3.78,-27.46,.096,.138,5.06,-.078);
      piece(iron,x+d,3.24,-28.64,.087,.104,2.34,-.52);
    }
    piece(maroon,x,3.963,-27.47,12.7,.144,5.25,-.078);
    piece(cream,x,4.126,-24.85,12.74,.22,.12);
    addShade(x,-27.7,18,8,1.74);
    addShade(x,-28,16,5);
  }
  // A roadside pointer and the campus name. No image downloads or logos.
  for (const z of [-8.1,-11.9]) piece(iron,-91,1.47,z,.083,2.96,.083);
  piece(cream,-91,2.65,-10,.135,1.09,4.53);
  piece(green,-90.921,2.65,-10,.038,.98,4.42);
  letters(props,'PRESA →',cream,[-90.89,2.64,-10],.46,'north');
  piece(maroon,1,1.44,-86,18,2.88,.5);
  piece(cream,1,2.95,-86,18.15,.18,.67);
  letters(props,'COBAES 21',cream,[1,1.6,-85.73],1.2,'east');
}

export const netColour = 0xece5ce;

/** A single set of lightly coloured nets, including the angled sides.
 * Grid spacing is in metres. The fine strands fade to their area coverage. */
export function goals(group: Group, props: FieldProps): MeshBasicMaterial {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  const net = (a: Point,b: Point,c: Point,d: Point,w: number,h: number) => {
    const n = vertices.length/3;
    vertices.push(...a,...b,...c,...d);
    uv.push(0,0,w,0,w,h,0,h);
    indices.push(n,n+1,n+2,n,n+2,n+3);
  };
  const white = 0xece6d5, grey = 0x948d76;
  for (const dir of [-1,1]) {
    const x = pitch.x+dir*pitch.length/2, z = pitch.z;
    const high = x+dir*.93, back = x+dir*2.17, h = 2.44;
    for (const side of [-1,1]) {
      const p = z+side*3.66;
      props.piece(white,x,h/2,p,.118,h,.118);
      props.piece(white,x+dir*.46,h-.043,p,.98,.063,.068);
      props.piece(grey,x+dir*1.55,h/2,p,.052,2.735,.054,0,0,dir*.47);
      props.piece(grey,x+dir*1.08,.043,p,2.23,.082,.092);
      props.addShade(x,p,.87,.72);
      props.addShade(x,p,.52,1.13,1.22);
      net([x,0,p],[back,0,p],[high,h,p],[x,h,p],1.48,h);
    }
    props.piece(white,x,h,z,.121,.124,7.442);
    props.piece(grey,back,.029,z,.064,.057,7.32);
    net([back,0,z-3.66],[back,0,z+3.66],[high,h,z+3.66],[high,h,z-3.66],7.32,2.736);
    net([high,h,z-3.66],[high,h,z+3.66],[x,h,z+3.66],[x,h,z-3.66],7.32,.93);
  }
  const wire = new BufferGeometry();
  wire.setAttribute('position',new Float32BufferAttribute(vertices,3));
  wire.setAttribute('uv',new Float32BufferAttribute(uv,2));
  wire.setIndex(indices);
  const strand = new MeshBasicMaterial({
    color:netColour, side:DoubleSide, depthWrite:false, transparent:true,
  });
  strand.forceSinglePass = true;
  strand.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 cords;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n cords = uv/.128;');
    shader.fragmentShader = 'varying vec2 cords;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `
      vec2 px = max(fwidth(cords),vec2(.0001));
      vec2 d = abs(fract(cords+.5)-.5);
      vec2 coverage = (1.-smoothstep(vec2(.014), vec2(.014)+px*.67, d))*min(vec2(1.),.041/px);
      coverage = mix(coverage,vec2(.027),smoothstep(.35,1.,px));
      diffuseColor.a *= max(coverage.x,coverage.y);
    `);
  };
  catchBeams(strand,.09);
  const nets = new Mesh(wire,strand);
  nets.name = 'footballNets';
  group.add(nets);
  return strand;
}

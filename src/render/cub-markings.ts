import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';

/** Where each drawing sits on the sheet, in sheet units (1024 x 256): the origin
 * and the units per millimetre, or per letter height for the registration. */
export const cubSheet = {
  width: 1024, height: 256,
  side: { x: 32, y: 26, scale: 1 },
  fin: { x: 830, y: 151, scale: 1.2 },
  label: { x: 34, y: 164, scale: 80, width: 4.55 },
} as const;

/** The rear stripe rises gently towards the tail. Millimetres below the side origin. */
const stripeY = (x: number) => 49 - 13 * (x - 240) / 460;

/**
 * Artwork redrawn from the product photos of the N3817Z kit. On the side, distances
 * run aft from x = 160 mm and down from y = 40 mm. The fin and the registration have
 * their own spaces under it; the registration is separate because it is the only part
 * that must not be mirrored on the right side. Alpha says where there is ink. A single
 * mipmapped sheet does the edge filtering at flight distance. No source photograph
 * travels with the app.
 */
let sheet: DataTexture | undefined;
export function cubMarkings(): DataTexture {
  if (sheet) return sheet;
  // Paint at twice the final resolution and average, for clean slanted edges.
  const w = 4096, h = 1024;
  const pixels = new Uint8Array(w*h*4);
  const rgba = new Uint32Array(pixels.buffer);
  const white = 0xf4f5f6, dark = 0x1a1b1f;
  const field = 0x858f97, snow = 0xa7afb5, slate = 0x67727a, rim = 0x3d464d;
  let ox = 0, oy = 0, scale = 1, slant = 0;
  const poly = (color: number, ...path: readonly number[]) => {
    const x: number[] = [], y: number[] = [];
    for (let i=0;i<path.length;i+=2) {
      x.push(4*(ox+scale*(path[i]!-slant*path[i+1]!)));
      y.push(4*(oy+scale*path[i+1]!));
    }
    const ink = ((color & 255)<<16) | (color & 65280) | (color>>>16) | (255<<24);
    const last = Math.min(h,Math.ceil(Math.max(...y)));
    const intersections: number[] = [];
    for (let row=Math.max(0,Math.floor(Math.min(...y))); row<last; row++) {
      intersections.length = 0;
      for (let i=0,j=x.length-1; i<x.length; j=i++) {
        const a = y[j]!, b = y[i]!, v = row+.5;
        if ((v<a) !== (v<b)) intersections.push(x[j]!+(v-a)*(x[i]!-x[j]!)/(b-a));
      }
      intersections.sort((a,b)=>a-b);
      for (let i=0;i<intersections.length;i+=2) {
        const left=Math.max(0,Math.round(intersections[i]!));
        const right=Math.min(w,Math.round(intersections[i+1]!));
        if (right>left) rgba.fill(ink,row*w+left,row*w+right);
      }
    }
  };
  /** A closed outline whose gentle bends are rounded and whose points stay sharp. */
  const curve = (color: number, ...path: readonly number[]) => {
    const n = path.length/2, out: number[] = [];
    const at = (i: number) => [path[2*((i+n)%n)]!,path[2*((i+n)%n)+1]!] as const;
    const tangent = (i: number): readonly [number,number] | undefined => {
      const [px,py] = at(i-1), [x,y] = at(i), [qx,qy] = at(i+1);
      const a = [x-px,y-py] as const, b = [qx-x,qy-y] as const;
      const la = Math.hypot(...a), lb = Math.hypot(...b);
      if (a[0]*b[0]+a[1]*b[1] < .6*la*lb) return undefined;
      const tx = a[0]/la+b[0]/lb, ty = a[1]/la+b[1]/lb, l = Math.hypot(tx,ty);
      return [tx/l,ty/l];
    };
    for (let i=0;i<n;i++) {
      const [ax,ay] = at(i), [bx,by] = at(i+1), l = Math.hypot(bx-ax,by-ay);
      const chord = [(bx-ax)/l,(by-ay)/l] as const;
      const u = tangent(i) ?? chord, v = tangent(i+1) ?? chord;
      for (let k=0;k<5;k++) {
        const t = k/5, m = 1-t, p = m*m*(1+2*t), q = t*t*(3-2*t);
        const r = l*t*m*m, s = -l*t*t*m;
        out.push(p*ax+q*bx+r*u[0]+s*v[0],p*ay+q*by+r*u[1]+s*v[1]);
      }
    }
    poly(color,...out);
  };
  /** A constant-width line. Open ones end square, closed ones go round the outline. */
  const line = (color: number, half: number, closed: boolean, ...path: readonly number[]) => {
    const n = path.length/2, left: number[] = [], right: number[] = [];
    for (let i=0;i<n;i++) {
      const p = closed ? (i+n-1)%n : Math.max(0,i-1), q = closed ? (i+1)%n : Math.min(n-1,i+1);
      const x = path[2*i]!, y = path[2*i+1]!;
      const unit = (a: number, b: number): [number,number] | undefined => {
        const dx = path[2*b]!-path[2*a]!, dy = path[2*b+1]!-path[2*a+1]!, l = Math.hypot(dx,dy);
        return l > 1e-6 ? [-dy/l,dx/l] : undefined;
      };
      const before = unit(p,i) ?? unit(i,q)!, after = unit(i,q) ?? before;
      const mx = before[0]+after[0], my = before[1]+after[1], l = Math.hypot(mx,my);
      // Mitre, cut short at the sharpest points.
      const reach = half*Math.min(2.2,2/l)/l;
      left.push(x+mx*reach,y+my*reach);
      right.push(x-mx*reach,y-my*reach);
    }
    for (let i=0;i<(closed ? n : n-1);i++) {
      const j = (i+1)%n;
      poly(color,left[2*i]!,left[2*i+1]!,left[2*j]!,left[2*j+1]!,right[2*j]!,right[2*j+1]!,right[2*i]!,right[2*i+1]!);
    }
  };

  // Faceted mountains: pale rock above, a flat grey field below that reaches the
  // belly, and a thin dark rim that follows every notch of the skyline.
  ({ x: ox, y: oy, scale } = cubSheet.side);
  const ridge = [
    240.5, 34, 248.8, 35.2, 258.5, 28.6, 268.2, 25.7, 280.3, 22.5, 293.9, 12.3, 299.6, 14.4, 318.4, 4.6,
    344.3, -11.3, 352.6, -7.3, 372.7, -18.3, 385.6, -20.4, 396, -18.9, 406.6, -11.7, 417.5, -3.1, 431.1,
    5.7, 442, 5, 454.2, 11.1, 459.7, 3.7, 465.1, 13.3, 474.7, 10.5, 490.4, 3.6, 495.1, 11.4, 508.7, 10,
    518.2, 13.9, 529.1, 9, 538.6, 12.9, 547.6, 17, 553.6, 10.4, 567.2, 8.8, 579.5, 1, 583.5, -9.5, 589.5,
    -5.7, 600.2, -11.2, 604.6, -4.5, 616.1, -5.3, 624.7, 2, 633.4, 8, 640.6, 16.8, 647.8, 26.9,
  ];
  poly(field,14,119,45.8,108.7,72.5,96.3,110.9,80.5,182,44,218,35.2,240,34.4,647.8,26.9,712,38,674,119);
  poly(snow,...ridge,660,38,240.5,51);
  line(rim,.75,false,218,35.4,...ridge);
  // Snow shadows.
  poly(slate, 318.4, 4.6, 344.3, -11.3, 352.6, -7.3, 368.8, -14.9, 362.4, -8, 339.1, 4.2, 324.9, 11.7, 319.7, 8.8);
  poly(slate, 331.4, 17.9, 350.7, 7.1, 372.7, 9.4, 393.4, 13.7, 393.9, 20.5, 390.8, 25.6, 381.8, 23.3, 383.1, 33.8,
    370.6, 34.3, 372.7, 25.3, 362.4, 20.3, 348.2, 22.8, 347.4, 27.9, 350, 30.4, 344.3, 36.6, 332.7, 36.7,
    327.5, 28.7, 335.2, 21.7);
  poly(slate, 413.4, 5, 420.2, 6.8, 431.1, 5.7, 442, 5, 454.2, 11.1, 459.7, 3.7, 465.1, 13.3, 467, 24.8, 447.4, 29.1,
    443.3, 20.4, 433.8, 18.5, 437.9, 26, 420.2, 23, 414.8, 20.4, 417.5, 13.1);
  poly(slate, 403.9, 33.3, 414.8, 27.4, 428.4, 27.5, 420.2, 33.9, 406.6, 35.6);
  poly(slate, 508.7, 10, 518.2, 13.9, 529.1, 9, 538.6, 12.9, 547.6, 17, 540, 21.1, 529.1, 15.7, 527.7, 20.8, 518.2,
    16.3, 504.6, 18.6, 497.8, 23.3, 504.6, 14.6);
  poly(slate, 567.2, 12.9, 579.5, 1, 583.5, -9.5, 589.5, -5.7, 600.2, -11.2, 604.6, -4.5, 606, 22.4, 606, 29.8, 594.5,
    30.4, 583.5, 38.4, 586.3, 23.2, 569.9, 23.4, 560.4, 22.6);
  poly(slate, 613.2, 28, 617.5, 24, 622.7, 27.2);
  poly(slate, 270.6, 25.5, 280.3, 22.5, 277.9, 31.7);
  poly(slate, 286.4, 17.6, 293.9, 12.3, 299.6, 14.4, 297.8, 20);
  // Loose feathers.
  poly(slate, 499.2, 55.3, 511.4, 52.2, 531.8, 50.2, 531.8, 55, 512.8, 60.4, 501.9, 65.6);
  poly(slate, 216.2, 79.7, 238.1, 70, 252.7, 62.1, 269.7, 58.3, 268.5, 62.8, 252.7, 71.9, 226, 89.3, 208.9, 99.9,
    221.1, 90, 238.1, 77.6, 230.8, 78.8, 216.2, 83.6);
  poly(slate, 216.2, 51.6, 222.3, 46.4, 236.2, 42.1, 228.4, 47.2);
  poly(slate, 153.1, 89.4, 172.3, 79.8, 196.7, 71.1, 213.8, 65.8, 208.9, 69.8, 184.5, 80.7);
  poly(slate, 319.7, 57.8, 325.7, 56.2, 306.8, 84.2, 295.7, 96.2, 304.2, 81.3);
  // Two crisp stripe segments leave the registration its own gap.
  const stripe = (from: number, to: number) => {
    const bar = (color: number, half: number, grow: number) => {
      const a = stripeY(from), b = stripeY(to), lean = .15*half;
      poly(color,from-grow+lean,a-half,to+grow+lean,b-half,to+grow-lean,b+half,from-grow-lean,a+half);
    };
    bar(white,6.5,1.7);
    bar(dark,4.8,0);
  };
  stripe(243,401);
  stripe(594,752);
  // Raven body and swept feathers.
  curve(dark, 52.2, 55.1, 60.7, 45.9, 69.7, 42.2, 79.9, 39.8, 93.8, 37.1, 90.1, 43.5, 108.6, 35.6, 106.7, 41.5, 129.2,
    36.3, 128.5, 38.3, 158.3, 34.4, 157.3, 36.5, 186.9, 35.4, 216.2, 34.9, 236.9, 35.9, 222.3, 44.2, 209.4,
    54.3, 197.2, 65.2, 201.5, 53.2, 190.6, 61.8, 178.4, 72.7, 162, 85.2, 172.7, 67.3, 159, 79.1, 146.1,
    87.3, 128.7, 95.4, 135.5, 86, 141.8, 77.4, 129.7, 85.9, 117.9, 92, 101.5, 102.5, 88, 109.4, 99.2, 98.5,
    108.6, 88.9, 92.7, 98.8, 79.9, 105.5, 60.7, 113.1, 46.9, 115.9, 58.6, 110.3, 72.5, 101.9, 52.2, 108.2,
    35.2, 112.6, 22.8, 114.2, 37.3, 104.2, 54.4, 93.3, 35.2, 99, 17.3, 103.7, -2.3, 108.4, -14, 108.4, 5.6,
    100.1, 23.2, 91.5, 35.2, 84.5, 45.4, 74.9, 51.2, 64.7);
  // Head.
  curve(dark, -9.3, 84.8, -8.1, 79.1, -1.9, 70, 6.5, 63.4, 6.9, 57.7, 8.3, 59.1, 9.7, 51.5, 11.2, 54.2, 17.7, 46,
    27.1, 40.4, 39.4, 35.9, 50.1, 34.2, 60.7, 34.6, 69.7, 36.2, 77.4, 38.3, 67.1, 40.8, 71.4, 45.7, 67.1,
    55.9, 54.4, 63.1, 49, 70.8, 41.6, 76, 35.2, 74.5, 31, 71.6, 30, 75.5, 25.1, 74.7, 16.9, 78.6, 20.2,
    73.3, 16.3, 77.6, 8.5, 82.7, -0.3, 85.6, -4.2, 85.2, -7.2, 86.3);
  // Open beak.
  curve(white, -5.8, 85.2, -5, 81.2, 0.7, 75.3, 7.5, 70.2, 13.4, 68.5, 13, 70.8, 8.5, 76.1, 3.6, 81.8, 0.1, 85.3, -3.3,
    86.1);
  // Beak highlight.
  curve(white, -4.2, 76.9, 1.6, 69.4, 10.5, 64, 20.4, 61.4, 20.4, 63.1, 12.4, 65.7, 3.6, 71.5);
  // Lower beak highlight.
  curve(white, 6.5, 80.7, 12.4, 75.1, 18.9, 68.3, 19.7, 69.3, 15.3, 75.2, 10.5, 79.8);
  // Eye.
  curve(white, 16.9, 59.1, 20.4, 55.9, 22, 53.7, 23.2, 55.3, 25.5, 53.5, 26.7, 50.1, 28.9, 49.6, 29.1, 52.8, 26.9,
    56.4, 22.8, 58.6);
  // Nape notches.
  curve(white, 51.2, 39.7, 60.7, 38.2, 77.4, 38.5, 67.8, 42.4, 75.9, 50.2, 66.5, 46.6, 65.6, 57, 56.1, 45.3, 63.3,
    49.5, 61.6, 42.5);
  // Throat keyline.
  curve(white, 52.2, 61.7, 53.9, 66.4, 49.2, 73.4, 42.4, 79.3, 35.6, 84.2, 38.6, 80, 45.4, 73.4, 50.1, 67.2);

  ({ x: ox, y: oy, scale } = cubSheet.fin);
  // Head.
  curve(dark, 0, 54.4, 8.3, 47.2, 20.4, 38.7, 32.4, 32.4, 39.9, 30.8, 34.7, 29.3, 37.7, 18.2, 39.2, 23, 44.5, 9.2,
    46.7, 15.8, 56.5, 8.5, 71.6, 2.9, 86.7, 0, 101.8, 1, 115.3, 5.9, 127.4, 14.3, 136.4, 24.1, 142.2, 31.3,
    130.4, 24.1, 119.8, 19.2, 107.8, 16.1, 116.8, 23.1, 123.6, 33.7, 126.9, 44, 119.8, 36.4, 110.5, 30.2,
    113.5, 41.2, 114.7, 55.2, 106.9, 41.9, 109.3, 52.9, 112.6, 59.2, 98.7, 55.3, 92.7, 61.7, 85.2, 69.7,
    77.6, 76.4, 75.4, 82.1, 73.1, 75.4, 65.6, 65.7, 65, 72.5, 58.8, 66.2, 50.5, 67.1, 41.5, 66.7, 38.4,
    65.3, 26.4, 68.1, 11.3, 68.2, 4.1, 63.4, 0.8, 58.7);
  // Open beak.
  curve(white, 2.9, 63.7, 4.1, 59.1, 17.3, 51.3, 30.9, 45.4, 38.4, 45.4, 40.7, 47.6, 35.4, 52.7, 26.4, 60.4, 16.6,
    66.3, 10.6, 68.7);
  // Beak highlight.
  curve(white, 11.6, 48.3, 26.4, 38, 39.9, 33.4, 55, 35.3, 55.3, 38.8, 44.5, 36.6, 32.4, 38, 20.4, 43.6);
  // Lower beak highlight.
  curve(white, 24.9, 62.9, 35.4, 57.6, 46, 49.5, 49.3, 47.2, 49.9, 49.7, 41.5, 57.6, 30.9, 62.2);
  // Cheek notch.
  curve(white, 39.2, 66.7, 46, 62.1, 49.3, 57.7, 49.9, 60.2, 46.3, 65.3);
  // Eye.
  curve(white, 52.8, 29.4, 58.8, 26.5, 60.6, 23.2, 62.3, 26.9, 65.6, 25.7, 68.6, 22.5, 70.1, 17.9, 73.4, 18.4, 74.3,
    23.1, 71.6, 28.8, 66.3, 32.5, 59.5, 31.3);

  // Condensed heavy capitals. The unit is the letter height.
  ({ x: ox, y: oy, scale } = cubSheet.label);
  slant = .15;
  const arc = (cx: number, cy: number, r: number, from: number, to: number) =>
    Array.from({length:42},(_,i)=>(i%2 ? cy : cx)+(i%2 ? r*Math.sin((from+(to-from)*(i>>1)/20)*Math.PI/180)
      : 1.1*r*Math.cos((from+(to-from)*(i>>1)/20)*Math.PI/180)));
  const t = .165, bowl = t/2;
  const outlines: { x: number; path: readonly number[] }[] = [
    { x: .16, path: [0,0,.21,0,.50,.62,.50,0,.665,0,.665,1,.455,1,.165,.38,.165,1,0,1] },
    { x: 2.62, path: [.16,0,.35,0,.35,1,.18,1,.18,.235,0,.30,0,.14] },
    { x: 3.14, path: [0,0,.65,0,.62,.14,.34,1,.155,1,.43,.165,0,.165] },
    { x: 3.89, path: [0,0,.64,0,.64,.155,.215,.835,.64,.835,.64,1,0,1,0,.845,.425,.165,0,.165] },
  ];
  const three = [arc(.33,.287,.287-bowl,-165,97),arc(.33,.70,.30-bowl,-97,165)];
  const upper = arc(.33,.283,.283-bowl,0,360), lower = arc(.33,.705,.295-bowl,0,360);
  // Lengthen a stroke at both ends, so its outline also closes the cut.
  const extend = (path: readonly number[], by: number) => {
    const end = (a: number, b: number) => {
      const dx = path[a]!-path[b]!, dy = path[a+1]!-path[b+1]!, l = Math.hypot(dx,dy);
      return [path[a]!+dx/l*by,path[a+1]!+dy/l*by];
    };
    const n = path.length;
    return [...end(0,2),...path,...end(n-2,n-4)];
  };
  const shift = (path: readonly number[], x: number) => path.map((v,i)=>i%2 ? v : v+x);
  for (const pass of [0,1]) {
    const color = pass ? dark : white, half = pass ? bowl : bowl+.055;
    for (const { x, path } of outlines) {
      if (pass) poly(color,...shift(path,x));
      else {
        poly(color,...shift(path,x));
        line(color,.055,true,...shift(path,x));
      }
    }
    for (const bowlPath of three) line(color,half,false,...shift(pass ? bowlPath : extend(bowlPath,.055),1.02));
    for (const ring of [upper,lower]) line(color,half,true,...shift(ring,1.79));
  }

  sheet = new DataTexture(reduce(rgba,w,h),w/2,h/2);
  sheet.name = 'N3817Z · Fuselage and tail graphics';
  sheet.colorSpace = SRGBColorSpace;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 8;
  sheet.needsUpdate = true;
  return sheet;
}

/** Average each block of four, weighting colour by its ink so the edges carry no
 * halo. Empty areas keep the ground white, which is also what the mipmaps need. */
function reduce(source: Uint32Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w*h);
  for (let y=0,o=0;y<h;y+=2) for (let x=0;x<w;x+=2,o+=4) {
    let r = 0, g = 0, b = 0, n = 0;
    for (const at of [y*w+x,y*w+x+1,(y+1)*w+x,(y+1)*w+x+1]) {
      const v = source[at]!;
      if (v===0) continue;
      r += v & 255; g += (v>>>8) & 255; b += (v>>>16) & 255; n++;
    }
    out[o] = n ? r/n : 244;
    out[o+1] = n ? g/n : 245;
    out[o+2] = n ? b/n : 246;
    out[o+3] = 255*n/4;
  }
  return out;
}

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';

/**
 * Artwork redrawn from the pilot's four N3817Z views. Distances on the side of
 * the cabin run aft from x = 160 mm, and down from y = 40 mm. The tail graphic
 * has its own space below the long stripe. A single mipmapped sheet does the
 * edge filtering at flight distance. No source photograph travels with the app.
 */
let sheet: DataTexture | undefined;
export function cubMarkings(): DataTexture {
  if (sheet) return sheet;
  const w = 2048, h = 512;
  const pixels = new Uint8Array(w*h*4);
  const rgba = new Uint32Array(pixels.buffer);
  const white = 0xf5f6f7, dark = 0x1b1b22, slate = 0x52565e;
  const silver = 0xb9bdc2, mid = 0x898d95, coal = 0x2c2d35;
  let ox = 32, oy = 60, sx = 1, sy = 1;
  const poly = (color: number, ...path: number[]) => {
    const x: number[] = [], y: number[] = [];
    for (let i=0;i<path.length;i+=2) {
      x.push(2*(ox+sx*path[i]!));
      y.push(2*(oy+sy*path[i+1]!));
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
  poly(white,-32,-60,992,-60,992,196,-32,196);
  // Cool graphite mountains above a much lighter, angular lower panel.
  poly(silver,41,121,197,9,303,4,342,-14,353,-12,365,-17,375,-15,400,-25,418,-26,
    430,-32,442,-28,451,-31,478,-21,490,-23,510,-15,541,-14,562,-6,579,-10,592,-8,
    609,-15,623,-12,641,-19,654,-15,672,-16,682,-23,694,-17,700,-18,716,-5,754,4,
    814,24,824,41,612,67,281,103,123,135);
  poly(dark,286,16,329,-8,344,-17,355,-14,368,-20,374,-16,401,-28,418,-28,430,-35,442,-30,
    449,-33,459,-28,480,-24,490,-26,518,-15,527,-19,539,-16,549,-18,570,-7,589,-12,
    601,-10,611,-16,621,-13,640,-21,653,-17,670,-19,682,-26,697,-19,704,-20,718,-7,
    737,-3,750,5,761,10,733,2,712,-4,699,-16,683,-22,675,-15,655,-13,639,-17,624,-10,609,-11,
    579,-4,555,3,528,14,361,25);
  poly(0x44454e,342,-12,353,-9,372,-15,388,-17,402,-26,421,-26,430,-32,442,-27,450,-30,482,-20,
    489,-23,508,-13,528,-15,543,-14,570,-4,598,-7,615,-12,635,-16,644,-15,671,-16,
    685,-23,696,-15,692,17,620,43,389,32,326,10);
  poly(0x73767d,319,6,345,-13,359,-11,367,-17,388,0,403,-10,419,-3,437,-6,468,9,490,4,
    566,21,604,12,626,10,650,-15,675,-14,683,-21,704,-15,726,-2,753,7,812,24,
    752,37,626,58,429,39);
  poly(coal,385,-19,409,-26,420,-26,430,-32,443,-26,449,-30,473,-22,459,-22,483,-2,460,-9,
    472,2,427,-21,438,-9,415,-18,423,-10);
  poly(mid,271,65,327,14,404,26,450,50,485,60,654,38,725,32,632,58,460,79,414,74);
  poly(white,276,16,364,9,842,10,864,26,302,35);
  poly(dark,296,16,358,12,853,12,859,25,304,33);
  poly(0x45474d,277,87,336,43,312,69,377,40,327,74,345,56);
  poly(0xe0e1e3,83,124,183,67,284,46,182,115);
  poly(slate,86,127,158,64,261,15,354,0,311,30,279,47,290,36,208,91,251,51,157,107,186,81);
  // The long feathers sweep all the way to the start of the rear stripe.
  poly(coal,63,112,126,67,114,70,170,37,263,14,347,0,279,31,282,25,219,71,232,49,
    185,93,193,69,119,116,143,80);
  poly(dark,94,24,110,14,134,13,155,14,180,8,174,15,204,7,197,13,239,4,225,11,326,0,
    253,30,260,21,204,61,221,33,168,85,180,61,121,109,151,69,62,110,103,71);
  // Side and fin share the distinctive hooked beak, eye and notched feathers.
  function raven(fill: number) {
    poly(fill,0,30,3,25,9,21,19,16,26,15,28,11,35,8,45,3,53,1,63,0,75,1,86,4,99,11,
      85,8,92,14,97,21,83,15,86,20,86,24,79,21,73,29,72,25,67,35,62,44,57,49,51,40,
      43,36,40,33,25,30,39,29,31,25,22,25,13,28,7,31,3,34,13,32,25,27,34,28,
      28,31,16,34,6,35,3,34,2,31,5,28,10,25,22,21,16,21,8,24);
    poly(white,23,19,29,16,30,12,33,16,39,15,44,11,51,8,45,14,42,17,44,19,39,18,36,19,31,18);
    poly(fill,33,16,36,15,39,14,38,17,35,18);
    poly(white,29,20,38,19,46,21,36,21,32,22,41,26,45,30,38,26,31,24,24,24,15,27);
    poly(white,54,7,67,5,76,8,67,7,73,11,61,7);
    poly(white,59,9,65,11,70,15);
  }
  ox+=14; oy+=7; sx=1.64; sy=1.70;
  raven(dark);
  ox=780; oy=191; sx=2.36; sy=1.25;
  raven(dark);
  sheet = new DataTexture(pixels,w,h);
  sheet.name = 'N3817Z · Fuselage and tail graphics';
  sheet.colorSpace = SRGBColorSpace;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 4;
  sheet.needsUpdate = true;
  return sheet;
}

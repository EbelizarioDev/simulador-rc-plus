import type { DataTexture } from 'three';
import { letteringSheet, type Side } from './mustang-lettering';
import { atH, atS } from './otter-shape';

type Pair = readonly [number, number];
/** The front half of the maker's little aeroplane, as its outline runs from the nose to the right wing tip and back to the tail, one unit across. */
const PLANE: readonly Pair[] = [[0,.31],[.022,.28],[.035,.19],[.045,.115],[.16,.105],[.31,.075],[.42,.05],[.5,.02],[.49,-.01],[.36,-.035],[.2,-.055],[.05,-.075],[.03,-.09]];
const TAIL: readonly Pair[] = [[.018,-.215],[.022,-.265],[.10,-.275],[.155,-.295],[.15,-.32],[.08,-.335],[.02,-.34],[0,-.355]];

/** The round badge of the kit: an aeroplane in outline with the maker's letters across its wing. */
function emblem(side: Side, s: number, h: number, wide: number): void {
  const x = atS(s), y = atH(h), across = wide/1000, r = .0095*across;
  for (const half of [-1,1]) for (const line of [PLANE,TAIL]) for (let i = 1; i < line.length; i++) {
    const [a,b] = [line[i-1]!,line[i]!].map(([u,v]): Pair => [x+half*u*across,y+v*across]);
    side.mark(a!,b!,r,0);
  }
  for (const [letter,u] of [['D',-.155],['H',.155]] as const) {
    const at = x+side.reads*u*across;
    side.write(letter,at,y+.02*across,.27*across,{ face: 'slab', weight: .17, wide: .95 });
  }
  side.write('CANADA',x,y-.155*across,.062*across,{ weight: .17 });
}

/** The operator's name in a loose hand, off the photographs. Points a brush goes through, x-height .5. */
const NAME: readonly (readonly Pair[])[] = [
  [[0,.92],[.10,1],[.13,.75],[.12,.08]], [[.12,.08],[.40,.86]], [[.40,.86],[.38,.10]], [[.38,.10],[.62,.72],[.80,1.06]],
  [[.72,.50],[.66,.08],[.78,.10]], [[.77,.70],[.78,.73]],
  [[.90,.50],[.84,.04]], [[.87,.26],[1.02,.50],[1.08,.44],[1.04,.08],[1.12,.08]],
  [[1.42,.44],[1.30,.50],[1.18,.28],[1.22,.06],[1.34,.14],[1.44,.48],[1.42,.10],[1.50,.08]],
  [[1.62,.50],[1.57,.08],[1.68,.10]], [[1.68,.70],[1.69,.73]],
  [[1.80,.50],[1.75,.04]], [[1.78,.30],[1.88,.46],[1.98,.48]],
];
function name(side: Side, s: number, h: number, tall: number): void {
  const x = atS(s), y = atH(h), height = tall/1000;
  const place = ([u,v]: Pair): Pair => [x+side.reads*(u-1+.10*v)*height,y+(v-.5+.12*(u-1))*height];
  for (const line of NAME) for (let i = 1; i < line.length; i++) side.mark(place(line[i-1]!),place(line[i]!),.055*height,1);
}

let sheet: DataTexture | undefined;
/** What is lettered on either paint: red ink first, then yellow and black. */
export function otterMarks(): DataTexture {
  return sheet ??= letteringSheet('Twin Otter',(side) => {
    emblem(side,252,3,57);
    emblem(side,951,211,78);
    name(side,957,178,27);
    name(side,330,-8,24);
    const text = 14, x = atS(724), y = atH(62);
    side.write('PJ',x-side.reads*.0165,y,text/1000,{ ink: 2, weight: .2 });
    side.write('WIL',x+side.reads*.0185,y,text/1000,{ ink: 2, weight: .2 });
    side.mark([x-side.reads*.0035,y],[x+side.reads*.0015,y],.0014,2,true);
    side.write('CLOSED',atS(612),atH(33),.0024,{ ink: 3, weight: .2 });
    side.write('OPEN',atS(612),atH(21),.0024,{ ink: 3, weight: .2 });
  });
}

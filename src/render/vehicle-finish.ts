import { MeshStandardMaterial } from 'three';

// The detail layer is in local metres. The only unitless coordinates are the
// wheel radii, so all eight hub faces can use the same functions.
const design = /* glsl */ `
  varying vec3 carP;
  varying vec4 carTrim;
  const vec3 blackTrim = vec3(.004,.006,.009);
  const vec3 silverTrim = vec3(.56,.624,.666);
  const vec3 polished = vec3(.89,.914,.938);
  float cover(float d) {
    float w = max(.0002,.54*fwidth(d));
    return smoothstep(-w,w,d);
  }
  float band(float t, float width) { return cover(width-abs(t)); }
  float plate(vec2 p, vec2 size, float radius) {
    vec2 d = abs(p)-size+radius;
    return cover(radius-length(max(d,0.))-min(max(d.x,d.y),0.));
  }
  float line(vec2 p, vec2 a, vec2 b, float r) {
    vec2 d = b-a;
    return cover(r-length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)));
  }
  vec3 emblem(vec2 q, bool coupe) {
    if (coupe) {
      float badge = plate(q,vec2(.91,.83),.23);
      float offset = abs(q.x)-.38-.11*q.y;
      float letter = max(band(offset,.131)*cover(.72-abs(q.y)),
        band(q.y,.102)*cover(.446-abs(q.x)));
      return mix(silverTrim,blackTrim,badge*(1.-letter));
    }
    float r = length(q);
    q.x = abs(q.x);
    float mark = max(line(q,vec2(.032,.087),vec2(.361,.86),.079),
      line(q,vec2(.296,-.732),vec2(.779,.373),.079));
    mark = max(mark,line(q,vec2(0.,-.08),vec2(.296,-.732),.079));
    return mix(vec3(.012,.026,.045),polished,max(mark,cover(r-.811)));
  }

  // Fictional plates for the flying club. The last two digits give the year.
  float clubPlate(vec2 p, bool coupe) {
    vec2 uv = p*38.;
    float slot = floor(uv.x+2.5);
    vec2 q = vec2(fract(uv.x+.5)-.5, uv.y+.31);
    float edge = plate(q,vec2(.36,.88),.17)-plate(q,vec2(.20,.70),.055);
    float centre = band(q.y,.093)*band(q.x,.27);
    if (slot<0. || slot>4.) return 0.;
    if (slot<.5) {
      float bowl = edge*(1.-cover(q.x)*cover(-q.y));
      return max(max(bowl,centre),line(q,vec2(-.11,-.04),vec2(.31,-.83),.093));
    }
    if (slot<1.5) return edge*(1.-cover(q.x)*band(q.y,.49));
    if (slot<2.5) return centre;
    if (coupe) return max(centre,edge*(1.-cover(-q.x)*band(q.y+.38,.41)));
    if (slot<3.5) return max(band(q.x,.094)*band(q.y,.85),line(q,vec2(-.28,.55),vec2(0.,.79),.085));
    return max(centre,edge*(1.-cover(q.x)*band(q.y-.38,.41)));
  }

  void coachwork(inout vec3 paint, inout float polish, inout float metal) {
    bool coupe = carTrim.x < .5;
    int part = int(floor(carTrim.y+.5));
    float x = carP.x, y = carP.y, z = abs(carP.z), u = carTrim.z;
    float belt = carTrim.w;
    float width = coupe ? .8925 : .8495;
    float along = abs(x);
    vec3 body = coupe ? vec3(.0067,.0087,.0124) : vec3(.84,.855,.864);
    vec3 reflection = inverseTransformDirection(reflect(-normalize(vViewPosition),normalize(vNormal)),viewMatrix);
    float horizon = smoothstep(-.27,.16,reflection.y);
    float gleam = exp(-23.*abs(reflection.y-.049));
    if (coupe) body += vec3(.013,.019,.024)*(.48*horizon+gleam);
    paint = body;
    polish = coupe ? .217 : .28;
    metal = coupe ? .302 : .14;
    if (part==5) {
      paint = blackTrim;
      polish = .69;
      metal = .08;
    } else if (part==7) {
      paint = silverTrim;
      metal = .68;
      polish = .235;
    } else if (part==6) {
      if (x>0.) paint = mix(paint,polished,band(y-.978,.009));
    } else if (part==4) {
      float r = length(carP.xy);
      float a = r<.00001 ? 0. : atan(y,x);
      float rim = cover(.64-r)*cover(u);
      float count = coupe ? 5. : 7.;
      float radial = abs(fract(.5 + count*a/6.283185)-.5);
      float spokes = coupe ? cover(.168-.167*(r-.22)-radial)
        : cover(.057-abs(radial-.117));
      spokes = max(spokes,max(cover(.197-r),cover(r-.561)));
      float nuts = length(vec2((r-.133)*1.3,(fract(.5+5.*a/6.283185)-.5)*.15));
      vec3 hub = mix(vec3(.049,.052,.062),silverTrim,spokes);
      hub = mix(hub,blackTrim,cover(.025-nuts));
      hub = mix(hub,polished,band(r-.612,.021));
      if (r<.097) hub=emblem(carP.xy/.097,coupe);
      float shoulder = band(r-.761,.012) + band(r-.882,.009);
      paint = mix(vec3(.013,.015,.018)*(1.+.51*shoulder),hub,rim);
      polish = mix(.84,.34,rim);
      metal = .62*rim;
    } else if (part==1) {
      // Side panes, pillars, quarter glass, windscreen and heated backlight.
      float nose = coupe ? .29 : .307;
      float boot = coupe ? -.88 : -1.002;
      float front = x - (nose-.067*u*u);
      float rear = (boot+.046*u*u)-x;
      float pane = max(front,rear);
      float above = y-belt;
      float slopeA = (coupe ? .904 : .878) - x - above*(coupe ? 1.24 : 1.02);
      float slopeC = x+(coupe ? 1.338 : 1.236) - above*(coupe ? 1.01 : .618);
      float lateral = min(min(slopeA,slopeC),min((u-1.125)*.6,above-.069));
      float centre = min(min(pane,(.91-u)*.53),above-.063);
      float window = max(lateral,centre);
      float gasket = cover(window+.012);
      float bPost = abs(x+(coupe ? .485 : .041)-above*.132);
      float middle = cover((coupe ? .022 : .048)-bPost)*cover(u-1.);
      float glass = cover(window)*(1.-middle);
      vec3 sky = mix(vec3(.008,.019,.029),vec3(.044,.083,.109),smoothstep(.02,.48,above));
      sky += vec3(.057,.078,.107)*(.53*gleam+.46*horizon);
      sky += .019*band(x-.92*y+1.,.13);
      if (rear>.02 && centre>0.) sky *= .91+.09*cos(171.*y);
      paint = mix(paint,blackTrim,gasket);
      paint = mix(paint,sky,glass);
      paint = mix(paint,silverTrim,.79*cover(.003+window)*cover(.004-window)*cover(u-1.));
      polish = mix(polish,.139,glass);
      metal = mix(metal,.23,glass);
      if (coupe && u<.94) {
        float roof = plate(vec2(x+.165,z),vec2(.306,.497),.079);
        paint = mix(paint,vec3(.009,.023,.035),roof);
        polish = mix(polish,.142,roof);
      }
    } else if (part==0) {
      float side = cover(z-.77*width);
      float low = cover(y-.205);
      float seam = min(abs(x-.756-.08*(y-.62)),abs(x+(coupe?.50:.052)-.055*(y-.48)));
      if (!coupe) seam = min(seam,abs(x+1.071-.4*max(0.,.68-y)));
      float gap = side*cover(6.-u)*low*band(seam,.0049);
      float archX = x>0. ? (coupe?1.396:1.342) : (coupe?-1.274:-1.211);
      float tyre = coupe ? .316 : .304;
      float arch = length(vec2(x-archX, max(0.,y-tyre)))-tyre-.045;
      paint = mix(paint,blackTrim,cover(1.05-u)*cover(.036-arch));
      paint = mix(paint,blackTrim,clamp(gap+.61*band(y-.249,.008)*side+.22*band(y-belt+.134,.003)*side,0.,1.));
      paint *= 1.+side*(.16*band(arch-.021,.008)+.15*band(y-belt+.059,.006));
      float bonnet = cover(along-(x>0.?1.02:1.55))*band(z-.645+.11*(along-1.5),.005)*cover(y-belt);
      paint = mix(paint,blackTrim,.68*bonnet);
      float tail = cover(-x-(coupe ? 1.943 : 1.813)-.5*(.85-y))*band(y-belt+.141,coupe ? .103 : .091);
      float light = cover(x-(coupe ? 2.016 : 1.831)+.2*(y-.56))*band(y-belt+.088,.076);
      paint = mix(paint,vec3(.45,.005,.006),side*tail);
      paint = mix(paint,coupe ? vec3(.994,.24,.022) : silverTrim,side*light);
    } else {
      bool front = part==2;
      float grillY = coupe ? .603 : .657;
      if (front) {
        float arch = coupe ? .036 : .019;
        float bias = (z-.43)*(.144);
        float rim = plate(vec2(z,y-grillY),vec2(.392-.1*(grillY-y),coupe?.076:.10),arch);
        paint = mix(paint,blackTrim,rim);
        float accent = coupe ? band(y-.667,.009)
          : max(band(y-.708,.008),max(band(y-.650,.007),band(y-.592,.009)));
        paint = mix(paint,silverTrim,rim*accent);
        float glass = plate(vec2(z-.592,y-grillY-bias),vec2(.20+.26*(y-grillY),coupe?.076:.093),.027);
        float lens = min(length(vec2(z-.477, y-grillY)),length(vec2(z-.651,y-grillY-.027)));
        vec3 headlight = mix(vec3(.15,.18,.21),silverTrim,band(lens-.043,.019));
        headlight = mix(headlight,polished,band(y-grillY-bias+.046,.012));
        if (coupe) {
          headlight = mix(headlight,vec3(.99,.24,.022),cover(z-.707));
          glass = max(glass,cover(z-.708)*band(y-belt+.088,.076));
        }
        paint = mix(paint,headlight,glass);
        float intake = plate(vec2(z,y-.338),vec2((coupe?.46:.718)-.5*(y-.354),.079),.029);
        paint = mix(paint,blackTrim*(1.36+.48*cos(y*184.)),intake);
        if (!coupe) {
          paint = mix(paint,silverTrim,band(y-.262,.009)*cover(.724-z));
          paint = mix(paint,polished,cover(.038-length(vec2(z-.619,y-.342))));
        }
      } else {
        float row = coupe ? .785 : .801;
        float red = plate(vec2(z,y-row),vec2(.802,.106),.044);
        if (!coupe) red *= cover(z-.414-.355*(y-row));
        vec3 lamp = vec3(.61,.004,.006)*(.75+.21*cos((y-row)*157.));
        lamp = mix(lamp,vec3(.68,.76,.8),band(y-row+.033,.018)*cover(z-.45)*cover(.649-z));
        paint = mix(paint,lamp,red);
        paint = mix(paint,blackTrim,.72*band(y-.56,.009));
        paint = mix(paint,vec3(.47,.001,.002),plate(vec2(z-.68,y-.313),vec2(.095,.021),.014));
        if (!coupe) paint = mix(paint,silverTrim,band(y-.663,.008)*cover(.693-z));
      }
      vec2 p = vec2(carP.z,y-(front?.466:.533));
      float surround = plate(p,vec2(.184,.086),.012);
      float number = plate(p,vec2(.165,.067),.009);
      paint = mix(paint,blackTrim,surround);
      paint = mix(paint,vec3(.78,.808,.814),number);
      paint = mix(paint,vec3(.05,.13,.19),number*band(p.y-.047,.012));
      paint = mix(paint,blackTrim,number*clubPlate(vec2(front ? -p.x : p.x,p.y),coupe));
      vec2 badge = vec2(carP.z,y-(front?grillY:(coupe?.803:.798))) / (coupe?.053:.071);
      float mask = coupe ? plate(badge,vec2(1.06,.94),.27) : cover(1.-length(badge));
      paint = mix(paint,emblem(badge,coupe),mask);
      metal = max(metal,.57*mask);
    }
  }
`;

export function vehicleFinish(): MeshStandardMaterial {
  const finish = new MeshStandardMaterial();
  finish.name = 'Espejos, carrocería y cristales';
  finish.customProgramCacheKey = () => 'club-vehicles';
  finish.onBeforeCompile = shader => {
    shader.vertexShader = `
      attribute vec3 vehicleLocal;
      attribute vec4 vehicleTrim;
      varying vec3 carP;
      varying vec4 carTrim;
    ` + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n carP=vehicleLocal;carTrim=vehicleTrim;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', design + '\nvoid main() {')
      .replace('#include <color_fragment>', `
        vec3 carPaint;
        float carPolish, carMetal;
        coachwork(carPaint,carPolish,carMetal);
        diffuseColor.rgb = carPaint;
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = carPolish;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = carMetal;');
  };
  return finish;
}

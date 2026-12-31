// GLSL of the fireworks, the counting flakes and the sparkler. Light is linear; fire is added to the scene before the glass.
import { SCREEN, CAM, NOISE } from './shaders';

const OPEN = SCREEN + `
uniform sampler2D uSky; uniform float uOpen;   // 1: behind the trees, 0: in front of everything
float open(){ vec2 t = tanAt(cssPx()); return mix(1., texture(uSky, clamp(vec2(t.x/.62 + 1., 1. - t.y/.62)*.5, .002, .998)).r, uOpen); }
`;
const AIR = `
uniform vec4 uProj, uAt, uMove, uLook, uKind;  // at: x y radius age; move: drag, fall, life, tail; look: width, heat, px, pieces; kind: crackles, letters one by one, seed, held
uniform vec3 uA, uB;
layout(location=0) in vec4 aDir; layout(location=1) in float aMid;
float own(float n){ return fract(sin(n*91.7 + uKind.z*13.1)*43758.5453); }
float born(){ return uAt.w - uKind.y*(aMid*.5 + .5) ; }
float lasts(){ return uMove.z*(uKind.w > .5 ? .80 + .2*own(aDir.w) : .58 + .42*own(aDir.w)); }
vec2 fly(float t){
  t = max(t, 0.);
  float go = 1. - exp(-uMove.x*t);
  vec2 p = vec2(aMid, 0.)*uAt.z + (aDir.xy - vec2(aMid, 0.))*uAt.z*go*(1. + .14*aDir.z)*(uKind.w > .5 ? 1. : .92 + .16*own(aDir.w + 3.));
  p.y -= uMove.y*(t - go/uMove.x);
  if (uKind.w > .5) p += (vec2(own(aDir.w + 5.), own(aDir.w + 9.)) - .5)*uAt.z*.05*smoothstep(uMove.z*.45, uMove.z, t)*vec2(1.,2.);
  return uAt.xy + p;
}
vec3 fire(float t, float life){
  float x = clamp(t/life, 0., 1.);
  vec3 c = mix(uA, uB, smoothstep(.22, .62, x));
  c = mix(vec3(1.5,1.35,1.15), c, smoothstep(.0, .16, t));       // white hot at first
  c = mix(c, c*vec3(1.,.42,.16), smoothstep(.68, 1., x));         // embers at last
  float f = uKind.w > .5 ? (1. - smoothstep(.62, 1., x))*(.82 + .3*sin(t*9. + aDir.w*60.)) : pow(1. - x, 1.35);
  if (uKind.x > .5) {                                             // every spark ends in a little salvo of its own
    float on = step(.40, x), beat = own(floor(t*15.) + aDir.w*57.);
    f = mix(f, step(.70, beat)*3.4*(1. - x), on); c = mix(c, vec3(1.25,1.05,.72), on);
  }
  return c*f*uLook.y*mix(.05, 1., smoothstep(-.02, .32, t));   // crowded together at first: dimmer each, or it would be one white ball
}
`;
const OUT = `vec4 put(vec2 t){ return vec4(uProj.x*t.x + uProj.y, uProj.z*t.y + uProj.w, .9990, 1.); }
`;

export const BURST_VS = AIR + OUT + `
out vec3 vC; out float vS;
void main(){
  float seg = float(gl_VertexID >> 1)/uLook.w, side = float(gl_VertexID & 1)*2. - 1.;
  float now = born(), life = lasts(), t = now - seg*min(uMove.w, now*.8);
  vec2 p = fly(t), d = fly(t + .02) - p;
  float drip = uKind.y > 0. ? uAt.z*.16*own(aDir.w + 2.)*own(aDir.w + 2.)*smoothstep(.3, 1.4, now) : 0.;     // letters rain gold
  if (drip > 0.) { p.y -= drip*seg; d = vec2(0., 1.); }
  float l = length(d); vec2 n = l > 1e-7 ? vec2(-d.y, d.x)/l : vec2(0.,1.);
  float w = uLook.x*(1. - .72*seg);
  gl_Position = now > 0. && now < life ? put(p + n*side*max(w, .8)/uLook.z) : vec4(2.,2.,2.,1.);
  vC = fire(now, life)*pow(1. - seg, 1.5)*min(1., w/.8)*(aDir.z < 0. ? .72 : 1.); vS = side;
}`;
export const BURST_FS = OPEN + `
in vec3 vC; in float vS; out vec4 o;
void main(){ o = vec4(ENC(vC*(1. - vS*vS*.75)*open()), 1.); }`;

export const HEAD_VS = AIR + OUT + `
out vec3 vC; out float vSharp;
void main(){
  float now = born(), life = lasts();
  gl_Position = now > 0. && now < life ? put(fly(now)) : vec4(2.,2.,2.,1.);
  float near = 1. + .35*aDir.z;
  gl_PointSize = max(3., uLook.x*(uKind.y > 0. ? 2.2 + 4.2*own(aDir.w + 4.)*own(aDir.w + 4.) : uKind.w > .5 ? 4.2 : 4.6)*near*(1. + .5*exp(-now*7.)));
  vC = fire(now, life)*(uKind.w > .5 ? .95 : .8); vSharp = 1.;
}`;
export const HEAD_FS = OPEN + `
in vec3 vC; in float vSharp; out vec4 o;
void main(){ vec2 q = gl_PointCoord*2. - 1.; float r2 = dot(q,q); if (r2 > 1.) discard; o = vec4(ENC(vC*(exp(-r2*9.) + .10*(1. - r2)*(1. - r2))*open()), 1.); }`;

// a rocket on its way up: grains born along the path, sinking and dying behind it
export const ROCKET_VS = `
uniform vec4 uProj, uPath, uTime; uniform vec3 uCol; uniform float uWide, uUnit;  // path: from, to; time: since launch, flight, seed, px
out vec3 vC; out float vSharp;
float h(float n){ return fract(sin(n*78.233 + uTime.z)*43758.5453); }
` + OUT + `
vec2 way(float u){ float e = 1. - (1. - u)*(1. - u); vec2 d = uPath.zw - uPath.xy; vec2 p = uPath.xy + vec2(d.x*(u*.35 + e*.65), d.y*e); p.x += sin(u*21. + uTime.z*5.)*.0035*uUnit*10.*u*(1. - u); return p; }
void main(){
  float i = float(gl_VertexID), now = uTime.x, life = .22 + .34*h(i);
  float back = i < 1. ? 0. : h(i + 7.)*min(now, .56), birth = now - back, u = birth/uTime.y;
  float a = i < 1. ? step(now, uTime.y) : max(0., 1. - back/life)*step(u, 1.);
  vec2 p = way(clamp(u, 0., 1.));
  p += (vec2(h(i + 1.), h(i + 2.)) - .5)*uUnit*.16*back + vec2(0., -uUnit*.35*back*back);
  gl_Position = a > .01 && u >= 0. ? put(p) : vec4(2.,2.,2.,1.);
  gl_PointSize = (i < 1. ? 7.5 : 1.3 + 2.2*h(i + 4.)*(1. - back))*uWide;
  vC = uCol*(i < 1. ? 1.4 : .75)*a*smoothstep(1.02, .82, now/uTime.y*step(i, .5)); vSharp = 1.;
}`;

export const SMOKE_VS = `
uniform vec4 uProj, uAt; out vec2 vQ; out vec2 vT;
` + OUT + `
void main(){ vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.; vT = uAt.xy + vQ*uAt.z*1.25; gl_Position = put(vT); }`;
export const SMOKE_FS = OPEN + NOISE + `
uniform vec4 uAt; uniform float uAlpha; uniform vec2 uLampAt[4]; uniform vec3 uLampCol[4];
in vec2 vQ; in vec2 vT; out vec4 o;
void main(){
  float r = length(vQ); if (r > 1.) discard;
  float n = vnoise(vQ*2.3 + uAt.w)*.6 + vnoise(vQ*5.1 - uAt.w)*.4;
  float a = smoothstep(1., .25, r)*smoothstep(.28, .85, n)*uAlpha*open();
  vec3 e = vec3(.020,.028,.052);
  for (int i = 0; i < 4; i++) { vec2 d = vT - uLampAt[i]; e += uLampCol[i]*.30/(1. + dot(d,d)*160.); }
  o = vec4(ENC(e), a);
}`;

// the counting flakes: one figure turns into the next; at zero they leave through the glass
export const COUNT_VS = CAM + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform vec4 uGo;    // turn into the next figure 0..1, seconds since midnight (<0: before), clock, px
uniform vec2 uFade;  // strength, looseness
out vec3 vC;
void main(){
  float w = aB.w, m = clamp(uGo.x*1.5 - w*.5, 0., 1.); m = m*m*(3. - 2.*m);
  vec3 a = aA.xyz, b = aB.xyz;
  float loose = max(sin(m*3.1416), uFade.y);
  vec3 p = mix(a, b, m);
  p += vec3(sin(w*40. + uGo.z*2.1), cos(w*57. + uGo.z*1.7), sin(w*71. + uGo.z*1.3))*(.004 + .13*loose);
  float s = loose*.9*(w - .3); p.xz = mat2(cos(s), -sin(s), sin(s), cos(s))*p.xz;
  vec3 at = p + vec3(0., .10, .30);
  float heat = .75 + .9*sin(m*3.1416) + .12*sin(uGo.z*7. + w*80.);
  float size = .0068 + .0085*fract(w*17.3)*fract(w*17.3);
  if (uGo.y >= 0.) {
    float t = uGo.y, go = 1. - exp(-2.7*t);
    vec3 d = normalize(vec3(p.xy*2.2, .35*(fract(w*31.) - .5)) + vec3(fract(w*13.) - .5, fract(w*23.) - .4, 0.)*1.5);
    at += d*(1.1 + 2.1*fract(w*47.))*go; at.y -= .55*(t - go/2.7);
    heat = 1.9*exp(-t*1.5)*pow(max(0., 1. - t/(1.0 + 1.1*fract(w*9.))), 1.2);
  }
  vec4 c = project(at); gl_Position = heat > .01 ? c : vec4(2.,2.,2.,1.);
  gl_PointSize = max(2.2, size*uGo.w/c.w*2.);
  vC = mix(vec3(3.4,1.75,.52), vec3(3.8,2.8,1.6), fract(w*5.7)*.6)*heat*uFade.x;
}`;
export const COUNT_FS = `
in vec3 vC; out vec4 o;
void main(){ vec2 q = gl_PointCoord*2. - 1.; float r2 = dot(q,q); if (r2 > 1.) discard; o = vec4(ENC(vC*(exp(-r2*7.) + .06*(1. - r2))), 1.); }`;

// sparks of a sparkler, in css px over the finished picture (size < 0: the glow at its tip)
export const EMBER_VS = `
layout(location=0) in vec4 aAt; layout(location=1) in vec2 aLife; uniform vec3 uView;
out vec2 vQ; out vec3 vC; out float vTip;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.;
  vec2 p; vTip = aLife.y < 0. ? 1. : 0.; vQ = c;
  if (vTip > .5) { p = aAt.xy - c*aLife.y; vC = vec3(1.,.74,.36)*aLife.x; }
  else {
    float l = length(aAt.zw); vec2 d = l > 1. ? aAt.zw/l : vec2(1.,0.), n = vec2(-d.y, d.x);
    float len = clamp(l*.030, 1., 9.), w = .55 + .5*aLife.y;
    p = aAt.xy + d*(c.x*len*.5) + n*c.y*w;
    vC = mix(vec3(1.,.52,.16), vec3(1.,.93,.74), smoothstep(.05,.3,aLife.x))*smoothstep(0.,.14,aLife.x);
  }
  gl_Position = vec4(p.x/uView.x*2. - 1., 1. - p.y/uView.y*2., 0., 1.);
}`;
export const EMBER_FS = `
in vec2 vQ; in vec3 vC; in float vTip; out vec4 o;
void main(){
  if (vTip > .5) { float r = length(vQ); if (r > 1.) discard; o = vec4(vC*(exp(-r*r*26.)*1.1 + exp(-r*4.2)*.30*(1. - r)), 1.); }
  else o = vec4(vC*(1. - vQ.y*vQ.y*.6)*(.35 + .65*(vQ.x*.5 + .5)), 1.);
}`;

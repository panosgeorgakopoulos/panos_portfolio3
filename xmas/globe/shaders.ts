// All GLSL. Everything is computed in linear light; the only filmic step is at the end of FINAL.

/** `enc` is the fallback for GPUs that cannot render to half float: square-root storage in RGBA8. */
export const head = (hdr: boolean) => `#version 300 es
precision highp float;
precision highp int;
#define ENC(c) ${hdr ? '(c)' : 'sqrt(max(c,0.)*.25)'}
#define DEC(c) ${hdr ? '(c)' : '((c)*(c)*4.)'}
`;

// camera of the plates: eye (0,.55,7.2) looking at (0,-.12,0)
export const CAM = `
const vec3 EYE = vec3(0.,.55,7.2), FWD = vec3(0.,-.09260,-.99570), UP = vec3(0.,.99570,-.09260);
const float ZN = 3., ZF = 12.;
uniform vec4 uProj;
vec3 toView(vec3 p){ vec3 q = p - EYE; return vec3(q.x, dot(q,UP), dot(q,FWD)); }
vec4 project(vec3 p){ vec3 v = toView(p);
  return vec4(uProj.x*v.x + uProj.y*v.z, uProj.z*v.y + uProj.w*v.z, v.z*(ZF+ZN)/(ZF-ZN) - 2.*ZF*ZN/(ZF-ZN), v.z); }
`;

// light on the live things (name, figure, drifts, flakes), matched to the plates
const LIGHT = `
uniform vec3 uMoonDir, uMoon, uAmb;
uniform vec3 uTreePos, uTreeCol, uWinPos[6], uWinCol[6], uNameCol;
vec3 lamp(vec3 p, vec3 n, vec3 at, vec3 c, float wrap){
  vec3 d = at - p; float r2 = dot(d,d);
  return c * max(0., (dot(n, d*inversesqrt(r2)) + wrap)/(1.+wrap)) / (1. + 9.*r2);
}
vec3 practicals(vec3 p, vec3 n, float wrap){
  vec3 e = lamp(p,n,uTreePos,uTreeCol,wrap);
  for (int i=0;i<6;i++) e += lamp(p,n,uWinPos[i],uWinCol[i],wrap);
  return e;
}
vec3 irradiance(vec3 p, vec3 n, float wrap){
  return uAmb*(.75+.25*n.y) + uMoon*max(0.,(dot(n,uMoonDir)+wrap)/(1.+wrap)) + practicals(p,n,wrap);
}
`;

export const NOISE = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
`;

export const FULL_VS = `
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv = p; gl_Position = vec4(p*2.-1.,0.,1.); }`;

// screen px (css) <-> view tangents
export const SCREEN = `
uniform vec2 uRes;       // buffer size
uniform vec4 uGlobe;     // cx, cy, r (css px), buffer px per css px
uniform vec3 uCentre;    // tan x, tan y, tan radius of the sphere
vec2 cssPx(){ return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y)/uGlobe.w; }
vec2 tanAt(vec2 s){ vec2 q = (s - uGlobe.xy)*uCentre.z/uGlobe.z; return uCentre.xy + vec2(q.x, -q.y); }
`;

// The plates, lit
export const COMPOSITE = SCREEN + NOISE + `
uniform sampler2D uCM, uWM, uCT, uWT, uCA, uCB, uWW, uCN, uWN, uD;
uniform vec3 uSM, uSMw, uST, uSTw, uSW[6], uSWw, uSN, uSNw;  // plate scale * intensity
uniform vec2 uH;          // half sizes: core, wide
uniform vec3 uDepth;      // near, far, 1 if the plate stores euclidean distance
uniform vec2 uFront;      // world height the tree's light has run down to, strength of the warm pulse there
uniform sampler2D uNorm, uSky;                     // which way each surface faces; where the sky is open
uniform float uFire; uniform vec2 uLampAt[4]; uniform vec3 uLampCol[4];   // fireworks: view angle and light
uniform float uDawn;      // how far the moon has come out, 0..1
out vec4 o;
const float ZN = 3., ZF = 12.;
vec2 puv(vec2 t, float h){ return vec2(t.x/h + 1., 1. - t.y/h)*.5; }
void main(){
  vec2 t = tanAt(cssPx());
  vec2 cu = puv(t, uH.x), wu = puv(t, uH.y);
  float edge = max(abs(t.x), abs(t.y))/uH.x;
  float core = 1. - smoothstep(.93, .995, edge);
  vec3 col = vec3(0.);
  if (core < 1.) {
    vec2 w = clamp(wu, .002, .998);
    col = textureLod(uWM,w,0.).rgb*uSMw*uDawn + textureLod(uWT,w,0.).rgb*uSTw + textureLod(uWW,w,0.).rgb*uSWw + textureLod(uWN,w,0.).rgb*uSNw;
  }
  float depth = 1., high = 0., foot = 0.;                             // foot: the plinth, for the warm light to leave out
  if (core > 0.) {
    vec3 a = textureLod(uCA,cu,0.).rgb, b = textureLod(uCB,cu,0.).rgb;
    ivec2 ds = textureSize(uD,0);
    vec2 d2 = texelFetch(uD, clamp(ivec2(cu*vec2(ds)), ivec2(0), ds-1), 0).rg;
    float k = (d2.x*65280. + d2.y*255.)/65535.;
    float dist = mix(uDepth.x, uDepth.y, k);
    float yw = .55 + dist*(t.y*.99570 - .09260);
    float run = smoothstep(uFront.x - .07, uFront.x + .07, yw);
    float pulse = exp(-pow(abs((yw - uFront.x)/.085), 2.))*uFront.y;
    vec3 tree = textureLod(uCT,cu,0.).rgb*uST;
    vec3 c = textureLod(uCM,cu,0.).rgb*uSM*uDawn + tree*(run + pulse*1.8) + tree.r*pulse*vec3(.5,.2,.04) + textureLod(uCN,cu,0.).rgb*uSN
      + a.r*uSW[0] + a.g*uSW[1] + a.b*uSW[2] + b.r*uSW[3] + b.g*uSW[4] + b.b*uSW[5];
    col = mix(col, c, core);
    if (k < .9988 && edge < .999) {
      float d = dist;
      if (uDepth.z > .5) d *= inversesqrt(1. + dot(t,t));
      high = smoothstep(-1.16, -1.04, yw);                          // the globe and its foot, not the ground
      foot = smoothstep(-1.19, -1.15, yw)*(1. - smoothstep(-.72, -.66, yw));
      depth = clamp(((ZF+ZN)/(ZF-ZN) - 2.*ZF*ZN/((ZF-ZN)*d))*.5 + .5, 0., 1.);
    }
  }
  if (uFire > 0.) {
    float open = depth < 1. ? 0. : textureLod(uSky, clamp(wu, .002, .998), 0.).r;
    // what the moon shows of a surface stands in for its colour
    vec3 seen = mix(textureLod(uWM, clamp(wu, .002, .998), 0.).rgb*uSMw, textureLod(uCM, clamp(cu, .002, .998), 0.).rgb*uSM, core);
    vec3 alb = min(pow(max(seen, 0.)/vec3(.20,.27,.44), vec3(.62)), 1.15);
    vec3 n = vec3(0.,1.,0.);
    if (depth < 1.) n = normalize(mix(n, textureLod(uNorm, cu, 0.).rgb*2. - 1., max(high, smoothstep(.96, .70, edge)) + .0001));
    vec3 e = vec3(0.), air = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec2 d = uLampAt[i] - t;
      vec3 L = normalize(vec3(d.x*6., .50 + max(0., d.y)*2.4, .20));
      e += uLampCol[i]*max(0., (dot(n, L) + .22)/1.22)/(1. + d.x*d.x*14.);
      air += uLampCol[i]*(exp(-dot(d,d)*70.)*.030 + exp(-dot(d,d)*9.)*.010);
    }
    col += alb*e*mix(.26, .46, high)*(1. - open) + air*open;
  }
  gl_FragDepth = depth;
  o = vec4(ENC(col), 1. - foot);
}`;

// --- the name: lanterns of packed snow and ice --------------------------------------------------
export const NAME_VS = CAM + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUv;
layout(location=3) in vec3 aInfo;   // letter, part, height in the letter
uniform vec4 uLetter[40];           // presence, glow
out vec3 vP, vN; out vec2 vUv; flat out float vPart; out vec2 vL; out float vH;
void main(){
  vec4 L = uLetter[int(aInfo.x)];
  vP = aPos; vN = aNorm; vUv = aUv; vPart = aInfo.y; vH = aInfo.z; vL = L.xy;
  gl_Position = L.x > .001 ? project(aPos) : vec4(2.,2.,2.,1.);
}`;

export const NAME_FS = LIGHT + NOISE + `
uniform sampler2D uAtlas;           // R: letter distance, G: snow cap distance (.5 on the edge)
uniform float uSpread;              // texels covered by 0..1
in vec3 vP, vN; in vec2 vUv; flat in float vPart; in vec2 vL; in float vH;
out vec4 o;
void main(){
  bool cap = vPart > 1.5, front = mod(vPart, 2.) < .5;
  vec3 n = normalize(vN);
  float alpha = vL.x, dist = 9., under = 0.;
  if (front) {
    vec2 ts = 1./vec2(textureSize(uAtlas,0));
    vec4 s = texture(uAtlas, vUv);
    float sd = ((cap ? s.g : s.r) - .5)*uSpread;
    float w = max(fwidth(sd), .7);
    alpha *= clamp(sd/w + .5, 0., 1.);
    if (alpha < .004) discard;
    vec4 a = texture(uAtlas, vUv+vec2(ts.x*3.,0.)) - texture(uAtlas, vUv-vec2(ts.x*3.,0.));
    vec4 b = texture(uAtlas, vUv+vec2(0.,ts.y*3.)) - texture(uAtlas, vUv-vec2(0.,ts.y*3.));
    vec2 g = vec2(cap ? a.g : a.r, cap ? b.g : b.r);
    g = dot(g,g) > 1e-8 ? normalize(g) : vec2(0.);
    float t = clamp(1. - sd/(cap ? 10. : 11.), 0., 1.);
    n = normalize(vec3(vec2(-g.x, g.y)*t*.92, sqrt(max(.1, 1. - t*t*.85))));
    dist = sd;
    if (!cap) under = smoothstep(.40, .56, texture(uAtlas, vUv - vec2(0., ts.y*7.)).g);
  }
  float glow = clamp(vL.y, 0., 1.05);
  // the finest crystals catch a light here and there; otherwise the snow is smooth
  float spark = step(.992, hash(floor(vP.xy*520.)));
  vec3 col;
  if (cap) {
    vec3 cold = vec3(.80,.85,.94)*irradiance(vP, n, .55)*1.15;
    vec3 lit = mix(vec3(.22,.31,.58), vec3(.55,.70,1.02), clamp(n.y*.55 + .58, 0., 1.));
    col = mix(cold, lit, min(glow, 1.));
    col += spark*col*.6;
  } else {
    vec3 cold = vec3(.70,.78,.92)*irradiance(vP, n, .45);             // unlit: packed snow
    float h = clamp(vH, 0., 1.);
    vec3 warm;
    if (front) {
      float core = smoothstep(0., 9., dist);
      warm = mix(vec3(.84,.52,.34), vec3(1.30,1.02,.72), core);
      warm = mix(warm, vec3(1.02,.70,.47), smoothstep(.45, 0., h)*.5);
      warm *= .92 + .13*clamp(dot(n.xy, vec2(-.5,.87))*1.5 + .5, 0., 1.);
      warm *= 1. - under*vec3(.16,.24,.30);
      warm += spark*.35;
    } else {
      float up = clamp(n.y*.6 + .45, 0., 1.);
      warm = mix(vec3(.17,.072,.045), vec3(.62,.34,.21), up);
    }
    col = mix(cold*(front ? 1. : .5), warm, glow);
  }
  o = vec4(ENC(col), alpha);
}`;

// the name layer, rendered with multisampling, laid over the scene
export const BLIT_FS = `
uniform sampler2D uTex; in vec2 vUv; out vec4 o;
void main(){ vec4 c = texture(uTex, vUv); if (c.a < .003) discard; o = c; }`;

// snow mounds and ledges built live: soft edged, lit like the plates
export const DRIFT_VS = CAM + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in float aA;
out vec3 vP, vN; out float vA;
void main(){ vP = aPos; vN = aNorm; vA = aA; gl_Position = project(aPos); }`;

export const DRIFT_FS = LIGHT + NOISE + `
uniform float uShow, uNameGlow;
in vec3 vP, vN; in float vA; out vec4 o;
void main(){
  float a = vA*uShow;
  vec3 col;
  if (dot(vN,vN) < .01) { o = vec4(0.,0.,0., a); return; }   // contact shadow
  vec3 n = normalize(vN + vec3(vnoise(vP.xz*55.)-.5, 0., vnoise(vP.xz*55.+31.)-.5)*.45);
  col = vec3(.78,.82,.90)*(irradiance(vP, n, .5)*(length(vN) > 1.5 ? .5 : 1.) + vec3(1.,.46,.13)*uNameGlow*(length(vN) > 1.5 ? .03 : .14));
  col += step(.99, hash(floor(vP.xz*300.)))*col*1.5;
  o = vec4(ENC(col), a);
}`;

// --- figure -----------------------------------------------------------------------------------
/** columns and rows of the arm's mesh: it bends softly, like a sleeve */
export const ARM_GRID = [6, 28] as const;
export const SPRITE_VS = CAM + `
uniform vec3 uAt;            // centre
uniform vec4 uQuad;          // width, height, pivot x, pivot y (fractions from top left)
uniform vec3 uBend;          // shoulder, elbow, wrist
uniform ivec2 uGrid;         // cells
out vec2 vUv; out vec3 vP;
// along the arm, in picture heights below the shoulder: elbow and wrist
float turn(float s){ return uBend.x + uBend.y*smoothstep(.07,.21,s) + uBend.z*smoothstep(.215,.275,s); }
void main(){
  int cell = gl_VertexID/6, k6 = gl_VertexID%6;
  ivec2 corner = ivec2(k6==1||k6==3||k6==4 ? 1 : 0, k6==2||k6==4||k6==5 ? 1 : 0);
  vec2 c = vec2(ivec2(cell%uGrid.x, cell/uGrid.x) + corner)/vec2(uGrid);
  vec2 local = vec2((c.x - uQuad.z)*uQuad.x, (uQuad.w - c.y)*uQuad.y);
  if (uGrid.y > 1) {
    vec2 ax = vec2(.29,-.957), pr = vec2(.957,.29);
    float s = dot(local, ax), d = dot(local, pr), h = max(s,0.)/20.;
    vec2 q = vec2(0.);
    for (int i=0;i<20;i++){ float a = turn((float(i)+.5)*h/uQuad.y); q += vec2(ax.x*cos(a)-ax.y*sin(a), ax.x*sin(a)+ax.y*cos(a))*h; }
    float a = turn(max(s,0.)/uQuad.y); mat2 m = mat2(cos(a),sin(a),-sin(a),cos(a));
    local = q + m*(pr*d + ax*min(s,0.));
  }
  local += vec2((uQuad.z - .5)*uQuad.x, (.5 - uQuad.w)*uQuad.y);
  vP = uAt + vec3(local, 0.); vUv = c;
  gl_Position = project(vP);
}`;

export const FIGURE_FS = LIGHT + `
uniform sampler2D uTex; uniform float uShow; uniform vec3 uKey;
in vec2 vUv; in vec3 vP; out vec4 o;
void main(){
  vec4 t = texture(uTex, vUv, -.4);
  if (t.a < .02) discard;
  vec3 alb = t.rgb / t.a;      // the texture is premultiplied
  // the photograph carries its own modelling: night on him, the tree's warmth from the left, moon from behind
  float side = texture(uTex, vUv + vec2(.014,-.006)).a, left = texture(uTex, vUv - vec2(.014,.006)).a;
  vec3 n = normalize(vec3((vUv.x-.5)*.9, .1, 1.));
  vec3 e = uAmb*1.6 + uMoon*.35 + practicals(vP, n, .8)*.5 + uKey*mix(1.15, .8, smoothstep(.2,.85,vUv.x));
  e *= mix(.55, 1., smoothstep(.85,.45,vUv.y));        // the drift's edge shades him
  vec3 col = alb*e;
  col += uMoon*.35*clamp(1.-side,0.,1.);
  col += uKey*.22*clamp(1.-left,0.,1.);
  o = vec4(ENC(col), t.a*uShow);
}`;

// --- the crystal: flakes near the glass, and the star -------------------------------------------
export const FLAKE_VS = CAM + `
uniform vec3 uAt; uniform vec3 uShape;   // size, turn, tilt
out vec2 vUv; out vec3 vP;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.;
  float s = sin(uShape.y), k = cos(uShape.y);
  vec2 q = mat2(k,s,-s,k)*c*uShape.x;
  vec3 p = uAt + vec3(q.x*cos(uShape.z), q.y, q.x*sin(uShape.z));
  vUv = c*.5+.5; vP = p; gl_Position = project(p);
}`;

export const FLAKE_FS = `
uniform sampler2D uTex;      // R coverage, G relief
uniform vec3 uColor; uniform float uAlpha, uBlur, uGlow;
in vec2 vUv; in vec3 vP; out vec4 o;
void main(){
  vec2 s = textureLod(uTex, vUv, uBlur).rg;
  vec2 g = vec2(textureLod(uTex, vUv+vec2(.006,0.), uBlur).g - textureLod(uTex, vUv-vec2(.006,0.), uBlur).g,
                textureLod(uTex, vUv+vec2(0.,.006), uBlur).g - textureLod(uTex, vUv-vec2(0.,.006), uBlur).g);
  float facet = clamp(.55 + dot(g, vec2(-2.2,-2.8)), .12, 1.4);
  float rim = s.r*(1.-s.r)*4.;
  float a = s.r*(mix(.52,.95,facet*.6) + rim*.3)*uAlpha;
  vec3 col = uColor*(facet + rim*.35 + uGlow*(.8+s.g));
  o = vec4(ENC(col), a);
}`;

// soft radial light; rays > 0 adds the six faint rays of an ice star
export const GLOW_FS = `
uniform vec3 uColor; uniform float uAlpha, uRays;
in vec2 vUv; in vec3 vP; out vec4 o;
void main(){
  vec2 p = vUv*2.-1.; float r = length(p); if (r > 1.) discard;
  float g = exp(-r*r*14.)*.8 + exp(-r*5.)*.2*(1.-r);
  float a = atan(p.y,p.x);
  g += uRays*pow(abs(cos(a*3.)), 90.)*exp(-r*4.)*(1.-r)*.55;
  o = vec4(ENC(uColor*g*uAlpha), 1.);
}`;

// tree bulbs and chimney smoke
export const POINT_VS = CAM + `
layout(location=0) in vec4 aPos;    // xyz, phase
layout(location=1) in vec4 aCol;    // rgb, size (world)
uniform float uT, uMode, uPx;       // mode 0: bulbs, 1: smoke
uniform vec2 uFront;
out vec4 vC; out float vSoft;
void main(){
  vec3 p = aPos.xyz; float size = aCol.w, a = 1.;
  if (uMode > .5) {
    float k = fract(uT*.085 + aPos.w);
    p += vec3(sin(uT*.5 + aPos.w*17.)*.025*k + .09*k*k, k*.26, cos(uT*.4+aPos.w*9.)*.02*k);
    size *= .35 + 1.6*k; a = smoothstep(0.,.18,k)*(1.-k)*.34;
  } else {
    float tw = sin(uT*(1.3+fract(aPos.w*7.7)*1.7) + aPos.w*40.);
    a = .55 + .45*tw*tw*sign(tw);
    float pulse = exp(-pow(abs((p.y - uFront.x)/.08), 2.))*uFront.y;
    a = a*smoothstep(uFront.x - .03, uFront.x + .03, p.y) + pulse*1.6; size *= 1. + pulse*.9;
  }
  vec4 c = project(p);
  gl_Position = c; gl_PointSize = size*uPx/c.w;
  vC = vec4(aCol.rgb, a); vSoft = uMode;
}`;

export const POINT_FS = `
uniform float uAlpha; uniform vec3 uTint;
in vec4 vC; in float vSoft; out vec4 o;
void main(){
  vec2 p = gl_PointCoord*2.-1.; float r2 = dot(p,p); if (r2 > 1.) discard;
  if (vSoft > .5) { float f = (1.-r2); o = vec4(ENC(uTint), f*f*vC.a*uAlpha); }
  else o = vec4(ENC(vC.rgb*(exp(-r2*16.) + exp(-r2*3.5)*.16*(1.-r2))*vC.a*uAlpha), 1.);
}`;

// --- the blizzard in the liquid ----------------------------------------------------------------
export const SIM_VS = `
layout(location=0) in vec4 aPos;   // xyz, seed
layout(location=1) in vec4 aVel;   // xyz, seconds at rest (0: afloat)
uniform float uDt, uT, uE, uKick, uAmbient, uGround;
uniform vec3 uOmega;
out vec4 vPos, vVel;
float h(float n){ return fract(sin(n)*43758.5453); }
vec3 curl(vec3 p, float t){   // each component ignores its own axis: free of divergence
  return vec3(sin(p.y*3.1+t*.9)+cos(p.z*2.6-t*.7), sin(p.z*2.9+t*1.1)+cos(p.x*3.3+t*.5), sin(p.x*2.7-t*.8)+cos(p.y*2.3+t*1.2));
}
void main(){
  vec3 p = aPos.xyz, v = aVel.xyz; float seed = aPos.w, rest = aVel.w;
  bool amb = float(gl_VertexID) < uAmbient;
  float r1 = h(seed*91.7), r2 = h(seed*47.3+2.), r3 = h(seed*13.1+5.);
  if (uKick > 0. && h(seed*31. + uT) < uKick) {
    if (rest > 0.) { p.y += .01; rest = 0.; }
    v += (vec3(r1-.5, r2*.9+.15, r3-.5)*2.2 + cross(uOmega, p)*.5)*min(1., uE);
  }
  if (rest > 0.) {
    rest += uDt;
    if (amb && rest > r1*3.) { p = vec3((r2-.5)*1.3, .55 + r3*.3, (r1-.5)*1.2); v = vec3(0.); rest = 0.; }
  } else {
    float sink = .07 + .16*r1*r1;
    if (amb) sink *= .55;
    vec3 u = uE*(cross(uOmega, p)*(1.+.5*r2) + curl(p*1.3 + r3*1.9, uT*1.3)*.44 + curl(p*3.2 + r2*2., uT*2.1+r1*6.)*.24);
    vec2 tr = p.xz - vec2(-.19,-.26);
    float rr = length(tr);
    u.xz += uE*(vec2(-tr.y, tr.x)*sign(uOmega.y)*1.5 - tr*.22)*exp(-rr*rr*2.4)/(rr+.2);
    u.y += uE*(.12 + (r2 - .42)*.9*sin(uT*.8 + r1*6.28)) - sink;
    u.xz += p.xz*uE*.35*sin(r3*6.28 + uT*.9);     // breathes outwards and back: no flat bands
    u += curl(p*2., uT*.35)*.018;
    v += (u - v)*min(1., uDt*(1.6 + 3.*r2));
    p += v*uDt;
    float len = length(p);
    if (len > .965) { vec3 n = p/len; p = n*.965; v -= n*max(0., dot(v,n))*1.6; }
    float gy = uGround + .05*smoothstep(.2,.9,-p.z) - .02 + r3*.04;
    if (p.y < gy) {
      p.y = gy;
      if (uE > .25) v.y = abs(v.y) + uE*r2*.9; else { rest = .001; v = vec3(0.); }
    }
  }
  vPos = vec4(p, seed); vVel = vec4(v, rest);
}`;
export const SIM_FS = `void main(){}`;

export const SNOW_VS = CAM + LIGHT + `
layout(location=0) in vec4 aPos;
layout(location=1) in vec4 aVel;
uniform float uPx, uThin, uAmbient, uDim, uClearY, uGold;
uniform vec2 uView;       // buffer size
out vec2 vQ; out vec4 vC; out float vSoft;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){
  float seed = aPos.w, rest = aVel.w, r1 = h(seed*7.7), r2 = h(seed*3.1+1.);
  bool amb = float(gl_InstanceID) < uAmbient;
  float a = rest > 0. ? exp(-rest*(amb ? 2.5 : 1.8)) : 1.;
  if (!amb) a *= (1. - smoothstep(uThin - .08, uThin + .08, r2))*(1. - .93*smoothstep(uClearY - .18, uClearY + .12, aPos.y + (r1-.5)*.3));
  vec4 c = project(aPos.xyz);
  float rad = (.0038 + .0095*r1*r1*r1 + (r1 > .985 ? .016 : 0.))*uPx/c.w;
  float coc = abs(c.w - 6.85)*.011*uPx/c.w;
  float soft = clamp(coc/(rad+coc+.001), 0., 1.);
  float size = rad + coc*.7 + .6;
  a *= clamp(rad*rad*1.5/((rad+coc*.6)*(rad+coc*.6)+.3), .12, 1.);
  vec4 c2 = project(aPos.xyz + aVel.xyz*.028);
  vec2 d = (c2.xy/c2.w - c.xy/c.w)*.5*uView;
  float len = min(length(d), size*5.);
  vec2 ax = len > .3 ? normalize(d) : vec2(1.,0.), ay = vec2(-ax.y, ax.x);
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.;
  vec2 off = ax*q.x*(size + len*.5) + ay*q.y*size;
  a *= clamp((size*1.4)/(size + len*.5), .3, 1.);
  gl_Position = a > .012 ? c + vec4(off/uView*2.*c.w, 0., 0.) : vec4(2.,2.,2.,1.);
  vec3 n = normalize(vec3(-.2,.7,.6));
  vec3 lit = uAmb*2.0 + uMoon*.9 + practicals(aPos.xyz, n, 1.)*1.7 + uNameCol*.05 + vec3(.05,.07,.11);
  lit = mix(lit, vec3(1.5,.82,.26)*(.25 + 1.5*r1*r1), uGold*(amb ? .5 : .8));     // the old year's snow turns to sparks
  vQ = q; vC = vec4(lit*(.85 + .5*r2)*uDim, a); vSoft = soft;
}`;

export const SNOW_FS = `
in vec2 vQ; in vec4 vC; in float vSoft; out vec4 o;
void main(){
  float r = length(vQ);
  float a = (1. - smoothstep(mix(.5, .05, vSoft), 1., r))*vC.a;
  if (a < .008) discard;
  o = vec4(ENC(vC.rgb), a*.92);
}`;

// --- bloom -------------------------------------------------------------------------------------
export const DOWN_FS = `
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uCut; in vec2 vUv; out vec4 o;
void main(){
  vec3 c = vec3(0.);
  for (int i=0;i<4;i++){
    vec3 s = DEC(texture(uTex, vUv + uTexel*vec2(float(i&1)*2.-1., float(i>>1)*2.-1.)).rgb);
    float l = max(s.r, max(s.g, s.b));
    c += s*max(0., min(l, 6.) - uCut)/max(l, 1e-4);   // no single point may flood its square of the glow
  }
  o = vec4(ENC(c*.25), 1.);
}`;
export const UP_FS = `
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uW; in vec2 vUv; out vec4 o;
void main(){
  vec3 c = vec3(0.);
  for (int i=0;i<4;i++) c += DEC(texture(uTex, vUv + uTexel*vec2(float(i&1)*2.-1., float(i>>1)*2.-1.)*.75).rgb);
  o = vec4(ENC(c*.25*uW), 1.);
}`;

// --- glass, haze, grade, words ------------------------------------------------------------------
export const FINAL = CAM + SCREEN + NOISE + `
uniform sampler2D uScene, uBloom, uMask;
uniform vec4 uText;        // x, y, w, h css px
uniform float uT, uHaze, uInk, uExposure, uSwirl, uClearY, uWarm, uWrite, uDawn;
uniform vec3 uHazeCol, uRefl[3];   // light of tree, windows, name
uniform vec2 uLampAt[4]; uniform vec3 uLampCol[4];
in vec2 vUv; out vec4 o;

vec3 filmic(vec3 x){   // the same curve the plates were graded against
  x *= uExposure;
  return clamp((x*(2.51*x + .03))/(x*(2.43*x + .59) + .14), 0., 1.);
}
float glint(vec2 q, vec2 at, vec2 size, float a){
  float s = sin(a), c = cos(a); vec2 p = mat2(c,-s,s,c)*(q - at); p /= size;
  return exp(-dot(p*p,p*p));
}
void main(){
  vec2 s = cssPx();
  vec2 q = (s - uGlobe.xy)/uGlobe.z; q.y = -q.y;       // glass disc, y up
  float l = length(q);
  vec2 uv = vUv;
  float inside = 0.;
  vec3 N = vec3(0.,0.,1.), P = vec3(0.);
  if (l < 1.03) {
    // where the sight line meets the sphere, and whether the base stands in front of it
    vec2 t = tanAt(s);
    vec3 dir = normalize(FWD + vec3(1.,0.,0.)*t.x + UP*t.y);
    float b = dot(EYE, dir), disc = b*b - (dot(EYE,EYE) - 1.);
    float aa = 1.4/(uGlobe.z*uGlobe.w);
    float miss = sqrt(max(0., dot(EYE,EYE) - b*b));
    if (miss < 1. + aa) {
      float th = -b - sqrt(max(disc, 0.));
      P = EYE + dir*th; N = normalize(P);
      inside = (1. - smoothstep(1.-aa, 1.+aa, miss))*smoothstep(-.745, -.715, P.y);
    }
    // the liquid magnifies a touch and bends hard at the rim
    float lc = min(l, 1.);
    float bend = -.018*(1.-lc*lc) + .085*pow(lc, 9.);
    uv += inside*(q/max(l,1e-3))*bend*lc*uGlobe.z*uGlobe.w/uRes;
  }
  vec3 col = DEC(texture(uScene, uv).rgb);
  if (inside > 0.) {
    float rimk = pow(min(l,1.), 8.);
    vec2 ca = (q/max(l,1e-3))*rimk*.006*uGlobe.z*uGlobe.w/uRes;
    col.r = mix(col.r, DEC(texture(uScene, uv + ca).rgb).r, inside);
    col.b = mix(col.b, DEC(texture(uScene, uv - ca).rgb).b, inside);
  }
  col += DEC(texture(uBloom, uv).rgb)*.34;
  if (inside > 0.) {
    if (uHaze > .002) {
      float a = uSwirl + (1.-l)*.9; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
      vec2 w = R*q;
      float n = vnoise(w*3.1 + 11.)*.55 + vnoise(w*7.3 + uT*.6)*.3 + vnoise(w*17. - uT*.9)*.15;
      float k = .68*uHaze*smoothstep(.2, .9, n + uHaze*.2)*(.75 + .25*sqrt(max(0.,1.-l*l)));
      k *= 1. - smoothstep(uClearY - .3, uClearY + .25, q.y + (n-.5)*.5);
      col = mix(col, uHazeCol*(.55 + .9*n), k*inside);
    }
    float mu = max(0., dot(N, normalize(EYE - P)));
    float fres = pow(1. - mu, 3.2);
    col *= 1. - inside*.30*pow(1.-mu, 1.5)*(1. - fres);
    vec3 sky = mix(vec3(.030,.052,.105), vec3(.17,.25,.42), smoothstep(-.6,.9,N.y));
    vec3 g = sky*fres*1.5;
    // a tall window somewhere behind the viewer, upper left, and its faint second surface
    float wnd = glint(q, vec2(-.53,.55), vec2(.105,.235), -.74);
    g += vec3(.55,.66,.85)*wnd*(.075 + .05*(q.y-.4));
    g += vec3(.9,.95,1.)*glint(q, vec2(-.655,.60), vec2(.016,.048), -.74)*.55;
    g += vec3(.35,.45,.65)*glint(q, vec2(-.33,.755), vec2(.05,.017), .46)*.35;
    // lower right: light gathered through the sphere
    float cres = exp(-pow(abs((l - .935)/.022), 2.))*smoothstep(.45,.98, dot(q/max(l,1e-3), vec2(.62,-.78)));
    g += (vec3(.13,.20,.34) + uRefl[1]*.15)*cres;
    float top = exp(-pow(abs((l - .972)/.012), 2.))*smoothstep(.2,.95, dot(q/max(l,1e-3), vec2(-.35,.94)));
    g += vec3(.38,.50,.72)*top;
    // small mirrored copies of the warm lights on the inner surface
    g += uRefl[0]*glint(q, vec2(.76,.18), vec2(.11,.24), .25)*.035;
    g += uRefl[1]*glint(q, vec2(-.78,-.22), vec2(.1,.2), -.3)*.035;
    g += uRefl[2]*glint(q, vec2(.63,-.62), vec2(.13,.02), .8)*.05;
    g *= uDawn;
    // the fireworks run along the rim and lie, small and upside down, in the lower half of the ball
    for (int i = 0; i < 4; i++) {
      vec2 d = (uLampAt[i] - uCentre.xy)/uCentre.z, u = d/max(length(d), .3);
      float arc = exp(-pow(abs((l - .962)/.020), 2.))*smoothstep(.55, 1., dot(q/max(l,1e-3), u));
      vec2 m = q + d*.30; g += uLampCol[i]*(arc*.42 + exp(-dot(m,m)*46.)*.030);
    }
    col += g*inside;
  }
  // the lip where glass sits in the base
  if (l < 1.05 && inside < 1.) {
    vec2 t = tanAt(s);
    vec3 dir = normalize(FWD + vec3(1.,0.,0.)*t.x + UP*t.y);
    float b = dot(EYE, dir), disc = b*b - (dot(EYE,EYE) - 1.);
    if (disc > 0.) {
      vec3 h = EYE + dir*(-b - sqrt(disc));
      float lip = exp(-pow(abs((h.y + .728)/.008), 2.));
      col += uDawn*vec3(.10,.14,.22)*lip*(.4 + .6*smoothstep(.2,.9,abs(h.x)));
    }
  }
  // the lit tree and windows throw a warm pool on the snow where the words are: light, on the ground only
  float pool = 0.;
  if (uInk > .001) {
    vec2 m = (s - uText.xy)/uText.zw;
    vec2 e = abs(m - .5)/vec2(.64, .66);
    pool = 1. - smoothstep(.72, 1.75, pow(pow(e.x, 3.) + pow(e.y, 3.), 1./3.));
    if (pool > 0.) {
      vec2 t = tanAt(s);
      vec3 dir = FWD + vec3(1.,0.,0.)*t.x + UP*t.y;           // one unit of depth
      float ground = 0.;
      if (dir.y < -.02) {
        float at = (-1.22 - EYE.y)/dir.y;
        ground = smoothstep(-3.2, -.6, EYE.z + dir.z*at);       // not out among the trees
        // the plinth stands on that ground: its shape is in the picture, its lowest edge is a cylinder of radius one
        float A = dot(dir.xz, dir.xz), B = dot(EYE.xz, dir.xz), C = dot(EYE.xz, EYE.xz) - .98, D = B*B - A*C;
        if (D > -.03*A) {
          float hit = (-B - sqrt(max(D,0.)))/A, hy = EYE.y + dir.y*hit;
          ground *= 1. - smoothstep(-.025*A, .02*A, D)*smoothstep(-1.25, -1.21, hy)*(1. - smoothstep(-1.14, -1.10, hy));
        }
        vec2 px = .8/uRes; float a = 0.;
        for (int i=0;i<4;i++) a += texture(uScene, vUv + px*vec2(float(i&1)*2.-1., float(i>>1)*2.-1.)).a;
        ground *= a*.25;
      }
      pool *= ground*uInk;
      float have = dot(col, vec3(.2126,.7152,.0722));
      vec3 warm = mix(vec3(.50,.23,.075), vec3(.56,.37,.19), pool*pool);
      col += warm*uWarm*clamp(have/.17, .6, 1.35)*pool;
      col += step(.9965, hash(floor(s*.9)))*vec3(.5,.38,.22)*pool;    // the crystals catch it
    }
  }
  vec3 d = filmic(col);
  // grade: shadows lean blue, lights lean warm
  float lum = dot(d, vec3(.2126,.7152,.0722));
  d += vec3(-.006,.0,.012)*(1.-smoothstep(0.,.35,lum)) + vec3(.012,.004,-.012)*smoothstep(.45,1.,lum);
  vec2 v = vUv - .5; d *= 1. - .30*(1. - pool)*smoothstep(.22,.75, dot(v*vec2(1.,.9), v*vec2(1.,.9))*2.);
  d = mix(d*12.92, 1.055*pow(max(d,0.), vec3(1./2.4)) - .055, step(.0031308, d));

  // words carved into the snow (in display space, so that their contrast holds)
  if (uInk > .001) {
    vec2 m = (s - uText.xy)/uText.zw;
    if (m.x > 0. && m.x < 1. && m.y > 0. && m.y < 1.) {
      vec2 px = 1./uText.zw;
      vec4 here = textureLod(uMask, m, 0.);
      float since = uWrite - floor(here.b*255. + .5), on = clamp(since + 1., 0., 1.), fresh = on*(1. - smoothstep(0., 11., since));
      float cut = here.r;
      float up = textureLod(uMask, m - vec2(0., px.y*1.4), 0.).r, dn = textureLod(uMask, m + vec2(0., px.y*1.4), 0.).r;
      float lf = textureLod(uMask, m - vec2(px.x*1.2, 0.), 0.).r;
      float soft = here.g*on; cut *= on; up *= on; dn *= on; lf *= on;
      // the snow dips towards every stroke, into its own blue shade
      d *= mix(vec3(1.), vec3(.88,.87,.91), clamp(soft*1.7 - cut, 0., 1.)*uInk);
      // the far lip catches the warm light
      d = mix(d, vec3(1.,.95,.84), clamp(up - cut, 0., 1.)*.9*uInk);
      float wallTop = clamp(cut - up, 0., 1.), wallBot = clamp(cut - dn, 0., 1.), wallL = clamp(cut - lf, 0., 1.);
      vec3 floorC = mix(vec3(.105,.095,.175), vec3(.235,.135,.115), wallBot);
      floorC = mix(floorC, vec3(.035,.042,.115), max(wallTop, wallL*.6));
      d = mix(d, floorC, cut*uInk);
      d = mix(d, vec3(1.,.83,.46), clamp(cut + soft*.35, 0., 1.)*fresh*uInk);     // just written, still glowing
    }
  }
  d += (hash(gl_FragCoord.xy + floor(uT*24.)*17.31) - .5)*(.022 - .012*dot(d, vec3(.33)));
  d += (hash(gl_FragCoord.xy*1.37 + 5.) + hash(gl_FragCoord.yx*2.11 + 9.) - 1.)/255.;
  o = vec4(d, 1.);
}`;

// quiet snow outside the glass, drawn over the finished picture
export const OUT_VS = `
uniform vec2 uView; uniform float uT, uPx, uDawn; uniform vec3 uBall;   // centre and radius, buffer px
out float vA; out float vSoft;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){
  float i = float(gl_VertexID), a = h(i*1.17+1.), b = h(i*2.31+7.), c = h(i*3.77+3.);
  float depth = c*c;
  float y = fract(b + uT*(.018 + .032*depth));
  float x = fract(a + .016*sin(uT*(.25+a*.4) + i) + uT*.004);
  vec2 p = vec2(x*uView.x, (1.-y)*uView.y);
  gl_Position = vec4(p/uView*2.-1., 0., 1.);
  gl_PointSize = (1.3 + 5.5*depth)*uPx;
  float over = smoothstep(uBall.z*.96, uBall.z*1.04, length(p - uBall.xy));
  vA = uDawn*(.10 + .30*(1.-depth))*mix(.12, 1., over)*smoothstep(0.,.05,y)*smoothstep(1.,.86,y);
  vSoft = depth;
}`;
export const OUT_FS = `
in float vA; in float vSoft; out vec4 o;
void main(){
  float r = length(gl_PointCoord*2.-1.);
  float a = (1. - smoothstep(mix(.5,0.,vSoft), 1., r))*vA;
  o = vec4(.82,.87,.96, a);
}`;

// --- Santa: behind the globe he is part of the scene, before it he is laid over the finished picture ---
export const SLEIGH_VS = CAM + `
layout(location=0) in vec3 aPos;
layout(location=1) in float aPart;    // 1-4 legs, 5 waving arm, 6 nose, 7 lantern, 8 wrapping paper
layout(location=2) in vec3 aNorm;
layout(location=3) in float aOpen;    // how much sky a point sees
layout(location=4) in vec3 aCol;
uniform mat4 uM; uniform float uScale, uStride, uWave, uGait;
out vec3 vP, vN, vC; out float vOpen; flat out int vPart;
mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c,s,-s,c); }
void main(){
  vec3 p = aPos*uScale, n = aNorm; int part = int(aPart + .5);
  if (part >= 1 && part <= 4) {
    bool fore = part < 3;
    float f = 6.2832*uStride + (fore ? 0. : 2.7) + (part%2 == 0 ? .55 : 0.);
    float swing = uGait*(.12 + .62*sin(f)), fold = uGait*(fore ? -1.15 : -.75)*pow(.5 + .5*cos(f), 1.5);
    vec2 knee = vec2(fore ? .222 : -.295, .33), hip = vec2(fore ? .21 : -.25, .62);
    mat2 k = rot(fold*smoothstep(.40,.27,p.y)), h = rot(swing);
    p.xy = hip + h*(knee + k*(p.xy - knee) - hip); n.xy = h*(k*n.xy);
  } else if (part == 5) {
    mat2 w = rot(uWave); p.zy = vec2(.17,1.) + w*(p.zy - vec2(.17,1.)); n.zy = w*n.zy;
  }
  vec4 w = uM*vec4(p, 1.);
  vP = w.xyz; vN = mat3(uM)*n; vC = aCol; vOpen = aOpen; vPart = part;
  gl_Position = project(vP);
  gl_Position.z = min(gl_Position.z, gl_Position.w*.9995);     // he may come from beyond the last plane
}`;
const DISPLAY = `
uniform float uExposure;
vec3 display(vec3 x){
  x *= uExposure; x = clamp((x*(2.51*x + .03))/(x*(2.43*x + .59) + .14), 0., 1.);
  return mix(x*12.92, 1.055*pow(max(x,0.), vec3(1./2.4)) - .055, step(.0031308, x));
}`;
export const SLEIGH_FS = NOISE + DISPLAY + `
uniform vec3 uPaper, uFire; uniform float uRed, uOver, uWarm, uGround;
in vec3 vP, vN, vC; in float vOpen; flat in int vPart; out vec4 o;
void main(){
  float bank = uGround + .030*vnoise(vP.xz*26.) + .006;
  if (vP.y < bank) discard;                                    // a present sinks a little into the snow
  vec3 n = normalize(vN), v = normalize(vec3(0.,.55,7.2) - vP), alb = pow(vC, vec3(2.2));
  if (vPart == 8) alb = uPaper;
  vec3 moon = normalize(vec3(-.55,.70,.46)), h = normalize(moon + v);
  float open = vOpen*vOpen;
  vec3 e = vec3(.10,.145,.27)*(.65 + .35*n.y)*open + vec3(.62,.78,1.10)*max(0., (dot(n,moon) + .25)/1.25)*mix(.55, 1., open);
  // warmth: his own lantern on the way, the lit village once a present lies in the snow
  vec3 d = uFire - vP; float r2 = dot(d,d);
  e += vec3(1.,.55,.22)*(.10*max(0., dot(n, d*inversesqrt(r2 + 1e-5)) + .4)/(1.4*(.05 + r2*6.)))*open;
  e += vec3(1.,.72,.44)*uWarm*(.5 + .5*n.y)*open;
  float gold = smoothstep(.10,.32, alb.r - alb.b)*step(.12, alb.g)*step(alb.g, alb.r*.75);
  vec3 col = alb*e;
  col += mix(vec3(.035), alb*1.5, gold)*pow(max(0., dot(n,h)), mix(26., 48., gold))*1.6*open;
  col += vec3(.16,.24,.44)*pow(1. - max(0., dot(n,v)), 3.)*open;
  float set = smoothstep(0., .034, vP.y - bank);               // and the snow closes softly round it
  col = mix(vec3(.16,.22,.38) + vec3(.35,.24,.14)*uWarm, col, .35 + .65*set);
  if (vPart == 6 && uRed > .5) col = vec3(2.6,.16,.07);
  if (vPart == 7) col = vec3(3.2,1.75,.62);
  o = vec4(uOver > .5 ? display(col)*set : ENC(col), uOver > .5 ? set : 1.);
}`;
// soft lights: nose, lantern and the dust behind the sleigh. Alpha 0: they add to what lies under them
export const DUST_VS = CAM + `
layout(location=0) in vec4 aPos;      // and size in the world
layout(location=1) in vec4 aCol;
uniform float uPx; out vec3 vC;
void main(){ gl_Position = project(aPos.xyz); gl_Position.z = min(gl_Position.z, gl_Position.w*.9995); gl_PointSize = max(1.5, aPos.w*uPx/gl_Position.w); vC = aCol.rgb*aCol.a; }`;
export const DUST_FS = `
uniform float uVeil; in vec3 vC; out vec4 o;     // uVeil: powder snow, which covers instead of shining
void main(){ float r = length(gl_PointCoord*2. - 1.); float a = max(0., 1. - r); o = uVeil > .5 ? vec4(vC, vC.b)*a*(2.-a) : vec4(vC*(a*a*.55 + pow(a, 7.)), 0.); }`;
export const REIN_VS = CAM + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNext; layout(location=2) in float aSide;
uniform vec2 uView; uniform float uPx;
void main(){
  vec4 a = project(aPos), b = project(aNext);
  vec2 d = (b.xy/b.w - a.xy/a.w)*uView; d = length(d) > 1e-4 ? normalize(d) : vec2(1.,0.);
  a.xy += vec2(-d.y, d.x)*aSide*uPx/uView*a.w; a.z = min(a.z, a.w*.9995); gl_Position = a;
}`;
export const REIN_FS = `uniform vec4 uCol; out vec4 o; void main(){ o = uCol; }`;
export const PANE_FS = `
uniform sampler2D uTex; uniform vec2 uPart; in vec2 vUv; out vec4 o;
void main(){ o = textureLod(uTex, vUv*uPart, 0.); }`;
// the shadow of a present on the snow
export const SHADE_VS = CAM + `
uniform vec4 uAt; out vec2 vUv;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.; vUv = c; gl_Position = project(uAt.xyz + vec3(c.x*uAt.w*1.25, 0., c.y*uAt.w)); }`;
export const SHADE_FS = `
uniform float uAlpha; in vec2 vUv; out vec4 o;
void main(){ float a = smoothstep(1., .15, length(vUv)); o = vec4(vec3(.020,.045,.14)*a*uAlpha, a*uAlpha); }`;

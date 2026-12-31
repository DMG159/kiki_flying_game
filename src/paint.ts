import { AdditiveBlending, Color, DataTexture, DoubleSide, MeshToonMaterial, NearestFilter, RedFormat, ShaderMaterial, Vector3, type Side, type Texture, DataUtils, HalfFloatType, LinearFilter, RGFormat, RepeatWrapping } from 'three'
import { rng } from './noise'

export const time = { value: 0 }

/** Everything that changes with the time of day. Materials share these uniforms. */
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
type Mood = { sun: Vector3; haze: string; low: Vector3; high: Vector3; lit: Vector3; mid: Vector3; shade: Vector3; sea: Vector3; light: string; power: number; sky: string; ground: string; fill: number; night: number; mist: number }
export const MOODS = {
  day: { sun: v(0.55, 0.62, 0.42), haze: '#b5d9ee', low: v(0.4, 0.71, 0.89), high: v(0.02, 0.2, 0.6), lit: v(1, 0.975, 0.93), mid: v(0.72, 0.79, 0.89), shade: v(0.4, 0.49, 0.66), sea: v(1, 1, 1), light: '#fff0cf', power: 2.65, sky: '#b9d4ff', ground: '#8fa05c', fill: 1.25, night: 0, mist: 0.1 },
  dusk: { sun: v(-0.5, 0.3, -0.75), haze: '#c9a2cf', low: v(0.86, 0.5, 0.62), high: v(0.1, 0.08, 0.4), lit: v(1, 0.8, 0.74), mid: v(0.76, 0.52, 0.76), shade: v(0.32, 0.25, 0.58), sea: v(1.5, 0.72, 0.95), light: '#ffb48a', power: 2.7, sky: '#a894ea', ground: '#7a5a78', fill: 1.35, night: 0.55, mist: 0.34 },
  night: { sun: v(0.5, 0.42, -0.7), haze: '#30406f', low: v(0.13, 0.16, 0.36), high: v(0.012, 0.02, 0.1), lit: v(0.25, 0.31, 0.54), mid: v(0.11, 0.15, 0.33), shade: v(0.045, 0.06, 0.17), sea: v(0.42, 0.42, 0.62), light: '#9db4ff', power: 1.15, sky: '#5468b8', ground: '#28344e', fill: 0.95, night: 1, mist: 0.42 },
} satisfies Record<string, Mood>
export type MoodName = keyof typeof MOODS
const HAZE = new Color()
export const SUN = new Vector3()
const LOW = new Vector3(), HIGH = new Vector3(), LIT = new Vector3(), MID = new Vector3(), SHADE = new Vector3(), SEA = new Vector3()
const NIGHT = { value: 0 }, MIST = { value: 0 }
const sky = { uSun: { value: SUN }, uHaze: { value: HAZE }, uLow: { value: LOW }, uHigh: { value: HIGH }, uLit: { value: LIT }, uMid: { value: MID }, uShade: { value: SHADE }, uNight: NIGHT, uMist: MIST }
export function setMood(name: MoodName) {
  const m = MOODS[name]
  SUN.copy(m.sun).normalize(); HAZE.set(m.haze); LOW.copy(m.low); HIGH.copy(m.high)
  LIT.copy(m.lit); MID.copy(m.mid); SHADE.copy(m.shade); SEA.copy(m.sea); NIGHT.value = m.night; MIST.value = m.mist
}
setMood('day')

// The sky is painted once, so it can afford exact noise.
const NOISE_EXACT = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){return n3(p)*.57+n3(p*2.1+7.)*.28+n3(p*4.3+3.)*.15;}
float dab(float n){return smoothstep(.36,.44,n)*.5+smoothstep(.56,.64,n)*.5;}
`
// Everything drawn each frame reads the same kind of noise from a small texture, which is several times cheaper on a phone.
// Green holds red shifted by one step in z, so one filtered read blends all eight corners.
const NOISE = /* glsl */ `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
uniform highp sampler2D uNoise;
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 r=textureLod(uNoise,(i.xy+vec2(37.,239.)*i.z+f.xy+.5)/256.,0.).rg;return mix(r.x,r.y,f.z);}
float f3(vec3 p){return n3(p)*.57+n3(p*2.1+7.)*.28+n3(p*4.3+3.)*.15;}
float dab(float n){return smoothstep(.36,.44,n)*.5+smoothstep(.56,.64,n)*.5;}
`
const uNoise = { value: (() => {
  const n = 256, d = new Uint16Array(n * n * 2), rand = rng(7), v = Float32Array.from({ length: n * n }, () => rand())
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 2; d[i] = DataUtils.toHalfFloat(v[y * n + x]); d[i + 1] = DataUtils.toHalfFloat(v[((y + 239) % n) * n + ((x + 37) % n)]) }
  const t = new DataTexture(d, n, n, RGFormat, HalfFloatType); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true; return t
})() }
const HAZE_GLSL = /* glsl */ `
uniform float uMist;
vec3 haze(vec3 c,vec3 wp){float d=distance(wp,cameraPosition);
 float mist=uMist*exp(-max(wp.y-4.,0.)*.035)*(1.-exp(-d*.0045))*(.45+.8*n3(vec3(wp.xz*.011,uTime*.03)));
 return mix(c,uHaze,clamp((1.-exp(-pow(d*.00072,1.45)))*.93+mist,0.,.95));}
`
/** Shadows of drifting clouds, which leave warm pools of light on the land. */
const CLOUD_SHADE = `float cloudShade(vec2 q){float n=n3(vec3(q*.0052-vec2(uTime*.012,0.),2.))*.7+n3(vec3(q*.017,5.))*.3;return mix(.56,1.08,smoothstep(.40,.56,n));}
`
// Light falls in a few soft steps, the way a background painter blocks in shadows.
const steps = new DataTexture(new Uint8Array([70, 120, 205, 240, 255]), 5, 1, RedFormat)
steps.minFilter = steps.magFilter = NearestFilter
steps.needsUpdate = true

type PaintOptions = { color?: string; vertexColors?: boolean; scale?: number; strength?: number; code?: string; vertex?: string; vertexVaryings?: string; side?: Side; haze?: boolean; glow?: string }

/** Cel-shaded material with visible brush dabs, placed in world space. `code` can repaint `c` from `vWP` and `vWN`. */
export function paint({ color = '#ffffff', vertexColors = false, scale = 1, strength = 0.16, code = '', vertex = '', vertexVaryings = '', side, haze = true, glow = '' }: PaintOptions = {}) {
  const m = new MeshToonMaterial({ color, vertexColors, gradientMap: steps })
  if (side !== undefined) m.side = side
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time
    s.uniforms.uNoise = uNoise
    s.uniforms.uNight = NIGHT
    s.uniforms.uMist = MIST
    s.uniforms.uHaze = { value: HAZE }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vWN;uniform float uTime;\n' + vertexVaryings + NOISE)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pw=vec4(transformed,1.);vec3 pn=normal;
        #ifdef USE_INSTANCING
          pw=instanceMatrix*pw;pn=mat3(instanceMatrix)*pn;
        #endif
        vWP=(modelMatrix*pw).xyz;vWN=mat3(modelMatrix)*pn;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vWN;uniform float uTime,uNight;uniform vec3 uHaze;\n' + vertexVaryings.replace(/attribute[^;]*;/g, '') + NOISE + CLOUD_SHADE + HAZE_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {vec3 c=diffuseColor.rgb;vec3 wn=normalize(vWN);
        ${code}
        float b=dab(f3(vWP*vec3(1.,1.6,1.)*${scale.toFixed(3)}))-.5;
        c*=1.+b*${strength.toFixed(3)}*vec3(1.05,1.,.75);
        diffuseColor.rgb=c;}`)
      .replace('#include <tonemapping_fragment>', glow + (haze ? 'gl_FragColor.rgb=haze(gl_FragColor.rgb,vWP);' : ''))
  }
  m.customProgramCacheKey = () => code + vertex + glow + scale + strength + haze
  return m
}

export const TERRAIN_CODE = /* glsl */ `
 vec2 q=vWP.xz;float y=vWP.y;
 float big=f3(vec3(q*.011,1.)),mid=f3(vec3(q*.06,4.)),fine=f3(vec3(q*.45,2.));
 vec3 grass=mix(vec3(.12,.33,.07),vec3(.33,.52,.10),dab(big));
 grass=mix(grass,vec3(.52,.62,.16),smoothstep(.55,.72,mid)*.5);
 // Farm strips on the gentle slopes.
 float farm=smoothstep(.56,.6,n3(vec3(q*.0062,9.)))*smoothstep(.9,.95,wn.y)*smoothstep(10.,16.,y);
 vec2 fr=mat2(.86,.5,-.5,.86)*q;vec2 id=floor(fr/vec2(58.,36.));float k=h31(vec3(id,3.));
 vec3 crop=k<.3?vec3(.80,.62,.20):k<.55?vec3(.36,.52,.13):k<.75?vec3(.62,.66,.22):vec3(.50,.34,.55);
 crop*=.88+.12*step(.5,fract(fr.y*.28));
 vec2 e=abs(fract(fr/vec2(58.,36.))-.5);crop=mix(crop,vec3(.17,.34,.10),step(.472,max(e.x,e.y)));
 grass=mix(grass,crop,farm);
 // Flowers show up when you fly low.
 float fl=step(.80,n3(vec3(q*1.7,6.)))*smoothstep(.5,.62,n3(vec3(q*.03,8.)))*(1.-farm);
 grass=mix(grass,mix(vec3(.95,.85,.55),vec3(.93,.45,.42),step(.5,n3(vec3(q*.09,1.)))),fl*.85*(1.-smoothstep(60.,260.,distance(vWP,cameraPosition))));
 c=grass*(.86+.28*fine);
 c=mix(c,c*vec3(1.22,1.08,.72),smoothstep(.45,.7,n3(vec3(q*.021,12.))));
 vec3 rock=mix(vec3(.42,.36,.33),vec3(.72,.64,.54),dab(f3(vWP*vec3(.10,.35,.10))));
 c=mix(c,rock,1.-smoothstep(.70,.80,wn.y+(mid-.5)*.14));
 c=mix(c,rock*1.12,smoothstep(120.,165.,y+mid*40.));
 vec3 sand=mix(vec3(.90,.76,.50),vec3(.97,.87,.65),fine);sand=mix(vec3(.62,.52,.36),sand,smoothstep(.1,1.2,y));
 c=mix(sand,c,smoothstep(2.2,4.2,y+mid*2.));
 // Town: lanes follow the rings, gardens fill the rest.
 vec2 t=q-vec2(0.,400.);float rho=length(t),th=abs(atan(t.x,-t.y));
 float tw=(1.-smoothstep(455.,520.,rho+mid*50.))*(1.-smoothstep(1.36,1.52,th+mid*.1))*step(228.,rho);
 float lane=abs(fract((rho-236.)/29.)-.5)*29.;float road=smoothstep(9.2,9.8,lane);
 float ave=1.-smoothstep(3.6,4.2,abs(fract(th/.35+.5)-.5)*.35*rho);
 float plaza=1.-smoothstep(23.,24.,distance(q,vec2(0.,78.)));
 road=max(max(road,ave),max(plaza,1.-smoothstep(246.,247.,rho)));
 vec2 st=vec2(rho*.8,atan(t.x,-t.y)*rho*.55);float off=mod(floor(st.x),2.)*.5;
 vec2 cb=abs(fract(st+vec2(0.,off))-.5);
 vec3 stone=mix(vec3(.80,.70,.56),vec3(.70,.60,.50),h31(vec3(floor(st+vec2(0.,off)),1.)));
 stone*=1.-.22*step(.43,max(cb.x,cb.y))*(1.-smoothstep(50.,160.,distance(vWP,cameraPosition)));
 c=mix(c,mix(vec3(.30,.46,.15)*(.8+.4*fine),stone,road),tw);
 c+=uNight*tw*road*vec3(.95,.45,.12)*.55*smoothstep(.35,.8,n3(vec3(q*.075,3.)));
 c*=cloudShade(q);
`
export const ROOF_CODE = /* glsl */ `
 float near=1.-smoothstep(90.,320.,distance(vWP,cameraPosition));
 float row=fract(vWP.y*2.1);c*=1.-.24*smoothstep(.72,.95,row)*near*step(abs(wn.y),.97);
 c*=.92+.2*n3(vec3(floor(vWP.y*2.1),floor((vWP.x+vWP.z)*1.3),floor((vWP.x-vWP.z)*1.3)))*near;
`

export function waterMaterial(map: Texture) {
  return new ShaderMaterial({
    uniforms: { uNoise, uMist: MIST, uTime: time, uHaze: { value: HAZE }, uMap: { value: map }, uSun: { value: SUN }, uSea: { value: SEA }, uLow: { value: LOW }, uLit: { value: LIT } },
    vertexShader: 'varying vec3 vWP;void main(){vWP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.);}',
    fragmentShader: `varying vec3 vWP;uniform float uTime;uniform vec3 uHaze,uSun,uSea,uLow,uLit;uniform sampler2D uMap;
    ${NOISE}${HAZE_GLSL}
    void main(){
      vec2 q=vWP.xz;float d=distance(vWP,cameraPosition);vec3 V=normalize(cameraPosition-vWP);
      vec2 uv=q/2000.+.5;vec2 in2=step(abs(uv-.5),vec2(.499));
      float land=mix(-32.,texture2D(uMap,uv).r,in2.x*in2.y);
      float a=n3(vec3(q*vec2(.035,.06)+uTime*.12,uTime*.12)),b=n3(vec3(q*vec2(.16,.27)-uTime*.25,uTime*.3));
      float w=a*.6+b*.4;
      vec3 deep=vec3(.035,.20,.42),blue=vec3(.05,.34,.58),shoal=vec3(.16,.62,.66);
      vec3 c=mix(deep,blue,dab(w+.04)*.75+.12*smoothstep(.4,.7,n3(vec3(q*.004,2.))));
      c=mix(c,shoal,smoothstep(-13.,-1.,land+w*3.));c*=uSea;
      float fres=pow(1.-max(V.y,0.),4.);c=mix(c,uLow,fres*.6);
      // White dabs on the wave crests, and a sun path.
      float crest=smoothstep(.78,.81,b*.72+a*.36);c=mix(c,uLit,crest*.5*(1.-smoothstep(150.,900.,d)));
      vec3 n=normalize(vec3((a-.5)*.5+(b-.5)*.7,1.,(n3(vec3(q*.2+9.,uTime*.3))-.5)*.7));
      float g=pow(max(dot(reflect(-V,n),uSun),0.),70.);c+=uLit*smoothstep(.25,.6,g)*.75;
      float shore=land+sin(uTime*.7+n3(vec3(q*.03,1.))*7.)*.35;
      float foam=smoothstep(-1.5,-.5,shore+b*1.1-.4)+.6*smoothstep(.35,.0,abs(shore+2.6+a*1.4-.7));
      c=mix(c,uLit,clamp(foam,0.,1.)*.88);
      gl_FragColor=vec4(haze(c,vWP),1.);
      #include <colorspace_fragment>
    }`,
  })
}

/** Paints the sky once into a texture: a blue wash, stacked cumulus and faraway islands. */
export const skyBakeMaterial = () => new ShaderMaterial({
  depthTest: false,
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  uniforms: sky,
  fragmentShader: `varying vec2 vUv;uniform vec3 uSun,uHaze,uLow,uHigh,uLit,uMid,uShade;uniform float uNight;${NOISE_EXACT}
  float puff(vec3 p){float v=0.,a=.55;for(int i=0;i<5;i++){v+=a*(1.-abs(n3(p)*2.-1.));p=p*2.07+5.;a*=.5;}return v;}
  void main(){
    float az=vUv.x*6.28318,el=mix(-.08,1.,vUv.y)*1.5708;vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el));
    float s=smoothstep(0.,1.,pow(clamp(d.y,0.,1.),.55));
    vec3 c=mix(uLow,uHigh,s);c=mix(uHaze,c,smoothstep(-.01,.16,d.y));
    c*=1.+.05*(dab(f3(d*vec3(7.,16.,7.)))-.5);
    float sd=max(dot(d,uSun),0.);c+=uLit*(.22*pow(sd,10.)+.25*pow(sd,60.))*(1.-.45*step(.9,uNight));
    // Stars, then the sun or a big marked moon.
    vec3 sc=floor(d*170.);float st=step(.9972,h31(sc))*smoothstep(.5,.1,length(fract(d*170.)-.5));c+=st*uNight*uNight*smoothstep(.05,.4,d.y)*.9;
    float big=step(.9,uNight);float disc=smoothstep(mix(.9978,.9945,big),mix(.9984,.9949,big),dot(d,uSun));
    c=mix(c,mix(vec3(1.,.97,.86),vec3(.86,.88,.90)*(.72+.4*dab(f3(d*26.))),big),disc);
    vec2 cp=mat2(.8,.6,-.6,.8)*d.xz/(d.y+.18);
    float wisp=smoothstep(.50,.78,f3(vec3(cp*vec2(.9,5.5)+f3(vec3(cp*1.4,1.))*1.3,3.)))*smoothstep(.12,.34,d.y);c=mix(c,uLit,wisp*.62);
    vec3 ring=vec3(cos(az),0.,sin(az));
    for(int L=0;L<3;L++){float l=float(L);
      float mass=f3(ring*(1.5+l*1.1)+l*11.);
      float top=(.34-l*.08)*smoothstep(.50,.84,mass)+.025;
      float e=el-.02;vec3 pp=vec3(ring.x,el*1.15,ring.z)*(5.5+l*3.)+l*7.;
      float body=puff(pp);float edge=top-e+(body-.62)*(.16-.03*l);
      float m=smoothstep(0.,.012,edge)*smoothstep(-.03,.03,e);
      float up=puff(pp+vec3(uSun.x*.20,.26,uSun.z*.20));
      float lit=smoothstep(-.16,.12,(body-up)+.03+(e/max(top,.05)-.6)*.22);
      vec3 cc=mix(uShade,uMid,smoothstep(0.,.45,lit));cc=mix(cc,uLit,smoothstep(.45,.75,lit));
      cc=mix(uHaze,cc,smoothstep(-.02,.15,e)*.8+.2);
      c=mix(c,cc,m*(.97-.1*l));}
    float isl=.012+.045*smoothstep(.52,.8,f3(ring*3.+20.))+.006*f3(ring*30.);
    c=mix(c,mix(uHigh+.12,uHaze,.6),smoothstep(0.,.002,isl-.012-el));
    gl_FragColor=vec4(c,1.);
  }`,
})
export const skyMaterial = (map: Texture) => new ShaderMaterial({
  side: DoubleSide, depthWrite: false, uniforms: { uMap: { value: map } },
  vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader: `varying vec3 vD;uniform sampler2D uMap;void main(){vec3 d=normalize(vD);
    float az=atan(d.z,d.x)/6.28318;float v=(asin(d.y)/1.5708+.08)/1.08;
    // Explicit level avoids a visible seam where the angle wraps.
    gl_FragColor=vec4(textureLod(uMap,vec2(az,max(v,.001)),0.).rgb,1.);
    #include <colorspace_fragment>
  }`,
})

/** Cloud puffs. Each instance knows its cloud's centre, so the whole cloud drifts and shades as one. */
export const cloudMaterial = () => new ShaderMaterial({
  uniforms: { ...sky, uNoise, uTime: time },
  vertexShader: `attribute vec4 aCloud;varying vec3 vWP,vN;varying float vH;uniform float uTime;${NOISE}
  void main(){
    vec4 p=instanceMatrix*vec4(position,1.);vec3 n=normalize(position);
    p.xyz+=n*(f3(p.xyz*.045)-.5)*16.;
    float x=aCloud.x+uTime*2.2;p.x+=mod(x+1500.,3000.)-1500.-aCloud.x;
    vH=(p.y-aCloud.y)/aCloud.w;vN=n;vWP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: `varying vec3 vWP,vN;varying float vH;uniform float uTime;uniform vec3 uHaze,uSun,uLit,uMid,uShade;${NOISE}${HAZE_GLSL}
  void main(){
    vec3 n=normalize(vN+(vec3(f3(vWP*.09),f3(vWP*.09+20.),f3(vWP*.09+40.))-.5)*1.5);
    float l=dot(n,uSun)*.5+vH*.55+.12;
    vec3 c=mix(uShade,uMid,smoothstep(.0,.3,l));c=mix(c,uLit,smoothstep(.36,.56,l));
    gl_FragColor=vec4(haze(c,vWP),1.);
    #include <colorspace_fragment>
  }`,
})

/** Lit windows and lamps come on toward night. Panes painted lighter than #365870 are the ones with someone home. */
export const GLOW = 'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.62,.24)*1.1,uNight*step(.1,vColor.g));'

/** Grass and flowers that wrap around the camera, planted on the land by the vertex shader. */
export const meadowMaterial = (map: Texture) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...sky, uNoise, uTime: time, uMap: { value: map }, uTint: { value: new Color() }, uFocus: { value: new Vector3() } },
  vertexShader: `attribute vec3 aSeed;varying vec3 vC,vWP;uniform float uTime;uniform sampler2D uMap;uniform vec3 uFocus;${NOISE}
  float H(vec2 q){return texture2D(uMap,q/2000.+.5).r;}
  void main(){
    float S=170.;vec2 q=aSeed.xy*S;q=uFocus.xz+mod(q-uFocus.xz+S*.5,S)-S*.5;
    float h=H(q);vec2 t=q-vec2(0.,400.);float slope=abs(H(q+vec2(4.,0.))-h)+abs(H(q+vec2(0.,4.))-h);
    float ok=step(4.5,h)*step(slope,4.)*(1.-step(length(t),500.)*step(abs(atan(t.x,-t.y)),1.5));
    float r=distance(q,uFocus.xz);ok*=1.-smoothstep(S*.32,S*.5,r);
    float patchy=n3(vec3(q*.03,8.));float flower=step(.62,aSeed.z)*smoothstep(.42,.6,patchy);
    float s=(.75+.95*fract(aSeed.z*7.))*ok*(.7+.6*patchy);
    vec3 p=position;float a=aSeed.z*40.;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
    p*=vec3(s,s*(flower>.5?1.15:1.),s);p.x+=sin(uTime*2.+q.x*.3+q.y*.2)*.16*p.y;
    vWP=vec3(q.x,h-.05,q.y)+p;
    vec3 g=mix(vec3(.10,.27,.05),mix(vec3(.42,.60,.13),vec3(.80,.74,.30),smoothstep(.4,.75,n3(vec3(q*.05,2.)))),clamp(position.y*.9+patchy*.3-.1,0.,1.));
    float k=fract(aSeed.z*31.);vec3 f=k<.4?vec3(.92,.20,.14):k<.7?vec3(.97,.95,.88):k<.87?vec3(.95,.72,.18):vec3(.50,.38,.80);
    vC=mix(g,f,flower*step(.6,position.y));
    gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.);}`,
  fragmentShader: `varying vec3 vC,vWP;uniform vec3 uHaze,uTint;uniform float uTime;${NOISE}${CLOUD_SHADE}${HAZE_GLSL}void main(){gl_FragColor=vec4(haze(vC*uTint*cloudShade(vWP.xz),vWP),1.);
  #include <colorspace_fragment>
  }`,
})

const SCREEN = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
/** Speed blur: smears outward from the rider, who stays sharp. Writes square roots, so that 8 bits are enough for the brush pass. */
export const blurMaterial = () => new ShaderMaterial({
  depthTest: false, uniforms: { uMap: { value: null }, uCentre: { value: new Vector3(0.5, 0.45, 1) }, uAmount: { value: 0 } },
  vertexShader: SCREEN,
  fragmentShader: `varying vec2 vUv;uniform sampler2D uMap;uniform vec3 uCentre;uniform float uAmount;
  void main(){vec2 d=vUv-uCentre.xy;float r=length(d*vec2(uCentre.z,1.));float a=uAmount*smoothstep(.16,.62,r);
    vec3 c=vec3(0.);float j=fract(sin(dot(vUv,vec2(12.9,78.2)))*43758.5);
    for(int i=0;i<9;i++)c+=texture2D(uMap,vUv-d*a*(float(i)+j)/9.).rgb;gl_FragColor=vec4(sqrt(min(c/9.,1.)),1.);}`,
})
/**
 * Oil paint. Sampling is first pushed along a slow flow field, which drags colour into strokes.
 * A Kuwahara filter then flattens each dab but keeps its edges, blending where two dabs meet, and bristle marks sit on top.
 */
export const oilMaterial = () => new ShaderMaterial({
  depthTest: false, uniforms: { uMap: { value: null }, uPx: { value: new Vector3() }, uKeep: { value: new Vector3() } },
  vertexShader: SCREEN,
  fragmentShader: `varying vec2 vUv;uniform sampler2D uMap;uniform vec3 uPx,uKeep;
  float h(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){
    vec2 p=vUv/uPx.xy;
    // The rider keeps finer strokes, so her face and hands stay readable.
    float calm=smoothstep(.17,.32,length((vUv-uKeep.xy)*vec2(uPx.y/uPx.x,1.))/uKeep.z);
    float a=n(p*.010)*7.;vec2 dir=vec2(cos(a),sin(a));mat2 R=mat2(dir.x,dir.y,-dir.y,dir.x);
    vec2 q=vec2(dot(p,dir),dot(p,vec2(-dir.y,dir.x)));
    float bristle=n(q*vec2(.09,.55)),dabs=n(q*vec2(.07,.21)+40.);
    vec2 uv=vUv+(R*vec2((dabs-.5)*5.,(bristle-.5)*3.))*uPx.xy*mix(0.,1.,calm);
    vec2 sx=dir*uPx.xy*mix(.8,1.7,calm),sy=vec2(-dir.y,dir.x)*uPx.xy*mix(.8,1.,calm);
    // Four overlapping 3x3 corners of one 5x5 patch, so the shared samples are read once.
    vec3 m[4],v[4];for(int k=0;k<4;k++){m[k]=vec3(0.);v[k]=vec3(0.);}
    for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec3 c=texture2D(uMap,uv+sx*float(i)+sy*float(j)).rgb,d=c*c;
      if(i<=0&&j<=0){m[0]+=c;v[0]+=d;}if(i>=0&&j<=0){m[1]+=c;v[1]+=d;}if(i<=0&&j>=0){m[2]+=c;v[2]+=d;}if(i>=0&&j>=0){m[3]+=c;v[3]+=d;}}
    vec3 best=vec3(0.);float total=0.;
    for(int k=0;k<4;k++){vec3 mk=m[k]/9.,vk=abs(v[k]/9.-mk*mk);float e=vk.r+vk.g+vk.b,w=1./(1e-4+e*e*4e3+e*.3);best+=mk*w;total+=w;}
    best/=total;
    float vig=1.-.22*smoothstep(.45,.95,length(vUv-.5)*1.25);
    best=mix(vec3(dot(best,vec3(.3,.59,.11))),best,1.06);
    best*=1.+((bristle-.5)*.10+(dabs-.5)*.07)*mix(.3,1.,calm);
    gl_FragColor=vec4(best*best*vig,1.);
    #include <colorspace_fragment>
  }`,
})

/** Soft round lights: street lamps, and fireflies that wander over the meadows. */
export const lightsMaterial = (size: number, wander: number) => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: time, uNight: NIGHT },
  vertexShader: `uniform float uTime,uNight;varying float vA;void main(){vec3 p=position;float k=p.x*1.7+p.z*2.3;
    p+=vec3(sin(uTime*.7+k),sin(uTime*1.1+k*2.)*.6,cos(uTime*.6+k*3.))*${wander.toFixed(2)};
    vec4 v=modelViewMatrix*vec4(p,1.);vA=smoothstep(.3,.9,uNight)${wander > 0 ? '*(.4+.6*sin(uTime*2.3+k*5.))*(1.-smoothstep(60.,150.,-v.z))' : ''};
    gl_Position=projectionMatrix*v;gl_PointSize=min(${size.toFixed(1)}*projectionMatrix[1][1]*400./-v.z,90.)+1.5;}`,
  fragmentShader: 'varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;float g=exp(-r*r*5.)*.6+smoothstep(.28,.1,r);gl_FragColor=vec4(vec3(1.,.62,.22)*g*max(vA,0.)*smoothstep(1.,.7,r),1.);}',
})

import { AdditiveBlending, Color, DepthTexture, FloatType, LessEqualCompare, Matrix4, ShaderChunk, WebGLRenderTarget, DataTexture, DoubleSide, MeshToonMaterial, RedFormat, ShaderMaterial, Vector3, type Side, type Texture, DataUtils, HalfFloatType, LinearFilter, RGFormat, RepeatWrapping } from 'three'
import { rng } from './noise'

export const time = { value: 0 }

/** Everything that changes with the time of day. Materials share these uniforms. */
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
type Mood = { sun: Vector3; haze: string; low: Vector3; high: Vector3; lit: Vector3; mid: Vector3; shade: Vector3; sea: Vector3; light: string; power: number; sky: string; ground: string; fill: number; night: number; mist: number }
export const MOODS = {
  day: { sun: v(0.55, 0.62, 0.42), haze: '#b5d9ee', low: v(0.4, 0.71, 0.89), high: v(0.02, 0.2, 0.6), lit: v(1, 0.975, 0.93), mid: v(0.72, 0.79, 0.89), shade: v(0.4, 0.49, 0.66), sea: v(1, 1, 1), light: '#fff0cf', power: 2.65, sky: '#b9d4ff', ground: '#8fa05c', fill: 1.25, night: 0, mist: 0.2 },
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
const steps = new DataTexture(Uint8Array.from({ length: 128 }, (_, i) => {
  const x = i / 127, s = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  return 40 + 62 * s(0, 0.46) + 100 * s(0.47, 0.6) + 53 * s(0.66, 0.95)
}), 128, 1, RedFormat)
steps.minFilter = steps.magFilter = LinearFilter
steps.needsUpdate = true

// The whole island casts shadows once per mood into one map, so far hills, woods and streets keep their shade.
const FAR = 4096
export const farShadow = new WebGLRenderTarget(FAR, FAR); farShadow.depthTexture = new DepthTexture(FAR, FAR, FloatType)
farShadow.depthTexture.compareFunction = LessEqualCompare; farShadow.depthTexture.magFilter = farShadow.depthTexture.minFilter = LinearFilter
/** Where the detailed shadows around the rider are centred, and how strong shadows are. */
export const NEAR = new Vector3()
export const farMatrix = new Matrix4()
const shadeU = { uFar: { value: farShadow.depthTexture }, uFarM: { value: farMatrix }, uNear: { value: NEAR } }
const FAR_SHADE = `uniform highp sampler2DShadow uFar;uniform mat4 uFarM;uniform vec3 uNear;
float farShade(vec3 wp,vec3 n){vec3 c=(uFarM*vec4(wp+n*1.1,1.)).xyz;if(any(greaterThan(abs(c-.5),vec3(.499))))return 1.;
 float s=0.;for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*1.3/4096.;s+=texture(uFar,vec3(c.xy+o,c.z-.0006));}return s*.25;}
`
const LIGHTS = ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n{float k=smoothstep(105.,150.,distance(vWP,uNear));if(k>0.)directLight.color*=mix(1.,farShade(vWP,normalize(vWN)),k);}')

type PaintOptions = { lib?: string; color?: string; vertexColors?: boolean; scale?: number; strength?: number; code?: string; vertex?: string; vertexVaryings?: string; side?: Side; haze?: boolean; glow?: string }

/** Cel-shaded material with visible brush dabs, placed in world space. `code` can repaint `c` from `vWP` and `vWN`. */
export function paint({ lib = '', color = '#ffffff', vertexColors = false, scale = 1, strength = 0.16, code = '', vertex = '', vertexVaryings = '', side, haze = true, glow = '' }: PaintOptions = {}) {
  const m = new MeshToonMaterial({ color, vertexColors, gradientMap: steps })
  if (side !== undefined) m.side = side
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time
    s.uniforms.uNoise = uNoise
    s.uniforms.uNight = NIGHT
    s.uniforms.uMist = MIST
    s.uniforms.uHaze = { value: HAZE }
    s.uniforms.uSun = { value: SUN }
    s.uniforms.uLow = { value: LOW }
    if (haze) Object.assign(s.uniforms, shadeU)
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
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;varying vec3 vWN;uniform float uTime,uNight;uniform vec3 uHaze,uSun,uLow;\n' + vertexVaryings.replace(/attribute[^;]*;/g, '') + NOISE + CLOUD_SHADE + HAZE_GLSL + (haze ? FAR_SHADE : '') + lib)
      .replace('#include <lights_fragment_begin>', haze ? LIGHTS : '#include <lights_fragment_begin>')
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

/** The colour of open grass, shared by the land and the blades that grow on it. */
const GRASS = `vec3 grassAt(vec2 q){float big=f3(vec3(q*.011,1.)),mid=f3(vec3(q*.06,4.));
 vec3 g=mix(vec3(.10,.27,.045),vec3(.27,.43,.10),dab(big)*.75+big*.25);g=mix(g,vec3(.45,.53,.17),smoothstep(.50,.76,mid)*.55);
 return g*mix(vec3(1.),vec3(1.22,1.08,.72),smoothstep(.45,.7,n3(vec3(q*.021,12.))));}
`
export const TERRAIN_LIB = GRASS
export const TERRAIN_CODE = /* glsl */ `
 vec2 q=vWP.xz;float y=vWP.y;
 float big=f3(vec3(q*.011,1.)),mid=f3(vec3(q*.06,4.)),fine=f3(vec3(q*.45,2.));
 vec3 grass=grassAt(q);
 // Farm strips on the gentle slopes.
 float farm=smoothstep(.56,.6,n3(vec3(q*.0062,9.)))*smoothstep(.9,.95,wn.y)*smoothstep(10.,16.,y);
 vec2 fr=mat2(.86,.5,-.5,.86)*q;vec2 id=floor(fr/vec2(58.,36.));float k=h31(vec3(id,3.));
 vec3 crop=k<.3?vec3(.80,.62,.20):k<.55?vec3(.36,.52,.13):k<.75?vec3(.62,.66,.22):vec3(.50,.34,.55);
 crop*=.88+.12*step(.5,fract(fr.y*.28));
 vec2 e=abs(fract(fr/vec2(58.,36.))-.5);crop=mix(crop,vec3(.17,.34,.10),step(.472,max(e.x,e.y)));
 grass=mix(grass,crop,farm);
 // Flowers show up when you fly low.
 float fl=step(.84,n3(vec3(q*4.5,6.)))*smoothstep(.5,.62,n3(vec3(q*.03,8.)))*(1.-farm);
 grass=mix(grass,mix(vec3(.95,.85,.55),vec3(.93,.45,.42),step(.5,n3(vec3(q*.09,1.)))),fl*.7*smoothstep(90.,150.,distance(vWP,cameraPosition))*(1.-smoothstep(260.,480.,distance(vWP,cameraPosition))));
 c=grass*(.80+.30*fine+.16*n3(vec3(q*2.3,5.)));
 // Cliffs are laid down in layers, with cracks and mossy ledges.
 float bed=vWP.y*.75+f3(vWP*.05)*6.+f3(vWP*.31)*1.3,layer=n3(vec3(floor(bed)*7.3,q*.03)),crack=min(abs(n3(vWP*vec3(.55,.16,.55))-.5),abs(n3(vWP*vec3(1.3,.5,1.3)+9.)-.5)*1.3);
 vec3 rock=mix(vec3(.30,.25,.24),vec3(.70,.60,.48),clamp(layer*.75+f3(vWP*vec3(.3,.9,.3))*.5-.12,0.,1.));
 rock*=.62+.38*smoothstep(0.,.16,fract(bed));rock*=.74+.26*smoothstep(.0,.06,crack);rock*=.84+.32*n3(vWP*vec3(2.1,3.4,2.1));
 rock=mix(rock,vec3(.24,.32,.12),smoothstep(.48,.66,wn.y+(fine-.5)*.3)*.7);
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
/** Plaster, brick patches and weather stains on walls. */
export const WALL_CODE = /* glsl */ `
 float near=1.-smoothstep(120.,420.,distance(vWP,cameraPosition));if(near>0.&&abs(wn.y)<.4){
 float u=dot(vWP,vec3(-wn.z,0.,wn.x)),sum=c.r+c.g+c.b;float pale=smoothstep(1.1,1.5,sum);
 c*=1.-.16*near*pale*smoothstep(.5,.85,n3(vec3(u*1.1,vWP.y*.16,3.)));
 c*=.94+.12*near*n3(vec3(u*3.1,vWP.y*3.1,1.));
 vec2 br=vec2(u*1.9,vWP.y*4.2);br.x+=.5*mod(floor(br.y),2.);vec2 bf=abs(fract(br)-.5);float gap=step(.44,bf.x)+step(.40,bf.y);
 float bare=smoothstep(.77,.80,n3(vec3(u*.34,vWP.y*.42,floor(vWP.x*.03)+floor(vWP.z*.03)))+.12*n3(vec3(br*1.3,2.))-.05)*pale;
 vec3 brick=mix(vec3(.50,.26,.17),vec3(.66,.38,.24),h31(vec3(floor(br),4.)))*(gap>.5?1.25:1.);c=mix(c,brick,bare*near*.75);}
`
/** Window glass with thin bars, a gradient of sky and a slanting streak of light. */
export const PANE_CODE = /* glsl */ `
 vec3 V=normalize(cameraPosition-vWP);float u=dot(vWP,vec3(-wn.z,0.,wn.x));float face=1.-abs(dot(V,wn));
 c=mix(c,uLow*.75,(.12+.55*face*face)*(1.-uNight*.8));c+=uLow*.28*smoothstep(.55,.75,n3(vec3((u+vWP.y)*.7,3.,1.)))*(1.-uNight);
`
/** Sunlight glowing through leaves. */
export const LEAF_CODE = /* glsl */ `
 vec3 V=normalize(cameraPosition-vWP);float thru=pow(max(dot(-V,uSun),0.),3.);
 c*=1.+vec3(.9,.75,.1)*thru*(1.-uNight);c*=.86+.28*n3(vWP*.9);c*=mix(1.,cloudShade(vWP.xz),.7);
`
export const ROOF_CODE = /* glsl */ `
 float near=1.-smoothstep(90.,320.,distance(vWP,cameraPosition));
 if(abs(wn.y)<.97&&near>0.){vec2 h=normalize(vec2(-wn.z,wn.x)+1e-5);float u=dot(vWP.xz,h)*2.3,y=vWP.y*2.3;u+=.5*mod(floor(y),2.);
 float row=fract(y),arc=abs(fract(u)-.5);c*=1.-near*(.34*smoothstep(.30,.0,row+arc*arc*1.1)+.20*smoothstep(.40,.5,arc));
 c*=1.+near*.16*smoothstep(.5,.9,row);c*=mix(1.,.80+.42*h31(vec3(floor(u),floor(y),2.)),near*.8);}
 c=mix(c,vec3(.36,.40,.20),.35*smoothstep(.62,.8,n3(vWP*.33)));
`

export function waterMaterial(map: Texture) {
  return new ShaderMaterial({
    uniforms: { ...shadeU, uMirror: { value: null as Texture | null }, uMirrorM: { value: new Matrix4() }, uMirrorOn: { value: 0 }, uMid: { value: MID }, uNoise, uMist: MIST, uTime: time, uHaze: { value: HAZE }, uMap: { value: map }, uSun: { value: SUN }, uSea: { value: SEA }, uLow: { value: LOW }, uLit: { value: LIT } },
    vertexShader: 'varying vec3 vWP;void main(){vWP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.);}',
    fragmentShader: `varying vec3 vWP;uniform float uTime;uniform vec3 uHaze,uSun,uSea,uLow,uLit;uniform sampler2D uMap;
    ${NOISE}${HAZE_GLSL}
    ${FAR_SHADE}uniform sampler2D uMirror;uniform mat4 uMirrorM;uniform float uMirrorOn;uniform vec3 uMid;
    float swell(vec2 q){return n3(vec3(q*vec2(.05,.085)+uTime*.10,uTime*.13))*1.5+n3(vec3(q*vec2(.17,.29)-uTime*.2,uTime*.25))*.55+n3(vec3(q*vec2(.62,.95)+uTime*.35,uTime*.4))*.17;}
    void main(){
      vec2 q=vWP.xz;float d=distance(vWP,cameraPosition);vec3 V=normalize(cameraPosition-vWP);
      vec2 uv=q/2000.+.5;vec2 in2=step(abs(uv-.5),vec2(.499));
      float land=mix(-32.,texture2D(uMap,uv*(500./501.)+.5/501.).r,in2.x*in2.y);
      float e=.35+d*.004,w=swell(q),wx=swell(q+vec2(e,0.)),wz=swell(q+vec2(0.,e));
      float flatten=1./(1.+d*.006);vec3 n=normalize(vec3((w-wx)/e*.55*flatten,1.,(w-wz)/e*.55*flatten));
      float a=clamp(w/2.2,0.,1.);
      vec3 deep=vec3(.012,.13,.30),blue=vec3(.03,.30,.50),shoal=vec3(.13,.60,.60);
      vec3 c=mix(deep,blue,smoothstep(.25,.75,a)*.8+.2*smoothstep(.4,.7,n3(vec3(q*.004,2.))));
      c=mix(c,shoal,smoothstep(-15.,-1.,land+a*3.));c+=vec3(.0,.10,.09)*smoothstep(.55,.9,a);c*=uSea;
      c*=mix(.62,1.,farShade(vWP,vec3(0.,1.,0.)));
      float fres=.03+.97*pow(1.-max(dot(V,n),0.),4.2);vec3 R=reflect(-V,n);
      vec3 mir=mix(uLow,uMid,smoothstep(.1,.6,R.y)*.4);
      if(uMirrorOn>.5){vec4 m=uMirrorM*vec4(vWP,1.);vec2 o=n.xz*vec2(.55,1.1)*min(1.,18./d+.25);vec3 s=texture2D(uMirror,clamp(m.xy/m.w+o,.002,.998)).rgb;mir=min(s,vec3(1.6));}
      c=mix(c,mir,clamp(fres,0.,1.)*.82);
      // White dabs on the wave crests, and a glittering path to the sun.
      float crest=smoothstep(.70,.95,a)*smoothstep(.56,.72,n3(vec3(q*vec2(.7,1.5),uTime*.35))*.6+n3(vec3(q*vec2(1.9,3.4),uTime*.5))*.4);c=mix(c,uLit,crest*.8*(1.-smoothstep(120.,800.,d)));
      float g=pow(max(dot(R,uSun),0.),90.);c+=uLit*(smoothstep(.2,.7,g)*1.1+g*.35);
      float shore=land+sin(uTime*.7+n3(vec3(q*.03,1.))*7.)*.35,lace=n3(vec3(q*.8,uTime*.15))*.6+n3(vec3(q*2.1,uTime*.2))*.4;
      float foam=smoothstep(-1.6,-.4,shore+lace*1.4-.7)+.7*smoothstep(.45,.0,abs(shore+2.6+a*1.6-.8))*smoothstep(.3,.6,lace)+.4*smoothstep(.4,0.,abs(shore+5.2+a*2.))*smoothstep(.45,.7,lace);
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
    p.xyz+=n*((f3(p.xyz*.045)-.5)*17.+(n3(p.xyz*.16)-.5)*4.);
    float x=aCloud.x+uTime*2.2;p.x+=mod(x+1500.,3000.)-1500.-aCloud.x;
    vH=(p.y-aCloud.y)/aCloud.w;vN=n;vWP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader: `varying vec3 vWP,vN;varying float vH;uniform float uTime;uniform vec3 uHaze,uSun,uLit,uMid,uShade;${NOISE}${HAZE_GLSL}
  void main(){
    vec3 V=normalize(cameraPosition-vWP),n=normalize(vN+(vec3(f3(vWP*.09),f3(vWP*.09+20.),f3(vWP*.09+40.))-.5)*1.7);
    float rim=max(dot(normalize(vN),V),0.)+(f3(vWP*.13)-.5)*.5;if(smoothstep(.02,.50,rim)<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*.9+.05)discard;
    float l=dot(n,uSun)*.5+vH*.55+.12;
    vec3 c=mix(mix(uShade,uMid,.35),uMid,smoothstep(-.05,.34,l));c=mix(c,uLit*1.06,smoothstep(.32,.66,l));c+=uLit*.35*pow(max(dot(-V,uSun),0.),6.)*(1.-smoothstep(.1,.5,rim));
    gl_FragColor=vec4(haze(c,vWP),1.);
    #include <colorspace_fragment>
  }`,
})

/** Lit windows and lamps come on toward night. Panes painted lighter than #365870 are the ones with someone home. */
export const GLOW = 'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.60,.22)*1.75,uNight*step(.1,vColor.g));'

/** Grass and flowers that wrap around the camera in a square of `size` metres, planted on the land by the vertex shader. */
export const meadowMaterial = (map: Texture, size: number, tall: number) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...sky, ...shadeU, uNoise, uTime: time, uMap: { value: map }, uTint: { value: new Color() }, uFocus: { value: new Vector3() } },
  vertexShader: `attribute vec3 aSeed;varying vec3 vC,vWP;varying float vS;uniform float uTime;uniform sampler2D uMap;uniform vec3 uFocus;${NOISE}${GRASS}${FAR_SHADE}
  float H(vec2 q){return texture2D(uMap,(q/2000.+.5)*(500./501.)+.5/501.).r;}
  void main(){
    float S=${size.toFixed(1)};vec2 q=aSeed.xy*S;q=uFocus.xz+mod(q-uFocus.xz+S*.5,S)-S*.5;
    float h=H(q);vec2 t=q-vec2(0.,400.);float slope=abs(H(q+vec2(4.,0.))-h)+abs(H(q+vec2(0.,4.))-h);
    float ok=step(4.5,h)*step(slope,4.2)*(1.-step(length(t),500.)*step(abs(atan(t.x,-t.y)),1.5));
    float r=distance(q,uFocus.xz);ok*=1.-smoothstep(S*.34,S*.5,r);
    if(ok<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
    float patchy=n3(vec3(q*.03,8.)),drift=n3(vec3(q*.11,5.));float flower=step(.70,aSeed.z)*smoothstep(.40,.58,patchy)*smoothstep(.35,.55,drift);
    float s=(.65+.8*fract(aSeed.z*7.))*ok*(.65+.7*patchy)*${tall.toFixed(2)};
    vec3 p=position;float a=aSeed.z*40.;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
    p*=vec3(s,s*(flower>.5?1.2:1.),s);
    // Gusts roll over the field, and the grass parts below the broom.
    float gust=n3(vec3(q*.035-vec2(uTime*.55,0.),uTime*.1));p.x+=(sin(uTime*2.+q.x*.3+q.y*.2)*.10+gust*.55-.15)*p.y;
    vec2 off=q-uFocus.xz;float low=smoothstep(9.,2.,uFocus.y-h)*smoothstep(5.,.5,length(off));p.xz+=normalize(off+.01)*low*p.y*1.3;p.y*=1.-.45*low;
    vWP=vec3(q.x,h-.05,q.y)+p;
    vec3 base=grassAt(q),tip=mix(base*1.36+vec3(.035,.035,.02),vec3(.66,.62,.32),smoothstep(.5,.8,n3(vec3(q*.05,2.)))*.5);
    vec3 g=mix(base*.62,tip,clamp(position.y*1.1+gust*.25-.12,0.,1.))*(.85+.3*fract(aSeed.z*53.));
    float k=n3(vec3(q*.045,21.))*.7+fract(aSeed.z*31.)*.3;vec3 f=k<.33?vec3(.90,.17,.12):k<.52?vec3(.98,.96,.90):k<.68?vec3(.97,.74,.18):vec3(.52,.40,.85);
    vC=mix(g,f,flower*step(.56,position.y));vS=mix(.42,1.,farShade(vWP,vec3(0.,1.,0.)));
    gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.);}`,
  fragmentShader: `varying vec3 vC,vWP;varying float vS;uniform vec3 uHaze,uTint,uSun;uniform float uTime,uNight;${NOISE}${CLOUD_SHADE}${HAZE_GLSL}void main(){
    float thru=pow(max(dot(normalize(vWP-cameraPosition),uSun),0.),3.)*(1.-uNight);
    gl_FragColor=vec4(haze(vC*uTint*vS*(1.+thru*vec3(.45,.4,.1))*cloudShade(vWP.xz),vWP),1.);
  #include <colorspace_fragment>
  }`,
})

/** The foamy wake she draws when she skims the sea. */
export const wakeMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uNoise, uTime: time, uLit: { value: LIT }, uHaze: { value: HAZE }, uMist: MIST },
  vertexShader: 'attribute vec3 aFoam;varying vec3 vK,vWP;void main(){vK=aFoam;vWP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 vK,vWP;uniform float uTime;uniform vec3 uLit,uHaze;${NOISE}${HAZE_GLSL}
  void main(){float e=abs(vK.x),l=n3(vWP*vec3(1.6,1.,1.6))*.6+n3(vWP*vec3(4.,1.,4.))*.4;
    float edge=smoothstep(.55,.9,e)*smoothstep(1.,.93,e),core=smoothstep(.5,0.,e)*(1.-vK.y);
    float a=(edge*.9+core)*smoothstep(vK.y*.75,vK.y*.75+.3,l+.12)*vK.z*(1.-vK.y)*smoothstep(0.,.09,vK.y);gl_FragColor=vec4(haze(uLit,vWP),clamp(a,0.,1.)*.9);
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

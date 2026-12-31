import { DepthTexture, FloatType, HalfFloatType, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type Material, type Texture, type WebGLRenderer } from 'three'
import type { Level } from './quality'
import { SUN, blurMaterial, oilMaterial } from './paint'

const vertexShader = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const pass = (uniforms: Record<string, unknown>, fragmentShader: string) => {
  const u = Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }]))
  return new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader, fragmentShader: 'varying vec2 vUv;' + fragmentShader })
}
const DEPTH = `uniform sampler2D uDepth;uniform vec2 uLens,uClip;
float zAt(vec2 uv){float d=textureLod(uDepth,uv,0.).r;return uClip.x*uClip.y/(uClip.y-d*(uClip.y-uClip.x));}
vec3 posAt(vec2 uv){float z=zAt(uv);return vec3((uv*2.-1.)*uLens*z,-z);}
`
/** Soft contact shadows: how much nearby shapes close in on each point. */
const ao = pass({ uDepth: null, uLens: new Vector2(), uClip: new Vector2(), uPx: new Vector2() }, `${DEPTH}uniform vec2 uPx;
  void main(){
    vec3 p=posAt(vUv);if(-p.z>1400.){gl_FragColor=vec4(1.);return;}
    vec3 r=posAt(vUv+vec2(uPx.x,0.))-p,l=p-posAt(vUv-vec2(uPx.x,0.)),t=posAt(vUv+vec2(0.,uPx.y))-p,b=p-posAt(vUv-vec2(0.,uPx.y));
    vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
    float spin=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,sum=0.;
    for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,a=spin+float(i)*2.4,R=mix(.25,5.,k*k)-p.z*.006*k;
      vec2 o=vec2(cos(a),sin(a))*R/(uLens*-p.z)*.5;float len=length(o/uPx);o*=min(1.,70./len);
      vec3 v=posAt(vUv+o)-p;float d=dot(v,v);sum+=max(0.,dot(v,n)/sqrt(d+1e-4)-.12)*R*R/(R*R+d);}
    gl_FragColor=vec4(pow(clamp(1.-sum/14.*2.6,0.,1.),1.3));}`)
/** Keeps what should glow, and in alpha the open sky around the sun for the light shafts. */
const bright = pass({ uMap: null, uDepth: null, uSunAt: new Vector3(), uAspect: 1 }, `uniform sampler2D uMap,uDepth;uniform vec3 uSunAt;uniform float uAspect;
  void main(){vec3 c=min(texture2D(uMap,vUv).rgb,vec3(4.));float l=max(c.r,max(c.g,c.b));
    float open=step(.99999,textureLod(uDepth,vUv,0.).r),near=exp(-6.*dot((vUv-uSunAt.xy)*vec2(uAspect,1.),(vUv-uSunAt.xy)*vec2(uAspect,1.)));
    gl_FragColor=vec4(c*smoothstep(.82,1.5,l),open*near*uSunAt.z*min(l,1.2));}`)
const spread = pass({ uMap: null, uDir: new Vector2() }, `uniform sampler2D uMap;uniform vec2 uDir;
  void main(){vec4 c=texture2D(uMap,vUv)*.2;float w=.2;for(int i=1;i<7;i++){float k=exp(-float(i*i)/14.)*.2;c+=(texture2D(uMap,vUv+uDir*float(i)*1.5)+texture2D(uMap,vUv-uDir*float(i)*1.5))*k;w+=2.*k;}gl_FragColor=c/w;}`)
/** Develops the frame: speed blur, contact shadows, glow, light shafts and a painter's colour grade. Writes square roots into 8 bits. */
const develop = pass({ uMap: null, uAo: null, uGlow: null, uDepth: null, uLens: new Vector2(), uClip: new Vector2(), uCentre: new Vector3(), uAmount: 0, uSunAt: new Vector3(), uPx: new Vector2() }, `${DEPTH}
  uniform sampler2D uMap,uAo,uGlow;uniform vec3 uCentre,uSunAt;uniform float uAmount;uniform vec2 uPx;
  void main(){
    vec2 d=vUv-uCentre.xy;float r=length(d*vec2(uCentre.z,1.)),a=uAmount*smoothstep(.16,.62,r),j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 c=vec3(0.);if(a<.0005)c=min(texture2D(uMap,vUv).rgb,vec3(4.));else{for(int i=0;i<16;i++)c+=min(texture2D(uMap,vUv-d*a*(float(i)+j)/16.).rgb,vec3(4.));c/=16.;}
    float z=zAt(vUv),ao=0.,w=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 o=vUv+vec2(x,y)*uPx*1.3;float k=exp(-abs(zAt(o)-z)/(.02*z+.05));ao+=texture2D(uAo,o).r*k;w+=k;}
    ao=mix(1.,ao/max(w,1e-3),exp(-z/420.));c*=mix(vec3(.34,.33,.46),vec3(1.),ao);
    c+=texture2D(uGlow,vUv).rgb*.42;
    if(uSunAt.z>.01){float s=0.;for(int i=0;i<20;i++)s+=texture2D(uGlow,mix(vUv,uSunAt.xy,(float(i)+j)/20.*.92)).a;c+=vec3(1.,.86,.62)*s/20.*.34*uSunAt.z;}
    // Deeper darks lean blue, lights lean warm, and colour is a little richer.
    float l=dot(c,vec3(.25,.62,.13));c=mix(vec3(l),c,1.16);c*=mix(vec3(.88,.95,1.12),vec3(1.03,1.,.95),smoothstep(.02,.55,l));
    c=max(c,0.);c=c*(1.+.10*c)/(1.+.16*max(c-.55,0.));c=mix(c,c*c*(3.-2.*min(c,1.)),.22);
    gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);}`)
/** Which way the edges run at each point, which steers the brush along them. */
const edges = pass({ uMap: null, uPx: new Vector2() }, `uniform sampler2D uMap;uniform vec2 uPx;
  void main(){vec3 a=texture2D(uMap,vUv+uPx*vec2(-1,-1)).rgb,b=texture2D(uMap,vUv+uPx*vec2(0,-1)).rgb,c=texture2D(uMap,vUv+uPx*vec2(1,-1)).rgb,d=texture2D(uMap,vUv+uPx*vec2(-1,0)).rgb,e=texture2D(uMap,vUv+uPx*vec2(1,0)).rgb,f=texture2D(uMap,vUv+uPx*vec2(-1,1)).rgb,g=texture2D(uMap,vUv+uPx*vec2(0,1)).rgb,h=texture2D(uMap,vUv+uPx).rgb;
    vec3 x=(c+2.*e+h-a-2.*d-f)*.25,y=(f+2.*g+h-a-2.*b-c)*.25;gl_FragColor=vec4(dot(x,x),dot(y,y),dot(x,y),1.);}`)
/**
 * The brush. Each dab is a stretched disc laid along the edges around it (an anisotropic Kuwahara filter):
 * eight overlapping petals are averaged and the calmest ones win, so colour is flattened into strokes and outlines stay crisp.
 */
const brush = pass({ uMap: null, uEdge: null, uPx: new Vector3(), uKeep: new Vector3() }, `uniform sampler2D uMap,uEdge;uniform vec3 uPx,uKeep;
  float h(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){
    vec2 p=vUv/uPx.xy;float calm=smoothstep(.15,.30,length((vUv-uKeep.xy)*vec2(uPx.y/uPx.x,1.))/uKeep.z);
    float a=n(p*.006)*6.3;vec2 flow=vec2(cos(a),sin(a));
    vec3 t=texture2D(uEdge,vUv).rgb+4e-4*vec3(flow.y*flow.y,flow.x*flow.x,-flow.x*flow.y);
    float s=sqrt((t.x-t.y)*(t.x-t.y)+4.*t.z*t.z),l1=.5*(t.x+t.y+s),A=s/(t.x+t.y+1e-7);
    vec2 g=vec2(l1-t.y,t.z);g=dot(g,g)>1e-14?normalize(g):vec2(0.,1.);vec2 dir=vec2(-g.y,g.x);
    float R=mix(uPx.z*.4,uPx.z,calm);mat2 M=mat2(dir*R*(1.+A*1.1),g*R/(1.+A*.9));
    vec4 m[8];vec3 v[8];for(int k=0;k<8;k++){m[k]=vec4(0.);v[k]=vec3(0.);}
    for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){vec2 q=vec2(i,j)/3.3;float e=dot(q,q);if(e>1.02)continue;
      vec3 c=texture2D(uMap,vUv+M*q*uPx.xy).rgb;float w[8];float sum=0.,z;vec2 x=q*1.6,o=.33-.95*x*x;
      z=max(0.,x.y+o.x);sum+=w[0]=z*z;z=max(0.,-x.x+o.y);sum+=w[2]=z*z;z=max(0.,-x.y+o.x);sum+=w[4]=z*z;z=max(0.,x.x+o.y);sum+=w[6]=z*z;
      x=.70711*vec2(x.x-x.y,x.x+x.y);o=.33-.95*x*x;
      z=max(0.,x.y+o.x);sum+=w[1]=z*z;z=max(0.,-x.x+o.y);sum+=w[3]=z*z;z=max(0.,-x.y+o.x);sum+=w[5]=z*z;z=max(0.,x.x+o.y);sum+=w[7]=z*z;
      float f=exp(-1.6*e)/max(sum,1e-4);for(int k=0;k<8;k++){float u=w[k]*f;m[k]+=vec4(c*u,u);v[k]+=c*c*u;}}
    vec4 best=vec4(0.);for(int k=0;k<8;k++){vec3 c=m[k].rgb/max(m[k].w,1e-5),q=abs(v[k]/max(m[k].w,1e-5)-c*c);float w=1./(1.+pow(900.*(q.r+q.g+q.b),4.));best+=vec4(c*w,w);}
    vec3 c=best.w>1e-9?best.rgb/best.w:texture2D(uMap,vUv).rgb;
    // Paint relief: fine bristle lines that follow the same flow.
    vec2 b=vec2(dot(p,flow),dot(p,vec2(-flow.y,flow.x)));float line=n(b*vec2(.05,.5))-.5,dab=n(b*vec2(.045,.15)+40.)-.5;
    c*=1.+(line*.008+dab*.05)*mix(.25,1.,calm);
    c*=1.-.16*smoothstep(.5,.98,length(vUv-.5)*1.25);
    gl_FragColor=vec4(c*c,1.);
    #include <colorspace_fragment>
  }`)

/** Every step between the drawn scene and the finished picture. */
export function pipeline(gl: WebGLRenderer) {
  const quad = new Mesh(new PlaneGeometry(2, 2)), flat = new Scene(), eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false; flat.add(quad)
  const draw = (m: Material, to: WebGLRenderTarget | null) => { quad.material = m; gl.setRenderTarget(to); gl.render(flat, eye) }
  const buffer = (depthBuffer = false, type: typeof HalfFloatType | undefined = HalfFloatType) => new WebGLRenderTarget(4, 4, { ...(type ? { type } : {}), depthBuffer })
  const scene = buffer(true), out = buffer(false, undefined), shade = buffer(false, undefined), glow = [buffer(), buffer()], edge = [buffer(), buffer()], light = { blur: blurMaterial(), oil: oilMaterial() }
  scene.depthTexture = new DepthTexture(4, 4, FloatType)
  const sun = new Vector3(), size = new Vector2()
  let key = ''
  const set = (m: ShaderMaterial, values: Record<string, Texture | number | null>) => { for (const k in values) m.uniforms[k].value = values[k] }
  return {
    draw,
    /** The target to draw the scene into, sized for the level. */
    target(q: Level) {
      gl.getDrawingBufferSize(size)
      const w = Math.round(size.x * q.scale), h = Math.round(size.y * q.scale), k = [w, h, q.samples, q.fx].join()
      if (k !== key) {
        key = k; scene.dispose(); scene.samples = q.samples; scene.setSize(w, h); out.setSize(w, h)
        const half = q.fx ? 2 : 1e6, s = (d: number) => [Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d))] as const
        shade.setSize(...s(half)); for (const g of glow) g.setSize(...s(half * 2)); for (const e of edge) e.setSize(...s(half))
      }
      return scene
    },
    /** Paints the scene to the screen. `focus` is the rider's place on screen and `near` how much of it she fills. */
    paint(q: Level, cam: PerspectiveCamera, focus: Vector3, near: number, speed: number, power: number) {
      const w = scene.width, h = scene.height, m = Math.min(size.x, size.y)
      if (q.fx) {
        const tan = Math.tan((cam.fov * Math.PI) / 360)
        sun.copy(cam.position).addScaledVector(SUN, 1000).applyMatrix4(cam.matrixWorldInverse); const front = sun.z < 0 ? Math.min(1, -sun.z / 400) : 0
        sun.applyMatrix4(cam.projectionMatrix); sun.set(sun.x / 2 + 0.5, sun.y / 2 + 0.5, 0); sun.z = front * Math.max(0, 1 - Math.max(0, Math.hypot(sun.x - 0.5, sun.y - 0.5) - 0.5) * 1.6) * power
        if (!sun.z) sun.x = sun.y = 0.5
        for (const p of [ao, develop]) { set(p, { uDepth: scene.depthTexture }); p.uniforms.uLens.value.set(tan * cam.aspect, tan); p.uniforms.uClip.value.set(cam.near, cam.far) }
        ao.uniforms.uPx.value.set(1 / shade.width, 1 / shade.height); draw(ao, shade)
        set(bright, { uMap: scene.texture, uDepth: scene.depthTexture, uAspect: cam.aspect }); bright.uniforms.uSunAt.value.copy(sun); draw(bright, glow[0])
        for (const d of [1, 2.4]) { set(spread, { uMap: glow[0].texture }); spread.uniforms.uDir.value.set(d / glow[0].width, 0); draw(spread, glow[1]); set(spread, { uMap: glow[1].texture }); spread.uniforms.uDir.value.set(0, d / glow[0].height); draw(spread, glow[0]) }
        set(develop, { uMap: scene.texture, uAo: shade.texture, uGlow: glow[0].texture, uAmount: speed }); develop.uniforms.uCentre.value.set(focus.x, focus.y, cam.aspect); develop.uniforms.uSunAt.value.copy(sun); develop.uniforms.uPx.value.set(1 / shade.width, 1 / shade.height); draw(develop, out)
        set(edges, { uMap: out.texture }); edges.uniforms.uPx.value.set(1 / w, 1 / h); draw(edges, edge[0])
        set(spread, { uMap: edge[0].texture }); spread.uniforms.uDir.value.set(0.7 / edge[0].width, 0); draw(spread, edge[1]); set(spread, { uMap: edge[1].texture }); spread.uniforms.uDir.value.set(0, 0.7 / edge[0].height); draw(spread, edge[0])
        set(brush, { uMap: out.texture, uEdge: edge[0].texture }); brush.uniforms.uPx.value.set(1 / size.x, 1 / size.y, Math.max(2, m / 200)); brush.uniforms.uKeep.value.set(focus.x, focus.y + 0.02, near); draw(brush, null)
      } else {
        const { blur, oil } = light, b = Math.max(1, m / 560)
        set(blur, { uMap: scene.texture, uAmount: speed }); blur.uniforms.uCentre.value.set(focus.x, focus.y, cam.aspect); draw(blur, out)
        set(oil, { uMap: out.texture }); oil.uniforms.uPx.value.set(b / size.x, b / size.y, 0); oil.uniforms.uKeep.value.set(focus.x, focus.y + 0.02, near); draw(oil, null)
      }
    },
  }
}

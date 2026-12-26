// Shared GLSL. Every surface is lit by the same analytic sky, so changing the mood relights everything.
export const COMMON = /* glsl */`
precision highp float;
uniform float uTime, uClip, uVoice, uWake;
uniform vec3 uZen, uMid, uHor, uSun, uSea, uCBack, uCTop, uCLow, uSunDir, uLamp, uLampCol;
uniform highp sampler2D tNoise, tFbm;
#define TAU 6.2831853
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
// noise is worked out once, in BAKE below, and looked up from then on: the same values at a fraction of the work
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);vec4 k=texelFetch(tNoise,ivec2(i)&255,0);return mix(mix(k.x,k.y,f.x),mix(k.z,k.w,f.x),f.y);}
float fbm(vec2 p){return textureLod(tFbm,p/32.+.5,0.).r;}
vec3 env(vec3 d,float r){
  float h=d.y;
  vec3 c=mix(uHor,uMid,smoothstep(0.,.34+r*.2,h));c=mix(c,uZen,smoothstep(.16,.95,h));
  c=mix(c,uSea+uHor*.12,smoothstep(.04,-.30-r*.4,h));
  float s=max(dot(d,uSunDir),0.);
  return c*.86+uSun*(pow(s,mix(260.,5.,sqrt(r)))*mix(5.,.55,r)+pow(s,4.)*.35);
}
// gold leaf: strong coloured mirror, a warm key from the visitor's own lamp, and cloud-like break-up so it never looks flat
vec3 gold(vec3 N,vec3 V,vec3 P,float r){
  vec3 R=reflect(-V,N);vec3 F0=vec3(1.,.66,.25);float f=pow(1.-max(dot(N,V),0.),5.);
  vec3 F=F0+(1.-F0)*f;
  float br=.55+.9*smoothstep(.25,.75,vn(R.xy*3.1+R.z*2.+vec2(uTime*.03,0.)));
  vec3 e=env(R,r)*br;
  vec3 L=uLamp-P;float d2=dot(L,L);L/=sqrt(d2);vec3 H=normalize(L+V);
  float nh=max(dot(N,H),0.),nl=max(dot(N,L),0.);
  float at=1./(1.+d2*.045);
  vec3 k=uLampCol*at*(pow(nh,mix(190.,26.,r))*3.2+pow(nh,9.)*.65+nl*.32);
  return F*(e*1.15+k)+F0*vec3(.10,.055,.02);
}
// ground-gold glitter: every grain is a tiny mirror with its own tilt
float glint(vec2 uv,vec3 H,float scale,float dens){
  float s=0.;
  for(int l=0;l<2;l++){
    vec2 g=uv*scale*(l==0?1.:1.93)+float(l)*17.3;vec2 id=floor(g);vec3 r=h32(id);vec2 c=fract(g)-.5-(r.xy-.5)*.5;
    if(r.z<dens){vec2 n=(h32(id+3.7).xy-.5)*.9;float a=dot(n-H.xy,n-H.xy);
      s+=exp(-a*70.)*smoothstep(.36,.05,length(c))*(.5+.5*sin(uTime*(1.+r.x*2.6)+r.y*40.));}
  }
  return s;
}
void clipSea(vec3 w){if(w.y<uClip)discard;}
`;
// the four corners of every noise cell, and five layers of that noise summed over a field 32 cells wide
export const BAKE = /* glsl */`precision highp float;varying vec2 vUv;uniform float uSum;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float w(vec2 i){return h21(mod(i+128.,256.)-128.);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){
  if(uSum<.5){vec2 i=floor(gl_FragCoord.xy);gl_FragColor=vec4(w(i),w(i+vec2(1,0)),w(i+vec2(0,1)),w(i+vec2(1,1)));return;}
  vec2 p=(vUv-.5)*32.;float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.1;a*=.5;}gl_FragColor=vec4(s,0.,0.,1.);}`;
export const FS = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export const SKY = {
  v: /* glsl */`varying vec3 vD;void main(){vec4 w=modelMatrix*vec4(position,1.);vD=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z=gl_Position.w*.99999;}`,
  f: COMMON + /* glsl */`varying vec3 vD;uniform float uStars,uVeil;
  float star(vec3 d,float s,float th){vec3 q=d*s;vec3 id=floor(q);vec3 f=fract(q)-.5;float r=h21(id.xy+id.z*31.7);if(r<th)return 0.;
    vec3 o=(h32(id.xy+id.z*7.3)-.5)*.5;float k=length(f-o);float tw=.6+.4*sin(uTime*(1.+r*3.)+r*90.);return smoothstep(.12,.0,k)*tw*(r-th)/(1.-th)*2.2;}
  void main(){vec3 d=normalize(vD);float h=d.y;
    vec3 c=mix(uHor,uMid,smoothstep(0.,.36,h));c=mix(c,uZen,smoothstep(.17,.92,h));
    float s=max(dot(d,uSunDir),0.);
    // light spreads along the horizon, then up in slow fans
    c+=uSun*(pow(s,7.)*.16+pow(s,40.)*.20+pow(s,700.)*.9);
    c+=uHor*exp(-abs(h)*16.)*.10;
    vec2 a=vec2(atan(d.x,-d.z),h);
    float fan=vn(vec2(atan(d.x,max(h-.02,.0)+.02)*7.+uTime*.02,uTime*.03))*vn(vec2(atan(d.x,max(h,0.)+.02)*17.-uTime*.03,3.));
    c+=uSun*fan*pow(s,3.)*.34*smoothstep(-.02,.2,h);
    // high silk cirrus
    vec2 p=d.xz/(max(h,.0)+.22);float ci=fbm(p*vec2(.75,2.3)+vec2(uTime*.006,0.)+fbm(p*1.5)*.9);
    ci=smoothstep(.50,.92,ci)*smoothstep(.03,.24,h);c=mix(c,mix(uCTop,uCBack,pow(s,2.)),ci*.50);
    // veils of light
    float ve=fbm(vec2(a.x*2.6+fbm(vec2(a.x*1.3,uTime*.02))*2.,uTime*.03));float vb=smoothstep(.20,.42,h)*smoothstep(1.,.5,h);
    c+=(uMid*1.25+uSun*.07)*pow(ve,3.)*1.25*vb*uVeil*(.7+.5*sin(h*36.+ve*22.));
    float sv=smoothstep(.10,.55,h)*uStars;
    if(sv>.003){vec3 e=d;float m=smoothstep(.35,.0,abs(dot(d,normalize(vec3(.55,.35,.55)))))*fbm(d.xy*5.+d.z*3.);
      c+=(star(e,70.,.945)+star(e,130.,.955)*.8+star(e,34.,.965)*1.7)*sv*mix(vec3(.8,.92,1.),vec3(1.,.86,.62),h21(floor(d.xy*40.)));
      c+=mix(uMid,vec3(.9,.85,1.),.35)*m*m*sv*.38;}
    gl_FragColor=vec4(c*uWake,1.);}`
};

export const CLOUD = {
  v: /* glsl */`attribute vec4 aA;attribute vec4 aB;varying vec2 vUv;varying vec4 vB;varying vec3 vW;varying float vNear;uniform float uTime;
  // aA: xyz, width. aB: tile, haze, flip, phase
  void main(){float ph=aB.w;vec3 c=aA.xyz;c.x+=sin(uTime*.018+ph*9.)*aA.w*.07;c.y+=sin(uTime*.05+ph*5.)*aA.w*.006;
    vec2 q=position.xy*vec2(aB.z,1.);vUv=uv;vB=aB;vec4 w=vec4(c+vec3(q.x*aA.w,(position.y+.5)*aA.w*.625,0.),1.);vW=w.xyz;vec4 m=viewMatrix*w;vNear=-m.z;gl_Position=projectionMatrix*m;}`,
  f: COMMON + /* glsl */`uniform sampler2D tMap;varying vec2 vUv;varying vec4 vB;varying vec3 vW;varying float vNear;
  void main(){clipSea(vW);vec2 u=vUv;
    u+=(vec2(fbm(u*4.+vec2(uTime*.02,vB.w*9.)),fbm(u*4.+vec2(5.,uTime*.018+vB.w*4.)))-.5)*.022*smoothstep(0.,.25,u.y);
    if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)discard;
    float t=floor(vB.x+.5);vec2 uv=(vec2(t>2.5?t-3.:t,t>2.5?0.:1.)+clamp(u,.004,.996))/vec2(3.,2.);
    vec4 s=texture2D(tMap,uv);if(s.a<.004)discard;
    float toSun=pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),6.);
    vec3 c=uCBack*pow(s.r,1.15)*(1.15+1.9*toSun)+uCTop*pow(s.g,1.35)*.95+uCLow*(s.b*.42+.14);
    c=mix(c,uHor*.92+uSun*toSun*.25,vB.y);
    float a=s.a*smoothstep(1.2,7.,vNear)*smoothstep(-.05,.9+vB.y,vW.y);
    gl_FragColor=vec4(c*uWake*a,a);}`
};

export const ISLE = {
  v: /* glsl */`varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  f: COMMON + /* glsl */`uniform sampler2D tMap;uniform float uHaze,uFlip;varying vec2 vUv;varying vec3 vW;
  void main(){clipSea(vW);vec2 u=vUv;if(uFlip>.5)u.x=1.-u.x;vec4 s=texture2D(tMap,u,-.5);if(s.a<.01)discard;
    // carved edges and leaves are lifted a touch against their own blur, so the gardens stay clear at a distance
    vec4 far=texture2D(tMap,u,2.);s.rgb=clamp(s.rgb+(s.rgb-far.rgb)*.42*smoothstep(.7,1.,far.a),0.,1.);
    vec3 c=s.rgb*s.rgb;float l=dot(c,vec3(.3,.6,.1));
    c=mix(c,c*c*1.6,.45);
    vec3 lit=mix(uCLow*.75+uZen*.18,uCBack*1.05+uCTop*.22,smoothstep(.02,.62,l));
    c*=lit*2.1;c+=uCBack*pow(l,3.)*.30;
    float hz=uHaze+smoothstep(.50,.10,u.y)*.45;c=mix(c,uHor*.86+uCTop*.06,clamp(hz,0.,.92));
    float a=s.a*smoothstep(.04,.34,u.y);gl_FragColor=vec4(c*uWake*a,a);}`
};

export const SEA = {
  v: /* glsl */`uniform mat4 uRM;varying vec3 vW;varying vec4 vR;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vR=uRM*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
  f: COMMON + /* glsl */`uniform sampler2D tRef;uniform vec4 uDrop[6];varying vec3 vW;varying vec4 vR;uniform float uGlow;
  float H(vec2 p){float t=uTime;return vn(p*.55+vec2(t*.10,t*.16))*.62+vn(p*1.45-vec2(t*.17,-t*.12))*.27+vn(p*3.7+vec2(t*.3,t*.22))*.11;}
  void main(){vec3 V=cameraPosition-vW;float D=length(V);V/=D;vec2 p=vW.xz;
    float e=.06+D*.004;float h0=H(p);vec2 g=vec2(H(p+vec2(e,0.))-h0,H(p+vec2(0.,e))-h0)/e;
    float amp=.105/(1.+D*.035);vec2 n=g*amp;float ring=0.;
    for(int i=0;i<6;i++){vec4 d=uDrop[i];if(d.z<=0.)continue;float r=length(p-d.xy),k=d.w;float w=(r-k*2.1);float a=exp(-w*w*1.8)*exp(-k*.62)*d.z;n+=normalize(p-d.xy+1e-4)*cos(w*7.)*a*.11;ring+=a*pow(max(cos(w*7.),0.),4.);}
    // the envelope breathes slow circles into the water; recitation makes them brighter
    float r0=length(p-vec2(0.,.2));float bw=sin(r0*3.1-uTime*1.25)*exp(-r0*.30);n+=normalize(p+1e-4)*bw*(.010+.05*uVoice);
    vec3 N=normalize(vec3(-n.x,1.,-n.y));
    vec2 uv=vR.xy/vR.w;uv+=n*vec2(.85,1.25)/(1.+D*.012);uv=clamp(uv,.002,.998);
    vec3 R=texture2D(tRef,uv).rgb;R=mix(R,texture2D(tRef,clamp(uv+vec2(0.,.012),.002,.998)).rgb,.4);
    float f=.10+.90*pow(1.-max(dot(N,V),0.),3.2);
    vec3 c=mix(uSea*uWake,R,clamp(f*1.02+.12,0.,1.));
    vec3 L=reflect(-V,N);float s=max(dot(L,normalize(uSunDir+vec3(0.,-.01,0.))),0.);
    c+=uSun*uWake*(pow(s,420.)*2.6+pow(s,40.)*.16);
    float gl=glint(p*1.0,vec3(n*9.+.0,1.),2.6,.35)*exp(-abs(p.x)*.10)*smoothstep(60.,6.,D);c+=uSun*uWake*gl*1.5;
    c+=uSun*uGlow*exp(-r0*.75)*(.12+.30*max(bw,0.))*(1.+uVoice*2.);
    c*=mix(.52,1.,smoothstep(2.5,16.,D));
    c+=uSun*ring*.55;
    float fog=1.-exp(-D*D*.00006);c=mix(c,(uHor*1.02+uSun*.10*pow(max(dot(-V,uSunDir),0.),8.))*uWake,fog*.92);
    gl_FragColor=vec4(c,1.);}`
};

// layered sun-medallion (shamsa) and lace: relief gold on open air
export const LEAF = {
  v: /* glsl */`varying vec2 vUv;varying vec3 vW;varying mat3 vT;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vT=mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz));gl_Position=projectionMatrix*viewMatrix*w;}`,
  f: COMMON + /* glsl */`uniform sampler2D tMap;uniform float uMirror,uLit,uAlpha,uDraw,uRad;varying vec2 vUv;varying vec3 vW;varying mat3 vT;
  void main(){clipSea(vW);vec2 u=vUv;float sx=1.;if(uMirror>.5){u.x=abs(u.x*2.-1.);sx=vUv.x<.5?-1.:1.;}
    vec3 t=texture2D(tMap,u).rgb;if(t.b<.004)discard;
    // hair-thin gold: its slopes are read a little softer than its outline, so a distant wire is a line and not a row of beads
    vec2 n2=(texture2D(tMap,u,1.2).rg*255.-128.)/127.;n2.x*=sx;vec3 N=normalize(vT*normalize(vec3(n2*1.15,sqrt(max(.04,1.-dot(n2,n2))))));
    vec3 V=normalize(cameraPosition-vW);vec3 c=gold(N,V,vW,.22);
    // backlight wraps thin strands
    float th=1.-t.b*.5;float sun=pow(max(dot(-V,uSunDir),0.),18.);
    c=c*1.12+uSun*(uLit*(.22+.75*uVoice)+sun*.20)*(.45+.8*max(n2.y,0.));
    vec3 H=vec3((uLamp.xy-vW.xy)*.05+V.xy*.4,1.);c+=vec3(1.,.86,.55)*glint(vUv*uRad,H,26.,.5)*2.2;
    float a=t.b*uAlpha;
    if(uDraw<1.){vec2 q=vUv-.5;float an=atan(q.x,q.y)/TAU+.5;float rr=length(q)*2.;float k=rr*.6+h11(floor(an*16.))*.25;a*=smoothstep(k-.12,k,uDraw*1.12);c+=uSun*1.3*smoothstep(.12,0.,abs(uDraw*1.12-k-.03));}
    gl_FragColor=vec4(c*uWake*a,a);}`
};

export const STONE = {
  v: /* glsl */`attribute float aG;varying vec3 vN,vW;varying float vG;varying vec2 vUv;void main(){vUv=uv;vG=aG;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
  f: COMMON + /* glsl */`varying vec3 vN,vW;varying float vG;
  void main(){clipSea(vW);vec3 N=normalize(vN),V=normalize(cameraPosition-vW);if(dot(N,V)<0.)N=-N;
    vec3 c;if(vG>.5){c=gold(N,V,vW,.16);}
    else{ // alabaster: soft wrap light, light bleeding through from behind, faint veins
      float ve=smoothstep(.46,.54,fbm(vW.xy*1.7+vW.z+fbm(vW.yx*2.6)*1.6));vec3 al=mix(vec3(.96,.90,.83),vec3(.80,.70,.64),(1.-abs(ve*2.-1.))*.5);
      vec3 amb=mix(uSea+uHor*.35,uMid*.5+uCTop*.4,N.y*.5+.5);float bk=max(dot(N,uSunDir)*.5+.5,0.);
      vec3 L=normalize(uLamp-vW);float at=1./(1.+dot(uLamp-vW,uLamp-vW)*.03);
      c=al*(amb*.62+uSun*(pow(bk,2.)*.62+.10)+uLampCol*max(dot(N,L)*.6+.4,0.)*at*.5);
      float f=pow(1.-max(dot(N,V),0.),4.);c+=env(reflect(-V,N),.35)*(.05+f*.75);
      c*=mix(.55,1.,smoothstep(0.,1.6,vW.y));}
    float D=length(cameraPosition-vW);gl_FragColor=vec4(c*uWake*smoothstep(.2,1.4,D),smoothstep(.2,1.4,D));}`
};

export const DOOR = {
  v: LEAF.v,
  f: COMMON + /* glsl */`uniform sampler2D tMap;uniform float uSide,uGlowD;varying vec2 vUv;varying vec3 vW;varying mat3 vT;uniform vec2 uDim;
  void main(){clipSea(vW);
    // leaf outline: a pointed arch shared by the pair; uDim = (leaf height, springing) in leaf widths
    float X=uSide>0.?vUv.x:1.-vUv.x,Y=vUv.y*uDim.x-uDim.y;float lim=Y>0.?length(vec2(X+.345,Y)):X+.345;float ed=1.352-lim;if(ed<0.)discard;
    vec3 t=texture2D(tMap,vec2(vUv.x,vUv.y*uDim.x*.5)).rgb;vec2 n2=(t.rg*255.-128.)/127.;float m=t.b;
    if(Y>0.){float k=abs(ed-.030)-.026;m=mix(1.,m,smoothstep(0.,.006,k));n2=mix(vec2((ed-.030)*26.*(uSide>0.?1.:-1.),(ed-.030)*20.),n2,step(0.,k));}
    float a=smoothstep(.25,.7,m);
    vec3 N=normalize(vT*normalize(vec3(n2*1.2,sqrt(max(.04,1.-dot(n2,n2))))));if(!gl_FrontFacing)N=-N;vec3 V=normalize(cameraPosition-vW);
    vec3 c=gold(N,V,vW,.24)*.8;
    vec3 H=vec3((uLamp.xy-vW.xy)*.08+V.xy*.4,1.);c+=vec3(1.,.82,.5)*glint(vUv*vec2(1.,uDim.x),H,34.,.45)*1.6;
    // light standing behind the lattice
    float mid=exp(-pow(X*1.35,2.)-pow((vUv.y-.46)*2.2,2.));
    vec3 g=uSun*(.10+.62*mid*mid)*uGlowD*(1.-.35*smoothstep(.0,.9,Y));
    gl_FragColor=vec4(c*a+g*(1.-a)*.85,a+(1.-a)*.0);}`
};

export const DUST = {
  v: /* glsl */`attribute vec3 aS;varying float vA;varying vec3 vC;uniform float uTime,uPx,uWake,uRise;uniform vec3 uSun,uCam;uniform vec4 uPtr;
  void main(){vec3 p=position;float t=uTime*(.10+aS.x*.16);
    p+=vec3(sin(t*1.7+aS.y*40.),cos(t*1.3+aS.z*30.)*.6+uTime*(.03+.05*aS.y)*1.,sin(t+aS.x*50.))*vec3(.9,.7,.9);
    vec3 b=vec3(34.,13.,40.);p=mod(p-uCam+b*.5,b)+uCam-b*.5;p.y=mod(p.y+.2,11.)+.05;
    vec3 d=p-uPtr.xyz;float l=length(d);p+=normalize(d+1e-3)*uPtr.w*1.1*exp(-l*l*.55);
    vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float z=-m.z;
    float tw=pow(.5+.5*sin(uTime*(1.2+aS.x*3.)+aS.z*60.),3.);gl_PointSize=clamp(uPx*(.020+.050*aS.x*aS.x)/z*(1.+tw*.6),1.,26.);
    vA=(.18+.82*tw)*smoothstep(.4,2.5,z)*smoothstep(26.,9.,z)*uWake;vC=mix(uSun*1.6,vec3(1.,.93,.75),aS.y*.6);}`,
  f: /* glsl */`precision highp float;varying float vA;varying vec3 vC;void main(){vec2 q=gl_PointCoord-.5;float r=dot(q,q)*4.;float a=exp(-r*7.)+.25*exp(-r*2.2)*(1.-r);if(r>1.)discard;gl_FragColor=vec4(vC*a*vA*1.7,0.);}`
};

export const PETAL = {
  v: /* glsl */`attribute vec4 aP;attribute float aK;varying vec2 vUv;varying float vL,vK,vA;uniform float uTime;uniform vec3 uCam;
  mat3 R(vec3 a,float t){float c=cos(t),s=sin(t);vec3 k=a*(1.-c);return mat3(k.x*a.x+c,k.x*a.y+s*a.z,k.x*a.z-s*a.y,k.y*a.x-s*a.z,k.y*a.y+c,k.y*a.z+s*a.x,k.z*a.x+s*a.y,k.z*a.y-s*a.x,k.z*a.z+c);}
  void main(){float ph=aP.w*6.28;float t=uTime*(.5+.4*fract(aP.w*7.));vec3 p=aP.xyz;p.y-=uTime*(.16+.14*fract(aP.w*3.));p.x+=sin(t*.6+ph)*1.1+uTime*.12;p.z+=cos(t*.4+ph)*.6;
    vec3 b=vec3(26.,10.5,26.);vec3 c0=vec3(uCam.x,5.2,uCam.z-7.);p=mod(p-c0+b*.5,b)+c0-b*.5;
    vec3 l=position;l.z+=(l.x*l.x*.8+l.y*l.y*.35);mat3 r=R(normalize(vec3(sin(ph),1.,cos(ph*2.))),t*1.3+ph);vec3 n=r*vec3(0.,0.,1.);l=r*l;vL=n.y;vUv=uv;vK=aK;
    vec4 m=viewMatrix*vec4(p+l*.17,1.);vA=smoothstep(4.,7.,-m.z)*smoothstep(0.,.4,p.y)*smoothstep(22.,14.,-m.z);gl_Position=projectionMatrix*m;}`,
  f: COMMON + /* glsl */`varying vec2 vUv;varying float vL,vK,vA;void main(){vec2 q=vUv*2.-1.;q.y=q.y*.5+.5;float w=.62*sin(3.1416*pow(q.y,.72))*(1.-.25*q.y);if(abs(q.x)>w)discard;
    vec3 a=vK<.6?vec3(1.,.90,.84):vec3(1.,.80,.56);float vein=1.-.22*smoothstep(.05,.0,abs(q.x));
    vec3 c=a*vein*(uCTop*.45+uCBack*(.35+.5*abs(vL))+uSun*.22);gl_FragColor=vec4(c*uWake*vA,vA);}`
};

// lit lamps that drift over the water (24:35, a lamp within glass)
export const LAMP = {
  v: /* glsl */`attribute vec4 aP;varying vec3 vN,vW;varying float vY,vS;uniform float uTime;void main(){float s=aP.w;vec3 c=aP.xyz;c.y+=sin(uTime*.4+s*40.)*.22;vS=s;vec3 p=position*(.55+.5*fract(s*5.))+c;vY=position.y;vW=p;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  f: COMMON + /* glsl */`varying vec3 vN,vW;varying float vY,vS;void main(){clipSea(vW);vec3 N=normalize(vN),V=normalize(cameraPosition-vW);if(dot(N,V)<0.)N=-N;float f=max(dot(N,V),0.);
    bool cap=vY>.30||vY<-.34||abs(vY+.02)<.022;vec3 c;if(cap)c=gold(N,V,vW,.2);else{float fl=.85+.15*sin(uTime*(5.+vS*3.)+vS*50.);c=vec3(1.,.62,.24)*(.55+2.6*pow(f,2.2))*fl+env(reflect(-V,N),.05)*.25*(1.-f);}
    gl_FragColor=vec4(c*mix(.55,1.,uWake),1.);}`
};
export const HALO = {
  v: /* glsl */`attribute vec4 aP;varying vec2 vUv;varying float vS;varying vec3 vW;uniform float uTime,uSize;void main(){float s=aP.w;vec3 c=aP.xyz;c.y+=sin(uTime*.4+s*40.)*.22;vS=s;vUv=uv;vec4 m=viewMatrix*vec4(c,1.);vW=c;m.xy+=position.xy*uSize*(.6+.5*fract(s*5.));gl_Position=projectionMatrix*m;}`,
  f: COMMON + /* glsl */`varying vec2 vUv;varying float vS;varying vec3 vW;uniform float uI;void main(){clipSea(vW);vec2 q=vUv*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=(exp(-r*14.)*.5+exp(-r*4.)*.22)*(1.-r);gl_FragColor=vec4(vec3(1.,.60,.24)*a*uI*(.85+.15*sin(uTime*6.+vS*50.)),0.);}`
};

/* ---------- the envelope ---------- */
const FGV = /* glsl */`varying vec2 vUv;varying vec3 vW;varying mat3 vT;`;
export const ENV_V = FGV + /* glsl */`uniform float uTh,uK;uniform float uFlap;
  void main(){vUv=uv;vec3 p=position,T=vec3(1.,0.,0.),B=vec3(0.,1.,0.);
    if(uFlap>.5){float s=-position.y;float a=uTh,k=uK;float A=a+k*s;
      vec2 q=abs(k)<1e-3?vec2(-cos(a)*s,sin(a)*s):vec2(-(sin(A)-sin(a))/k,-(cos(A)-cos(a))/k);
      p=vec3(position.x,q.x,q.y+position.z);B=vec3(0.,cos(A),-sin(A));}
    vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;mat3 M=mat3(modelMatrix);T=normalize(M*T);B=normalize(M*B);vT=mat3(T,B,cross(T,B));gl_Position=projectionMatrix*viewMatrix*w;}`;
export const ENV_F = COMMON + FGV + /* glsl */`uniform sampler2D tMap,tLiner;uniform float uPart,uOpen,uSheen,uFade;
  // uPart 0 back, 1 pocket, 2 flap
  vec3 silk(vec2 p,vec3 N,vec3 V,vec3 T,vec3 B){
    float w=vn(p*vec2(260.,30.))*.5+vn(p*vec2(30.,260.))*.5;float da=smoothstep(.44,.56,fbm(p*3.2+fbm(p*2.)*1.3));
    vec3 base=mix(vec3(.004,.100,.082),vec3(.006,.124,.098),da);base*=.78+.44*w;
    vec3 L=normalize(uLamp-vW);float at=1./(1.+dot(uLamp-vW,uLamp-vW)*.05);
    vec3 H=normalize(L+V);float an=pow(max(1.-pow(dot(H,normalize(T+B*.4)),2.),0.),26.);
    vec3 c=base*(uCTop*.55+uMid*.55+uLampCol*at*(max(dot(N,L),0.)*1.6+.25));
    c+=vec3(.10,.55,.40)*an*at*.34*(.92+.12*da);
    float f=pow(1.-max(dot(N,V),0.),3.);c+=env(reflect(-V,N),.6)*f*.35;return c;}
  void main(){
    if(vW.y<.004)discard;// it rises out of the sea
    vec2 px=(vUv-vec2(.5,1.))*vec2(1.5,1.);// x -.75...75, y -1..0
    vec3 N0=vT[2],V=normalize(cameraPosition-vW);bool front=gl_FrontFacing;
    bool inside=(uPart<.5)||(uPart>1.5&&!front);
    vec4 t;float m;vec3 c;float a=1.;
    if(uPart>.5&&uPart<1.5){ // pocket: cut the throat so the lining shows
      float x=abs(px.x)/.75;float th=.36*(1.-pow(x,1.25));float d=-px.y-th;if(d<0.)discard;
      t=texture2D(tMap,vUv);m=max(t.b,smoothstep(.020,.016,d)*step(x,.985));if(d<.020)t.rg=vec2(.5,.5+.3*(d-.010)/.010);else if(d<.036)m*=0.;
    }else if(uPart>1.5){t=texture2D(tMap,vUv);m=t.b;}
    if(inside){
      vec2 q=vec2(px.x,px.y)*1.35;vec3 l=texture2D(tLiner,q).rgb;vec2 n2=(l.rg*255.-128.)/127.;vec3 N=normalize(vT*vec3(n2,1.));if(!front)N=-N;if(!front)N0=-N0;
      vec3 rose=vec3(.20,.018,.050)*(.7+.5*fbm(px*9.));
      vec3 L=normalize(uLamp-vW);float at=1./(1.+dot(uLamp-vW,uLamp-vW)*.05);
      c=rose*(uCTop*.6+uLampCol*at*(max(dot(N0,L),0.)+.3)*1.3);
      c=mix(c,gold(N,V,vW,.3)*1.25,l.b*.95);
      if(uPart<.5){c*=mix(1.,.45,smoothstep(-.05,-.45,px.y));c+=uSun*uOpen*(.7+.6*exp(px.y*3.))*exp(-pow(px.x*1.7,2.))*.85;}
      if(uPart>1.5){float e=.012;c*=.9;}
    }else{
      vec2 n2=(t.rg*255.-128.)/127.;vec3 N=normalize(vT*normalize(vec3(n2*1.15,sqrt(max(.05,1.-dot(n2,n2))))));
      float rim=min(min(.75-abs(px.x),1.+px.y),uPart<1.5?-px.y+.03:1.);float kp=uPart>1.5?1.:max(smoothstep(.034,.030,rim),uPart>.5?1.-smoothstep(.030,.034,-px.y-.36*(1.-pow(abs(px.x)/.75,1.25))):0.);
      float em=m*(1.-kp);m*=kp;c=silk(px,normalize(mix(N0,N,em*.8)),V,vT[0],vT[1]);
      {vec3 Lk=normalize(uLamp-vW+vec3(0.,2.,0.));c*=1.+em*clamp((dot(N,Lk)-dot(N0,Lk))*2.6,-.6,1.4);c+=vec3(.16,.46,.36)*em*pow(max(dot(N,normalize(Lk+V)),0.),22.)*.30;}
      // gold sits proud of the silk and casts a small shadow
      float sh=uPart>1.5?texture2D(tMap,vUv+vec2(-.0022,.0035)).b:0.;c*=1.-.5*sh*(1.-m);
      vec3 g=gold(N,V,vW,.20);
      vec3 L=normalize(uLamp-vW);vec3 Hv=normalize(L+V);vec3 Ht=vec3(dot(Hv,vT[0]),dot(Hv,vT[1]),dot(Hv,vT[2]));
      float sp=glint(px,Ht,95.,.85);g+=vec3(1.,.83,.50)*sp*7.*m;
      c+=vec3(1.,.80,.45)*glint(px+3.,Ht,62.,.10)*1.8*(1.-m);// stray gold flecks on the silk
      c=mix(c,g,m);
      // a slow band of light crosses the gold
      float sw=px.x*.8+px.y*.6-uSheen;c+=vec3(1.,.78,.42)*exp(-sw*sw*46.)*(m*1.5+.05);
      if(uPart>.5&&uPart<1.5){float x=abs(px.x);float fl=-px.y-(.655-.62*x*1.0);c*=mix(1.,.55,exp(-max(fl,0.)*22.)*(1.-uOpen)*step(x,.75));}
    }
    // sunlight behind the paper edge
    vec2 eg=min(vec2(.75-abs(px.x),min(-px.y,1.+px.y)),1.);if(uPart<1.5)c+=uSun*exp(-min(eg.x,eg.y)*70.)*.5;
    c*=uFade;gl_FragColor=vec4(c*a*uFade,a*uFade);}`;

export const SEAL_F = COMMON + FGV + /* glsl */`uniform sampler2D tMap;uniform float uBurn,uFade,uHot;
  void main(){vec3 t=texture2D(tMap,vUv).rgb;if(t.b<.3||vW.y<.004)discard;vec2 n2=(t.rg*255.-128.)/127.;vec3 N=normalize(vT*normalize(vec3(n2*1.1,sqrt(max(.05,1.-dot(n2,n2))))));vec3 V=normalize(cameraPosition-vW);
    vec3 c=gold(N,V,vW,.17);vec3 L=normalize(uLamp-vW),Hv=normalize(L+V);c+=vec3(1.,.85,.5)*glint(vUv,vec3(dot(Hv,vT[0]),dot(Hv,vT[1]),1.),44.,.5)*2.5;
    vec2 q=vUv-.5;float r=length(q)*2.;c*=mix(.72,1.05,smoothstep(1.,.7,r));
    // light gathers in the engraved star before it opens
    float en=smoothstep(.12,.55,length(n2));c+=uSun*uHot*(en*3.+.5+exp(-r*r*5.)*2.4);
    float k=fbm(vUv*7.)*.62+(1.-r)*.30+h21(floor(vUv*170.))*.08;float b=k-uBurn*1.12;if(b<0.)discard;c+=vec3(1.,.62,.20)*smoothstep(.07,0.,b)*step(.001,uBurn)*9.;
    gl_FragColor=vec4(c*uFade,uFade);}`;

export const GLOW_F = COMMON + /* glsl */`varying vec2 vUv;uniform float uI,uRays;void main(){vec2 q=vUv*2.-1.;float r=length(q);if(r>1.)discard;float an=atan(q.y,q.x);
    float ray=pow(vn(vec2(an*5.+uTime*.12,uTime*.2)),2.)*1.4+pow(vn(vec2(an*13.-uTime*.2,4.)),3.)*1.6;float g=exp(-r*r*9.)*1.1+exp(-r*3.6)*.42*mix(1.,ray+.2,uRays);
    gl_FragColor=vec4((uSun*.9+vec3(.12,.07,.02))*g*(1.-r)*(1.-r)*uI*1.5,0.);}`;
export const PLAIN_V = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

/* ---------- the letter ---------- */
export const PAGE_V = FGV + /* glsl */`uniform float uCurl;void main(){vUv=uv;vec3 p=position;p.z+=sin(uv.x*3.1416)*uCurl;vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;mat3 M=mat3(modelMatrix);vec3 T=normalize(M*vec3(1.,0.,0.)),B=normalize(M*vec3(0.,1.,0.));vT=mat3(T,B,cross(T,B));gl_Position=projectionMatrix*viewMatrix*w;}`;
export const PAGE_F = COMMON + FGV + /* glsl */`uniform sampler2D tCorner,tEdge,tCrown,tMedal;uniform vec2 uSize;uniform float uTile,uKind,uFade,uLight,uSpine,uCrownOn,uHide;uniform vec2 uPtrPx;
  // uKind 0 night page, 1 pearl page (its outer face is the cover)
  vec2 gx,gy; // how far p moves from one screen pixel to the next. Given to every lookup by hand: left to itself the GPU guesses wrongly along the edge of each piece and leaves a hairline there
  vec4 frame(vec2 p,vec2 S,float K){ // p in px from the top-left; returns normal.xy, mask, band depth in texels
    vec2 s=vec2(1.);vec2 q=p;if(q.x>S.x*.5){q.x=S.x-q.x;s.x=-1.;}if(q.y>S.y*.5){q.y=S.y-q.y;s.y=-1.;}
    vec2 u=q/K*768.,a=gx*s/K,b=gy*s/K;vec3 t=vec3(.5,.5,0.);vec2 n=vec2(0.);
    if(u.x<768.&&u.y<768.){t=textureGrad(tCorner,vec2(u.x,768.-u.y)/768.,a*vec2(1.,-1.),b*vec2(1.,-1.)).rgb;n=(t.rg*255.-128.)/127.;}
    else if(u.y<192.&&u.y<u.x){float per=max(1.,floor((S.x*.5/K*768.-768.)/192.+.5));float L=(S.x*.5/K*768.-768.);vec2 z=vec2(768./L*per,-4.);t=textureGrad(tEdge,vec2((u.x-768.)/L*per,1.-u.y/192.),a*z,b*z).rgb;n=(t.rg*255.-128.)/127.;}
    else if(u.x<192.){float L=(S.y*.5/K*768.-768.);float per=max(1.,floor(L/192.+.5));vec2 z=vec2(768./L*per,-4.);t=textureGrad(tEdge,vec2((u.y-768.)/L*per,1.-u.x/192.),a.yx*z,b.yx*z).rgb;n=((t.gr*255.-128.)/127.)*-1.;}
    return vec4(n*s,t.b,min(u.x,u.y));}
  void main(){
    bool fr=gl_FrontFacing;vec2 S=uSize;vec2 uv=vUv;if(!fr)uv.x=1.-uv.x;vec2 p=vec2(uv.x,1.-uv.y)*S;gx=dFdx(p);gy=dFdy(p);vec3 V=normalize(cameraPosition-vW);
    vec4 f=frame(p,S,uTile);vec2 n2=f.xy;float m=f.z;float band=f.w;bool cover=uKind>.5&&!fr;bool dark=uKind<.5||cover;
    if(uKind<.5&&!fr)dark=true;
    float bp=band*uTile/768.,hl=149.*uTile/768.;if(band<153.){m=smoothstep(1.25,.45,abs(bp-hl));n2=vec2(0.);}m=max(m,smoothstep(2.6,1.8,bp));
    // headpiece
    if(uCrownOn>.5&&fr){float cw=min(S.x*.56,uTile*1.75)*uCrownOn,ch=cw*.5;vec2 c0=vec2(S.x*.5-cw*.5,uTile*(150./768.)-1.);vec2 cu=(p-c0)/vec2(cw,ch);if(cu.x>0.&&cu.x<1.&&cu.y>0.&&cu.y<1.){vec3 t=textureGrad(tCrown,cu,gx/vec2(cw,ch),gy/vec2(cw,ch)).rgb;vec2 cn=(t.rg*255.-128.)/127.;cn.y*=-1.;if(t.b>.02){m=max(m,t.b);n2=mix(n2,cn,t.b);}}}
    if(uKind>.5&&fr)m=smoothstep(2.6,1.8,bp);
    float med=0.;if(cover||(!fr&&uKind<.5)){float R=min(S.x,S.y)*.40;vec2 mu=(p-S*.5)/R*.5+.5;if(mu.x>0.&&mu.x<1.&&mu.y>0.&&mu.y<1.){vec2 z=vec2(.5,-.5)/R;vec3 t=textureGrad(tMedal,vec2(mu.x,1.-mu.y),gx*z,gy*z).rgb;if(t.b>m){m=t.b;n2=(t.rg*255.-128.)/127.;}}}
    vec3 T=vT[0],B=vT[1],Nz=vT[2];if(!fr){T=-T;Nz=-Nz;}
    vec3 N=normalize(T*n2.x*1.15+B*n2.y*1.15+Nz*sqrt(max(.05,1.-dot(n2,n2))));
    vec3 L=normalize(uLamp-vW);float at=1./(1.+dot(uLamp-vW,uLamp-vW)*.05);
    float fib=vn(p*.9)*.5+vn(p*vec2(.25,2.2))*.5,mot=fbm(p*.006+3.);
    vec3 c;float inB=0.;
    vec2 ctr=(p-S*.5)/S;float vig=dot(ctr,ctr);
    if(dark){
      c=mix(vec3(.0030,.0230,.0290),vec3(.0055,.0440,.0460),mot)*(.82+.36*fib);
      c=mix(c,vec3(.0060,.0160,.0560)*(.8+.4*fib),inB);
      c*=1.55-1.5*vig;
      // light held inside the page, under the calligraphy
      c+=uSun*vec3(.55,.75,.62)*exp(-dot(ctr*vec2(1.5,1.7),ctr*vec2(1.5,1.7))*3.2)*(.018+.05*uVoice)*(fr?1.:0.);
      float fk=h21(floor(p*.55));c+=vec3(1.,.72,.30)*step(.9982,fk)*(.10+.6*glint(p*.01,vec3(L.xy,1.),60.,.9));
    }else{
      c=mix(vec3(1.40,1.17,.83),vec3(1.48,1.27,.94),mot)*(.975+.04*fib)*1.24;
      vec3 gr=mix(vec3(.012,.085,.100),vec3(.030,.030,.130),smoothstep(.3,.7,vn(p*.01)));
      c=mix(c,gr,inB);
      float spn=(f.z>.0?1.:1.);c*=1.03-.20*vig;
      
      c*=.90+.12*max(dot(Nz,L),0.)*at*4.;
    }
    float dk=exp(-abs((uSpine>0.?p.x:S.x-p.x))*.030);if(uSpine!=0.)c*=1.-(dark?.42:.20)*dk;
    vec3 gd=gold(N,V,vW,.21);vec3 Hv=normalize(L+V);gd+=vec3(1.,.84,.5)*glint(p*.0105,vec3(dot(Hv,T),dot(Hv,B),1.),34.,.8)*3.4;
    if(!dark&&inB<.5)gd=gd*.78;
    // a pool of light follows the pointer across the gilding
    float pl=exp(-dot(p-uPtrPx,p-uPtrPx)/(uTile*uTile*.9));gd*=1.+1.5*pl;
    c=mix(c,gd,m*.97);c*=uLight;
    vec2 e=min(p,S-p);float a=smoothstep(0.,1.2,min(e.x,e.y))*uFade;gl_FragColor=vec4(c*a,a);}`;

/* ---------- sparks: burst from the seal, then settle into the shape of the words ---------- */
export const SPARK = {
  v: /* glsl */`attribute vec3 aT;attribute vec4 aR;uniform float uP,uOut,uTime,uPx,uBurst;uniform vec3 uFrom;uniform mat4 uCamM;varying float vA;varying vec3 vC;
  void main(){float dl=aR.x*.55;float k=clamp((uP-dl)/(.45),0.,1.);k=k*k*(3.-2.*k);
    vec3 T=(uCamM*vec4(aT,1.)).xyz;float a=aR.y*6.283,b=(aR.z-.5)*2.6;vec3 dir=vec3(cos(a)*cos(b),sin(a)*.8+.35,sin(b)*.7+.3);
    vec3 S=uFrom+dir*(.25+1.9*aR.w)*uBurst;{vec3 q=S-uFrom;float w=uTime*(.35+.55*aR.w)*(1.-k);float cs=cos(w),sn=sin(w);q.xz=mat2(cs,-sn,sn,cs)*q.xz;S=uFrom+q;}S+=vec3(sin(uTime*.9+aR.y*30.),cos(uTime*.8+aR.z*30.),sin(uTime*.7+aR.w*30.))*.14;
    vec3 mid=mix(S,T,.5)+vec3(sin(aR.y*20.)*1.1,.9*sin(aR.z*17.)+.3,.8*aR.w);vec3 p=mix(mix(S,mid,k),mix(mid,T,k),k);
    float w=uOut*(.4+aR.w);p+=vec3(sin(aR.y*40.+w*3.)*.5,w*1.1,cos(aR.z*40.)*.4)*w;
    vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float tw=.65+.35*sin(uTime*(5.+aR.z*7.)+aR.y*50.);
    float land=smoothstep(.93,1.,k);gl_PointSize=max(1.,uPx*mix(.022+.030*aR.z*aR.z,.0125,land)/-m.z);
    vA=smoothstep(0.,.08,uBurst)*tw*mix(1.,.62,land)*(1.-smoothstep(.1,1.,uOut*(1.+aR.z)));vC=mix(vec3(1.,.60,.18),vec3(1.,.84,.50),aR.w*aR.w*(1.-land*.6));}`,
  f: /* glsl */`precision highp float;varying float vA;varying vec3 vC;void main(){vec2 q=gl_PointCoord-.5;float r=dot(q,q)*4.;if(r>1.)discard;float a=exp(-r*4.5);gl_FragColor=vec4(vC*a*vA*2.1,0.);}`
};

/* ---------- the eight-pointed sky chart ---------- */
export const CHART_LINE = {
  v: /* glsl */`attribute float aS;attribute float aO;varying float vS,vO;varying vec2 vUv;void main(){vS=aS;vO=aO;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  f: COMMON + /* glsl */`varying float vS,vO;varying vec2 vUv;uniform float uDraw,uI;void main(){float d=abs(vUv.y*2.-1.);float k=smoothstep(vS,vS+.04,uDraw*1.08);float core=exp(-d*d*60.)+.16*exp(-d*3.4);
    float run=exp(-pow(fract(vS-uTime*.035)-.5,2.)*90.);gl_FragColor=vec4(mix(uSun*1.4,vec3(1.,.86,.56),.5)*core*k*uI*vO*(.55+1.5*run+2.*smoothstep(.08,0.,abs(uDraw*1.08-vS-.03))),0.);}`
};
export const NODE = {
  v: /* glsl */`attribute vec4 aP;varying vec2 vUv;varying float vI,vK;uniform float uTime,uSize,uSel;void main(){vK=aP.w;vI=1.+1.6*smoothstep(.6,0.,abs(uSel-aP.w));vUv=uv;vec3 p=position*uSize*(.92+.08*sin(uTime*1.7+aP.w*2.))*mix(1.,1.45,(vI-1.)/1.6);gl_Position=projectionMatrix*modelViewMatrix*vec4(p+aP.xyz,1.);}`,
  f: COMMON + /* glsl */`varying vec2 vUv;varying float vI,vK;uniform float uDraw,uI;void main(){vec2 q=vUv*2.-1.;float r=length(q);if(r>1.)discard;float an=atan(q.y,q.x)+uTime*.12;
    float st=pow(abs(cos(an*4.)),18.)*exp(-r*5.5)+pow(abs(cos(an*2.)),70.)*exp(-r*3.2)*.9;float g=exp(-r*r*70.)*3.+exp(-r*8.)*.55+st*.85;
    float k=smoothstep(vK/9.,vK/9.+.2,uDraw);gl_FragColor=vec4(mix(uSun*1.5,vec3(1.,.93,.76),.6)*g*(1.-r)*vI*k*uI,0.);}`
};

/* ---------- light gathering ---------- */
export const DOWN = /* glsl */`precision highp float;varying vec2 vUv;uniform sampler2D tA;uniform vec2 uPx;uniform float uKnee;
vec3 s(vec2 o){vec3 c=texture2D(tA,vUv+o*uPx).rgb;return min(c,vec3(24.));}
void main(){vec3 c=s(vec2(0.))*.125+(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125+(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.0625+(s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)))*.03125;
 if(uKnee>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uKnee*.45,uKnee*1.8,l);}gl_FragColor=vec4(c,1.);}`;
export const UP = /* glsl */`precision highp float;varying vec2 vUv;uniform sampler2D tA,tB;uniform vec2 uPx;uniform float uMix;
void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=texture2D(tA,vUv+vec2(x,y)*uPx).rgb*w;}gl_FragColor=vec4(texture2D(tB,vUv).rgb+c/16.*uMix,1.);}`;
export const RAYS = /* glsl */`precision highp float;varying vec2 vUv;uniform sampler2D tA;uniform vec2 uC;uniform float uLen,uFirst,uAsp;
void main(){vec2 d=(uC-vUv)*uLen/10.;vec2 u=vUv;vec3 c=vec3(0.);float w=1.,W=0.;for(int i=0;i<10;i++){vec3 s=texture2D(tA,u).rgb;if(uFirst>.5){vec2 q=(u-uC)*vec2(uAsp,1.);s*=exp(-dot(q,q)*3.2);}c+=s*w;W+=w;w*=.93;u+=d;}gl_FragColor=vec4(c/W,1.);}`;
export const MERGE = /* glsl */`precision highp float;varying vec2 vUv;uniform sampler2D tW,tF;uniform vec2 uPx;vec3 s(vec2 o){vec2 u=vUv+o*uPx;vec4 f=texture2D(tF,u);return texture2D(tW,u).rgb*(1.-f.a)+f.rgb;}
void main(){gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25,1.);}`;
export const FINAL = /* glsl */`precision highp float;varying vec2 vUv;uniform sampler2D tW,tF,tBloom,tRays,tBlur;uniform float uFocus,uBloom,uRay,uTime,uFlash,uExp,uVig;uniform vec3 uFlashCol;uniform vec2 uRes,uTexel;
vec3 aces(vec3 x){mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(b*x,0.,1.);}
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec3 w=texture2D(tW,vUv).rgb;vec4 f=texture2D(tF,vUv);
 // crisp edges in the scenery: steeper, but never brighter or darker than what is already there
 if(uFocus<.5){vec3 a=texture2D(tW,vUv+vec2(uTexel.x,0.)).rgb,b=texture2D(tW,vUv-vec2(uTexel.x,0.)).rgb,d=texture2D(tW,vUv+vec2(0.,uTexel.y)).rgb,e=texture2D(tW,vUv-vec2(0.,uTexel.y)).rgb;
  w=clamp(w+(w*4.-a-b-d-e)*.18,min(w,min(min(a,b),min(d,e))),max(w,max(max(a,b),max(d,e))));}
 if(uFocus>0.)w=mix(w,texture2D(tBlur,vUv).rgb,smoothstep(0.,.5,uFocus));w*=1.-.60*uFocus;
 vec3 r=texture2D(tRays,vUv).rgb;w+=r*uRay*(1.-.55*uFocus);
 vec3 c=w*(1.-f.a)+f.rgb;vec3 b=texture2D(tBloom,vUv).rgb;c+=b*uBloom*mix(1.,.45,f.a*uFocus);
 c+=uFlashCol*uFlash*(1.2-.5*length(vUv-.5));
 vec2 q=(vUv-.5)*vec2(min(1.4,uRes.x/uRes.y),1.);c*=1.-uVig*smoothstep(.25,1.05,length(q));
 float Y=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(Y),c,1.12),0.);c=aces(c*uExp);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.16);c+=(h(vUv*uRes+fract(uTime)*91.)-.5)*.014;gl_FragColor=vec4(c,1.);}`;

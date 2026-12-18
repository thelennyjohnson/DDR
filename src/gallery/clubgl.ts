/** Club background drawn by a fragment shader: pure code, no images. One shared WebGL canvas serves every card. */
const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'
const FRAG = `precision highp float;
uniform vec2 R;uniform float T,P,B,H,Y0;
const float PI=3.14159265;
vec3 hsv(float h,float s,float v){vec3 k=clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);return v*mix(vec3(1.),k,s);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
  vec2 p=gl_FragCoord.xy/R;p.y=1.-p.y;
  vec3 c;
  if(p.y<Y0){
    c=mix(hsv(H,.8,.05),hsv(H+.11,.85,.2),p.y/Y0);
    float ly=.17,lh=Y0-ly-.04;
    if(p.x>.1&&p.x<.9&&p.y>ly&&p.y<ly+lh){
      c*=.55;
      float i=floor((p.x-.1)/.8*22.);
      float a=.5+.5*sin(T*(2.+mod(i,5.)*.45)+i*1.7);
      float h=lh*(.12+.82*a)*(.75+.35*P);
      float gap=step(.12,fract((p.x-.1)/.8*22.))*step(fract((p.x-.1)/.8*22.),.88);
      if(p.y>ly+lh-h) c+=hsv(H+i*.025+T*.07,1.,.85)*.6*gap;
    }
  }else{
    float v=(p.y-Y0)/(1.-Y0);
    float fx=(p.x-.5)/(.6+2.4*pow(v,.62))*8.+4.;
    float fz=pow(v,.625)*9.;
    vec2 cell=floor(vec2(fx,fz));
    vec2 f=fract(vec2(fx,fz));
    float lit=mod(cell.x+cell.y+floor(B),4.)<.5?.18+.5*P:.05;
    float edge=step(.04,f.x)*step(.04,f.y);
    c=hsv(H+.055,.6,.08)*(1.-v*.6)+hsv(H+mod(cell.y*20.+cell.x*25.,120.)/360.,1.,.9)*lit*edge*(.4+.6*v);
  }
  for(int k=0;k<5;k++){
    float i=float(k);
    vec2 o=vec2(.12+.19*i,0.);
    float ang=PI/2.+sin(T*.8+i*1.3)*.55;
    vec2 d=(p-o)*R,dir=vec2(cos(ang),sin(ang));
    float along=dot(d,dir),perp=abs(d.x*dir.y-d.y*dir.x);
    float w=along*.1+2.;
    float I=smoothstep(w,0.,perp)*exp(-along/(R.y*.8))*step(0.,along);
    c+=hsv(H+i*.153,1.,.7)*I*.5*(.7+.6*P);
  }
  vec2 bd=(p-vec2(.5,.085))*R;float br=.045*R.y;
  if(length(bd)<br){
    vec2 q=floor((bd/br+vec2(T*.9,0.))*5.);
    c=vec3(.25,.25,.34)+vec3(.9)*step(.8,hash(q+floor(T*3.)))+.25*(1.-length(bd)/br);
  }
  if(abs(p.x-.5)<.0015*R.y/R.x*3.&&p.y<.085-.045*R.y/R.y) c=vec3(.5);
  for(int k=0;k<14;k++){
    float i=float(k);
    vec2 s=vec2(fract(i*.137+T*.03*(mod(i,3.)+1.)),.04+fract(i*.291)*.5);
    float tw=.35+.5*abs(sin(T*3.+i));
    float d=length((p-s)*R);
    c+=hsv(H+i*.083,.6,1.)*tw*smoothstep(R.y*.012,0.,d);
  }
  gl_FragColor=vec4(c,1.);
}`

let gl: WebGLRenderingContext | null | undefined
let canvas: HTMLCanvasElement
let u: Record<string, WebGLUniformLocation | null> = {}

function init(): WebGLRenderingContext | null {
  try {
    canvas = document.createElement('canvas')
    const g = canvas.getContext('webgl', { antialias: false, alpha: false })
    if (!g) return null
    const sh = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? 'shader'); return s }
    const prog = g.createProgram()!
    g.attachShader(prog, sh(g.VERTEX_SHADER, VERT)); g.attachShader(prog, sh(g.FRAGMENT_SHADER, FRAG))
    g.linkProgram(prog); g.useProgram(prog)
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer())
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW)
    const a = g.getAttribLocation(prog, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0)
    for (const n of ['R', 'T', 'P', 'B', 'H', 'Y0']) u[n] = g.getUniformLocation(prog, n)
    return g
  } catch { return null }   // no WebGL: the caller falls back to the flat 2D background
}

/** Returns the finished background, or null when WebGL is unavailable. y0 = horizon height (0..1 from the top). */
export function clubBackground(W: number, H: number, t: number, beat: number, pulse: number, hue: number, y0: number): HTMLCanvasElement | null {
  if (gl === undefined) gl = init()
  if (!gl) return null
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
  gl.viewport(0, 0, W, H)
  gl.uniform2f(u.R, W, H); gl.uniform1f(u.T, t); gl.uniform1f(u.P, pulse); gl.uniform1f(u.B, beat)
  gl.uniform1f(u.H, (((hue % 360) + 360) % 360) / 360); gl.uniform1f(u.Y0, y0)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  return canvas
}

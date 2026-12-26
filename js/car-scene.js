// The car scene on the services page, drawn with WebGL so that light, x-ray and scan follow the real shape of the car.
// Pictures in /assets/images/car-scene/:
//   car.webp     the illustration; its lines, the paint readings and the cut through the door come from js/car-drawing.js
//   roll.webp    the rims while they turn
//   inside.webp  what is under the skin, rendered from a 3D model: above, how much light it takes away; below, the electrics
//   flow.webp    how far along the wires each place is from the plug of the diagnostic tool
//   map.webp     red: position along the car's length, green: anything standing on the ground, blue: the car alone
// All positions are in the illustration's own pixels (1200 x 726).
window.checkautoCarScene = (function () {
  const VERTEX_SHADER = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D tCar,tInk,tMap,tRoll,tPaint,tFlow,tIn,tCut;
uniform vec2 res,org,ab;uniform vec3 cam;uniform vec4 lens;
uniform float time,scan,beam,heat,drive,dim,skin;
vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}
float hump(float d,float w){return exp(-d*d/(2.*w*w));}
/* 0 in a wheel's centre, 1 on the edge of its rim; the rims are leaning ellipses */
vec2 hubA(vec2 p){p-=vec2(476.,457.);return vec2(p.x+.19*p.y,p.y)/vec2(33.5,47.);}
vec2 hubB(vec2 p){p-=vec2(803.,339.5);return vec2(p.x+.16*p.y,p.y)/vec2(26.,40.5);}
/* the rolling rims: twelve pictures of one sixth of a turn, rendered from a real wheel; q is the place on the rim, seen from its centre */
const mat2 MA=mat2(.9933,.0080,.0023,1.0257),MB=mat2(.9150,-.0121,-.0172,1.0098);
vec3 roll(vec2 q,float cell,float row,float t){
  vec2 u=clamp(q*(3./324.)+cell*(3./324.),vec2(.004),vec2(.996));float f=mod(t,12.),a=floor(f);
  vec3 x=texture2D(tRoll,vec2((a+u.x)/12.,(row+u.y)*.5)).rgb,y=texture2D(tRoll,vec2((mod(a+1.,12.)+u.x)/12.,(row+u.y)*.5)).rgb;return mix(x,y,f-a);
}
void main(){
  vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
  vec2 p=(px-org)/cam.z+cam.xy;
  vec2 t=p/vec2(1200.,726.);
  float on=step(0.,t.x)*step(t.x,1.)*step(0.,t.y)*step(t.y,1.);
  vec4 m=texture2D(tMap,t)*on;
  vec2 g0=p-vec2(460.,522.);
  float gs=.13+dot(g0,vec2(.0009,-.0031157)),gw=dot(g0,vec2(-.0031503,-.0083258));
  float up=step(.5,m.g),len_=m.r;
  /* the length is stored in 256 steps; the average of its neighbours gives back the smooth value, so moving edges stay clean */
  if(up>.5&&(heat>.001&&heat<.985||scan>-.5&&scan<1.6)){
    float w=0.,q=0.;for(int i=0;i<16;i++){float k=float(i)+.5,a=k*2.39996,d=sqrt(k/16.)*7.;vec3 n=texture2D(tMap,(p+vec2(cos(a),sin(a))*d)/vec2(1200.,726.)).rgb;float o=step(.5,n.g)*step(abs(n.r-m.r),.05);w+=o;q+=n.r*o;}
    if(w>.5)len_=q/w;
  }
  float s=mix(gs,len_*1.8-.2,up);
  vec4 c=texture2D(tCar,t)*on;
  vec3 ink=texture2D(tInk,t).rgb*on;
  float keep=mix(1.,m.b,drive);
  vec2 wa=hubA(p),wb=hubB(p);float ra=length(wa),rb=length(wb);
  if(drive>.01){
    float g=time*96.;
    if(ra<1.)c.rgb=mix(c.rgb,roll(MA*(p-vec2(476.,457.)),54.,0.,g),drive*smoothstep(1.,.965,ra));
    if(rb<1.)c.rgb=mix(c.rgb,roll(MB*(p-vec2(803.,339.5)),47.,1.,g),drive*smoothstep(1.,.96,rb));
    c.rgb+=c.rgb*(hump(fract(s*.42-time*.52)-.5,.05)*.16)*drive*m.b;
  }

  /* Paint thickness. A measuring net is laid over the body from the front to the back and leaves a reading on every panel;
     only the repaired door answers differently. */
  float lum=dot(c.rgb,vec3(.33));vec4 marks=vec4(0.);
  if(heat>.001){
    vec3 pt=texture2D(tPaint,t).rgb*on;float hs=mix(-.12,1.16,heat),back=hs-s,done=smoothstep(0.,.05,back),paint=smoothstep(.2,.45,pt.r)*smoothstep(.15,.4,lum)*m.b,door=smoothstep(.80,.94,pt.r);
    c.rgb=mix(c.rgb,vec3(.975,.978,.985)*c.a,.50*heat*(1.-m.b));
    vec2 dq=p-vec2(729.,313.);float hot=exp(-dot(dq,dq)/9000.);
    vec3 cool=c.rgb*vec3(.925,.975,1.025)+vec3(.0,.008,.022),warm_=mix(vec3(1.,.80,.52),vec3(.98,.42,.32),hot)*(.30+.78*lum);
    c.rgb=mix(c.rgb,mix(cool,warm_,door*.86),done*paint);c.rgb=mix(c.rgb,c.rgb*vec3(.90,.965,1.03)+vec3(.0,.012,.03),done*m.b*(1.-paint)*.8);
    /* blue on light metal, light blue on glass and tyres */
    float dark=1.-smoothstep(.30,.62,lum),lit=.52+.48*exp(-back*6.);vec3 line=mix(mix(vec3(.0,.40,.86),vec3(.50,.78,1.),dark),vec3(.80,.16,.09),door*paint);
    c.rgb=mix(c.rgb,line,m.b*pt.g*done*lit*mix(1.,.80,dark));
    c.rgb=mix(c.rgb,mix(vec3(.0,.36,.80),vec3(.55,.81,1.),dark),smoothstep(.30,.85,ink.b)*done*m.b*.85);
    c.rgb=mix(c.rgb,vec3(.30,.66,1.),m.b*(.55*exp(-abs(back)*30.)*step(0.,back)+.25*exp(-abs(back)*60.)));
    c.rgb=mix(c.rgb,vec3(.0,.443,.89),m.b*hump(back,.0050));
    float up2=smoothstep(.05,.10,back);marks=vec4(mix(vec3(.0,.36,.80),vec3(1.),smoothstep(.62,.86,pt.b)),1.)*(smoothstep(.12,.40,pt.b)*up2);
    c=over(marks,c);
  }

  /* X-ray: the car as a drawing on pale blue glass, on a measured floor. Signals leave the plug under the wheel and reach every unit. */
  vec4 xr=vec4(0.);
  if(ab.x>.5&&scan>-.5||lens.w>.001){
    vec2 cell=vec2(gs/.125,gw/.42),wd=vec2(.0032/.125,.0089/.42)/cam.z*1.1,ln=smoothstep(wd*1.5,wd*.4,abs(fract(cell+.5)-.5));
    float far2=exp(-pow(abs(gs-.45)/.95,3.)-pow(abs(gw-.7)/2.1,3.)),out_=1.-m.b;
    xr=vec4(.42,.68,.98,1.)*(max(ln.x,ln.y)*.34*far2*out_);
    float ux=smoothstep(-.06,.14,gs)*(1.-smoothstep(.78,1.02,gs)),uy=smoothstep(-.18,.14,gw)*(1.-smoothstep(1.26,1.72,gw));
    xr=over(xr,vec4(.06,.30,.72,1.)*(.20*ux*uy*out_));
    vec3 body=mix(vec3(.845,.918,.995),vec3(.955,.98,1.),smoothstep(.12,.95,lum));
    xr=over(vec4(body,1.)*(.965*m.b),xr);
    float glow=min(ink.r,.30)*2.2;
    xr=over(vec4(.20,.56,1.,1.)*(glow*.34),xr);
    xr=over(vec4(.30,.62,.98,1.)*(ink.g*.50),xr);
    /* what is inside: a real x-ray, where every layer of metal takes some light away, and the electrics in full colour over it */
    vec2 ib=(p-vec2(165.,85.))/vec2(705.,450.);float in2=m.b*step(0.,ib.x)*step(ib.x,1.)*step(0.,ib.y)*step(ib.y,1.);ib=clamp(ib,.002,.998);
    float me=texture2D(tIn,vec2(ib.x,ib.y*.5)).r*in2,el=texture2D(tIn,vec2(ib.x,ib.y*.5+.5)).r*in2;me=pow(me,1.35);
    vec3 deep=mix(vec3(.30,.60,.95),vec3(.03,.17,.44),smoothstep(.30,.95,me));
    xr=over(vec4(deep,1.)*clamp(me*1.12,0.,.96),xr);
    float d=(texture2D(tFlow,ib).r-.08)/.90,ph=fract(time*.30-d*1.25),pulse=exp(-ph*6.)*step(-.02,d);
    float near_=smoothstep(.02,.4,max(el,texture2D(tIn,vec2(ib.x,ib.y*.5+.5),3.).r*1.5))*in2;
    xr=over(vec4(.0,.62,1.,1.)*(near_*pulse*.38),xr);
    vec3 wire=mix(vec3(.0,.40,.95),vec3(.0,.74,1.),pulse);wire=mix(wire,vec3(.72,.97,1.),smoothstep(.55,1.,pulse)*.75);
    wire=mix(wire*mix(vec3(.55,.62,.72),vec3(1.),smoothstep(.12,.50,el)),vec3(.55,.83,1.),smoothstep(.60,.98,el)*.72);
    xr=over(vec4(wire,1.)*smoothstep(.05,.30,el),xr);
    xr=over(vec4(mix(vec3(.02,.36,.80),vec3(.0,.44,.90),ink.r),1.)*smoothstep(.30,.80,ink.r),xr);
  }

  /* the lens is a white disc with the drawing on it; the rest steps back */
  float ld=length(p-lens.xy),in_=lens.w*(1.-smoothstep(lens.z-1.2/cam.z,lens.z+1.2/cam.z,ld));
  c.rgb=mix(c.rgb,vec3(.975,.978,.985)*c.a,dim*(1.-in_));

  /* the cut between the two views follows the shape of the car */
  vec4 col=mix(c,xr,mix(ab.y,ab.x,smoothstep(-.004,.004,scan-s)));
  col=over(vec4(.05,.12,.24,1.)*(lens.w*(1.-in_)*exp(-max(ld-lens.z,0.)*cam.z/13.)*.16*c.a),col);
  col=mix(col,mix(over(xr,vec4(1.)),vec4(texture2D(tCut,clamp((p-lens.xy)/226.+.5,0.,1.)).rgb,1.),skin),in_);
  col=over(vec4(.0,.443,.89,1.)*(lens.w*smoothstep(2.2/cam.z,.9/cam.z,abs(ld-lens.z))),col);
  col*=keep;

  /* laser: a clear front and thin contour lines that fade behind it */
  float e=scan-s,cover=clamp(c.a+up,0.,1.)*keep*beam;
  float lines=smoothstep(.42,.5,abs(fract(s*46.)-.5))*exp(-abs(e)*7.)*(1.-up*(1.-m.b));
  col=over(vec4(.36,.68,1.,1.)*(cover*(.42*exp(-abs(e)*26.)+.34*lines)),col);
  col=over(vec4(.0,.443,.89,1.)*(cover*hump(e,.0062)),col);

  /* the test drive: the homepage's pale blue road moving under the car */
  if(drive>.01){
    float far=exp(-pow(abs(gs-.45)*.62,2.)),px1=.02/cam.z+.012;
    vec4 g=vec4(.832,.925,1.,1.)*(smoothstep(-.95-px1,-.95+px1,gw)*(1.-smoothstep(3.1-px1,3.1+px1,gw)));
    float dash=(1.-smoothstep(.028,.028+px1*1.5,abs(gw-2.05)))+(1.-smoothstep(.028,.028+px1*1.5,abs(gw+.5)));
    g=over(vec4(1.)*(clamp(dash,0.,1.)*smoothstep(.22,.25,abs(fract(gs*1.1-time*1.7)-.5))*g.a),g);
    float sx=smoothstep(-.06,.12,gs)*(1.-smoothstep(.80,1.02,gs)),sy=smoothstep(-.16,.10,gw)*(1.-smoothstep(1.30,1.70,gw));
    g=over(vec4(.10,.20,.34,1.)*(.46*sx*sy),g);
    col=over(col,g*(far*drive));
  }
  gl_FragColor=col;
}`;

  const loadBitmap = address =>
    fetch(address)
      .then(response => {
        if (!response.ok) throw new Error(address);
        return response.blob();
      })
      .then(blob =>
        createImageBitmap(blob, { premultiplyAlpha: address.endsWith('/car.webp') ? 'premultiply' : 'none', colorSpaceConversion: 'none' })
      );

  return async (canvas, words) => {
    const contextOptions = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      // The scene stops drawing at rest. Keep the last frame visible as WebKit fades in the canvas.
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    };
    const webgl2 = canvas.getContext('webgl2', contextOptions);
    const gl = webgl2 || canvas.getContext('webgl', contextOptions);
    if (!gl) throw new Error('no webgl');
    const pictures = await Promise.all(
      ['car', 'map', 'roll', 'flow', 'inside'].map(name => `/assets/images/car-scene/${name}.webp`).map(loadBitmap)
    );
    if (document.fonts)
      await Promise.race([document.fonts.load('600 12px Inter', '0,1mmDžčšū'), new Promise(resolve => setTimeout(resolve, 1500))]).catch(
        () => {}
      );
    const compileShader = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compileShader(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const positionAttribute = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(positionAttribute);
    gl.vertexAttribPointer(positionAttribute, 2, gl.FLOAT, false, 0, 0);
    const samplerNames = ['tCar', 'tMap', 'tRoll', 'tFlow', 'tIn', 'tInk', 'tPaint', 'tCut'];
    const textures = samplerNames.map(() => gl.createTexture());
    const uploadTexture = (i, picture) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, i === 0);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      // Smaller copies keep thin lines whole on small screens; the wheel strip and the flow stay as they are.
      const hasSmallCopies = webgl2 && i !== 2 && i !== 3;
      if (hasSmallCopies) gl.generateMipmap(gl.TEXTURE_2D);
      for (const [parameter, value] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, hasSmallCopies ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR]
      ])
        gl.texParameteri(gl.TEXTURE_2D, parameter, value);
    };
    pictures.forEach((picture, i) => uploadTexture(i, picture));
    // The lines are drawn for the closest view the page will take, and again only when that changes.
    let drawnScale = 0;
    let drawnZoom = 1;
    const maxScale = Math.min(3.4, gl.getParameter(gl.MAX_TEXTURE_SIZE) / 1200);
    const uploadWords = () => {
      uploadTexture(6, checkautoCarDrawing.paint(drawnScale, drawnZoom, words.comma));
      uploadTexture(7, checkautoCarDrawing.layers(drawnScale, drawnZoom, words));
    };
    const sharp = zoom => {
      const scale = Math.min(maxScale, Math.max(1, zoom * pixelRatio * 1.05));
      if (drawnScale && scale <= drawnScale && scale > drawnScale * 0.55 && zoom > 0.85 === drawnZoom > 0.85) return;
      drawnScale = scale;
      drawnZoom = zoom;
      uploadTexture(5, checkautoCarDrawing.ink(scale));
      uploadWords();
    };
    const say = newWords => {
      words = newWords;
      if (drawnScale) uploadWords();
    };
    const uniformLocation = name => gl.getUniformLocation(program, name);
    const uniforms = Object.fromEntries(
      ['res', 'org', 'ab', 'cam', 'lens', 'time', 'scan', 'beam', 'heat', 'drive', 'dim', 'skin'].map(name => [name, uniformLocation(name)])
    );
    samplerNames.forEach((name, i) => gl.uniform1i(uniformLocation(name), i));
    gl.disable(gl.BLEND);
    let pixelRatio = 1;
    const size = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      pixelRatio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / Math.max(1, w * h)));
      canvas.width = Math.round(w * pixelRatio);
      canvas.height = Math.round(h * pixelRatio);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    size();
    return {
      size,
      sharp,
      say,
      // view: x, y, z: camera; ox, oy: where that point sits on screen, 0-1; lx, ly, lr, la: centre, radius and opacity of
      // the lens; skin: 1 shows the layers of paint in it, 0 the x-ray; a, b: how much x-ray where the scan has
      // passed and where it has not.
      draw(view, time) {
        gl.uniform2f(uniforms.res, canvas.width, canvas.height);
        gl.uniform2f(uniforms.org, canvas.width * view.ox, canvas.height * view.oy);
        gl.uniform3f(uniforms.cam, view.x, view.y, view.z * pixelRatio);
        gl.uniform2f(uniforms.ab, view.a, view.b);
        gl.uniform4f(uniforms.lens, view.lx, view.ly, view.lr, view.la);
        for (const name of ['scan', 'beam', 'heat', 'drive', 'dim', 'skin']) gl.uniform1f(uniforms[name], view[name]);
        gl.uniform1f(uniforms.time, time % 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  };
})();

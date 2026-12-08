try {
  const {T, OrbitControls, EffectComposer, RenderPass, OutputPass, GLTFLoader, MeshoptDecoder}=window.xrayLibraries;
  const viewport = document.querySelector('#viewport');
  const scene = new T.Scene();
  scene.background = new T.Color(0x000000);
  // Parallel projection keeps both ends the same scale while orbiting.
  const halfViewHeight = 1.28;
  const camera = new T.OrthographicCamera(-halfViewHeight, halfViewHeight, halfViewHeight, -halfViewHeight, .05, 40);
  const renderer = new T.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));

  renderer.domElement.setAttribute('aria-label','Drehbares 3D-Modell eines Tesla Model 3');
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = 14;
  controls.enableZoom = false;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass(new OutputPass());

  const V = (x,y,z) => new T.Vector3(x,y,z);
  const groups = {};
  for (const name of ['body','battery','cabin','drive','wheels']) {
    groups[name] = new T.Group();
    scene.add(groups[name]);
  }
  const color = {shell:0x42aaff, trim:0x197ccd, glass:0x2a88f5, battery:0x329dff, cabin:0x86b9ff, drive:0xbab5ff, wheels:0x63acfa};
  function line(group, points, hue, opacity=.9, smooth=false) {
    const vertices = points.map(p=>V(...p));
    const path = smooth ? new T.CatmullRomCurve3(vertices).getPoints(Math.max(28,vertices.length*6)) : vertices;
    const item = new T.Line(new T.BufferGeometry().setFromPoints(path), new T.LineBasicMaterial({color:hue,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}));
    group.add(item);
    return item;
  }
  function fill(group, geometry, hue, opacity, position=[0,0,0], rotation=[0,0,0], edge=.6) {
    const material = new T.MeshBasicMaterial({color:hue,opacity,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
    const mesh = new T.Mesh(geometry,material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    group.add(mesh);
    if(edge) mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry,36),new T.LineBasicMaterial({color:hue,transparent:true,opacity:edge,depthWrite:false,blending:T.AdditiveBlending})));
    return mesh;
  }
  function box(group, size, pos, hue, opacity=.12, edge=.6, rot=[0,0,0]) {
    return fill(group,new T.BoxGeometry(...size),hue,opacity,pos,rot,edge);
  }
  function tube(group, a, b, r, hue, opacity=.21, edge=.58) {
    const start = V(...a), end = V(...b);
    const mesh = fill(group,new T.CylinderGeometry(r,r,start.distanceTo(end),24),hue,opacity,start.clone().lerp(end,.5).toArray(),[0,0,0],edge);
    mesh.quaternion.setFromUnitVectors(V(0,1,0),end.sub(start).normalize());
    return mesh;
  }
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(new URL('./model.glb',import.meta.url).href);
  gltf.scene.updateMatrixWorld(true);

  // Convert the source's width/up/length axes to the viewer's length/up/width axes.
  const lengthScale = 4.694 / (261.947 + 263.881);
  const heightScale = 1.443 / (82.647 + 75.155);
  const widthScale = 1.849 / (109.187 + 109.135);
  const normalize = new T.Matrix4().set(
    0,0,lengthScale,.967*lengthScale,
    0,heightScale,0,75.155*heightScale,
    -widthScale,0,0,.026*widthScale,
    0,0,0,1,
  );
  const referenceAxles=[(0.967-175.681)*lengthScale,(0.967+144.72)*lengthScale];
  const targetAxles=[-1.506,1.369];
  const from=[-2.347,...referenceAxles,2.347];
  const to=[-2.347,...targetAxles,2.347];
  function fitWheelbase(x) {
    const section=x<referenceAxles[0] ? 0 : x<referenceAxles[1] ? 1 : 2;
    return T.MathUtils.mapLinear(x,from[section],from[section+1],to[section],to[section+1]);
  }
  const styles = {
    panel:  {group:'body', hue:0x398cff, opacity:.095, rim:.82, edges:.57, threshold:40},
    detail: {group:'body', hue:0x598edf, opacity:.040, rim:.24, edges:.23, threshold:53},
    glass:  {group:'body', hue:0x288af8, opacity:.024, rim:.50, edges:.51, threshold:43},
    lamp:   {group:'body', hue:0x9cdbff, opacity:.095, rim:.61, edges:.66, threshold:49},
    cabin:  {group:'cabin', hue:0x387fd0, opacity:.055, rim:.40, edges:.20, threshold:60},
    seat:   {group:'cabin', hue:0x418eea, opacity:.19, rim:.57, edges:.28, threshold:56},
    drive:  {group:'drive', hue:0x6799ef, opacity:.10, rim:.32, edges:.34, threshold:48},
    tyre:   {group:'wheels',hue:0x2a70bd, opacity:.12, rim:.63, edges:.34, threshold:50},
    rim:    {group:'wheels',hue:0x5ca6fd, opacity:.15, rim:.64, edges:.43, threshold:54},
  };
  function chooseStyle(node) {
    const name=node.name.toLowerCase(), material=node.material.name.toLowerCase();
    if (/^(wheels|hub_)/.test(name)) return /wheels3_/.test(name) ? 'tyre' : 'rim';
    if (/^interiorlights/.test(name)) return null;
    if (/^platnomor/.test(name)) return 'detail';
    if (/^suspensi/.test(name)) return 'drive';
    if (/glass/.test(material)) return 'glass';
    if (/^(tembus|rear_lights|chrome_bonnet_ok|chrome001)|mirror_inside/.test(name)) return 'lamp';
    if (/primary/.test(name) && !/primary002/.test(name)) return 'panel';
    if (/primary002/.test(name) && !/door_.._primary002_/.test(name)) return 'detail';
    if (/^(black_lights|_satin_black|_plastic_black|back_chrome|pantulans|light_breake|chrome_foglight|chrome_lights|breake_int|aluminium_light|turn_indicat|just_black|bodysills|hitam003|hitam004|black004|black_boot|chrome001|chrome002|cahrome|front_black|foglights|indicator_lights|rear_bumper|light_pantulan|frunkplastic|chrome_light|light_turn|lightrevese)/.test(name)) return 'detail';
    if (/seat_leather|leather_white|^lcds|^movsteer/.test(name)) return 'seat';
    return 'cabin';
  }
  for(const style of Object.values(styles)) {
    style.material=new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color(style.hue)},density:{value:style.opacity},rim:{value:style.rim}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        varying vec3 normalView;
        varying vec3 viewDirection;
        void main() {
          vec4 p=modelViewMatrix*vec4(position,1.);
          normalView=normalMatrix*normal;
          viewDirection=-p.xyz;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        uniform vec3 tint;
        uniform float density;
        uniform float rim;
        varying vec3 normalView;
        varying vec3 viewDirection;
        void main() {
          vec3 n=normalize(normalView);
          float angle=abs(dot(n,normalize(viewDirection)));
          float contour=pow(1.-angle,3.8);
          float highlight=pow(max(0.,dot(n,normalize(vec3(-.25,.78,.62)))),5.);
          gl_FragColor=vec4(tint,density*(.63+.45*highlight+rim*3.*contour));
        }`,
    });
    style.lineMaterial=new T.LineBasicMaterial({color:style.hue,transparent:true,opacity:style.edges,depthWrite:false,blending:T.AdditiveBlending});
  }
  gltf.scene.traverse(node=>{
    if(!node.isMesh) return;
    const role=chooseStyle(node);
    if(!role) return;
    const style=styles[role];
    const position=node.geometry.attributes.position, normal=node.geometry.attributes.normal;
    const matrix=normalize.clone().multiply(node.matrixWorld);
    const normalMatrix=new T.Matrix3().getNormalMatrix(matrix);
    const geometry=new T.BufferGeometry();
    const vertices=new Float32Array(position.count*3), normals=new Float32Array(position.count*3);
    const vector=new T.Vector3();
    for(let i=0;i<position.count;i++) {
      vector.fromBufferAttribute(position,i).applyMatrix4(matrix);
      vector.x=fitWheelbase(vector.x);
      vector.toArray(vertices,i*3);
      vector.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix).toArray(normals,i*3);
    }
    geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
    geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
    geometry.setIndex(node.geometry.index);
    const mesh=new T.Mesh(geometry,style.material);
    if(!/^(just_black|carpet)/i.test(node.name)) {
      mesh.add(new T.LineSegments(new T.EdgesGeometry(geometry,/^wheels.*wheels6_/i.test(node.name)?72:style.threshold),style.lineMaterial));
    }
    groups[style.group].add(mesh);
  });

  const [axleFront,axleRear]=targetAxles;
  const battery=groups.battery;
  box(battery,[2.45,.132,1.48],[-.04,.254,0],color.battery,.075,.75);
  for(let i=0;i<8;i++) for(const z of [-.51,0,.51]) {
    const x=-1.071+i*.295;
    box(battery,[.26,.084,.438],[x,.27,z],color.battery,.036,.33);
    for(const offset of [-.11,-.04,.04,.11]) line(battery,[[x+offset,.312,z-.19],[x+offset,.312,z+.19]],color.battery,.25);
  }
  for(const side of [-1,1]) line(battery,[[-1.22,.31,.73*side],[1.15,.31,.73*side]],color.battery,.93);
  const drive=groups.drive;
  for(const x of [axleFront,axleRear]) for(const side of [-1,1]) {
    tube(drive,[x,.335,.16*side],[x,.335,.725*side],.024,color.drive,.09,.38);
    const spring=Array.from({length:100},(_,i)=>{
      const f=i/99,t=f*13*Math.PI;
      return [x-.067*f+.041*Math.cos(t),.396+.192*f,.60*side+.041*Math.sin(t)];
    });
    line(drive,spring,0x83b1ff,.57);
  }
  for (const x of [axleFront+.09,axleRear-.06]) {
    tube(drive,[x,.377,-.29],[x,.377,.22],.152,color.drive,.075,.36);
    for(let i=0;i<6;i++) tube(drive,[x,.377,-.26+i*.078],[x,.377,-.247+i*.078],.158,color.drive,.016,.095);
    box(drive,[.29,.093,.37],[x,.556,-.01],color.drive,.097,.40);
    line(drive,[[x,.48,-.25],[x,.42,-.33],[x<0?-1.26:1.23,.285,-.39],[x<0?-.98:1.07,.285,-.39]],0x76aaff,.88,true);
  }
  line(drive,[[1.3,.275,-.67],[1.64,.33,-.74],[1.84,.60,-.81],[1.97,.78,-.874]],color.drive,.81,true);

  function reportReady(ready) {
    window.frameElement?.dispatchEvent(new CustomEvent('vehicle-view-ready',{detail:{ready}}));
  }

  function draw() {
    composer.render();
  }

  function resetView() {
    controls.target.set(0,.70,0);
    camera.position.set(0,.70,5.25);
    controls.update();
    reportView(false);
    draw();
  }

  let rotated=false;
  function reportView(value) {
    if(rotated===value) return;
    rotated=value;
    window.frameElement?.dispatchEvent(new CustomEvent('vehicle-view-change',{detail:{rotated}}));
  }

  function resize() {
    const {clientWidth:w,clientHeight:h}=viewport;
    if(!w||!h) return;
    const halfViewWidth=halfViewHeight*w/h;
    camera.left=-halfViewWidth;
    camera.right=halfViewWidth;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
    composer.setSize(w,h);
    draw();
  }

  resetView();
  resize();
  viewport.replaceChildren(renderer.domElement);
  reportReady(true);
  new ResizeObserver(resize).observe(viewport);
  controls.addEventListener('change',()=>{
    reportView(true);
    draw();
  });
  renderer.domElement.addEventListener('dblclick',resetView);
  let tapStart,previousTap;
  renderer.domElement.addEventListener('pointerdown',event=>{
    if(event.isPrimary) controls.rotateSpeed=event.pointerType==='touch'?.20:1;
    if(event.pointerType==='touch'&&event.isPrimary){
      tapStart={id:event.pointerId,x:event.clientX,y:event.clientY,time:event.timeStamp};
    }
  });
  renderer.domElement.addEventListener('pointerup',event=>{
    if(tapStart?.id!==event.pointerId) return;
    const start=tapStart;
    tapStart=undefined;
    const tap={x:event.clientX,y:event.clientY,time:event.timeStamp};
    if(tap.time-start.time>300||Math.hypot(tap.x-start.x,tap.y-start.y)>12){
      previousTap=undefined;
      return;
    }
    if(previousTap&&tap.time-previousTap.time<380&&Math.hypot(tap.x-previousTap.x,tap.y-previousTap.y)<22){
      previousTap=undefined;
      resetView();
    }else{
      previousTap=tap;
    }
  });
  renderer.domElement.addEventListener('pointercancel',()=>{
    tapStart=undefined;
    previousTap=undefined;
  });
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    renderer.domElement.style.visibility='hidden';
    reportReady(false);
    reportView(false);
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    resize();
    resetView();
    renderer.domElement.style.visibility='';
    reportReady(true);
  });
} catch (error) {
  console.warn("HAUS-OPS Fahrzeugansicht",error);
}

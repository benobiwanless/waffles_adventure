'use strict';
// Perspective renderer for the same connected woodland and shared RPG progress.
(function(){
const cv=document.getElementById('view3d'),gl=cv.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,depth:true});
if(!gl){renderer3d={available:false};changeView('map');return}
function shader(type,src){let z=gl.createShader(type);gl.shaderSource(z,src);gl.compileShader(z);if(!gl.getShaderParameter(z,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(z));return z}
const vert=`attribute vec3 aPosition;attribute vec2 aUV;uniform vec3 uCamera,uRight,uUp,uForward;uniform vec2 uScale;uniform float uNear,uFar;varying vec2 vUV;varying float vDepth;void main(){vec3 rel=aPosition-uCamera;float z=dot(rel,uForward);vDepth=z;vUV=aUV;gl_Position=vec4(dot(rel,uRight)*uScale.x,dot(rel,uUp)*uScale.y,((uFar+uNear)*z-2.0*uFar*uNear)/(uFar-uNear),z);}`;
const frag=`precision mediump float;uniform sampler2D uTexture;uniform vec4 uTint;uniform float uFog;varying vec2 vUV;varying float vDepth;void main(){vec4 tex=texture2D(uTexture,vUV)*uTint;if(tex.a<0.055)discard;float fog=smoothstep(500.0,2100.0,vDepth)*uFog;tex.rgb=mix(tex.rgb,vec3(.44,.55,.44),fog);gl_FragColor=tex;}`;
let pg=gl.createProgram();try{gl.attachShader(pg,shader(gl.VERTEX_SHADER,vert));gl.attachShader(pg,shader(gl.FRAGMENT_SHADER,frag));gl.linkProgram(pg);if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pg));}catch(err){console.error(err);renderer3d={available:false};changeView('map');return}
gl.useProgram(pg);const loc={};for(const n of ['uCamera','uRight','uUp','uForward','uScale','uNear','uFar','uTexture','uTint','uFog'])loc[n]=gl.getUniformLocation(pg,n);
const ap=gl.getAttribLocation(pg,'aPosition'),au=gl.getAttribLocation(pg,'aUV'),buf=gl.createBuffer(),groundBuf=gl.createBuffer();
gl.enableVertexAttribArray(ap);gl.enableVertexAttribArray(au);gl.uniform1i(loc.uTexture,0);gl.uniform1f(loc.uNear,2.5);gl.uniform1f(loc.uFar,3400);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
let cache=new WeakMap(),groundTex=null,uploaded=-1,groundCount=0;
function texture(im,ground=false){if(!im)return null;if(cache.has(im)&&!ground)return cache.get(im);let tex=ground&&groundTex?groundTex:gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);if(ground){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D)}else{gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);cache.set(im,tex)}return tex}
function groundHeight(x,z){let d=Math.hypot((x-pond.x)/pond.rx,(z-pond.y)/pond.ry),flat=clamp((d-1.07)*2.5,0,1);let h=(Math.sin(x*.0047+z*.0018)*14+Math.cos(z*.007-x*.0014)*12+Math.sin(x*.010+z*.006)*4);let central=Math.exp(-((x-420)**2+(z-480)**2)/150000)*38;let hill=Math.exp(-((x-2030)**2+(z-400)**2)/120000)*30;return (h+central+hill)*flat}
function buildGround(){let a=[],step=40;function v(x,z){a.push(x,groundHeight(x,z),z,x/W,z/H)}for(let z=0;z<H;z+=step)for(let x=0;x<W;x+=step){let xx=Math.min(W,x+step),zz=Math.min(H,z+step);v(x,z);v(xx,z);v(xx,zz);v(x,z);v(xx,zz);v(x,zz)}gl.bindBuffer(gl.ARRAY_BUFFER,groundBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);groundCount=a.length/5}
buildGround();
function attributes(b){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.vertexAttribPointer(ap,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(au,2,gl.FLOAT,false,20,12)}
let camera=[0,0,0],forward=[0,0,-1],right=[1,0,0],up=[0,1,0],aspect=1,fov=1.3,ready=false,lastMode='';
const norm=a=>{let l=Math.hypot(...a)||1;return a.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function setCam(dt,moving,time){
 let first=viewMode==='first',fx=Math.sin(yaw),fz=-Math.cos(yaw),h=groundHeight(p.x,p.y);let pitch=clamp(lookPitch,-.85,.7),cam;
 if(first){let bob=moving&&jumpY===0?Math.sin(gait*Math.PI*4)*.9:0;cam=[p.x,h+83+jumpY+bob,p.y];forward=norm([fx*Math.cos(pitch),Math.sin(pitch),fz*Math.cos(pitch)]);fov=1.38}
 else {let distance=235,cy=groundHeight(p.x-fx*distance,p.y-fz*distance)+145+Math.max(0,-pitch*100);cam=[p.x-fx*distance,cy+jumpY*.26,p.y-fz*distance];let target=[p.x+fx*85,h+66+jumpY*.5+pitch*145,p.y+fz*85];forward=norm(target.map((v,i)=>v-cam[i]));fov=1.25}
 if(!ready||lastMode!==viewMode){camera=cam;ready=true;lastMode=viewMode}else if(first){let k=1-Math.exp(-dt*27);camera=camera.map((v,i)=>v+(cam[i]-v)*k)}else{let k=1-Math.exp(-dt*12);camera=camera.map((v,i)=>v+(cam[i]-v)*k);let target=[p.x+fx*85,h+66+jumpY*.5+pitch*145,p.y+fz*85];forward=norm(target.map((v,i)=>v-camera[i]))}
 right=norm(cross(forward,[0,1,0]));up=norm(cross(right,forward));aspect=vw/vh;let f=1/Math.tan(fov/2);
 gl.uniform3fv(loc.uCamera,camera);gl.uniform3fv(loc.uRight,right);gl.uniform3fv(loc.uUp,up);gl.uniform3fv(loc.uForward,forward);gl.uniform2f(loc.uScale,f/aspect,f);
}
function tint(r,g,b,a,fog=1){gl.uniform4f(loc.uTint,r,g,b,a);gl.uniform1f(loc.uFog,fog)}
function drawQuad(tex,verts){if(!tex)return;gl.bindTexture(gl.TEXTURE_2D,tex);attributes(buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,6)}
function depth(x,z){return (x-camera[0])*forward[0]+(z-camera[2])*forward[2]}
function visible(x,z,h){let d=depth(x,z);if(d< -h*.5||d>2400)return false;let horiz=(x-camera[0])*right[0]+(z-camera[2])*right[2];return Math.abs(horiz)<Math.max(140,d*Math.tan(fov/2)*aspect+Math.max(90,h*.7))}
function billboard(im,x,z,h,flip=false,alpha=1,lift=0,brightness=1){if(!im||alpha<.04)return;let d=depth(x,z);if(d<8)return;let tex=texture(im),width=h*im.width/im.height;let y=groundHeight(x,z)+lift;let rx=right[0]*width*.5,rz=right[2]*width*.5;let l=x-rx,r=x+rx,zz1=z-rz,zz2=z+rz,a=flip?1:0,b=flip?0:1;tint(brightness,brightness,brightness,alpha);drawQuad(tex,[l,y,zz1,a,1,r,y,zz2,b,1,r,y+h,zz2,b,0,l,y,zz1,a,1,r,y+h,zz2,b,0,l,y+h,zz1,a,0])}
let shadowCanvas=document.createElement('canvas');shadowCanvas.width=64;shadowCanvas.height=64;{let ct=shadowCanvas.getContext('2d'),q=ct.createRadialGradient(32,32,1,32,32,32);q.addColorStop(0,'#182116b0');q.addColorStop(.45,'#17251c70');q.addColorStop(1,'#18211600');ct.fillStyle=q;ct.fillRect(0,0,64,64)}
function shadow(x,z,rx,rz,alpha){let h=groundHeight(x,z)+.9;let t=texture(shadowCanvas);tint(1,1,1,alpha);drawQuad(t,[x-rx,h,z-rz,0,0,x+rx,h,z-rz,1,0,x+rx,h,z+rz,1,1,x-rx,h,z-rz,0,0,x+rx,h,z+rz,1,1,x-rx,h,z+rz,0,1])}
let ember=document.createElement('canvas');ember.width=32;ember.height=32;{let ct=ember.getContext('2d');let q=ct.createRadialGradient(16,16,0,16,16,16);q.addColorStop(0,'#fff7b7');q.addColorStop(.2,'#fbe28baf');q.addColorStop(1,'#f5d06800');ct.fillStyle=q;ct.fillRect(0,0,32,32)}
let labelOwl=document.createElement('canvas');labelOwl.width=256;labelOwl.height=64;{let ct=labelOwl.getContext('2d');ct.font='bold 26px Georgia';ct.textAlign='center';ct.fillStyle='#fff4ca';ct.shadowColor='#102518';ct.shadowBlur=7;ct.fillText('OLD OAK',128,35)}
function chooseWaffle(moving){let facing=p.facing||0,delta=Math.atan2(Math.sin(facing-yaw),Math.cos(facing-yaw)),direction=Math.abs(delta)<Math.PI/4?0:Math.abs(delta)>3*Math.PI/4?2:delta>0?1:3;let set=direction===0?walkFrames.back:direction===2?walkFrames.front:walkFrames.side,phase=Math.floor(gait*4)%4,animated=moving&&set.length===4&&set.every(Boolean),im=animated?set[phase]:frames[direction===0?3:direction===2?0:2];return {im,flip:direction===3||(direction===2&&animated&&phase===2),height:animated?83*im.height/Math.max(...set.map(f=>f.height)):83}}
let distant=[];{let old=seed;seed=110;for(let i=0;i<100;i++){let a=rr(0,Math.PI*2),r=rr(1340,1950),x=W/2+Math.cos(a)*r,z=H/2+Math.sin(a)*r;distant.push({x,z,h:rr(330,630),idx:rand()<.45?1:0,flip:rand()<.5})}seed=old}
function render(time,dt,moving){
 let quality=Math.min(dpr,1);if(cv.width!==Math.round(vw*quality)||cv.height!==Math.round(vh*quality)){cv.width=Math.round(vw*quality);cv.height=Math.round(vh*quality)}gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);setCam(dt,moving,time);
 if(uploaded!==terrainVersion){let pow=document.createElement('canvas');pow.width=pow.height=2048;pow.getContext('2d').drawImage(terrain,0,0,2048,2048);groundTex=texture(pow,true);uploaded=terrainVersion}
 gl.depthMask(true);gl.bindTexture(gl.TEXTURE_2D,groundTex);attributes(groundBuf);tint(.93,.97,.93,1,.75);gl.drawArrays(gl.TRIANGLES,0,groundCount);
 let list=[],sh=[];
 for(let i=0;i<trees.length;i++){let t=trees[i],idx=t.type?1:t.shade>.74?2:0,h=treeHeight(t)*1.38;if(!visible(t.x,t.y,h))continue;let ct=Math.hypot(t.x-camera[0],t.y-camera[2]),dz=depth(t.x,t.y),lateral=Math.abs((t.x-camera[0])*right[0]+(t.y-camera[2])*right[2]);if(ct<90)continue;if(viewMode==='third'&&dz<depth(p.x,p.y)+8&&lateral<h*.43+45)continue;if(viewMode==='first'&&ct<155&&lateral<h*.37)continue;let alpha=ct<150?clamp((ct-90)/60,.12,1):1;list.push({x:t.x,z:t.y,h,im:art.props[idx],flip:t.shade<.28,alpha,brightness:.85+t.shade*.15});sh.push([t.x+20,t.y+9,65*t.s,40*t.s,.75])}
 for(const t of distant)if(visible(t.x,t.z,t.h))list.push({x:t.x,z:t.z,h:t.h,im:art.props[t.idx],flip:t.flip,alpha:1,brightness:.77});
 for(const f of ferns)if(visible(f.x,f.y,60)&&Math.hypot(f.x-camera[0],f.y-camera[2])>16)list.push({x:f.x,z:f.y,h:f.h*.82,im:art.props[4],flip:f.flip,alpha:1,brightness:1});
 for(const a of rocks)if(visible(a.x,a.y,70)&&Math.hypot(a.x-camera[0],a.y-camera[2])>35)list.push({x:a.x,z:a.y,h:a.s*3.4,im:art.props[5],alpha:1});
 let cabinX=camp.x-50,cabinZ=camp.y-38;if(visible(cabinX,cabinZ,225)){list.push({x:cabinX,z:cabinZ,h:260,im:art.props[3],alpha:1});sh.push([cabinX,cabinZ,95,60,.8])}
 if(visible(owl.x,owl.y,110)){list.push({x:owl.x,z:owl.y,h:92,im:art.objects[0],alpha:1});list.push({x:owl.x,z:owl.y,h:25,im:labelOwl,alpha:1,lift:100})}
 for(const a of items){if(state.got.includes(a.id)||(a.type==='stone'&&state.phase<2)||!visible(a.x,a.y,55))continue;list.push({x:a.x,z:a.y,h:a.type==='acorn'?28:a.type==='berry'?45:42,im:art.objects[a.type==='berry'?1:a.type==='stone'?2:3],alpha:1});if(a.type==='stone')list.push({x:a.x,z:a.y,h:34,im:ember,alpha:.7,lift:17})}
 for(let i=0;i<45;i++){let x=(i*317.71+Math.sin(time*.44+i)*32)%W,z=(i*183.77+Math.cos(time*.61+i)*29)%H;if(visible(x,z,12))list.push({x,z,h:8,im:ember,alpha:.37+.22*Math.sin(time*2+i),lift:35+12*Math.sin(time+i)})}
 if(viewMode==='third'&&frames.length){let a=chooseWaffle(moving);list.push({x:p.x,z:p.y,h:a.height,im:a.im,flip:a.flip,alpha:1,lift:jumpY});sh.push([p.x,p.y,27,22,.75])}
 // Flat physical ground shadows plus depth-sorted transparent 3D billboards.
 gl.depthMask(false);for(const a of sh)if(depth(a[0],a[1])>10)shadow(...a);
 list.sort((a,b)=>depth(b.x,b.z)-depth(a.x,a.z));for(const a of list)billboard(a.im,a.x,a.z,a.h,a.flip||false,a.alpha??1,a.lift||0,a.brightness??1);gl.depthMask(true);
}
let drag=null;cv.addEventListener('pointerdown',e=>{if(viewMode==='map'||modal)return;e.preventDefault();cv.setPointerCapture?.(e.pointerId);drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};if(viewMode==='first'&&e.pointerType==='mouse'&&!document.pointerLockElement){try{let v=cv.requestPointerLock?.();v?.catch?.(()=>{})}catch{}}});
function look(dx,dy){turnCamera(dx*.0030);lookPitch=clamp(lookPitch-dy*.0027,-.72,.70)}
cv.addEventListener('pointermove',e=>{if(document.pointerLockElement===cv)return;if(!drag||modal)return;let dx=e.clientX-drag.lastX,dy=e.clientY-drag.lastY;if(Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y)>4)drag.moved=true;look(dx,dy);drag.lastX=e.clientX;drag.lastY=e.clientY});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===cv&&!modal&&viewMode!=='map')look(e.movementX,e.movementY)});
cv.addEventListener('pointerup',e=>{if(!drag)return;let tap=!drag.moved;drag=null;if(tap&&!document.pointerLockElement&&viewMode==='third'){let sx=(e.clientX/vw*2-1)*Math.tan(fov/2)*aspect,sy=(1-e.clientY/vh*2)*Math.tan(fov/2),ray=forward.map((v,i)=>v+right[i]*sx+up[i]*sy);if(ray[1]<-.05){let t=(groundHeight(p.x,p.y)-camera[1])/ray[1];if(t>0&&t<1800)target={x:clamp(camera[0]+ray[0]*t,30,W-30),y:clamp(camera[2]+ray[2]*t,60,H-30)}}}});
cv.addEventListener('pointercancel',()=>drag=null);document.addEventListener('pointerlockchange',()=>{drag=null});cv.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer3d.available=false;changeView('map');notice('3D view paused — overhead mode is available.')});
renderer3d={available:true,render};changeView(viewMode);
})();

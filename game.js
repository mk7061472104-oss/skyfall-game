import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
const socket=io(window.SKYFALL_SERVER_URL || undefined,{transports:["websocket","polling"]}),$=id=>document.getElementById(id);
let myId=null,roomCode=null,gameStarted=false,yaw=0,pitch=0,state=null,keys={},scene,camera,renderer,clock;
let players=new Map(),lootMeshes=new Map(),myAvatar=null,moveStick={x:0,y:0},touchLook=null,sprinting=false;
function mat(c,r=.8){return new THREE.MeshStandardMaterial({color:c,roughness:r});}
function init(){
 scene=new THREE.Scene();scene.background=new THREE.Color(0x8db5c9);scene.fog=new THREE.Fog(0x8db5c9,60,150);
 camera=new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.1,240);
 renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;$("game").appendChild(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0xd9efff,0x526044,2));
 const sun=new THREE.DirectionalLight(0xfff1d6,2.4);sun.position.set(-35,65,25);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);scene.add(sun);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(150,150),mat(0x55704b));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const grid=new THREE.GridHelper(150,60,0x78916a,0x647e5d);grid.position.y=.02;grid.material.transparent=true;grid.material.opacity=.15;scene.add(grid);
 for(let i=0;i<38;i++){const a=i/38*Math.PI*2,r=82+Math.random()*12,h=8+Math.random()*18;const hill=new THREE.Mesh(new THREE.ConeGeometry(9+Math.random()*8,h,6),mat(0x687f6b));hill.position.set(Math.cos(a)*r,h/2-2,Math.sin(a)*r);scene.add(hill);}
 // Trees, rocks, and more substantial buildings for cover.
 for(let i=0;i<70;i++){const x=(Math.random()-.5)*108,z=(Math.random()-.5)*108;if(Math.hypot(x,z)<13)continue;
  if(i%3===0){const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,3,7),mat(0x59442f));trunk.position.set(x,1.5,z);trunk.castShadow=true;scene.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(2.3,5,7),mat(0x315c3e));crown.position.set(x,5,z);crown.castShadow=true;scene.add(crown);}
  else{const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(1+Math.random()*1.4),mat(0x777d79));rock.position.set(x,.65,z);rock.scale.y=.7;rock.castShadow=true;scene.add(rock);}
 }
 for(let i=0;i<12;i++){const a=i/12*Math.PI*2,r=18+Math.random()*27,x=Math.cos(a)*r,z=Math.sin(a)*r;
  const base=new THREE.Mesh(new THREE.BoxGeometry(7,3.5,7),mat(i%2?0x927a5c:0x7e8790));base.position.set(x,1.75,z);base.castShadow=true;base.receiveShadow=true;scene.add(base);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(5.8,2.8,4),mat(0x493c35));roof.rotation.y=Math.PI/4;roof.position.set(x,4.8,z);roof.castShadow=true;scene.add(roof);
  for(const side of [-1,1]){const win=new THREE.Mesh(new THREE.BoxGeometry(.08,1,.9),mat(0x8edaff));win.position.set(x+side*3.53,2,z);scene.add(win);}
 }
 const zone=new THREE.Mesh(new THREE.CylinderGeometry(1,1,35,80,1,true),new THREE.MeshBasicMaterial({color:0x49d7ff,transparent:true,opacity:.055,side:THREE.DoubleSide,depthWrite:false}));zone.position.y=17.5;scene.add(zone);
 const ring=new THREE.Mesh(new THREE.RingGeometry(.985,1,100),new THREE.MeshBasicMaterial({color:0x63e3ff,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.12;scene.add(ring);window.zoneMesh=zone;window.zoneRing=ring;
 clock=new THREE.Clock();animate();
}
function avatar(color){
 const g=new THREE.Group(),body=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.9,4,8),mat(color));body.position.y=1.2;body.castShadow=true;g.add(body);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.34,12,10),mat(0xf0c6a4));head.position.y=2.05;head.castShadow=true;g.add(head);
 const pack=new THREE.Mesh(new THREE.BoxGeometry(.55,.65,.25),mat(0x293a48));pack.position.set(0,1.25,-.43);g.add(pack);
 const gun=new THREE.Group();const barrel=new THREE.Mesh(new THREE.BoxGeometry(.16,.16,1.05),mat(0x202b35));barrel.position.z=.48;gun.add(barrel);
 const grip=new THREE.Mesh(new THREE.BoxGeometry(.15,.3,.18),mat(0x111820));grip.position.set(0,-.17,.25);gun.add(grip);gun.position.set(.45,1.35,.22);g.add(gun);g.userData.gun=gun;
 return g;
}
function lootMesh(item){
 const group=new THREE.Group(),colors={rifle:0x53c9ff,shotgun:0xff9d54,medkit:0x65e39a,ammo:0xf2d36b};
 const box=new THREE.Mesh(new THREE.BoxGeometry(.75,.65,.75),mat(colors[item.type]||0xffffff));box.position.y=.55;box.castShadow=true;group.add(box);
 const beam=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,2.8,8),new THREE.MeshBasicMaterial({color:colors[item.type],transparent:true,opacity:.22}));beam.position.y=1.8;group.add(beam);
 group.position.set(item.x,0,item.z);scene.add(group);return group;
}
function updateState(s){
 state=s;
 for(const [id,p] of Object.entries(s.players)){if(!players.has(id)){const g=avatar(p.color);scene.add(g);players.set(id,g);if(id===myId)myAvatar=g;}
  const g=players.get(id);g.visible=p.alive;g.position.set(p.x,0,p.z);g.rotation.y=p.yaw;
  if(g.userData.gun){const weaponColor=p.weapon==="shotgun"?0xd78d45:p.weapon==="rifle"?0x4da9c9:0x202b35;g.userData.gun.children[0].material.color.setHex(weaponColor);}
 }
 for(const [id,g] of players)if(!s.players[id]){scene.remove(g);players.delete(id);}
 const activeLoot=new Set(s.loot.map(l=>l.id));
 for(const item of s.loot){if(!lootMeshes.has(item.id))lootMeshes.set(item.id,lootMesh(item));}
 for(const [id,g] of lootMeshes)if(!activeLoot.has(id)){scene.remove(g);lootMeshes.delete(id);}
 const me=s.players[myId];if(me){$("health").textContent=Math.ceil(me.health);$("healthfill").style.width=me.health+"%";$("ammo").textContent=me.weapon.toUpperCase()+" · "+me.ammo;}
 $("zone").textContent=Math.round(s.zone.radius)+"m";const alive=Object.values(s.players).filter(p=>p.alive);$("alive").textContent=alive.length+" PLAYERS LEFT";
 $("players").innerHTML=Object.values(s.players).sort((a,b)=>b.kills-a.kills).map(p=>`<div class="playerline ${p.id===myId?"me":""}"><span>${esc(p.name)}${p.id===myId?" (YOU)":""}</span><b>${p.kills} K</b></div>`).join("");
 window.zoneMesh.scale.set(s.zone.radius,s.zone.radius,1);window.zoneMesh.position.x=s.zone.x;window.zoneMesh.position.z=s.zone.z;window.zoneRing.scale.set(s.zone.radius,s.zone.radius,1);window.zoneRing.position.x=s.zone.x;window.zoneRing.position.z=s.zone.z;
 $("phaseTag").textContent=s.phase==="drop"?"PARACHUTE DROP · "+Math.ceil(s.dropRemaining/1000)+"s":s.phase==="battle"?"SURVIVE THE STORM":"WAITING";
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);
 for(const g of lootMeshes.values()){g.rotation.y+=dt*.8;g.position.y=.15+Math.sin(performance.now()*.002+g.position.x)*.12;}
 const me=state?.players?.[myId];
 if(me&&gameStarted){
  const drop=state.phase==="drop";
  const forward=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const targetY=drop?Math.max(2,8*(state.dropRemaining/9000)):0;
  camera.position.set(me.x-forward.x*(drop?10:7),targetY+(drop?8:4.2),me.z-forward.z*(drop?10:7));
  camera.lookAt(me.x,drop?targetY+1.4:1.5,me.z);
  if(myAvatar){myAvatar.position.y=drop?targetY:0;myAvatar.rotation.y=me.yaw;}
 }else{camera.position.set(0,24,35);camera.lookAt(0,0,0);}
 renderer.render(scene,camera);
}
function enter(data){if(data.error){$("error").textContent=data.error;return;}myId=data.id;roomCode=data.code;$("lobby").style.display="none";$("hud").style.display="block";$("notice").textContent="ROOM "+roomCode+" — WAITING FOR PLAYERS";$("start").style.display="block";}
$("create").onclick=()=>socket.emit("createRoom",{name:$("name").value.trim()||"Player"},enter);
$("join").onclick=()=>socket.emit("joinRoom",{name:$("name").value.trim()||"Player",code:$("room").value.trim()},enter);
$("start").onclick=()=>socket.emit("startMatch");
socket.on("state",updateState);
socket.on("matchStarted",()=>{gameStarted=true;$("start").style.display="none";$("notice").textContent="JUMP! PARACHUTE OPEN";setTimeout(()=>$("notice").textContent="",2400);});
socket.on("notice",m=>{$("notice").textContent=m;setTimeout(()=>$("notice").textContent="",2600);});
socket.on("winner",name=>{$("winner").textContent=name===state?.players?.[myId]?.name?"VICTORY!":name+" WINS";$("result").style.display="grid";});
document.addEventListener("mousemove",e=>{if(document.pointerLockElement===renderer?.domElement){yaw-=e.movementX*.0025;pitch=Math.max(-.35,Math.min(.35,pitch-e.movementY*.0015));}});
// Touch-drag on the right half of the screen rotates the camera. The joystick owns the left half.
let lookPointer=null,lastLookX=0,lastLookY=0;
renderer.domElement.addEventListener("pointerdown",e=>{
 if(e.pointerType==="touch" && e.clientX>innerWidth*.38){lookPointer=e.pointerId;lastLookX=e.clientX;lastLookY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);}
});
renderer.domElement.addEventListener("pointermove",e=>{
 if(e.pointerType==="touch" && e.pointerId===lookPointer){
  const dx=e.clientX-lastLookX,dy=e.clientY-lastLookY;lastLookX=e.clientX;lastLookY=e.clientY;
  yaw-=dx*.006;pitch=Math.max(-.35,Math.min(.35,pitch-dy*.003));
 }
});
function stopLook(e){if(e.pointerId===lookPointer)lookPointer=null;}
renderer.domElement.addEventListener("pointerup",stopLook);renderer.domElement.addEventListener("pointercancel",stopLook);
document.addEventListener("keydown",e=>{keys[e.code]=true;if(e.code==="KeyE")socket.emit("pickup");});
document.addEventListener("keyup",e=>keys[e.code]=false);
function fire(){if(gameStarted)socket.emit("shoot");}
document.addEventListener("mousedown",e=>{if(e.button===0&&gameStarted){if(document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock?.();fire();}});
$("fire").addEventListener("touchstart",e=>{e.preventDefault();fire();},{passive:false});
$("lootBtn").addEventListener("pointerdown",e=>{e.preventDefault();socket.emit("pickup");});
$("sprintBtn").addEventListener("pointerdown",e=>{e.preventDefault();sprinting=true;$("sprintBtn").style.filter="brightness(1.5)";});
["pointerup","pointercancel","pointerleave"].forEach(ev=>$("sprintBtn").addEventListener(ev,()=>{sprinting=false;$("sprintBtn").style.filter="";}));
const stick=$("stick"),knob=$("knob");let stickId=null;
stick.addEventListener("pointerdown",e=>{stickId=e.pointerId;stick.setPointerCapture(stickId);moveStick.x=moveStick.y=0;moveStickMove(e);});
stick.addEventListener("pointermove",e=>{if(e.pointerId===stickId)moveStickMove(e);});
function moveStickMove(e){const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const len=Math.hypot(dx,dy),max=42;if(len>max){dx=dx/len*max;dy=dy/len*max;}moveStick.x=dx/max;moveStick.y=dy/max;knob.style.transform=`translate(${dx}px,${dy}px)`;}
function resetStick(){stickId=null;moveStick.x=moveStick.y=0;knob.style.transform="translate(0,0)";}
stick.addEventListener("pointerup",resetStick);stick.addEventListener("pointercancel",resetStick);
rendererSafe();
function rendererSafe(){init();}
setInterval(()=>{
 if(!gameStarted)return;
 const forward=keys.KeyW||keys.ArrowUp||moveStick.y<-.18,back=keys.KeyS||keys.ArrowDown||moveStick.y>.18;
 const left=keys.KeyA||keys.ArrowLeft||moveStick.x<-.18,right=keys.KeyD||keys.ArrowRight||moveStick.x>.18;
 
 socket.emit("input",{forward,back,left,right,yaw,sprint:sprinting});
},50);
addEventListener("resize",()=>{if(!camera)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

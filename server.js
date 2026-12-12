const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express(), server = http.createServer(app), io = new Server(server);
const PORT = process.env.PORT || 3000, MAX_PLAYERS = 10, ARENA_RADIUS = 55;
app.use(express.static("public"));

const WEAPONS = {
  pistol: { damage: 25, range: 25, cooldown: 420, ammo: 36 },
  rifle: { damage: 18, range: 42, cooldown: 145, ammo: 90 },
  shotgun: { damage: 12, range: 13, cooldown: 780, ammo: 24 }
};
const rooms = new Map();
function makeLoot() {
  const types = ["rifle","shotgun","medkit","ammo","rifle","shotgun"];
  return Array.from({length:18}, (_,i)=>({
    id:"loot"+i, type:types[i%types.length],
    x:(Math.random()-.5)*82, z:(Math.random()-.5)*82
  }));
}
function newRoom(code) {
  return {code,players:{},loot:[],started:false,phase:"lobby",
    zone:{x:0,z:0,radius:ARENA_RADIUS,target:12,nextShrink:0},
    lastTick:Date.now(),dropEndsAt:0};
}
function makePlayer(id,name) {
  return {id,name:String(name||"Player").slice(0,16),x:(Math.random()-.5)*12,z:(Math.random()-.5)*12,
    yaw:0,health:100,alive:true,landed:false,kills:0,color:["#45d6ff","#ffb347","#b78cff","#ff6685","#6be39b"][Math.floor(Math.random()*5)],
    weapon:"pistol",ammo:36,input:{forward:false,back:false,left:false,right:false,yaw:0},lastShot:0};
}
function snapshot(room) {
  const players={};
  for(const [id,p] of Object.entries(room.players)) players[id]={
    id,name:p.name,x:p.x,z:p.z,yaw:p.yaw,health:p.health,alive:p.alive,landed:p.landed,
    kills:p.kills,color:p.color,weapon:p.weapon,ammo:p.ammo
  };
  return {code:room.code,started:room.started,phase:room.phase,players,loot:room.loot,zone:room.zone,
    dropRemaining:Math.max(0,room.dropEndsAt-Date.now())};
}
function broadcast(room){io.to(room.code).emit("state",snapshot(room));}
io.on("connection",socket=>{
  socket.on("createRoom",({name},cb=()=>{})=>{
    let code; do{code=crypto.randomBytes(3).toString("hex").toUpperCase();}while(rooms.has(code));
    const room=newRoom(code);rooms.set(code,room);join(socket,room,name,cb);
  });
  socket.on("joinRoom",({code,name},cb=()=>{})=>{
    const room=rooms.get(String(code||"").toUpperCase());
    if(!room)return cb({error:"Room not found. Check the code."});
    if(room.started)return cb({error:"This match has already started."});
    join(socket,room,name,cb);
  });
  function join(sock,room,name,cb){
    if(Object.keys(room.players).length>=MAX_PLAYERS)return cb({error:"Room full (10 players maximum)."});
    sock.join(room.code);sock.data.room=room.code;room.players[sock.id]=makePlayer(sock.id,name);
    cb({code:room.code,id:sock.id});broadcast(room);
  }
  socket.on("startMatch",()=>{
    const room=rooms.get(socket.data.room);if(!room||room.started)return;
    if(Object.keys(room.players).length<2)return socket.emit("notice","At least 2 players are required.");
    room.started=true;room.phase="drop";room.loot=makeLoot();room.dropEndsAt=Date.now()+9000;
    room.zone.nextShrink=Date.now()+45000;
    for(const p of Object.values(room.players)){p.x=(Math.random()-.5)*65;p.z=(Math.random()-.5)*65;p.landed=false;}
    io.to(room.code).emit("matchStarted");broadcast(room);
  });
  socket.on("input",input=>{
    const room=rooms.get(socket.data.room),p=room&&room.players[socket.id];
    if(!p||!p.alive||!room.started)return;
    p.input={forward:!!input.forward,back:!!input.back,left:!!input.left,right:!!input.right,yaw:Number.isFinite(input.yaw)?input.yaw:p.yaw,sprint:!!input.sprint};
  });
  socket.on("pickup",()=>{
    const room=rooms.get(socket.data.room),p=room&&room.players[socket.id];
    if(!p||!p.alive||!p.landed)return;
    const i=room.loot.findIndex(l=>Math.hypot(l.x-p.x,l.z-p.z)<3.2);
    if(i<0)return;
    const item=room.loot.splice(i,1)[0];
    if(WEAPONS[item.type]){p.weapon=item.type;p.ammo+=WEAPONS[item.type].ammo;socket.emit("notice",item.type.toUpperCase()+" equipped");}
    else if(item.type==="medkit"){p.health=Math.min(100,p.health+40);socket.emit("notice","Medkit used: +40 health");}
    else {p.ammo+=30;socket.emit("notice","+30 ammo");}
    broadcast(room);
  });
  socket.on("shoot",()=>{
    const room=rooms.get(socket.data.room),shooter=room&&room.players[socket.id];
    if(!room||!room.started||!shooter||!shooter.alive||!shooter.landed||shooter.ammo<=0)return;
    const w=WEAPONS[shooter.weapon]||WEAPONS.pistol,now=Date.now();
    if(now-shooter.lastShot<w.cooldown)return;shooter.lastShot=now;shooter.ammo--;
    const dx=Math.sin(shooter.yaw),dz=Math.cos(shooter.yaw);
    for(const p of Object.values(room.players)){
      if(p.id===shooter.id||!p.alive)continue;
      const vx=p.x-shooter.x,vz=p.z-shooter.z,along=vx*dx+vz*dz;
      if(along<0||along>w.range)continue;
      const side=Math.abs(vx*dz-vz*dx);
      const spread=shooter.weapon==="shotgun"?2.8:1.1;
      if(side<spread){p.health=Math.max(0,p.health-w.damage);if(!p.health){p.alive=false;shooter.kills++;io.to(room.code).emit("notice",`${p.name} was eliminated by ${shooter.name}.`);}break;}
    }
    broadcast(room);
  });
  socket.on("disconnect",()=>{
    const room=rooms.get(socket.data.room);if(!room)return;delete room.players[socket.id];
    if(!Object.keys(room.players).length)rooms.delete(room.code);else broadcast(room);
  });
});
setInterval(()=>{
  const now=Date.now();
  for(const room of rooms.values()){
    if(!room.started)continue;
    const dt=Math.min((now-room.lastTick)/1000,.1);room.lastTick=now;
    if(room.phase==="drop"&&now>=room.dropEndsAt){room.phase="battle";for(const p of Object.values(room.players))p.landed=true;io.to(room.code).emit("notice","Touchdown! Find loot and survive.");}
    for(const p of Object.values(room.players)){
      if(!p.alive||!p.landed)continue;
      p.yaw=p.input.yaw;const f=(p.input.forward?1:0)-(p.input.back?1:0),s=(p.input.right?1:0)-(p.input.left?1:0),len=Math.hypot(f,s)||1;
      const speed=p.input.sprint?14:9;p.x+=(Math.sin(p.yaw)*f+Math.cos(p.yaw)*s)/len*speed*dt;
      p.z+=(Math.cos(p.yaw)*f-Math.sin(p.yaw)*s)/len*speed*dt;
      p.x=Math.max(-ARENA_RADIUS,Math.min(ARENA_RADIUS,p.x));p.z=Math.max(-ARENA_RADIUS,Math.min(ARENA_RADIUS,p.z));
      if(Math.hypot(p.x-room.zone.x,p.z-room.zone.z)>room.zone.radius)p.health=Math.max(0,p.health-7*dt);
      if(p.health<=0){p.health=0;p.alive=false;io.to(room.code).emit("notice",`${p.name} was lost in the storm.`);}
    }
    if(now>room.zone.nextShrink&&room.zone.radius>room.zone.target)room.zone.radius=Math.max(room.zone.target,room.zone.radius-4*dt);
    const alive=Object.values(room.players).filter(p=>p.alive);
    if(alive.length===1)io.to(room.code).emit("winner",alive[0].name);
    broadcast(room);
  }
},50);
server.listen(PORT,()=>console.log(`Skyfall running at http://localhost:${PORT}`));

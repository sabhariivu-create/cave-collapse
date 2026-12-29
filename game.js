(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const W = 960, H = 540;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rand = (a, b) => a + Math.random() * (b - a);
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  const ui = {
    level: document.getElementById("levelLabel"), crystals: document.getElementById("crystalLabel"),
    score: document.getElementById("scoreLabel"), best: document.getElementById("bestLabel"),
    hud: document.getElementById("gameHud"), hudControls: document.getElementById("hudControls"),
    hudScore: document.getElementById("hudScore"), hudTimer: document.getElementById("hudTimer"),
    hudHealth: document.getElementById("hudHealth"), hudTools: document.getElementById("hudTools"),
    hudToolCount: document.getElementById("hudToolCount"),
    hudPause: document.getElementById("hudPauseButton"), hudRestart: document.getElementById("hudRestartButton"),
    hudSound: document.getElementById("hudSoundButton"), hudInventory: document.getElementById("hudInventoryButton"),
    inventoryPanel: document.getElementById("inventoryPanel"), inventoryClose: document.getElementById("inventoryCloseButton"),
    inventoryProgressText: document.getElementById("inventoryProgressText"), inventoryProgressBar: document.getElementById("inventoryProgressBar"),
    inventoryObjective: document.getElementById("inventoryObjective"),
    menu: document.getElementById("menuScreen"), pause: document.getElementById("pauseScreen"),
    message: document.getElementById("messageScreen"), messageCode: document.getElementById("messageCode"),
    messageTitle: document.getElementById("messageTitle"), messageText: document.getElementById("messageText"),
    messageButton: document.getElementById("messageButton"), objectiveSummary: document.getElementById("objectiveSummary"),
    gameOverCheckpoint: document.getElementById("gameOverCheckpointButton"), canvasWrap: document.getElementById("canvasWrap"),
    touchControls: document.getElementById("touchControls"),
    victory: document.getElementById("victoryScreen"), victoryTotalScore: document.getElementById("victoryTotalScore"),
    victoryLevelCount: document.getElementById("victoryLevelCount"), victoryToolCount: document.getElementById("victoryToolCount")
  };

  const input = {
    left: false, right: false, jump: false, jumpPressed: false, sprint: false, interactPressed:false,
    key(e, down) {
      const key = e.key.toLowerCase();
      if (["arrowleft","arrowright","arrowup"," ","a","d","w","p","escape","shift","e"].includes(key)) e.preventDefault();
      if (key === "arrowleft" || key === "a") this.left = down;
      if (key === "arrowright" || key === "d") this.right = down;
      if (key === "arrowup" || key === "w" || key === " ") {
        if (down && !this.jump) this.jumpPressed = true;
        this.jump = down;
      }
      if (key === "shift") this.sprint = down;
      if (key === "e" && down) this.interactPressed=true;
      if (down && (key === "p" || key === "escape")) game.togglePause();
    },
    reset() { this.left = this.right = this.jump = this.jumpPressed = this.sprint = this.interactPressed = false; }
  };
  window.addEventListener("keydown", e => input.key(e, true));
  window.addEventListener("keyup", e => input.key(e, false));
  window.addEventListener("blur", () => input.reset());

  document.querySelectorAll("[data-action]").forEach(button => {
    const action = button.dataset.action;
    const set = down => {
      if (action === "left") input.left = down;
      if (action === "right") input.right = down;
      if (action === "jump") {
        if (down && !input.jump) input.jumpPressed = true;
        input.jump = down;
      }
      if (action === "interact" && down) input.interactPressed=true;
    };
    button.addEventListener("pointerdown", e => { e.preventDefault(); button.setPointerCapture(e.pointerId); set(true); });
    button.addEventListener("pointerup", () => set(false));
    button.addEventListener("pointercancel", () => set(false));
  });

  const audio = {
    context: null, muted:false, musicVolume:.35, sfxVolume:.70,
    musicTimer:null, musicStep:0,
    loadPreferences(){
      try{
        const saved=JSON.parse(localStorage.getItem("g0164Audio")||"{}");
        this.musicVolume=Number.isFinite(saved.musicVolume)?clamp(saved.musicVolume,0,1):.35;
        this.sfxVolume=Number.isFinite(saved.sfxVolume)?clamp(saved.sfxVolume,0,1):.70;
        this.muted=saved.muted===true;
      }catch{
        this.musicVolume=.35;this.sfxVolume=.70;this.muted=false;
      }
    },
    savePreferences(){
      localStorage.setItem("g0164Audio",JSON.stringify({musicVolume:this.musicVolume,sfxVolume:this.sfxVolume,muted:this.muted}));
    },
    init() {
      if (!this.context) this.context = new (window.AudioContext || window.webkitAudioContext)();
      if (this.context.state === "suspended") this.context.resume();
    },
    tone(freq, duration, type = "sine", volume = .06, slide = 0, channel="sfx") {
      if (!this.context || this.muted) return;
      const now = this.context.currentTime;
      const osc = this.context.createOscillator(), gain = this.context.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), now + duration);
      const channelVolume=channel==="music"?this.musicVolume:this.sfxVolume;
      gain.gain.setValueAtTime(volume*channelVolume, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + duration);
      osc.connect(gain); gain.connect(this.context.destination);
      osc.start(now); osc.stop(now + duration);
    },
    jump() { this.tone(260,.11,"square",.035,130); },
    crystal() { this.tone(620,.12,"sine",.05,320); },
    rock() { this.tone(95,.18,"sawtooth",.08,-50); },
    death() { this.tone(180,.35,"sawtooth",.07,-130); },
    win() { this.tone(420,.18,"sine",.06,180); setTimeout(() => this.tone(620,.22,"sine",.05,180),120); },
    toggle() { this.muted=!this.muted;this.savePreferences();if(this.muted)this.stopMusic();else this.startMusic();return this.muted; },
    startMusic(){
      if(!this.context||this.muted||this.musicTimer)return;
      const notes=[110,130.81,98,146.83,110,164.81,130.81,98];
      const step=()=>{if(this.muted||!this.context)return;const note=notes[this.musicStep%notes.length];this.tone(note,.48,"sine",.055,0,"music");this.tone(note/2,.7,"triangle",.025,0,"music");this.musicStep++;};
      step();this.musicTimer=setInterval(step,900);
    },
    stopMusic(){if(this.musicTimer){clearInterval(this.musicTimer);this.musicTimer=null;}}
  };

  class Player {
    constructor(x, y) {
      this.x=x; this.y=y; this.w=30; this.h=42;
      this.vx=0; this.vy=0; this.onGround=false; this.facing=1;
      this.spawnX=x; this.spawnY=y; this.invincible=0; this.anim=0;
      this.coyote=0; this.jumpBuffer=0;
      this.wasOnGround=false; this.landTime=0; this.collectTime=0;
      this.stepTimer=0;
    }
    update(dt, platforms, worldWidth, gates=[]) {
      this.anim+=dt;
      this.stepTimer-=dt;
      this.wasOnGround=this.onGround;
      const accel=1500, max=input.sprint?360:270, friction=1800;
      if (input.jumpPressed) this.jumpBuffer=.12;
      input.jumpPressed=false;
      this.jumpBuffer=Math.max(0,this.jumpBuffer-dt);
      if (this.onGround) this.coyote=.1;
      else this.coyote=Math.max(0,this.coyote-dt);
      if (input.left) { this.vx-=accel*dt; this.facing=-1; }
      if (input.right) { this.vx+=accel*dt; this.facing=1; }
      if (!input.left && !input.right) {
        if (Math.abs(this.vx)<friction*dt) this.vx=0;
        else this.vx-=Math.sign(this.vx)*friction*dt;
      }
      this.vx=clamp(this.vx,-max,max);
      if(this.onGround&&Math.abs(this.vx)>20&&this.stepTimer<=0){
        this.stepTimer=input.sprint?.23:.31;
        audio.tone(72,.045,"square",.018,-12,"sfx");
      }
      if (this.jumpBuffer>0 && this.coyote>0) {
        this.vy=-545; this.onGround=false; audio.jump();
        this.coyote=0; this.jumpBuffer=0;
      }
      this.vy=Math.min(760,this.vy+1150*dt);
      this.x+=this.vx*dt;
      this.x=clamp(this.x,0,worldWidth-this.w);
      for (const p of platforms) {
        if (overlap(this,p) && this.vx!==0) {
          if (this.vx>0) this.x=p.x-this.w; else this.x=p.x+p.w;
          this.vx=0;
        }
        for(const g of gates){
          if(!g.closed||!overlap(this,g))continue;
          if(this.vx>0)this.x=g.x-this.w;
          else if(this.vx<0)this.x=g.x+g.w;
          this.vx=0;
        }
      }
      this.y+=this.vy*dt; this.onGround=false;
      if(this.y<0){this.y=0;this.vy=Math.max(0,this.vy);}
      for (const p of platforms) {
        if (overlap(this,p)) {
          if (this.vy>=0 && this.y+this.h-this.vy*dt<=p.y+8) {
            this.y=p.y-this.h; this.vy=0; this.onGround=true;
            if (p.breaking) p.step();
          } else if (this.vy<0 && this.y-this.vy*dt>=p.y+p.h-8) {
            this.y=p.y+p.h; this.vy=0;
          }
          if(this.onGround&&!this.wasOnGround)this.landTime=.18;
          for(const g of gates){
            if(!g.closed||!overlap(this,g))continue;
            if(this.vy>=0)this.y=g.y-this.h;
            else this.y=g.y+g.h;
            this.vy=0;
          }
        }
      }
      this.landTime=Math.max(0,this.landTime-dt);
      this.collectTime=Math.max(0,this.collectTime-dt);
      this.invincible=Math.max(0,this.invincible-dt);
    }
    draw(c, camX) {
      const x=Math.round(this.x-camX), y=Math.round(this.y);
      const speed=Math.abs(this.vx);
      const run=this.onGround&&speed>155;
      const walking=this.onGround&&speed>20;
      const phase=Math.floor(this.anim*(run?13:7))%4;
      const bob=walking?(phase===0||phase===2?1:0):0;
      const air=this.vy< -35?"jump":this.vy>70?"fall":"float";
      const stride=walking?(phase===0||phase===2?5:-5):0;
      const armSwing=walking?(phase===0||phase===2?5:-5):0;
      const landing=this.landTime>0?Math.sin(this.landTime/.18*Math.PI):0;
      const collect=this.collectTime>0?Math.sin(this.collectTime/.22*Math.PI):0;
      const squash=landing*.18;
      const stretch=air==="jump"? .08:0;
      c.save(); c.translate(x+this.w/2,y+bob);
      c.scale(this.facing*(1+squash),1+stretch-squash);
      c.fillStyle="rgba(255,177,59,.12)";
      c.fillRect(-22,-14,44,58);
      c.fillStyle="#ffb13b";
      c.fillRect(-15,-10,4,4); c.fillRect(11,-10,4,4);
      c.fillStyle="#3b2632";
      c.fillRect(-10,2,20,9); c.fillRect(-13,10,26,22);
      c.fillStyle="#d9b36a";
      c.fillRect(-9,-7,18,11); c.fillRect(-11,-3,22,5);
      c.fillStyle="#f2d49b";
      c.fillRect(-7,-5,14,8);
      c.fillStyle="#332436";
      c.fillRect(-7,-3,4,3); c.fillRect(3,-3,4,3);
      c.fillStyle="#ffb13b";
      c.fillRect(-12,-10,24,4); c.fillRect(-8,-14,16,4);
      c.fillStyle="#ffe6a3";
      c.fillRect(-5,-13,10,4);
      c.fillStyle="#7a5141";
      c.fillRect(-13,12,26,5);
      c.fillStyle="#9070ff";
      c.fillRect(-5,15,8,8); c.fillRect(-3,17,4,4);
      c.fillStyle="#ad8c77";
      if(air==="jump"){
        c.fillRect(-17,8,5,12);c.fillRect(12,8,5,12);
      }else if(air==="fall"){
        c.fillRect(-18,14,5,13);c.fillRect(13,14,5,13);
      }else{
        c.fillRect(-17-armSwing,15,5,13);c.fillRect(12+armSwing,15,5,13);
      }
      c.fillStyle="#ad8c77";
      if(air==="jump"){
        c.fillRect(-11,31,7,8);c.fillRect(4,28,7,8);
        c.fillStyle="#201722";c.fillRect(-13,37,9,3);c.fillRect(5,34,9,3);
      }else if(air==="fall"){
        c.fillRect(-11,31,7,10);c.fillRect(4,31,7,10);
        c.fillStyle="#201722";c.fillRect(-13,39,9,3);c.fillRect(4,39,9,3);
      }else{
        c.fillRect(-11+stride,32,7,10);c.fillRect(4-stride,32,7,10);
        c.fillStyle="#201722";c.fillRect(-13+stride,40,9,3);c.fillRect(4-stride,40,9,3);
      }
      c.fillStyle="#ffb13b";
      c.fillRect(13,7,5,5); c.fillRect(17,9,3,3);
      if(collect>0){
        c.fillStyle=`rgba(255,177,59,${collect*.55})`;c.fillRect(-22,-22,44,44);
        c.fillStyle=`rgba(144,112,255,${collect*.65})`;c.fillRect(-15,-15,30,30);
      }
      c.restore();
    }
  }

  class Platform {
    constructor(x,y,w,h,type="stone",motion=null) {
      this.x=x; this.y=y; this.w=w; this.h=h; this.type=type;
      this.breaking=false; this.timer=0; this.falling=false; this.vy=0;
      this.baseX=x;this.baseY=y;this.motion=motion;this.motionTime=0;this.prevX=x;this.prevY=y;
    }
    step() {
      if (this.type==="crumble" && !this.breaking) { this.breaking=true; this.timer=.55; }
    }
    update(dt) {
      if(this.state==="victory"){
        this.victoryTime+=dt;
        this.particles.forEach(p=>p.update(dt));this.particles=this.particles.filter(p=>p.life>0);
        if(this.victoryTime>4.5)this.showVictoryScreen();
        return;
      }
      this.prevX=this.x;this.prevY=this.y;
      if(this.motion){
        this.motionTime+=dt;
        const phase=this.motion.phase||0;
        const offset=Math.sin(this.motionTime*this.motion.speed+phase)*this.motion.range;
        if(this.motion.axis==="x")this.x=this.baseX+offset;
        else this.y=this.baseY+offset;
      }
      if (this.breaking) {
        this.timer-=dt;
        if (this.timer<=0) { this.falling=true; this.breaking=false; }
      }
      if (this.falling) { this.vy+=900*dt; this.y+=this.vy*dt; }
    }
    draw(c,camX) {
      if (this.falling && this.y>H+100) return;
      const x=this.x-camX, y=this.y;
      if(this.motion){
        c.fillStyle="rgba(144,112,255,.22)";
        if(this.motion.axis==="x"){
          c.fillRect(this.baseX-this.motion.range-camX,this.baseY+this.h/2,this.motion.range*2,2);
        }else{
          c.fillRect(this.baseX-camX+this.w/2,this.baseY-this.motion.range,2,this.motion.range*2);
        }
      }
      const base=this.type==="crumble"?"#68473b":"#382d35";
      c.fillStyle=base;c.fillRect(Math.round(x),Math.round(y),this.w,this.h);
      c.fillStyle=this.type==="crumble"?"#9b6850":"#65494d";
      c.fillRect(Math.round(x),Math.round(y),this.w,6);
      c.fillStyle=this.type==="crumble"?"#4d342f":"#241f28";
      for(let sx=x+8;sx<x+this.w;sx+=32)c.fillRect(Math.round(sx),Math.round(y+7),4,Math.max(5,this.h-10));
      c.fillStyle="rgba(255,177,59,.16)";
      for(let sx=x+18;sx<x+this.w;sx+=64)c.fillRect(Math.round(sx),Math.round(y+10),10,3);
      c.fillStyle="#1b171d";
      for(let sx=x+24;sx<x+this.w;sx+=48)c.fillRect(Math.round(sx),Math.round(y+this.h-8),14,4);
      c.fillStyle="#8f704e";
      c.fillRect(Math.round(x+8),Math.round(y+2),this.w-16,2);
      if(this.type==="crumble"){
        c.fillStyle="#b37a57";
        c.fillRect(Math.round(x+18),Math.round(y+8),3,10);
        c.fillRect(Math.round(x+21),Math.round(y+15),8,3);
        c.fillRect(Math.round(x+29),Math.round(y+18),3,8);
      }
      if (this.breaking) {
        c.fillStyle=`rgba(255,177,59,${.25+Math.sin(this.timer*35)*.2})`;
        c.fillRect(x,y,this.w,this.h);
      }
    }
  }

  class Crystal {
    constructor(x,y,hidden=false) { this.x=x; this.y=y; this.w=24; this.h=30; this.taken=false; this.phase=rand(0,6);this.hidden=hidden; }
    update(dt) { this.phase+=dt*3; }
    draw(c,camX,reveal=false) {
      if(this.taken)return;
      if(this.hidden&&!reveal){c.globalAlpha=.08;c.fillStyle="#9070ff";c.fillRect(Math.round(this.x-camX+8),Math.round(this.y+8),8,8);c.globalAlpha=1;return;}
      const x=Math.round(this.x-camX+12),y=Math.round(this.y+15+Math.sin(this.phase)*5);
      c.save(); c.translate(x,y); c.rotate(Math.sin(this.phase)*.12);
      c.fillStyle=`rgba(144,112,255,${.08+.05*Math.sin(this.phase*2)})`;c.fillRect(-16,-18,32,36);
      c.fillStyle="#5b3cb3"; c.beginPath(); c.moveTo(0,-14);c.lineTo(10,-4);c.lineTo(6,13);c.lineTo(-7,13);c.lineTo(-11,-4);c.closePath();c.fill();
      c.fillStyle="#9070ff"; c.beginPath(); c.moveTo(0,-11);c.lineTo(6,-3);c.lineTo(3,9);c.lineTo(-4,9);c.lineTo(-7,-3);c.closePath();c.fill();
      c.fillStyle="#d9cfff"; c.fillRect(-1,-8,3,10);c.fillRect(-5,-2,3,6);
      c.fillStyle="#7658dc";c.fillRect(5,-2,3,8);
      c.fillStyle=`rgba(217,207,255,${.25+.35*Math.sin(this.phase*3)})`;c.fillRect(-13,-13,3,3);
      c.restore();
    }

    class Tool {
      constructor(x,y,type,hidden=false) { this.x=x;this.y=y;this.w=30;this.h=30;this.type=type;this.taken=false;this.phase=rand(0,6);this.hidden=hidden; }
      update(dt){this.phase+=dt*3;}
      draw(c,camX,reveal=false){
        if(this.taken)return;
        if(this.hidden&&!reveal){c.globalAlpha=.07;c.fillStyle="#ffb13b";c.fillRect(Math.round(this.x-camX+12),Math.round(this.y+12),6,6);c.globalAlpha=1;return;}
        const x=Math.round(this.x-camX+15),y=Math.round(this.y+15+Math.sin(this.phase)*4);
        c.save();c.translate(x,y);
        c.fillStyle=`rgba(255,177,59,${.06+.06*Math.sin(this.phase*2)})`;c.fillRect(-18,-18,36,36);
        if(this.type==="rope"){
          c.strokeStyle="#c28a54";c.lineWidth=3;c.beginPath();c.arc(0,0,9,0,7);c.stroke();
          c.strokeStyle="#f0c76d";c.lineWidth=2;c.beginPath();c.arc(0,0,5,0,7);c.stroke();
          c.fillStyle="#d7b17c";c.fillRect(-12,-2,7,4);
        }else if(this.type==="lantern"){
          c.fillStyle="#332436";c.fillRect(-8,-7,16,15);c.fillStyle="#ffb13b";c.fillRect(-5,-4,10,9);
          c.fillStyle="#ffe6a3";c.fillRect(-2,-2,4,5);c.fillStyle="#7a5141";c.fillRect(-10,-9,20,3);
          c.strokeStyle="#c28a54";c.lineWidth=2;c.beginPath();c.arc(0,-9,6,Math.PI,0);c.stroke();
        }else if(this.type==="gear"){
          c.fillStyle="#6b5548";c.fillRect(-10,-8,7,17);c.fillRect(3,-8,7,17);
          c.fillStyle="#ffb13b";c.fillRect(-13,-10,13,4);c.fillRect(0,-10,13,4);
          c.fillStyle="#d7b17c";c.fillRect(-8,-4,3,9);c.fillRect(5,-4,3,9);
          c.strokeStyle="#c28a54";c.lineWidth=2;c.beginPath();c.moveTo(-7,-6);c.lineTo(7,6);c.stroke();
        }else{
          c.fillStyle="#b58b55";c.fillRect(-12,-10,24,20);c.fillStyle="#e2c99e";c.fillRect(-9,-7,18,14);
          c.fillStyle="#5b3cb3";c.fillRect(-6,-4,5,4);c.fillRect(2,-1,5,4);
          c.strokeStyle="#6b5548";c.lineWidth=1;c.beginPath();c.moveTo(-7,5);c.lineTo(0,0);c.lineTo(7,5);c.stroke();
        }
        c.restore();
      }
    }
  }

  class Rock {
    constructor(x,y) { this.x=x; this.y=y; this.w=26; this.h=26; this.vy=80; this.active=true; this.rot=0; }
    update(dt) { this.vy+=900*dt; this.y+=this.vy*dt; this.rot+=dt*5; }
    draw(c,camX) {
      if(!this.active)return;
      c.save();c.translate(Math.round(this.x-camX+13),Math.round(this.y+13));c.rotate(this.rot);
      c.fillStyle="#352a2d";c.beginPath();c.moveTo(-12,-7);c.lineTo(-4,-13);c.lineTo(10,-9);c.lineTo(13,5);c.lineTo(3,13);c.lineTo(-11,8);c.closePath();c.fill();
      c.fillStyle="#6b5548";c.beginPath();c.moveTo(-8,-7);c.lineTo(-3,-10);c.lineTo(7,-7);c.lineTo(9,3);c.lineTo(2,9);c.lineTo(-8,5);c.closePath();c.fill();
      c.fillStyle="#9a745c";c.fillRect(-5,-8,5,3);c.fillRect(3,-5,4,3);
      c.fillStyle="#241d22";c.fillRect(-7,4,5,3);c.restore();
    }

    class TimedGate {
      constructor(x,y,h,openFor=2.2,closedFor=1.8,phase=0) {
        this.x=x;this.y=y;this.w=18;this.h=h;this.openFor=openFor;this.closedFor=closedFor;
        this.phase=phase;this.time=phase;this.closed=true;
      }
      update(dt){
        this.time+=dt;
        const cycle=this.openFor+this.closedFor;
        const phase=this.time%cycle;
        this.closed=phase>=this.openFor;
        this.closing=!this.closed&&phase>this.openFor-.55;
      }
      draw(c,camX){
        const x=Math.round(this.x-camX);
        c.fillStyle=this.closed?"#8b3028":"#2d5960";
        c.fillRect(x,this.y,this.w,this.h);
        c.fillStyle=this.closed?"#e85d24":"#58c4bd";
        for(let y=this.y+6;y<this.y+this.h;y+=18)c.fillRect(x+3,y,12,3);
        if(this.closing)c.fillStyle=`rgba(255,177,59,${.35+.35*Math.sin(this.time*20)})`,c.fillRect(x-5,this.y-15,28,5);
        c.fillStyle="#ffb13b";c.fillRect(x-4,this.y-8,26,4);
        c.fillStyle=this.closed?"#e85d24":"#58c4bd";
        c.fillRect(x-2,this.y-12,22,3);
      }
    }

    class Checkpoint {
      constructor(x,y,index) { this.x=x;this.y=y;this.w=26;this.h=54;this.index=index;this.active=false;this.phase=0; }
      update(dt){this.phase+=dt;}
      draw(c,camX){
        const x=Math.round(this.x-camX);
        const pulse=.55+.45*Math.sin(this.phase*7);
        if(this.active){
          c.fillStyle=`rgba(255,177,59,${.08+pulse*.08})`;
          c.fillRect(x-18,this.y-16,56,78);
          c.fillStyle=`rgba(255,177,59,${.25+pulse*.25})`;
          c.fillRect(x-8,this.y-8,48,3);
        }
        c.fillStyle="#6b5548";c.fillRect(x+10,this.y,5,this.h);
        c.fillStyle=this.active?"#ffb13b":"#49383a";c.fillRect(x+15,this.y+5,24,15);
        c.fillStyle=this.active?"#ffe6a3":"#776c68";c.fillRect(x+18,this.y+8,18,9);
        c.fillStyle="#9070ff";c.fillRect(x+4,this.y+48,17,6);
      }
    }

    class CollapseWarning {
      constructor(x,duration=1.35) { this.x=x;this.duration=duration;this.time=this.duration;this.active=true; }
      update(dt){this.time-=dt;if(this.time<=0)this.active=false;}
      draw(c,camX){
        if(!this.active)return;
        const x=Math.round(this.x-camX), pulse=.55+.45*Math.sin(this.time*18);
        c.save();
        c.fillStyle=`rgba(232,93,36,${.18+pulse*.16})`;
        c.fillRect(x-35,0,70,H);
        c.fillStyle=`rgba(255,177,59,${.35+pulse*.35})`;
        c.fillRect(x-2,0,4,92);
        c.fillRect(x-18,86,36,4);
        c.fillStyle="#ffb13b";
        c.fillRect(x-25,10,50,3);c.fillRect(x-19,18,38,3);
        c.fillStyle="#e85d24";
        c.beginPath();c.moveTo(x-14,38);c.lineTo(x+14,38);c.lineTo(x,66);c.closePath();c.fill();
        c.fillStyle="#09070d";c.fillRect(x-2,43,4,11);c.fillRect(x-2,57,4,5);
        c.fillStyle="#f5ead7";
        c.font="900 13px Arial";c.textAlign="center";c.fillText(Math.ceil(this.time).toString(),x,84);
        c.fillStyle=`rgba(232,93,36,${.12+pulse*.15})`;
        c.fillRect(x-37,H-18,74,18);
        c.fillStyle="#e85d24";c.fillRect(x-2,H-24,4,24);
        c.restore();
      }
    }
  }

  class Particle {
    constructor(x,y,color) { this.x=x;this.y=y;this.vx=rand(-120,120);this.vy=rand(-160,-30);this.life=rand(.35,.75);this.max=this.life;this.color=color; }
    update(dt){this.vy+=400*dt;this.x+=this.vx*dt;this.y+=this.vy*dt;this.life-=dt;}
    draw(c,camX){c.globalAlpha=clamp(this.life/this.max,0,1);c.fillStyle=this.color;c.fillRect(this.x-camX,this.y,4,4);c.globalAlpha=1;}
  }

  const levels = [
    {
      name:"THE FIRST DESCENT", width:2500, spawn:[70,400], exit:[2380,390],
      platforms:[[0,470,520,90],[570,430,220,130],[850,470,320,90],[1200,410,180,150],[1430,470,280,90],[1770,410,160,150],[1980,470,520,90],
        [330,350,130,20],[690,310,120,20],[970,330,130,20],[1260,280,130,20],[1530,350,120,20],[1810,295,120,20]],
      crystals:[[370,310],[720,270],[1010,290],[1300,240],[1570,310],[1840,255],[2160,415]],
      tools:[["270","420","rope"],["620","400","lantern"],["1260","250","gear"],["1810","265","map"]],
      rocks:[],
      checkpoints:[[800,410,0],[1700,410,1]]
    },
    {
      name:"SHATTERED BRIDGE", width:2800, spawn:[60,400], exit:[2670,390],
      platforms:[[0,470,280,90],[330,470,140,90],[620,470,180,90],[850,410,100,150],[1000,470,150,90],[1200,420,130,140],[1380,470,170,90],[1600,390,110,170],[1760,470,150,90],[1960,420,130,140],[2140,470,130,90],[2320,390,120,170],[2490,470,310,90],
        [490,390,100,20,"stone",{axis:"x",range:72,speed:1.15,phase:0}],[760,300,100,20,"stone",{axis:"y",range:55,speed:1.35,phase:1}],
        [1110,300,100,20,"crumble"],[1360,260,100,20,"stone",{axis:"x",range:65,speed:1.25,phase:2}],
        [1660,250,100,20,"stone",{axis:"y",range:45,speed:1.45,phase:0}],[1900,300,100,20,"crumble"],
        [2200,280,100,20,"stone",{axis:"x",range:55,speed:1.3,phase:1}],[2420,240,100,20,"crumble"]],
      crystals:[[290,290],[540,260],[890,270],[1140,210],[1360,280],[1640,210],[1820,280],[2060,240],[2430,210],[2600,420]],
      tools:[["180","420","rope"],["760","255","lantern"],["1360","220","gear"],["2200","240","map"]],
      rocks:[{x:470,t:.8},{x:870,t:1.4},{x:1260,t:.9},{x:1780,t:1.5},{x:2390,t:1.1}],
      checkpoints:[[900,410,0],[1800,410,1],[2550,410,2]]
    },
    {
      name:"THE BLACK CHASM", width:3100, spawn:[55,400], exit:[2970,390],
      platforms:[[0,470,260,90],[310,470,130,90],[490,470,130,90],[670,430,90,130],[810,470,120,90],[980,390,90,170],[1120,470,120,90],[1290,410,90,150],[1430,470,130,90],[1610,370,90,190],[1750,470,130,90],[1930,400,90,160],[2070,470,120,90],[2240,380,90,180],[2380,470,120,90],[2550,400,90,160],[2690,470,110,90],[2850,410,90,150],[2960,470,140,90],
        [180,330,80,20,"crumble"],[360,290,80,20,"stone",{axis:"x",range:45,speed:1.5,phase:0}],
        [530,250,70,20,"stone",{axis:"y",range:35,speed:1.65,phase:1}],[700,310,70,20,"crumble"],
        [850,220,70,20,"stone",{axis:"x",range:55,speed:1.7,phase:2}],[1010,270,70,20,"crumble"],
        [1160,200,70,20,"stone",{axis:"y",range:40,speed:1.75,phase:0}],[1320,300,70,20,"crumble"],
        [1480,240,70,20,"stone",{axis:"x",range:50,speed:1.8,phase:1}],[1640,190,70,20,"crumble"],
        [1800,270,70,20,"stone",{axis:"y",range:42,speed:1.85,phase:2}],[1970,220,70,20,"crumble"],
        [2130,280,70,20,"stone",{axis:"x",range:45,speed:1.9,phase:0}],[2290,210,70,20,"crumble"],
        [2450,260,70,20,"stone",{axis:"y",range:38,speed:1.95,phase:1}],[2610,200,70,20,"crumble"],
        [2760,280,70,20,"stone",{axis:"x",range:42,speed:2,phase:2}],[2920,230,70,20,"crumble"]],
      crystals:[[220,290],[410,250],[600,210],[770,270],[970,180],[1140,260],[1360,210],[1510,260],[1720,170],[1890,260],[2120,200],[2280,260],[2470,180],[2650,260],[2860,200],[3010,420],
        [330,190,false],[740,180,false],[1220,160,false],[1810,160,false],[2520,170,false],
        [520,175,true],[1090,150,true],[1690,140,true],[2360,150,true],[2870,180,true]],
      tools:[["180","420","rope"],["570","380","lantern"],["930","190","gear",true],["2080","210","map",true]],
      rocks:[{x:380,t:.55},{x:720,t:.85},{x:930,t:.45},{x:1310,t:.75},{x:1660,t:.55},{x:2080,t:.65},{x:2430,t:.48},{x:2820,t:.7}],
      checkpoints:[[930,340,0],[2070,340,1],[2800,340,2]]
    },
    {
      name:"THE LAST DESCENT", width:3800, spawn:[55,400], exit:[3670,390],
      platforms:[[0,470,250,90],[300,470,150,90],[500,470,120,90],[670,430,90,130],[810,470,120,90],[980,390,90,170],[1120,470,130,90],[1300,420,90,140],[1440,470,120,90],[1610,390,90,170],[1750,470,120,90],[1920,410,90,150],[2060,470,120,90],[2230,380,90,180],[2370,470,120,90],[2540,400,90,160],[2680,470,130,90],[2860,430,90,130],[3000,470,130,90],[3180,390,90,170],[3320,470,120,90],[3490,420,90,140],[3630,470,170,90],
        [270,330,70,20,"stone",{axis:"x",range:55,speed:1.45,phase:0}],[440,270,70,20,"crumble"],
        [610,230,70,20,"stone",{axis:"y",range:42,speed:1.55,phase:1}],[790,300,70,20,"stone",{axis:"x",range:45,speed:1.6,phase:2}],
        [940,220,70,20,"crumble"],[1090,270,70,20,"stone",{axis:"y",range:48,speed:1.65,phase:0}],
        [1260,190,70,20,"stone",{axis:"x",range:50,speed:1.7,phase:1}],[1430,280,70,20,"crumble"],
        [1580,230,70,20,"stone",{axis:"y",range:40,speed:1.75,phase:2}],[1740,180,70,20,"stone",{axis:"x",range:55,speed:1.8,phase:0}],
        [1900,280,70,20,"crumble"],[2070,220,70,20,"stone",{axis:"y",range:45,speed:1.85,phase:1}],
        [2240,170,70,20,"stone",{axis:"x",range:50,speed:1.9,phase:2}],[2400,290,70,20,"crumble"],
        [2580,230,70,20,"stone",{axis:"y",range:42,speed:1.95,phase:0}],[2740,180,70,20,"stone",{axis:"x",range:55,speed:2,phase:1}],
        [2910,270,70,20,"crumble"],[3070,210,70,20,"stone",{axis:"y",range:45,speed:2.05,phase:2}],
        [3240,180,70,20,"stone",{axis:"x",range:48,speed:2.1,phase:0}],[3410,270,70,20,"crumble"]],
      crystals:[[220,290],[410,250],[600,210],[770,270],[970,180],[1140,260],[1360,210],[1510,260],[1720,170],[1890,260],[2120,200],[2280,260],[2470,180],[2650,260],[2860,200],[3010,420],
        [340,190,true],[730,180,true],[1210,150,true],[1800,140,true],[2440,170,true],[3100,160,true]],
      tools:[["170","420","rope"],["680","390","lantern",true],["1320","180","gear",true],["2350","180","map",true]],
      rocks:[{x:380,t:.45},{x:720,t:.65},{x:930,t:.38},{x:1310,t:.55},{x:1660,t:.42},{x:2080,t:.58},{x:2430,t:.38},{x:2820,t:.52},{x:3200,t:.45},{x:3520,t:.6}],
      gates:[["1420",300,170,2.2,1.8,0],["2530",260,210,2.0,1.6,.8]],
      checkpoints:[[930,410,0],[2070,410,1],[3180,340,2]]
    },
    {
      name:"THE FINAL ESCAPE", width:4700, spawn:[55,400], exit:[4550,390],
      platforms:[[0,470,220,90],[270,470,120,90],[440,470,110,90],[600,430,90,130],[740,470,110,90],[900,390,90,170],[1040,470,130,90],[1220,420,90,140],[1360,470,110,90],[1520,390,90,170],[1660,470,120,90],[1830,410,90,150],[1970,470,120,90],[2140,380,90,180],[2280,470,120,90],[2450,400,90,160],[2590,470,120,90],[2760,430,90,130],[2900,470,130,90],[3080,390,90,170],[3220,470,120,90],[3390,420,90,140],[3530,470,120,90],[3700,390,90,170],[3840,470,120,90],[4010,410,90,150],[4150,470,120,90],[4320,390,90,170],[4460,470,240,90],
        [230,330,65,20,"stone",{axis:"x",range:52,speed:1.7,phase:0}],[390,270,65,20,"crumble"],
        [550,220,65,20,"stone",{axis:"y",range:48,speed:1.75,phase:1}],[710,300,65,20,"stone",{axis:"x",range:48,speed:1.8,phase:2}],
        [870,210,65,20,"crumble"],[1020,270,65,20,"stone",{axis:"y",range:52,speed:1.85,phase:0}],
        [1180,180,65,20,"stone",{axis:"x",range:55,speed:1.9,phase:1}],[1340,290,65,20,"crumble"],
        [1490,230,65,20,"stone",{axis:"y",range:45,speed:1.95,phase:2}],[1640,170,65,20,"stone",{axis:"x",range:58,speed:2,phase:0}],
        [1800,280,65,20,"crumble"],[1960,220,65,20,"stone",{axis:"y",range:50,speed:2.05,phase:1}],
        [2120,170,65,20,"stone",{axis:"x",range:52,speed:2.1,phase:2}],[2270,290,65,20,"crumble"],
        [2430,230,65,20,"stone",{axis:"y",range:48,speed:2.15,phase:0}],[2580,180,65,20,"stone",{axis:"x",range:55,speed:2.2,phase:1}],
        [2740,280,65,20,"crumble"],[2890,220,65,20,"stone",{axis:"y",range:52,speed:2.25,phase:2}],
        [3050,170,65,20,"stone",{axis:"x",range:58,speed:2.3,phase:0}],[3210,280,65,20,"crumble"],
        [3370,220,65,20,"stone",{axis:"y",range:48,speed:2.35,phase:1}],[3520,170,65,20,"stone",{axis:"x",range:55,speed:2.4,phase:2}],
        [3680,280,65,20,"crumble"],[3830,220,65,20,"stone",{axis:"y",range:50,speed:2.45,phase:0}],
        [3990,170,65,20,"stone",{axis:"x",range:58,speed:2.5,phase:1}],[4140,280,65,20,"crumble"],
        [4300,210,65,20,"stone",{axis:"y",range:45,speed:2.55,phase:2}],[4450,170,65,20,"crumble"]],
      crystals:[[220,290],[410,250],[600,210],[770,270],[970,180],[1140,260],[1360,210],[1510,260],[1720,170],[1890,260],[2120,200],[2280,260],[2470,180],[2650,260],[2860,200],[3010,420],
        [340,190,true],[730,180,true],[1210,150,true],[1800,140,true],[2440,170,true],[3100,160,true],[3760,150,true],[4180,170,true]],
      tools:[["170","420","rope"],["680","390","lantern",true],["1320","180","gear",true],["2350","180","map",true]],
      rocks:[{x:380,t:.35},{x:720,t:.48},{x:930,t:.32},{x:1310,t:.42},{x:1660,t:.35},{x:2080,t:.45},{x:2430,t:.32},{x:2820,t:.40},{x:3200,t:.35},{x:3520,t:.42},{x:3840,t:.34},{x:4200,t:.45}],
      gates:[["1180",280,190,1.8,1.4,0],["2460",250,220,1.6,1.3,.7],["3680",250,220,1.5,1.2,.4]],
      checkpoints:[[930,340,0],[2140,330,1],[3220,340,2],[4180,340,3]]
    }
  ];

  class Game {
    constructor() {
      this.state="menu"; this.levelIndex=0; this.score=0; this.best=Number(localStorage.getItem("g0164Best")||0);
      this.completedLevels=this.loadProgress();this.totalToolsCollected=0;this.levelStartToolCount=0;
      this.difficulty=this.loadDifficulty();audio.loadPreferences();
      this.cameraX=0; this.time=0; this.rockTimer=0; this.particles=[];
      ui.best.textContent="BEST "+String(this.best).padStart(6,"0");
      document.getElementById("menuBestLabel").textContent=String(this.best).padStart(6,"0");
      document.getElementById("startButton").addEventListener("click",()=>{audio.init();this.start(0,false,true);});
      document.getElementById("instructionsButton").addEventListener("click",()=>this.showMenuView("instructionsView"));
      document.getElementById("instructionsBack").addEventListener("click",()=>this.showMenuView("menuHome"));
      document.getElementById("levelSelectButton").addEventListener("click",()=>this.showMenuView("levelView"));
      document.getElementById("levelsBack").addEventListener("click",()=>this.showMenuView("menuHome"));
      document.querySelectorAll("[data-level]").forEach(button=>button.addEventListener("click",()=>{
        const index=Number(button.dataset.level);
        if(index>0&&!this.completedLevels.includes(index-1)){audio.tone(95,.15,"sawtooth",.06,-40);return;}
        audio.init();this.start(index,false,true);
      }));
      document.getElementById("soundButton").addEventListener("click",()=>{
        audio.init();const muted=audio.toggle();
        document.querySelector("#soundButton span").textContent=muted?"SOUND: OFF":"SOUND: ON";
        if(!muted)audio.tone(520,.09,"sine",.04,100);
      });
      const musicVolume=document.getElementById("musicVolume"),sfxVolume=document.getElementById("sfxVolume");
      musicVolume.value=Math.round(audio.musicVolume*100);sfxVolume.value=Math.round(audio.sfxVolume*100);
      document.getElementById("musicVolumeValue").textContent=`${musicVolume.value}%`;
      document.getElementById("sfxVolumeValue").textContent=`${sfxVolume.value}%`;
      musicVolume.addEventListener("input",()=>{audio.musicVolume=Number(musicVolume.value)/100;document.getElementById("musicVolumeValue").textContent=`${musicVolume.value}%`;audio.savePreferences();});
      sfxVolume.addEventListener("input",()=>{audio.sfxVolume=Number(sfxVolume.value)/100;document.getElementById("sfxVolumeValue").textContent=`${sfxVolume.value}%`;audio.savePreferences();});
      document.getElementById("muteButton").addEventListener("click",()=>{audio.init();const muted=audio.toggle();document.getElementById("muteButton").textContent=muted?"UNMUTE ALL":"MUTE ALL";});
      document.getElementById("muteButton").textContent=audio.muted?"UNMUTE ALL":"MUTE ALL";
      document.querySelector("#soundButton span").textContent=audio.muted?"SOUND: OFF":"SOUND: ON";
      document.querySelectorAll("[data-difficulty]").forEach(button=>{
        button.classList.toggle("active",button.dataset.difficulty===this.difficulty);
        button.addEventListener("click",()=>{
          this.difficulty=button.dataset.difficulty;
          localStorage.setItem("g0164Difficulty",this.difficulty);
          document.querySelectorAll("[data-difficulty]").forEach(b=>b.classList.toggle("active",b===button));
          audio.tone(520,.09,"sine",.04,100);
        });
      });
      document.getElementById("resumeButton").addEventListener("click",()=>this.togglePause());
      document.getElementById("restartPauseButton").addEventListener("click",()=>this.restartFromCheckpoint());
      document.getElementById("menuPauseButton").addEventListener("click",()=>this.menu());
      document.getElementById("messageMenuButton").addEventListener("click",()=>this.menu());
      ui.gameOverCheckpoint.addEventListener("click",()=>this.restartFromCheckpoint());
      ui.messageButton.addEventListener("click",()=>this.messageAction());
      ui.hudPause.addEventListener("click",()=>this.togglePause());
      ui.hudRestart.addEventListener("click",()=>this.restartFromCheckpoint());
      ui.hudSound.addEventListener("click",()=>{
        audio.init();const muted=audio.toggle();
        ui.hudSound.querySelector("small").textContent=muted?"MUTED":"SOUND";
        ui.hudSound.querySelector("span").textContent=muted?"×":"♪";
        if(!muted)audio.tone(520,.09,"sine",.04,100);
      });
      ui.hudInventory.addEventListener("click",()=>this.toggleInventory());
      ui.inventoryClose.addEventListener("click",()=>this.toggleInventory(false));
      document.getElementById("victoryPlayAgainButton").addEventListener("click",()=>this.start(0,false,true));
      document.getElementById("victoryMenuButton").addEventListener("click",()=>this.menu());
      document.addEventListener("visibilitychange",()=>{if(document.hidden&&this.state==="playing")this.togglePause();});
      window.addEventListener("pointerdown",()=>{audio.init();audio.startMusic();},{once:true});
      requestAnimationFrame(t=>this.loop(t));
    }
    menu() {
      this.state="menu"; input.reset(); ui.menu.classList.add("screen--visible"); ui.pause.classList.remove("screen--visible"); ui.message.classList.remove("screen--visible");
      ui.victory.classList.remove("screen--visible");ui.victory.setAttribute("aria-hidden","true");
      ui.hud.classList.remove("game-hud--visible");ui.hudControls.classList.remove("hud-controls--visible");
      ui.canvasWrap.classList.add("menu-mode");ui.touchControls.classList.remove("touch-controls--visible");
      this.toggleInventory(false);
      this.showMenuView("menuHome");
      audio.startMusic();
    }
    showMenuView(id) {
      document.querySelectorAll(".menu-view").forEach(view=>view.classList.toggle("menu-view--active",view.id===id));
      if(id==="levelView")this.updateLevelCards();
    }
    loadProgress(){
      try{
        const saved=JSON.parse(localStorage.getItem("g0164CompletedLevels")||"[]");
        return Array.isArray(saved)?saved.filter(n=>Number.isInteger(n)&&n>=0&&n<5):[];
      }catch{
        return [];
      }
      loadDifficulty(){
        const value=localStorage.getItem("g0164Difficulty");
        return ["easy","normal","hard"].includes(value)?value:"normal";
      }
      difficultySettings(){
        return this.difficulty==="easy"
          ?{timer:1.25,frequency:1.35,warning:1.8,gateOpen:1.35,gateClosed:.82,initial:1.35}
          :this.difficulty==="hard"
          ?{timer:.82,frequency:.78,warning:1.05,gateOpen:.72,gateClosed:1.25,initial:.72}
          :{timer:1,frequency:1,warning:1.35,gateOpen:1,gateClosed:1,initial:1};
      }
    }
    saveProgress(){
      localStorage.setItem("g0164CompletedLevels",JSON.stringify(this.completedLevels));
    }
    completeLevel(index){
      if(!this.completedLevels.includes(index)){
        this.completedLevels.push(index);
        this.completedLevels.sort((a,b)=>a-b);
        this.saveProgress();
      }
      this.updateLevelCards();
    }
    updateLevelCards(){
      document.querySelectorAll("[data-level]").forEach(button=>{
        const index=Number(button.dataset.level);
        const unlocked=index===0||this.completedLevels.includes(index-1);
        const completed=this.completedLevels.includes(index);
        button.classList.toggle("locked",!unlocked);
        button.classList.toggle("completed",completed);
        button.disabled=!unlocked;
        const status=button.querySelector("small");
        status.textContent=completed?"COMPLETED":unlocked?"READY TO DESCEND":`COMPLETE LEVEL ${index} TO UNLOCK`;
        button.setAttribute("aria-label",`${button.querySelector("b").textContent}: ${completed?"completed":unlocked?"unlocked":"locked"}`);
      });
    }
    start(index, resetLevel=false, resetScore=false) {
      audio.init(); this.levelIndex=index; this.state="playing";
      audio.startMusic();
      if(index===0 || resetScore) { this.score=0; this.levelStartScore=0;this.totalToolsCollected=0;this.levelStartToolCount=0; }
      else if(resetLevel) { this.score=this.levelStartScore;this.totalToolsCollected=this.levelStartToolCount; }
      else { this.levelStartScore=this.score;this.levelStartToolCount=this.totalToolsCollected; }
      const l=levels[index]; this.player=new Player(...l.spawn); this.platforms=l.platforms.map(p=>new Platform(...p));
      this.crystals=l.crystals.map(c=>new Crystal(...c)); this.toolItems=l.tools.map(t=>new Tool(Number(t[0]),Number(t[1]),t[2],t[3]||false));
      const difficulty=this.difficultySettings();
      this.rocks=[]; this.warnings=[]; this.rockDefs=l.rocks.map(r=>({...r,t:r.t*difficulty.initial,warning:0}));
      this.gates=(l.gates||[]).map(g=>{
        const gate=new TimedGate(...g);
        gate.openFor*=difficulty.gateOpen;gate.closedFor*=difficulty.gateClosed;
        return gate;
      });
      this.checkpoints=(l.checkpoints||[]).map(c=>new Checkpoint(...c));
      this.checkpointRespawn=null;this.checkpointIndex=-1;this.checkpointCount=0;this.victoryTime=0;
      this.checkpointMessage="";this.checkpointMessageTime=0;
      this.exit={x:l.exit[0],y:l.exit[1],w:50,h:80}; this.cameraX=0; this.time=0; this.particles=[];
      this.collected=0; this.levelTotal=this.crystals.length;
      this.hiddenTotal=this.crystals.filter(c=>c.hidden).length;this.hiddenCollected=0;
      const baseTimer=index===0?180:index===1?150:index===2?120:index===3?105:90;
      this.health=3; this.timer=baseTimer*difficulty.timer;
      this.tools={rope:false,lantern:false,gear:false,map:false}; this.toolCount=0;
      this.exitLocked=false;
      ui.canvasWrap.classList.remove("menu-mode");ui.touchControls.classList.add("touch-controls--visible");
      this.updateCheckpointLabels();
      this.toggleInventory(false);
      ui.hud.classList.add("game-hud--visible");ui.hudControls.classList.add("hud-controls--visible");
      ui.hudPause.querySelector("span").textContent="Ⅱ";
      ui.hudPause.querySelector("small").textContent="PAUSE";
      ui.menu.classList.remove("screen--visible"); ui.pause.classList.remove("screen--visible"); ui.message.classList.remove("screen--visible");
      ui.victory.classList.remove("screen--visible");ui.victory.setAttribute("aria-hidden","true");
      this.updateUI();
    }
    togglePause() {
      if(this.state==="playing"){this.state="paused";ui.pause.classList.add("screen--visible");input.reset();}
      else if(this.state==="paused"){this.state="playing";ui.pause.classList.remove("screen--visible");}
      ui.hudPause.querySelector("span").textContent=this.state==="paused"?"▶":"Ⅱ";
      ui.hudPause.querySelector("small").textContent=this.state==="paused"?"RESUME":"PAUSE";
    }
    updateCheckpointLabels(){
      const label=this.checkpointRespawn?"RESTART FROM CHECKPOINT":"RESTART LEVEL";
      document.getElementById("restartPauseButton").textContent=label;
      ui.hudRestart.querySelector("small").textContent=this.checkpointRespawn?"CHECKPOINT":"RESTART";
      ui.hudRestart.setAttribute("aria-label",label);
    }
    restartFromCheckpoint(){
      if(!this.checkpointRespawn){this.start(this.levelIndex,true);return;}
      this.state="playing";ui.pause.classList.remove("screen--visible");ui.message.classList.remove("screen--visible");
      ui.inventoryPanel.classList.remove("inventory-panel--visible");
      this.player.x=this.checkpointRespawn.x;this.player.y=this.checkpointRespawn.y;
      this.player.vx=0;this.player.vy=0;this.player.invincible=1.5;
      this.health=3;this.timer=Math.max(this.timer,30);
      this.checkpointMessage="RESTARTED FROM LATEST CHECKPOINT";
      this.checkpointMessageTime=2.4;input.reset();this.updateUI();this.updateCheckpointLabels();
      this.burst(this.player.x+15,this.player.y+20,"#ffb13b",16);
    }
    toggleInventory(open=null){
      const shouldOpen=open===null?!ui.inventoryPanel.classList.contains("inventory-panel--visible"):open;
      ui.inventoryPanel.classList.toggle("inventory-panel--visible",shouldOpen);
      ui.inventoryPanel.setAttribute("aria-hidden",String(!shouldOpen));
      if(shouldOpen){
        if(this.state==="playing"){this.state="paused";input.reset();}
        this.updateInventory();
      }else if(this.state==="paused"&&ui.pause&&!ui.pause.classList.contains("screen--visible")){
        this.state="playing";
      }
    }
    updateInventory(){
      if(!this.tools)return;
      const names={rope:"ROPE",lantern:"LANTERN",gear:"CLIMBING GEAR",map:"CAVE MAP"};
      document.querySelectorAll(".inventory-item").forEach(item=>{
        const type=item.dataset.tool,collected=this.tools[type];
        item.classList.toggle("collected",collected);
        item.querySelector(".inventory-status").textContent=collected?"COLLECTED":"NOT COLLECTED";
        item.querySelector(".inventory-check").textContent=collected?"✓":"○";
        item.setAttribute("aria-label",`${names[type]}: ${collected?"collected":"not collected"}`);
      });
      ui.inventoryProgressText.textContent=`${this.toolCount} / 4 TOOLS`;
      ui.inventoryProgressBar.style.width=`${this.toolCount*25}%`;
      const complete=this.toolCount===4;
      ui.inventoryObjective.classList.toggle("complete",complete);
      ui.inventoryObjective.textContent=complete?"OBJECTIVE COMPLETE — EXIT UNLOCKED":"EXIT LOCKED — COLLECT ALL 4 ESSENTIAL TOOLS";
      if(this.levelIndex>=2){
        const hiddenDone=this.hiddenCollected===this.hiddenTotal;
        const checkpointsDone=this.levelIndex<=2||this.levelIndex===3&&this.checkpointCount===3||this.levelIndex===4&&this.checkpointCount===4;
        ui.inventoryObjective.textContent=complete&&hiddenDone&&checkpointsDone
          ?"ALL LEVEL OBJECTIVES COMPLETE — EXIT UNLOCKED"
          :`OBJECTIVES — TOOLS ${this.toolCount}/4${this.levelIndex>=2?` • HIDDEN ${this.hiddenCollected}/${this.hiddenTotal}`:""} • CHECKPOINTS ${this.checkpointCount}/${this.levelIndex===0?2:this.levelIndex===1||this.levelIndex===2?3:this.levelIndex===3?3:4}`;
        ui.inventoryObjective.classList.toggle("complete",complete&&hiddenDone&&checkpointsDone);
      }
    }
    message(type) {
      this.state=type==="won"?"won":"dead";
      ui.message.classList.add("screen--visible");
      ui.objectiveSummary.classList.remove("objective-summary--visible");
      ui.objectiveSummary.innerHTML="";
      ui.message.classList.toggle("gameover-screen",type==="dead");
      ui.gameOverCheckpoint.style.display=type==="dead"&&this.checkpointRespawn?"block":"none";
      if(type==="dead"){
      }else if(type==="level"){
        ui.messageCode.textContent="SECTOR CLEARED";ui.messageTitle.textContent="DESCENT DEEPENS";
        ui.messageText.textContent=this.levelIndex===0?"BEGINNER DESCENT COMPLETE":"SECTOR OBJECTIVES COMPLETE";
        ui.messageButton.textContent="NEXT LEVEL";audio.win();
        ui.objectiveSummary.classList.add("objective-summary--visible");
        ui.objectiveSummary.innerHTML=this.levelIndex===4
          ?`<div><span>FINAL ESCAPE</span><b>✓ COMPLETE</b></div><div><span>TOOLS COLLECTED</span><b>${this.toolCount}/4 ✓</b></div><div><span>HIDDEN COLLECTIBLES</span><b>${this.hiddenCollected}/${this.hiddenTotal} ✓</b></div><div><span>CHECKPOINTS</span><b>${this.checkpointCount}/4 ✓</b></div><div><span>FINAL SCORE</span><b>${this.score}</b></div>`
          :this.levelIndex===3
          ?`<div><span>EXIT REACHED</span><b>✓ COMPLETE</b></div><div><span>TOOLS COLLECTED</span><b>${this.toolCount}/4 ✓</b></div><div><span>HIDDEN COLLECTIBLES</span><b>${this.hiddenCollected}/${this.hiddenTotal} ✓</b></div><div><span>CHECKPOINTS</span><b>${this.checkpointCount}/3 ✓</b></div><div><span>FINAL SCORE</span><b>${this.score}</b></div>`
          :this.levelIndex===2
          ?`<div><span>EXIT REACHED</span><b>✓ COMPLETE</b></div><div><span>TOOLS COLLECTED</span><b>${this.toolCount}/4 ✓</b></div><div><span>HIDDEN COLLECTIBLES</span><b>${this.hiddenCollected}/${this.hiddenTotal} ✓</b></div><div><span>FINAL SCORE</span><b>${this.score}</b></div>`
          :this.levelIndex<=1
          ?`<div><span>EXIT REACHED</span><b>✓ COMPLETE</b></div><div><span>TOOLS COLLECTED</span><b>${this.toolCount}/4 ✓</b></div><div><span>FINAL SCORE</span><b>${this.score}</b></div>`
          :`<div><span>EXIT REACHED</span><b>✓ COMPLETE</b></div><div><span>CRYSTALS</span><b>${this.collected}/${this.levelTotal}</b></div><div><span>FINAL SCORE</span><b>${this.score}</b></div>`;
      }
      if(type==="dead"){
        ui.messageCode.textContent="DESCENT FAILED";
        ui.messageTitle.textContent="GAME OVER";
        ui.messageText.textContent=this.levelIndex===0?"The beginner cave claimed this run. Retry and use the route markers.":"The cave collapsed before the escape was complete.";
        ui.messageButton.textContent="RETRY LEVEL";
        ui.objectiveSummary.classList.add("objective-summary--visible");
        ui.objectiveSummary.innerHTML=`<div><span>FINAL SCORE</span><b>${String(this.score).padStart(6,"0")}</b></div><div><span>ESSENTIAL TOOLS</span><b>${this.toolCount}/4</b></div><div><span>CRYSTALS</span><b>${this.collected}/${this.levelTotal}</b></div>${this.levelIndex>=2?`<div><span>HIDDEN ITEMS</span><b>${this.hiddenCollected}/${this.hiddenTotal}</b></div>`:""}${this.levelIndex>=3?`<div><span>CHECKPOINTS</span><b>${this.checkpointCount}/${this.levelIndex===3?3:4}</b></div>`:""}${this.checkpointRespawn?`<div><span>LATEST CHECKPOINT</span><b>AVAILABLE</b></div>`:""}`;
        audio.death();
      }
      else {ui.messageCode.textContent="PROTOCOL COMPLETE";ui.messageTitle.textContent="ESCAPED";ui.messageText.textContent=`All caverns cleared. Final score ${this.score}.`;ui.messageButton.textContent="PLAY AGAIN";audio.win();}
      this.messageActionType=type;
    }
    messageAction() {
      if(this.messageActionType==="dead")this.start(this.levelIndex,true);
      else if(this.messageActionType==="level")this.start(this.levelIndex+1);
      else this.start(0);
    }
    completeAndAdvance(){
      this.completeLevel(this.levelIndex);
      if(this.levelIndex===levels.length-1)this.startVictory();
      else this.message("level");
    }
    updateUI() {
      ui.level.textContent="LEVEL "+(this.levelIndex+1)+" // "+levels[this.levelIndex].name;
      ui.crystals.textContent=`CRYSTALS ${this.collected}/${this.levelTotal}`;
      ui.score.textContent="SCORE "+String(this.score).padStart(6,"0");
      if(ui.hudScore){ui.hudScore.textContent=String(this.score).padStart(6,"0");}
      if(ui.hudTimer){
        const seconds=Math.max(0,Math.ceil(this.timer));
        ui.hudTimer.textContent=`${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
        ui.hudTimer.style.color=seconds<=30?"#e85d24":"#ffb13b";
      }
      if(ui.hudHealth){
        ui.hudHealth.innerHTML=Array.from({length:3},(_,i)=>`<span class="${i<this.health?"":"empty"}">♥</span>`).join(" ");
      }
      if(ui.hudTools){
        ui.hudTools.querySelectorAll("[data-tool]").forEach(slot=>{
          const collected=this.tools[slot.dataset.tool];
          slot.classList.toggle("collected",collected);
          slot.querySelector(".tool-progress i").style.width=collected?"100%":"0";
        });
      }
      if(ui.hudToolCount)ui.hudToolCount.textContent=`${this.toolCount}/4`;
      this.updateInventory();
    }
    burst(x,y,color,count=10) {
      for(let i=0;i<count;i++)this.particles.push(new Particle(x,y,color));
    }
    update(dt) {
      if(this.state==="menu"){this.time+=dt;return;}
      if(this.state!=="playing")return;
      const interact=input.interactPressed;input.interactPressed=false;
      this.time+=dt;
      this.timer-=dt;
      if(this.timer<=0){this.timer=0;this.death();}
      this.platforms.forEach(p=>p.update(dt));
      for(const p of this.platforms){
        const dx=p.x-p.prevX,dy=p.y-p.prevY;
        if(this.player.onGround&&p.motion&&this.player.x+this.player.w>p.prevX&&this.player.x<p.prevX+p.w&&Math.abs(this.player.y+this.player.h-p.prevY)<7){
          this.player.x+=dx;this.player.y+=dy;
        }
      }
      this.player.update(dt,this.platforms,levels[this.levelIndex].width,this.gates);
      this.checkpoints.forEach(cp=>cp.update(dt));
      this.crystals.forEach(c=>c.update(dt));
      this.toolItems.forEach(t=>t.update(dt));
      this.rocks.forEach(r=>r.update(dt));
      this.gates.forEach(g=>g.update(dt));
      this.particles.forEach(p=>p.update(dt)); this.particles=this.particles.filter(p=>p.life>0);
      if(this.checkpointMessageTime>0)this.checkpointMessageTime-=dt;
      for(const def of this.rockDefs) {
        const difficulty=this.difficultySettings();
        def.t-=dt;
        if(def.warning<=0 && def.t<=difficulty.warning && def.t>0){
          def.warning=difficulty.warning;this.warnings.push(new CollapseWarning(def.x,difficulty.warning));
        }
        if(def.warning>0)def.warning-=dt;
        if(def.t<=0){
          this.rocks.push(new Rock(def.x,-40));def.t=rand(2.2,4.2)*difficulty.frequency;def.warning=0;audio.rock();
        }
      }
      this.warnings.forEach(w=>w.update(dt));this.warnings=this.warnings.filter(w=>w.active);
      this.rocks=this.rocks.filter(r=>r.active&&r.y<H+100);
      for(const r of this.rocks) {
        const rockHit={x:r.x+5,y:r.y+5,w:r.w-10,h:r.h-10};
        const playerHit={x:this.player.x+5,y:this.player.y+4,w:this.player.w-10,h:this.player.h-7};
        if(overlap(playerHit,rockHit)&&this.player.invincible<=0){
          this.player.invincible=.8;this.health--;this.updateUI();
          if(this.health<=0)this.death();
          else this.burst(this.player.x+15,this.player.y+20,"#e85d24",12);
        }
        if(r.y>H+80)r.active=false;
      }
      for(const c of this.crystals) {
        if(!c.taken&&overlap(this.player,c)){
          c.taken=true;this.collected++;this.score+=250;if(c.hidden)this.hiddenCollected++;
          this.player.collectTime=.22;
          this.burst(c.x+12,c.y+15,"#9070ff",14);audio.crystal();this.updateUI();
        }
      }
      for(const cp of this.checkpoints){
        if(!cp.active&&overlap(this.player,cp)&&interact){
          cp.active=true;this.checkpointIndex=cp.index;this.checkpointCount++;
          this.checkpointRespawn={x:cp.x,y:cp.y-42};
          this.checkpointMessage=`CHECKPOINT ${cp.index+1} ACTIVATED — PROGRESS SAVED`;
          this.checkpointMessageTime=2.8;this.updateCheckpointLabels();
          this.score+=300;this.burst(cp.x+13,cp.y+20,"#ffb13b",10);audio.win();
        }
      }
      for(const t of this.toolItems){
        if(!t.taken&&overlap(this.player,t)){
          const newTool=!this.tools[t.type];
          t.taken=true;this.tools[t.type]=true;this.toolCount=Object.values(this.tools).filter(Boolean).length;
          if(newTool)this.totalToolsCollected++;
          this.player.collectTime=.22;
          this.score+=500;this.burst(t.x+15,t.y+15,"#ffb13b",12);audio.crystal();this.updateUI();
        }
      }
      if(this.player.y>H+120){this.health=0;this.updateUI();this.death();}
      const level4Done=this.levelIndex===3&&this.checkpointCount<3;
      const level5Done=this.levelIndex===4&&this.checkpointCount<4;
      const level4Hidden=this.levelIndex===3&&this.hiddenCollected<this.hiddenTotal;
      if(overlap(this.player,this.exit) && (this.toolCount<4 || (this.levelIndex>=2&&this.hiddenCollected<this.hiddenTotal) || level4Done || level5Done)) {
        this.exitLocked=true;
        this.tutorialText=this.levelIndex===4&&level5Done
          ?"EXIT LOCKED — ACTIVATE ALL 4 CHECKPOINTS"
          :this.levelIndex===3&&level4Done
          ?"EXIT LOCKED — ACTIVATE ALL CHECKPOINTS"
          :this.levelIndex>=2&&this.hiddenCollected<this.hiddenTotal
          ?"EXIT LOCKED — FIND HIDDEN COLLECTIBLES"
          :"EXIT LOCKED — COLLECT ALL 4 TOOLS";
      }else{
        this.exitLocked=false;
      }
      if(interact&&overlap(this.player,this.exit) && this.toolCount===4 && (this.levelIndex<2||this.hiddenCollected===this.hiddenTotal) && (this.levelIndex!==3||this.checkpointCount===3) && (this.levelIndex!==4||this.checkpointCount===4)) {
        this.score+=Math.max(0,1000-Math.floor(this.time*10))+this.collected*100;
        this.best=Math.max(this.best,this.score);localStorage.setItem("g0164Best",this.best);ui.best.textContent="BEST "+String(this.best).padStart(6,"0");
        this.completeAndAdvance();
      }
      const lookahead=clamp(this.player.vx*.28,-90,90);
      const target=clamp(this.player.x-W*.38+lookahead,0,levels[this.levelIndex].width-W);
      this.cameraX+=(target-this.cameraX)*Math.min(1,dt*5);
      this.updateUI();
    }
    death() {
      if(this.state!=="playing")return;
      this.message("dead");
    }
    startVictory(){
      this.state="victory";this.victoryTime=0;ui.message.classList.remove("screen--visible");
      for(let i=0;i<80;i++)this.particles.push(new Particle(W/2,H/2,i%2?"#ffb13b":"#9070ff"));
      audio.win();
    }
    showVictoryScreen(){
      this.state="victory";ui.victory.classList.add("screen--visible");ui.victory.setAttribute("aria-hidden","false");
      ui.victoryTotalScore.textContent=String(this.score).padStart(6,"0");
      ui.victoryLevelCount.textContent=`${this.completedLevels.length} / 5`;
      ui.victoryToolCount.textContent=`${this.totalToolsCollected} / 20`;
      audio.win();
    }
    drawTutorial() {
      if(this.levelIndex!==0 || this.state!=="playing")return;
      const x=this.player.x;
      let text=this.tutorialText||"";
      if(!text){
        if(x<180)text="A / D OR ← → — MOVE";
        else if(x<240)text="SPACE / W / ↑ — JUMP";
        else if(x<350)text="TOUCH THE GLOWING ROPE — COLLECT";
        else if(x<500)text="JUMP OVER THE GAP — USE SPACE";
        else if(x<650)text="TOUCH THE LANTERN — COLLECT";
        else if(x<950)text="FOLLOW THE SIMPLE PATH";
        else if(x<1100)text="JUMP OVER THE NEXT GAP";
        else if(x<1300)text="TOUCH THE CLIMBING GEAR — COLLECT";
        else if(x<1750)text="KEEP MOVING — EXIT AHEAD";
        else if(x<1840)text="TOUCH THE CAVE MAP — COLLECT";
        else if(x<2200)text="ALL TOOLS FOUND — REACH THE EXIT";
        else text="REACH THE GLOWING EXIT";
      }
      ctx.save();ctx.textAlign="center";
      ctx.fillStyle="rgba(7,5,9,.82)";ctx.fillRect(W/2-220,H-70,440,42);
      ctx.fillStyle="#ffb13b";ctx.fillRect(W/2-220,H-70,4,42);
      ctx.fillStyle="#f5ead7";ctx.font="900 15px Arial";ctx.fillText(text,W/2,H-43);
      ctx.restore();
      this.tutorialText="";
    }
    drawCheckpointMessage(){
      if(this.checkpointMessageTime<=0||!this.checkpointMessage)return;
      const alpha=Math.min(1,this.checkpointMessageTime*2);
      ctx.save();ctx.globalAlpha=alpha;ctx.textAlign="center";
      ctx.fillStyle="rgba(7,5,9,.92)";ctx.fillRect(W/2-230,104,460,46);
      ctx.fillStyle="#ffb13b";ctx.fillRect(W/2-230,104,4,46);
      ctx.fillStyle="#ffb13b";ctx.font="900 13px Arial";ctx.fillText(this.checkpointMessage,W/2,133);
      ctx.restore();
    }
    drawExitWarning() {
      if(!this.exitLocked||this.state!=="playing")return;
      ctx.save();ctx.textAlign="center";
      ctx.fillStyle="rgba(9,7,13,.9)";ctx.fillRect(W/2-210,H-78,420,48);
      ctx.fillStyle="#e85d24";ctx.fillRect(W/2-210,H-78,4,48);
      ctx.fillStyle="#e85d24";ctx.font="900 14px Arial";
      const text=this.levelIndex===4&&this.checkpointCount<4
        ?"EXIT LOCKED — ACTIVATE ALL 4 CHECKPOINTS"
        :this.levelIndex===3&&this.checkpointCount<3
        ?"EXIT LOCKED — ACTIVATE ALL CHECKPOINTS"
        :this.levelIndex>=2&&this.hiddenCollected<this.hiddenTotal
        ?"EXIT LOCKED — FIND HIDDEN COLLECTIBLES"
        :"EXIT LOCKED — COLLECT ALL 4 TOOLS";
      ctx.fillText(text,W/2,H-49);
      ctx.restore();
    }
    drawVictory(){
      if(this.state!=="victory")return;
      const t=this.victoryTime;
      const fade=Math.min(1,t*1.8);
      ctx.save();
      ctx.fillStyle=`rgba(5,4,7,${.72*fade})`;ctx.fillRect(0,0,W,H);
      ctx.globalAlpha=fade;
      ctx.fillStyle="#ffb13b";ctx.font="900 18px Arial";ctx.textAlign="center";
      ctx.fillText("FINAL ESCAPE PROTOCOL",W/2,H*.32);
      ctx.fillStyle="#f5ead7";ctx.font="900 54px Arial";
      ctx.fillText(t<1.8?"CAVE BREACHED":"SURFACE REACHED",W/2,H*.48);
      ctx.fillStyle="#9070ff";ctx.font="900 18px Arial";
      ctx.fillText(t<2.8?"EXIT SEQUENCE ACTIVE":"G0164 // ESCAPE COMPLETE",W/2,H*.57);
      ctx.strokeStyle=`rgba(255,177,59,${.35+.35*Math.sin(t*8)})`;ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(W/2,H*.47,70+Math.sin(t*5)*8,0,7);ctx.stroke();
      ctx.fillStyle="#ffb13b";ctx.fillRect(W/2-180,H*.68,360,4);
      ctx.fillStyle="#f5ead7";ctx.font="700 13px Arial";
      ctx.fillText(`FINAL SCORE ${String(this.score).padStart(6,"0")}`,W/2,H*.73);
      ctx.restore();
    }
    draw() {
      ctx.clearRect(0,0,W,H);
      const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,"#090711");grad.addColorStop(.45,"#17101d");grad.addColorStop(1,"#09080b");
      ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
      const far=this.cameraX*.12, mid=this.cameraX*.28;
      ctx.fillStyle="#17111b";
      for(let i=-2;i<14;i++){
        const x=Math.round(i*96-(far%96));ctx.fillRect(x,0,52,120);
        ctx.fillRect(x+10,100,32,55);ctx.fillRect(x+18,145,18,40);
      }
      ctx.fillStyle="#241922";
      for(let i=-3;i<15;i++){
        const x=Math.round(i*130-(mid%130));
        ctx.fillRect(x,0,76,78);ctx.fillRect(x+12,70,52,55);
        ctx.fillRect(x+23,115,30,45);ctx.fillRect(x+30,150,16,32);
      }
      ctx.fillStyle="#352330";
      for(let i=-2;i<12;i++){
        const x=Math.round(i*180-(this.cameraX*.42%180));
        ctx.fillRect(x+20,0,18,42);ctx.fillRect(x+8,35,42,22);
        ctx.fillRect(x+18,55,22,32);ctx.fillRect(x+25,80,8,28);
      }
      ctx.fillStyle="#4c3435";
      for(let i=0;i<28;i++){
        const x=Math.round((i*89-this.cameraX*.22)%W);
        const y=95+(i*67)%300;
        ctx.fillRect(x,y,3,3);ctx.fillRect(x+5,y+7,2,2);
      }
      ctx.fillStyle="rgba(255,177,59,.035)";
      for(let i=0;i<18;i++){const x=(i*137-this.cameraX*.35)%W;ctx.fillRect(x,80+(i*83)%390,2+(i%3),2);}
      ctx.fillStyle="rgba(217,207,255,.16)";
      for(let i=0;i<28;i++){
        const drift=(this.time*(7+(i%4)*2)+i*113)%W;
        const x=(drift-this.cameraX*.08)%W;
        const y=(i*67+Math.sin(this.time*.7+i)*18+this.time*(3+(i%3)))%H;
        ctx.fillRect(Math.round(x),Math.round(y),i%4===0?2:1,i%4===0?2:1);
      }
      ctx.fillStyle="rgba(255,177,59,.13)";
      for(let i=0;i<12;i++){
        const x=(i*179-this.cameraX*.14+Math.sin(this.time*.45+i)*12)%W;
        const y=(i*91+this.time*(2+(i%3))+Math.cos(this.time*.3+i)*10)%H;
        ctx.fillRect(Math.round(x),Math.round(y),2,2);
      }
      if(this.state==="menu") {
        const pulse=.5+.5*Math.sin(this.time*2.2);
        ctx.fillStyle=`rgba(255,177,59,${.025+pulse*.025})`;
        ctx.fillRect(0,0,W,H);
        ctx.fillStyle="#9070ff";
        for(let i=0;i<18;i++){
          const x=(i*137+this.time*11)%W;
          const y=(i*83+this.time*19)%H;
          ctx.globalAlpha=.12+(i%3)*.08;
          ctx.fillRect(Math.round(x),Math.round(y),2+(i%2),2+(i%2));
        }
        ctx.globalAlpha=1;
        ctx.fillStyle="rgba(255,177,59,.08)";
        for(let i=0;i<6;i++){
          const x=(i*191+this.time*28)%W;
          const y=(i*97+this.time*44)%H;
          ctx.fillRect(Math.round(x),Math.round(y),3,3);
        }
        return;
      }
      this.platforms.forEach(p=>p.draw(ctx,this.cameraX));
      this.gates.forEach(g=>g.draw(ctx,this.cameraX));
      this.checkpoints.forEach(cp=>cp.draw(ctx,this.cameraX));
      this.warnings.forEach(w=>w.draw(ctx,this.cameraX));
      this.toolItems.forEach(t=>t.draw(ctx,this.cameraX,Math.abs(this.player.x-t.x)<115));
      this.crystals.forEach(c=>c.draw(ctx,this.cameraX,Math.abs(this.player.x-c.x)<115));
      this.rocks.forEach(r=>r.draw(ctx,this.cameraX));
      const ex=Math.round(this.exit.x-this.cameraX);
      ctx.fillStyle="#3a2538";ctx.fillRect(ex,this.exit.y,50,80);
      ctx.fillStyle="#9070ff";ctx.fillRect(ex+5,this.exit.y+5,40,70);
      ctx.fillStyle="#d9cfff";ctx.fillRect(ex+10,this.exit.y+10,30,60);
      ctx.fillStyle="#09070d";ctx.fillRect(ex+18,this.exit.y+18,14,52);
      ctx.fillStyle="#ffb13b";ctx.fillRect(ex+21,this.exit.y+31,8,8);
      this.particles.forEach(p=>p.draw(ctx,this.cameraX));
      if(this.player)this.player.draw(ctx,this.cameraX);
      this.drawTutorial();
      this.drawCheckpointMessage();
      this.drawExitWarning();
      this.drawVictory();
      ctx.fillStyle="#0b080d";
      for(let i=-1;i<14;i++){
        const x=Math.round(i*92-(this.cameraX*.7%92));
        ctx.fillRect(x,0,22,34);ctx.fillRect(x+6,30,10,25);
        ctx.fillRect(x+9,52,4,20);
      }
      ctx.fillStyle="rgba(255,177,59,.08)";ctx.fillRect(0,H-4,W,4);
      ctx.fillStyle="rgba(255,255,255,.025)";
      for(let y=0;y<H;y+=4)ctx.fillRect(0,y,W,1);
    }
    loop(t) {
      const dt=Math.min(.033,(t-(this.lastTime||t))/1000);this.lastTime=t;
      this.update(dt);this.draw();requestAnimationFrame(n=>this.loop(n));
    }
  }

  const game=new Game();
  window.game=game;
})();

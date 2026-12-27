const TAU=Math.PI*2;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const rand=(a,b)=>a+Math.random()*(b-a);

// Sound effects use oscillators, shaped noise and gain envelopes. No recordings or requests.
export class Synth {
  configure(prefs) {
    this.prefs=prefs;
    if(this.master) this.master.gain.setTargetAtTime(this.level(),this.ctx.currentTime,.012);
  }
  level(){return this.prefs.muted ? 0 : Math.pow(this.prefs.volume/100,1.55)*.76}
  wake(){
    if (!this.prefs || this.prefs.muted || !this.prefs.volume) return;
    if(!this.ctx) {
      const ctx=this.ctx=new AudioContext();
      this.master=ctx.createGain();
      this.master.gain.value=this.level();
      const compressor=ctx.createDynamicsCompressor();
      compressor.threshold.value=-12;
      this.master.connect(compressor).connect(ctx.destination);
      this.noise=ctx.createBuffer(1,ctx.sampleRate*.45,ctx.sampleRate);
      const data=this.noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=rand(-1,1);
    }
    if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});
  }
  play(what){
    if(!this.level())return;
    try {
      this.wake();
      const c=this.ctx,t=c.currentTime+.006;
      const wave=(hz,delay,len,gain=.23,type='sine',end=hz,attack=.008)=>{
        const at=t+delay, osc=c.createOscillator(),g=c.createGain();
        osc.type=type;
        osc.frequency.setValueAtTime(hz,at);
        osc.frequency.exponentialRampToValueAtTime(end,at+len);
        g.gain.setValueAtTime(.0001,at);
        g.gain.exponentialRampToValueAtTime(gain,at+attack);
        g.gain.exponentialRampToValueAtTime(.0001,at+len);
        osc.connect(g).connect(this.master);
        osc.start(at); osc.stop(at+len+.012);
      };
      const hiss=(hz,delay,len,power)=>{
        const source=c.createBufferSource(), b=c.createBiquadFilter(),g=c.createGain();
        source.buffer=this.noise;
        b.type='bandpass'; b.frequency.value=hz; b.Q.value=1.75;
        g.gain.setValueAtTime(power,t+delay);g.gain.exponentialRampToValueAtTime(.0001,t+delay+len);
        source.connect(b).connect(g).connect(this.master);
        source.start(t+delay);source.stop(t+delay+len);
      };
      const pixel=this.prefs.theme==='pixels';
      if(what==='lock'){
        wave(171,0,.115,.31,pixel?'square':'triangle',91);
        wave(132,.105,.17,.25,pixel?'square':'triangle',74);
        hiss(610,0,.125,.22); return;
      }
      if(what==='tap'){
        wave(pixel?530:733,0,.13,pixel?.12:.22,pixel?'square':'sine',pixel?421:819); return;
      }
      const big=what==='reward';
      if(pixel){
        const pulses=big?[409,614,820,1227,1640]:[323,484,812,969];
        pulses.forEach((f,i)=>{
          wave(f,i*.068,i===pulses.length-1?.36:.105,.132,'square');
          wave(f/2,i*.068,.17,.21,'triangle');
        });
        hiss(3260,0,.13,.28); hiss(4660,.21,.18,.12);
      }else{
        // Inharmonic bell partials and a soft low impact, with staggered sparkling overtones.
        wave(129,0,.66,.46,'sine',51);hiss(3680,0,.34,.12);
        const bell=(base,offset,velocity)=>{
          [[1,1],[2.014,.43],[2.69,.24],[4.12,.14],[5.51,.08]].forEach(([ratio,amp])=>{
            wave(base*ratio,offset,1.94/Math.sqrt(ratio),velocity*amp,'sine',base*ratio*.998,.009);
          });
        };
        bell(big?325:395,0,.41);bell(big?650:592,.135,.31);
        bell(big?975:790,.29,.2);
        if(big){bell(1300,.47,.18);bell(1630,.58,.12)}
        wave(218,.015,.68,.12,'sine',872,.18);
        hiss(7400,.31,.4,.07);
      }
    } catch(e) {console.warn('音频设备暂不可用',e)}
  }
}

// Screen-space effects run only during a burst. Trail samples come from the actual SVG
// path, so a 90-degree pixel wire and a curved energy wire share the same timing model.
export class Fireworks {
  constructor(canvas) {
    this.canvas=canvas;
    this.c=canvas.getContext('2d');
    this.events=[];
    this.raf=0;
    this.frame=this.frame.bind(this);
    this.resize=()=>{
      const d=Math.min(window.devicePixelRatio||1,2);
      canvas.width=Math.ceil(innerWidth*d);canvas.height=Math.ceil(innerHeight*d);
      this.c.setTransform(d,0,0,d,0,0);
    };
    this.resize();
    addEventListener('resize',this.resize);
  }
  start(x,y,prefs,{paths=[],reward=false,sources=[]}={}) {
    if(prefs.reduceMotion)return;
    const pixel=prefs.theme==='pixels', now=performance.now();
    const palette=pixel?['#aaff71','#fff47a','#fc9239','#fdffe7','#67f5fc']:['#fff1cd','#ecd4a6','#ffffff','#d9e7ff','#98c5ed'];
    const spark=(cx,cy,ts,count,strength)=>{
      const particles=Array.from({length:count},()=>{
        const a=rand(0,TAU),v=rand(52,300)*strength;
        return {dx:v*Math.cos(a),dy:v*Math.sin(a),size:pixel?rand(3,8):rand(.9,3.7),life:rand(.46,1.43),
          angle:a,spin:rand(-5,5),color:palette[Math.floor(rand(0,palette.length))]};
      });
      this.events.push({cx,cy,ts,pixel,particles,strength});
    };
    const burst=now+(sources.length?530:0);
    for(const p of sources){
      if(p.x<0||p.y<0||p.x>innerWidth||p.y>innerHeight)continue;
      const points=Array.from({length:76},(_,i)=>{
        const u=i/75,t=u*u*(3-2*u),bend=(p.x-x)*.15*Math.sin(t*Math.PI);
        return pixel?{x:p.x+(x-p.x)*Math.min(1,2*t),y:p.y+(y-p.y)*Math.max(0,t*2-1)}:
          {x:p.x+(x-p.x)*t+bend,y:p.y+(y-p.y)*t};
      });
      this.events.push({points,pixel,ts:now});
    }
    spark(x,y,burst,reward?146:82,reward?1.48:1);
    if(reward) {
      spark(x-132,y-40,burst+160,46,.87);
      spark(x+132,y-40,burst+265,46,.87);
    }
    for (const path of paths.slice(0,32)){
      let points;
      try {
        const length=path.getTotalLength(),m=path.getScreenCTM();
        if(!m||!length)continue;
        points=Array.from({length:76},(_,i)=>path.getPointAtLength(i*length/75).matrixTransform(m));
      } catch {continue}
      this.events.push({points,pixel,ts:now+110});
      const end=points.at(-1);
      spark(end.x,end.y,now+630,24,.55);
    }
    if(!this.raf)this.raf=requestAnimationFrame(this.frame);
  }
  frame(now) {
    const c=this.c;
    c.clearRect(0,0,innerWidth,innerHeight);
    this.events=this.events.filter(e=>{
      const elapsed=(now-e.ts)/1000;
      if(elapsed<0)return true;
      c.save();
      if(!e.pixel)c.globalCompositeOperation='lighter';
      if(e.points) {
        const to=Math.floor(elapsed/.52*75);
        for(let i=0;i<21;i++){
          const p=e.points[to-i]; if(!p)continue;
          c.globalAlpha=(1-i/21)**2;
          c.fillStyle=i<4?'#fffce5':e.pixel?'#abfb45':'#b5d4ff';
          if(e.pixel)c.fillRect(p.x-4,p.y-4,8,8);
          else {c.shadowBlur=12;c.shadowColor='#87b9f4';c.beginPath();c.arc(p.x,p.y,5-i*.2,0,TAU);c.fill()}
        }
        c.restore();return to<97;
      }
      c.translate(e.cx,e.cy);
      const pulse=clamp(elapsed/.8,0,1);
      if(pulse<1){
        for(let j=0;j<3;j++){
          const t=clamp(pulse-j*.12,0,1); if(!t)continue;
          c.globalAlpha=(1-t)**2*.9;
          c.lineWidth=2.2-t*1.6;
          c.strokeStyle=e.pixel?'#ffed67':j===1?'#bbd5ff':'#ffe6a5';
          const r=(20+(1-(1-t)**2)*121)*e.strength;
          if(e.pixel)c.strokeRect(-r,-r,2*r,2*r);
          else {c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()}
        }
      }
      for(const p of e.particles){
        const age=elapsed/p.life;if(age>=1)continue;
        const f=(1-Math.exp(-2.5*elapsed))*.65;
        const x=p.dx*f,y=p.dy*f+(e.pixel?164:58)*elapsed**2;
        c.globalAlpha=Math.min(1,(1-age)**1.4*1.6);
        c.fillStyle=p.color;
        const s=p.size;
        if(e.pixel)c.fillRect(Math.round(x),Math.round(y),s,s);
        else{
          c.save();c.translate(x,y);c.rotate(p.angle+p.spin*elapsed);
          c.beginPath();c.moveTo(-s*2.1,0);c.lineTo(0,s*.6);c.lineTo(s*2.1,0);c.lineTo(0,-s*.6);
          c.fill();c.restore();
        }
      }
      c.restore();
      return elapsed<1.48;
    });
    this.raf=this.events.length?requestAnimationFrame(this.frame):0;
  }
}

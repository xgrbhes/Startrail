'use strict';
// Render real application SFX into an OfflineAudioContext. This checks the signal without
// changing the computer's volume or recording any microphone or system audio.
const {launch,out}=require('./window.cjs');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
  const dir=fs.mkdtempSync(out+'/audio-');
  const {session,page}=await launch(dir);
  try{
    const results=await page.evaluate(async()=>{
      const {Synth}=await import('./effects.js');
      const Native=window.AudioContext;
      try {
        const rate=48000;
        const stats=[];
        for(const theme of ['cosmos','pixels'])for(const [event,volume,muted] of [
          ['complete',100,false],['reward',100,false],['lock',100,false],['tap',100,false],
          ['complete',30,false],['complete',0,false],['complete',100,true]
        ]){
          const ctx=new OfflineAudioContext(1,rate*2.8,rate);
          window.AudioContext=class AudioForTest{constructor(){return ctx}};
          const synth=new Synth();synth.configure({theme,volume,muted});synth.play(event);
          const buffer=await ctx.startRendering();
          const data=buffer.getChannelData(0);
          let square=0,peak=0,end=0;
          data.forEach((v,i)=>{square+=v*v;peak=Math.max(peak,Math.abs(v));if(Math.abs(v)>.0005)end=i/rate});
          stats.push({theme,event,volume,muted,peak:+peak.toFixed(5),rms:+Math.sqrt(square/data.length).toFixed(5),end:+end.toFixed(3)});
        }
        return stats;
      }finally{window.AudioContext=Native}
    });
    console.table(results);
    for(const result of results){
      if(result.muted||!result.volume)assert.equal(result.peak,0);
      else assert.ok(result.peak>.003&&result.peak<1&&result.end>.035&&result.end<2.75,JSON.stringify(result));
    }
    for(const theme of ['cosmos','pixels']){
      const signals=results.filter(r=>r.theme===theme);
      assert.ok(signals[0].rms>signals[4].rms);
      assert.ok(signals[0].end>signals[2].end);
    }
    fs.writeFileSync(out+'/audio-results.txt',results.map(x=>JSON.stringify(x)).join('\n'));
    console.log('AUDIO TEST PASS');
  }finally{await session.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

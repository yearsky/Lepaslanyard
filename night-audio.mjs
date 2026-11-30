import { clamp, getShotScene, getSfxStart } from './episode.mjs';

const soundRate=32000;
const tau=2*Math.PI;

function noise(seed) {
  return () => {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/2147483648-1;
  };
}

function whoosh(samples) {
  const next=noise(24371);
  let low=0,slow=0;
  for(let i=0;i<samples.length;i++){
    const progress=i/(samples.length-1);
    const white=next();
    low+=(white-low)*(.25-.16*progress);
    slow+=(white-slow)*.041;
    const envelope=Math.sin(Math.PI*progress)**1.6;
    samples[i]=(low-slow)*envelope*.72;
  }
}

function popAccent(samples) {
  const next=noise(1905);
  let phase=0;
  for(let i=0;i<samples.length;i++){
    const t=i/soundRate;
    phase+=tau*(120+240*Math.exp(-t*47))/soundRate;
    const attack=1-Math.exp(-t*530);
    const decay=Math.exp(-t*33)*(1-i/samples.length);
    const snap=next()*.17*Math.exp(-t*159);
    samples[i]=attack*(decay*(Math.sin(phase)*.65+Math.sin(phase*2)*.13)+snap);
  }
}

function vineBoom(samples) {
  let phase=0;
  for(let i=0;i<samples.length;i++){
    const t=i/soundRate;
    const fall=clamp(t/.39);
    const hz=38+72*(1-fall)**2;
    phase+=tau*hz/soundRate;
    const sub=Math.sin(phase);
    const body=Math.sin(phase*2+.08)*.34+Math.sin(phase*3)*.10;
    const envelope=(1-Math.exp(-t*96))*Math.exp(-t*4.7)*(1-clamp((t-.56)/.12));
    samples[i]=Math.tanh((sub+body)*1.48)*envelope*.87;
  }
}

function recordScratch(samples) {
  const next=noise(61298);
  let friction=0, dull=0, phase=0;
  for(let i=0;i<samples.length;i++){
    const t=i/soundRate, position=i/(samples.length-1);
    const grit=next();
    friction+=(grit-friction)*(.28-.14*position);
    dull+=(grit-dull)*.038;
    const skid=position<.62?1-position/.62:(position-.62)/.38;
    phase+=tau*(208+592*skid*skid)/soundRate;
    const envelope=Math.sin(Math.PI*position)**.71*(.68+.32*Math.sin(tau*t*22)**2);
    samples[i]=Math.tanh((friction-dull)*1.16+.26*Math.sin(phase+.62*Math.sin(phase*2.7)))*envelope;
  }
}

function bell(samples, start, hz, level, decay) {
  const offset=Math.round(start*soundRate);
  for(let i=offset;i<samples.length;i++){
    const t=(i-offset)/soundRate, phase=tau*hz*t;
    const envelope=(1-Math.exp(-t*550))*Math.exp(-t*decay);
    const tail=clamp((samples.length-i)/(soundRate*.072));
    const overtones=.22*Math.sin(phase*2.01)*Math.exp(-t*8)
      +.092*Math.sin(phase*3.02)*Math.exp(-t*17);
    samples[i]+=level*envelope*tail*(Math.sin(phase)+overtones);
  }
}

function ding(samples) {
  bell(samples,0,880,.58,7.4);
  bell(samples,.018,1318.51,.23,10.1);
}

function waTing(samples) {
  bell(samples,0,987.77,.47,13.2);
  bell(samples,.073,1318.51,.40,11);
}

function questionBoing(samples) {
  let phase=0;
  for(let i=0;i<samples.length;i++){
    const t=i/soundRate, progress=i/(samples.length-1);
    const hz=227+368*(1-Math.exp(-t*11))+61*Math.sin(tau*t*17)*Math.exp(-t*6.4);
    phase+=tau*hz/soundRate;
    const envelope=(1-Math.exp(-t*112))*Math.exp(-t*6.5)*(1-progress*progress);
    samples[i]=(Math.sin(phase+Math.sin(phase*2)*.55*Math.exp(-t*7))*.60)*envelope;
  }
}

function outroChime(samples) {
  for(const [i,hz] of [523.25,698.46,880,1046.50,1174.66].entries()){
    bell(samples,i*.05,hz,.34-i*.025,4.5+i*.55);
  }
}

function cashDrain(samples) {
  const noiseTick=noise(367551);
  const notes=[{at:0,hz:572},{at:.076,hz:442},{at:.152,hz:327},{at:.239,hz:219}];
  for(const [index,{at,hz}] of notes.entries()){
    let phase=0,paper=0;
    const offset=Math.round(at*soundRate);
    const size=Math.min(Math.round((index===notes.length-1?.140:.092)*soundRate),samples.length-offset);
    for(let i=0;i<size;i++){
      const time=i/soundRate;
      phase+=tau*hz*(.90+.10*Math.exp(-time*34))/soundRate;
      paper+=(noiseTick()-paper)*.21;
      const attack=1-Math.exp(-time*380);
      const end=clamp((size-i)/(soundRate*.032));
      const beep=(Math.sin(phase)+.18*Math.sin(phase*2))*Math.exp(-time*25);
      const snap=paper*.21*Math.exp(-time*87);
      samples[offset+i]+=attack*end*(.47*beep+snap);
    }
  }
}

function laughChuckle(samples) {
  const air = noise(18959);
  const accents = [.84, 1, .88, .71, .66, .49, .32];
  const interval = 1 / 5.5;
  let phase = 0, breath = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / soundRate - .025;
    if (t < 0) continue;
    const beat = Math.floor(t / interval);
    if (beat >= accents.length) break;
    const position = (t - beat * interval) / interval;
    const pulse = clamp(position / .13) * (1 - clamp((position - .48) / .44));
    const hz = 150 - 4.8 * beat + 18 * Math.sin(Math.PI * position) - 8 * position;
    phase += tau * hz / soundRate;
    breath += (air() - breath) * .16;
    // Resonant voiced bursts with a soft aspirated edge between laughs.
    const voiced = Math.sin(phase) * .29 + Math.sin(phase * 2) * .17 +
      Math.sin(phase * 4) * .21 + Math.sin(phase * 5) * .13 +
      Math.sin(phase * 8) * .08 + Math.sin(phase * 9) * .035;
    samples[i] = (voiced * pulse + breath * (.15 + .28 * (1 - pulse)) * Math.sin(Math.PI * position))
      * accents[beat] * .86;
  }
}

function softChuckle(samples) {
  laughChuckle(samples);
  const release = .11 * soundRate;
  for(let i=Math.max(0, samples.length-Math.ceil(release));i<samples.length;i++){
    samples[i]*=(samples.length-i-1)/release;
  }
}

function chakszzz(samples) {
  const next = noise(43827);
  let body = 0, edge = 0, phase = 0;
  for(let i=0;i<samples.length;i++){
    const t=i/soundRate;
    const white=next();
    body+=(white-body)*.085;
    edge+=(white-edge)*.43;
    phase+=tau*(162-57*clamp(t/.19))/soundRate;
    const hit=clamp(t/.008)*Math.exp(-t*22);
    const snap=Math.exp(-((t-.060)**2)/.00015);
    const buzzTime=Math.max(0,t-.069);
    const buzz=clamp(buzzTime/.026)*Math.exp(-buzzTime*8)
      *(.79+.21*Math.sin(tau*t*35))*(1-clamp((t-.26)/.10));
    const rasp=(edge-body)*.56+(Math.sin(phase)+.46*Math.sin(phase*3))*.19;
    samples[i]=Math.tanh(.82*(body*.20+edge*.80)*hit + (white-edge)*.68*snap + rasp*buzz);
  }
}

const effects = {
  whoosh: {duration:.21, level:.36, synth:whoosh},
  vine_boom: {duration:.68, level:.56, synth:vineBoom},
  record_scratch: {duration:.28, level:.43, synth:recordScratch},
  ding: {duration:.52, level:.39, synth:ding},
  pop_accent: {duration:.16, level:.42, synth:popAccent},
  question_boing: {duration:.37, level:.46, synth:questionBoing},
  outro_chime: {duration:.90, level:.43, synth:outroChime},
  laugh_chuckle: {duration:1.32, level:.59, synth:laughChuckle},
  chakszzz: {duration:.36, level:.65, synth:chakszzz},
  soft_chuckle: {duration:.77, level:.29, synth:softChuckle},
  wa_ting: {duration:.29, level:.42, synth:waTing},
  sad_chord: {duration:3.6, level:.34, synth:sadChord},
  cash_drain: {duration:.42, level:.30, synth:cashDrain},
};

const beat = 60/88;
const bar = 4*beat;
const frequencies = note => 440*2**((note-69)/12);

function electricPiano(t,hz,velocity) {
  const phase=tau*hz*t;
  const envelope=(1-Math.exp(-t*124))*(.72*Math.exp(-t*1.7)+.28*Math.exp(-t*6.4));
  const tine=.24*Math.sin(phase*2.004)*Math.exp(-t*5.8)+.09*Math.sin(phase*3.018)*Math.exp(-t*8.1);
  return velocity*envelope*(Math.sin(phase+.31*Math.sin(phase*2.007)*Math.exp(-t*4.1))+tine)
    *(.89+.11*Math.sin(tau*t*4.6));
}

function sadChord(samples) {
  // A softly rolled F minor add9. Keep the upper tones low under the narration.
  const notes=[{midi:41,velocity:.18},{midi:48,velocity:.15},{midi:56,velocity:.21},
    {midi:60,velocity:.14},{midi:67,velocity:.084}];
  for(const [index,{midi,velocity}] of notes.entries()){
    const hz=frequencies(midi);
    const offset=Math.round(index*.023*soundRate);
    const decay=.76+index*.095;
    for(let i=offset;i<samples.length;i++){
      const t=(i-offset)/soundRate;
      const phase=tau*hz*t;
      const sustain=(.83*Math.exp(-t*decay)+.17*Math.exp(-t*5.8));
      const attack=1-Math.exp(-t*98);
      const release=clamp((samples.length-i)/(soundRate*.44));
      const body=Math.sin(phase+.19*Math.sin(phase*2.008)*Math.exp(-t*4.5));
      const tine=(.13*Math.sin(phase*2.007)+.041*Math.sin(phase*3.018))*Math.exp(-t*2.3);
      const chorus=.16*Math.sin(phase*.9988+index*.68)*(1-Math.exp(-t*9));
      samples[i]+=velocity*attack*sustain*release*(body+tine+chorus);
    }
  }
}

function mutedBass(t,hz,velocity) {
  const phase=tau*hz*t;
  const envelope=(1-Math.exp(-t*142))*Math.exp(-t*4.4);
  return velocity*envelope*(Math.sin(phase)+.22*Math.sin(phase*2)+.06*Math.sin(phase*3));
}

function makeLoFi(context) {
  const bars=8;
  const buffer=context.createBuffer(2,Math.round(bars*bar*soundRate),soundRate);
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
  const next=noise(193519);
  const progression=[
    {notes:[57,60,64,67],root:41}, // Fmaj9
    {notes:[57,60,64,65],root:38}, // Dm9
    {notes:[58,62,65,69],root:43}, // Gm9
    {notes:[58,62,64,69],root:36}, // C13
  ];

  function mixNote(start,duration,pan,synth) {
    const offset=Math.round(start*soundRate);
    const size=Math.round(duration*soundRate);
    const gainL=Math.sqrt((1-pan)*.5),gainR=Math.sqrt((1+pan)*.5);
    for(let i=0;i<size;i++){
      const t=i/soundRate;
      const index=(offset+i)%buffer.length;
      const fade=clamp((size-i)/(soundRate*.078));
      const value=synth(t)*fade;
      left[index]+=value*gainL;
      right[index]+=value*gainR;
    }
  }

  for(let measure=0;measure<bars;measure++){
    const start=measure*bar;
    const {notes,root}=progression[measure%progression.length];
    for(const [i,note] of notes.entries()){
      const pan=(i-1.5)*.23;
      const stagger=i*.012;
      const hz=frequencies(note);
      mixNote(start+stagger,beat*3.2,pan,t=>electricPiano(t,hz,.26-i*.027));
      mixNote(start+(measure%2?2.55:2.06)*beat+stagger,beat*1.65,-pan,t=>electricPiano(t,hz,.12));
    }
    if(measure%2===1){
      const upper=frequencies([72,74,74,72][Math.floor(measure/2)]);
      mixNote(start+3.48*beat,beat*1.10,.3,t=>electricPiano(t,upper,.11));
    }
    for(const [position,note,velocity] of [[0,root,.34],[1.57,root+7,.14],[2.52,root,.26],[3.51,root+12,.14]]){
      const hz=frequencies(note);
      mixNote(start+position*beat,beat*.79,-.08,t=>mutedBass(t,hz,velocity));
    }
    for(const position of [.53,1.02,1.56,2.55,3.02,3.58]){
      let low=0;
      const velocity=position%1<.25?.10:.071;
      mixNote(start+position*beat,.085,.24,t=>{
        const white=next();
        low+=(white-low)*.37;
        return (white-low)*velocity*(1-Math.exp(-t*512))*Math.exp(-t*52);
      });
    }
  }
  for(const channel of [left,right]){
    for(let i=0;i<channel.length;i++) channel[i]=Math.tanh(channel[i]*1.42)*.94;
  }
  return buffer;
}

function night(samples) {
  const next=noise(92157);
  const fadeSamples=Math.round(.65*soundRate);
  const period=samples.length/soundRate;
  const intro=new Float32Array(fadeSamples);
  let deep=0,air=0,breeze=0;
  for(let i=0;i<samples.length+fadeSamples;i++){
    const t=i/soundRate;
    const signal=next();
    deep+=(signal-deep)*.008;
    air+=(signal-air)*.12;
    breeze+=(signal-breeze)*.0016;
    const traffic=.38+.36*Math.sin(tau*(t/period-.16))**2;
    const engine=.68+.20*Math.sin(tau*(t/period+.23));
    const insectBurst=Math.max(0,Math.sin(tau*t*.61))**10*Math.max(0,Math.sin(tau*t*5.7))**4;
    // Soft roadside air, distant passes and sparse insects, all synthesized locally.
    const sample=traffic*(deep*1.74+Math.sin(tau*(49*t+2.5*Math.sin(tau*t/period)))*.033*engine)
      +(air-deep)*.094+breeze*.83+Math.sin(tau*2429*t)*insectBurst*.012;
    if(i<fadeSamples) intro[i]=sample;
    else {
      const index=i-fadeSamples;
      const overlap=index-(samples.length-fadeSamples);
      if(overlap<0) samples[index]=sample;
      else {
        const blend=.5-.5*Math.cos(Math.PI*overlap/(fadeSamples-1));
        samples[index]=sample*(1-blend)+intro[overlap]*blend;
      }
    }
  }
}

function beach(samples) {
  const next=noise(830133);
  const texture=Float32Array.from(samples,()=>next());
  const period=samples.length/soundRate;
  let deep=0,swell=0,wash=0,air=0;

  function filter(input) {
    deep+=(input-deep)*.0019;
    swell+=(input-swell)*.012;
    wash+=(input-wash)*.059;
    air+=(input-air)*.24;
  }
  // Run the filters on the loop's tail first so the shoreline stays continuous.
  for(let i=Math.max(0,texture.length-8192);i<texture.length;i++) filter(texture[i]);
  for(let i=0;i<samples.length;i++){
    const phase=tau*(i/soundRate)/period;
    filter(texture[i]);
    const wave=Math.max(0,Math.cos(phase*4-.36+.24*Math.sin(phase)))**1.65;
    const ebb=Math.max(0,Math.cos(phase*3-1.20))**2;
    const foam=Math.max(0,Math.cos(phase*4-1.12+.24*Math.sin(phase)))**2.6;
    const wind=.58+.21*Math.sin(phase+.3)+.14*Math.sin(phase*2-1.0);
    const body=(swell-deep)*(.34+.66*wave+.24*ebb);
    const breaking=(wash-swell)*(.09+.24*foam+.085*ebb);
    const breeze=(deep*.78+(air-wash)*.073)*wind;
    samples[i]=body+breaking+breeze;
  }
}

export function makeNightSound() {
  const bank=new Map();
  let music;

  function sample(context,name,duration,fill) {
    if(!bank.has(name)){
      const buffer=context.createBuffer(1,Math.round(duration*soundRate),soundRate);
      fill(buffer.getChannelData(0));
      bank.set(name,buffer);
    }
    return bank.get(name);
  }

  function prepare(context,{sfx=false,ambience=0,scene}={}) {
    if(sfx){
      for(const [key,effect] of Object.entries(effects)){
        sample(context,key,effect.duration,effect.synth);
      }
    }
    if(ambience>0){
      if(scene==='pantai') sample(context,'beach',24,beach);
      else sample(context,'night',12,night);
    }
  }

  function musicBuffer(context) {
    music??=makeLoFi(context);
    return music;
  }

  function schedule(context,episode,from,when,{output,ambienceOutput=output,sfx=false,ambience=0,trackSource,laughBuffer}) {
    ambience=Number.isFinite(ambience)?clamp(ambience):0;
    const beachScene=episode.scene==='pantai';
    prepare(context,{sfx,ambience,scene:episode.scene});

    function play(name,start,level,{loop=false,destination=output,until=episode.duration,buffer=bank.get(name)}={}){
      const begin=Math.max(start,from);
      const end=loop?until:Math.min(until,start+buffer.duration);
      const duration=end-begin;
      if(duration<=0) return;
      const offset=loop?(begin-start)%buffer.duration:begin-start;
      const source=context.createBufferSource();
      const gain=context.createGain();
      source.buffer=buffer;
      source.loop=loop;
      source.connect(gain);gain.connect(destination);

      const at=when+begin-from;
      const fade=Math.min(loop?.085:.006,duration*.30);
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(level,at+fade);
      gain.gain.setValueAtTime(level,at+duration-fade);
      gain.gain.linearRampToValueAtTime(0,at+duration);
      source.start(at,offset,duration);
      trackSource?.(source,gain);
    }

    if(ambience>0) play(beachScene?'beach':'night',0,ambience*.83,{loop:true,destination:ambienceOutput});
    if(!sfx) return;
    function playAccent(name,at,until){
      if(!Object.hasOwn(effects,name)) return;
      const custom=name==='laugh_chuckle'?laughBuffer:undefined;
      play(name,at,custom?.duration ? .74 : effects[name].level,{until,buffer:custom});
    }
    const defaultScene=getShotScene(episode,null);
    let previousCamera='cam_wide';
    let previousScene=defaultScene;
    let previousEnd=0;
    for(const shot of episode.shots){
      if(shot.start>previousEnd){
        if(previousCamera!=='cam_wide'||previousScene!==defaultScene){
          play('whoosh',previousEnd,effects.whoosh.level);
        }
        previousCamera='cam_wide';
        previousScene=defaultScene;
      }
      const shotScene=getShotScene(episode,shot);
      const hasAuthoredWhoosh=shot.sfx==='whoosh'||shot.sfxCues?.some(cue=>cue.name==='whoosh'&&cue.at===0);
      const isCut=shot.camera!==previousCamera||shotScene!==previousScene;
      if(shot.start>0&&isCut&&shot.cameraEffect!=='pull_back'&&!hasAuthoredWhoosh){
        play('whoosh',shot.start,effects.whoosh.level);
      }
      const accent=shot.sfx??(shot.cameraEffect==='punch_zoom'?'pop_accent':'none');
      const chat=shot.phoneChat;
      // The chat owns notification timing; shot-level accents still work without an overlay.
      if(accent!=='wa_ting'||!chat){
        playAccent(accent,shot.start+getSfxStart(shot),accent==='laugh_chuckle'?shot.end:episode.duration);
      }
      for(const cue of shot.sfxCues??[]){
        const chatNotification=cue.name==='wa_ting'
          && chat?.messages.some(message=>Math.abs(chat.showAt+message.at-cue.at)<1e-6);
        if(!chatNotification) playAccent(cue.name,shot.start+cue.at,shot.end);
      }
      if(chat){
        for(const message of chat.messages){
          if(!message.history) playAccent('wa_ting',shot.start+chat.showAt+message.at,episode.duration);
        }
      }
      previousCamera=shot.camera;
      previousScene=shotScene;
      previousEnd=shot.end;
    }
    if(previousEnd<episode.duration&&(previousCamera!=='cam_wide'||previousScene!==defaultScene)){
      play('whoosh',previousEnd,effects.whoosh.level);
    }
  }

  return { prepare,schedule,musicBuffer };
}

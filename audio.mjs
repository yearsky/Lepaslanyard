import { clamp, textSpeechSpans } from './episode.mjs';
import { makeNightSound } from './night-audio.mjs';

const letterKeys=['mouth_A','mouth_O','mouth_E','mouth_I','mouth_U','mouth_MBP'];

function voiceFilter(){
  let lastTime=0, gateOpen=false;
  const filtered=Object.fromEntries(['jawOpen',...letterKeys].map(key=>[key,0]));
  return function shape(wave,bands,time) {
    let square=0;
    for(const val of wave) square+=val*val;
    const rms=Math.sqrt(square/wave.length);
    let [lo,mid,hi]=bands;
    const sum=lo+mid+hi+1e-9;
    lo/=sum;mid/=sum;hi/=sum;
    gateOpen=rms>(gateOpen?.007:.013);
    const energy=gateOpen?clamp((rms-.007)*11.5)**.60:0;
    const scores=[
      .09+mid*.64+energy*.30, .045+lo*.58+mid*.12,
      .065+mid*.47+hi*.56, .035+hi*1.16, .034+lo*.76*(1-energy*.58),
    ];
    const shaped=scores.map(score=>score**2.3);
    const total=shaped.reduce((a,b)=>a+b,0);
    const dt=clamp(time-lastTime,.012,.10);
    const jawOpen=energy*.72;
    const alpha=1-Math.exp(-dt/(jawOpen>filtered.jawOpen?.022:.055));
    const weights={jawOpen};
    letterKeys.slice(0,5).forEach((key,i)=>{weights[key]=energy*.79*shaped[i]/total;});
    weights.mouth_MBP=gateOpen?clamp((.16-energy)*3.7):.96;
    for(const [key,value] of Object.entries(weights)){
      filtered[key]+=(value-filtered[key])*alpha;
      if(!gateOpen&&key!=='mouth_MBP'&&filtered[key]<.012) filtered[key]=0;
    }
    lastTime=time;
    return filtered;
  };
}

export function analyseRenderedAudio(buffer){
  const pcm=buffer.getChannelData(0);
  const rate=buffer.sampleRate;
  const size=1024;
  const wave=new Float32Array(size);
  const bins=Array.from({length:Math.floor(4300*size/rate)},(_,i)=>{
    const hz=i*rate/size;
    return {factor:2*Math.cos(2*Math.PI*i/size),band:hz<430?0:hz<1450?1:2};
  }).filter((_,i)=>i*rate/size>=90);
  const window=Float32Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1)));
  const shape=voiceFilter();
  return time=>{
    const start=Math.round(time*rate)-size/2;
    for(let i=0;i<size;i++) wave[i]=pcm[start+i]??0;
    const bands=[0,0,0];
    for(const {factor,band} of bins){
      let a=0,b=0;
      for(let i=0;i<size;i++){
        const next=wave[i]*window[i]+factor*a-b;
        b=a;a=next;
      }
      bands[band]+=Math.max(0,(a*a+b*b-a*b*factor)/(size*size));
    }
    return shape(wave,bands,time);
  };
}

export function voiceLevelAt(buffer, time){
  const sample=Math.round(time*buffer.sampleRate);
  if(sample<0||sample>=buffer.length) return 0;
  const halfWindow=Math.round(.009*buffer.sampleRate);
  const start=Math.max(0,sample-halfWindow);
  const end=Math.min(buffer.length,sample+halfWindow);
  let sum=0,count=0;
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const data=buffer.getChannelData(channel);
    for(let i=start;i<end;i+=4){
      sum+=data[i]*data[i];
      count++;
    }
  }
  return Math.sqrt(sum/count);
}

const volume=value=>Number.isFinite(value)?clamp(value):0;

function mixCompressor(context, destination){
  const node=context.createDynamicsCompressor();
  node.threshold.value=-5;
  node.knee.value=7;
  node.ratio.value=9;
  node.attack.value=.003;
  node.release.value=.14;
  node.connect(destination);
  return node;
}

const analysisStep=.035;
const voiceActivity=new WeakMap();
function voiceWindows(buffer){
  if(voiceActivity.has(buffer)) return voiceActivity.get(buffer);
  const samples=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const stride=Math.round(buffer.sampleRate*analysisStep);
  const bins=new Uint8Array(Math.ceil(buffer.length/stride));
  let gateOpen=false;
  for(let bin=0;bin<bins.length;bin++){
    let sum=0,count=0;
    const end=Math.min(buffer.length,(bin+1)*stride);
    for(const channel of samples){
      for(let i=bin*stride;i<end;i+=4){
        sum+=channel[i]*channel[i];
        count++;
      }
    }
    gateOpen=Math.sqrt(sum/Math.max(1,count))>(gateOpen?.008:.014);
    bins[bin]=Number(gateOpen);
  }
  const result={bins,step:stride/buffer.sampleRate};
  voiceActivity.set(buffer,result);
  return result;
}

function duckingPoints(segments, episode, hasVoice){
  const spans=[];
  for(const segment of segments){
    const {bins,step}=voiceWindows(segment.buffer);
    const endOffset=segment.offset+segment.end-segment.start;
    for(let bin=Math.floor(segment.offset/step);bin*step<endOffset&&bin<bins.length;bin++){
      if(!bins[bin]) continue;
      spans.push([
        segment.start+Math.max(segment.offset,bin*step)-segment.offset,
        segment.start+Math.min(endOffset,(bin+1)*step)-segment.offset,
      ]);
    }
  }
  for(const shot of episode.shots){
    if(hasVoice(shot)) continue;
    for(const [start,end] of textSpeechSpans(shot)) spans.push([shot.start+start,shot.start+end]);
  }
  spans.sort((a,b)=>a[0]-b[0]);
  const phrases=[];
  for(const span of spans){
    const last=phrases.at(-1);
    if(last&&span[0]-last[1]<.285) last[1]=Math.max(last[1],span[1]);
    else phrases.push(span);
  }
  return phrases.flatMap(([start,end])=>[
    [Math.max(0,start-.065),1],[start+.024,.60],[end+.030,.60],[end+.210,1],
  ]);
}

function applyDucking(gain, points, from, when){
  let previous=[0,1], startLevel=1;
  for(const point of points){
    if(point[0]>from){
      const blend=clamp((from-previous[0])/(point[0]-previous[0]));
      startLevel=previous[1]+(point[1]-previous[1])*blend;
      break;
    }
    previous=point;
    startLevel=point[1];
  }
  gain.setValueAtTime(startLevel,when);
  for(const [time,level] of points){
    if(time>from) gain.linearRampToValueAtTime(level,when+time-from);
  }
}

function musicMutePoints(shots){
  const muted=[];
  for(const shot of shots){
    if(!shot.bgmMute) continue;
    const previous=muted.at(-1);
    if(previous&&shot.start<=previous[1]+.18) previous[1]=shot.end;
    else muted.push([shot.start,shot.end]);
  }
  return muted.flatMap(([start,end])=>[[Math.max(0,start-.06),1],[start,0],[end,0],[end+.12,1]]);
}

function scheduleEndingFade(gain,episode,from,when){
  const points=episode.fadeOut?[[episode.duration-episode.fadeOut,1],[episode.duration,0]]:[];
  gain.cancelScheduledValues(when);
  applyDucking(gain,points,from,when);
}

export function makeAudio() {
  let context, analyser, recording, monitor, finalGain, ambienceBus, sfxBus, bgmBus, wave, spectrum;
  let master=null, bgm=null, laugh=null;
  const clips=new Map(), sources=new Map(), decodedVoice=new Map();
  let bundledVoice=new Map(), demoEnabled=true;
  const night=makeNightSound();
  let shape=voiceFilter();

  async function ready() {
    if(!context){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio) throw new Error('Web Audio API tidak tersedia di browser ini.');
      context=new Audio();
      analyser=context.createAnalyser();
      analyser.fftSize=1024;
      analyser.smoothingTimeConstant=.25;
      wave=new Float32Array(analyser.fftSize);
      spectrum=new Float32Array(analyser.frequencyBinCount);
      recording=context.createMediaStreamDestination();
      monitor=context.createGain();
      finalGain=context.createGain();
      finalGain.connect(recording);
      finalGain.connect(monitor);
      ambienceBus=context.createGain();
      sfxBus=context.createGain();
      bgmBus=context.createGain();
      monitor.connect(context.destination);
      const mix=mixCompressor(context,finalGain);
      for(const input of [analyser,ambienceBus,sfxBus,bgmBus]) input.connect(mix);
    }
    if(context.state==='suspended') await context.resume();
    if(context.state!=='running') throw new Error('Audio browser belum aktif. Tekan Putar atau Rekam lagi.');
    return context;
  }

  async function decode(file) {
    const ctx=await ready();
    return {name:file.name,buffer:await ctx.decodeAudioData(await file.arrayBuffer())};
  }
  async function load(file,id) {
    const track=await decode(file);
    if(id===undefined) master=track;
    else clips.set(id,track);
    return track;
  }
  async function loadBgm(file) {
    bgm=await decode(file);
    return bgm;
  }
  async function loadLaugh(file) {
    laugh=await decode(file);
    return laugh;
  }
  async function loadBundledVoice(episode) {
    const shots=episode.shots.filter(shot=>shot.voiceFile);
    if(shots.length===0){
      bundledVoice=new Map();
      return 0;
    }
    const decoder=new OfflineAudioContext(1,1,48000);
    const loaded=await Promise.allSettled(shots.map(async shot=>{
      const file=shot.voiceFile;
      if(!decodedVoice.has(file)){
        const task=fetch('./'+file).then(response=>{
          if(!response.ok) throw new Error('VO lokal gagal dimuat.');
          return response.arrayBuffer();
        }).then(bytes=>decoder.decodeAudioData(bytes)).catch(error=>{
          decodedVoice.delete(file);
          throw error;
        });
        decodedVoice.set(file,task);
      }
      return [shot.id,{name:file.split('/').at(-1),buffer:await decodedVoice.get(file)}];
    }));
    bundledVoice=new Map(loaded.filter(x=>x.status==='fulfilled').map(x=>x.value));
    return shots.length-bundledVoice.size;
  }
  const setDemoVoice=enabled=>{demoEnabled=enabled;};
  const demoTrack=id=>demoEnabled&&!master?bundledVoice.get(id):undefined;
  const track=id=>id===undefined?master:clips.get(id);
  function remove(id) {
    if(id===undefined) master=null;
    else clips.delete(id);
  }
  function resetClips(){ clips.clear(); }
  function pruneClips(ids) {
    for(const id of clips.keys()) if(!ids.has(id)) clips.delete(id);
  }
  function disconnect(source,gains){
    source.onended=null;
    source.disconnect();
    for(const gain of gains) gain.disconnect();
    sources.delete(source);
  }
  function trackSource(source,...gains){
    sources.set(source,gains);
    source.onended=()=>disconnect(source,gains);
  }
  function stop(){
    for(const [source,gains] of sources){
      source.stop();
      disconnect(source,gains);
    }
  }

  function voiceSegments(episode) {
    const segments=[];
    function append(entry,start,end,offset){
      if(!entry) return;
      const length=Math.min(end-start,entry.buffer.duration-offset);
      if(length>0) segments.push({buffer:entry.buffer,start,end:start+length,offset});
    }
    let cursor=0;
    for(const shot of episode.shots){
      const entry=clips.get(shot.id)??demoTrack(shot.id);
      if(!entry) continue;
      append(master,cursor,shot.start,cursor);
      append(entry,shot.start,shot.end,shot.audioOffset??0);
      cursor=shot.end;
    }
    append(master,cursor,episode.duration,cursor);
    return segments;
  }
  function scheduleVoice(segments,from,when,target,output,onPlaying){
    for(const segment of segments){
      const begin=Math.max(segment.start,from);
      const duration=segment.end-begin;
      if(duration<=0) continue;
      const source=target.createBufferSource();
      const gain=target.createGain();
      const at=when+begin-from;
      const fade=Math.min(.008,duration*.22);
      source.buffer=segment.buffer;
      source.connect(gain);
      gain.connect(output);
      gain.gain.setValueAtTime(0,at);
      gain.gain.linearRampToValueAtTime(1,at+fade);
      gain.gain.setValueAtTime(1,at+duration-fade);
      gain.gain.linearRampToValueAtTime(0,at+duration);
      source.start(at,segment.offset+begin-segment.start,duration);
      onPlaying?.(source,gain);
    }
  }
  function hasVoice(shot){
    return Boolean(shot&&(clips.has(shot.id)||demoTrack(shot.id)||(master&&master.buffer.duration>shot.start)));
  }
  function scheduleMusic(target,episode,segments,from,when,output,level,onPlaying){
    const duration=episode.duration-from;
    if(duration<=0) return;
    const source=target.createBufferSource();
    const duck=target.createGain();
    const fade=target.createGain();
    source.buffer=bgm?.buffer??night.musicBuffer(target);
    source.loop=true;
    source.connect(fade);
    fade.connect(duck);
    const cue=target.createGain();
    duck.connect(cue);
    cue.connect(output);
    applyDucking(cue.gain,musicMutePoints(episode.shots),from,when);
    const ramp=Math.min(.16,duration*.30);
    fade.gain.setValueAtTime(0,when);
    fade.gain.linearRampToValueAtTime(level,when+ramp);
    fade.gain.setValueAtTime(level,when+duration-ramp);
    fade.gain.linearRampToValueAtTime(0,when+duration);
    applyDucking(duck.gain,duckingPoints(segments,episode,hasVoice),from,when);
    source.start(when,from%source.buffer.duration,duration);
    onPlaying?.(source,fade,duck,cue);
  }
  function prepareSound(episode){
    if(!context) return;
    night.prepare(context,{sfx:true,ambience:1,scene:episode?.scene});
    if(!bgm) night.musicBuffer(context);
    if(episode) for(const {buffer} of voiceSegments(episode)) voiceWindows(buffer);
  }
  function setBus(bus,value,fade=true){
    if(!context) return;
    const now=context.currentTime;
    bus.gain.cancelScheduledValues(now);
    if(fade) bus.gain.setTargetAtTime(value,now,.025);
    else bus.gain.setValueAtTime(value,now);
  }
  function setAmbienceVolume(value){setBus(ambienceBus,volume(value));}
  function setSfxEnabled(enabled){setBus(sfxBus,Number(Boolean(enabled)));}
  function setBgmVolume(value){setBus(bgmBus,volume(value));}

  function start(episode,from,when,audible,{sfx=false,ambience=0,bgmVolume=0}={}) {
    stop();
    shape=voiceFilter();
    monitor.gain.value=Number(audible);
    scheduleEndingFade(finalGain.gain,episode,from,when);
    setBus(ambienceBus,volume(ambience),false);
    setBus(sfxBus,Number(Boolean(sfx)),false);
    setBus(bgmBus,volume(bgmVolume),false);
    const segments=voiceSegments(episode);
    scheduleVoice(segments,from,when,context,analyser,trackSource);
    night.schedule(context,episode,from,when,{
      output:sfxBus,ambienceOutput:ambienceBus,sfx:true,ambience:1,trackSource,laughBuffer:laugh?.buffer,
    });
    scheduleMusic(context,episode,segments,from,when,bgmBus,1,trackSource);
  }

  async function mix(episode,{sfx=false,ambience=0,bgmVolume=0}={}){
    const sampleRate=48000;
    const samples=Math.ceil(sampleRate*episode.duration);
    const narration=new OfflineAudioContext(1,samples,sampleRate);
    const combined=new OfflineAudioContext(1,samples,sampleRate);
    const ending=combined.createGain();
    ending.connect(combined.destination);
    scheduleEndingFade(ending.gain,episode,0,0);
    const mixBus=mixCompressor(combined,ending);
    const segments=voiceSegments(episode);
    scheduleVoice(segments,0,0,narration,narration.destination);
    scheduleVoice(segments,0,0,combined,mixBus);
    night.schedule(combined,episode,0,0,{output:mixBus,sfx,ambience,laughBuffer:laugh?.buffer});
    if(bgmVolume>0) scheduleMusic(combined,episode,segments,0,0,mixBus,volume(bgmVolume));
    const [voice,mix]=await Promise.all([narration.startRendering(),combined.startRendering()]);
    return {mix,voice};
  }

  function read(time) {
    analyser.getFloatTimeDomainData(wave);
    analyser.getFloatFrequencyData(spectrum);
    const bands=[0,0,0];
    const bucketSize=context.sampleRate/analyser.fftSize;
    for(let i=Math.ceil(90/bucketSize);i*bucketSize<4300;i++){
      const hz=i*bucketSize;
      const band=hz<430?0:hz<1450?1:2;
      bands[band]+=10**(spectrum[i]/10);
    }
    return shape(wave,bands,time);
  }
  return {ready,load,track,remove,pruneClips,resetClips,start,stop,read,hasVoice,mix,
    prepareSound,setAmbienceVolume,setSfxEnabled,setBgmVolume,loadBgm,loadLaugh,
    loadBundledVoice,setDemoVoice,demoTrack,hasBundledVoice:()=>bundledVoice.size>0,
    resetBgm:()=>{bgm=null;}, bgmTrack:()=>bgm,
    resetLaugh:()=>{laugh=null;}, laughTrack:()=>laugh,
    stream:()=>recording.stream};
}

const mp4RecorderTypes=[
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1.420028,mp4a.40.2',
];

export function mp4RecorderType() {
  return typeof MediaRecorder==='function'
    ?mp4RecorderTypes.find(type=>MediaRecorder.isTypeSupported(type)):undefined;
}

export function recorderFor(stream, mp4Type) {
  if(typeof MediaRecorder!=='function') throw new Error('MediaRecorder tidak tersedia. Coba Chrome atau Edge.');
  const mime=mp4Type??[
    'video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm','video/mp4',
  ].find(type=>MediaRecorder.isTypeSupported(type));
  if(!mime) throw new Error('Browser tidak mendukung perekaman video dengan audio.');
  return new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:12_000_000,audioBitsPerSecond:192_000});
}

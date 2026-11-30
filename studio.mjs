import { makeAudio, mp4RecorderType, recorderFor, voiceLevelAt } from './audio.mjs';
import { compose, WIDTH, HEIGHT, FPS } from './compositor.mjs';
import { cameraScenes, cast, clamp, getShotScene, sceneNames, shotAt, validateEpisode } from './episode.mjs';
import { convertRecordingToMp4, exportFixed, prepareMp4 } from './fixed-export.mjs';
import { createStage } from './stage.mjs';
import { pronunciationFace } from './speech-articulation.mjs';

const $=id=>document.getElementById(id);
const canvas=$('video');
const composite=canvas.getContext('2d',{alpha:false});
const audio=makeAudio();
const episodeButtons=[...document.querySelectorAll('[data-episode]')];
const staticLocks=['episode-file','edit','camera','scene-select','seek','master-file','line-file','line-audio',
  'master-remove','line-remove','demo-voice','subtitles','zoom','play','record','export-mode',
  'sfx','ambience','bgm-file','bgm-volume','bgm-reset','laugh-file','laugh-reset','backdrop-file','backdrop-remove'];
let stage, episode, time=0, clock=null, recording=null, busy=false, lastFrame=-1, lastShotId;
let cameraOptionScene;
let videoURL;

function message(text, error=false) {
  $('message').textContent=text;
  $('message').dataset.error=String(error);
}
function refreshControls() {
  const locked=busy||Boolean(recording)||!episode||!stage;
  for(const id of staticLocks) $(id).disabled=locked;
  for(const button of episodeButtons) button.disabled=locked;
  for(const button of $('shots').querySelectorAll('button')) button.disabled=locked;
  $('cancel').hidden=!recording||recording.finishing;
  $('cancel').disabled=Boolean(recording?.finishing);
  $('play').textContent=clock&&!recording?'Jeda':'Putar';
}
function select(id){
  $('line-audio').value=id;
  refreshAudio();
}
const seconds=n=>n.toFixed(1)+' s';
const soundOptions=()=>({
  sfx:$('sfx').checked,
  ambience:Number($('ambience').value)/100,
  bgmVolume:Number($('bgm-volume').value)/100,
});
function updateTime(shot,camera){
  $('time').textContent=seconds(time)+' / '+seconds(episode.duration);
  $('seek').value=String(time);
  if(shot?.id!==lastShotId){
    for(const button of $('shots').querySelectorAll('button')){
      button.setAttribute('aria-current',String(button.dataset.id===shot?.id));
    }
    lastShotId=shot?.id;
  }
  const name=shot?cast[shot.speaker].name:'Jeda';
  $('shot-caption').textContent=name+' · '+camera;
}
function faceForShot(shot, sample, useAudio, renderedVoice){
  if(!audio.hasVoice(shot)) return null;
  const demo=shot.wordEnds?.length && !audio.track(shot.id) && audio.demoTrack(shot.id);
  if(demo){
    const elapsed=sample-shot.start;
    return pronunciationFace(shot,elapsed,voiceLevelAt(demo.buffer,elapsed+(shot.audioOffset??0)));
  }
  if(renderedVoice) return renderedVoice(sample);
  return useAudio?audio.read(sample):{};
}
function syncPreviewCamera(scene) {
  if(cameraOptionScene===scene) return;
  cameraOptionScene=scene;
  const camera=$('camera');
  for(const option of camera.options){
    const requiredScene=cameraScenes[option.value];
    const unavailable=requiredScene?scene!==requiredScene:
      scene==='kos_bima'&&(option.value==='cam_arif'||option.value==='cam_damar');
    option.hidden=option.disabled=unavailable;
    if(option.disabled&&option.selected) camera.value='';
  }
}
function draw(useAudio=false, renderedVoice, useTimeline=Boolean(recording)){
  if(!stage||!episode) return;
  const sample=Math.min(time,episode.duration-0.00001);
  const shot=shotAt(episode,sample);
  const voice=faceForShot(shot,sample,useAudio,renderedVoice);
  const previousShot=shot&&shotAt(episode,shot.start-.000001);
  const sceneOverride=useTimeline?'':$('scene-select').value;
  const scene=sceneOverride||getShotScene(episode,shot);
  const previousScene=sceneOverride||getShotScene(episode,previousShot);
  if(!useTimeline) syncPreviewCamera(scene);
  const camera=stage.draw({
    shot,previousShot,previousScene,shots:episode.shots,time:sample,voice,scene,wardrobe:episode.wardrobe,
    selectedCamera:useTimeline?'':$('camera').value,pushIn:$('zoom').checked,
  });
  compose(composite,stage.canvas,shot,sample,$('subtitles').checked,camera,scene);
  if(episode.fadeOut){
    const fade=clamp((sample-episode.duration+episode.fadeOut)/episode.fadeOut);
    composite.fillStyle='rgba(0,0,0,'+(fade*fade*(3-2*fade))+')';
    composite.fillRect(0,0,canvas.width,canvas.height);
  }
  updateTime(shot,camera);
}
function resize(width,height){
  canvas.width=width;canvas.height=height;
  // Keep scene shading at 540×960. The compositor and subtitles are native HD.
  stage.size(WIDTH/2,HEIGHT/2);
}
function pause(){
  clock=null;
  audio.stop();
  refreshControls();
}
function jump(seconds, follow=false) {
  if(recording||busy||!episode) return;
  pause();
  time=clamp(seconds,0,episode.duration);
  draw();
  if(follow){
    const shot=shotAt(episode,time);
    if(shot) select(shot.id);
  }
}
function showTimeline(){
  const shots=$('shots'), picker=$('line-audio');
  shots.replaceChildren();picker.replaceChildren();
  $('episode-title').textContent=episode.title;
  const scenes=[...new Set(episode.shots.map(shot=>getShotScene(episode,shot)))];
  const sceneLabel=scenes.map(scene=>sceneNames[scene]).join(' + ');
  $('episode-meta').textContent=sceneLabel+' · '+episode.shots.length+' shot · '+seconds(episode.duration);
  $('scene-select').options[0].textContent='Ikuti episode · '+sceneLabel;
  $('seek').max=episode.duration;
  $('progress').max=episode.duration;
  for(const shot of episode.shots) {
    const {name,color}=cast[shot.speaker];
    const item=document.createElement('li');
    const button=document.createElement('button');
    button.type='button';
    button.className='shot-row';
    button.dataset.id=shot.id;
    button.style.setProperty('--speaker',color);
    const strip=document.createElement('span');
    strip.className='shot-color';strip.setAttribute('aria-hidden','true');
    const body=document.createElement('span');
    const label=document.createElement('span');
    label.className='shot-label';
    const strong=document.createElement('strong');
    const wide=shot.camera==='cam_wide'||shot.camera==='cam_minimarket_wide';
    const flashback=shot.camera==='cam_flashback_office';
    const shotType=flashback?' · Flashback':wide?' · Wide':!shot.text.trim()?' · Reaksi':'';
    const shotScene=scenes.length>1?' · '+sceneNames[getShotScene(episode,shot)]:'';
    strong.textContent=name+shotType+shotScene;
    const span=document.createElement('time');
    span.textContent=shot.start.toFixed(1)+'–'+shot.end.toFixed(1)+' s';
    const line=document.createElement('span');
    line.className='shot-copy';line.textContent=shot.text||'Reaksi tanpa dialog';
    button.title=shot.text;
    label.append(strong,span);body.append(label,line);button.append(strip,body);item.append(button);shots.append(item);
    button.addEventListener('click',()=>{
      $('camera').value='';
      jump(shot.start,true);
    });
    picker.add(new Option(name+' · '+span.textContent,shot.id));
  }
  lastShotId=undefined;
  refreshAudio();
}
async function useEpisode(next, keepClips, presetFile='') {
  pause();
  const unavailable=await audio.loadBundledVoice(next);
  audio.setDemoVoice($('demo-voice').checked);
  if(keepClips) audio.pruneClips(new Set(next.shots.map(s=>s.id)));
  else audio.resetClips();
  episode=next;
  time=0;
  $('camera').value='';
  $('scene-select').value='';
  for(const button of episodeButtons) button.setAttribute('aria-pressed',String(button.dataset.episode===presetFile));
  showTimeline();
  draw();
  refreshControls();
  return unavailable;
}
function refreshAudio() {
  const trackLabel=track=>track?track.name+' · '+seconds(track.buffer.duration):'Belum ada file';
  const master=audio.track();
  const clip=audio.track($('line-audio').value);
  const demo=audio.demoTrack($('line-audio').value);
  const bgm=audio.bgmTrack();
  const laugh=audio.laughTrack();
  $('master-info').textContent=trackLabel(master);
  $('line-info').textContent=clip?trackLabel(clip):demo?'VO demo · '+seconds(demo.buffer.duration):trackLabel(null);
  $('demo-voice-controls').hidden=!audio.hasBundledVoice();
  $('master-remove').hidden=!master;
  $('line-remove').hidden=!clip;
  $('bgm-info').textContent=bgm?trackLabel(bgm):'Lo-fi warkop bawaan';
  $('bgm-reset').hidden=!bgm;
  $('laugh-info').textContent=laugh?trackLabel(laugh):'Ketawa sintetis bawaan';
  $('laugh-reset').hidden=!laugh;
}
async function upload(event, id, kind='vo') {
  const input=event.currentTarget;
  const file=input.files?.[0];
  input.value='';
  if(!file||busy||recording) return;
  pause();
  busy=true;refreshControls();
  message('Membaca '+file.name+'…');
  try{
    const track=await (kind==='laugh'?audio.loadLaugh(file):kind==='bgm'?audio.loadBgm(file):audio.load(file,id));
    refreshAudio();
    if(kind==='laugh'){
      message('SFX ketawa dimuat. Klip otomatis dipakai pada shot dengan laugh_chuckle.');
    }else if(kind==='bgm'){
      message('BGM dimuat. Putar untuk mendengarkan campurannya.');
    }else{
      const shot=episode.shots.find(entry=>entry.id===id);
      const expected=shot?shot.end-shot.start+(shot.audioOffset??0):episode.duration;
      message(track.buffer.duration+.06<expected?'Audio dimuat. File lebih pendek dari durasi '+(id===undefined?'episode.':'shot.'):
        'Audio dimuat. Putar untuk periksa sinkronisasi.');
    }
    draw();
  }catch{
    message('Audio gagal dibaca. Pilih file MP3 atau WAV yang valid.',true);
  }finally{
    busy=false;refreshControls();
  }
}
function startClock(ctx, from) {
  const sceneOverride=recording?'':$('scene-select').value;
  const soundtrack=sceneOverride?{
    ...episode,scene:sceneOverride,
    shots:episode.shots.map(shot=>shot.scene?{...shot,scene:sceneOverride}:shot),
  }:episode;
  const sound=soundOptions();
  audio.prepareSound(soundtrack);
  const start=ctx.currentTime+.024;
  audio.start(soundtrack,from,start,true,sound);
  const run={ctx,start,from,sceneOverride};
  clock=run;
  lastFrame=-1;
  refreshControls();
  requestAnimationFrame(()=>tick(run));
}
function clockTime(run){
  return clamp(run.from+Math.max(0,run.ctx.currentTime-run.start),0,episode.duration);
}
function tick(run){
  if(clock!==run) return;
  time=clockTime(run);
  const frameIndex=Math.floor(time*FPS);
  if(frameIndex!==lastFrame||time>=episode.duration){
    draw(true);
    lastFrame=frameIndex;
    if(recording) {
      recording.frames++;
      recording.video.getVideoTracks()[0].requestFrame?.();
      $('progress').value=time;
    }
  }
  if(time>=episode.duration){
    if(recording) endRecording();
    else pause();
    return;
  }
  requestAnimationFrame(()=>tick(run));
}

function offer(blob,name,retain=false) {
  const href=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=href;link.download=name;
  link.style.display='none';document.body.append(link);link.click();link.remove();
  if(retain){
    if(videoURL) URL.revokeObjectURL(videoURL);
    videoURL=href;
    $('download').href=href;$('download').download=name;$('download').hidden=false;
  } else setTimeout(()=>URL.revokeObjectURL(href),10000);
}
function filename(ext) {
  return (episode.title.normalize('NFKD').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase()
    ||'episode')+'.'+ext;
}
function restorePreview(job) {
  if(recording!==job) return;
  job.video?.getTracks().forEach(track=>track.stop());
  recording=null;busy=false;
  $('progress').hidden=true;
  resize(WIDTH/2,HEIGHT/2);
  time=job.previewTime;
  draw();
  refreshControls();
}
function endRecording(cancelled=false) {
  const job=recording;
  if(!job||job.finishing) return;
  job.finishing=true;job.cancelled=cancelled;
  pause();
  $('cancel').hidden=true;
  if(job.fixed||job.converting){
    if(cancelled) job.controller.abort();
    return;
  }
  if(job.recorder.state!=='inactive') {
    if(!cancelled) message('Menyiapkan file video…');
    job.recorder.stop();
  } else {
    restorePreview(job);
  }
}
function saveVideo(blob) {
  offer(blob,filename('mp4'),true);
  message('Video MP4 selesai. '+(blob.size/1_048_576).toFixed(1)+' MB.');
}

async function benchmark(){
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  draw(false,undefined,true);
  await frame();
  const start=performance.now();
  const original=time;
  try{
    for(let i=0;i<5;i++){
      time=Math.min(episode.duration,(i+.25)*episode.duration/5);
      draw(false,undefined,true);
      await frame();
    }
    return (performance.now()-start)/5;
  }finally{time=original;}
}

async function renderFixed(media) {
  const job={fixed:true,previewTime:time,cancelled:false,finishing:false,controller:new AbortController()};
  recording=job;busy=false;
  refreshControls();
  $('progress').value=0;$('progress').hidden=false;
  message('Merender MP4 pada 30 fps tetap. Proses ini bisa lebih lama dari durasi episode.');
  try{
    const blob=await exportFixed({
      media,
      mix:()=>audio.mix(episode,soundOptions()),
      canvas,episode,
      draw:(seconds,analysis)=>{time=seconds;draw(false,analysis);},
      progress:(current,total)=>{$('progress').value=episode.duration*current/total;},
      signal:job.controller.signal,
    });
    if(!job.cancelled) saveVideo(blob);
  }catch(error){
    if(!job.cancelled) message('Render MP4 gagal. '+error.message,true);
  }finally{
    restorePreview(job);
  }
}

async function finishLiveRecording(job){
  if(recording!==job) return;
  job.video.getTracks().forEach(track=>track.stop());
  try{
    if(job.cancelled) return;
    const type=job.chunks[0]?.type||job.recorder.mimeType;
    let blob=new Blob(job.chunks,{type});
    job.chunks.length=0;
    if(!blob.size) throw new Error('Browser menghasilkan file kosong. Coba Chrome atau Edge desktop.');
    if(!job.mp4Type||!blob.type.startsWith('video/mp4')){
      job.converting=true;job.finishing=false;
      refreshControls();
      $('progress').value=0;
      message('Mengonversi rekaman ke MP4…');
      const media=job.media??await prepareMp4();
      if(!media) throw new Error('Encoder H.264 tidak tersedia.');
      blob=await convertRecordingToMp4(media,blob,{
        progress:ratio=>{$('progress').value=episode.duration*ratio;},
        signal:job.controller.signal,
      });
    }
    if(job.cancelled) return;
    saveVideo(blob);
    if(job.frames<episode.duration*FPS*.9) message('MP4 selesai. Rekaman real-time melewatkan frame. Pilih Render 30 fps tetap untuk hasil stabil.');
  }catch(error){
    if(!job.cancelled) message('Ekspor MP4 gagal. '+error.message,true);
  }finally{
    restorePreview(job);
  }
}

async function record(){
  if(recording||busy||!stage||!episode) return;
  pause();
  busy=true;refreshControls();
  let video;
  try{
    const mode=$('export-mode').value;
    const mp4Type=mp4RecorderType();
    resize(WIDTH,HEIGHT);
    message('Menyiapkan ekspor MP4…');
    const useFixed=mode==='fixed'||(mode==='auto'&&(!mp4Type||await benchmark()>35));
    const media=(useFixed||!mp4Type)?await prepareMp4():null;
    if(media&&useFixed){
      await renderFixed(media);
      return;
    }
    if(mode==='fixed'||(!media&&!mp4Type)) throw new Error('Ekspor MP4 memerlukan dukungan encoder H.264. Coba Chrome atau Edge desktop terbaru.');
    if(!canvas.captureStream) throw new Error('Perekaman canvas tidak tersedia. Coba Chrome atau Edge desktop.');
    const ctx=await audio.ready();
    audio.prepareSound(episode);
    const previewTime=time;
    video=canvas.captureStream(FPS);
    const stream=new MediaStream([...video.getVideoTracks(),...audio.stream().getAudioTracks()]);
    const recorder=recorderFor(stream,mp4Type);
    const job={recorder,video,previewTime,mp4Type,media,chunks:[],frames:0,cancelled:false,finishing:false,controller:new AbortController()};
    recording=job;busy=false;
    time=0;
    draw();
    recorder.ondataavailable=event=>{if(event.data.size) job.chunks.push(event.data);};
    recorder.onerror=()=>{
      job.cancelled=true;
      pause();
      if(recorder.state!=='inactive') recorder.stop();
      restorePreview(job);
      message('Rekaman gagal. Coba tutup tab berat atau gunakan Chrome/Edge desktop.',true);
    };
    recorder.onstop=()=>finishLiveRecording(job);
    recorder.start(500);
    video.getVideoTracks()[0].requestFrame?.();
    $('progress').value=0;$('progress').hidden=false;
    message('Merekam dari awal. Biarkan tab ini tetap aktif sampai ekspor selesai.');
    startClock(ctx,0);
  }catch(error){
    pause();
    if(recording) {
      const job=recording;job.cancelled=true;
      if(job.recorder&&job.recorder.state!=='inactive') job.recorder.stop();
      restorePreview(job);
    }else{
      video?.getTracks().forEach(track=>track.stop());
      resize(WIDTH/2,HEIGHT/2);
      draw();
    }
    busy=false;refreshControls();
    message('Ekspor gagal. '+error.message,true);
  }
}

$('play').addEventListener('click',async()=>{
  if(clock){pause();return;}
  if(busy||!episode||!stage) return;
  busy=true;refreshControls();
  try{
    const ctx=await audio.ready();
    if(time>=episode.duration) time=0;
    startClock(ctx,time);
  }catch(error){message(error.message,true);}
  finally{busy=false;refreshControls();}
});
$('seek').addEventListener('input',event=>jump(Number(event.target.value),true));
for(const id of ['camera','subtitles','zoom']) $(id).addEventListener('change',()=>{if(!clock) draw();});
$('scene-select').addEventListener('change',()=>{
  if(!clock) draw();
  else if(!recording&&clock.sceneOverride!==$('scene-select').value){
    time=clockTime(clock);
    startClock(clock.ctx,time);
  }
});
$('ambience').addEventListener('input',()=>{
  $('ambience-value').value=$('ambience').value+'%';
  audio.setAmbienceVolume?.(Number($('ambience').value)/100);
});
$('sfx').addEventListener('change',()=>audio.setSfxEnabled($('sfx').checked));
$('bgm-volume').addEventListener('input',()=>{
  $('bgm-value').value=$('bgm-volume').value+'%';
  audio.setBgmVolume(Number($('bgm-volume').value)/100);
});
$('bgm-file').addEventListener('change',event=>upload(event,undefined,'bgm'));
$('bgm-reset').addEventListener('click',()=>{
  pause();audio.resetBgm();refreshAudio();
  message('Backsound kembali ke lo-fi warkop bawaan.');
});
$('laugh-file').addEventListener('change',event=>upload(event,undefined,'laugh'));
$('laugh-reset').addEventListener('click',()=>{
  pause();audio.resetLaugh();refreshAudio();
  message('SFX ketawa kembali ke versi sintetis bawaan.');
});
async function changeBackdrop(file){
  if(!stage||recording||busy) return;
  pause();busy=true;refreshControls();
  try{
    await stage.setBackdrop(file);
    $('backdrop-info').textContent=file?.name??'Latar kota 3D · Warkop';
    $('backdrop-remove').hidden=!file;
    draw();
  }catch{
    message('Gambar latar gagal dibaca. Pilih JPG, PNG, atau WebP yang valid.',true);
  }finally{
    busy=false;refreshControls();
  }
}
$('backdrop-file').addEventListener('change',event=>{
  const input=event.currentTarget;
  const file=input.files?.[0];
  input.value='';
  if(file) changeBackdrop(file);
});
$('backdrop-remove').addEventListener('click',()=>changeBackdrop(null));
$('safe-mode').addEventListener('change',event=>{$('safe').hidden=!event.target.checked;});
$('record').addEventListener('click',record);
$('cancel').addEventListener('click',()=>{endRecording(true);message('Rekaman dibatalkan.');});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&recording&&!recording.fixed&&!recording.converting&&!recording.finishing){
    endRecording(true);message('Ekspor dihentikan karena tab tidak aktif. Rekam ulang di tab aktif.',true);
  }
});
$('master-file').addEventListener('change',event=>upload(event));
$('line-file').addEventListener('change',event=>upload(event,$('line-audio').value));
$('line-audio').addEventListener('change',refreshAudio);
$('demo-voice').addEventListener('change',()=>{
  const active=clock;
  pause();
  audio.setDemoVoice($('demo-voice').checked);
  refreshAudio();
  if(active) startClock(active.ctx,time);
  else draw();
});
$('master-remove').addEventListener('click',()=>{pause();audio.remove();refreshAudio();draw();});
$('line-remove').addEventListener('click',()=>{pause();audio.remove($('line-audio').value);refreshAudio();draw();});
async function readEpisode(file){
  const response=await fetch('./'+file);
  if(!response.ok) throw new Error(file+' gagal dimuat.');
  return validateEpisode(await response.json());
}
function episodeLoaded(status,unavailable){
  if(unavailable) message(status+' '+unavailable+' klip VO demo gagal dimuat.',true);
  else message(audio.track()?status+' Audio master yang dipilih tetap dipakai.':status);
}
async function loadBuiltIn(file){
  if(busy||recording) return;
  pause();busy=true;refreshControls();
  try{
    const next=await readEpisode(file);
    const unavailable=await useEpisode(next,false,file);
    episodeLoaded('Episode dimuat.',unavailable);
  }catch(error){
    message(error.message,true);
  }finally{
    busy=false;refreshControls();
  }
}
for(const button of episodeButtons){
  button.addEventListener('click',()=>{
    if(button.getAttribute('aria-pressed')!=='true') loadBuiltIn(button.dataset.episode);
  });
}
$('episode-file').addEventListener('change',async event=>{
  const input=event.currentTarget,file=input.files?.[0];
  input.value='';
  if(!file||busy||recording) return;
  pause();busy=true;refreshControls();
  try{
    const unavailable=await useEpisode(validateEpisode(JSON.parse(await file.text())),false);
    episodeLoaded('Timeline dimuat.',unavailable);
  }catch(error){message('Timeline gagal dimuat. '+error.message,true);}
  finally{busy=false;refreshControls();}
});
$('edit').addEventListener('click',()=>{
  pause();$('editor-error').textContent='';
  $('episode-source').value=JSON.stringify(episode,null,2);
  $('editor').showModal();
});
$('close-editor').addEventListener('click',()=>$('editor').close());
function edited(){
  try{
    $('editor-error').textContent='';
    return validateEpisode(JSON.parse($('episode-source').value));
  }catch(error){
    $('editor-error').textContent=error.message;
    return null;
  }
}
$('edit-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||recording) return;
  const timeline=edited();
  if(!timeline) return;
  $('editor').close();
  busy=true;refreshControls();
  try{
    const unavailable=await useEpisode(timeline,true);
    episodeLoaded('Timeline diterapkan.',unavailable);
  }catch(error){
    message(error.message,true);
  }finally{
    busy=false;refreshControls();
  }
});
$('download-json').addEventListener('click',()=>{
  const next=edited();
  if(next) offer(new Blob([JSON.stringify(next,null,2)+'\n'],{type:'application/json'}),'episode.json');
});

refreshControls();
Promise.all([
  createStage(),
  readEpisode('pilot-01.json'),
]).then(async ([loaded,pilot])=>{
  stage=loaded;
  resize(WIDTH/2,HEIGHT/2);
  const unavailable=await useEpisode(pilot,false,'pilot-01.json');
  if(unavailable) episodeLoaded('Episode dimuat.',unavailable);
  $('loading').hidden=true;
}).catch(error=>{
  $('loading').textContent='Studio gagal dimuat. Buka lewat server lokal dengan WebGL 2.';
  message(error.message,true);console.error(error);
});

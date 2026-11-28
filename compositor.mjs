import { cast, clamp } from './episode.mjs';

export const WIDTH=1080, HEIGHT=1920, FPS=30;
const safe={left:.085,right:.815};
const cache=new WeakMap();

function subtitleTrack(shot) {
  const words=shot.text.trim().split(/\s+/);
  const duration=shot.end-shot.start;
  const weights=words.map(word=>{
    const syllables=word.match(/[aiueo]+/gi)?.length??1;
    const trailingPause=/[.?!…]+['"]?$/.test(word)?.55:/,$/.test(word)?.25:0;
    return .55+syllables*.48+Math.min(.75,word.length*.035)+trailingPause;
  });
  const total=weights.reduce((sum,n)=>sum+n,0);
  const lead=Math.min(.10,duration*.05);
  let elapsed=0;
  const starts=shot.wordTimings??weights.map(weight=>{
    const start=lead+(duration-lead)*elapsed/total;
    elapsed+=weight;
    return start;
  });
  const groups=[];
  let i=0;
  while(i<words.length){
    const remaining=words.length-i;
    let size=Math.min(remaining,remaining===5?3:4);
    for(let n=2;n<size;n++){
      if(/[.?!…]+['"]?$/.test(words[i+n-1])&&remaining-n>=2){size=n;break;}
    }
    groups.push({start:starts[i],end:starts[i+size]??duration,words:words.slice(i,i+size),
      times:starts.slice(i,i+size)});
    i+=size;
  }
  return groups;
}

function captionAt(shot,time){
  if(!cache.has(shot)) cache.set(shot,subtitleTrack(shot));
  const group=cache.get(shot).find(entry=>time>=entry.start&&time<entry.end);
  if(!group) return null;
  return {group,active:group.times.findLastIndex(start=>start<=time)};
}

function drawFlashback(ctx, source, w, h) {
  ctx.save();
  ctx.filter='saturate(0.83) sepia(0.10)';
  ctx.drawImage(source,0,0,w,h);
  ctx.filter='none';
  ctx.scale(w,h);
  const shade=ctx.createRadialGradient(.5,.46,.25,.5,.46,.72);
  shade.addColorStop(0,'rgba(88,50,27,0)');
  shade.addColorStop(.61,'rgba(88,50,27,.09)');
  shade.addColorStop(1,'rgba(38,24,18,.34)');
  ctx.fillStyle=shade;
  ctx.fillRect(0,0,1,1);
  ctx.restore();
}

export function compose(ctx, stageCanvas, shot, time, subtitles, camera) {
  const {width:w,height:h}=ctx.canvas;
  if(camera==='cam_flashback_office') drawFlashback(ctx,stageCanvas,w,h);
  else ctx.drawImage(stageCanvas,0,0,w,h);
  if(!subtitles||!shot?.text.trim()) return;
  const elapsed=time-shot.start;
  const caption=captionAt(shot,elapsed);
  if(!caption) return;
  const {group,active}=caption;
  const unit=w/WIDTH;
  const width=(w*(safe.right-safe.left)-24*unit)/1.15;
  let size=81*unit;
  const gap=()=>size*.258;
  const setFont=()=>{ctx.font='900 '+size+'px system-ui, sans-serif';};
  setFont();
  const textWidth=()=>group.words.reduce((sum,word)=>sum+ctx.measureText(word).width,0)+gap()*(group.words.length-1);
  let measured=textWidth();
  while(measured>width&&size>13*unit){
    size*=Math.max(.72,width/measured);
    setFont();
    measured=textWidth();
  }
  const pop=clamp((elapsed-group.start)/.20);
  // A fast overshoot settles in six exported frames.
  const scale=.82+.18*pop+.30*Math.sin(Math.PI*pop)*(1-pop*.55);
  ctx.save();
  ctx.translate(w*(safe.left+safe.right)/2,h*(shot.camera==='cam_wide'?.767:.735));
  ctx.scale(scale,scale);
  ctx.textAlign='left';
  ctx.textBaseline='middle';
  ctx.strokeStyle='#17100e';
  ctx.lineJoin='round';
  ctx.lineWidth=Math.min(size*.15,11*unit);
  ctx.shadowColor='rgba(0,0,0,.93)';
  ctx.shadowBlur=1.7*unit;
  ctx.shadowOffsetY=6.5*unit;
  let x=-measured/2;
  for(const [i,word] of group.words.entries()){
    ctx.strokeText(word,x,0);
    x+=ctx.measureText(word).width+gap();
  }
  ctx.shadowColor='transparent';
  x=-measured/2;
  for(const [i,word] of group.words.entries()){
    ctx.fillStyle=i===active?(shot.speaker==='damar'?'#ffae42':'#ffda4d'):'#fff8ee';
    ctx.fillText(word,x,0);
    x+=ctx.measureText(word).width+gap();
  }
  // Use the character color for a restrained underline beneath the active word.
  if(active>=0){
    const previous=group.words.slice(0,active).reduce((sum,word)=>sum+ctx.measureText(word).width+gap(),0);
    const activeWidth=ctx.measureText(group.words[active]).width;
    ctx.fillStyle=cast[shot.speaker].color;
    ctx.fillRect(-measured/2+previous,size*.57,activeWidth,2.5*unit);
  }
  ctx.restore();
}

import { cast, clamp, getCameraEffectStart, PHONE_CHAT_DURATION } from './episode.mjs';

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

function drawSadSpotlight(ctx,source,w,h,strength){
  ctx.save();
  const alpha=ctx.globalAlpha;
  const desaturation=.18*strength;
  const canFilter=typeof ctx.filter==='string';
  if(canFilter) ctx.filter='saturate('+(1-desaturation)+')';
  ctx.drawImage(source,0,0,w,h);
  if(canFilter){
    ctx.filter='none';
  }else{
    const composite=ctx.globalCompositeOperation;
    ctx.globalCompositeOperation='saturation';
    ctx.globalAlpha=alpha*desaturation;
    ctx.fillStyle='#808080';
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation=composite;
  }
  ctx.globalAlpha=alpha*strength;
  ctx.scale(w,h);
  const shade=ctx.createRadialGradient(.60,.52,.17,.60,.52,.73);
  shade.addColorStop(0,'rgba(11,33,73,0)');
  shade.addColorStop(.25,'rgba(11,33,73,0)');
  shade.addColorStop(.72,'rgba(13,39,83,.25)');
  shade.addColorStop(1,'rgba(8,28,66,.51)');
  ctx.fillStyle=shade;
  ctx.fillRect(0,0,1,1);
  ctx.restore();
}

const chatCache=new WeakMap();
const compactChatCache=new WeakMap();
const chatWidth=770;
const chatPadding=24;
const chatHeader=103;
const chatGap=13;
const typingHeight=56;

function fillRound(ctx,x,y,w,h,r,color){
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,r);
  ctx.fillStyle=color;
  ctx.fill();
}

function chatLines(ctx,text,maxWidth){
  const lines=[];
  let line='';
  for(const word of text.trim().split(/\s+/)){
    const combined=line?line+' '+word:word;
    if(ctx.measureText(combined).width<=maxWidth){
      line=combined;
      continue;
    }
    if(line) lines.push(line);
    line='';
    for(const char of word){
      if(line&&ctx.measureText(line+char).width>maxWidth){
        lines.push(line);
        line=char;
      }else{
        line+=char;
      }
    }
  }
  if(line) lines.push(line);
  return lines;
}

function chatLayout(ctx,chat,compact){
  const cached=compact?compactChatCache:chatCache;
  if(cached.has(chat)) return cached.get(chat);
  const textLimit=chatWidth-2*chatPadding-63;
  const textFont=compact?'580 43px system-ui, sans-serif':'530 32px system-ui, sans-serif';
  const lineHeight=compact?49:41;
  let y=chatHeader+19;
  const messages=chat.messages.map(message=>{
    ctx.font=textFont;
    const text=chatLines(ctx,message.text,textLimit);
    const textWidth=Math.max(0,...text.map(line=>ctx.measureText(line).width));
    ctx.font='650 27px system-ui, sans-serif';
    const attachment=message.attachment?chatLines(ctx,message.attachment,textLimit-85):[];
    const fileWidth=attachment.length?Math.max(...attachment.map(line=>ctx.measureText(line).width))+87:0;
    const fileHeight=attachment.length?Math.max(66,24+attachment.length*33):0;
    const w=Math.max(157,textWidth+36,fileWidth+57);
    const h=16+text.length*lineHeight+(fileHeight?fileHeight+7:0)+(message.time?29:11);
    const box={y,w,h,text,attachment,fileHeight};
    y+=h+chatGap;
    return box;
  });
  const layout={messages,height:y-chatGap+24,textFont,lineHeight};
  if(compact){
    const tallestPair=messages.reduce((max,box,index)=>{
      const next=messages[index+1];
      return Math.max(max,box.h+(next?chatGap+next.h:0));
    },0);
    layout.height=chatHeader+19+tallestPair+chatPadding;
  }
  cached.set(chat,layout);
  return layout;
}

function smoothChat(x){
  const t=clamp(x);
  return t*t*(3-2*t);
}

function messageEntrance(message,local){
  return message.history===true?1:smoothChat((local-message.at)/.19);
}

function timedEnvelope(elapsed,{at,duration},attack,release){
  const local=elapsed-at;
  if(local<=0||local>=duration) return 0;
  return smoothChat(local/Math.min(attack,duration*.28))*smoothChat((duration-local)/Math.min(release,duration*.30));
}

function drawChatHeader(ctx,compact){
  ctx.fillStyle='#1d2d32';
  ctx.fillRect(0,0,chatWidth,chatHeader);
  ctx.fillStyle='#334449';
  ctx.fillRect(0,chatHeader-1,chatWidth,1);
  ctx.fillStyle='#c7d9d8';
  ctx.strokeStyle='#c7d9d8';
  ctx.lineWidth=4;
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.beginPath();
  ctx.moveTo(53,40);
  ctx.lineTo(38,52);
  ctx.lineTo(53,64);
  ctx.moveTo(38,52);
  ctx.lineTo(61,52);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(109,51,32,0,Math.PI*2);
  ctx.fillStyle='#b6444e';
  ctx.fill();
  ctx.textAlign='center';
  ctx.font=compact?'800 31px system-ui, sans-serif':'800 25px system-ui, sans-serif';
  ctx.fillStyle='#ffebeb';
  ctx.fillText('BP',109,60);
  ctx.textAlign='left';
  ctx.font=compact?'750 42px system-ui, sans-serif':'750 35px system-ui, sans-serif';
  ctx.fillStyle='#f3faf8';
  ctx.fillText('Bos Project',158,49);
  ctx.beginPath();
  ctx.arc(163,73,4,0,Math.PI*2);
  ctx.fillStyle='#83e0b8';
  ctx.fill();
  ctx.font=compact?'570 30px system-ui, sans-serif':'570 23px system-ui, sans-serif';
  ctx.fillText('online',176,81);

  ctx.fillStyle='#a6bbc0';
  for(let y=42;y<=62;y+=10){
    ctx.beginPath();
    ctx.arc(chatWidth-35,y,2.65,0,Math.PI*2);
    ctx.fill();
  }
}

function drawChatMessage(ctx,message,box,layout,entered,compact,shift,visibility){
  if(!entered||!visibility) return;
  ctx.save();
  ctx.globalAlpha*=entered*visibility;
  ctx.translate(chatPadding-13*(1-entered),box.y+10*(1-entered)-shift);
  fillRound(ctx,0,0,box.w,box.h,18,'#293a40');
  ctx.fillStyle='#293a40';
  ctx.beginPath();
  ctx.moveTo(0,5);
  ctx.lineTo(-9,4);
  ctx.lineTo(1,17);
  ctx.fill();
  ctx.fillStyle='#f1f7f5';
  ctx.font=layout.textFont;
  for(const [index,line] of box.text.entries()) ctx.fillText(line,18,(compact?46:39)+index*layout.lineHeight);
  if(box.attachment.length){
    const top=16+box.text.length*layout.lineHeight+7;
    fillRound(ctx,14,top,box.w-28,box.fileHeight,12,'#1b2b30');
    const icon=top+box.fileHeight/2-19;
    fillRound(ctx,29,icon,38,38,9,'#325950');
    ctx.beginPath();
    ctx.moveTo(41,icon+9);
    ctx.lineTo(52,icon+9);
    ctx.lineTo(57,icon+14);
    ctx.lineTo(57,icon+29);
    ctx.lineTo(41,icon+29);
    ctx.closePath();
    ctx.fillStyle='#9be4bf';
    ctx.fill();
    ctx.fillStyle='#325950';
    ctx.fillRect(45,icon+19,8,1.7);
    ctx.fillRect(45,icon+23,8,1.7);
    ctx.font='650 27px system-ui, sans-serif';
    ctx.fillStyle='#deeee9';
    const baseline=top+box.fileHeight/2+9-(box.attachment.length-1)*16.5;
    for(const [index,line] of box.attachment.entries()) ctx.fillText(line,81,baseline+index*33);
  }
  if(message.time){
    ctx.fillStyle='#b4c6c9';
    ctx.font=compact?'600 26px system-ui, sans-serif':'500 20px system-ui, sans-serif';
    ctx.textAlign='right';
    ctx.fillText(message.time,box.w-15,box.h-9);
  }
  ctx.restore();
}

function drawChatTyping(ctx,y,opacity,time,compact){
  ctx.save();
  ctx.globalAlpha*=opacity;
  ctx.translate(chatPadding,y);
  ctx.font=compact?'570 34px system-ui, sans-serif':'570 25px system-ui, sans-serif';
  const label='sedang mengetik';
  const dots=ctx.measureText(label).width+31;
  fillRound(ctx,0,0,dots+60,typingHeight,18,'#293a40');
  ctx.fillStyle='#b7d9cc';
  ctx.fillText(label,16,36);
  const alpha=ctx.globalAlpha;
  for(let dot=0;dot<3;dot++){
    const phase=.5+.5*Math.sin(time*9-dot*1.05);
    ctx.globalAlpha=alpha*(.42+.58*phase);
    ctx.beginPath();
    ctx.arc(dots+dot*14,30-phase*4,3.6,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPhoneChat(ctx,chat,elapsed,w,h,compact){
  const duration=chat.duration??PHONE_CHAT_DURATION;
  const local=elapsed-chat.showAt;
  if(local<0||local>=duration) return;
  const entering=clamp(local/Math.min(.27,duration*.28));
  const swipe=smoothChat((local-duration+Math.min(.32,duration*.30))/Math.min(.32,duration*.30));
  const opacity=smoothChat(entering)*(1-swipe);
  if(!opacity) return;

  ctx.save();
  ctx.textAlign='left';
  ctx.textBaseline='alphabetic';
  const layout=chatLayout(ctx,chat,compact);
  const entrances=chat.messages.map(message=>messageEntrance(message,local));
  const typing=chat.typing?timedEnvelope(local,chat.typing,.10,.12):0;
  const third=compact?chat.messages[2]:undefined;
  // Retire the top row just before the incoming bubble, keeping the animation to two visible messages.
  const reflowDuration=Math.min(.16,third?.at??0);
  const retire=third?(reflowDuration?smoothChat(1+(local-third.at)/reflowDuration):1):0;
  const shift=(layout.messages[0].h+chatGap)*retire;
  let height=layout.height;
  let typingTop=0;
  if(compact||chat.typing||chat.messages.some(message=>message.history===true)){
    let bottom=chatHeader+19;
    for(const [index,box] of layout.messages.entries()){
      if(index===0&&retire===1) continue;
      bottom+=Math.max(0,box.y-shift+box.h+10*(1-entrances[index])-bottom)*entrances[index];
    }
    typingTop=bottom+chatGap;
    height=bottom+chatPadding+(chatGap+typingHeight)*typing;
  }
  const maxHeight=layout.height+(chat.typing?chatGap+typingHeight:0);
  const size=w/WIDTH*Math.min(1,650/maxHeight)*(compact?.68:1);
  const pop=.91+.09*entering+.115*Math.sin(Math.PI*entering)*(1-entering*.5);
  const factor=size*pop;
  const left=(safe.left+safe.right)*w/2;
  ctx.globalAlpha*=opacity;
  if(compact) ctx.translate(w*(safe.left+.012-.007*swipe),h*(.119+.025*(1-smoothChat(entering))));
  else ctx.translate(left+w*.38*swipe,h*(.103+.041*(1-smoothChat(entering))-.032*swipe));
  ctx.rotate(swipe*(compact?-.04:.07));
  ctx.scale(factor,factor);
  if(!compact) ctx.translate(-chatWidth/2,0);
  ctx.shadowColor='#000a';
  ctx.shadowBlur=25*size;
  ctx.shadowOffsetY=13*size;
  fillRound(ctx,-1,-1,chatWidth+2,height+2,30,'#4b6468');
  ctx.shadowColor='transparent';
  ctx.beginPath();
  ctx.roundRect(0,0,chatWidth,height,29);
  ctx.clip();
  const gradient=ctx.createLinearGradient(0,0,0,height);
  gradient.addColorStop(0,'#18252b');
  gradient.addColorStop(1,'#111d23');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,chatWidth,height);
  drawChatHeader(ctx,compact);
  if(compact){
    ctx.beginPath();
    ctx.rect(0,chatHeader,chatWidth,height-chatHeader);
    ctx.clip();
  }
  for(const [index,message] of chat.messages.entries()){
    drawChatMessage(ctx,message,layout.messages[index],layout,entrances[index],compact,shift,index===0?1-retire:1);
  }
  if(typing) drawChatTyping(ctx,typingTop,typing,local-chat.typing.at,compact);
  ctx.restore();
}

function drawOverthinkingDim(ctx,dim,elapsed,w,h){
  const opacity=timedEnvelope(elapsed,dim,.25,.35);
  if(!opacity) return;
  ctx.save();
  ctx.globalAlpha*=opacity;
  ctx.scale(w,h);
  const shade=ctx.createRadialGradient(.5,.40,.14,.5,.40,.71);
  shade.addColorStop(0,'rgba(8,12,23,0)');
  shade.addColorStop(.49,'rgba(8,12,23,.14)');
  shade.addColorStop(1,'rgba(5,8,18,.68)');
  ctx.fillStyle=shade;
  ctx.fillRect(0,0,1,1);
  ctx.restore();
}

const rupiahDigits=new Intl.NumberFormat('id-ID');

function rupiah(amount){
  return (amount<0?'− ':'')+'Rp '+rupiahDigits.format(Math.abs(amount));
}

function drawBankText(ctx,text,x,y,maxWidth,weight,size,color){
  ctx.font=weight+' '+size+'px system-ui, sans-serif';
  const width=ctx.measureText(text).width;
  if(width>maxWidth) ctx.font=weight+' '+(size*maxWidth/width)+'px system-ui, sans-serif';
  ctx.fillStyle=color;
  ctx.fillText(text,x,y);
}

function drawSalaryNotice(ctx,notice,elapsed,w,h){
  const time=elapsed+1e-7;
  if(time<notice.showAt||time>=notice.hideAt) return;
  const enter=smoothChat((time-notice.showAt)/.16);
  const exit=smoothChat((notice.hideAt-time)/.20);
  const scale=w/WIDTH;
  const width=572,height=88;
  ctx.save();
  ctx.translate(w*(safe.left+.012),h*.119-12*scale*(1-enter));
  ctx.scale(scale,scale);
  ctx.globalAlpha*=exit*(.65+.35*enter);
  ctx.shadowColor='#02090dbc';
  ctx.shadowBlur=20*scale;
  ctx.shadowOffsetY=8*scale;
  fillRound(ctx,0,0,width,height,22,'#213746');
  ctx.shadowColor='transparent';
  fillRound(ctx,1,1,width-2,height-2,21,'#172932');
  ctx.textAlign='left';
  ctx.textBaseline='middle';
  drawBankText(ctx,'+ '+rupiah(notice.amount)+' · '+notice.label,25,height/2,width-50,760,37,'#a2edc0');
  ctx.restore();
}

function drawBankTracker(ctx,tracker,elapsed,w,h){
  // Cross decimal cues such as 13.00 - 8.20 on their exact export frame.
  const cueTime=elapsed+1e-7;
  const final=tracker.finalAt!==undefined&&cueTime>=tracker.finalAt;
  const posted=(tracker.transactions??[]).filter(item=>item.at<=cueTime);
  const balance=posted.reduce((remaining,item)=>remaining-item.amount,tracker.initialBalance);
  const rows=posted.slice(final?-1:-3);
  const current=posted.at(-1);
  const accent=final||balance<0?'#ff818c':current?'#eef5fb':'#8feab3';
  const impulse=final?1-smoothChat((elapsed-tracker.finalAt)/.3):current?1-smoothChat((elapsed-current.at)/.23):0;
  const rowHeight=44;
  const noteHeight=final?56:0;
  const width=572, height=180+noteHeight+rowHeight*rows.length+18;
  const unit=w/WIDTH;

  ctx.save();
  ctx.translate(w*(safe.left+.012),h*.119);
  ctx.scale(unit,unit);
  ctx.textAlign='left';
  ctx.textBaseline='alphabetic';
  ctx.shadowColor='#02090dcc';
  ctx.shadowBlur=22*unit;
  ctx.shadowOffsetY=10*unit;
  fillRound(ctx,0,0,width,height,24,'#4b6271');
  ctx.shadowColor='transparent';
  const card=ctx.createLinearGradient(0,0,0,height);
  card.addColorStop(0,'#192c3a');
  card.addColorStop(1,'#101c27');
  fillRound(ctx,1,1,width-2,height-2,23,card);

  fillRound(ctx,24,24,37,27,6,'#3e5c6b');
  ctx.fillStyle='#c4d9e6';
  ctx.fillRect(29,32,27,3);
  ctx.fillRect(29,42,10,3);
  drawBankText(ctx,'Rekening Gaji',74,48,285,740,31,'#e2edf4');
  ctx.textAlign='right';
  drawBankText(ctx,final?tracker.endLabel:tracker.startLabel,width-26,46,173,680,29,'#c1d0dc');
  ctx.textAlign='left';
  ctx.fillStyle='#405764';
  ctx.fillRect(24,66,width-48,1);

  const balanceLabel=final?'Sisa Saldo':current?'Saldo':'Gaji Masuk';
  drawBankText(ctx,balanceLabel,25,107,width-50,660,28,current?'#aec0ce':accent);
  if(impulse>0) fillRound(ctx,16,115,width-32,54,10,'rgba(235,104,122,'+(.13*impulse)+')');
  drawBankText(ctx,rupiah(balance),24,165,width-48,800,65,accent);

  if(final){
    fillRound(ctx,24,182,width-48,43,10,'#392b38');
    drawBankText(ctx,tracker.finalNote,34,213,width-68,690,30,'#ffd0d2');
  }
  for(const [index,item] of rows.entries()){
    const y=180+noteHeight+index*rowHeight;
    const appear=smoothChat((elapsed-item.at)/.18);
    ctx.save();
    ctx.globalAlpha*=.68+.32*appear;
    ctx.translate(0,4*(1-appear));
    ctx.fillStyle='#334957';
    ctx.fillRect(24,y,width-48,1);
    const debit=rupiah(-item.amount);
    ctx.textAlign='right';
    drawBankText(ctx,debit,width-24,y+32,200,700,30,'#ffa0a8');
    const labelWidth=width-66-ctx.measureText(debit).width;
    ctx.textAlign='left';
    drawBankText(ctx,item.label,24,y+32,labelWidth,580,30,'#e4edf3');
    ctx.restore();
  }
  ctx.restore();
}

export function compose(ctx, stageCanvas, shot, time, subtitles, camera, scene) {
  const {width:w,height:h}=ctx.canvas;
  const elapsed=shot?time-shot.start:0;
  const sadness=shot?.cameraEffect==='sad_spotlight'&&(!scene||scene==='warkop'||scene==='kos_bima')&&
    (!shot.scene||!scene||shot.scene===scene)&&time<shot.end
    ?smoothChat((elapsed-getCameraEffectStart(shot))/.26):0;
  if(camera==='cam_flashback_office') drawFlashback(ctx,stageCanvas,w,h);
  else if(sadness) drawSadSpotlight(ctx,stageCanvas,w,h,sadness);
  else ctx.drawImage(stageCanvas,0,0,w,h);
  if(shot?.overthinkingDim) drawOverthinkingDim(ctx,shot.overthinkingDim,elapsed,w,h);
  if(shot?.salaryNotice) drawSalaryNotice(ctx,shot.salaryNotice,elapsed,w,h);
  if(shot?.bankTracker) drawBankTracker(ctx,shot.bankTracker,elapsed,w,h);
  if(shot?.phoneChat) drawPhoneChat(ctx,shot.phoneChat,elapsed,w,h,scene==='trotoar_malam');
  if(!subtitles||!shot?.text.trim()) return;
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
  const kosOpening=scene==='kos_bima'&&shot.speaker==='bima'&&
    (shot.bodyGesture==='eager_lean'||shot.bodyGesture==='bed_pickup_phone');
  const captionY=shot.camera==='cam_wide'?.767:kosOpening?.710:.735;
  ctx.save();
  ctx.translate(w*(safe.left+safe.right)/2,h*captionY);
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

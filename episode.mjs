import { controls, expressions, sampleCues, visemes } from './face-rig.mjs';

export const cast = {
  arif: { name:'Arif', color:'#ffbd79', file:'01-arif.glb', x:-.64, z:.035, yaw:.31, resting:'Lelah' },
  damar: { name:'Damar', color:'#ff976e', file:'03-damar.glb', x:0, z:-.18, yaw:.015, resting:'Skeptis' },
  bima: { name:'Bima', color:'#a8d8ff', file:'02-bima.glb', x:.66, z:.035, yaw:-.31, resting:'Netral' },
};
export const sceneNames = {warkop:'Warkop', trotoar:'Trotoar', minimarket:'Minimarket', lobby_kantor:'Lobby Kantor', pantai:'Pantai Senja', trotoar_malam:'Trotoar Ramai (Malam)', kos_bima:'Kamar Kos Bima'};

export const getShotScene = (episode,shot) => shot?.scene ?? episode?.scene ?? 'warkop';

export const cameraScenes = {cam_minimarket_wide:'minimarket', cam_flashback_office:'lobby_kantor', cam_pantai_back:'pantai'};
export const cameras = ['cam_arif','cam_bima','cam_damar','cam_wide',...Object.keys(cameraScenes)];
export const presets = {
  ...expressions,
  Sarkas: { smile:.47, squint:.42, browUp:.46, lookRight:.17 },
  KetawaGetir: { smile:.91, squint:.57, browUp:.28 },
  KetawaSinis: { smile:1.0, squint:.85, jawOpen:.52, browUp:.25 },
  Devastated: { frown:.92, browUp:.72, squint:.45, lookDown:.55 },
};
export const motions = ['still','tired_shake','eager_nod','sarcastic_tilt','deadpan_turn'];
export const gestures = ['idle','tired_explain','sarcastic_quotes','deadpan_chill','eager_lean','shock_freeze','laugh_chuckle','small_chuckle','phone_parno','stop_facepalm','sad_slump','bed_pickup_phone'];
export const sfxNames = ['none','whoosh','vine_boom','record_scratch','ding','pop_accent','question_boing','outro_chime','laugh_chuckle','chakszzz','soft_chuckle','wa_ting','sad_chord','cash_drain'];
export const cameraEffects = ['none','slow_push','punch_zoom','micro_shake','pull_back','establishing_zoom','pantai_reveal','sad_spotlight'];
const transitionDefaults = {pull_back:1.28, establishing_zoom:3.4, pantai_reveal:4};
export const PANTAI_REVEAL_HOLD = 1.8;
export const PHONE_CHAT_DURATION = 3.8;

export function getCameraEffectStart(shot) {
  if (shot.effectAt !== undefined) return shot.effectAt;
  return shot.cameraEffect === 'punch_zoom' ? (shot.end-shot.start)*.64 : 0;
}

export function getCameraTransitionDuration(shot) {
  const fallback = transitionDefaults[shot.cameraEffect] ?? transitionDefaults.pull_back;
  return shot.transitionDuration ?? Math.min(fallback,shot.end-shot.start-getCameraEffectStart(shot));
}

export const getSfxStart = shot => shot.sfxAt ?? getCameraEffectStart(shot);

export const getSadReactionStart = shot => shot.bankTracker?.finalAt ?? (shot.end-shot.start)*.615;

export const clamp = (n, a=0, b=1) => Math.max(a,Math.min(b,n));

function validateBankTracker(tracker,duration,check) {
  const label=(value,length)=>typeof value==='string'&&value.trim()&&value.length<=length&&!/[\r\n]/.test(value);
  check(tracker&&typeof tracker==='object'&&!Array.isArray(tracker)&&
    Number.isSafeInteger(tracker.initialBalance)&&tracker.initialBalance>0,
    'bankTracker perlu initialBalance dalam rupiah bulat.');
  if(tracker.transactions===undefined){
    check(label(tracker.startLabel,16)&&tracker.finalAt===undefined&&tracker.endLabel===undefined&&tracker.finalNote===undefined,
      'Saldo awal bankTracker perlu startLabel. Untuk menampilkan saldo akhir, tambahkan transactions.');
    return;
  }
  check(label(tracker.startLabel,16)&&label(tracker.endLabel,16)&&label(tracker.finalNote,60),
    'bankTracker perlu startLabel, endLabel, dan finalNote singkat.');
  check(Number.isFinite(tracker.finalAt)&&tracker.finalAt>0&&tracker.finalAt<duration&&
    Array.isArray(tracker.transactions)&&tracker.transactions.length>0,
    'bankTracker perlu transaksi dan waktu finalAt di dalam shot.');
  let previous=0;
  let remaining=tracker.initialBalance;
  for(const transaction of tracker.transactions){
    check(transaction&&label(transaction.label,46)&&Number.isSafeInteger(transaction.amount)&&transaction.amount>0&&
      Number.isFinite(transaction.at)&&transaction.at>previous&&transaction.at<=tracker.finalAt,
      'Transaksi bankTracker perlu label, jumlah rupiah positif, dan waktu at berurutan sebelum atau saat finalAt.');
    remaining-=transaction.amount;
    check(Number.isSafeInteger(remaining),'Saldo bankTracker terlalu besar untuk dihitung secara tepat.');
    previous=transaction.at;
  }
}

export function validateEpisode(input) {
  const invalid = reason => { throw new Error(reason); };
  if (!input || typeof input !== 'object' || typeof input.title !== 'string' || !input.title.trim()) {
    invalid('Episode harus punya title.');
  }
  if (input.scene!==undefined && (typeof input.scene!=='string' || !Object.hasOwn(sceneNames,input.scene))) {
    invalid('Scene harus salah satu dari '+Object.keys(sceneNames).join(', ')+'.');
  }
  if(input.wardrobe!==undefined&&input.wardrobe!=='casual_friday') invalid('Wardrobe harus casual_friday.');
  if (!Number.isFinite(input.duration) || input.duration <= 0 || input.duration > 600) {
    invalid('Duration harus lebih dari 0 dan maksimal 600 detik.');
  }
  if (input.fadeOut!==undefined && (!Number.isFinite(input.fadeOut) || input.fadeOut<0 || input.fadeOut>input.duration)) {
    invalid('fadeOut harus berada dalam durasi episode.');
  }
  if (!Array.isArray(input.shots) || !input.shots.length) invalid('Episode harus punya minimal satu shot.');
  const ids = new Set();
  let prevEnd = 0;
  for (const [index, s] of input.shots.entries()) {
    const check = (ok, reason) => { if (!ok) invalid('Shot '+(index+1)+' · '+reason); };
    check(s && typeof s.id === 'string' && s.id.trim() && !ids.has(s.id), 'id harus unik dan berisi teks.');
    ids.add(s.id);
    check(Number.isFinite(s.start) && Number.isFinite(s.end) && s.start >= prevEnd && s.end > s.start && s.end <= input.duration,
      'timestamp harus urut, tanpa tumpang tindih, dan berada dalam durasi episode.');
    if (s.cameraEffect==='pull_back') {
      check(index>0 && prevEnd===s.start, 'pull_back perlu shot sebelumnya yang langsung bersambung.');
    }
    prevEnd = s.end;
    check(Object.hasOwn(cast,s.speaker) && cameras.includes(s.camera), 'speaker atau camera tidak dikenal.');
    check(s.scene===undefined||(typeof s.scene==='string'&&Object.hasOwn(sceneNames,s.scene)), 'Scene shot tidak dikenal.');
    const scene=getShotScene(input,s);
    check(scene!=='kos_bima'||(s.speaker==='bima'&&['cam_bima','cam_wide'].includes(s.camera)),
      'Kamar Kos Bima memakai pembicara Bima dan cam_bima atau cam_wide.');
    check(Object.hasOwn(presets,s.expression) && motions.includes(s.headMotion), 'expression atau headMotion tidak dikenal.');
    check(typeof s.text === 'string' && s.text.length <= 1800, 'text harus berupa string (maksimal 1800 karakter).');
    check(s.bodyGesture === undefined || gestures.includes(s.bodyGesture), 'bodyGesture tidak dikenal.');
    check(s.bodyGesture!=='bed_pickup_phone'||scene==='kos_bima', 'bed_pickup_phone perlu Kamar Kos Bima.');
    check(s.cameraEffect === undefined || cameraEffects.includes(s.cameraEffect), 'cameraEffect tidak dikenal.');
    const cameraScene=cameraScenes[s.camera];
    check(!cameraScene||scene===cameraScene,s.camera+' perlu scene '+cameraScene+'.');
    check(s.cameraEffect!=='establishing_zoom'||scene==='minimarket',
      'establishing_zoom perlu scene minimarket.');
    check(s.cameraEffect!=='pantai_reveal'||(scene==='pantai'&&!cameraScene),
      'pantai_reveal perlu scene pantai dan kamera tujuan biasa.');
    check(s.cameraEffect!=='sad_spotlight'||(scene==='warkop'&&s.camera==='cam_arif'&&s.speaker==='arif')||
      (scene==='kos_bima'&&s.camera==='cam_bima'&&s.speaker==='bima'),
      'sad_spotlight tersedia untuk Arif di Warkop dan Bima di kamar kos, dengan kamera masing-masing.');
    check(s.sfx === undefined || sfxNames.includes(s.sfx), 'sfx tidak dikenal.');
    check(s.bgmMute === undefined || typeof s.bgmMute==='boolean', 'bgmMute harus true atau false.');
    for (const field of ['effectAt','sfxAt']) {
      if (s[field] !== undefined) {
        check(Number.isFinite(s[field]) && s[field] >= 0 && s[field] < s.end-s.start,
          field+' harus berada dalam durasi shot.');
      }
    }
    if (s.transitionDuration!==undefined) {
      check(Object.hasOwn(transitionDefaults,s.cameraEffect) && Number.isFinite(s.transitionDuration) &&
        s.transitionDuration>0 && s.transitionDuration<=s.end-s.start-getCameraEffectStart(s),
        'transitionDuration perlu pull_back, establishing_zoom, atau pantai_reveal dan harus positif serta muat setelah effectAt.');
    }
    if (s.cameraEffect==='pantai_reveal') {
      check(getCameraTransitionDuration(s)>PANTAI_REVEAL_HOLD,
        'pantai_reveal harus lebih panjang dari fase pembuka 1,8 detik.');
    }
    if (s.sfxCues!==undefined) {
      check(Array.isArray(s.sfxCues) && s.sfxCues.every(cue=>cue && cue.name!=='none' &&
        sfxNames.includes(cue.name) && Number.isFinite(cue.at) && cue.at>=0 && cue.at<s.end-s.start),
        'sfxCues perlu nama SFX dan waktu at di dalam shot.');
    }
    if (s.phoneChat!==undefined) {
      const chat=s.phoneChat;
      check(chat && typeof chat==='object' && !Array.isArray(chat), 'phoneChat harus berupa objek.');
      const duration=chat.duration===undefined?PHONE_CHAT_DURATION:chat.duration;
      check(Number.isFinite(chat.showAt) && chat.showAt>=0 && Number.isFinite(duration) && duration>0 &&
        chat.showAt+duration<=s.end-s.start, 'phoneChat harus mulai dan selesai dalam shot.');
      check(Array.isArray(chat.messages) && chat.messages.length>=1 && chat.messages.length<=3,
        'phoneChat harus berisi satu sampai tiga pesan.');
      let prior=-1;
      for(const entry of chat.messages) {
        check(entry && (entry.history===undefined || typeof entry.history==='boolean'),
          'history pada pesan phoneChat harus true atau false.');
        const history=entry.history===true;
        check(Number.isFinite(entry.at) && (history ? entry.at===0 && prior<0 : entry.at>prior) &&
          entry.at>=0 && entry.at<duration &&
          typeof entry.text==='string' && entry.text.trim().length>0 && entry.text.length<=96 && !/[\r\n]/.test(entry.text),
          'Pesan phoneChat perlu waktu relatif yang urut dan teks maksimal 96 karakter. Riwayat harus di awal dengan at bernilai 0.');
        check(entry.time===undefined || (typeof entry.time==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.time)),
          'Waktu pesan phoneChat harus memakai format 24 jam HH:MM.');
        check(entry.attachment===undefined || (typeof entry.attachment==='string' && entry.attachment.trim().length>0 &&
          entry.attachment.length<=64 && !/[\r\n]/.test(entry.attachment)),
          'Nama lampiran phoneChat harus berisi teks maksimal 64 karakter.');
        if(!history) prior=entry.at;
      }
      if(chat.typing!==undefined){
        const typing=chat.typing;
        check(typing && Number.isFinite(typing.at) && typing.at>=0 && Number.isFinite(typing.duration) &&
          typing.duration>0 && typing.at+typing.duration<=duration,
          'Indikator mengetik phoneChat harus mulai dan selesai saat kartu chat tampil.');
      }
    }
    if(s.bankTracker!==undefined) validateBankTracker(s.bankTracker,s.end-s.start,check);
    if(s.salaryNotice!==undefined){
      const notice=s.salaryNotice;
      check(notice&&Number.isFinite(notice.showAt)&&notice.showAt>=0&&Number.isFinite(notice.hideAt)&&
        notice.hideAt>notice.showAt&&notice.hideAt<=s.end-s.start&&Number.isSafeInteger(notice.amount)&&notice.amount>0&&
        typeof notice.label==='string'&&notice.label.trim()&&notice.label.length<=40&&!/[\r\n]/.test(notice.label),
        'salaryNotice perlu jumlah rupiah positif, label pendek, serta showAt dan hideAt di dalam shot.');
    }
    if(s.hiddenCast!==undefined){
      check(Array.isArray(s.hiddenCast)&&s.hiddenCast.every(id=>typeof id==='string'&&Object.hasOwn(cast,id))&&
        new Set(s.hiddenCast).size===s.hiddenCast.length, 'hiddenCast perlu daftar karakter unik.');
    }
    if(s.entrance!==undefined){
      const entrance=s.entrance;
      check(scene==='warkop'&&entrance?.actor==='bima'&&Number.isFinite(entrance.at)&&entrance.at>=0&&
        Number.isFinite(entrance.duration)&&entrance.duration>0&&entrance.at+entrance.duration<=s.end-s.start,
        'entrance perlu Bima di Warkop dengan at dan duration yang muat di dalam shot.');
    }
    if(s.overthinkingDim!==undefined){
      const dim=s.overthinkingDim;
      check(dim && Number.isFinite(dim.at) && dim.at>=0 && Number.isFinite(dim.duration) &&
        dim.duration>0 && dim.at+dim.duration<=s.end-s.start,
        'overthinkingDim harus mulai dan selesai dalam shot.');
    }
    if(s.walkStop!==undefined){
      const stop=s.walkStop;
      check(stop && Number.isFinite(stop.at) && stop.at>=0 && stop.at<s.end-s.start &&
        Number.isFinite(stop.hold) && stop.hold>0 && s.start+stop.at+stop.hold<=input.duration,
        'walkStop harus mulai dalam shot dan selesai sebelum episode berakhir.');
    }
    if (s.reactionGestures !== undefined) {
      check(s.reactionGestures && typeof s.reactionGestures === 'object' && !Array.isArray(s.reactionGestures)
        && Object.entries(s.reactionGestures).every(([key,value]) => Object.hasOwn(cast,key) && gestures.includes(value)),
        'reactionGestures harus memetakan nama karakter ke bodyGesture.');
    }
    if (s.wordTimings !== undefined) {
      const count=s.text.trim()?s.text.trim().split(/\s+/).length:0;
      check(Array.isArray(s.wordTimings) && s.wordTimings.length===count &&
        s.wordTimings.every((time,i,starts)=>Number.isFinite(time) && time>=0 &&
          time<s.end-s.start && (i===0 || time>starts[i-1])),
        'wordTimings harus berisi satu waktu mulai berurutan per kata, relatif terhadap awal shot.');
    }
    if (s.wordEnds !== undefined) {
      check(Array.isArray(s.wordEnds) && s.wordTimings?.length === s.wordEnds.length &&
        s.wordEnds.every((end,i)=>Number.isFinite(end) && end>s.wordTimings[i] &&
          end<=(s.wordTimings[i+1] ?? s.end-s.start)),
        'wordEnds harus berisi waktu akhir setiap kata, sebelum kata berikutnya atau akhir shot.');
    }

    if (s.reactions !== undefined) {
      check(s.reactions && typeof s.reactions === 'object' && !Array.isArray(s.reactions)
        && Object.entries(s.reactions).every(([key,value]) => Object.hasOwn(cast,key) && Object.hasOwn(presets,value)),
        'reactions harus memetakan nama karakter ke preset.');
    }
    if (s.voiceFile !== undefined) {
      check(typeof s.voiceFile==='string' && /^vo\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:mp3|wav)$/.test(s.voiceFile),
        'voiceFile harus mengarah ke file MP3 atau WAV lokal di folder vo/.');
    }
    if (s.audioOffset !== undefined) {
      check(Number.isFinite(s.audioOffset) && s.audioOffset >= 0, 'audioOffset harus bernilai nol atau lebih.');
    }
    if (s.cues !== undefined) {
      check(Array.isArray(s.cues), 'cues harus berupa daftar.');
      let previous = -1;
      for (const cue of s.cues) {
        check(cue && Number.isFinite(cue.time) && cue.time >= 0 && cue.time > previous && cue.time <= s.end-s.start
          && cue.weights && typeof cue.weights === 'object' && !Array.isArray(cue.weights)
          && Object.entries(cue.weights).every(([k,v]) => controls.includes(k) && Number.isFinite(v) && v >= 0 && v <= 1),
          'setiap cue butuh waktu relatif yang urut dan bobot kontrol 0–1.');
        previous = cue.time;
      }
    }
  }
  return input;
}

export function shotAt(episode, t) {
  return episode.shots.find(shot => t >= shot.start && t < shot.end) ?? null;
}

const vowels = {
  a:{mouth_A:.95,jawOpen:.64},
  o:{mouth_O:.95,jawOpen:.61},
  e:{mouth_E:.95,jawOpen:.49},
  i:{mouth_I:.95,jawOpen:.28},
  u:{mouth_U:.95,jawOpen:.33},
};
const mouthClosed = {mouth_MBP:.98,jawOpen:0};
const consonants = {
  m:mouthClosed,b:mouthClosed,p:mouthClosed,
  f:{mouth_I:.30,mouth_MBP:.49,jawOpen:.07},
  v:{mouth_I:.30,mouth_MBP:.49,jawOpen:.07},
  s:{mouth_I:.39,jawOpen:.10},
  z:{mouth_I:.39,jawOpen:.10},
  c:{mouth_I:.39,jawOpen:.10},
};
const pauseBeats = {'…':2.75,'...':2.75,'.':1.55,'?':1.65,'!':1.65,',':.95,'—':.85,':':.85,';':1};
const textCache = new WeakMap();

function speechTrack(shot) {
  if (textCache.has(shot)) return textCache.get(shot);
  const units=[];
  const add=(beats,weights,hold=false,pause=false)=>units.push({beats,weights,hold,pause});
  const chunks=shot.text.toLowerCase().matchAll(/([aiueo])\1+|\.{2,}|[a-z….,?!—:;]|\s+/g);
  for(const [token] of chunks){
    const char=token[0];
    if(vowels[char]){
      const elongated=token.length>1;
      const weights=elongated?{...vowels[char],jawOpen:Math.min(char==='u'||char==='i'?.35:.65,vowels[char].jawOpen+.025)}:vowels[char];
      add(elongated?1.64+Math.min(3.2,(token.length-1)*.69):1,weights,elongated);
    }else if(consonants[char]) {
      add('mbp'.includes(char)?.30:.37,consonants[char]);
    }else if(pauseBeats[token]||token.startsWith('.')){
      add(pauseBeats[token]??pauseBeats['...'],mouthClosed,true,true);
    }else if(/^\s/.test(char)&&!units.at(-1)?.pause) {
      add(.19,{mouth_MBP:.35},false,true);
    }
  }
  const duration=shot.end-shot.start;
  const dialogueStart=shot.bodyGesture==='bed_pickup_phone'?shot.wordTimings?.[0]??0:0;
  const lead=Math.max(dialogueStart,Math.min(.075,duration*.08));
  const tail=Math.min(.10,duration*.10,(duration-lead)*.5);
  const total=units.reduce((sum,unit)=>sum+unit.beats,0);
  const secondPerBeat=(duration-lead-tail)/(total||1);
  let cursor=lead;
  for(const unit of units){
    unit.start=cursor;
    cursor+=unit.beats*secondPerBeat;
    unit.end=cursor;
  }
  textCache.set(shot,units);
  return units;
}

export function textFace(shot, elapsed) {
  if(shot.cues?.length) return sampleCues(shot.cues,elapsed);
  if(!shot.text.trim()) return {};
  const unit=speechTrack(shot).find(item=>elapsed>=item.start&&elapsed<item.end);
  if(!unit||unit.pause&&unit.hold) return mouthClosed;
  const progress=(elapsed-unit.start)/(unit.end-unit.start);
  const envelope=unit.hold?Math.min(clamp(progress/.10),clamp((1-progress)/.13)):Math.sin(Math.PI*progress)**.30;
  return Object.fromEntries(Object.entries(unit.weights).map(([key,weight])=>[key,weight*envelope]));
}

// Dialogue intervals for ducking when the timeline only has text.
export function textSpeechSpans(shot) {
  if(!shot.text.trim()) return [];
  if(shot.cues?.length) return [[.05,Math.max(.05,shot.end-shot.start-.1)]];
  return speechTrack(shot).filter(unit=>!unit.pause).map(unit=>[unit.start,unit.end]);
}

export function withoutArticulation(preset) {
  const weights={...presets[preset]};
  for (const key of ['jawOpen',...visemes]) delete weights[key];
  return weights;
}

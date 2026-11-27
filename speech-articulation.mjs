import { clamp } from './episode.mjs';

const vowels={
  a:{mouth_A:.94,jawOpen:.58},
  i:{mouth_I:.94,jawOpen:.22},
  u:{mouth_U:.94,jawOpen:.27},
  e:{mouth_E:.93,jawOpen:.42},
  o:{mouth_O:.94,jawOpen:.54},
};
const closed={mouth_MBP:.98,jawOpen:0};
const teeth={mouth_I:.31,mouth_MBP:.56,jawOpen:.04};
const narrow={mouth_I:.46,jawOpen:.08};
const neutral={mouth_E:.14,jawOpen:.14};
const spellings={
  flag:'fleg',review:'rivyu',kpi:'kapei',cut:'kat',budget:'bajet',
  headcount:'hedkaunt',freeze:'friiz',resign:'rizain',handover:'hendover',
  standby:'stendbai',weekend:'wiken',overtime:'overtaim',invite:'invait',
  google:'gugel',meet:'miit',hrd:'haerde',chat:'cet','chat-nya':'cetnya','di-chat':'dicet',
};
const cachedTracks=new WeakMap();
const smooth=x=>{const p=clamp(x);return p*p*(3-2*p);};

function articulationForWord(word){
  const letters=word.toLowerCase().replace(/[^a-z-]/g,'');
  const spoken=Object.hasOwn(spellings,letters)?spellings[letters]:letters;
  const sounds=[];
  for(const [part] of spoken.matchAll(/([aiueo])\1+|ng|ny|sy|kh|([a-z])\2*|-/g)){
    const vowel=vowels[part[0]];
    if(vowel){
      sounds.push({beats:1.6+Math.min(4,part.length-1),weights:vowel});
    }else if('mbp'.includes(part[0])){
      sounds.push({beats:.72,weights:closed});
    }else if(/^[fv]/.test(part)){
      sounds.push({beats:.62,weights:teeth});
    }else if(/^[szcj]/.test(part)){
      sounds.push({beats:.56,weights:narrow});
    }else{
      sounds.push({beats:part==='h'?.24:.43,weights:part==='-'?closed:neutral});
    }
  }
  return sounds;
}

function pronunciationTrack(shot){
  if(cachedTracks.has(shot)) return cachedTracks.get(shot);
  const track=[];
  let cursor=0;
  for(const [i,word] of shot.text.trim().split(/\s+/).entries()){
    const start=shot.wordTimings[i], end=shot.wordEnds[i];
    if(start>cursor) track.push({start:cursor,end:start,weights:closed});
    const sounds=articulationForWord(word);
    const beats=sounds.reduce((total,sound)=>total+sound.beats,0);
    // Give bilabial closures time to read at 30 fps, even inside a short word.
    const stops=sounds.filter(sound=>sound.weights===closed).length;
    const hold=Math.min(.028,(end-start)*.42/Math.max(1,stops));
    const timePerBeat=(end-start-hold*stops)/beats;
    cursor=start;
    for(const [j,sound] of sounds.entries()){
      const next=j===sounds.length-1?end:cursor+sound.beats*timePerBeat+(sound.weights===closed?hold:0);
      track.push({start:cursor,end:next,weights:sound.weights});
      cursor=next;
    }
    if(!sounds.length){
      track.push({start,end,weights:closed});
      cursor=end;
    }
  }
  const duration=shot.end-shot.start;
  if(cursor<duration) track.push({start:cursor,end:duration,weights:closed});
  cachedTracks.set(shot,track);
  return track;
}

function crossfade(a,b,p){
  return Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(key=>[
    key,(a[key]??0)*(1-p)+(b[key]??0)*p,
  ]));
}

function transition(a,b){
  return Math.min(.017,(a.end-a.start)*.32,(b.end-b.start)*.32);
}

export function pronunciationFace(shot,elapsed,level){
  const track=pronunciationTrack(shot);
  const index=track.findIndex(unit=>elapsed>=unit.start&&elapsed<unit.end);
  if(index===-1) return closed;
  const unit=track[index], previous=track[index-1], next=track[index+1];
  let weights=unit.weights;
  if(previous){
    const blend=transition(previous,unit);
    if(elapsed<unit.start+blend) weights=crossfade(previous.weights,weights,smooth((elapsed-unit.start+blend)/(2*blend)));
  }
  if(next){
    const blend=transition(unit,next);
    if(elapsed>unit.end-blend) weights=crossfade(weights,next.weights,smooth((elapsed-unit.end+blend)/(2*blend)));
  }
  // The word track selects the mouth shape and the original VO controls its opening.
  const gate=smooth((level-.005)/.022);
  if(!gate) return closed;
  return {
    ...crossfade(closed,weights,gate),
    jawOpen:(weights.jawOpen??0)*gate*(.64+.36*clamp(level*8)),
  };
}

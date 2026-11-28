import { FPS, WIDTH, HEIGHT } from './compositor.mjs';
import { analyseRenderedAudio } from './audio.mjs';

const videoEncoding={codec:'avc',bitrate:8_000_000};
const audioEncoding={codec:'aac',bitrate:160_000};

export async function prepareMp4(){
  const media=await import('mediabunny');
  const videoOptions={width:WIDTH,height:HEIGHT,frameRate:FPS,bitrate:videoEncoding.bitrate};
  if(!await media.canEncodeVideo(videoEncoding.codec,videoOptions)) return null;
  const audioOptions={sampleRate:48000,numberOfChannels:1,bitrate:audioEncoding.bitrate};
  if(!await media.canEncodeAudio(audioEncoding.codec,audioOptions)){
    const {registerAacEncoder}=await import('./vendor/mediabunny/mediabunny-aac-encoder.min.mjs');
    registerAacEncoder();
  }
  return media;
}

function mp4Output(media){
  return new media.Output({
    format:new media.Mp4OutputFormat({fastStart:'in-memory'}),
    target:new media.BufferTarget(),
  });
}

function mp4File(output){
  return new Blob([output.target.buffer],{type:'video/mp4'});
}

const handBack=()=>new Promise(resolve=>setTimeout(resolve,0));

export async function exportFixed({media,mix,canvas,episode,draw,progress,signal}){
  const {mix:pcm,voice:voicePCM}=await mix();
  signal.throwIfAborted();
  const voice=analyseRenderedAudio(voicePCM);
  const output=mp4Output(media);
  const video=new media.CanvasSource(canvas,videoEncoding);
  const audio=new media.AudioBufferSource(audioEncoding);
  output.addVideoTrack(video,{frameRate:FPS});
  output.addAudioTrack(audio);
  const cancel=()=>{void output.cancel().catch(()=>{});};
  signal.addEventListener('abort',cancel,{once:true});
  try{
    await output.start();
    // Feed audio while drawing video so that neither track waits for the other.
    let audioError;
    const audioDone=audio.add(pcm).catch(error=>{audioError=error;});
    const frames=Math.ceil(episode.duration*FPS);
    for(let i=0;i<frames;i++){
      signal.throwIfAborted();
      if(audioError) throw audioError;
      const time=i/FPS;
      draw(time,voice);
      await video.add(time,1/FPS);
      progress(i+1,frames);
      if(i%2===0) await handBack();
    }
    await audioDone;
    if(audioError) throw audioError;
    await output.finalize();
    signal.throwIfAborted();
    return mp4File(output);
  }finally{
    signal.removeEventListener('abort',cancel);
    if(output.state!=='finalized') await output.cancel().catch(()=>{});
  }
}

export async function convertRecordingToMp4(media,blob,{progress,signal}){
  signal.throwIfAborted();
  const input=new media.Input({
    formats:[media.WEBM,media.MP4],
    source:new media.BlobSource(blob),
  });
  try{
    const output=mp4Output(media);
    const conversion=await media.Conversion.init({
      input,output,tracks:'primary',
      video:{...videoEncoding,keyFrameInterval:2,frameRate:FPS},
      audio:{...audioEncoding,sampleRate:48000},
      showWarnings:false,
    });
    if(!conversion.isValid||conversion.utilizedTracks.length!==2){
      await conversion.cancel();
      throw new Error('Rekaman tidak memiliki trek gambar dan audio yang bisa dikonversi.');
    }
    conversion.onProgress=progress;
    const cancel=()=>{void conversion.cancel().catch(()=>{});};
    signal.addEventListener('abort',cancel,{once:true});
    try{
      if(signal.aborted) await conversion.cancel();
      signal.throwIfAborted();
      await conversion.execute();
      signal.throwIfAborted();
      return mp4File(output);
    }finally{
      signal.removeEventListener('abort',cancel);
    }
  }finally{
    input.dispose();
  }
}

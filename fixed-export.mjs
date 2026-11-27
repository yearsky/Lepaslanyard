import { ArrayBufferTarget, Muxer } from './vendor/webm-muxer/webm-muxer.mjs';
import { FPS, WIDTH, HEIGHT } from './compositor.mjs';
import { analyseRenderedAudio } from './audio.mjs';

const audioConfig={codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:128000};
const videoOptions=[
  {codec:'vp09.00.40.08',mux:'V_VP9'},
  {codec:'vp8',mux:'V_VP8'},
];

export async function fixedConfiguration(){
  if(typeof VideoEncoder!=='function'||typeof AudioEncoder!=='function') return null;
  const audio=await AudioEncoder.isConfigSupported(audioConfig);
  if(!audio.supported) return null;
  for(const {codec,mux} of videoOptions){
    const video=await VideoEncoder.isConfigSupported({
      codec,width:WIDTH,height:HEIGHT,bitrate:8_000_000,framerate:FPS,latencyMode:'quality',
    });
    if(video.supported) return {video:video.config,audio:audio.config,mux};
  }
  return null;
}

const handBack=()=>new Promise(resolve=>setTimeout(resolve,0));

export async function exportFixed({configuration,mix,canvas,episode,draw,progress,cancelled}){
  const target=new ArrayBufferTarget();
  const mux=new Muxer({
    target,
    video:{codec:configuration.mux,width:WIDTH,height:HEIGHT,frameRate:FPS},
    audio:{codec:'A_OPUS',sampleRate:48000,numberOfChannels:1},
  });
  let failure;
  const error=err=>{failure=err;};
  function check(){
    if(failure) throw failure;
    if(cancelled()) throw new DOMException('Rekaman dibatalkan.','AbortError');
  }
  const {mix:pcm,voice:voicePCM}=await mix();
  check();
  const voice=analyseRenderedAudio(voicePCM);
  const video=new VideoEncoder({output:(chunk,meta)=>mux.addVideoChunk(chunk,meta),error});
  const audio=new AudioEncoder({output:(chunk,meta)=>mux.addAudioChunk(chunk,meta),error});
  try{
    video.configure(configuration.video);
    audio.configure(configuration.audio);
    const samples=pcm.getChannelData(0);
    const count=Math.ceil(episode.duration*FPS);
    let offset=0;
    function encodeAudioUntil(time){
      const end=Math.min(samples.length,Math.ceil(time*pcm.sampleRate));
      while(offset<end){
        const frames=Math.min(960,samples.length-offset);
        const data=new AudioData({format:'f32-planar',sampleRate:pcm.sampleRate,
          numberOfChannels:1,numberOfFrames:frames,timestamp:Math.round(offset*1e6/pcm.sampleRate),
          data:samples.subarray(offset,offset+frames)});
        try{audio.encode(data);}finally{data.close();}
        offset+=frames;
      }
    }
    for(let i=0;i<count;i++){
      check();
      const time=i/FPS;
      encodeAudioUntil(time+1/FPS);
      draw(time,voice);
      const pts=Math.round(i*1e6/FPS);
      const frame=new VideoFrame(canvas,{timestamp:pts,duration:Math.round((i+1)*1e6/FPS)-pts});
      try{video.encode(frame,{keyFrame:i%(FPS*2)===0});}finally{frame.close();}
      progress(i+1,count);
      while(video.encodeQueueSize>5||audio.encodeQueueSize>20){await handBack();check();}
      if(i%2===0) await handBack();
    }
    encodeAudioUntil(episode.duration);
    await Promise.all([video.flush(),audio.flush()]);
    check();
    mux.finalize();
    return new Blob([target.buffer],{type:'video/webm'});
  }finally{
    if(video.state!=='closed') video.close();
    if(audio.state!=='closed') audio.close();
  }
}

import type mpegts from 'mpegts.js';
import {cancelMediaFrame,mediaView,requestMediaFrame,type MediaView} from './media-surface';
import {PlaybackTrace,type PlayerMode} from './camera-playback-trace';
import {playFailure,systemPlaybackFailure,type PlaybackFailure} from './playback-error';
import {REPLAY_FORWARD_BYTES} from './camera-replay-buffer';
let engine:typeof mpegts|undefined;
let loading:Promise<typeof mpegts>|undefined;
/** One shared, retryable feature load; does not create a transport or decoder. */
export function loadVideoEngine():Promise<typeof mpegts>{
 return loading??=import('mpegts.js').then(module=>engine=module.default).catch(error=>{loading=undefined;throw error;});
}
export function nativeVideoSupported():boolean{return !!engine?.isSupported();}

export interface NativeVideoPlayer {
 readonly canPresent:boolean;
 readonly awaitingFirstFrame:boolean;
 setPresentationHidden(hidden:boolean):void;
 resumeAfterMove():void;
 feed(data:ArrayBuffer,keyframe?:boolean):void;
 play():Promise<void>;
 pause():void;
 destroy():void;
}
/** Shared inert MPEG-TS IPC loader for the detail viewer and monitor tiles. */
function systemVideoPlayer(video:HTMLVideoElement,attach:(feed:(buffer:ArrayBuffer)=>void)=>()=>void,error:(type:string,detail:string)=>void,live=true):mpegts.Player {
 const mpegts=engine;if(!mpegts)throw Error('视频组件尚未加载，请重试。');
 class IpcLoader implements mpegts.BaseLoader {
  _status=0;_needStash=false;readonly type='xiaomi-native-session';get status(){return this._status}get needStashBuffer(){return false}
  onContentLengthKnown!:(length:number)=>void;onURLRedirect!:(url:string)=>void;onDataArrival!:(data:ArrayBuffer,start:number,length?:number)=>void;onError!:(type:mpegts.LoaderErrors,error:mpegts.LoaderErrorMessage)=>void;onComplete!:(from:number,to:number)=>void;
  private offset=0;private detach?:()=>void;
  isWorking(){return this._status===2}
  open(){this._status=2;this.detach=attach(buffer=>{if(this._status!==2)return;const start=this.offset;this.offset+=buffer.byteLength;this.onDataArrival(buffer,start,this.offset);});}
  abort(){this._status=4;this.detach?.();this.detach=undefined;}
  destroy(){this.abort();}
 }
 mpegts.LoggingControl.applyConfig({enableAll:false,enableDebug:false,enableInfo:false,enableWarn:false,enableError:false});
 const player=mpegts.createPlayer({type:'mpegts',isLive:live,hasAudio:false,hasVideo:true,url:'native-session'},{customLoader:IpcLoader,enableWorker:false,enableStashBuffer:false,lazyLoad:false,liveBufferLatencyChasing:live,liveBufferLatencyMaxLatency:2,liveBufferLatencyMinRemain:.5,autoCleanupSourceBuffer:true,autoCleanupMaxBackwardDuration:live?30:8,autoCleanupMinBackwardDuration:live?15:4});
 player.on(mpegts.Events.ERROR,error);player.attachMediaElement(video);if(live)keepLiveDurationOpen(player);player.load();return player;
}
/** A live MSE element must not report ended at the newest buffered frame. */
function keepLiveDurationOpen(player:mpegts.Player):void {
 const engine=(player as unknown as {_player_engine?:{_mse_controller?:{_mediaSource?:MediaSource}}})._player_engine;
 const mediaSource=engine?._mse_controller?._mediaSource;
 if(!mediaSource)return;
 const apply=(buffer:SourceBuffer)=>{
  if(mediaSource.readyState!=='open'||buffer.updating)return false;
  if(mediaSource.duration===Infinity)return true;
  try{mediaSource.duration=Infinity;}
  catch{
   try{mediaSource.duration=1e9;}catch{return false;}
  }
  return true;
 };
 const watch=()=>{
  const buffers=mediaSource.sourceBuffers;
  for(let i=0;i<buffers.length;i++){
   const buffer=buffers[i],update=()=>{if(apply(buffer))buffer.removeEventListener('updateend',update);};
   buffer.addEventListener('updateend',update);
   update();
  }
 };
 if(mediaSource.readyState==='open')watch();
 else mediaSource.addEventListener('sourceopen',watch,{once:true});
}

export const SYSTEM_FIRST_FRAME_MS=12000;
const LIVE_GOP_LIMIT=4*1024*1024;

export class LiveGop {
 private packets:ArrayBuffer[]=[];
 private size=0;
 private gap=true;
 private initial=true;
 constructor(private limit=LIVE_GOP_LIMIT){}
 push(data:ArrayBuffer,keyframe?:boolean):void{
  if(keyframe===true){this.clear();this.gap=false;}
  else if(keyframe===undefined&&this.initial)this.gap=false;
  this.initial=false;
  if(this.gap)return;
  if(this.size+data.byteLength>this.limit){this.gap=true;return;}
  this.packets.push(data);this.size+=data.byteLength;
 }
 pending():{packets:readonly ArrayBuffer[];needsKeyframe:boolean}{
  return {packets:this.packets,needsKeyframe:this.gap||!this.packets.length};
 }
 take():{packets:readonly ArrayBuffer[];needsKeyframe:boolean}{
  const result=this.pending();
  this.clear();return result;
 }
 clear():void{this.packets=[];this.size=0;this.gap=true;this.initial=true;}
}

const owners=new WeakMap<HTMLVideoElement,()=>void>();
let generationSerial=0;

/** One system MSE player per lens; only consumes packets already delivered to this lens. */
export function nativeVideoPlayer(video:HTMLVideoElement,error:(kind:PlaybackFailure)=>void,live=true,reportFailure?:(decoder:PlayerMode,stage:string)=>void,trace=new PlaybackTrace()):NativeVideoPlayer{
 owners.get(video)?.();
 let system:mpegts.Player|undefined,push:((data:ArrayBuffer)=>void)|undefined;
 let mode:PlayerMode='system';
 const generation=++generationSerial;
 let playSerial=0;
 trace.enter(mode,generation);
 let closed=false,hidden=false,wantsPlayback=video.autoplay,presented=false,received=false;
 let resumeTimer:ReturnType<typeof setTimeout>|undefined,resumeAttempts=0;
 const stopResume=()=>{if(resumeTimer!==undefined){clearTimeout(resumeTimer);resumeTimer=undefined;}resumeAttempts=0;};
 let timer:ReturnType<typeof setTimeout>|undefined,frame:number|undefined;
 let needsKeyframe=false;
 let moveResumePending=false;
 const gop=new LiveGop();
 let replayCache:ArrayBuffer[]=[],replayBytes=0;
 const lifetime=new AbortController();
 const clearInput=()=>{gop.clear();replayCache=[];replayBytes=0;};
 const stopWatching=()=>{
  clearTimeout(timer);timer=undefined;
  if(frame!==undefined)cancelMediaFrame(video,frame);
  frame=undefined;
 };
 const arm=()=>{
  if(closed||hidden||presented||timer!==undefined||mode!=='system'||!received)return;
  const started=generation;
  timer=setTimeout(()=>{
   timer=undefined;
   if(closed||hidden||presented||mode!=='system'||generation!==started)return;
   fail('timeout');
  },SYSTEM_FIRST_FRAME_MS);
 };
 const watch=()=>{
  if(closed||hidden||presented||frame!==undefined||mode!=='system')return;
  const started=generation;
  frame=requestMediaFrame(video,(_now,metadata)=>{
   frame=undefined;
   if(closed||hidden||started!==generation||mode!=='system')return;
   if(metadata.width<=0||metadata.height<=0||metadata.presentedFrames<=0){watch();return;}
   presented=true;trace.rendered();clearInput();stopWatching();
  });
 };
 const cache=(data:ArrayBuffer,keyframe?:boolean)=>{
  if(live){gop.push(data,keyframe);return;}
  if(data.byteLength>REPLAY_FORWARD_BYTES)return;
  while(replayBytes+data.byteLength>REPLAY_FORWARD_BYTES&&replayCache.length)replayBytes-=replayCache.shift()!.byteLength;
  replayCache.push(data);replayBytes+=data.byteLength;
 };
 const feed=(data:ArrayBuffer,keyframe?:boolean)=>{
  if(closed||mode!=='system'||!data.byteLength)return;
  if(!presented)cache(data,keyframe);
  received=true;arm();
  if(push&&(!needsKeyframe||keyframe!==false)){
   needsKeyframe=false;push(data);
  }
 };
 const clearSystem=()=>{
  push=undefined;const player=system;system=undefined;
  if(player)for(const command of [()=>player.pause(),()=>player.unload(),()=>player.detachMediaElement(),()=>player.destroy()]){
   try{command();}catch{/* Failed MSE paths may already be detached. */}
  }
 };
 const fail=(kind:PlaybackFailure,stage:string=kind)=>{
  if(closed||mode==='failed')return;
  reportFailure?.('system',stage);
  mode='failed';trace.enter(mode,generation);stopWatching();clearInput();error(kind);
 };
 // A rejected play promise belongs to the view and play request that issued it.
 // A newer play request on the same element may already have rendered.
 const playCurrent=async(source:MediaView)=>{
  const startedIn=mode,startedGeneration=generation,request=++playSerial;
  const stale=()=>closed||startedIn!==mode||startedGeneration!==generation||
   request!==playSerial||source!==mediaView(video);
  try{await source.play();}
  catch(issue){
   const ignored=stale();
   trace.settled(startedIn,startedGeneration,true,ignored);
   if(ignored)return;
   const kind=playFailure(issue,source.error?.code);
   if(!kind||kind==='policy')throw issue;
   fail(kind);
   return;
  }
  trace.settled(startedIn,startedGeneration,false,stale());
 };
 const failed=()=>{
  if(closed||mode!=='system')return;
  const kind=systemPlaybackFailure(video.error?.code);
  if(kind)fail(kind);
 };
 const destroy=()=>{
  if(closed)return;
  closed=true;lifetime.abort();stopWatching();stopResume();video.removeEventListener('error',failed);
  clearSystem();clearInput();
  if(owners.get(video)===destroy)owners.delete(video);
 };
 owners.set(video,destroy);
 video.addEventListener('error',failed);
 try{
  if(!engine?.isSupported())fail('unsupported');
  else{
   system=systemVideoPlayer(video,next=>{
    if(closed||mode!=='system')return()=>{};
    // A synchronous demux failure can occur both on first attach and on a later packet.
    const deliver=(packet:ArrayBuffer)=>{
     try{next(packet);}catch{if(push===deliver)fail('format');}
    };
    push=deliver;
    // The IPC reader can already have delivered a complete batch before MSE
    // opens its loader. Feed its bounded startup cache in arrival order.
    if(received){
     const startup=live?gop.pending():{packets:replayCache,needsKeyframe:false};
     needsKeyframe=startup.needsKeyframe;
     for(const packet of startup.packets){
      if(push!==deliver||mode!=='system')break;
      deliver(packet);
     }
    }
    return()=>{if(push===deliver)push=undefined;};
   },(type,detail)=>{
    if(closed||mode!=='system')return;
    const kind=systemPlaybackFailure(video.error?.code);
    if(type===engine?.ErrorTypes.NETWORK_ERROR||kind==='network')fail('network');
    else if(detail===engine?.ErrorDetails.MEDIA_CODEC_UNSUPPORTED)fail('unsupported');
    else fail(kind&&kind!=='unsupported'?kind:'format');
   },live);
   if(mode!=='system')clearSystem();else watch();
  }
 }catch{fail('format');}
 // Calling play() on an ended element restarts it at zero. Live video that
 // reaches the buffered edge must wait or rejoin the newest buffered frame.
 const leaveEnded=():void=>{
  if(!live||mode!=='system'||!video.ended)return;
  const view=mediaView(video),ranges=view.buffered;
  if(!ranges.length)return;
  const end=ranges.end(ranges.length-1);
  if(end>0)video.currentTime=Math.max(0,end-.05);
 };
 const play=async()=>{
  wantsPlayback=true;
  if(closed||mode!=='system')return;
  leaveEnded();
  await playCurrent(mediaView(video));
 };
 const resumeAfterMove=()=>{
  if(moveResumePending||closed||mode!=='system'||!wantsPlayback)return;
  moveResumePending=true;
  // A legacy DOM move can pause the media asynchronously. Wait until the moved
  // element is attached again and check the same player's current play intent.
  requestAnimationFrame(()=>{
   moveResumePending=false;
   if(!closed&&mode==='system'&&wantsPlayback&&!hidden&&video.isConnected&&video.paused)void play().catch(()=>{});
  });
 };
 const setPresentationHidden=(value:boolean)=>{
  if(hidden===value)return;
  hidden=value;
  if(hidden){stopWatching();stopResume();}else{watch();arm();}
 };
 const pause=()=>{if(!closed){wantsPlayback=false;stopResume();++playSerial;mediaView(video).pause();}};
 // WebKit pauses a live element on its own when the audio session changes, for
 // example while talk capture or sound output starts. Restore the requested
 // playing state with a bounded retry while the session finishes switching.
 const scheduleResume=(delay:number)=>{
  if(closed||hidden||!wantsPlayback||resumeAttempts>=20||resumeTimer!==undefined||mode!=='system')return;
  resumeTimer=setTimeout(()=>{
   resumeTimer=undefined;
   if(closed||hidden||!wantsPlayback||mode!=='system')return;
   if(document.visibilityState!=='visible'||!video.isConnected)return;
   if(!video.paused)return;
   resumeAttempts++;
   leaveEnded();
   void playCurrent(mediaView(video)).then(()=>{
    if(closed||hidden||!wantsPlayback)return;
    if(video.paused)scheduleResume(250);
   }).catch(()=>{
    if(closed||hidden||!wantsPlayback)return;
    if(video.paused)scheduleResume(250);
   });
  },delay);
 };
 const resumeInterrupted=()=>{
  if(closed||hidden||!wantsPlayback||mode!=='system')return;
  if(document.visibilityState!=='visible'||!video.isConnected)return;
  if(video.paused){resumeAttempts=0;scheduleResume(0);}
 };
 video.addEventListener('pause',resumeInterrupted,{signal:lifetime.signal});
 return {get canPresent(){return !closed&&mode==='system';},get awaitingFirstFrame(){return !presented&&mode!=='failed';},setPresentationHidden,resumeAfterMove,feed,play,pause,destroy};
}

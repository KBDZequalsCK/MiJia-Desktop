import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {LiveGop,loadVideoEngine,nativeVideoPlayer,nativeVideoSupported,SYSTEM_FIRST_FRAME_MS} from './native-video';
import {CameraLensRecovery} from './camera-lens-recovery';
import {PlaybackTrace} from './camera-playback-trace';

const mock=vi.hoisted(()=>({
 frames:new Map<number,{video:HTMLVideoElement;callback:VideoFrameRequestCallback}>(),
 presenters:0,isSupported:vi.fn(()=>true),createSystem:vi.fn(),
 players:[] as {on:ReturnType<typeof vi.fn>;attachMediaElement:ReturnType<typeof vi.fn>;load:ReturnType<typeof vi.fn>;pause:ReturnType<typeof vi.fn>;unload:ReturnType<typeof vi.fn>;detachMediaElement:ReturnType<typeof vi.fn>;destroy:ReturnType<typeof vi.fn>;errorHandler?:((type:string,detail:string)=>void)}[],
}));
vi.mock('mpegts.js',()=>({default:{
 isSupported:mock.isSupported,LoggingControl:{applyConfig:()=>{}},
 createPlayer:mock.createSystem,Events:{ERROR:'error'},
 ErrorTypes:{NETWORK_ERROR:'NetworkError',MEDIA_ERROR:'MediaError',OTHER_ERROR:'OtherError'},
 ErrorDetails:{MEDIA_CODEC_UNSUPPORTED:'CodecUnsupported',MEDIA_MSE_ERROR:'MediaMSEError',MEDIA_FORMAT_ERROR:'FormatError'},
}}));
vi.mock('./media-surface',()=>({
 mediaView:(video:HTMLVideoElement)=>video,
 requestMediaFrame:(video:HTMLVideoElement,callback:VideoFrameRequestCallback)=>{
  const id=++mock.presenters;mock.frames.set(id,{video,callback});return id;
 },
 cancelMediaFrame:(_video:HTMLVideoElement,id:number)=>mock.frames.delete(id),
}));

function systemMock(){
 const player={on:vi.fn(),attachMediaElement:vi.fn(),load:vi.fn(),pause:vi.fn(),unload:vi.fn(),detachMediaElement:vi.fn(),destroy:vi.fn()} as (typeof mock.players)[number];
 player.on.mockImplementation((event:string,handler:(type:string,detail:string)=>void)=>{if(event==='error')player.errorHandler=handler;});
 return player;
}
function video():HTMLVideoElement{
 return Object.assign(new EventTarget(),{
  autoplay:true,paused:false,playbackRate:1,ended:false,isConnected:true,currentTime:0,
  buffered:{length:0,start:()=>0,end:()=>0},
  removeAttribute:()=>{},load:vi.fn(),play:vi.fn(async()=>{}),pause:vi.fn(),
 }) as unknown as HTMLVideoElement;
}
function presentFor(target:HTMLVideoElement){
 for(const [id,entry]of [...mock.frames]){
  if(entry.video!==target)continue;
  mock.frames.delete(id);entry.callback(0,{width:640,height:360,presentedFrames:1} as VideoFrameCallbackMetadata);
 }
}
function presentAll(){
 for(const target of new Set([...mock.frames.values()].map(entry=>entry.video)))presentFor(target);
}
const frame=(byte:number)=>Uint8Array.of(byte).buffer;
const tasks=async()=>{await vi.dynamicImportSettled();await Promise.resolve();};
function pendingPlay(){
 let reject!:(issue:unknown)=>void;
 const promise=new Promise<void>((_,fail)=>{reject=fail;});
 return {promise,reject};
}

beforeEach(async()=>{
 vi.useFakeTimers();mock.frames.clear();mock.players.length=0;
 mock.isSupported.mockReset().mockReturnValue(true);
 mock.createSystem.mockReset().mockImplementation(()=>{const player=systemMock();mock.players.push(player);return player;});
 await loadVideoEngine();
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

describe('system live video player',()=>{
 it('uses system MSE with the 30/15s live and 8/4s playback cleanup windows',()=>{
  const liveSource=video(),playSource=video();
  const live=nativeVideoPlayer(liveSource,vi.fn(),true),replay=nativeVideoPlayer(playSource,vi.fn(),false);
  try{
   expect(mock.createSystem).toHaveBeenCalledTimes(2);
   expect(mock.createSystem.mock.calls[0][0]).toMatchObject({type:'mpegts',isLive:true,hasAudio:false,hasVideo:true});
   expect(mock.createSystem.mock.calls[0][1]).toMatchObject({autoCleanupMaxBackwardDuration:30,autoCleanupMinBackwardDuration:15});
   expect(mock.createSystem.mock.calls[1][0]).toMatchObject({type:'mpegts',isLive:false,hasAudio:false});
   expect(mock.createSystem.mock.calls[1][1]).toMatchObject({autoCleanupMaxBackwardDuration:8,autoCleanupMinBackwardDuration:4});
  }finally{live.destroy();replay.destroy();}
 });
 it('reports unsupported when MSE is unavailable and does not require rVFC when supported',()=>{
  mock.isSupported.mockReturnValue(false);
  const unsupportedError=vi.fn(),source=video();
  const failed=nativeVideoPlayer(source,unsupportedError);
  expect(unsupportedError).toHaveBeenCalledExactlyOnceWith('unsupported');
  expect(failed.canPresent).toBe(false);
  expect(mock.createSystem).not.toHaveBeenCalled();
  failed.destroy();

  mock.isSupported.mockReturnValue(true);
  delete (source as {requestVideoFrameCallback?:unknown}).requestVideoFrameCallback;
  const supported=nativeVideoPlayer(source,vi.fn());
  expect(nativeVideoSupported()).toBe(true);
  expect(mock.createSystem).toHaveBeenCalledOnce();
  expect(supported.canPresent).toBe(true);
  supported.destroy();
 });
 it('closes the previous player on the same video and ignores its late play rejection',async()=>{
  const source=video(),pending=pendingPlay(),error=vi.fn(),trace=new PlaybackTrace();
  source.play=vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(undefined);
  const first=nativeVideoPlayer(source,error,true,undefined,trace),playing=first.play();
  const second=nativeVideoPlayer(source,error);
  try{
   await second.play();pending.reject(new DOMException('old','NotSupportedError'));await playing;await tasks();
   expect(first.canPresent).toBe(false);
   expect(second.canPresent).toBe(true);
   expect(error).not.toHaveBeenCalled();
   expect(trace.snapshot()?.last_ignored_play).toMatchObject({started_in:'system',returned_in:'system',rejected:true,ignored:true});
  }finally{first.destroy();second.destroy();}
 });
 it('preserves current autoplay rejection and ignores an older request on the same view',async()=>{
  const source=video(),pending=pendingPlay(),error=vi.fn(),trace=new PlaybackTrace();
  const policy=new DOMException('policy','NotAllowedError');
  source.play=vi.fn().mockReturnValueOnce(pending.promise).mockRejectedValueOnce(policy);
  const player=nativeVideoPlayer(source,error,true,undefined,trace);
  try{
   const old=player.play();await expect(player.play()).rejects.toBe(policy);
   pending.reject(new DOMException('stale','NotSupportedError'));await old;await tasks();
   expect(error).not.toHaveBeenCalled();
   expect(trace.snapshot()?.last_ignored_play).toMatchObject({rejected:true,ignored:true});
   expect(player.canPresent).toBe(true);
  }finally{player.destroy();}
 });
 it('maps non-policy play rejections directly to playback failure kinds',async()=>{
  const unsupportedSource=video(),unsupportedError=vi.fn(),unsupportedReport=vi.fn();
  unsupportedSource.play=vi.fn().mockRejectedValue(new DOMException('unsupported codec','NotSupportedError'));
  const unsupported=nativeVideoPlayer(unsupportedSource,unsupportedError,true,unsupportedReport);
  try{
   await expect(unsupported.play()).resolves.toBeUndefined();
   expect(unsupportedError).toHaveBeenCalledExactlyOnceWith('unsupported');
   expect(unsupportedReport).toHaveBeenCalledExactlyOnceWith('system','unsupported');
   expect(unsupported.canPresent).toBe(false);
  }finally{unsupported.destroy();}

  const decodeSource=video(),decodeError=vi.fn(),decodeReport=vi.fn();
  Object.defineProperty(decodeSource,'error',{value:{code:3},configurable:true});
  decodeSource.play=vi.fn().mockRejectedValue(new Error('decode failed'));
  const decode=nativeVideoPlayer(decodeSource,decodeError,true,decodeReport);
  try{
   await expect(decode.play()).resolves.toBeUndefined();
   expect(decodeError).toHaveBeenCalledExactlyOnceWith('decode');
   expect(decodeReport).toHaveBeenCalledExactlyOnceWith('system','decode');
   expect(decode.canPresent).toBe(false);
  }finally{decode.destroy();}
 });
 it.each([true,false])('delivers startup packets to a late-opening loader in arrival order (live=%s)',late=>{
  type Loader={onDataArrival:(data:ArrayBuffer,start:number,length?:number)=>void;open():void};
  const loaders:Loader[]=[];
  mock.createSystem.mockImplementation((_src,config)=>{loaders.push(new config.customLoader());const p=systemMock();mock.players.push(p);return p;});
  const error=vi.fn(),player=nativeVideoPlayer(video(),error,late);
  try{
   player.feed(frame(1),true);player.feed(frame(2),false);
   const arrival=vi.fn();loaders[0].onDataArrival=arrival;loaders[0].open();
   player.feed(frame(3),false);
   expect(arrival.mock.calls.map(([data])=>data)).toEqual([frame(1),frame(2),frame(3)]);
   expect(error).not.toHaveBeenCalled();
   expect(player.canPresent).toBe(true);
  }finally{player.destroy();}
 });
 it('feeds each lens its own startup packets when the system loader opens late',()=>{
  type FixtureLoader={onDataArrival:(value:ArrayBuffer)=>void;open():void};
  const loaders:FixtureLoader[]=[];
  const mainFeed=vi.fn(),fixedFeed=vi.fn();
  mock.createSystem.mockImplementation((_source,config)=>{loaders.push(new config.customLoader());return systemMock();});
  const main=nativeVideoPlayer(video(),vi.fn()),fixed=nativeVideoPlayer(video(),vi.fn());
  try{
   main.feed(frame(1),true);main.feed(frame(2),false);
   fixed.feed(frame(3),true);fixed.feed(frame(4),false);
   loaders[1].onDataArrival=fixedFeed;loaders[1].open();
   fixed.feed(frame(5),false);
   expect(mainFeed).not.toHaveBeenCalled();
   loaders[0].onDataArrival=mainFeed;loaders[0].open();
   main.feed(frame(6),false);
   expect(mainFeed.mock.calls.map(([bytes])=>bytes)).toEqual([frame(1),frame(2),frame(6)]);
   expect(fixedFeed.mock.calls.map(([bytes])=>bytes)).toEqual([frame(3),frame(4),frame(5)]);
  }finally{main.destroy();fixed.destroy();}
 });
 it('gives two simultaneous system players independent live packet streams',()=>{
  type FixtureLoader={onDataArrival:(value:ArrayBuffer)=>void;open():void};
  const loaders:FixtureLoader[]=[];
  const mainFeed=vi.fn(),fixedFeed=vi.fn();
  mock.createSystem.mockImplementation((_source,config)=>{loaders.push(new config.customLoader());return systemMock();});
  const main=nativeVideoPlayer(video(),vi.fn()),fixed=nativeVideoPlayer(video(),vi.fn());
  try{
   loaders[0].onDataArrival=mainFeed;loaders[1].onDataArrival=fixedFeed;
   loaders[0].open();loaders[1].open();
   main.feed(frame(7),true);fixed.feed(frame(8),true);
   expect(mainFeed.mock.calls.map(([bytes])=>bytes)).toEqual([frame(7)]);
   expect(fixedFeed.mock.calls.map(([bytes])=>bytes)).toEqual([frame(8)]);
  }finally{main.destroy();fixed.destroy();}
 });
 it('fails with format on synchronous demux failure and outer setup failure',()=>{
  for(const late of [false,true]){
   const error=vi.fn(),report=vi.fn();
   let loader!:{onDataArrival:()=>void;open():void};
   mock.createSystem.mockImplementationOnce((_src,config)=>{loader=new config.customLoader();return systemMock();});
   const player=nativeVideoPlayer(video(),error,true,report);
   loader.onDataArrival=()=>{throw new Error('bad demux');};
   if(!late)loader.open();
   player.feed(frame(1),true);
   if(late)loader.open();
   expect(error).toHaveBeenCalledExactlyOnceWith('format');
   expect(report).toHaveBeenCalledExactlyOnceWith('system','format');
   expect(player.canPresent).toBe(false);
   player.feed(frame(2),true);
   expect(error).toHaveBeenCalledOnce();
   player.destroy();
  }
  mock.createSystem.mockImplementationOnce(()=>{throw new Error('create failed');});
  const outerError=vi.fn(),outerPlayer=nativeVideoPlayer(video(),outerError);
  expect(outerError).toHaveBeenCalledExactlyOnceWith('format');
  outerPlayer.destroy();
 });
 it('fails with timeout once when loadeddata never produces a presented frame',async()=>{
  const source=video(),error=vi.fn(),report=vi.fn(),trace=new PlaybackTrace();
  const player=nativeVideoPlayer(source,error,true,report,trace);
  try{
   player.feed(frame(1),true);source.dispatchEvent(new Event('loadeddata'));
   await vi.advanceTimersByTimeAsync(SYSTEM_FIRST_FRAME_MS-1);
   expect(error).not.toHaveBeenCalled();
   await vi.advanceTimersByTimeAsync(1);
   expect(error).toHaveBeenCalledExactlyOnceWith('timeout');
   expect(report).toHaveBeenCalledExactlyOnceWith('system','timeout');
   expect(trace.snapshot()).toMatchObject({mode:'failed',frame_presented:false});
   expect(player.awaitingFirstFrame).toBe(false);
   presentAll();await vi.advanceTimersByTimeAsync(SYSTEM_FIRST_FRAME_MS*2);
   expect(error).toHaveBeenCalledOnce();
  }finally{player.destroy();}
 });
 it('cancels the startup timer on a presented frame and records trace.rendered',async()=>{
  const source=video(),error=vi.fn(),trace=new PlaybackTrace();
  const player=nativeVideoPlayer(source,error,true,undefined,trace);
  try{
   player.feed(frame(1),true);presentFor(source);
   expect(trace.snapshot()).toMatchObject({mode:'system',frame_presented:true});
   expect(player.awaitingFirstFrame).toBe(false);
   await vi.advanceTimersByTimeAsync(SYSTEM_FIRST_FRAME_MS*3);
   expect(error).not.toHaveBeenCalled();
   expect(player.canPresent).toBe(true);
  }finally{player.destroy();}
 });
 it('stops the startup clock while hidden and restarts a full deadline on foreground',async()=>{
  const error=vi.fn(),player=nativeVideoPlayer(video(),error);
  try{
   player.setPresentationHidden(true);player.feed(frame(1),true);
   await vi.advanceTimersByTimeAsync(SYSTEM_FIRST_FRAME_MS*2);
   expect(error).not.toHaveBeenCalled();
   player.setPresentationHidden(false);
   await vi.advanceTimersByTimeAsync(SYSTEM_FIRST_FRAME_MS-1);
   expect(error).not.toHaveBeenCalled();
   await vi.advanceTimersByTimeAsync(1);
   expect(error).toHaveBeenCalledExactlyOnceWith('timeout');
  }finally{player.destroy();}
 });
 it('pauses an already-armed startup clock on hide and resumes it cleanly',async()=>{
  const error=vi.fn(),player=nativeVideoPlayer(video(),error);
  try{
   player.feed(frame(1),true);await vi.advanceTimersByTimeAsync(8000);
   player.setPresentationHidden(true);await vi.advanceTimersByTimeAsync(30000);
   expect(error).not.toHaveBeenCalled();
   player.setPresentationHidden(false);
   await vi.advanceTimersByTimeAsync(SYSTEM_FIRST_FRAME_MS);
   expect(error).toHaveBeenCalledExactlyOnceWith('timeout');
  }finally{player.destroy();}
 });
 it.each([[2,'network'],[3,'decode'],[4,'unsupported']] as const)('maps MediaError code %s to %s directly',(code,expected)=>{
  const source=video(),error=vi.fn();
  const player=nativeVideoPlayer(source,error);
  try{
   Object.defineProperty(source,'error',{value:{code},configurable:true});
   source.dispatchEvent(new Event('error'));
   expect(error).toHaveBeenCalledExactlyOnceWith(expected);
   expect(mock.createSystem).toHaveBeenCalledOnce();
   expect(player.canPresent).toBe(false);
  }finally{player.destroy();}
 });
 it('maps mpegts errors to network, unsupported and format without software fallback',()=>{
  const cases:[string,string,string][]=[
   ['NetworkError','NetworkTimeout','network'],
   ['MediaError','CodecUnsupported','unsupported'],
   ['MediaError','MediaMSEError','format'],
   ['OtherError','FormatError','format'],
  ];
  for(const [type,detail,expected]of cases){
   const error=vi.fn(),player=nativeVideoPlayer(video(),error);
   mock.players.at(-1)!.errorHandler!(type,detail);
   expect(error).toHaveBeenCalledExactlyOnceWith(expected);
   expect(player.canPresent).toBe(false);
   player.destroy();
  }
 });
 it('keeps primary and secondary lens failures independent',async()=>{
  const primary=video(),secondary=video(),mainError=vi.fn(),fixedError=vi.fn();
  const main=nativeVideoPlayer(primary,mainError),fixed=nativeVideoPlayer(secondary,fixedError);
  try{
   main.feed(frame(1),true);fixed.feed(frame(2),true);
   presentFor(primary);
   await vi.advanceTimersByTimeAsync(SYSTEM_FIRST_FRAME_MS);
   expect(mainError).not.toHaveBeenCalled();
   expect(fixedError).toHaveBeenCalledExactlyOnceWith('timeout');
   expect(main.canPresent).toBe(true);
   expect(fixed.canPresent).toBe(false);
   main.feed(frame(3),false);presentFor(primary);
   expect(mainError).not.toHaveBeenCalled();
   expect(fixedError).toHaveBeenCalledOnce();
  }finally{main.destroy();fixed.destroy();}
 });
 it('resumes a browser-paused system video after a move and respects a later manual pause',async()=>{
  const play=vi.fn().mockResolvedValue(undefined);
  const source=Object.assign(video(),{isConnected:true,paused:true,play});
  let afterMove:FrameRequestCallback|undefined;
  vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{afterMove=callback;return 1;});
  const player=nativeVideoPlayer(source,vi.fn());
  try{
   player.resumeAfterMove();afterMove?.(0);await tasks();
   expect(play).toHaveBeenCalledOnce();
   player.resumeAfterMove();player.pause();afterMove?.(0);await tasks();
   expect(play).toHaveBeenCalledOnce();
  }finally{player.destroy();vi.unstubAllGlobals();}
 });
 it('shares one bounded recovery path for browser pause interruptions and stops on cleanup',async()=>{
  vi.stubGlobal('document',{visibilityState:'visible'});
  const play=vi.fn().mockResolvedValue(undefined),source=Object.assign(video(),{isConnected:true,play});
  Object.defineProperty(source,'paused',{value:true,writable:true,configurable:true});
  const player=nativeVideoPlayer(source,vi.fn());
  try{
   source.dispatchEvent(new Event('pause'));source.dispatchEvent(new Event('pause'));
   await vi.advanceTimersByTimeAsync(0);expect(play).toHaveBeenCalledOnce();
   await vi.advanceTimersByTimeAsync(250);expect(play).toHaveBeenCalledTimes(2);
   (source as {paused:boolean}).paused=false;
   await vi.advanceTimersByTimeAsync(1000);expect(play).toHaveBeenCalledTimes(2);

   (source as {paused:boolean}).paused=true;
   player.pause();source.dispatchEvent(new Event('pause'));
   await vi.advanceTimersByTimeAsync(5000);expect(play).toHaveBeenCalledTimes(2);
   player.destroy();source.dispatchEvent(new Event('pause'));
   await vi.advanceTimersByTimeAsync(5000);expect(play).toHaveBeenCalledTimes(2);
  }finally{player.destroy();}
 });
 it('caps audio-session pause retries instead of polling forever',async()=>{
  vi.stubGlobal('document',{visibilityState:'visible'});
  const play=vi.fn().mockResolvedValue(undefined),source=Object.assign(video(),{isConnected:true,play});
  Object.defineProperty(source,'paused',{value:true,writable:true,configurable:true});
  const player=nativeVideoPlayer(source,vi.fn());
  try{
   source.dispatchEvent(new Event('pause'));
   await vi.advanceTimersByTimeAsync(250*40+10);
   expect(play).toHaveBeenCalledTimes(20);
   await vi.advanceTimersByTimeAsync(10_000);
   expect(play).toHaveBeenCalledTimes(20);
  }finally{player.destroy();}
 });
});

describe('live lens recovery budget',()=>{
 it('waits for a keyframe and uses only one repair until the cycle is renewed',()=>{
  const lens=new CameraLensRecovery();
  lens.interrupted(true);
  expect(lens.accept(false)).toBe(false);
  expect(lens.accept(undefined)).toBe(false);
  expect(lens.accept(true)).toBe(true);
  expect(lens.accept(false)).toBe(true);
  lens.interrupted(true);
  expect(lens.accept(true)).toBe(false);
  lens.interrupted(true);
  expect(lens.accept(true)).toBe(false);
  lens.newCycle();lens.interrupted(true);
  expect(lens.accept(true)).toBe(true);
 });
 it('keeps failure budgets independent per lens and resets them on newCycle',()=>{
  const primary=new CameraLensRecovery(),secondary=new CameraLensRecovery();
  primary.interrupted(false);secondary.interrupted(true);
  expect(primary.locked).toBe(true);
  expect(primary.accept(true)).toBe(false);
  expect(secondary.locked).toBe(false);
  expect(secondary.accept(true)).toBe(true);
  expect(secondary.accept(true)).toBe(true);
  secondary.interrupted(true);
  expect(secondary.accept(true)).toBe(false);
  secondary.newCycle();
  expect(secondary.locked).toBe(false);
  secondary.interrupted(true);
  expect(secondary.accept(true)).toBe(true);
  primary.newCycle();
  primary.interrupted(true);
  expect(primary.accept(true)).toBe(true);
 });
});

describe('bounded live GOP',()=>{
 it('keeps only the contiguous prefix for the newest keyframe',()=>{
  const gop=new LiveGop(3);
  gop.push(frame(1),true);gop.push(frame(2),false);gop.push(new ArrayBuffer(4),false);
  gop.push(frame(3),false);
  expect(gop.take()).toEqual({packets:[frame(1),frame(2)],needsKeyframe:true});
  gop.push(new ArrayBuffer(4),true);gop.push(frame(4),false);
  expect(gop.take()).toEqual({packets:[],needsKeyframe:true});
  gop.push(frame(5),true);gop.push(frame(6),false);
  expect(gop.take()).toEqual({packets:[frame(5),frame(6)],needsKeyframe:false});
 });
});

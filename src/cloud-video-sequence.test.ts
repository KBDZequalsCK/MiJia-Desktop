import {afterEach,describe,it,expect,vi} from 'vitest';
import {CloudVideoSequence} from './cloud-video-sequence';
import {mediaView} from './media-surface';
class Video extends EventTarget{
 src='';currentTime=0;playbackRate=1;muted=true;paused=true;ended=false;error?:{code:number};
 reject?:string;
 load(){this.currentTime=0;this.ended=false;this.error=undefined;this.paused=true;if(this.src)queueMicrotask(()=>this.dispatchEvent(new Event('loadedmetadata')));}
 async play(){if(this.reject)throw new DOMException('raw browser message',this.reject);this.paused=false;}
 pause(){this.paused=true;}
 removeAttribute(){this.src='';}
}
const data=new TextEncoder().encode('\0\0\0\u0018ftypisom\0\0\0\0isom').buffer;
const clip=(...parts:number[])=>({parts,read:vi.fn(async(_i:number,_preload:boolean)=>data),close:vi.fn()});
const tick=()=>new Promise(r=>setTimeout(r,0));
afterEach(()=>vi.useRealTimers());

describe('cloud video native timeline and failure boundaries',()=>{
 it('resets the decoder at a boundary and preserves the total seek timeline, speed and sound',async()=>{
  const v=new Video(),s=new CloudVideoSequence(v as unknown as HTMLVideoElement);v.playbackRate=2;v.muted=false;
  const source=clip(3,6);await s.load(source,true);const first=v.src;v.currentTime=2;expect(s.currentTime).toBe(2);expect(s.duration).toBe(9);
  expect(source.read.mock.calls).toEqual([[0,false],[1,true]]);
  v.currentTime=3;v.ended=true;v.dispatchEvent(new Event('ended'));await tick();expect(v.src).not.toBe(first);expect(v.playbackRate).toBe(2);expect(v.muted).toBe(false);expect(v.paused).toBe(false);expect(s.ended).toBe(false);
  expect(source.read).toHaveBeenCalledTimes(2);
  v.currentTime=1;expect(s.currentTime).toBe(4);s.seek(1);await tick();expect(v.src).not.toBe(first);expect(s.currentTime).toBe(1);
  expect(source.read.mock.calls.slice(2)).toEqual([[0,false],[1,true]]);s.dispose();expect(s.active).toBe(false);expect(source.close).toHaveBeenCalledOnce();
 });
 it('keeps the current cloud part when a late end event arrives after a pause or source change',async()=>{
  const v=new Video(),s=new CloudVideoSequence(v as unknown as HTMLVideoElement);
  await s.load(clip(3,6),true);const first=v.src;
  s.pause();v.ended=true;v.dispatchEvent(new Event('ended'));await tick();
  expect(v.src).toBe(first);expect(v.paused).toBe(true);
  await s.play();const second=v.src;
  expect(second).not.toBe(first);expect(s.currentTime).toBe(3);
  v.dispatchEvent(new Event('ended'));await tick();
  expect(v.src).toBe(second);expect(v.paused).toBe(false);
  s.dispose();
 });
 it('cancels stale loads without disposing the newer event',async()=>{
  const v=new Video(),s=new CloudVideoSequence(v as unknown as HTMLVideoElement);
  const stale=clip(2),current=clip(5);
  let release!:(bytes:ArrayBuffer)=>void;
  stale.read.mockImplementationOnce(()=>new Promise(resolve=>{release=resolve;}));
  const first=s.load(stale).catch(e=>e.name);await tick();
  await s.load(current);release(data);expect(await first).toBe('AbortError');
  expect(stale.close).toHaveBeenCalledOnce();expect(current.close).not.toHaveBeenCalled();expect(s.active).toBe(true);expect(s.duration).toBe(5);s.dispose();
 });
 it('rejects with direct unsupported MediaFailure when play rejects with NotSupportedError',async()=>{
  const v=new Video(),node=v as unknown as HTMLVideoElement,s=new CloudVideoSequence(node),source=clip(8);
  v.reject='NotSupportedError';v.playbackRate=2;v.muted=false;
  await expect(s.load(source,true)).rejects.toMatchObject({kind:'unsupported',message:'当前视频播放组件不可用，请重试。'});
  expect(v.playbackRate).toBe(2);expect(v.muted).toBe(false);expect(v.src).toBe('');expect(s.active).toBe(false);
  expect(source.read).toHaveBeenCalledOnce();expect(source.close).toHaveBeenCalledOnce();
 });
 it('rejects with direct timeout MediaFailure and reuses downloaded bytes without software retry',async()=>{
  vi.useFakeTimers();
  const v=new Video(),node=v as unknown as HTMLVideoElement,s=new CloudVideoSequence(node),source=clip(8);
  vi.spyOn(v,'play').mockReturnValueOnce(new Promise<void>(()=>{}));
  try{
   const playback=s.load(source,true),assertion=expect(playback).rejects.toMatchObject({kind:'timeout',message:'视频加载超时，请重试。'});
   await vi.advanceTimersByTimeAsync(15001);
   await assertion;
   expect(source.read).toHaveBeenCalledOnce();expect(source.close).toHaveBeenCalledOnce();expect(s.active).toBe(false);
  }finally{s.dispose();}
 });
 it('reports decode and network MediaFailure messages on post-startup video errors once',async()=>{
  const v=new Video(),error=vi.fn(),s=new CloudVideoSequence(v as unknown as HTMLVideoElement,error);
  await s.load(clip(5),true);
  const src=v.src;
  v.error={code:3};v.dispatchEvent(new Event('error'));v.dispatchEvent(new Event('error'));
  expect(error).toHaveBeenCalledExactlyOnceWith('视频数据无法解码，请重试。');
  expect(v.src).toBe(src);expect(s.active).toBe(true);s.dispose();

  const v2=new Video(),error2=vi.fn(),s2=new CloudVideoSequence(v2 as unknown as HTMLVideoElement,error2);
  await s2.load(clip(5),true);v2.error={code:2};v2.dispatchEvent(new Event('error'));
  expect(error2).toHaveBeenCalledOnce();expect(error2.mock.calls[0][0]).toContain('视频连接中断');s2.dispose();
 });
 it('rejects with network failure message for network play errors without software retry',async()=>{
  const v=new Video(),node=v as unknown as HTMLVideoElement,s=new CloudVideoSequence(node,vi.fn()),source=clip(3);
  vi.spyOn(v,'play').mockImplementation(()=>{v.error={code:2};return Promise.reject(new DOMException('network','NotSupportedError'));});
  await expect(s.load(source,true)).rejects.toThrow('视频连接中断');
  expect(source.close).toHaveBeenCalledOnce();s.dispose();
 });
 it('does not report a failure for autoplay policy rejection',async()=>{
  const v=new Video(),error=vi.fn(),s=new CloudVideoSequence(v as unknown as HTMLVideoElement,error);
  v.reject='NotAllowedError';
  await expect(s.load(clip(3),true)).resolves.toBeUndefined();
  expect(v.paused).toBe(true);expect(s.active).toBe(true);expect(s.duration).toBe(3);
  expect(error).not.toHaveBeenCalled();s.dispose();
 });
 it('cancels a waiting native part when another cloud event replaces it',async()=>{
  const v=new Video(),node=v as unknown as HTMLVideoElement,s=new CloudVideoSequence(node);
  vi.spyOn(v,'play').mockReturnValueOnce(new Promise<void>(()=>{}));
  const firstSource=clip(8),secondSource=clip(2);
  const first=s.load(firstSource,true).catch(e=>(e as {name:string}).name);await tick();
  await s.load(secondSource,true);
  expect(await first).toBe('AbortError');
  expect(firstSource.close).toHaveBeenCalledOnce();expect(secondSource.close).not.toHaveBeenCalled();
  expect(mediaView(node)).toBe(v);expect(s.active).toBe(true);expect(s.duration).toBe(2);s.dispose();
 });
 it('pauses without an in-flight task on suspend and resumes an interrupted load with position and sound settings',async()=>{
  const v=new Video(),node=v as unknown as HTMLVideoElement,s=new CloudVideoSequence(node);
  await s.load(clip(10),true);
  s.suspend();
  expect(s.resourceSuspended).toBe(false);expect(v.paused).toBe(true);

  await s.load(clip(10),true);v.currentTime=3;v.muted=false;v.playbackRate=1.5;
  vi.spyOn(v,'play').mockReturnValueOnce(new Promise<void>(()=>{}));
  const interrupted=s.play().catch(e=>(e as {name:string}).name);await tick();
  s.suspend();
  expect(s.resourceSuspended).toBe(true);expect(s.currentTime).toBe(3);expect(v.src).toBe('');
  await s.resume();
  expect(await interrupted).toBe('AbortError');
  expect(s.resourceSuspended).toBe(false);expect(s.currentTime).toBeCloseTo(3,3);
  expect(v.playbackRate).toBe(1.5);expect(v.muted).toBe(false);expect(v.paused).toBe(false);
  s.dispose();
 });
});

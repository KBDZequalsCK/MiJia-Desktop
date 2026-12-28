import {afterEach,describe,it,expect,vi} from 'vitest';
import {mediaView,mediaSource,hasMediaFrame,requestMediaFrame,cancelMediaFrame} from './media-surface';

class Video extends EventTarget{
 readyState=0;videoWidth=0;videoHeight=0;currentTime=0;error:MediaError|null=null;
 callbacks=new Map<number,VideoFrameRequestCallback>();serial=0;cancelled:number[]=[];
 requestVideoFrameCallback(callback:VideoFrameRequestCallback){this.callbacks.set(++this.serial,callback);return this.serial;}
 cancelVideoFrameCallback(id:number){this.cancelled.push(id);this.callbacks.delete(id);}
}
class LegacyVideo extends EventTarget{
 readyState=0;videoWidth=0;videoHeight=0;currentTime=0;error:MediaError|null=null;
 active=new Set<EventListenerOrEventListenerObject>();
 override addEventListener(type:string,listener:EventListenerOrEventListenerObject|null,options?:boolean|AddEventListenerOptions){if(listener)this.active.add(listener);super.addEventListener(type,listener,options);}
 override removeEventListener(type:string,listener:EventListenerOrEventListenerObject|null,options?:boolean|EventListenerOptions){this.active.delete(listener!);super.removeEventListener(type,listener,options);}
}
afterEach(()=>{vi.useRealTimers();});

describe('native media surface',()=>{
 it('exposes the video element as view, canvas source and frame readiness',()=>{
  const v=new Video(),video=v as unknown as HTMLVideoElement;
  expect(mediaView(video)).toBe(video);
  expect(mediaSource(video)).toBe(video);
  expect(hasMediaFrame()).toBe(false);
  expect(hasMediaFrame(video)).toBe(false);
  v.readyState=2;v.videoWidth=640;v.videoHeight=360;
  expect(hasMediaFrame(video)).toBe(true);
  v.readyState=1;expect(hasMediaFrame(video)).toBe(false);
  v.readyState=2;v.videoWidth=0;expect(hasMediaFrame(video)).toBe(false);
  v.videoWidth=640;v.error={code:3} as MediaError;expect(hasMediaFrame(video)).toBe(false);
 });
 it('delivers native requestVideoFrameCallback once and cancels its native subscription after firing',()=>{
  const v=new Video(),video=v as unknown as HTMLVideoElement,callback=vi.fn();
  const id=requestMediaFrame(video,callback);
  const native=v.callbacks.get(1)!;
  native(12,{width:640,height:360,presentedFrames:1} as VideoFrameCallbackMetadata);
  expect(callback).toHaveBeenCalledOnce();
  expect(callback).toHaveBeenCalledWith(12,expect.objectContaining({width:640,presentedFrames:1}));
  expect(v.cancelled).toEqual([1]);
  native(13,{width:640,height:360,presentedFrames:2} as VideoFrameCallbackMetadata);
  expect(callback).toHaveBeenCalledOnce();
  cancelMediaFrame(video,id);
  expect(callback).toHaveBeenCalledOnce();
 });
 it('cancels a pending native requestVideoFrameCallback subscription',()=>{
  const v=new Video(),video=v as unknown as HTMLVideoElement,callback=vi.fn();
  const id=requestMediaFrame(video,callback);
  cancelMediaFrame(video,id);
  expect(v.callbacks.size).toBe(0);
  expect(v.cancelled).toEqual([1]);
  expect(callback).not.toHaveBeenCalled();
 });
 it('fallback delivers metadata once from loadeddata and cleans up listeners and interval',()=>{
  vi.useFakeTimers();
  const v=new LegacyVideo(),video=v as unknown as HTMLVideoElement,callback=vi.fn();
  requestMediaFrame(video,callback);
  v.readyState=2;v.videoWidth=1280;v.videoHeight=720;v.currentTime=4.5;
  v.dispatchEvent(new Event('loadeddata'));
  expect(callback).toHaveBeenCalledOnce();
  expect(callback).toHaveBeenCalledWith(expect.any(Number),expect.objectContaining({width:1280,height:720,presentedFrames:1,mediaTime:4.5}));
  expect(v.active.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  v.dispatchEvent(new Event('canplay'));
  v.dispatchEvent(new Event('timeupdate'));
  vi.advanceTimersByTime(1000);
  expect(callback).toHaveBeenCalledOnce();
 });
 it('fallback interval wakes a request once ready and cancel prevents later delivery',()=>{
  vi.useFakeTimers();
  const a=new LegacyVideo(),b=new LegacyVideo(),cbA=vi.fn(),cbB=vi.fn();
  requestMediaFrame(a as unknown as HTMLVideoElement,cbA);
  const idB=requestMediaFrame(b as unknown as HTMLVideoElement,cbB);
  vi.advanceTimersByTime(100);
  expect(cbA).not.toHaveBeenCalled();
  a.readyState=2;a.videoWidth=640;a.videoHeight=360;
  vi.advanceTimersByTime(100);
  expect(cbA).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1000);
  expect(cbA).toHaveBeenCalledOnce();
  b.readyState=2;b.videoWidth=640;b.videoHeight=360;
  cancelMediaFrame(b as unknown as HTMLVideoElement,idB);
  expect(vi.getTimerCount()).toBe(0);
  b.dispatchEvent(new Event('loadeddata'));
  vi.advanceTimersByTime(1000);
  expect(cbB).not.toHaveBeenCalled();
 });
});

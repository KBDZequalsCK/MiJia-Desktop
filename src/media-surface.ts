export interface MediaView{
 readonly videoWidth:number;readonly videoHeight:number;readonly readyState:number;readonly error:MediaError|null;
 currentTime:number;readonly duration:number;readonly ended:boolean;readonly paused:boolean;muted:boolean;playbackRate:number;
 readonly buffered:TimeRanges;play():Promise<void>;pause():void;
}
export function mediaView(video:HTMLVideoElement):MediaView{return video;}
export function hasMediaFrame(video?:HTMLVideoElement):boolean{
 return !!video&&video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0&&!video.error;
}
export function mediaSource(video:HTMLVideoElement):CanvasImageSource{return video;}

let serial=0;
const requests=new Map<number,()=>void>();
/** Native video frame notification, with a bounded-event fallback for WebKit without requestVideoFrameCallback. */
export function requestMediaFrame(video:HTMLVideoElement,callback:VideoFrameRequestCallback):number{
 const id=++serial;
 if(video.requestVideoFrameCallback){
  let handle:number|undefined;
  const clear=()=>{requests.delete(id);if(handle!==undefined){video.cancelVideoFrameCallback(handle);handle=undefined;}};
  requests.set(id,clear);
  handle=video.requestVideoFrameCallback((now,metadata)=>{
   if(!requests.has(id))return;
   clear();callback(now,metadata);
  });
 }else{
  const events=['loadeddata','canplay','timeupdate'] as const;
  let timer:ReturnType<typeof setInterval>|undefined;
  const clear=()=>{
   requests.delete(id);
   if(timer!==undefined){clearInterval(timer);timer=undefined;}
   for(const event of events)video.removeEventListener(event,check);
  };
  const check=()=>{
   if(!requests.has(id))return;
   if(!(video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0))return;
   clear();
   callback(performance.now(),{width:video.videoWidth,height:video.videoHeight,presentedFrames:1,mediaTime:video.currentTime} as VideoFrameCallbackMetadata);
  };
  requests.set(id,clear);
  for(const event of events)video.addEventListener(event,check);
  timer=setInterval(check,100);
  queueMicrotask(check);
 }
 return id;
}
export function cancelMediaFrame(_video:HTMLVideoElement,id:number):void{requests.get(id)?.();}

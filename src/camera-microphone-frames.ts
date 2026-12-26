/** Streaming mono resampling into fixed-duration frames with a bounded buffer.
 *  Microphones capture at 44.1/48kHz; decimating that without a low-pass filter
 *  folds the sibilance band back into the voice band and the far end hears a
 *  sandy, hoarse voice. Band-limit the input before the fractional step. */
export class CameraMicrophoneFrames{
 private previous=0;private samples=0;private next=0;private offset=0;private frame:Float32Array;private inputRate=0;
 private taps?:Float32Array;private history?:Float32Array;private scratch=new Float32Array(0);
 constructor(private outputRate:number,private emit:(frame:Float32Array)=>void,frameDurationMs=20){this.frame=new Float32Array(outputRate*frameDurationMs/1000);}
 push(input:Float32Array,inputRate:number):void{
  if(!Number.isFinite(inputRate)||inputRate<8000||inputRate>192000)throw Error('麦克风返回了不支持的采样率。');
  if(this.inputRate&&this.inputRate!==inputRate)throw Error('麦克风采样率在通话中发生变化，请重新开启通话。');
  if(this.inputRate!==inputRate){this.inputRate=inputRate;this.design(inputRate);}
  const samples=this.taps?this.filter(input):input;
  for(let i=0;i<samples.length;i++){
   const current=this.samples++,value=samples[i];
   while(this.next<=current){const ratio=current===0?1:Math.max(0,Math.min(1,this.next-(current-1)));this.frame[this.offset++]=this.previous+(value-this.previous)*ratio;this.next+=inputRate/this.outputRate;if(this.offset===this.frame.length){const ready=this.frame;this.frame=new Float32Array(ready.length);this.offset=0;this.emit(ready);}}
   this.previous=value;
  }
 }
 /** Blackman-windowed sinc low-pass with its stop band below the output Nyquist. */
 private design(inputRate:number):void{
  const stop=this.outputRate/2,pass=stop*.85;
  if(inputRate<=this.outputRate){this.taps=undefined;this.history=undefined;return;}
  const size=Math.max(31,Math.ceil(5.5*inputRate/(stop-pass))|1),taps=new Float32Array(size),m=size-1,mid=m/2,fc=(stop+pass)/2/inputRate;
  let sum=0;
  for(let n=0;n<size;n++){
   const x=2*fc*(n-mid);
   const sinc=x===0?1:Math.sin(Math.PI*x)/(Math.PI*x);
   const window=.42-.5*Math.cos(2*Math.PI*n/m)+.08*Math.cos(4*Math.PI*n/m);
   taps[n]=2*fc*sinc*window;sum+=taps[n];
  }
  for(let n=0;n<size;n++)taps[n]/=sum;
  this.taps=taps;this.history=new Float32Array(m);
 }
 private filter(input:Float32Array):Float32Array{
  const taps=this.taps!,history=this.history!,size=taps.length,keep=size-1;
  if(this.scratch.length<input.length)this.scratch=new Float32Array(input.length);
  const output=this.scratch;
  for(let i=0;i<input.length;i++){
   let sum=0;
   const head=Math.min(i+1,size);
   for(let k=0;k<head;k++)sum+=taps[k]*input[i-k];
   for(let k=head;k<size;k++)sum+=taps[k]*history[keep+i-k];
   output[i]=sum;
  }
  if(input.length>=keep)history.set(input.subarray(input.length-keep));
  else{history.copyWithin(0,input.length);history.set(input,keep-input.length);}
  return output.length===input.length?output:output.subarray(0,input.length);
 }
}

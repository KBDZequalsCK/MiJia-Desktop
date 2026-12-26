import {expect,it} from 'vitest';
import {CameraMicrophoneFrames} from './camera-microphone-frames';

const INPUT_RATE=48000,OUTPUT_RATE=16000;

/** One magnitude bin of a band-limited capture, normalised to tone amplitude. */
function magnitude(samples:Float32Array,frequency:number):number{
 let real=0,imaginary=0;
 for(let i=0;i<samples.length;i++){const phase=2*Math.PI*frequency*i/OUTPUT_RATE;real+=samples[i]*Math.cos(phase);imaginary+=samples[i]*Math.sin(phase);}
 return Math.hypot(real,imaginary)*2/samples.length;
}
function capture(tone:number,frameDurationMs=20):Float32Array{
 const frames:Float32Array[]=[];
 const resampler=new CameraMicrophoneFrames(OUTPUT_RATE,frame=>frames.push(frame),frameDurationMs);
 for(let block=0;block<24;block++){
  const input=new Float32Array(1024);
  for(let i=0;i<1024;i++){const sample=block*1024+i;input[i]=.5*Math.sin(2*Math.PI*tone*sample/INPUT_RATE);}
  resampler.push(input,INPUT_RATE);
 }
 const samples=new Float32Array(frames.length*OUTPUT_RATE*frameDurationMs/1000);
 frames.forEach((frame,index)=>samples.set(frame,index*frame.length));
 return samples;
}

it('keeps voice-band capture intact while decimating to the camera rate',()=>{
 const samples=capture(1000);
 expect(samples.length).toBe(25*(OUTPUT_RATE*20/1000));
 expect(magnitude(samples,1000)).toBeCloseTo(.5,2);
});

it('band-limits the capture so sibilance cannot alias into the voice band',()=>{
 // A 10kHz tone folds to 6kHz when 48kHz is decimated to 16kHz without a filter.
 const samples=capture(10000);
 expect(magnitude(samples,6000)).toBeLessThan(.002);
});

it('emits the camera frame size for a longer talk frame',()=>{
 const frames:Float32Array[]=[];
 const resampler=new CameraMicrophoneFrames(OUTPUT_RATE,frame=>frames.push(frame),40);
 for(let block=0;block<4;block++)resampler.push(new Float32Array(1024),INPUT_RATE);
 expect(frames.length).toBe(2);
 expect(frames.every(frame=>frame.length===640)).toBe(true);
});

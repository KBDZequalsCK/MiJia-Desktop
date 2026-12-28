export type PlayerMode='system'|'failed';

interface PlayResult {
 started_in:PlayerMode;
 returned_in:PlayerMode;
 started_generation:number;
 returned_generation:number;
 rejected:boolean;
 ignored:boolean;
}

/** Only fixed player states and counters. Never retain a source, exception, or decoder ID. */
export class PlaybackTrace{
 changed?:()=>void;
 private generation=0;
 private mode:PlayerMode='system';
 private last?:PlayResult;
 private stale?:PlayResult;
 private ignored=0;
 private presented=false;

 enter(mode:PlayerMode,generation:number):void{
  if(this.generation!==generation)this.presented=false;
  if(this.mode!==mode||this.generation!==generation)this.changed?.();
  this.mode=mode;this.generation=generation;
 }
 settled(mode:PlayerMode,generation:number,rejected:boolean,ignored:boolean):void{
  const result={started_in:mode,returned_in:this.mode,started_generation:generation,
   returned_generation:this.generation,rejected,ignored};
  if(ignored){this.stale=result;this.ignored++;}
  else this.last=result;
  this.changed?.();
 }
 rendered():void{if(!this.presented)this.changed?.();this.presented=true;}
 snapshot(){
  if(!this.generation)return;
  return {
   mode:this.mode,generation:this.generation,
   last_play:this.last,ignored_callbacks:this.ignored,last_ignored_play:this.stale,
   frame_presented:this.presented,
  };
 }
}

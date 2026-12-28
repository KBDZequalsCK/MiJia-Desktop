import {describe,expect,it} from 'vitest';
import {hasMediaFrame} from '../media-surface';
import {Tile} from './monitor-tile';

type FakeVideo={readyState:number;videoWidth:number;videoHeight:number;error:null};
function fakeVideo(ready:boolean):FakeVideo{
 return {readyState:ready?2:0,videoWidth:ready?640:0,videoHeight:ready?360:0,error:null};
}
const frame=(video:FakeVideo|undefined)=>hasMediaFrame(video as unknown as HTMLVideoElement);

function harness(){
 const lens0=fakeVideo(true),lens1=fakeVideo(true);
 const shot={disabled:false},record={disabled:false,dataset:{recording:'false'}};
 const target={
  root:{dataset:{playing:'true',videoWidth:'640',videoHeight:'360'} as Record<string,string>,toggleAttribute:()=>{},append:()=>{}},
  state:{hidden:false},failed:false,disposed:false,resourcePaused:false,busy:false,qualityWriting:false,recording:false,
  quality:'hd',qualities:[{id:'sd'},{id:'hd'}],secondView:undefined,retry:undefined,
  shotButton:shot,recordButton:record,
  qualityButton:{disabled:false,querySelector:()=>({textContent:'高清'}),getAttribute:()=>'切换画质：高清',setAttribute:()=>{},replaceChildren:()=>{}},
  qualityMenu:{hidden:true},talkingMark:{hidden:true},
  soundButton:{disabled:false,dataset:{sound:'off'},getAttribute:()=>'',setAttribute:()=>{},replaceChildren:()=>{}},
  talkButton:{disabled:true,dataset:{talk:'off'},getAttribute:()=>'',classList:{toggle:()=>{}},setAttribute:()=>{},replaceChildren:()=>{}},
  talkGlyph:{replaceChildren:()=>{}},
  recordingMark:{hidden:true,parentElement:null},
  miniLensLabelId:1,actions:{mini:true},updateLabels:()=>{},frameButtonsKeyValue:'',
  page:{
   primaryLensId:1,video:lens0,primaryVideo:lens1,monitorSecondaryVideo:undefined,
   get hasDecodedVideo(){return frame(lens0)||frame(lens1);},
   primaryFramePresented:true,primaryLensFailed:false,liveFramePresented:true,canSwitchLiveQuality:true,
   audioControls:{listening:false,soundDisabled:false,soundPending:false,talking:false,talkDisabled:true,talkPending:false,talkLabel:'开始通话',speaking:false},
   qualityButtonLabel:()=>'高清',setMonitorDeviceUnavailable:()=>{},
  },
  updateButtons:Tile.prototype['updateButtons'],frameButtonsKey:Tile.prototype['frameButtonsKey'],
  onFrame:Tile.prototype['onFrame'],
  paintPrimaryFrame:Tile.prototype['paintPrimaryFrame'],
  updateRecordButton:Tile.prototype['updateRecordButton'],
  updateSecondaryActions:Tile.prototype['updateSecondaryActions'],
  updateSecondaryFrame:Tile.prototype['updateSecondaryFrame'],
  updateAudioButtons:Tile.prototype['updateAudioButtons'],
 };
 const mediaKey=()=>`${target.root.dataset.playing==='true'&&!target.failed}:${frame(lens1)}:${target.page.hasDecodedVideo}:${frame(target.page.monitorSecondaryVideo)}`;
 const baseUpdate=target.updateButtons;
 target.updateButtons=function(){baseUpdate.call(this);target.frameButtonsKeyValue=mediaKey();};
 target.updateButtons();
 return {target,lens0,lens1,shot,record};
}

describe('monitor tile frame buttons',()=>{
 it('re-enables screenshot and record after a same-resolution quality reload drops frames mid-action',()=>{
  const {target,lens0,lens1,shot,record}=harness();
  expect(shot.disabled).toBe(false);expect(record.disabled).toBe(false);

  lens0.readyState=0;lens0.videoWidth=0;lens1.readyState=0;lens1.videoWidth=0;
  target.updateButtons();
  expect(shot.disabled).toBe(true);expect(record.disabled).toBe(true);

  lens0.readyState=2;lens0.videoWidth=640;lens0.videoHeight=360;
  target.onFrame({lensId:0,count:10});
  expect(shot.disabled).toBe(false);expect(record.disabled).toBe(true);

  lens1.readyState=2;lens1.videoWidth=640;lens1.videoHeight=360;
  target.onFrame({lensId:1,count:3});
  expect(shot.disabled).toBe(false);expect(record.disabled).toBe(false);
 });

 it('refreshes frame-dependent buttons on primary frames without repeating updates when unchanged',()=>{
  const {target,lens1,shot,record}=harness();
  let updates=0;
  const original=target.updateButtons;
  target.updateButtons=function(){updates++;return original.call(this);};
  target.onFrame({lensId:1,count:4});
  expect(updates).toBe(0);

  lens1.readyState=0;lens1.videoWidth=0;
  target.updateButtons();
  expect(shot.disabled).toBe(false);expect(record.disabled).toBe(true);
  lens1.readyState=2;lens1.videoWidth=640;lens1.videoHeight=360;
  target.onFrame({lensId:1,count:5});
  expect(updates).toBe(2);
  expect(shot.disabled).toBe(false);expect(record.disabled).toBe(false);
 });
});

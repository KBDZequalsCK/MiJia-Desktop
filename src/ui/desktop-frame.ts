import {isTauri} from '@tauri-apps/api/core';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {element} from './dom';
import './desktop-frame.css';
import {nativeFullscreen,setNativeFullscreen} from '../desktop-fullscreen';
import {showThemedWindow} from '../appearance';

import {TapPair} from './touch-input';
import {CARD_HOLD_MS} from './card-hold';
import {bindTouchWindow,type WindowMove} from './touch-window';

export interface DesktopWindow {
  toggleMaximize():Promise<void>;
  startDragging():Promise<void>;
  moveContact?(point:WindowMove):Promise<void>;
  isMinimized?():Promise<boolean>;
  setFullscreen?(value:boolean):Promise<void>;
  onResized(handler:()=>void):Promise<()=>void>;
}

/** Separate from App renders so device updates never recreate the window frame. */
export function mountDesktopFrame(native:DesktopWindow,_title='米家'):HTMLElement {
  const lifetime=new AbortController();let disposed=false,unlisten:(()=>void)|undefined;
  window.addEventListener('pagehide',()=>{disposed=true;lifetime.abort();unlisten?.();},{once:true});
  document.body.classList.add('desktop-framed');
  document.body.classList.add('desktop-framed-native-captions');
  const bar=element('header','desktop-titlebar');
  const drag=element('div','desktop-title-drag');
  const monitorActions=element('div','desktop-monitor-actions');
  const exit=element('button','desktop-monitor-action','退出监控');exit.type='button';exit.addEventListener('click',()=>window.dispatchEvent(new Event('monitor-exit')));
  const fullscreen=element('button','desktop-monitor-action','全屏');fullscreen.type='button';fullscreen.addEventListener('click',()=>{void setNativeFullscreen(!nativeFullscreen()).catch(()=>{});});
  window.addEventListener('desktop-fullscreen-state',()=>{fullscreen.textContent=nativeFullscreen()?'退出全屏':'全屏';},{signal:lifetime.signal});
  if(isTauri()){
    let ownsNative=false;
    let transition=Promise.resolve();
    document.addEventListener('fullscreenchange',()=>{
      transition=transition.then(async()=>{
        if(disposed)return;
        if(document.fullscreenElement){
          if(!ownsNative&&!nativeFullscreen()){await setNativeFullscreen(true);ownsNative=true;}
        }else if(ownsNative){
          await setNativeFullscreen(false);ownsNative=false;
        }
      }).catch(error=>console.warn('Window fullscreen failed',error));
    },{signal:lifetime.signal});
  }
  monitorActions.append(exit,fullscreen);
  const run=(operation:()=>Promise<void>)=>{void operation().catch(error=>console.warn('Window action failed',error));};
  const update=async()=>{
    if(native.isMinimized)window.dispatchEvent(new CustomEvent('desktop-window-state',{detail:{minimized:await native.isMinimized()}}));
  };
  const taps=new TapPair(()=>{},()=>run(()=>native.toggleMaximize()));
  let downAt=0;
  const touch=bindTouchWindow(drag,{
    accepts:()=>!nativeFullscreen(),
    down:event=>{downAt=event.timeStamp;taps.down(event);},
    started:()=>taps.clear(),
    finish:up=>{if(up&&up.timeStamp-downAt<CARD_HOLD_MS)taps.up(up);else taps.clear();},
    send:native.moveContact,
    error:()=>touch.cancel()
  });
  lifetime.signal.addEventListener('abort',()=>{touch.dispose();taps.clear();},{once:true});
  drag.addEventListener('mousedown',event=>{
    if(event.button!==0)return;
    taps.clear();
    run(()=>event.detail===2?native.toggleMaximize():native.startDragging());
  });
  run(update);run(async()=>{const release=await native.onResized(()=>run(update));if(disposed)release();else unlisten=release;});
  bar.append(drag,monitorActions);document.body.prepend(bar);return bar;
}

export function setupDesktopFrame(title?:string,silentStartup=Promise.resolve(false)):void {
  if(!isTauri())return;
  mountDesktopFrame(getCurrentWindow(),title);
  void silentStartup.then(silent=>silent?undefined:showThemedWindow()).catch(error=>console.warn('Window show failed',error));
}

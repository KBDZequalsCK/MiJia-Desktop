// Isolated browser and mocked IPC only. Never use this runner on the signed-in app.
import{pages,connect,until,delay}from'./perf/cdp.mjs';
import{writeFile,mkdir,readFile}from'node:fs/promises';
const client=await connect((await pages(Number(process.env.SETTINGS_CDP??9444)))[0]),checks=[],errors=[];
const output=process.argv[2]??'.tools/assistant-concise';await mkdir(output,{recursive:true});
const check=async(name,expression)=>{const passed=!!await client.evaluate(expression);checks.push({name,passed});if(!passed)throw Error(name);};
const click=key=>client.evaluate(`(()=>{const node=document.querySelector('[data-focus-key="${key}"]');node.focus();node.click();})()`);
const field=async(key,value)=>client.evaluate(`(()=>{const input=document.querySelector('[data-focus-key="${key}"]');input.focus();input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
const viewport=async(width,height=960)=>{await client.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(80);};
const image=async name=>{await client.evaluate('document.fonts.ready');await delay(100);const shot=await client.call('Page.captureScreenshot',{format:'png'});await writeFile(`${output}/${name}.png`,Buffer.from(shot.data,'base64'));};
const overflow="document.querySelector('.settings-scroll').scrollWidth<=document.querySelector('.settings-scroll').clientWidth+1&&[...document.querySelectorAll('.settings-mcp-fields')].every(n=>n.scrollWidth<=n.clientWidth+1)";
try{
 await client.call('Page.enable');await client.call('Runtime.enable');
 await client.call('Emulation.setFocusEmulationEnabled',{enabled:true});
 await client.call('Page.addScriptToEvaluateOnNewDocument',{source:"window.settingsPageErrors=[];addEventListener('error',e=>settingsPageErrors.push(e.message));addEventListener('unhandledrejection',e=>settingsPageErrors.push(String(e.reason)));"});
 await client.call('Page.navigate',{url:'http://127.0.0.1:1421/scripts/settings-style-fixture.html'});
 await until(client,"document.querySelector('.settings-assistant .settings-mcp-status')?.textContent==='已连接'");await viewport(1360,1080);
 await client.evaluate("settingsFixture.setDelay(30);delete document.documentElement.dataset.theme;settingsFixture.select('mcp')");
 await viewport(1360,1080);
 await client.evaluate(`(async()=>{
  const {inlineSwitch}=await import('/src/ui-kit/controls/inline-switch.ts');
  const caption=document.createElement('span');caption.textContent='保温';
  const build=(checked,blocked)=>inlineSwitch({label:'保温',checked,blocked,change(){}},{content:caption}).root;
  const row=build(true,false);
  row.id='settings-row-switch-test';
  row.style.cssText='position:fixed;top:8px;left:8px;z-index:10000;display:flex;align-items:center;justify-content:space-between;width:240px;height:42px;--ui-switch-accent:#112233;--ui-switch-accent-hover:#234567;--ui-switch-track:#445566;--ui-switch-track-hover:#56789a';
  document.body.append(row);
 })()`);
 const rowTrackColor=color=>`getComputedStyle(document.querySelector('#settings-row-switch-test .ui-switch-track')).backgroundColor==='${color}'`;
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:28,y:29});
 await until(client,rowTrackColor('rgb(35, 69, 103)'),12);
 await check('hovering the row text uses the checked hover color',rowTrackColor('rgb(35, 69, 103)'));
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:226,y:29});
 await check('hovering the checked track uses the same color',rowTrackColor('rgb(35, 69, 103)'));
 await client.evaluate("document.querySelector('#settings-row-switch-test').disabled=true");
 await until(client,rowTrackColor('rgb(17, 34, 51)'),12);
 await check('a disabled row keeps its checked color on hover',rowTrackColor('rgb(17, 34, 51)'));
 await client.evaluate("const switchRow=document.querySelector('#settings-row-switch-test');switchRow.disabled=false;switchRow.setAttribute('aria-checked','false')");
 await until(client,rowTrackColor('rgb(86, 120, 154)'),12);
 await check('an unchecked row uses the off hover color',rowTrackColor('rgb(86, 120, 154)'));
 await client.evaluate("document.querySelector('#settings-row-switch-test').remove()");
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
 await client.evaluate("settingsFixture.select('application')");
 await check('silent launch is only configurable while startup is enabled',
  'document.querySelector("[data-focus-key=app-silent-autostart]").disabled');
 await click('app-autostart');
 await until(client,'!settingsFixture.controller.pending&&document.querySelector("[data-focus-key=app-silent-autostart]:enabled")');
 await click('app-silent-autostart');
 await until(client,'!settingsFixture.controller.pending&&settingsFixture.calls.some(c=>c.command==="change_desktop_option"&&c.args.option==="silentAutostart"&&c.args.enabled)');
 await client.evaluate('settingsFixture.controller.load(true)');
 await check('silent launch preference survives a settings reload',
  'document.querySelector("[data-focus-key=app-silent-autostart]").getAttribute("aria-checked")==="true"');
 const routeToast=message=>`document.querySelectorAll('.camera-media-toast').length===1&&document.querySelector('body>.camera-media-toast[role=status] span')?.textContent===${JSON.stringify(message)}&&!document.querySelector('.settings-network [role=status]')`;
 const noToast="!document.querySelector('.camera-media-toast')";
 await client.evaluate("settingsFixture.failNextRoute();settingsFixture.select('network')");
 await until(client,"!!document.querySelector('.settings-network .settings-select:enabled')");
 await check('network read failures use the global toast',routeToast('无法读取网络设置，请重新选择连接方式'));
 await client.evaluate("settingsFixture.select('application')");
 await check('leaving network settings clears its toast',noToast);
 await client.evaluate("settingsFixture.select('network')");
 await until(client,"document.querySelector('.settings-network .settings-select:enabled')?.value==='system'");
 const selectRoute=async label=>{
  await click('network-mode');
  await client.evaluate(`[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes(${JSON.stringify(label)})).click()`);
  await until(client,"!!document.querySelector('.settings-network .settings-select:enabled')");
 };
 await check('system mode has no save button or empty action row',"!document.querySelector('[data-focus-key=network-save]')&&document.querySelectorAll('.settings-network .settings-row').length===1");
 await image('network-system');
 await selectRoute('直接连接');
 await check('direct mode commits immediately with no custom fields',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1)?.args.settings.mode==='direct'&&!document.querySelector('.network-editor')");
 await client.evaluate('settingsFixture.failNextRoute()');
 await selectRoute('跟随系统');
 await check('failed automatic switch restores previous selection and toasts once',"document.querySelector('.settings-network .settings-select').value==='direct'&&"+routeToast('网络设置保存失败，请重试'));
 await selectRoute('跟随系统');
 await check('system mode commits immediately',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1)?.args.settings.mode==='system'");
 await check('automatic switches are silent on success',noToast);
 await selectRoute('自定义代理');
 await check('custom mode waits for a valid address before saving',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').length===3");
 const proxyLayout=`(()=>{const box=k=>document.querySelector('[data-focus-key=network-'+k+']').getBoundingClientRect();
  const a=box('address'),s=box('save'),u=box('username'),p=box('password');
  return s.left>a.right&&Math.abs(s.top-a.top)<1&&u.top>a.bottom&&p.top>a.bottom&&Math.abs(p.right-s.right)<1&&document.querySelectorAll('[data-focus-key=network-save]').length===1;
 })()`;
 await check('address and save share the first row above two credentials',proxyLayout+"&&document.querySelector('.network-credentials').children[0].offsetTop===document.querySelector('.network-password').offsetTop");
 await image('network-custom');
 await viewport(480,620);
 await client.evaluate("document.documentElement.dataset.theme='dark'");
 await check('network fields fit at the narrow desktop size',proxyLayout+'&&'+overflow);
 await image('network-narrow-dark');
 await client.evaluate("document.documentElement.dataset.theme='light'");
 await viewport(1360,1080);
 const height=await client.evaluate("document.querySelector('.settings-network').offsetHeight");
 await click('network-save');
 await check('blank address toasts without shifting the card and focuses the field',routeToast('请输入有效的 HTTP 或 HTTPS 代理地址和端口')+`&&document.querySelector('.settings-network').offsetHeight===${height}&&document.activeElement.dataset.focusKey==='network-address'`);
 await image('network-validation');
 await field('network-address','http://not:allowed@127.0.0.1:3210');
 await check('editing clears the previous validation toast',noToast);
 await click('network-save');
 await check('embedded proxy credentials are rejected before IPC',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').length===3&&"+routeToast('请输入有效的 HTTP 或 HTTPS 代理地址和端口'));
 await field('network-address','https://127.0.0.1:9443');
 await field('network-password','mock-pass');
 await click('network-save');
 await check('missing proxy username uses a toast',routeToast('请输入有效的代理用户名'));
 await field('network-username','mock-user');
 await field('network-password','密'.repeat(350));
 await click('network-save');
 await check('oversized password uses a toast',routeToast('代理密码过长'));
 await field('network-password','mock-pass');
 await click('network-visibility');
 await check('password visibility is opt in',"document.querySelector('[data-focus-key=network-password]').type==='text'");
 await click('network-visibility');
 await client.evaluate('settingsFixture.render()');
 await check('rerender preserves only the current form and no generic credential draft',"document.querySelector('[data-focus-key=network-password]').value==='mock-pass'&&!JSON.stringify(settingsFixture.view).includes('mock-pass')");
 await client.evaluate("settingsFixture.failNextRoute('proxyCredentials')");
 await click('network-save');
 await until(client,"!!document.querySelector('[data-focus-key=network-save]:enabled')");
 await check('failed credential storage toasts without exposing credentials',routeToast('无法保存代理凭据，请检查系统凭据管理器'));
 const saveRoute=async()=>{
  await click('network-save');
  await until(client,"!!document.querySelector('[data-focus-key=network-save]:enabled')");
  await check('custom save shows only the global success toast',routeToast('已保存'));
 };
 await saveRoute();
 await check('custom proxy is stored and password cleared after saving', "settingsFixture.calls.some(c=>c.command==='save_network_settings'&&c.args.settings.address==='https://127.0.0.1:9443'&&c.args.settings.hasInput)&&!document.querySelector('[data-focus-key=network-password]').value&&!JSON.stringify(settingsFixture.calls).includes('mock-pass')");
 await client.evaluate("settingsFixture.select('application')");
 await client.evaluate("settingsFixture.select('network')");
 await until(client,"document.querySelector('.settings-network .settings-select:enabled')?.value==='custom'");
 await check('reopening the form does not expose saved passwords',"document.querySelector('[data-focus-key=network-username]').value==='mock-user'&&document.querySelector('[data-focus-key=network-password]').placeholder==='已保存密码'&&!document.querySelector('[data-focus-key=network-password]').value");
 await saveRoute();
 await check('unchanged proxy keeps existing credential',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1).args.settings.keepPassword");
 await field('network-address','http://127.0.0.1:7890');
 await field('network-username','');
 await saveRoute();
 await check('new address allows anonymous use and cannot inherit stored credentials',"settingsFixture.calls.filter(c=>c.command==='save_network_settings').at(-1).args.settings.keepPassword===false");
 await client.evaluate("settingsFixture.select('mcp')");
 await until(client,"document.querySelector('.settings-assistant .settings-mcp-status')?.textContent==='已连接'");
 await check('MCP has three groups and actual selected household count',"document.querySelectorAll('.settings-mcp-layout>.settings-group,.settings-mcp-layout>.settings-mcp-families').length===3&&document.querySelector('.settings-mcp-family-heading').textContent.includes('已选择 2 / 3')");
 await check('shared devices are not an MCP household',"[...document.querySelectorAll('.settings-mcp-family')].length===3&&!document.querySelector('.settings-mcp-families').textContent.includes('@shared')");
 await check('address and port share one row; actions are in the footer',"document.querySelector('.settings-mcp-fields').children.length===2&&document.querySelector('.settings-mcp-connection').lastElementChild.classList.contains('settings-mcp-connection-actions')");
 await check('household checkbox is last, and metadata remains real',"[...document.querySelectorAll('.settings-mcp-family')].every(n=>n.lastElementChild.matches('input[type=checkbox]')&&n.querySelector('small').textContent.includes('ID: mock-'))");
 await check('right-panel symbols all use existing Mi Home assets',"[...document.querySelectorAll('.settings-scroll .icon')].every(n=>['mijia-original','mijia-original-capture','shared-rounded-check'].includes(n.dataset.iconSource))");
 await check('MCP service and connection address have no leading icons',"!document.querySelector('.settings-mcp-service .icon,.settings-mcp-address-value .icon')&&document.querySelector('.settings-mcp-service .settings-row-label').textContent==='MCP 服务'&&document.querySelector('.settings-mcp-address-value').firstElementChild.matches('.settings-mcp-url')");
 await check('assistant brand uses the original full-color Mi Home logo',"(()=>{const n=document.querySelector('.settings-assistant-brand .icon');return n?.dataset.iconName==='desktop:app'&&n.dataset.iconSource==='mijia-original'&&n.querySelector(':scope>image')?.getAttribute('href').includes('00112941692bdbaf')&&!n.querySelector('mask');})()");
 await client.evaluate(`(async()=>{await import('/src/camera-player.css');const {CameraBrowser}=await import('/src/camera-browser.ts'),browser=new CameraBrowser(()=>{}),host=document.createElement('div');host.id='calendar-style-audit';host.style.cssText='position:fixed;top:80px;left:100px;width:260px;z-index:1100';document.body.append(host);host.append(browser.root);browser.root.hidden=false;browser.update([{start:Date.now()/1000,duration:10,event:false,channel:0}]);browser.root.querySelector('.camera-all-clips').click();})()`);
 for(const theme of ['light','dark']){
  await client.evaluate(`document.documentElement.dataset.theme='${theme}'`);
  await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
  await until(client,"getComputedStyle(document.querySelector('#calendar-style-audit .camera-album-calendar')).backgroundColor==='rgba(0, 0, 0, 0)'",10);
  await check(`${theme} album calendar has a clear circular target and a smaller original icon`,"(()=>{const b=document.querySelector('#calendar-style-audit .camera-album-calendar'),s=getComputedStyle(b),r=b.getBoundingClientRect(),i=b.querySelector('.icon');return s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.borderRadius==='50%'&&r.width===32&&r.height===32&&i.getBoundingClientRect().width===18&&b.getAttribute('aria-label')==='选择回看日期';})()");
  const position=await client.evaluate("(()=>{const r=document.querySelector('#calendar-style-audit .camera-album-calendar').getBoundingClientRect();return {x:r.x+16,y:r.y+16};})()");
  await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',...position});
  await until(client,"(()=>{const b=document.querySelector('#calendar-style-audit .camera-album-calendar');return b.matches(':hover')&&getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)';})()",10);
  await check(`${theme} album calendar shows its background only on hover`,"(()=>{const b=document.querySelector('#calendar-style-audit .camera-album-calendar');return b.matches(':hover')&&getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)';})()");
 }
 await client.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
 await client.evaluate("document.querySelector('#calendar-style-audit .camera-album-calendar').focus()");
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
 await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await until(client,"!!document.querySelector('#calendar-style-audit .camera-calendar[role=dialog]')",10);
 await check('keyboard activation opens the recording date picker',"!!document.querySelector('#calendar-style-audit .camera-calendar[role=dialog]')");
 await client.evaluate("document.querySelector('#calendar-style-audit').remove();delete document.documentElement.dataset.theme");
 await until(client,"getComputedStyle(document.querySelector('[data-focus-key=mcp-copy-local]')).backgroundColor==='rgb(36, 100, 216)'",10);
 await client.evaluate(`(async()=>{const {button,element}=await import('/src/ui/dom.ts');const dialog=element('section','account-dialog',element('div','account-heading',element('h2','','小米账号')),element('p','','模拟账号'),button('退出登录','button button-primary',()=>{},'logout'));dialog.id='account-style-audit';dialog.style.cssText='position:fixed;inset:80px auto auto 40px;z-index:1000';document.body.append(dialog);})()`);
 await check('account dialog is narrower with a larger logout label and icon',"(()=>{const n=document.querySelector('#account-style-audit'),b=n.querySelector('.button'),i=b.querySelector('.icon');return parseFloat(getComputedStyle(n).width)===320&&parseFloat(getComputedStyle(b).fontSize)===15&&i.getBoundingClientRect().width===20&&i.getBoundingClientRect().height===20;})()");
 await client.evaluate("document.querySelector('#account-style-audit').remove()");
 await check('primary MCP action uses the design accent',"getComputedStyle(document.querySelector('[data-focus-key=mcp-copy-local]')).backgroundColor==='rgb(36, 100, 216)'");
 await client.evaluate(`(()=>{window.textFocusAudit=[];const host=document.createElement('section');host.id='text-focus-audit';document.body.append(host);for(const scope of ['plain','settings']){const wrapper=document.createElement('section'),container=document.createElement('div');wrapper.className=scope==='settings'?'settings-page':'';container.className=scope==='settings'?'settings-content':'';wrapper.append(container);host.append(wrapper);for(const type of ['default','text','number','search','password','email','url','tel','textarea']){const input=document.createElement(type==='textarea'?'textarea':'input');if(type!=='textarea'&&type!=='default')input.type=type;input.style.border='1px solid rgb(210, 215, 223)';container.append(input);const before=getComputedStyle(input).borderColor;input.focus();const style=getComputedStyle(input);textFocusAudit.push({scope,type,focused:document.activeElement===input,focusVisible:input.matches(':focus-visible'),noRing:style.outlineStyle==='none'&&style.boxShadow==='none',borderUnchanged:style.borderColor===before,tabIndex:input.tabIndex});}const entry=document.createElement('input'),button=document.createElement('button'),check=document.createElement('input'),range=document.createElement('input');button.textContent='Keyboard focus';check.type='checkbox';range.type='range';button.dataset.auditScope=scope;container.append(entry,button,check,range);}host.querySelector('input').focus();})()`);
 for(const scope of ['plain','settings'])await check(`${scope} text, number, search and multiline inputs keep normal borders without focus rings`,`textFocusAudit.filter(r=>r.scope==='${scope}').every(r=>r.focused&&r.focusVisible&&r.noRing&&r.borderUnchanged&&r.tabIndex===0)`);
 for(const scope of ['plain','settings']){
  await client.evaluate(`document.querySelector('[data-audit-scope=${scope}]').previousElementSibling.focus()`);
  for(const [index,type]of['button','checkbox','range'].entries()){await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await check(`${scope} ${type} retains its keyboard focus ring`,`(()=>{let target=document.querySelector('[data-audit-scope=${scope}]');for(let i=0;i<${index};i++)target=target.nextElementSibling;return document.activeElement===target&&target.matches(':focus-visible')&&parseFloat(getComputedStyle(target).outlineWidth)>0;})()`);}
 }
 await client.evaluate("document.querySelector('#text-focus-audit').remove();document.querySelector('[data-focus-key=mcp-local-port]').focus()");await check('MCP port has no focus outline',"document.activeElement.dataset.focusKey==='mcp-local-port'&&getComputedStyle(document.activeElement).outlineStyle==='none'");
 await check('authorized state has no auxiliary captions, expiry or action footer',"!document.querySelector('[data-focus-key=assistant-authorize]')&&!document.querySelector('.settings-assistant-expiry,.settings-assistant-actions,.settings-assistant .settings-row-description')&&!document.querySelector('[data-focus-key=assistant-refresh],[data-focus-key=assistant-revoke]')&&settingsFixture.qrCount===0");
 await check('household icons and explanatory footer are removed',"!document.querySelector('.settings-mcp-family .settings-panel-symbol,.settings-mcp-families>.settings-assistant-caption')&&!document.querySelector('.settings-assistant').textContent.includes('强制隔离尚未验证')");
 await image('mcp-light');
 await client.evaluate("document.querySelector('[data-focus-key=mcp-family-mock-three]').click()");await until(client,"document.querySelector('.settings-mcp-family-heading').textContent.includes('已选择 3 / 3')");
 await check('household selection preserves account-scoped save semantics',"settingsFixture.controller.data.settings.mcp.excludedHomes.length===0&&settingsFixture.calls.some(c=>c.command==='change_application_settings')");
 await client.evaluate("(()=>{const n=document.querySelector('[data-focus-key=mcp-local-port]');n.value='9876';n.dispatchEvent(new Event('change',{bubbles:true}));})()");await until(client,"document.querySelector('.settings-mcp-url').textContent.includes(':9876/')&&settingsFixture.controller.pending===0");await click('mcp-copy-local');await delay(100);
 await check('copy config follows the actual edited port',"settingsFixture.clipboard.includes(':9876/mcp')");
 await click('mcp-enabled');await until(client,"settingsFixture.controller.pending===0");await check('service toggle remains an immediate settings save',"settingsFixture.controller.data.settings.mcp.enabled===false&&document.querySelector('[data-focus-key=mcp-enabled]').getAttribute('aria-checked')==='false'");await click('mcp-enabled');await until(client,"settingsFixture.controller.pending===0");await click('mcp-key-reset');await delay(80);await check('key reset still uses the existing limited entry',"settingsFixture.calls.some(c=>c.command==='mcp_rotate_key')");
 for(const state of ['reconnecting','connectionFailed','disabled','assistantRegionUnsupported']){
  await client.evaluate(`settingsFixture.setAuth('${state}')`);await check(`${state} does not introduce a verification QR`,"!document.querySelector('[data-focus-key=assistant-authorize]')&&!document.querySelector('.settings-assistant-qr')");
 }
 await client.evaluate("settingsFixture.setAuth('connectionFailed')");await check('retry remains available on network failure',"document.querySelector('[data-focus-key=assistant-retry]').textContent==='重试连接'&&!document.querySelector('[data-focus-key=assistant-retry]').disabled");await click('assistant-retry');await until(client,"document.querySelector('.settings-assistant .settings-mcp-status')?.textContent==='已连接'");
 await client.evaluate("settingsFixture.setAuth('authorizationRequired')");await check('verification is offered only when required',"!!document.querySelector('[data-focus-key=assistant-authorize]')");await click('assistant-authorize');await until(client,"!!document.querySelector('.settings-assistant-qr')");await client.evaluate("[...document.querySelectorAll('.settings-assistant button')].find(n=>n.textContent==='取消扫码').click()");await delay(80);
 await check('explicit verification can be cancelled',"!document.querySelector('.settings-assistant-qr')&&settingsFixture.calls.some(c=>c.command==='cancel_assistant_authorization')");
 await click('settings-nav-application');
 await viewport(720,420);
 await check('the settings sidebar shows its labels at exactly 720px',`[...document.querySelectorAll('.settings-sidebar button > span')].every(label=>getComputedStyle(label).display!=='none')`);
 await viewport(719,420);
 await check('just below 720px the sidebar has centered icons and accessible names',`(()=>{
  const sidebar=document.querySelector('.settings-sidebar');
  const controls=[...sidebar.querySelectorAll('button')];
  return sidebar.getBoundingClientRect().width===56&&controls.length>1&&controls.every(control=>{
   const button=control.getBoundingClientRect(),icon=control.querySelector('.icon').getBoundingClientRect();
   return control.getAttribute('aria-label')&&getComputedStyle(control.querySelector('span')).display==='none'
    &&icon.width>0&&Math.abs((button.left+button.right-icon.left-icon.right)/2)<1;
  });
 })()`);
 await check('resizing retains the selected settings tab and its focus',"document.activeElement.id==='settings-nav-application'&&document.activeElement.getAttribute('aria-selected')==='true'");
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
 await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
 await check('the compact sidebar supports keyboard navigation',"document.activeElement.id==='settings-nav-display'&&document.activeElement.tabIndex===0");
 await client.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
 await client.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 await check('keyboard activation selects the compact tab and its panel',"document.querySelector('#settings-nav-display').getAttribute('aria-selected')==='true'&&document.querySelector('#settings-panel-display').getAttribute('aria-labelledby')==='settings-nav-display'");
 await check('all automated actions use mocked commands without device writes',"settingsFixture.calls.every(c=>!['set_property','home_card_control','run_action','miot_ask_assistant'].includes(c.command))");
 const {minWidth,minHeight}=JSON.parse(await readFile(new URL('../src-tauri/tauri.conf.json',import.meta.url),'utf8')).app.windows[0];
 const alignedRows=`(() => {
  const rows=[...document.querySelectorAll('.settings-content .settings-row')];
  return rows.length>=4&&rows.every(row=>{
   const label=row.querySelector('.settings-row-label');
   const action=row.querySelector(':scope > :is(.settings-toggle,.settings-action,.settings-select)');
   const text=label.getBoundingClientRect(),control=action.getBoundingClientRect();
   const range=document.createRange();range.selectNodeContents(label);
   return Math.abs((text.top+text.bottom-control.top-control.bottom)/2)<1
    &&text.right<=control.left&&range.getClientRects().length===1;
  });
 })()`;
 for(const [width,height,scale,theme] of [[minWidth,minHeight,1,'light'],[465,720,1.5,'light'],[minWidth,720,2,'dark']]){
  await client.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false});
  await client.evaluate(`document.documentElement.dataset.theme='${theme}';document.fonts.ready`);
  for(const category of ['application','display']){
   await client.evaluate(`settingsFixture.select('${category}')`);
   await check(`${category} labels and controls stay on the same centerline at ${width}px/${scale}x`,alignedRows);
   await check(`${category} fits ${width}px/${scale}x`,overflow);
   if(width===465)await image(`${category}-minimum-width`);
  }
  await client.evaluate("settingsFixture.select('about')");
  await check(`the About header stays together at ${width}px/${scale}x`,`(() => {
   const center=node=>{const {top,height}=node.getBoundingClientRect();return top+height/2;};
   const brand=document.querySelector('.settings-about-brand'),logo=brand.querySelector('.settings-about-logo');
   const identity=brand.querySelector('.settings-about-identity');
   const name=identity.querySelector('.settings-about-name');
   const range=document.createRange();range.selectNodeContents(name);
   return Math.abs(center(logo)-center(identity))<1
    &&logo.getBoundingClientRect().right<identity.getBoundingClientRect().left&&range.getClientRects().length===1;
  })()`);
  await check(`the About links share one row at ${width}px/${scale}x`,`(() => {
   const links=[...document.querySelectorAll('.settings-about-link')].map(node=>node.getBoundingClientRect());
   return links.length===3&&links.every(link=>Math.abs(link.top-links[0].top)<1)
    &&${overflow};
  })()`);
  await check(`the About Star banner fits ${width}px/${scale}x`,`(()=>{
   const banner=document.querySelector('.settings-about-promotion');
   const {left,right}=banner.getBoundingClientRect();
   return !!banner.querySelector('[data-focus-key=app-project-star-dismiss][aria-label]')&&
    banner===banner.parentElement.lastElementChild&&[...banner.querySelectorAll('button')].every(button=>{
     const box=button.getBoundingClientRect();return box.left>=left&&box.right<=right;
    })&&${overflow};
  })()`);
  if(width===465)await image('about-minimum-width');
 }
 await check('About keeps the version, project links and no application update controls',`(()=>{
  const card=document.querySelector('.settings-about-card');
  return card?.textContent.includes('版本 1.0.0')&&card.querySelectorAll('.settings-about-link').length===3
   &&!card.querySelector('[data-focus-key=app-update-check],[data-focus-key=app-update-download],[data-focus-key=app-update-auto],[data-focus-key=app-update-notes]')
   &&!!card.querySelector('[data-focus-key=app-update-history]');
 })()`);
 await viewport(1000,650);
 await client.evaluate("document.documentElement.dataset.theme='light';settingsFixture.select('about');document.activeElement.blur()");
 await image('about-star');
 await click('app-project-star');
 await check('the About Star action opens only the existing GitHub project target',
  "settingsFixture.calls.some(c=>c.command==='open_app_project'&&c.args.page==='github')");
 await click('app-project-star-dismiss');
 await check('dismissing the Star banner removes it and restores focus to the project link',
  "!document.querySelector('.settings-about-promotion')&&document.activeElement.textContent==='GitHub'");
 await client.evaluate("settingsFixture.select('application');settingsFixture.select('about')");
 await check('the same version stays dismissed after returning to About',"!document.querySelector('.settings-about-promotion')");
 await client.evaluate('window.beforeAboutReload=true');
 await client.call('Page.reload');
 await until(client,'!!window.settingsFixture&&!window.beforeAboutReload');
 await client.evaluate("settingsFixture.select('about')");
 await check('the same version stays dismissed after the application page reloads',"!document.querySelector('.settings-about-promotion')");
 await client.evaluate("settingsFixture.controller.data.update.currentVersion='1.0.1';settingsFixture.render()");
 await check('an installed version change shows the Star banner again',"!!document.querySelector('.settings-about-promotion')");
 await check('no browser exceptions or unhandled promises',"settingsPageErrors.length===0");
 console.log(JSON.stringify({passed:checks.filter(c=>c.passed).length,total:checks.length,output,mockOnly:true}));
}catch(error){errors.push(String(error));throw error;}finally{await writeFile(`${output}/results.json`,JSON.stringify({checks,errors,mockOnly:true,realDeviceWrites:0},null,2));client.close();}

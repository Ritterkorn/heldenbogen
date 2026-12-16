/* Heldenbogen PWA 1.0 — app shell, storage UI, lifecycle. */
(() => {
  'use strict';
  const VERSION='1.0.0', $=id=>document.getElementById(id);
  let snapshot=null, loadedId=null, loadedRevision=null, baseline='', timer=0, storageError='', mirrorError='', reg=null, lastCheck=0, installPrompt=null, updating=false;
  let initDone=false, volatile=false;
  const notice=(title,msg,fn,label=fn?'Bestätigen':'Schließen')=>{if(typeof hbNotice==='function'&&!$('hbMessage')?.open)hbNotice(title,msg,fn,'',label);else if(!fn)console.warn(title,msg);};
  const errText=e=>String(e?.message||e||'Unbekannter Fehler');
  const currentTheme=()=>document.documentElement.dataset.gem||'Sapphire';
  function track(c){loadedId=c?.id||null;loadedRevision=c?.updatedAt||null;baseline=c?HBData.fingerprint(c):'';}
  function state(){
    if(!snapshot)snapshot=HBData.read(localStorage,def);
    return snapshot;
  }
  function fresh(){return HBData.read(localStorage,def);}
  function setStatus(msg,kind='normal'){
    $('pwaStorageStatus').textContent=msg;
    $('pwaStorageStatus').dataset.kind=kind;
    $('pwaOpen').classList.toggle('pwa-warning',kind==='error');
    $('pwaOpen').title=msg;
    $('pwaOpen').setAttribute('aria-label','Charaktere und App · '+msg);
    if(kind==='error')$('pwaAlert').textContent=msg; else $('pwaAlert').textContent='';
  }
  function markError(e){
    storageError=errText(e);setStatus('Nicht lokal gespeichert – bitte JSON exportieren. '+storageError,'error');
  }
  function mirror(raw,prev){
    HBData.mirror(raw,prev).then(()=>{mirrorError='';}).catch(e=>{mirrorError=errText(e);if(!storageError)setStatus('Lokal gespeichert. Zusätzliche Browsersicherung nicht verfügbar.','warning');});
  }
  function writeList(list,record){
    const raw=HBData.write(localStorage,list,record.primary);
    snapshot={primary:raw,raw,characters:list,legacy:false};
    storageError='';volatile=false;mirror(raw,record.raw);setStatus('Lokal gespeichert');
    return snapshot;
  }
  function saveCurrent({explicit=false,readFields=false}={}){
    if(!initDone)return false;
    try{
      if(readFields)read();
      const fingerprint=HBData.fingerprint(C);
      if(!explicit&&fingerprint===baseline&&!storageError)return true;
      const latest=fresh();
      const old=latest.characters.find(x=>x.id===C.id);
      if(C.id===loadedId&&old&&(old.updatedAt||null)!==loadedRevision)
        throw Error('Dieser Charakter wurde in einem anderen Fenster geändert. Exportiere deinen Stand und lade anschließend neu.');
      if(C.id===loadedId&&!old&&loadedRevision)throw Error('Dieser Charakter fehlt im Browserspeicher. Exportiere ihn vor dem Neuladen.');
      const clean=HBData.character(C,def);
      clean.updatedAt=new Date().toISOString();
      const list=[clean,...latest.characters.filter(x=>x.id!==clean.id)];
      writeList(list,latest);
      C.updatedAt=clean.updatedAt;track(C);
      return true;
    }catch(e){markError(e);return false;}
  }
  function schedule(){if(!initDone)return;clearTimeout(timer);timer=setTimeout(()=>saveCurrent(),400);}
  function flush(){clearTimeout(timer);return saveCurrent();}
  function activateCharacter(c){
    const before=C;
    try{C=HBData.character(c,def);render();track(C);return true;}
    catch(e){C=before;try{render()}catch{}notice('Charakter konnte nicht geöffnet werden',errText(e));return false;}
  }
  // Existing global API calls routed through this adapter. Errors are still thrown for
  // legacy callers that explicitly roll back changes, e.g. portrait editor.
  window.HBPWA={
    all:()=>{try{return fresh().characters}catch(e){markError(e);return []}},
    save(silent=false){if(!initDone)return; if(!saveCurrent({explicit:true,readFields:true})){notice('Speichern fehlgeschlagen','Der aktuelle Stand bleibt im geöffneten Fenster. Exportiere ihn als JSON. '+storageError);throw Error(storageError);}if(!silent)notice('Charakter gespeichert','Dein Charakter wurde in diesem Browser gespeichert.');},
    exportOne(){try{read()}catch(e){markError(e)}download(C,(C.name||'charakter').replace(/[^a-z0-9äöüß_-]+/gi,'_')+'.json');},
    importOne(e){const f=e.target.files?.[0];e.target.value='';if(f)importFile(f,true)},
    open(){openPanel()}
  };
  function download(data,name){
    const blob=new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function allForBackup(){
    try{
      const a=fresh().characters,copy=HBData.character(C,def);
      if(copy.id===loadedId&&HBData.fingerprint(C)===baseline&&!a.length&&!copy.className&&copy.name==='Neuer Charakter')return a;
      const old=a.find(x=>x.id===copy.id);
      if(old&&(old.updatedAt||null)!==loadedRevision){const res=HBData.merge(a,[copy],()=>crypto.randomUUID());return res.characters}
      return [copy,...a.filter(x=>x.id!==copy.id)];
    }catch(e){markError(e);return [C];}
  }
  function backup(){try{read()}catch(e){markError(e)}if(storageError){try{const raw=localStorage.getItem(HBData.KEY)??localStorage.getItem(HBData.LEGACY);if(raw)download(raw,'Heldenbogen_Rohdaten_zusaetzlich.json')}catch{}}const data=HBData.envelope(allForBackup(),currentTheme());download(data,'Heldenbogen_Sicherung_'+new Date().toISOString().slice(0,10)+'.json');}
  async function checkImportedImages(chars){
    for(const c of chars){
      const images=[c.portrait,c.portraitSource,...c.inventory.flatMap(it=>[it.customArt?.icon,it.customArt?.source])].filter(Boolean);
      for(const src of new Set(images)){
        const img=new Image();img.src=src;await img.decode();
        if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>50000000)throw Error('Ungültige Bildauflösung.');
      }
    }
  }
  async function importFile(file,single){
    if(file.size>HBData.MAX_FILE){notice('Import fehlgeschlagen','Die Datei überschreitet 32 MiB.');return;}
    let incoming;
    try{incoming=HBData.parseFile((await file.text()).replace(/^\uFEFF/,''),def);await checkImportedImages(incoming.characters)}catch(e){notice('Import fehlgeschlagen',errText(e)+'\nDie bisherigen Charaktere bleiben unverändert.');return}
    const chars=incoming.characters;
    if(!chars.length){notice('Leere Sicherung','Die Datei enthält keine Charaktere.');return}
    const act=()=>{
      // Prevent a broken collection being silently overwritten. Preserve current working character if changed.
      if(!flush()&&storageError){notice('Import nicht durchgeführt','Bitte exportiere zunächst den aktuellen Stand. '+storageError);return;}
      try{
        const latest=fresh(),res=HBData.merge(latest.characters,chars,()=>crypto.randomUUID());
        let target=res.characters[0];
        if(chars.length===1){const original=chars[0];target=res.characters.find(x=>HBData.fingerprint(x)===HBData.fingerprint(original))||res.characters[0]}
        // Render candidate before committing; invalid/non-renderable data cannot replace active state.
        const old=C,oldTrack=[loadedId,loadedRevision,baseline];
        if(target&&!activateCharacter(target))return;
        try{writeList(res.characters,latest);}catch(e){C=old;render();[loadedId,loadedRevision,baseline]=oldTrack;throw e}
        if(incoming.theme&&!single)document.querySelector('[data-choice="'+incoming.theme+'"]')?.click();
        populateList();notice('Import abgeschlossen',chars.length+' Charakter(e) geprüft. '+(res.collisions.length?res.collisions.length+' abweichende Dublette(n) als neue Charaktere gespeichert.':'Vorhandene Charaktere wurden nicht überschrieben.'));
      }catch(e){markError(e);notice('Import nicht gespeichert',errText(e));}
    };
    notice('Charakterdaten importieren',chars.length+' Charakter(e) übernehmen? Abweichende Charaktere mit gleicher ID werden als Kopie angelegt.',act,'Importieren');
  }
  function populateList(){
    const list=$('pwaCharacters');list.replaceChildren();
    let characters=[];
    try{characters=fresh().characters}catch(e){markError(e)}
    if(!characters.length){const p=document.createElement('p');p.textContent='Noch keine gespeicherten Charaktere.';list.append(p);}
    for(const c of characters){
      const row=document.createElement('div');row.className='pwa-character';
      const text=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');
      name.textContent=c.name||'Charakter';meta.textContent=[c.classText,c.species].filter(Boolean).join(' · ');
      text.append(name,meta);const btn=document.createElement('button');btn.type='button';btn.textContent=c.id===C.id?'Aktiv':'Laden';btn.disabled=c.id===C.id;
      btn.onclick=()=>{if(!flush())return;try{const current=fresh().characters.find(x=>x.id===c.id);if(!current)throw Error('Charakter nicht mehr vorhanden.');if(activateCharacter(current)){$('pwaPanel').close();schedule()}}catch(e){notice('Laden nicht möglich',errText(e))}};
      row.append(text,btn);list.append(row);
    }
    $('pwaRaw').hidden=!storageError;
  }
  function openPanel(){flush();populateList();if(!$('pwaPanel').open)$('pwaPanel').showModal();checkUpdate(true);}
  async function restoreLocal(which){
    try{
      const data=await HBData.recover(which);if(!data){notice('Keine lokale Sicherung','Für diese Sicherungsstufe wurde noch kein Abbild gespeichert.');return;}
      const parsed=HBData.parseFile(data.raw,def);
      if(!parsed.characters.length){notice('Leere Sicherung','Keine Charaktere enthalten.');return;}
      notice('Lokale Sicherung wiederherstellen','Sicherungsstand: '+new Date(data.date).toLocaleString('de-DE')+'. Gleichnamige, geänderte Charaktere bleiben als Kopien erhalten.',()=>{
        try{
          let latest;try{latest=fresh()}catch(e){
            // A corrupted primary must be exported by the user first. Never auto-replace.
            const corrupt=localStorage.getItem(HBData.KEY)??localStorage.getItem(HBData.LEGACY);
            download(corrupt??'[]','Heldenbogen_Beschaedigter_Rohbestand.json');
            notice('Beschädigter Speicher','Der Rohbestand wurde als Datei zum Download angeboten. Prüfe, dass er gespeichert wurde. Nur nach deiner Bestätigung wird der beschädigte Primärbestand durch die geprüfte lokale Sicherung ersetzt.',()=>{
              try{const primary=localStorage.getItem(HBData.KEY);const restored=parsed.characters;
                const raw=HBData.write(localStorage,restored,primary);
                snapshot={primary:raw,raw,characters:restored,legacy:false};storageError='';mirror(raw,corrupt);
                activateCharacter(restored[0]);setStatus('Lokale Sicherung wiederhergestellt');populateList();
              }catch(e){markError(e)}
            },'Beschädigten Bestand ersetzen');return;
          }
          if(!flush()&&storageError)return;
          latest=fresh();const merged=HBData.merge(latest.characters,parsed.characters,()=>crypto.randomUUID());
          writeList(merged.characters,latest);populateList();notice('Wiederherstellung abgeschlossen','Vorhandene Charaktere wurden beibehalten.');
        }catch(e){markError(e);}
      },'Wiederherstellen');
    }catch(e){notice('Sicherung nicht verfügbar',errText(e));}
  }
  function updateStatus(text){$('pwaOfflineStatus').textContent=text;}
  async function checkCache(){
    if(!reg?.active){updateStatus('Offline-Paket wird vorbereitet …');return}
    try{const msg=await ask(reg.active,{type:'CACHE_STATUS'});updateStatus(msg.complete?'Offline-Paket vollständig · '+msg.version:'Offline-Paket unvollständig – bitte online erneut laden.');}
    catch{updateStatus('Offline-Status noch nicht bestätigt.');}
  }
  function ask(worker,data){return new Promise((ok,no)=>{const ch=new MessageChannel(),timeout=setTimeout(()=>{ch.port1.close();no(Error('Zeitüberschreitung'))},8000);ch.port1.onmessage=e=>{clearTimeout(timeout);ch.port1.close();ok(e.data)};worker.postMessage(data,[ch.port2]);});}
  function showUpdate(){if(!reg?.waiting)return;$('pwaUpdate').hidden=false;$('pwaOpen').classList.add('pwa-update');$('pwaUpdateStatus').textContent='Eine neue Version wurde vollständig vorbereitet. Du kannst sie nach deiner Runde installieren.';}
  async function checkUpdate(force=false){
    if(!reg||!navigator.onLine||(!force&&Date.now()-lastCheck<300000))return;
    lastCheck=Date.now();
    try{await reg.update();if(reg.waiting)showUpdate();else if(force)$('pwaUpdateStatus').textContent='Keine neue Version erkannt.';}catch{if(force)$('pwaUpdateStatus').textContent='Updateprüfung derzeit nicht möglich. Die installierte Version bleibt nutzbar.';}
  }
  async function doUpdate(){
    if(!reg?.waiting)return;
    if(!flush()){notice('Update verschoben','Speichern war nicht erfolgreich. Exportiere deinen Charakter, bevor du aktualisierst.');return}
    notice('Update installieren','Dein aktueller Charakter ist gespeichert. Die App wird neu gestartet. Offene Bearbeitungsdialoge und weitere Fenster sollten vorher geschlossen werden.',async()=>{
      if([...document.querySelectorAll('dialog[open]')].some(d=>d.id!=='pwaPanel'&&d.id!=='hbMessage')){notice('Update verschoben','Bitte schließe zuerst den offenen Bearbeitungsdialog.');return}
      if(!flush())return;
      try{updating=true;const m=await ask(reg.waiting,{type:'ACTIVATE_UPDATE'});if(!m.ok){updating=false;notice('Update verschoben','Bitte schließe alle weiteren Heldenbogen-Fenster und versuche es erneut.');}}
      catch(e){updating=false;notice('Update nicht gestartet',errText(e));}
    },'Jetzt aktualisieren');
  }
  async function setupWorker(){
    if(!('serviceWorker'in navigator)||!window.isSecureContext){updateStatus('Offline-Installation benötigt HTTPS oder localhost.');return;}
    const wasControlled=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating){location.reload();return;}checkCache();});
    try{
      reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
      if(reg.waiting)showUpdate();
      reg.addEventListener('updatefound',()=>{const w=reg.installing;if(!w)return;w.addEventListener('statechange',()=>{if(w.state==='installed'){if(navigator.serviceWorker.controller||wasControlled)showUpdate();checkCache();}if(w.state==='redundant'&&!reg.active)updateStatus('Offline-Installation fehlgeschlagen. Bitte online erneut versuchen.');})});
      navigator.serviceWorker.ready.then(checkCache);
      await checkCache();checkUpdate();
    }catch(e){updateStatus('Offline-Installation fehlgeschlagen: '+errText(e));}
  }
  function installHint(){
    if(installPrompt){const p=installPrompt;installPrompt=null;p.prompt().catch(()=>{});return;}
    notice('App installieren','iPhone/iPad: in Safari auf Teilen → Zum Home-Bildschirm → Hinzufügen. Android/Chrome/Edge: Browser-Menü → App installieren bzw. Zum Startbildschirm hinzufügen. macOS Safari: Ablage → Zum Dock hinzufügen, falls verfügbar.');
  }
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
  window.addEventListener('appinstalled',()=>{installPrompt=null;});
  // Start after every legacy patch has registered. Never alter original HTML storage.
  function start(){
    initDone=true;
    try{
      const s=state();if(s.characters[0]){if(!activateCharacter(s.characters[0]))throw Error('Neuester Charakter konnte nicht geladen werden.');}
      else track(C);
      if(s.raw!=null)mirror(s.raw,null);
      setStatus(s.characters.length?'Lokal gespeichert':'Noch kein Charakter gespeichert');
    }catch(e){track(C);volatile=true;markError(e);}
    $('pwaOpen').onclick=openPanel;$('pwaClose').onclick=()=>$('pwaPanel').close();
    $('pwaBackup').onclick=backup;$('pwaImport').onchange=e=>{const f=e.target.files?.[0];e.target.value='';if(f)importFile(f,false)};
    $('pwaRecover').onclick=()=>restoreLocal('latest');$('pwaPrevious').onclick=()=>restoreLocal('previous');
    $('pwaRaw').onclick=()=>{try{download(localStorage.getItem(HBData.KEY)??localStorage.getItem(HBData.LEGACY)??'[]','Heldenbogen_Rohdaten.json')}catch(e){notice('Rohdaten nicht verfügbar',errText(e));}};
    $('pwaInstall').onclick=installHint;$('pwaCheck').onclick=()=>checkUpdate(true);$('pwaUpdate').onclick=doUpdate;
    $('pwaPersist').onclick=async()=>{try{const ok=await navigator.storage?.persist?.();notice('Browserspeicher',ok?'Der Browser hat dauerhaften Speicher gewährt. Eine externe JSON-Sicherung bleibt trotzdem erforderlich.':'Dauerhafter Speicher wurde nicht gewährt oder wird nicht unterstützt. Exportiere regelmäßig deine Charaktere.')}catch{notice('Browserspeicher','Dauerhafter Speicher ist hier nicht verfügbar.')}};
    document.addEventListener('input',schedule);document.addEventListener('change',schedule);document.addEventListener('click',schedule);
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else {checkUpdate();checkCache();}});
    window.addEventListener('online',()=>{checkUpdate(true);checkCache()});
    window.addEventListener('storage',e=>{if(e.key===HBData.KEY){try{const latest=fresh(),old=latest.characters.find(x=>x.id===loadedId);if((old?.updatedAt||null)!==loadedRevision)markError(Error('Charakter in anderem Fenster geändert. Bitte exportieren und neu laden.'));}catch(e){markError(e)}if($('pwaPanel').open)populateList()}});
    if(navigator.storage?.estimate)navigator.storage.estimate().then(({usage,quota})=>{if(Number.isFinite(usage)&&Number.isFinite(quota)&&quota>0)$('pwaSpace').textContent='Vom Browser geschätzter Speicher: '+(usage/1048576).toFixed(1)+' MiB genutzt.'}).catch(()=>{});
    const syncTheme=()=>{const color=getComputedStyle(document.documentElement).getPropertyValue('--gc-ui-bg').trim()||'#050a12';document.querySelector('meta[name=theme-color]').content=color};
    syncTheme();document.getElementById('gemPicker').addEventListener('click',syncTheme);
    setupWorker();
  }
  // The script is last in the body. PWA data API is also exposed before legacy init via
  // lightweight wrappers that are only called by user actions after start.
  start();
})();

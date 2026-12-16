/* Heldenbogen PWA 1.0 — locally stored, versioned data adapter.
 * Character JSON remains extended-compatible with 2.1; no rules implemented here. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HBData = api;
})(typeof globalThis === 'object' ? globalThis : this, function() {
  'use strict';
  const KEY = 'ritterkorn-dnd-charaktermanager-v1';
  const LEGACY = 'ritterkorn-char-sheet-layout-v2';
  const FORMAT = 'ritterkorn-heldenbogen-backup';
  const THEME = 'ritterkorn.gemstone';
  const MAX_FILE = 32 * 1024 * 1024, MAX_IMAGE = 8 * 1024 * 1024;
  const abilities = ['strength','dexterity','constitution','intelligence','wisdom','charisma'];
  const forbidden = new Set(['__proto__','constructor','prototype','toString','valueOf','hasOwnProperty','isPrototypeOf','propertyIsEnumerable','toLocaleString','__defineGetter__','__defineSetter__','__lookupGetter__','__lookupSetter__']);
  const plain = o => !!o && typeof o === 'object' && !Array.isArray(o) && (Object.getPrototypeOf(o) === Object.prototype || Object.getPrototypeOf(o) === null);
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const fail = msg => { throw new Error(msg); };
  const clone = v => JSON.parse(JSON.stringify(v));
  function inspect(value, depth=0, budget={nodes:0}) {
    if (++budget.nodes > 300000 || depth > 30) fail('Die Datenstruktur ist zu groß oder zu tief verschachtelt.');
    if (value === null || typeof value === 'boolean') return;
    if (typeof value === 'number') { if (!Number.isFinite(value) || Math.abs(value)>Number.MAX_SAFE_INTEGER) fail('Ungültige Zahl.'); return; }
    if (typeof value === 'string') {
      if (forbidden.has(value)) fail('Unsicherer Schlüsselwert.');
      if (value.length > MAX_IMAGE) fail('Ein Text oder Bild ist zu groß.');
      // Active HTML is never part of a 2.1 export. Plain text, punctuation and umlauts remain legal.
      if (/<\s*\/?\s*(?:script|iframe|object|embed|svg|math|base|meta|link|style|form|img|video|audio|input|button|a|div|span|textarea|select)\b/i.test(value) ||
          /<[^>]+\bon[a-z]+\s*=/i.test(value) || /^\s*javascript\s*:/i.test(value)) fail('Aktiver HTML-/JavaScript-Inhalt ist in Charakterdateien nicht zulässig.');
      return;
    }
    if (Array.isArray(value)) { if(value.length>10000)fail('Zu viele Einträge.'); value.forEach(v=>inspect(v,depth+1,budget));return; }
    if (!plain(value)) fail('Ungültiges Objekt.');
    for (const [k,v] of Object.entries(value)) {
      if(forbidden.has(k) || k.length>512 || /[<>\u0000-\u001f]/.test(k))fail('Unsicherer Objektschlüssel.');
      inspect(v,depth+1,budget);
    }
  }
  function text(v,k) { if(typeof v!=='string')fail(k+': Text erwartet.'); return v; }
  function num(v,k,min=-Number.MAX_SAFE_INTEGER,max=Number.MAX_SAFE_INTEGER) {
    if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail(k+': Ungültiger Zahlenwert.');return v;
  }
  function obj(v,k){if(!plain(v))fail(k+': Objekt erwartet.');return v}
  function arr(v,k){if(!Array.isArray(v))fail(k+': Liste erwartet.');return v}
  function image(v,k){
    if(v===''||v==null)return;
    const match=typeof v==='string'&&v.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if(!match||v.length>MAX_IMAGE||match[2].length%4!==0)fail(k+': Ungültiges eingebettetes Bild.');
    let prefix;try{prefix=atob(match[2].slice(0,24));}catch{fail(k+': Ungültige Bildkodierung.');}
    const ok=match[1]==='png'?prefix.startsWith('\x89PNG\r\n\x1a\n'):match[1]==='jpeg'?prefix.startsWith('\xff\xd8\xff'):prefix.startsWith('RIFF')&&prefix.slice(8,12)==='WEBP';
    if(!ok)fail(k+': Bildformat stimmt nicht mit dem Dateiinhalt überein.');
  }
  function crop(v,k){ if(v==null)return;obj(v,k);for(const n of ['x','y','zoom'])if(own(v,n))num(v[n],k+'.'+n,0,20); }
  function strings(v,k){arr(v,k).forEach(x=>text(x,k))}
  function character(raw, defaults) {
    inspect(raw); obj(raw,'Charakter'); obj(raw.abilities,'Attribute');
    for(const a of abilities)if(own(raw.abilities,a))num(raw.abilities[a],a,1,30);
    if(!abilities.every(a=>own(raw.abilities,a)))fail('Die sechs Attribute müssen vorhanden sein.');
    const d=defaults();
    const c={...d,...clone(raw),abilities:{...d.abilities,...raw.abilities}};
    if(!c.id)c.id=d.id;
    text(c.id,'ID'); if(c.id.length>200)fail('Ungültige Charakter-ID.');
    for(const k of ['name','className','classText','background','player','species','alignment','initiative','speed','hitDice','featuresText','equipment','spellClass','spellAbility','logText']) text(c[k],k);
    if(own(raw,'gender'))text(c.gender,'gender');
    if(c.background!==''&&typeof BACKGROUND_OPTIONS!=='undefined'&&!BACKGROUND_OPTIONS.includes(c.background))fail('Unbekannter Hintergrund.');
    if(c.alignment!==''&&typeof ALIGNMENT_OPTIONS!=='undefined'&&!ALIGNMENT_OPTIONS.includes(c.alignment))fail('Unbekannte Gesinnung.');
    if(own(raw,'className')&&c.className!==''&&typeof CLASS_OPTIONS!=='undefined'&&!CLASS_OPTIONS.includes(c.className))fail('Unbekannte Klasse; Originaldatei sicher aufbewahren.');
    if(own(raw,'species')&&c.species!==''&&typeof SPECIES_OPTIONS!=='undefined'&&!SPECIES_OPTIONS.includes(c.species))fail('Unbekannte Spezies; Originaldatei sicher aufbewahren.');
    num(c.xp,'xp',0);for(const k of ['hpMax','hpCurrent','hpTemp'])num(c[k],k);
    num(c.level,'Stufe',1,20);if(!Number.isInteger(c.level))fail('Stufe muss ganzzahlig sein.');
    num(c.ac,'Rüstungsklasse',0);
    if(typeof c.inspiration!=='boolean')fail('Inspiration: Wahrheitswert erwartet.');
    for(const k of ['skillProf','saveProf','expertise','feats'])strings(c[k],k);
    for(const k of ['deathSuccess','deathFail'])if(arr(c[k],k).length!==3||c[k].some(x=>typeof x!=='boolean'))fail(k+': Drei Wahrheitswerte erwartet.');
    c.details={...d.details,...obj(c.details,'Persönliche Details')};
    for(const k of ['age','height','weight','eyes','skin','hair','backstory','appearance','sessionNotes','manner','temper','goals','bonds'])if(own(c.details,k)&&c.details[k]!=null)text(c.details[k],k);
    c.coins={...d.coins,...obj(c.coins,'Münzen')};
    for(const k of ['cp','sp','gp','pp','ep'])if(own(c.coins,k))num(c.coins[k],k,0);
    obj(c.featEffects,'Talenteffekte');obj(c.originBonuses,'Herkunftsboni');
    c.inventory=c.inventory==null?[]:arr(c.inventory,'Inventar');
    c.inventory.forEach((v,i)=>{
      obj(v,'Gegenstand '+i);
      for(const k of ['name','iconKey','category','note','equipType','equipped','gridId','unit','walletCoin'])if(own(v,k)&&v[k]!=null)text(v[k],k);
      for(const k of ['qty','weight','w','h','x','y'])if(own(v,k)&&v[k]!=null)num(v[k],k,k==='x'||k==='y'?-100:0);
      if(v.customArt!=null){obj(v.customArt,'Eigenes Icon');image(v.customArt.icon,'Icon');image(v.customArt.source,'Iconquelle');crop(v.customArt.crop,'Iconausschnitt');}
    });
    arr(c.attacks,'Angriffe').forEach(v=>{obj(v,'Angriff');for(const k of ['name','bonus','damage'])if(own(v,k))text(v[k],k);});
    obj(c.spells,'Zauber');for(const [k,v] of Object.entries(c.spells)){
      if(!/^[0-9]$/.test(k))fail('Ungültiger Zaubergrad.');
      obj(v,'Zaubergrad');if(own(v,'selected'))strings(v.selected,'Zauberauswahl');
      for(const f of ['slots','text'])if(own(v,f))text(v[f],f);
    }
    if(c.grimoire!=null){
      obj(c.grimoire,'Grimoire');
      for(const k of ['pages','copied'])if(own(c.grimoire,k))strings(c.grimoire[k],k);
      for(const k of ['via','featureNotes'])if(own(c.grimoire,k)){obj(c.grimoire[k],k);for(const v of Object.values(c.grimoire[k]))text(v,k);}
      for(const [k,v] of Object.entries(c.grimoire))if(!['pages','copied','via','featureNotes'].includes(k)&&v!=null&&!['string','number','boolean'].includes(typeof v))fail('Ungültige Grimoire-Wahl: '+k);
      for(const k of ['elf'])if(own(c.grimoire,k)&&typeof c.grimoire[k]!=='string'&&typeof c.grimoire[k]!=='number')fail('Ungültige Grimoire-Wahl.');
    }
    if(c.startProfile!=null){
      obj(c.startProfile,'Startprofil');
      for(const k of ['languages','weapons'])if(own(c.startProfile,k))strings(c.startProfile[k],k);
      if(own(c.startProfile,'extra'))arr(c.startProfile.extra,'Startentscheidungen').forEach(x=>{if(!Array.isArray(x)||x.length!==2||x.some(v=>typeof v!=='string'))fail('Ungültige Startentscheidung.');});
    }
    image(c.portrait,'Porträt');image(c.portraitSource,'Porträtquelle');crop(c.portraitCrop,'Porträtausschnitt');
    return c;
  }
  function collection(raw,defaults) {
    const list=arr(raw,'Charakterliste');if(list.length>10000)fail('Zu viele Charaktere.');
    const seen=new Set();return list.map(x=>{const c=character(x,defaults);if(seen.has(c.id))fail('Doppelte Charakter-ID in der Sicherung.');seen.add(c.id);return c;});
  }
  function read(store,defaults) {
    const primary=store.getItem(KEY), legacy=primary==null?store.getItem(LEGACY):null;
    const raw=primary??legacy;
    const list=raw==null?[]:collection(JSON.parse(raw),defaults);
    return {raw,primary,characters:list,legacy:primary==null&&legacy!=null};
  }
  function fingerprint(c){const copy={...c};delete copy.updatedAt;return JSON.stringify(copy);}
  function merge(existing,incoming,newId) {
    const list=existing.map(clone), collisions=[];
    for(const c0 of incoming){const c=clone(c0),old=list.find(x=>x.id===c.id);
      if(old){if(fingerprint(old)===fingerprint(c))continue;collisions.push(c.name);c.id=newId();}
      list.unshift(c);
    }return {characters:list,collisions};
  }
  function parseFile(raw,defaults) {
    if(typeof raw!=='string'||raw.length>MAX_FILE)fail('Die Datei ist zu groß.');
    const data=JSON.parse(raw);inspect(data);
    if(Array.isArray(data))return {characters:collection(data,defaults),theme:null};
    if(plain(data)&&data.format===FORMAT){
      if(data.schema!==1)fail('Diese Sicherung gehört zu einer nicht unterstützten Version.');
      const theme=['Sapphire','Bloodstone','Emerald','Obsidian'].includes(data.theme)?data.theme:null;
      return {characters:collection(data.characters,defaults),theme};
    }
    return {characters:[character(data,defaults)],theme:null};
  }
  function envelope(characters,theme){return {format:FORMAT,schema:1,appVersion:'1.0.0',createdAt:new Date().toISOString(),theme,characters};}
  // Atomic localStorage replacement; the older value survives quota errors.
  function write(store,characters,expectedPrimary){if(store.getItem(KEY)!==expectedPrimary)fail('Ein anderes Fenster hat die Charakterliste geändert. Bitte neu laden oder exportieren.'); const raw=JSON.stringify(characters);store.setItem(KEY,raw);return raw;}
  // IndexedDB holds two snapshots, separate from the primary localStorage value.
  let dbPromise, mirrorQueue=Promise.resolve();
  function db(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      if(typeof indexedDB==='undefined')return reject(Error('IndexedDB nicht verfügbar.'));
      const r=indexedDB.open('ritterkorn-pwa-sicherungen',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');
      r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();dbPromise=null};resolve(r.result)};
      r.onerror=()=>{dbPromise=null;reject(r.error)};
      r.onblocked=()=>{dbPromise=null;reject(Error('Sicherung in einem anderen Fenster geöffnet.'))};
    });return dbPromise;
  }
  function mirror(raw,previousRaw) {
    const run=async()=>{const d=await db();await new Promise((ok,no)=>{
      const tx=d.transaction('snapshots','readwrite'),s=tx.objectStore('snapshots');
      if(previousRaw!=null&&previousRaw!==raw)s.put({raw:previousRaw,date:new Date().toISOString()},'previous');
      s.put({raw,date:new Date().toISOString()},'latest');
      tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);
    })};
    mirrorQueue=mirrorQueue.catch(()=>{}).then(run);return mirrorQueue;
  }
  async function recover(key='latest'){
    const d=await db();return new Promise((ok,no)=>{const r=d.transaction('snapshots').objectStore('snapshots').get(key);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>no(r.error)});
  }
  return {KEY,LEGACY,THEME,FORMAT,MAX_FILE,inspect,character,collection,read,write,fingerprint,merge,parseFile,envelope,mirror,recover};
});

/* Explicit event dispatch replaces the original inline event attributes.
 * No eval, dynamic code generation or event-handler HTML required. */
(() => {
  function action(e){
    const t=e.target.closest?.('[data-hb-'+e.type+']');if(!t)return;
    const a=t.dataset['hb'+e.type[0].toUpperCase()+e.type.slice(1)];
    const i=Number(t.dataset.hbIndex),level=Number(t.dataset.hbLevel);
    if(a==='load-close')loadDialog.close();
    else if(a==='level-close')levelDialog.close();
    else if(a==='spell-remove'&&Number.isInteger(level)&&level>=0&&level<=9&&Number.isInteger(i)&&i>=0)removeSelectedSpell(level,i);
    else if(a==='spell-help'&&Number.isInteger(level)&&level>=0&&level<=9)updateSpellHelp(level);
    else if(a==='spell-add'&&Number.isInteger(level)&&level>=0&&level<=9)addSelectedSpell(level);
    else if(a==='save-toggle'&&AB.some(([id])=>id===t.dataset.hbAbility))togSave(t.dataset.hbAbility);
    else if(a==='attack-render')renderAttacks();
    else if(a==='attack-remove'&&Number.isInteger(i)&&i>=0&&i<C.attacks.length){C.attacks.splice(i,1);renderAttacks();}
    else if(['attack-name','attack-bonus','attack-damage'].includes(a)&&Number.isInteger(i)&&i>=0&&i<C.attacks.length){
      const k=a.slice(7),attack=C.attacks[i];attack[k]=t.value;
      if(k==='bonus')attack.autoBonus=false;
      else if(attack.autoBonus!==false){attack.bonus='';attack.autoBonus=true;}
    }
    else if(a==='legacy-load'){loadDialog.close();window.HBPWA.open();}
  }
  for(const type of ['click','input','change','blur'])document.addEventListener(type,action,true);
})();

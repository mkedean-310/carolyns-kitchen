(function(){
'use strict';
var DATA=null, BY={}, SECBY={}, METBY={}, GBY={};
var SIZES=['normal','large','xl','xxl'];
var mem={};
var store={
  get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:JSON.parse(v);}catch(e){return (k in mem)?mem[k]:d;}},
  set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){mem[k]=v;}}
};
var favs=store.get('ck_favs',{});          // id -> true
var deleted=store.get('ck_deleted',{});    // id -> timestamp
var sizeIdx=store.get('ck_size',1);
var filter=store.get('ck_filter','all');
var $app=document.getElementById('app');
var $modal=document.getElementById('modal');
var $toast=document.getElementById('toast');
var $back=document.getElementById('backBtn');
var wl=null, onRecipe=false, toastT=null;

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function applySize(){document.body.className='size-'+SIZES[sizeIdx];}
function toast(msg){$toast.textContent=msg;$toast.hidden=false;clearTimeout(toastT);toastT=setTimeout(function(){$toast.hidden=true;},2600);}
function live(){return DATA.recipes.filter(function(r){return !deleted[r.id];});}
function isFav(id){return !!favs[id];}
function saveFavs(){store.set('ck_favs',favs);}
function saveDel(){store.set('ck_deleted',deleted);}
function byTitle(a,b){return a.title.toLowerCase()<b.title.toLowerCase()?-1:(a.title.toLowerCase()>b.title.toLowerCase()?1:0);}
function kindLabel(r){return r.kind==='link'?'<span class="badge b-link">Online link</span>':(r.kind==='partial'?'<span class="badge b-full">Ingredients only</span>':'<span class="badge b-full">Full recipe</span>');}
function dupBadge(r){return (r.dupGroup&&GBY[r.dupGroup]&&GBY[r.dupGroup].members.filter(function(i){return !deleted[i];}).length>1)?'<span class="badge b-dup">Similar</span>':'';}
function photoBadge(r){return (r.images&&r.images.length)?'<span class="badge b-photo">Photo</span>':'';}

// ---------- rows ----------
function rowHTML(r,showSec){
  var sub=kindLabel(r)+photoBadge(r)+dupBadge(r);
  if(r.kind==='link'&&r.source&&r.source.name) sub+=esc(r.source.name);
  if(showSec&&SECBY[r.section]) sub+=(r.kind==='link'&&r.source&&r.source.name?' · ':'')+esc(SECBY[r.section].name);
  var f=isFav(r.id);
  return '<li class="row" data-id="'+esc(r.id)+'"><a class="main" href="#/r/'+encodeURIComponent(r.id)+'"><div class="t">'+esc(r.title)+'</div><div class="s">'+sub+'</div></a>'+
   '<button class="star'+(f?' on':'')+'" data-star="'+esc(r.id)+'" aria-label="'+(f?'Remove from favorites':'Add to favorites')+'" aria-pressed="'+f+'">'+(f?'\u2605':'\u2606')+'</button></li>';
}
function bindStars(root){
  var bs=root.querySelectorAll('[data-star]');
  for(var i=0;i<bs.length;i++){bs[i].addEventListener('click',function(e){e.preventDefault();toggleFav(this.getAttribute('data-star'),this);});}
}
function toggleFav(id,btn){
  if(favs[id]){delete favs[id];toast('Removed from Favorites');}else{favs[id]=true;toast('Added to Favorites \u2605');}
  saveFavs();
  var all=document.querySelectorAll('[data-star="'+id+'"],[data-bigstar="'+id+'"]');
  for(var i=0;i<all.length;i++){var b=all[i],f=isFav(id);b.classList.toggle('on',f);b.setAttribute('aria-pressed',f);b.textContent=f?'\u2605':'\u2606';}
  if(route().name==='fav'){render();}
}
function filterRecipes(list){
  if(filter==='full') return list.filter(function(r){return r.kind!=='link';});
  if(filter==='link') return list.filter(function(r){return r.kind==='link';});
  return list;
}
function chipsHTML(){
  var h='<div class="chips" role="group" aria-label="Show">';
  [['all','Everything'],['full','Full recipes'],['link','Online links']].forEach(function(c){h+='<button class="chip'+(filter===c[0]?' on':'')+'" data-filter="'+c[0]+'">'+c[1]+'</button>';});
  return h+'</div>';
}
function bindChips(){
  var cs=document.querySelectorAll('[data-filter]');
  for(var i=0;i<cs.length;i++)cs[i].addEventListener('click',function(){filter=this.getAttribute('data-filter');store.set('ck_filter',filter);render(true);});
}
function listHTML(list,groupBy,showSec){
  if(!list.length) return '<p class="empty">Nothing here yet.</p>';
  var h='',cur=null,open=false;
  list.forEach(function(r){
    var g=groupBy(r);
    if(g!==cur){if(open)h+='</ul>';h+='<div class="grp">'+esc(g)+'</div><ul class="list">';cur=g;open=true;}
    h+=rowHTML(r,showSec);
  });
  return h+(open?'</ul>':'');
}

// ---------- search ----------
function hay(r){
  if(r._h) return r._h;
  var s=[r.title,r.keepTitle,r.group,(SECBY[r.section]||{}).name,r.summary,r.preview,(r.notes||[]).join(' ')];
  (r.ingredients||[]).forEach(function(g){s.push(g.heading||'');s.push((g.items||[]).join(' '));});
  r._h=s.join(' ').toLowerCase();r._t=(r.title+' '+(r.keepTitle||'')).toLowerCase();return r._h;
}
function search(q){
  var toks=q.toLowerCase().split(/\s+/).filter(Boolean);
  if(!toks.length) return [];
  var res=[];
  live().forEach(function(r){
    var h=hay(r),ok=true,inTitle=true;
    for(var i=0;i<toks.length;i++){if(h.indexOf(toks[i])<0){ok=false;break;} if(r._t.indexOf(toks[i])<0)inTitle=false;}
    if(ok) res.push({r:r,s:inTitle?0:1});
  });
  res.sort(function(a,b){return a.s-b.s||byTitle(a.r,b.r);});
  return res.map(function(x){return x.r;});
}

// ---------- routes ----------
function route(){
  var h=location.hash.replace(/^#\/?/,'');
  var p=h.split('/');
  var n=p[0]||'home';
  return {name:n,id:p[1]?decodeURIComponent(p[1]):''};
}
var scrollMap={};
function render(keepScroll){
  var rt=route(); var y=window.pageYOffset;
  onRecipe=(rt.name==='r');
  if(!onRecipe) lockOff();
  $back.hidden=(rt.name==='home');
  var fn={home:vHome,s:vSection,m:vMethod,all:vAll,fav:vFav,r:vRecipe,deleted:vDeleted,dups:vDups,help:vHelp}[rt.name]||vHome;
  fn(rt);
  document.title=rt.name==='r'&&BY[rt.id]?BY[rt.id].title+" · Carolyn's Kitchen":"Carolyn's Kitchen";
  if(keepScroll===true){window.scrollTo(0,y);}
  else{var k=location.hash||'#/';var sy=scrollMap[k]||0;window.scrollTo(0,sy);}
}
window.addEventListener('hashchange',function(){render();});
window.addEventListener('scroll',function(){scrollMap[location.hash||'#/']=window.pageYOffset;},{passive:true});

// ---------- views ----------
function standalone(){return (window.navigator.standalone===true)||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches);}
function vHome(){
  var L=live(); var favCt=L.filter(function(r){return isFav(r.id);}).length;
  var h='<input id="q" class="search" type="search" placeholder="Search recipes or ingredients\u2026" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Search recipes or ingredients">';
  h+='<div id="results"></div><div id="browse">';
  if(!standalone()&&!store.get('ck_hidehelp',false)){
    h+='<div class="note">\uD83D\uDCF2 <b>Tip:</b> Put this on your phone\u2019s home screen so it opens like an app. <a href="#/help">Show me how</a> &nbsp; <a href="#" id="hidehelp">Hide this</a></div>';
  }
  h+='<div class="tiles"><a class="tile fav wide" href="#/fav"><span class="ic">\u2605</span><span>My Favorites<span class="ct">'+favCt+' saved</span></span></a>';
  h+='<a class="tile wide" href="#/all"><span class="ic">\uD83D\uDCD6</span><span>All Recipes, A to Z<span class="ct">'+L.length+' recipes</span></span></a></div>';
  h+='<h2>By kind of food</h2><div class="tiles">';
  DATA.sections.forEach(function(s){var c=L.filter(function(r){return r.section===s.id;}).length; if(!c)return; h+='<a class="tile" href="#/s/'+s.id+'"><span class="ic">'+s.icon+'</span>'+esc(s.name)+'<span class="ct">'+c+'</span></a>';});
  h+='</div><h2>By how it\u2019s cooked</h2><div class="tiles">';
  DATA.methods.forEach(function(m){var c=L.filter(function(r){return r.methods.indexOf(m.id)>=0;}).length; if(!c)return; h+='<a class="tile" href="#/m/'+m.id+'"><span class="ic">'+m.icon+'</span>'+esc(m.name)+'<span class="ct">'+c+'</span></a>';});
  h+='</div><h2>Tidy up</h2><div class="tiles"><a class="tile" href="#/dups"><span class="ic">\uD83D\uDD01</span>Similar recipes<span class="ct">compare &amp; choose</span></a>';
  var dc=Object.keys(deleted).length;
  h+='<a class="tile" href="#/deleted"><span class="ic">\uD83D\uDDD1\uFE0F</span>Recently deleted<span class="ct">'+dc+' to restore</span></a></div>';
  h+='<p class="center small"><a href="#/help">How to put this on your phone</a></p>';
  h+='</div>';
  $app.innerHTML=h;
  var q=document.getElementById('q'); var sv=window.__lastQ||'';
  q.value=sv; if(sv) doSearch(sv);
  q.addEventListener('input',function(){window.__lastQ=this.value;doSearch(this.value);});
  q.addEventListener('keydown',function(e){if(e.key==='Enter'){this.blur();}});
  var hh=document.getElementById('hidehelp'); if(hh)hh.addEventListener('click',function(e){e.preventDefault();store.set('ck_hidehelp',true);render();});
}
function doSearch(v){
  var res=document.getElementById('results'),br=document.getElementById('browse');
  if(!v.trim()){res.innerHTML='';br.hidden=false;return;}
  br.hidden=true;
  var r=search(v);
  var h='<p class="meta">'+(r.length?r.length+' recipe'+(r.length===1?'':'s')+' found':'No recipes found. Try a shorter word.')+'</p><ul class="list">';
  r.forEach(function(x){h+=rowHTML(x,true);});
  res.innerHTML=h+'</ul>';bindStars(res);
}
function vSection(rt){
  var s=SECBY[rt.id]; if(!s){location.hash='#/';return;}
  var L=live().filter(function(r){return r.section===s.id;});
  var list=filterRecipes(L).sort(function(a,b){var ga=a.group.toLowerCase(),gb=b.group.toLowerCase();if(ga===gb)return byTitle(a,b);if(ga==='other')return 1;if(gb==='other')return -1;return ga<gb?-1:1;});
  var h='<h1>'+s.icon+' '+esc(s.name)+'</h1><p class="meta">'+L.length+' recipes \u2014 similar ones are grouped together</p>'+chipsHTML();
  h+=listHTML(list,function(r){return r.group;},false);
  $app.innerHTML=h;bindStars($app);bindChips();
}
function vMethod(rt){
  var m=METBY[rt.id]; if(!m){location.hash='#/';return;}
  var order=DATA.sections.map(function(s){return s.id;});
  var L=live().filter(function(r){return r.methods.indexOf(m.id)>=0;});
  var list=filterRecipes(L).sort(function(a,b){var d=order.indexOf(a.section)-order.indexOf(b.section);if(d)return d;var ga=a.group.toLowerCase(),gb=b.group.toLowerCase();if(ga!==gb)return ga<gb?-1:1;return byTitle(a,b);});
  var h='<h1>'+m.icon+' '+esc(m.name)+'</h1><p class="meta">'+L.length+' recipes \u2014 every Crock-Pot recipe, grouped by kind of food</p>'+chipsHTML();
  h+=listHTML(list,function(r){return SECBY[r.section].name+' \u2014 '+r.group;},false);
  $app.innerHTML=h;bindStars($app);bindChips();
}
function vAll(){
  var L=live().slice().sort(byTitle); L=filterRecipes(L);
  var h='<h1>\uD83D\uDCD6 All Recipes, A to Z</h1>'+chipsHTML();
  h+=listHTML(L,function(r){var c=r.title.charAt(0).toUpperCase();return /[A-Z]/.test(c)?c:'0\u20139';},true);
  $app.innerHTML=h;bindStars($app);bindChips();
}
function vFav(){
  var L=live().filter(function(r){return isFav(r.id);}).sort(byTitle);
  var h='<h1>\u2605 My Favorites</h1>';
  if(!L.length) h+='<p class="empty">No favorites yet.<br>Tap the \u2606 star next to any recipe to save it here.</p>';
  else {h+='<ul class="list">';L.forEach(function(r){h+=rowHTML(r,true);});h+='</ul>';}
  $app.innerHTML=h;bindStars($app);
}
function vRecipe(rt){
  var r=BY[rt.id];
  if(!r){$app.innerHTML='<p class="empty">That recipe was not found.</p><a class="btn" href="#/">Go home</a>';return;}
  if(deleted[r.id]){$app.innerHTML='<p class="empty">This recipe is in Recently Deleted.</p><button class="btn" id="rest">Restore it</button>';document.getElementById('rest').addEventListener('click',function(){restore(r.id);});return;}
  var f=isFav(r.id);
  var h='<div class="rtitle"><h1>'+esc(r.title)+'</h1><button class="bigstar'+(f?' on':'')+'" data-bigstar="'+esc(r.id)+'" aria-label="Favorite" aria-pressed="'+f+'">'+(f?'\u2605':'\u2606')+'</button></div>';
  h+='<div class="meta">'+kindLabel(r)+photoBadge(r)+esc((SECBY[r.section]||{}).name||'')+(r.group&&r.group!=='Other'?' \u00b7 '+esc(r.group):'')+(r.methods.indexOf('slow')>=0?' \u00b7 Slow cooker':'')+'</div>';
  (r.flags||[]).forEach(function(t){h+='<div class="note warn">\u26A0\uFE0F '+esc(t)+'</div>';});
  if(r.kind==='link'){
    if(r.summary) h+='<div class="preview"><b>From the website:</b> '+esc(r.summary)+'</div>';
    if(r.preview) h+='<div class="preview"><b>Preview from Instagram:</b> '+esc(r.preview)+'</div>';
    if(r.source&&r.source.url) h+='<a class="btn" target="_blank" rel="noopener" href="'+esc(r.source.url)+'">Open the full recipe online'+(r.source.name?' ('+esc(r.source.name)+')':'')+' \u2197</a><p class="small center">This one is a saved link, so you need internet to open it.</p>';
    if(r.keepTitle) h+='<p class="small">Your note was called: \u201C'+esc(r.keepTitle)+'\u201D</p>';
  }
  if(r.images&&r.images.length){
    r.images.forEach(function(im,i){h+='<img class="photo" loading="lazy" src="'+esc(im.src)+'" alt="Photo of the recipe '+(i+1)+'" data-big="'+esc(im.src)+'">';});
    h+='<p class="small center">Tap a photo to see it bigger.</p>';
  }
  if(r.ingredients&&r.ingredients.length){
    h+='<div class="card"><h2>Ingredients</h2>';
    r.ingredients.forEach(function(g){if(g.heading)h+='<h3 class="ghead">'+esc(g.heading)+'</h3>';h+='<ul class="ing">';(g.items||[]).forEach(function(it){h+='<li>'+esc(it)+'</li>';});h+='</ul>';});
    h+='<p class="small">Tap an ingredient to cross it off.</p></div>';
  }
  if(r.directions&&r.directions.length){
    h+='<div class="card"><h2>Directions</h2><ol class="steps">';r.directions.forEach(function(d){h+='<li>'+esc(d)+'</li>';});h+='</ol></div>';
  }
  (r.notes||[]).forEach(function(n){h+='<div class="note">'+esc(n)+'</div>';});
  if(r.photoNote) h+='<p class="small">'+esc(r.photoNote)+'</p>';
  if(r.kind!=='link'&&r.source&&r.source.url) h+='<p><a target="_blank" rel="noopener" href="'+esc(r.source.url)+'">Original source \u2197</a></p>';
  else if(r.kind!=='link'&&r.source&&r.source.name) h+='<p class="small">Source: '+esc(r.source.name)+'</p>';
  if(r.dupGroup&&GBY[r.dupGroup]){
    var others=GBY[r.dupGroup].members.filter(function(i){return i!==r.id&&BY[i]&&!deleted[i];});
    if(others.length){h+='<h2>Similar recipes</h2><ul class="list">';others.forEach(function(i){h+=rowHTML(BY[i],false);});h+='</ul>';}
  }
  h+='<button class="btn danger" id="delBtn">\uD83D\uDDD1\uFE0F Delete this recipe</button>';
  if('wakeLock' in navigator&&r.kind!=='link') h+='<p class="small center">Your screen will stay on while you cook.</p>';
  $app.innerHTML=h;bindStars($app);
  var bs=document.querySelector('[data-bigstar]');bs.addEventListener('click',function(){toggleFav(r.id,this);});
  var ims=document.querySelectorAll('[data-big]');for(var i=0;i<ims.length;i++)ims[i].addEventListener('click',function(){showImg(this.getAttribute('data-big'));});
  var lis=document.querySelectorAll('.ing li');for(i=0;i<lis.length;i++)lis[i].addEventListener('click',function(){this.classList.toggle('done');});
  document.getElementById('delBtn').addEventListener('click',function(){confirmDelete(r);});
  lockOn();
}
function vDeleted(){
  var ids=Object.keys(deleted).filter(function(i){return BY[i];}).sort(function(a,b){return deleted[b]-deleted[a];});
  var h='<h1>\uD83D\uDDD1\uFE0F Recently Deleted</h1><p class="meta">Deleted by mistake? Tap Restore to bring a recipe back.</p>';
  if(!ids.length) h+='<p class="empty">Nothing has been deleted.</p>';
  else{
    h+='<ul class="list">';
    ids.forEach(function(i){var r=BY[i],d=new Date(deleted[i]);h+='<li class="row"><div class="main" style="padding:12px"><div class="t">'+esc(r.title)+'</div><div class="s">Deleted '+d.toLocaleDateString()+'</div></div><button class="btn small" style="width:auto;margin:8px;flex:0 0 auto" data-restore="'+esc(i)+'">Restore</button></li>';});
    h+='</ul>';
  }
  $app.innerHTML=h;
  var bs=document.querySelectorAll('[data-restore]');for(var k=0;k<bs.length;k++)bs[k].addEventListener('click',function(){restore(this.getAttribute('data-restore'));});
}
function vDups(){
  var h='<h1>\uD83D\uDD01 Similar Recipes</h1><p class="meta">These recipes are very alike. A suggested best one is marked \u2605. To remove one, open it and tap Delete (you can always restore it).</p>';
  var n=0;
  DATA.dupGroups.forEach(function(g){
    var mem=g.members.filter(function(i){return BY[i]&&!deleted[i];});
    if(mem.length<2) return; n++;
    h+='<div class="dup"><h2>'+esc(g.label)+'</h2>'+(g.kind==='same'?'<p class="small">The same link was saved more than once.</p>':'');
    if(g.why) h+='<p class="why"><span class="best">\u2605 Suggested best: '+esc((BY[g.best]||{}).title||'')+'</span> <span class="small">('+esc(g.confidence||'')+' confidence \u2014 '+esc(g.basis||'')+')</span><br>'+esc(g.why)+'</p>';
    h+='<ul class="list">';
    mem.forEach(function(i){h+='<li class="row'+(i===g.best?' bestrow':'')+'"><a class="main" href="#/r/'+encodeURIComponent(i)+'"><div class="t">'+(i===g.best?'\u2605 ':'')+esc(BY[i].title)+'</div><div class="s">'+kindLabel(BY[i])+photoBadge(BY[i])+(BY[i].source&&BY[i].source.name?esc(BY[i].source.name):'')+'</div></a></li>';});
    h+='</ul></div>';
  });
  if(!n) h+='<p class="empty">No similar recipes left.</p>';
  $app.innerHTML=h;
}
function vHelp(){
  $app.innerHTML='<h1>Put it on your phone</h1><div class="card help"><h2>iPhone</h2><ol class="steps"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (a square with an arrow pointing up).</li><li>Scroll down and tap <b>Add to Home Screen</b>, then tap <b>Add</b>.</li></ol><h2>Android</h2><ol class="steps"><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>\u22EE</b> menu (three dots) at the top right.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>, then tap <b>Install</b>.</li></ol><p>After that, <b>Carolyn\u2019s Kitchen</b> opens from your home screen like any other app, and it works without internet (except for the \u201COnline link\u201D recipes).</p><p class="small">Your favorites and deleted recipes are saved on this phone only.</p></div>';
}

// ---------- delete / restore ----------
function showModal(html){$modal.innerHTML=html;$modal.hidden=false;}
function hideModal(){$modal.hidden=true;$modal.innerHTML='';$modal.className='modal';}
function confirmDelete(r){
  showModal('<div class="dlg" role="dialog" aria-modal="true"><h2>Delete this recipe?</h2><p><b>'+esc(r.title)+'</b></p><p>It will move to \u201CRecently deleted,\u201D where you can bring it back.</p><button class="btn danger" id="yesDel">Yes, delete it</button><button class="btn alt" id="noDel">No, keep it</button></div>');
  document.getElementById('noDel').addEventListener('click',hideModal);
  document.getElementById('yesDel').addEventListener('click',function(){
    deleted[r.id]=Date.now();saveDel();delete favs[r.id];saveFavs();hideModal();toast('Deleted. You can restore it from Recently deleted.');
    if(history.length>1)history.back();else location.hash='#/';
  });
}
function restore(id){delete deleted[id];saveDel();toast('Restored \u2713');render(true);}
function showImg(src){
  $modal.className='modal imgmodal';
  $modal.innerHTML='<button class="hbtn close" id="closeImg" style="background:#b5472f">Close \u2715</button><img src="'+esc(src)+'" alt="Recipe photo, large">';
  $modal.hidden=false;
  document.getElementById('closeImg').addEventListener('click',hideModal);
}
$modal.addEventListener('click',function(e){if(e.target===$modal)hideModal();});
document.addEventListener('keydown',function(e){if(e.key==='Escape')hideModal();});

// ---------- wake lock ----------
function lockOn(){
  if(!('wakeLock' in navigator)||wl)return;
  try{navigator.wakeLock.request('screen').then(function(l){wl=l;l.addEventListener('release',function(){wl=null;});}).catch(function(){});}catch(e){}
}
function lockOff(){if(wl){try{wl.release();}catch(e){}wl=null;}}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&onRecipe)lockOn();});

// ---------- header ----------
document.getElementById('sizeUp').addEventListener('click',function(){if(sizeIdx<SIZES.length-1){sizeIdx++;store.set('ck_size',sizeIdx);applySize();}else toast('That is the biggest size');});
document.getElementById('sizeDown').addEventListener('click',function(){if(sizeIdx>0){sizeIdx--;store.set('ck_size',sizeIdx);applySize();}else toast('That is the smallest size');});
$back.addEventListener('click',function(){if(history.length>1)history.back();else location.hash='#/';});
applySize();

// ---------- start ----------
function start(d){
  DATA=d; d.recipes.forEach(function(r){BY[r.id]=r;}); d.sections.forEach(function(s){SECBY[s.id]=s;}); d.methods.forEach(function(m){METBY[m.id]=m;}); d.dupGroups.forEach(function(g){GBY[g.id]=g;});
  render();
}
fetch('recipes.json',{cache:'no-cache'}).then(function(r){return r.json();}).then(start).catch(function(){
  $app.innerHTML='<p class="empty">Could not load the recipes. Please check your internet connection and try again.</p>';
});
if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){});});}
if(navigator.storage&&navigator.storage.persist){try{navigator.storage.persist();}catch(e){}}
})();

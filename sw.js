var VERSION='ck-v2';
var SHELL=['./','index.html','style.css','app.js','manifest.webmanifest','recipes.json','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(VERSION).then(function(c){
    return c.addAll(SHELL).then(function(){return fetch('recipes.json').then(function(r){return r.json();});}).then(function(d){
      var imgs=[];d.recipes.forEach(function(r){(r.images||[]).forEach(function(i){if(imgs.indexOf(i.src)<0)imgs.push(i.src);});});
      return Promise.all(imgs.map(function(u){return c.add(u).catch(function(){});}));
    });
  }).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==VERSION;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url=new URL(req.url);
  if(url.origin!==location.origin)return;
  // recipes.json: network first (picks up updates), fall back to cache
  if(url.pathname.slice(-12)==='recipes.json'){
    e.respondWith(fetch(req).then(function(r){var cp=r.clone();caches.open(VERSION).then(function(c){c.put(req,cp);});return r;}).catch(function(){return caches.match(req);}));
    return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(function(hit){
    return hit||fetch(req).then(function(r){var cp=r.clone();caches.open(VERSION).then(function(c){c.put(req,cp);});return r;}).catch(function(){if(req.mode==='navigate')return caches.match('index.html');});
  }));
});

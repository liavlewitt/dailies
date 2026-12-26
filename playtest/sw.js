// Serves the unlocked games from this device. Without them, back to the password.
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('fetch',e=>{
  const u=new URL(e.request.url),root=new URL('./',location).href;if(!u.href.startsWith(root+'all/'))return;
  e.respondWith((async()=>{
    const path=u.origin+u.pathname+(u.pathname.endsWith('/')?'index.html':''),r=await caches.match(path);
    return r||(e.request.mode==='navigate'?Response.redirect(root):new Response('',{status:404}));
  })());
});

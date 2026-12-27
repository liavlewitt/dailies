// This page moved to /youtest/. A device that still has the old worker drops it here.
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(registration.unregister()));

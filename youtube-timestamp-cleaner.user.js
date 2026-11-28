// ==UserScript==
 // @name         YouTube Timestamp Cleaner
 // @description  Remove timestamps after YouTube's native seek
 // @namespace    https://tampermonkey.net/
 // @version      1.3
 // @match        https://www.youtube.com/*
 // @match        https://youtube.com/*
 // @run-at       document-start
 // @grant        none
 // @downloadURL  https://raw.githubusercontent.com/Pipyakas/youtube-userscripts/main/youtube-timestamp-cleaner.user.js
 // @updateURL    https://raw.githubusercontent.com/Pipyakas/youtube-userscripts/main/youtube-timestamp-cleaner.user.js
 // ==/UserScript==

 (() => {
   'use strict';

   function seconds(t) {
     if (/^\d+(?::\d{1,2}){1,2}$/.test(t)) {
       return t.split(':').reduce((s, n) => s * 60 + +n, 0);
     }

     if (/^\d+(?:\.\d+)?$/.test(t)) return +t;

     const m = t.match(
       /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s?)?$/
     );

     return m && m.slice(1).some(Boolean)
       ? +(m[1] || 0) * 3600 + +(m[2] || 0) * 60 + +(m[3] || 0)
       : NaN;
   }

   let watcher = null;
   let target = null;

   function stop() {
     watcher?.abort();
     watcher = null;
     target = null;
   }

   function check() {
     if (!target) return;

     const url = new URL(location.href);
     if (url.pathname !== '/watch' ||
         url.searchParams.get('v') !== target.id) return;

     if (!url.searchParams.has('t')) {
       stop();
       return;
     }

     const player = document.getElementById('movie_player');
     const video = player?.querySelector('video.html5-main-video');

     if (player?.getVideoData?.()?.video_id !== target.id ||
         !video ||
         Math.abs(video.currentTime - target.time) > 1) return;

     url.searchParams.delete('t');
     history.replaceState(history.state, '', url.href);
     stop();
   }

   function watch(url) {
     const t = url.searchParams.get('t');
     const time = t === null ? NaN : seconds(t);

     if (url.pathname !== '/watch' ||
         !url.searchParams.get('v') ||
         !Number.isFinite(time)) return;

     stop();
     target = { id: url.searchParams.get('v'), time };
     watcher = new AbortController();

     const signal = watcher.signal;
     document.addEventListener('yt-navigate-finish', check, { signal });
     document.addEventListener('seeked', check, { capture: true, signal });
     document.addEventListener('timeupdate', check, { capture: true, signal });
     document.addEventListener('loadedmetadata', check, { capture: true, signal });
     document.addEventListener('DOMContentLoaded', check, { signal });

     check();
   }

   document.addEventListener('click', (event) => {
     if (event.button !== 0 ||
         event.ctrlKey || event.shiftKey ||
         event.altKey || event.metaKey) return;

     const link = event.target.closest?.('a[href]');
     if (!link || link.target === '_blank') return;

     stop();

     const url = new URL(link.href);
     if (url.origin !== location.origin) return;

     watch(url);
   }, true);

   // Handle externally opened URLs and initial page loads.
   watch(new URL(location.href));
 })();

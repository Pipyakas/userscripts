// ==UserScript==
// @name         YouTube Reverse Playlist
// @description  Reverse playlist display and playback order
// @namespace    https://tampermonkey.net/
// @version      1.2
// @match        https://www.youtube.com/*
// @run-at       document-start
// @grant        none
// @noframes
// @downloadURL  https://raw.githubusercontent.com/Pipyakas/youtube-userscripts/main/youtube-reverse-playlist.user.js
// @updateURL    https://raw.githubusercontent.com/Pipyakas/youtube-userscripts/main/youtube-reverse-playlist.user.js
// ==/UserScript==

(() => {
  'use strict';

  const CLASS = 'ytpl-reversed';
  const WRAP_ID = 'ytpl-reverse-wrap';
  const BUTTON_ID = 'ytpl-reverse-button';
  const STORAGE_PREFIX = 'ytpl-reverse:';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const style = document.createElement('style');
  style.textContent = `
    html.${CLASS} ytd-playlist-panel-renderer #playlist #contents {
      display: flex !important;
      flex-direction: column-reverse !important;
    }

    #${WRAP_ID} {
      display: flex !important;
      flex: 0 0 40px !important;
      align-items: center !important;
      justify-content: center !important;
      width: 40px !important;
      min-width: 40px !important;
      height: 40px !important;
      margin: 0 2px !important;
      padding: 0 !important;
      box-sizing: border-box !important;
    }

    #${WRAP_ID}[hidden] { display: none !important; }

    #${BUTTON_ID} {
      appearance: none !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      box-sizing: border-box !important;
      width: 40px !important;
      min-width: 40px !important;
      height: 40px !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 50% !important;
      background: transparent !important;
      color: var(--yt-spec-text-primary, #f1f1f1) !important;
      cursor: pointer !important;
    }

    #${BUTTON_ID} svg {
      display: block !important;
      width: 24px !important;
      height: 24px !important;
      fill: none !important;
      stroke: currentColor !important;
      pointer-events: none !important;
    }

    #${BUTTON_ID}:hover {
      background: var(--yt-spec-10-percent-layer, rgba(255,255,255,.1)) !important;
    }

    #${BUTTON_ID}[aria-pressed="true"] {
      color: var(--yt-spec-call-to-action, #3ea6ff) !important;
    }
  `;
  document.documentElement.appendChild(style);

  let listId = '';
  let reversed = false;
  let wrapper = null;
  let button = null;
  let trackedVideo = null;
  let autoAdvanceArmed = false;
  let ensureQueued = false;

  function getListId() {
    if (location.pathname !== '/watch') return '';
    return new URL(location.href).searchParams.get('list') || '';
  }

  function readPreference(id) {
    try {
      return !!id && localStorage.getItem(STORAGE_PREFIX + id) === '1';
    } catch {
      return false;
    }
  }

  function savePreference(id, value) {
    try {
      if (value) localStorage.setItem(STORAGE_PREFIX + id, '1');
      else localStorage.removeItem(STORAGE_PREFIX + id);
    } catch {
      // Continue without persistence if storage is unavailable.
    }
  }

  function getPlayerRoot() {
    return document.getElementById('movie_player') ||
      document.querySelector('.html5-video-player');
  }

  function isFullscreen() {
    const root = getPlayerRoot();
    return !!document.fullscreenElement ||
      !!root?.classList.contains('ytp-fullscreen');
  }

  function syncState() {
    listId = getListId();
    reversed = readPreference(listId);

    document.documentElement.classList.toggle(
      CLASS,
      !!listId && reversed
    );

    if (button) {
      const label = reversed
        ? 'Restore original playlist order'
        : 'Reverse playlist order';

      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      button.setAttribute('aria-pressed', String(reversed));
    }

    if (wrapper) wrapper.hidden = !listId;
  }

  function getPlaylistPanel() {
    const panels = [
      ...document.querySelectorAll('ytd-playlist-panel-renderer')
    ];

    return panels.find(panel =>
      panel.offsetParent !== null &&
      panel.querySelector('#playlist-action-menu') &&
      panel.querySelector('ytd-playlist-panel-video-renderer[selected]')
    ) || panels.find(panel =>
      panel.querySelector('ytd-playlist-panel-video-renderer[selected]')
    ) || panels.find(panel =>
      panel.querySelector('#playlist-action-menu')
    ) || panels[0] || null;
  }

  function getButtonHost(panel) {
    if (!panel) return null;

    // Target the playlist action row, not the player's control toolbar.
    return panel.querySelector(
      'div#playlist-action-menu > .ytd-playlist-panel-renderer > div#top-level-buttons-computed'
    ) || panel.querySelector(
      '#playlist-action-menu #top-level-buttons-computed'
    );
  }

  function directChildWithin(host, element) {
    let current = element;

    while (current && current.parentElement !== host) {
      current = current.parentElement;
    }

    return current?.parentElement === host ? current : null;
  }

  function createButton() {
    wrapper = document.createElement('div');
    wrapper.id = WRAP_ID;
    wrapper.hidden = true;

    button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute(
      'd',
      'M7 4v16m0 0-3-4m3 4 3-4M17 20V4m0 0-3 4m3-4 3 4'
    );
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');

    svg.appendChild(path);
    button.appendChild(svg);
    wrapper.appendChild(button);

    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();

      if (!listId) return;

      reversed = !reversed;
      savePreference(listId, reversed);
      syncState();
    });
  }

  function placeButton(host, panel) {
    if (!wrapper) createButton();
    if (wrapper.parentElement === host) return;

    const loopControl = panel.querySelector(
      '#playlist-action-menu ytd-playlist-loop-button-renderer, ' +
      '#playlist-action-menu [aria-label*="loop" i]'
    );

    const shuffleControl = panel.querySelector(
      '#playlist-action-menu [aria-label*="shuffle" i]'
    );

    const reference =
      directChildWithin(host, loopControl) ||
      directChildWithin(host, shuffleControl);

    if (reference) reference.after(wrapper);
    else host.appendChild(wrapper);
  }

  function ensureButton() {
    syncState();

    // Avoid changing the playlist toolbar while the player is fullscreen.
    if (!listId || isFullscreen()) {
      wrapper?.remove();
      return;
    }

    const panel = getPlaylistPanel();
    const host = getButtonHost(panel);
    if (!host) return;

    placeButton(host, panel);
    syncState();
  }

  function scheduleEnsureButton() {
    if (ensureQueued) return;
    ensureQueued = true;

    requestAnimationFrame(() => {
      ensureQueued = false;
      ensureButton();
    });
  }

  function getSelectedItem(panel = getPlaylistPanel()) {
    return panel?.querySelector(
      'ytd-playlist-panel-video-renderer[selected], ' +
      'ytd-playlist-panel-video-renderer[aria-selected="true"]'
    ) || null;
  }

  function getAdjacentItem(item, direction) {
    if (!item) return null;

    // In reversed mode, the previous DOM sibling is the next video.
    let sibling = direction === 'next'
      ? item.previousElementSibling
      : item.nextElementSibling;

    while (sibling) {
      if (sibling.matches('ytd-playlist-panel-video-renderer')) {
        return sibling;
      }

      sibling = direction === 'next'
        ? sibling.previousElementSibling
        : sibling.nextElementSibling;
    }

    return null;
  }

  function getItemLink(item) {
    return item?.querySelector(
      'a#wc-endpoint, a#video-title, a[href*="/watch"], a#thumbnail'
    ) || null;
  }

  function move(direction) {
    if (!reversed || !listId) return false;

    const selected = getSelectedItem();

    if (selected) {
      const target = getAdjacentItem(selected, direction);

      if (!target) {
        // Stop at the end rather than advancing in YouTube's original order.
        if (direction === 'next') {
          document.querySelector('video.html5-main-video')?.pause();
        }

        return true;
      }

      const link = getItemLink(target);
      if (!link) return false;

      link.click();
      return true;
    }

    // Fallback if YouTube temporarily removes the playlist DOM.
    const player = getPlayerRoot();
    const playlist = player?.getPlaylist?.();
    const index = player?.getPlaylistIndex?.();

    if (
      Number.isInteger(index) &&
      index >= 0 &&
      Array.isArray(playlist) &&
      typeof player?.playVideoAt === 'function'
    ) {
      const targetIndex = index + (direction === 'next' ? -1 : 1);

      if (targetIndex < 0 || targetIndex >= playlist.length) {
        if (direction === 'next') player.pauseVideo?.();
        return true;
      }

      player.playVideoAt(targetIndex);
      return true;
    }

    return false;
  }

  // Reverse only the player's Next and Previous controls.
  document.addEventListener('click', event => {
    if (!reversed || !listId) return;

    const control = event.target.closest?.(
      '#movie_player .ytp-next-button, #movie_player .ytp-prev-button'
    );

    if (!control) return;

    const direction = control.matches('.ytp-next-button')
      ? 'next'
      : 'previous';

    if (!move(direction)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  // Reverse Shift+N and Shift+P.
  document.addEventListener('keydown', event => {
    if (
      !reversed ||
      !listId ||
      !event.shiftKey ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    ) return;

    const key = event.key.toLowerCase();
    if (key !== 'n' && key !== 'p') return;

    const target = event.target;

    if (
      target?.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName || '')
    ) return;

    if (!move(key === 'n' ? 'next' : 'previous')) return;

    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  // Navigate before YouTube's normal autoplay advances in the wrong direction.
  function handleTimeUpdate() {
    const video = trackedVideo;

    if (!video || !reversed || !listId) {
      autoAdvanceArmed = false;
      return;
    }

    if (getPlayerRoot()?.classList.contains('ad-showing')) return;
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;

    const remaining = video.duration - video.currentTime;

    if (remaining > 0.75) {
      autoAdvanceArmed = false;
      return;
    }

    if (autoAdvanceArmed || video.paused) return;

    autoAdvanceArmed = true;
    video.pause();
    move('next');
  }

  function handleVideoPlay() {
    autoAdvanceArmed = false;
  }

  function attachVideoListener() {
    const video = document.querySelector('video.html5-main-video');
    if (video === trackedVideo) return;

    trackedVideo?.removeEventListener('timeupdate', handleTimeUpdate);
    trackedVideo?.removeEventListener('play', handleVideoPlay);

    trackedVideo = video || null;
    autoAdvanceArmed = false;

    trackedVideo?.addEventListener('timeupdate', handleTimeUpdate);
    trackedVideo?.addEventListener('play', handleVideoPlay);
  }

  const observer = new MutationObserver(() => {
    scheduleEnsureButton();
    attachVideoListener();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  syncState();
  ensureButton();
  attachVideoListener();

  document.addEventListener('DOMContentLoaded', () => {
    ensureButton();
    attachVideoListener();
  }, { once: true });

  window.addEventListener('yt-navigate-finish', () => {
    autoAdvanceArmed = false;
    ensureButton();
    attachVideoListener();
  });

  window.addEventListener('yt-page-data-updated', () => {
    syncState();
    ensureButton();
    attachVideoListener();
  });

  window.addEventListener('popstate', () => {
    ensureButton();
    attachVideoListener();
  });

  document.addEventListener('fullscreenchange', scheduleEnsureButton);
})();

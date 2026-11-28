# Userscripts

Tampermonkey userscripts. The YouTube scripts below were extracted from the existing Brave/Edge installs.

## YouTube

| Script | Install |
| --- | --- |
| YouTube Reverse Playlist | [Install raw script](https://raw.githubusercontent.com/Pipyakas/userscripts/main/youtube-reverse-playlist.user.js) |
| YouTube Timestamp Cleaner | [Install raw script](https://raw.githubusercontent.com/Pipyakas/userscripts/main/youtube-timestamp-cleaner.user.js) |

## Install

1. Install Tampermonkey in your browser.
2. Open one of the raw install links above.
3. Tampermonkey should offer to install/update the script. Confirm.

Alternatively, download the `.user.js` file and drag it onto the Tampermonkey dashboard.

Both scripts use `@grant none` and contain no credentials or external network calls.

Each script also has `@downloadURL` and `@updateURL` pointing at its raw file here, so Tampermonkey can update it automatically from this repo.

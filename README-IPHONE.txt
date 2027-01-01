APEX FORMULA — IPHONE WEB APP PACKAGE

This is the web/PWA version of the existing Three.js game assets. The game JavaScript and models have been copied without gameplay edits. Android-only telemetry callbacks are already guarded in the game code and can safely be absent in Safari.

IMPORTANT: iPhone Safari requires the game to be served from an HTTPS website. Opening index.html directly from Files will not provide the correct PWA/service-worker behavior.

DEPLOY (GitHub Pages):
1. Create a new GitHub repository, e.g. apex-formula-iphone.
2. Upload the CONTENTS of this folder (index.html, js/, models/, vendor/, icons/, manifest.webmanifest, sw.js) to the repository root.
3. In repository Settings → Pages, choose Deploy from a branch, select main and /(root), then Save.
4. Wait for GitHub Pages to publish and open the HTTPS URL on the iPhone in Safari.
5. In Safari tap Share → Add to Home Screen → Add.
6. Launch Apex Formula from the new Home Screen icon. Landscape orientation is requested by the web app; rotate the phone sideways.

NOTES:
- This is not an App Store IPA and does not install as a native iOS app.
- First launch needs internet to download/cache the game files. Later offline launches may work after the service worker has completed caching.
- Performance and WebGL compatibility should be tested on the actual iPhone. The game has not been executed in iOS Safari in this environment.

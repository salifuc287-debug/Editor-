/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "ff9b233dd47da9ddcb54accc57d79bc0"
  }, {
    "url": "pwa-512x512.png",
    "revision": "11a24f6432267fd233775ba48156bcb4"
  }, {
    "url": "pwa-192x192.png",
    "revision": "9a2622e1609b7ca6766a55361bb5683a"
  }, {
    "url": "index.html",
    "revision": "d3c2670e9699d3648a26c64f9bfcc012"
  }, {
    "url": "icon.svg",
    "revision": "57f3f08a2e2633c2ff40ed2ce25ca34a"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ca2d0b1a6403d52ac47c19d952116a02"
  }, {
    "url": "src/assets/images/sample_tokyo_rain_1797785618469.jpg",
    "revision": "c1d512ed4cb0c6be9ce9219cf380982b"
  }, {
    "url": "src/assets/images/sample_editorial_portrait_1797785618434.jpg",
    "revision": "d88e0f49dff00192665a69a4c54813ed"
  }, {
    "url": "src/assets/images/sample_coastal_golden_1797785616942.jpg",
    "revision": "998ae56eddbdbe451521c32ee26a8895"
  }, {
    "url": "src/assets/images/sample_botanical_still_1797785618909.jpg",
    "revision": "865156f327d8f947152f8efbe9d22f7c"
  }, {
    "url": "src/assets/images/sample_alpine_morning_1797785619042.jpg",
    "revision": "24cc945fdea2ce06c405f1d584492ffd"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/index-DxjCJil6.css",
    "revision": null
  }, {
    "url": "assets/index-DOp96Cip.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "ca2d0b1a6403d52ac47c19d952116a02"
  }, {
    "url": "icon.svg",
    "revision": "57f3f08a2e2633c2ff40ed2ce25ca34a"
  }, {
    "url": "pwa-192x192.png",
    "revision": "9a2622e1609b7ca6766a55361bb5683a"
  }, {
    "url": "pwa-512x512.png",
    "revision": "11a24f6432267fd233775ba48156bcb4"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "ff9b233dd47da9ddcb54accc57d79bc0"
  }, {
    "url": "manifest.webmanifest",
    "revision": "dcfef973ec0c4620059c3b50eec4840f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\/src\/assets\/images\/.*\.(?:png|jpg|jpeg|webp)$/i, new workbox.CacheFirst({
    "cacheName": "sample-images-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 7776000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));

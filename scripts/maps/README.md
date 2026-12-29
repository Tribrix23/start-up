# Authentication map assets

`python scripts/maps/build-auth-map.py` samples Japan, the Philippines, Malaysia and Singapore outlines from Natural Earth 1:50m country polygons (public domain). Source: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson

The source download is cached in `.next/natural-earth-countries.geojson`. The generated coordinate arrays are committed in `lib/auth/japan-philippines-points.json`; production browsers never download or sample country polygons. Coordinates use the same geographic projection as the Tokyo, Singapore, Manila, Cebu and Davao markers in the SVG component.

Current renderer: the authentication map uses a content-hashed static SVG in public/maps referenced by lib/auth/network-map-asset.json. The matching Next.js header permits immutable one-year browser caching. Location markers are solid dots with no halo/rings. Six precomputed SVG connection curves animate short travelling trails and packet dots over the cached image, followed by a fixed-size arrival glow. A short expanding ripple appears only on packet impact, with nearby land dots illuminated in four precomputed distance bands. There is no persistent route guide or idle halo. The SVG pauses while the local globe preview is active. Visibility and reduced-motion handlers pause the SVG animation timeline.

The current packet timeline makes a round trip on every route, alternating direction. One Tokyo route starts in its return phase so both directions are immediately visible. Impact ripples expand from 3 to 28 map units over 0.9 seconds, and glow only the precomputed land dots within 24 units of the receiving endpoint. The oversized filled arrival halo is removed.


The globe uses coordinates from `python scripts/maps/build-globe.py` after the Natural Earth download above. Its lazy-loaded module reuses projected vertices and route geometry. Only the active 17-second flight runs a frame loop. The renderer reuses a sphere texture, a pixel buffer and subpixel dot masks across flights. A sustained slowdown reduces the raster resolution. The regional dots curl onto the sphere and unfold on return. Each revolution slows for one Singapore close-up and one Tokyo close-up.

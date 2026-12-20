# Onboarding assets

- `public/sources/google.svg`: official multicolor Google G from `https://fonts.gstatic.com/s/i/productlogos/googleg/v6/24px.svg`.
- `public/sources/youtube.svg`: YouTube logo in brand red from `https://cdn.simpleicons.org/youtube/FF0000`.
- `public/sources/x.svg`: X logo from `https://cdn.simpleicons.org/x/111827`.
- `public/sources/github.svg`: reused the existing project's GitHub logo.
- Generic referral categories use colored duotone icons; they do not represent company brands.

`public/pollybase-symbol-transparent.png` is a transparent cutout of the user's supplied stacked ribbon JPEG, produced with the built-in image generation/editing tool. The original source and generated source were left in place. Alpha transparency was checked in the resulting PNG.

The edit prompt was:

> Edit the provided Pollybase stacked ribbon logo. Remove ONLY the plain white background and the empty white regions between the disconnected ribbon segments, making those background regions fully transparent. Preserve every actual ribbon surface exactly: indigo and violet top surfaces, very dark navy sides, and the pale icy blue / white shaded front ribbon surfaces must remain opaque. Preserve precise geometric edges, original color gradients, shape, perspective, identity, and proportions; do not redesign or add anything. No text, no additional shadows. Output the logo centered on a genuinely transparent canvas, with minimal even transparent padding.

Only the smoke-reveal CSS was extracted from the user's approved `AnimatedText.tsx`. None of its other animation modes or dependencies were copied.

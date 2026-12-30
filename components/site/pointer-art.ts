// Each drawing lives in the same 32px square. The hot spot stays fixed
// through every frame, including the pressed and tilted variants.
type Shape = { x: number; y: number; path: string; fallback: string };

const arrow = "M5 6Q5 2 8.3 4.6L23.6 18.1Q26.7 21 22.4 21.3L16.6 21.6Q13.7 21.8 11.7 24L8.4 27.2Q5 30 5 25.3Z";
const hand = "M11 16V5.8C11 2.1 15.9 2.1 15.9 5.8V12C16.7 9.7 20.3 10 20.5 12.9C21.6 11.1 24.8 11.7 24.9 14.5C26.3 13 29.2 14.3 28.8 17.4L27.7 25C27.4 27.4 25.8 29 23.7 29H15C12.6 29 11.2 27 10 25L6.6 19.6L3.2 16.4C2.3 15.4 4.4 13.7 6.5 14.1Q8.7 14.4 11 17Z";
const palm = "M8.7 17L6.5 9C5.7 6 9.4 4.8 10.6 7.7L13 14L11.7 5.6C11.2 2 15.6 1.8 16 5L17.1 13.3L17.7 5.9C18 2.8 22.1 3 21.9 6.3L21.7 14.6L23.9 9.3C25 6.5 28.9 8 28 11.1L26.1 20.7C25.5 24.8 23.6 28.7 20.1 28.7H14Q10.7 28.7 8 25.1L3.1 17.9C1.5 15.3 4.7 13.7 6.3 15.3L9.6 18.6Z";
const fist = "M7.4 15.4L7 10.8Q7 6.7 11.4 8.2Q13 4 17 7Q20.4 4.9 22.3 8.3Q26.5 7.8 26.7 12.6L26 20.7Q24.4 26.6 20.7 27H13Q10.2 26.8 7.4 23.2L3.7 17.1Q2 13 7.4 15.4Z";
const resize = "M3 16L10 9V14.4H22V9L29 16L22 23V17.6H10V23Z";
const busy = "M16 5A11 11 0 1 1 5 16H9A7 7 0 1 0 16 9Z";

export const shapes: Record<string, Shape> = {
  arrow: { x: 6, y: 5, path: arrow, fallback: "default" },
  hand: { x: 13, y: 4, path: hand, fallback: "pointer" },
  grab: { x: 16, y: 16, path: palm, fallback: "grab" },
  grabbing: { x: 16, y: 16, path: fist, fallback: "grabbing" },
  text: { x: 16, y: 16, fallback: "text", path: "M11 5H14Q16 5 16 7Q16 5 18 5H21V7H18Q17 7 17 9V23Q17 25 18 25H21V27H18Q16 27 16 25Q16 27 14 27H11V25H14Q15 25 15 23V9Q15 7 14 7H11Z" },
  crosshair: { x: 16, y: 16, fallback: "crosshair", path: "M15 4H17V13H15ZM15 19H17V28H15ZM4 15H13V17H4ZM19 15H28V17H19ZM15 15H17V17H15Z" },
  blocked: { x: 16, y: 16, fallback: "not-allowed", path: "M16 5A11 11 0 1 0 16 27A11 11 0 1 0 16 5ZM9.4 11.5L20.5 22.6A8 8 0 0 1 9.4 11.5ZM11.5 9.4A8 8 0 0 1 22.6 20.5Z" },
  busy: { x: 16, y: 16, path: busy, fallback: "wait" },
  horizontal: { x: 16, y: 16, path: resize, fallback: "ew-resize" },
  vertical: { x: 16, y: 16, path: resize, fallback: "ns-resize" },
  diagonal: { x: 16, y: 16, path: resize, fallback: "nwse-resize" },
  reverse: { x: 16, y: 16, path: resize, fallback: "nesw-resize" },
};

export function pointerFrame(name: string | Shape, size: number, degrees = 0, scale = 1) {
  // Explicit tool cursors keep their own identity so SitePointer leaves them in place.
  const custom = typeof name !== "string";
  const { x, y, path, fallback } = custom ? name : shapes[name];
  const rotation = custom ? degrees : ({ vertical: 90, diagonal: 45, reverse: -45 } as Record<string, number>)[name] ?? degrees;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" id="${custom ? "pb-tool" : "pb-pointer"}" width="${size}" height="${size}" viewBox="0 0 32 32">
    <defs><filter id="s" filterUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
      <feDropShadow dx="0" dy="1" stdDeviation=".8" flood-opacity=".32"/>
    </filter></defs>
    <g filter="url(#s)"><path transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale}) translate(${-x} ${-y})"
      d="${path}" fill="black" fill-rule="evenodd" stroke="white" stroke-width="3.2" stroke-linejoin="round" paint-order="stroke fill"/></g>
  </svg>`;
  const url = "data:image/svg+xml," + encodeURIComponent(svg);
  const hotX = Math.round(x * size / 32);
  const hotY = Math.round(y * size / 32);
  return { url, cursor: `url("${url}") ${hotX} ${hotY}, ${fallback}` };
}

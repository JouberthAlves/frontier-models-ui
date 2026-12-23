// The entry: the orange table in the shade, before the sun of the studio is on. vite.config.ts writes this
// markup into index.html, so it is painted before any script arrives.
export const plateHtml = `<div id="plate">
<div class="plate-table"></div>
<p class="plate-name" aria-hidden="true"><span>Frontier</span> <span>Models</span></p>
<p class="plate-count" role="status"></p>
</div>
<noscript><style>#plate{display:none}</style></noscript>`;

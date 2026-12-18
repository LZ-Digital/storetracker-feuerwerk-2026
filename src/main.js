// Eigenständige Seite (GitHub Pages, iframe, Video-Rendering): Format aus der URL, Video-Schnittstelle.
import { mount } from "./app.js";

const params = new URLSearchParams(location.search);
const app = mount(document.getElementById("app"), {
  format: params.get("format") || "embed",
  renderMode: params.get("render") === "1",
});
if (params.get("render") === "1") document.body.style.overflow = "hidden";
// Für video/render.mjs
window.__ready = app.ready;
window.__renderFrame = app.renderFrame;

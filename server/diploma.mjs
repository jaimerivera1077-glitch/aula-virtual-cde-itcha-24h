import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { contenido, fFecha } from "./curso.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const dipcss = readFileSync(join(root, "public/diploma.css"), "utf8");

let logos;
function logosData() {
  if (!logos) {
    logos = {
      itcha: "data:image/png;base64," + readFileSync(join(root, "public/assets/itcha.png")).toString("base64"),
      franja: "data:image/png;base64," + readFileSync(join(root, "public/assets/franja.png")).toString("base64"),
    };
  }
  return logos;
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function fragmentoDiploma(diploma, firmasPng) {
  const L = logosData();
  const firmas = contenido.firmantes.map((f) => {
    const png = firmasPng[f.id];
    const img = png ? `<img src="data:image/png;base64,${Buffer.from(png).toString("base64")}" alt="Firma de ${esc(f.nombre)}">` : "";
    return `<div class="firma"><div class="img">${img}</div><div class="linea">${esc(f.nombre)}</div><div class="cargo">${esc(f.cargo)}</div></div>`;
  }).join("");
  const anulado = diploma.anulado ? `<div class="sello-anulado">ANULADO</div>` : "";
  const fecha = fFecha(diploma.fecha_emision);
  return `<div class="dip${diploma.anulado ? " anulado" : ""}"><div class="marco">${anulado}<div class="cab"><img class="l" src="${L.itcha}" alt="Instituto Tecnológico de Chalatenango"><img class="f" src="${L.franja}" alt="Iniciativa DINAMICA"></div>` +
    `<div class="emi">El Instituto Tecnológico de Chalatenango (ITCHA) y la Iniciativa DINAMICA</div>` +
    `<div class="peq">otorgan el presente</div><h1>DIPLOMA</h1><div class="peq">a</div>` +
    `<div class="nom">${esc(diploma.nombre)}</div>` +
    `<div class="txt">por haber completado 24 horas, en modalidad virtual, del Programa de Transferencia Metodológica en atención emprendedora (Creación, Formalización y Consolidación).</div>` +
    `<div class="datos"><div>Horas completadas<b>24</b></div><div>Modalidad<b>Virtual</b></div><div>Fecha<b>${esc(fecha)}</b></div></div>` +
    `<div class="firmas">${firmas}</div>` +
    `<div class="folio">Folio: ${esc(diploma.folio)} · Chalatenango, ${esc(fecha)} · El Salvador</div></div></div>`;
}

export function documentoDiploma(diploma, firmasPng) {
  const frag = fragmentoDiploma(diploma, firmasPng);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Diploma ${esc(diploma.folio)}</title>` +
    `<style>${dipcss} body{margin:0;background:#fff}</style></head><body>${frag}</body></html>`;
}

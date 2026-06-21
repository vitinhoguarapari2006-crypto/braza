/* Gera os ícones PNG do BRAZA (chama flame em fundo escuro arredondado).
 * Uso: node icons/generate_icons.js
 * Não precisa de dependências — usa apenas zlib nativo do Node. */
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

function crc32(buf) {
  let c, table = crc32.t || (crc32.t = (() => {
    const t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t;
  })());
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function png(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit, RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filtro none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function mix(a, b, t) { return Math.round(a + (b - a) * t); }

// desenha o ícone num buffer RGBA
function draw(size, pad) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;          // cantos do quadrado
  const cx = size / 2;
  const R = size * (0.5 - pad);        // raio útil do flame
  const flameCx = cx;
  const flameBottom = size * (0.5 + R * 0 + 0.30); // base do flame
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // fundo arredondado #14110F -> #1F1A16 (leve gradiente)
      let inside = true;
      // cantos arredondados
      const dxc = Math.max(radius - x, x - (size - radius), 0);
      const dyc = Math.max(radius - y, y - (size - radius), 0);
      if (dxc * dxc + dyc * dyc > radius * radius) inside = false;
      if (!inside) { buf[i] = 0; buf[i + 1] = 0; buf[i + 2] = 0; buf[i + 3] = 0; continue; }
      const gy = y / size;
      let r = mix(0x16, 0x0c, gy), g = mix(0x12, 0x0a, gy), b = mix(0x10, 0x08, gy);

      // coordenadas normalizadas do flame: v sobe de 0 (base) a ~1.4 (ponta)
      const u = (x - flameCx) / R;
      const v = (flameBottom - y) / R;
      let isFlame = false;
      if (v > -1.0 && v < 1.45) {
        let half;
        if (v <= 0.15) {
          // bulbo arredondado embaixo
          const t = Math.max(0, 1 - Math.pow(v / 1.0, 2));
          half = Math.sqrt(t) * 0.92;
        } else {
          // afina até a ponta com leve curva
          const tv = (v - 0.15) / (1.45 - 0.15);
          half = 0.92 * Math.pow(1 - tv, 1.35);
        }
        // leve "chama" assimétrica
        const wobble = 0.12 * Math.sin(v * 2.4) * (v > 0.2 ? 1 : 0);
        if (Math.abs(u - wobble) < half) isFlame = true;
        // recorte interno (chama mais escura) para profundidade
        if (isFlame) {
          const innerHalf = half * 0.5;
          const innerV = v - 0.1;
          let innerOk = innerV > -0.6 && innerV < 1.0 && Math.abs(u - wobble) < innerHalf * Math.pow(Math.max(0, 1 - innerV / 1.0), 0.6);
          if (innerOk) {
            // núcleo amarelo-quente
            r = 0xFF; g = mix(0xC8, 0x8a, v / 1.4); b = 0x18;
          } else {
            // laranja brasa com gradiente vertical
            const t = Math.min(1, Math.max(0, v / 1.3));
            r = 0xFF; g = mix(0x6B, 0x40, t); b = mix(0x06, 0x00, t);
          }
          // brilho na borda inferior
        }
      }
      if (isFlame) { buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255; }
      else { buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255; }
    }
  }
  return buf;
}

function write(size, pad, name) {
  const buf = draw(size, pad);
  fs.writeFileSync(path.join(__dirname, name), png(size, size, buf));
  console.log('gerado', name, size + 'x' + size);
}

write(192, 0.16, 'icon-192.png');
write(512, 0.16, 'icon-512.png');
write(512, 0.26, 'icon-maskable.png'); // mais padding p/ safe zone maskable
console.log('OK');

const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const fs = require('node:fs');

const W = 1920;
const H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

GlobalFonts.registerFromPath('/System/Library/Fonts/SFNS.ttf', 'SF Pro');

const colors = {
  bg: '#F7F9FC',
  white: '#FFFFFF',
  ink: '#152238',
  muted: '#667085',
  line: '#D9E2EF',
  blue: '#1F6FEB',
  cyan: '#11A8C7',
  green: '#17A668',
  yellow: '#F4B740',
  navy: '#0B1F33',
  paleBlue: '#EAF2FF',
  paleCyan: '#E8F8FB',
  paleGreen: '#EAF8F1',
  paleYellow: '#FFF7DF',
};

function roundRect(x, y, w, h, r, fill, stroke = null, width = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function text(value, x, y, size, weight, color, maxWidth) {
  ctx.font = `${weight} ${size}px "SF Pro", Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.fillText(value, x, y, maxWidth);
}

function wrapText(value, x, y, maxWidth, lineHeight, size, weight, color, maxLines = 3) {
  ctx.font = `${weight} ${size}px "SF Pro", Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((item, index) => ctx.fillText(item, x, y + index * lineHeight, maxWidth));
}

function resultCard(x, y, accent, pale, number, title, body) {
  ctx.save();
  ctx.shadowColor = 'rgba(26, 45, 72, 0.09)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  roundRect(x, y, 790, 245, 18, colors.white, colors.line, 2);
  ctx.restore();

  roundRect(x, y, 12, 245, 6, accent);
  roundRect(x + 40, y + 36, 78, 44, 22, pale);
  text(number, x + 40, y + 46, 20, 700, accent, 78);
  text(title, x + 145, y + 36, 34, 700, colors.ink, 590);
  wrapText(body, x + 40, y + 112, 700, 38, 25, 400, colors.muted, 3);
}

async function main() {
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = colors.blue;
  ctx.fillRect(0, 0, W, 12);

  const logo = await loadImage('/tmp/psugram_product_assets/image-1-1.png');
  ctx.drawImage(logo, 82, 66, 54, 54);
  text('PSUgram', 156, 74, 27, 700, colors.ink, 250);
  text('РЕЗУЛЬТАТЫ ПРОЕКТА', 82, 165, 18, 700, colors.blue, 420);
  text('Из идеи в работающий продукт', 82, 210, 52, 700, colors.ink, 1300);
  text('Команда прошла полный цикл: от анализа и дизайна до разработки и запуска на сервере.', 82, 285, 25, 400, colors.muted, 1500);

  resultCard(82, 380, colors.blue, colors.paleBlue, '01', 'Рабочий MVP', 'Регистрация, личные и групповые чаты, файлы, голосовые сообщения и realtime-обновления.');
  resultCard(1048, 380, colors.cyan, colors.paleCyan, '02', 'Полный full-stack', 'Frontend на React + TypeScript, backend на Spring Boot, WebSocket и база данных.');
  resultCard(82, 655, colors.green, colors.paleGreen, '03', 'Защита данных', 'bcrypt + pepper для паролей, HMAC-SHA-256 для токенов и AES-GCM для личных данных.');
  resultCard(1048, 655, colors.yellow, colors.paleYellow, '04', 'Запуск и управление', 'Nginx, автоматический деплой, адаптивная админ-панель, жалобы и модерация нарушений.');

  roundRect(82, 940, 1756, 92, 18, colors.navy);
  roundRect(110, 962, 174, 48, 24, colors.green);
  text('ГЛАВНЫЙ ИТОГ', 131, 974, 18, 700, colors.white, 140);
  text('PSUgram развёрнут на сервере и уже доступен для демонстрации', 325, 967, 31, 700, colors.white, 1320);
  text('psugram.217.60.10.222.nip.io', 1500, 982, 16, 400, '#9FC2E5', 300);

  fs.writeFileSync('/Users/egor/Desktop/Project/Psugram/PSUgram_слайд_результаты.png', canvas.toBuffer('image/png'));
}

main();

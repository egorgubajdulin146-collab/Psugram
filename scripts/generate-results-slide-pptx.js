const pptxgen = require('pptxgenjs');

const pptx = new pptxgen();
pptx.layout = 'LAYOUT_WIDE';
pptx.author = 'Команда PSUgram';
pptx.title = 'PSUgram — результаты проекта';
pptx.subject = 'Редактируемый итоговый слайд PSUgram';
pptx.lang = 'ru-RU';
pptx.theme = {
  headFontFace: 'Aptos Display',
  bodyFontFace: 'Aptos',
  lang: 'ru-RU',
};

const C = {
  bg: 'F7F9FC',
  white: 'FFFFFF',
  ink: '152238',
  muted: '667085',
  line: 'D9E2EF',
  blue: '1F6FEB',
  cyan: '11A8C7',
  green: '17A668',
  yellow: 'F4B740',
  navy: '0B1F33',
  paleBlue: 'EAF2FF',
  paleCyan: 'E8F8FB',
  paleGreen: 'EAF8F1',
  paleYellow: 'FFF7DF',
};

const slide = pptx.addSlide();
slide.background = { color: C.bg };
slide.addShape(pptx.ShapeType.rect, {
  x: 0, y: 0, w: 13.333, h: 0.08,
  fill: { color: C.blue }, line: { color: C.blue },
});

slide.addText('PSUgram', {
  x: 0.57, y: 0.48, w: 1.4, h: 0.3,
  fontSize: 19, bold: true, color: C.ink, margin: 0,
});
slide.addText('РЕЗУЛЬТАТЫ ПРОЕКТА', {
  x: 0.57, y: 1.13, w: 2.8, h: 0.24,
  fontSize: 11, bold: true, color: C.blue, charSpacing: 0.5, margin: 0,
});
slide.addText('Из идеи в работающий продукт', {
  x: 0.57, y: 1.45, w: 8.9, h: 0.5,
  fontSize: 31, bold: true, color: C.ink, margin: 0,
});
slide.addText('Команда прошла полный цикл: от анализа и дизайна до разработки и запуска на сервере.', {
  x: 0.57, y: 2.0, w: 10.9, h: 0.3,
  fontSize: 14, color: C.muted, margin: 0,
});

function resultCard(x, y, accent, pale, number, title, body) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w: 5.49, h: 1.7,
    rectRadius: 0.05,
    fill: { color: C.white },
    line: { color: C.line, width: 1 },
    shadow: { type: 'outer', color: 'B7C2D0', opacity: 0.1, blur: 1.2, angle: 45, distance: 1 },
  });
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w: 0.08, h: 1.7,
    rectRadius: 0.03,
    fill: { color: accent }, line: { color: accent },
  });
  slide.addShape(pptx.ShapeType.roundRect, {
    x: x + 0.28, y: y + 0.25, w: 0.54, h: 0.31,
    rectRadius: 0.08,
    fill: { color: pale }, line: { color: pale },
  });
  slide.addText(number, {
    x: x + 0.28, y: y + 0.32, w: 0.54, h: 0.13,
    fontSize: 10.5, bold: true, color: accent, align: 'center', margin: 0,
  });
  slide.addText(title, {
    x: x + 1.0, y: y + 0.23, w: 4.08, h: 0.35,
    fontSize: 20, bold: true, color: C.ink, margin: 0, fit: 'shrink',
  });
  slide.addText(body, {
    x: x + 0.28, y: y + 0.78, w: 4.86, h: 0.62,
    fontSize: 13, color: C.muted, margin: 0, breakLine: false, fit: 'shrink',
  });
}

resultCard(
  0.57, 2.64, C.blue, C.paleBlue, '01', 'Рабочий MVP',
  'Регистрация, личные и групповые чаты, файлы, голосовые сообщения и realtime-обновления.'
);
resultCard(
  7.28, 2.64, C.cyan, C.paleCyan, '02', 'Полный full-stack',
  'Frontend на React + TypeScript, backend на Spring Boot, WebSocket и база данных.'
);
resultCard(
  0.57, 4.55, C.green, C.paleGreen, '03', 'Защита данных',
  'bcrypt + pepper для паролей, HMAC-SHA-256 для токенов и AES-GCM для личных данных.'
);
resultCard(
  7.28, 4.55, C.yellow, C.paleYellow, '04', 'Запуск и управление',
  'Nginx, автоматический деплой, адаптивная админ-панель, жалобы и модерация нарушений.'
);

slide.addShape(pptx.ShapeType.roundRect, {
  x: 0.57, y: 6.53, w: 12.19, h: 0.64,
  rectRadius: 0.05,
  fill: { color: C.navy }, line: { color: C.navy },
});
slide.addShape(pptx.ShapeType.roundRect, {
  x: 0.76, y: 6.68, w: 1.2, h: 0.33,
  rectRadius: 0.08,
  fill: { color: C.green }, line: { color: C.green },
});
slide.addText('ГЛАВНЫЙ ИТОГ', {
  x: 0.78, y: 6.77, w: 1.16, h: 0.13,
  fontSize: 9, bold: true, color: C.white, align: 'center', margin: 0,
});
slide.addText('PSUgram развёрнут на сервере и уже доступен для демонстрации', {
  x: 2.25, y: 6.68, w: 7.8, h: 0.29,
  fontSize: 18, bold: true, color: C.white, margin: 0, fit: 'shrink',
});
slide.addText('psugram.217.60.10.222.nip.io', {
  x: 10.25, y: 6.79, w: 2.1, h: 0.13,
  fontSize: 8.5, color: '9FC2E5', align: 'right', margin: 0,
  hyperlink: { url: 'https://psugram.217.60.10.222.nip.io/' },
});

pptx.writeFile({
  fileName: '/Users/egor/Desktop/Project/Psugram/PSUgram_слайд_результаты.pptx',
});

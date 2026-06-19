const pptxgen = require('pptxgenjs');

const pptx = new pptxgen();
pptx.layout = 'LAYOUT_WIDE';
pptx.author = 'Команда PSUgram';
pptx.title = 'PSUgram — масштабирование и внедрение';
pptx.subject = 'Редактируемый слайд о развитии PSUgram';
pptx.lang = 'ru-RU';
pptx.theme = {
  headFontFace: 'Aptos Display',
  bodyFontFace: 'Aptos',
  lang: 'ru-RU',
};

const C = {
  bg: 'F7F9FC', white: 'FFFFFF', ink: '152238', muted: '667085',
  line: 'D9E2EF', blue: '1F6FEB', cyan: '11A8C7', green: '17A668',
  yellow: 'F4B740', navy: '0B1F33', paleBlue: 'EAF2FF',
  paleCyan: 'E8F8FB', paleGreen: 'EAF8F1', paleYellow: 'FFF7DF',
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
slide.addText('РАЗВИТИЕ ПРОДУКТА', {
  x: 0.57, y: 1.13, w: 2.7, h: 0.24,
  fontSize: 11, bold: true, color: C.blue, charSpacing: 0.5, margin: 0,
});
slide.addText('Масштабирование и внедрение', {
  x: 0.57, y: 1.45, w: 8.8, h: 0.5,
  fontSize: 31, bold: true, color: C.ink, margin: 0,
});
slide.addText('От университетского пилота — к коммуникационной платформе для организаций и крупных команд.', {
  x: 0.57, y: 2.0, w: 11.1, h: 0.3,
  fontSize: 14, color: C.muted, margin: 0,
});

function stage(x, accent, pale, number, title, body, label) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y: 2.68, w: 2.82, h: 3.2,
    rectRadius: 0.05,
    fill: { color: C.white },
    line: { color: C.line, width: 1 },
    shadow: { type: 'outer', color: 'B7C2D0', opacity: 0.1, blur: 1.2, angle: 45, distance: 1 },
  });
  slide.addShape(pptx.ShapeType.rect, {
    x, y: 2.68, w: 2.82, h: 0.1,
    fill: { color: accent }, line: { color: accent },
  });
  slide.addShape(pptx.ShapeType.ellipse, {
    x: x + 0.25, y: 3.06, w: 0.6, h: 0.6,
    fill: { color: pale }, line: { color: pale },
  });
  slide.addText(number, {
    x: x + 0.25, y: 3.25, w: 0.6, h: 0.16,
    fontSize: 12, bold: true, color: accent, align: 'center', margin: 0,
  });
  slide.addText(label.toUpperCase(), {
    x: x + 1.02, y: 3.11, w: 1.45, h: 0.18,
    fontSize: 9, bold: true, color: accent, margin: 0, fit: 'shrink',
  });
  slide.addText(title, {
    x: x + 0.25, y: 3.94, w: 2.32, h: 0.7,
    fontSize: 20, bold: true, color: C.ink, margin: 0, fit: 'shrink',
  });
  slide.addText(body, {
    x: x + 0.25, y: 4.84, w: 2.3, h: 0.7,
    fontSize: 12, color: C.muted, margin: 0, breakLine: false, fit: 'shrink',
  });
}

stage(0.57, C.blue, C.paleBlue, '01', 'Пилот в ПГНИУ', 'Проверка продукта на студентах, преподавателях и внутренних командах.', 'первый этап');
stage(3.78, C.cyan, C.paleCyan, '02', 'Другие университеты', 'Адаптация ролей, структуры подразделений и правил под учебные организации.', 'расширение');
stage(6.99, C.yellow, C.paleYellow, '03', 'Компании и корпорации', 'Внутренние коммуникации, собственный сервер, брендирование и управление доступами.', 'внедрение');
stage(10.20, C.green, C.paleGreen, '04', 'Крупные команды', 'Масштабирование инфраструктуры, интеграции, мониторинг и поддержка нагрузки.', 'масштаб');

slide.addShape(pptx.ShapeType.roundRect, {
  x: 0.57, y: 6.35, w: 12.45, h: 0.82,
  rectRadius: 0.05,
  fill: { color: C.navy }, line: { color: C.navy },
});
slide.addShape(pptx.ShapeType.roundRect, {
  x: 0.79, y: 6.56, w: 1.45, h: 0.36,
  rectRadius: 0.08,
  fill: { color: C.green }, line: { color: C.green },
});
slide.addText('ЦЕЛЬ РАЗВИТИЯ', {
  x: 0.82, y: 6.66, w: 1.39, h: 0.14,
  fontSize: 8.8, bold: true, color: C.white, align: 'center', margin: 0,
});
slide.addText('Универсальная внутренняя платформа для защищённого общения организаций', {
  x: 2.55, y: 6.53, w: 8.8, h: 0.31,
  fontSize: 18, bold: true, color: C.white, margin: 0, fit: 'shrink',
});
slide.addText('сценарии • безопасность • собственная инфраструктура', {
  x: 2.55, y: 6.88, w: 7.0, h: 0.15,
  fontSize: 9.5, color: '9FC2E5', margin: 0,
});

pptx.writeFile({
  fileName: '/Users/egor/Desktop/Project/Psugram/PSUgram_слайд_масштабирование_и_внедрение.pptx',
});

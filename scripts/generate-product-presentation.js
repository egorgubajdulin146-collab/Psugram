const pptxgen = require('pptxgenjs');

const pptx = new pptxgen();
pptx.layout = 'LAYOUT_WIDE';
pptx.author = 'Команда PSUgram';
pptx.subject = 'Продуктовая презентация PSUgram для организаций';
pptx.title = 'PSUgram — управляемая коммуникационная платформа';
pptx.company = 'PSUgram';
pptx.lang = 'ru-RU';
pptx.theme = {
  headFontFace: 'Aptos Display',
  bodyFontFace: 'Aptos',
  lang: 'ru-RU',
};
pptx.defineSlideMaster({
  title: 'CONTENT',
  background: { color: 'F7F9FC' },
  objects: [
    { rect: { x: 0, y: 0, w: 13.333, h: 0.08, fill: { color: '1F6FEB' }, line: { color: '1F6FEB' } } },
    { text: { text: 'PSUgram', options: { x: 0.55, y: 7.13, w: 1.3, h: 0.2, fontFace: 'Aptos', fontSize: 8, bold: true, color: '667085', margin: 0 } } },
    { text: { text: 'Коммуникационная платформа для организаций', options: { x: 8.85, y: 7.13, w: 3.9, h: 0.2, fontFace: 'Aptos', fontSize: 8, align: 'right', color: '98A2B3', margin: 0 } } },
  ],
  slideNumber: { x: 12.82, y: 7.13, w: 0.18, h: 0.2, color: '98A2B3', fontFace: 'Aptos', fontSize: 8, align: 'right', margin: 0 },
});

const C = {
  navy: '0B1F33', ink: '152238', muted: '667085', line: 'D9E2EF',
  white: 'FFFFFF', bg: 'F7F9FC', blue: '1F6FEB', cyan: '11A8C7',
  green: '17A668', yellow: 'F4B740', red: 'D64545', paleBlue: 'EAF2FF',
  paleGreen: 'EAF8F1', paleYellow: 'FFF7DF', paleCyan: 'E8F8FB', charcoal: '111820',
};
const OUT = '/Users/egor/Desktop/Project/Psugram/PSUgram_продуктовая_презентация_для_компаний.pptx';
const ASSET = '/tmp/psugram_product_assets';
const logo = `${ASSET}/image-1-1.png`;
const qr = '/Users/egor/Desktop/Project/Psugram/docs/psugram-qr.png';
const auth = `${ASSET}/image-3-1.png`;
const architecture = `${ASSET}/image-4-1.png`;
const productUrl = 'https://psugram.217.60.10.222.nip.io/';

function addTitle(slide, eyebrow, title, subtitle = '') {
  slide.addText(eyebrow.toUpperCase(), { x: 0.62, y: 0.38, w: 5.2, h: 0.24, fontSize: 10, bold: true, color: C.blue, charSpacing: 1.2, margin: 0 });
  slide.addText(title, { x: 0.62, y: 0.7, w: 12.0, h: 0.58, fontSize: 28, bold: true, color: C.ink, breakLine: false, margin: 0, fit: 'shrink' });
  if (subtitle) slide.addText(subtitle, { x: 0.62, y: 1.36, w: 11.8, h: 0.45, fontSize: 14, color: C.muted, margin: 0, fit: 'shrink' });
}

function card(slide, x, y, w, h, opts = {}) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w, h,
    rectRadius: 0.06,
    fill: { color: opts.fill || C.white },
    line: { color: opts.line || C.line, width: opts.lineWidth || 1 },
    shadow: opts.shadow === false ? undefined : { type: 'outer', color: 'B7C2D0', opacity: 0.12, blur: 1.5, angle: 45, distance: 1 },
  });
}

function pill(slide, text, x, y, w, color = C.blue, textColor = C.white) {
  slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h: 0.34, rectRadius: 0.08, fill: { color }, line: { color } });
  slide.addText(text, { x, y: y + 0.06, w, h: 0.16, fontSize: 9, bold: true, color: textColor, align: 'center', margin: 0, fit: 'shrink' });
}

function featureCard(slide, x, y, w, h, number, title, body, accent, fill) {
  card(slide, x, y, w, h, { fill, line: fill, shadow: false });
  slide.addShape(pptx.ShapeType.ellipse, { x: x + 0.22, y: y + 0.22, w: 0.45, h: 0.45, fill: { color: accent }, line: { color: accent } });
  slide.addText(number, { x: x + 0.22, y: y + 0.305, w: 0.45, h: 0.15, fontSize: 10, bold: true, color: C.white, align: 'center', margin: 0 });
  slide.addText(title, { x: x + 0.82, y: y + 0.2, w: w - 1.05, h: 0.42, fontSize: 17, bold: true, color: C.ink, margin: 0, fit: 'shrink' });
  slide.addText(body, { x: x + 0.22, y: y + 0.82, w: w - 0.44, h: h - 1.02, fontSize: 12.5, color: C.muted, breakLine: false, valign: 'top', margin: 0.02, fit: 'shrink' });
}

function metric(slide, x, y, w, value, label, color) {
  card(slide, x, y, w, 1.25, { fill: C.white, line: C.line });
  slide.addText(value, { x: x + 0.18, y: y + 0.2, w: w - 0.36, h: 0.47, fontSize: 26, bold: true, color, align: 'center', margin: 0, fit: 'shrink' });
  slide.addText(label, { x: x + 0.16, y: y + 0.79, w: w - 0.32, h: 0.25, fontSize: 10.5, color: C.muted, align: 'center', margin: 0, fit: 'shrink' });
}

// 1. Cover
{
  const s = pptx.addSlide();
  s.background = { color: C.navy };
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.navy }, line: { color: C.navy } });
  s.addShape(pptx.ShapeType.rect, { x: 8.75, y: 0, w: 4.583, h: 7.5, fill: { color: '102E4C' }, line: { color: '102E4C' } });
  s.addImage({ path: logo, x: 0.72, y: 0.62, w: 0.7, h: 0.7 });
  s.addText('PSUgram', { x: 1.58, y: 0.72, w: 2.4, h: 0.42, fontSize: 22, bold: true, color: C.white, margin: 0 });
  pill(s, 'РАБОЧИЙ MVP', 0.72, 1.72, 1.5, C.green);
  s.addText('Управляемая коммуникационная платформа', { x: 0.72, y: 2.25, w: 7.55, h: 1.35, fontSize: 35, bold: true, color: C.white, margin: 0, breakLine: false, fit: 'shrink' });
  s.addText('Единое пространство для чатов, файлов, realtime-общения и администрирования — с возможностью размещения в инфраструктуре организации.', { x: 0.72, y: 3.82, w: 7.3, h: 1.02, fontSize: 17, color: 'D6E2EF', margin: 0, breakLine: false, fit: 'shrink' });
  s.addText('Пилот для университетов и команд', { x: 0.72, y: 5.42, w: 4.8, h: 0.3, fontSize: 12, bold: true, color: '65D1E7', margin: 0 });
  s.addText('Продуктовая презентация', { x: 0.72, y: 5.88, w: 3.2, h: 0.28, fontSize: 12, color: '99AEC4', margin: 0 });
  card(s, 9.35, 1.45, 3.0, 3.72, { fill: C.white, line: C.white, shadow: false });
  s.addImage({ path: qr, x: 9.86, y: 1.88, w: 1.98, h: 2.04 });
  s.addText('Открыть PSUgram', { x: 9.65, y: 4.16, w: 2.4, h: 0.31, fontSize: 16, bold: true, color: C.ink, align: 'center', margin: 0 });
  s.addText('Доступна живая версия', { x: 9.65, y: 4.55, w: 2.4, h: 0.24, fontSize: 10.5, color: C.muted, align: 'center', margin: 0 });
  s.addText('psugram.217.60.10.222.nip.io', { x: 9.18, y: 5.55, w: 3.35, h: 0.32, fontSize: 10.5, color: '9FC2E5', align: 'center', margin: 0, hyperlink: { url: productUrl }, fit: 'shrink' });
}

// 2. Problem
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Контекст', 'Коммуникации организаций остаются разрозненными', 'Рабочая информация распределена между внешними мессенджерами, почтой и локальными сервисами.');
  featureCard(s, 0.62, 2.12, 3.8, 3.25, '01', 'Контекст теряется', 'Файлы, договорённости и история обсуждений остаются в разных каналах. Командам сложнее находить актуальную информацию.', C.red, 'FFF0F0');
  featureCard(s, 4.77, 2.12, 3.8, 3.25, '02', 'Нет единого контроля', 'Организация ограниченно управляет доступами, правилами хранения, модерацией и жизненным циклом аккаунтов.', C.yellow, C.paleYellow);
  featureCard(s, 8.92, 2.12, 3.8, 3.25, '03', 'Зависимость от платформ', 'Изменения условий, доступности и политики внешних сервисов напрямую влияют на внутренние процессы.', C.blue, C.paleBlue);
  s.addShape(pptx.ShapeType.roundRect, { x: 2.15, y: 5.83, w: 9.05, h: 0.72, rectRadius: 0.06, fill: { color: C.navy }, line: { color: C.navy } });
  s.addText('Потребность: знакомый мессенджер, но под правила и инфраструктуру самой организации.', { x: 2.4, y: 6.05, w: 8.55, h: 0.24, fontSize: 15, bold: true, color: C.white, align: 'center', margin: 0, fit: 'shrink' });
}

// 3. Product value
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Решение', 'PSUgram объединяет общение и управление', 'Пользователям — привычный сценарий. Организации — контроль продукта и возможность развивать его под себя.');
  const items = [
    ['Личные и групповые чаты', 'Переписка, участники, история и быстрые realtime-обновления.', C.blue, C.paleBlue],
    ['Файлы и мультимедиа', 'Изображения, документы, голосовые сообщения и вложения в контексте чата.', C.cyan, C.paleCyan],
    ['Управление и модерация', 'Админ-панель, роли, жалобы на конкретный контент и блокировка нарушителей.', C.yellow, C.paleYellow],
    ['Собственный контур', 'Развёртывание на сервере организации и адаптация правил хранения и доступа.', C.green, C.paleGreen],
  ];
  items.forEach((it, i) => {
    const x = 0.62 + (i % 2) * 6.12;
    const y = 2.05 + Math.floor(i / 2) * 2.15;
    card(s, x, y, 5.78, 1.72, { fill: it[3], line: it[3], shadow: false });
    s.addShape(pptx.ShapeType.roundRect, { x: x + 0.24, y: y + 0.28, w: 0.58, h: 0.58, rectRadius: 0.05, fill: { color: it[2] }, line: { color: it[2] } });
    s.addText(String(i + 1).padStart(2, '0'), { x: x + 0.24, y: y + 0.45, w: 0.58, h: 0.16, fontSize: 10, bold: true, color: C.white, align: 'center', margin: 0 });
    s.addText(it[0], { x: x + 1.03, y: y + 0.26, w: 4.45, h: 0.38, fontSize: 18, bold: true, color: C.ink, margin: 0, fit: 'shrink' });
    s.addText(it[1], { x: x + 1.03, y: y + 0.78, w: 4.35, h: 0.58, fontSize: 12.5, color: C.muted, margin: 0, fit: 'shrink' });
  });
}

// 4. Product demo
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Продукт', 'Интерфейс уже работает в браузере', 'React-приложение адаптировано под привычный пользовательский путь: вход, чаты, сообщения, файлы и профиль.');
  card(s, 0.62, 2.03, 8.1, 4.55, { fill: '171717', line: '26374A' });
  s.addImage({ path: auth, x: 0.79, y: 2.26, w: 7.76, h: 4.17 });
  const rows = [
    ['01', 'Быстрое начало', 'Вход по номеру телефона и защищённая сессия.'],
    ['02', 'Realtime', 'Сообщения появляются без ручного обновления страницы.'],
    ['03', 'Адаптивность', 'Интерфейс рассчитан на компьютер и узкий экран.'],
  ];
  rows.forEach((r, i) => {
    const y = 2.12 + i * 1.35;
    s.addText(r[0], { x: 9.08, y, w: 0.42, h: 0.25, fontSize: 10, bold: true, color: C.blue, margin: 0 });
    s.addText(r[1], { x: 9.57, y: y - 0.03, w: 2.9, h: 0.34, fontSize: 17, bold: true, color: C.ink, margin: 0, fit: 'shrink' });
    s.addText(r[2], { x: 9.08, y: y + 0.47, w: 3.55, h: 0.48, fontSize: 11.5, color: C.muted, margin: 0, fit: 'shrink' });
    if (i < 2) s.addShape(pptx.ShapeType.line, { x: 9.08, y: y + 1.12, w: 3.55, h: 0, line: { color: C.line, width: 1 } });
  });
  pill(s, 'LIVE', 9.08, 6.12, 0.75, C.green);
  s.addText('Открыть рабочую версию', { x: 10.03, y: 6.18, w: 2.35, h: 0.2, fontSize: 11, bold: true, color: C.blue, hyperlink: { url: productUrl }, margin: 0, fit: 'shrink' });
}

// 5. Use cases
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Сценарии', 'Один продукт — три уровня ценности', 'PSUgram закрывает ежедневное общение, командную работу и задачи администрирования.');
  const data = [
    ['Пользователь', C.blue, C.paleBlue, ['личные и групповые чаты', 'файлы и голосовые сообщения', 'понятный интерфейс без обучения']],
    ['Команда', C.cyan, C.paleCyan, ['единая история обсуждений', 'контекст вокруг файлов', 'быстрая координация в realtime']],
    ['Организация', C.green, C.paleGreen, ['роли и админ-панель', 'жалобы и ручная модерация', 'размещение в своём контуре']],
  ];
  data.forEach((d, i) => {
    const x = 0.62 + i * 4.16;
    card(s, x, 2.05, 3.78, 4.48, { fill: C.white, line: C.line });
    s.addShape(pptx.ShapeType.rect, { x, y: 2.05, w: 3.78, h: 0.12, fill: { color: d[1] }, line: { color: d[1] } });
    s.addShape(pptx.ShapeType.ellipse, { x: x + 0.28, y: 2.48, w: 0.72, h: 0.72, fill: { color: d[2] }, line: { color: d[2] } });
    s.addText(String(i + 1), { x: x + 0.28, y: 2.69, w: 0.72, h: 0.2, fontSize: 13, bold: true, color: d[1], align: 'center', margin: 0 });
    s.addText(d[0], { x: x + 0.28, y: 3.48, w: 3.1, h: 0.42, fontSize: 21, bold: true, color: C.ink, margin: 0 });
    d[3].forEach((line, j) => {
      s.addShape(pptx.ShapeType.ellipse, { x: x + 0.31, y: 4.22 + j * 0.65, w: 0.12, h: 0.12, fill: { color: d[1] }, line: { color: d[1] } });
      s.addText(line, { x: x + 0.57, y: 4.13 + j * 0.65, w: 2.82, h: 0.34, fontSize: 12.5, color: C.muted, margin: 0, fit: 'shrink' });
    });
  });
}

// 6. Security
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Безопасность', 'Защита заложена в серверную логику', 'Критичные проверки выполняются на backend, поэтому их нельзя обойти изменением интерфейса.');
  const controls = [
    ['Пароли', 'bcrypt cost 12 + server-side pepper', 'Пароль не хранится в открытом виде.', C.blue, C.paleBlue],
    ['Токены', 'HMAC-SHA-256', 'В базе хранится только криптографический отпечаток.', C.cyan, C.paleCyan],
    ['Личные данные', 'AES-GCM', 'Телефон и студенческий билет зашифрованы.', C.green, C.paleGreen],
    ['Модерация', 'Жалоба на объект', 'Администратор видит только отправленный на проверку контент.', C.yellow, C.paleYellow],
  ];
  controls.forEach((c, i) => {
    const x = 0.62 + (i % 2) * 6.12;
    const y = 2.02 + Math.floor(i / 2) * 2.15;
    card(s, x, y, 5.78, 1.76, { fill: c[4], line: c[4], shadow: false });
    pill(s, c[0].toUpperCase(), x + 0.24, y + 0.24, 1.22, c[3]);
    s.addText(c[1], { x: x + 1.7, y: y + 0.25, w: 3.8, h: 0.33, fontSize: 17, bold: true, color: C.ink, margin: 0, fit: 'shrink' });
    s.addText(c[2], { x: x + 0.24, y: y + 0.92, w: 5.28, h: 0.45, fontSize: 12.5, color: C.muted, margin: 0, fit: 'shrink' });
  });
  s.addText('Дополнительно: контроль ролей, защищённые endpoint-ы, CORS и security headers, журналирование административных действий.', { x: 1.05, y: 6.43, w: 11.2, h: 0.34, fontSize: 12, color: C.muted, align: 'center', margin: 0, fit: 'shrink' });
}

// 7. Architecture
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Технология', 'Понятная архитектура без привязки к одному облаку', 'Frontend и backend собираются независимо; Nginx принимает HTTPS-трафик и проксирует API и WebSocket.');
  card(s, 0.62, 1.92, 12.1, 4.97, { fill: C.white, line: C.line });
  s.addImage({ path: architecture, x: 0.82, y: 2.11, w: 11.7, h: 4.49 });
  pill(s, 'React + TypeScript', 0.92, 6.61, 1.58, C.blue);
  pill(s, 'Spring Boot', 2.66, 6.61, 1.24, C.cyan);
  pill(s, 'WebSocket', 4.06, 6.61, 1.12, C.green);
  pill(s, 'Nginx', 5.34, 6.61, 0.86, C.navy);
  pill(s, 'GitHub Actions', 6.36, 6.61, 1.38, C.yellow, C.ink);
  s.addText('Текущий MVP: H2  •  Следующий шаг для внедрения: PostgreSQL', { x: 8.0, y: 6.68, w: 4.35, h: 0.18, fontSize: 9.5, bold: true, color: C.muted, align: 'right', margin: 0, fit: 'shrink' });
}

// 8. Readiness
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Готовность', 'Это не концепт — продукт развёрнут и доступен', 'MVP проходит сборку и тестирование, а обновления доставляются на сервер через автоматизированный pipeline.');
  metric(s, 0.62, 2.02, 2.82, 'LIVE', 'рабочая веб-версия', C.green);
  metric(s, 3.64, 2.02, 2.82, 'CI/CD', 'автоматическая поставка', C.blue);
  metric(s, 6.66, 2.02, 2.82, 'REST + WS', 'API и realtime', C.cyan);
  metric(s, 9.68, 2.02, 3.04, 'ADMIN', 'управление и жалобы', C.yellow);
  card(s, 0.62, 3.72, 12.1, 2.48, { fill: C.white, line: C.line });
  const timeline = [
    ['Код', 'GitHub'], ['Проверка', 'frontend build\nbackend tests'], ['Сборка', 'готовые артефакты'], ['Доставка', 'сервер организации'], ['Запуск', 'Nginx + backend'],
  ];
  timeline.forEach((t, i) => {
    const x = 0.98 + i * 2.35;
    if (i < 4) s.addShape(pptx.ShapeType.chevron, { x: x + 1.52, y: 4.42, w: 0.42, h: 0.5, fill: { color: C.line }, line: { color: C.line } });
    s.addShape(pptx.ShapeType.ellipse, { x, y: 4.22, w: 0.86, h: 0.86, fill: { color: i === 4 ? C.green : C.paleBlue }, line: { color: i === 4 ? C.green : C.blue, width: 1.5 } });
    s.addText(String(i + 1), { x, y: 4.49, w: 0.86, h: 0.18, fontSize: 12, bold: true, color: i === 4 ? C.white : C.blue, align: 'center', margin: 0 });
    s.addText(t[0], { x: x - 0.25, y: 5.3, w: 1.36, h: 0.26, fontSize: 12, bold: true, color: C.ink, align: 'center', margin: 0 });
    s.addText(t[1], { x: x - 0.35, y: 5.67, w: 1.56, h: 0.4, fontSize: 9.5, color: C.muted, align: 'center', margin: 0, fit: 'shrink' });
  });
}

// 9. Pilot
{
  const s = pptx.addSlide('CONTENT');
  addTitle(s, 'Внедрение', 'Пилот можно запустить поэтапно', 'Сначала проверяем ценность на ограниченной группе, затем готовим продукт к реальной нагрузке и требованиям заказчика.');
  const steps = [
    ['1', 'Диагностика', 'Сценарии, роли, политика хранения, требования к серверу.', C.blue],
    ['2', 'Пилот', 'Развёртывание, брендирование и тест на одной команде или подразделении.', C.cyan],
    ['3', 'Подготовка', 'PostgreSQL, резервные копии, мониторинг, SSO/LDAP при необходимости.', C.yellow],
    ['4', 'Масштабирование', 'Подключение новых групп, регламенты поддержки и развитие интеграций.', C.green],
  ];
  steps.forEach((st, i) => {
    const y = 2.02 + i * 1.12;
    s.addShape(pptx.ShapeType.ellipse, { x: 0.74, y, w: 0.66, h: 0.66, fill: { color: st[3] }, line: { color: st[3] } });
    s.addText(st[0], { x: 0.74, y: y + 0.2, w: 0.66, h: 0.18, fontSize: 12, bold: true, color: C.white, align: 'center', margin: 0 });
    if (i < 3) s.addShape(pptx.ShapeType.line, { x: 1.07, y: y + 0.67, w: 0, h: 0.45, line: { color: C.line, width: 2 } });
    s.addText(st[1], { x: 1.7, y: y + 0.04, w: 2.1, h: 0.3, fontSize: 14.5, bold: true, color: C.ink, margin: 0, fit: 'shrink' });
    s.addText(st[2], { x: 3.72, y: y + 0.02, w: 4.25, h: 0.52, fontSize: 11.5, color: C.muted, margin: 0, fit: 'shrink' });
  });
  card(s, 8.55, 2.02, 4.17, 4.55, { fill: C.navy, line: C.navy, shadow: false });
  pill(s, 'РЕЗУЛЬТАТ ПИЛОТА', 8.93, 2.43, 1.66, C.green);
  s.addText('Проверяем три вещи', { x: 8.93, y: 3.04, w: 3.3, h: 0.42, fontSize: 21, bold: true, color: C.white, margin: 0 });
  const pilot = ['пользователи действительно переходят в единый канал', 'администрирование подходит внутренним правилам', 'архитектура готова к требованиям организации'];
  pilot.forEach((p, i) => {
    s.addShape(pptx.ShapeType.ellipse, { x: 8.96, y: 3.79 + i * 0.73, w: 0.15, h: 0.15, fill: { color: '65D1E7' }, line: { color: '65D1E7' } });
    s.addText(p, { x: 9.28, y: 3.67 + i * 0.73, w: 2.95, h: 0.46, fontSize: 11.5, color: 'D6E2EF', margin: 0, fit: 'shrink' });
  });
}

// 10. Closing
{
  const s = pptx.addSlide();
  s.background = { color: C.navy };
  s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 7.5, fill: { color: C.navy }, line: { color: C.navy } });
  s.addImage({ path: logo, x: 0.72, y: 0.65, w: 0.62, h: 0.62 });
  s.addText('PSUgram', { x: 1.5, y: 0.74, w: 2.2, h: 0.38, fontSize: 21, bold: true, color: C.white, margin: 0 });
  s.addText('Предлагаем обсудить пилот', { x: 0.72, y: 1.88, w: 7.4, h: 0.8, fontSize: 36, bold: true, color: C.white, margin: 0, fit: 'shrink' });
  s.addText('Покажем продукт на ваших сценариях, определим требования к инфраструктуре и составим план внедрения.', { x: 0.72, y: 2.95, w: 6.9, h: 0.86, fontSize: 17, color: 'D6E2EF', margin: 0, fit: 'shrink' });
  const asks = ['демонстрация рабочего MVP', 'техническая сессия по интеграциям', 'пилот на выбранной группе'];
  asks.forEach((a, i) => {
    s.addShape(pptx.ShapeType.ellipse, { x: 0.76, y: 4.29 + i * 0.57, w: 0.15, h: 0.15, fill: { color: '65D1E7' }, line: { color: '65D1E7' } });
    s.addText(a, { x: 1.08, y: 4.17 + i * 0.57, w: 4.8, h: 0.3, fontSize: 13, color: C.white, margin: 0 });
  });
  card(s, 8.72, 1.2, 3.75, 4.95, { fill: C.white, line: C.white, shadow: false });
  s.addImage({ path: qr, x: 9.52, y: 1.72, w: 2.15, h: 2.22 });
  s.addText('Посмотреть PSUgram', { x: 9.16, y: 4.28, w: 2.9, h: 0.37, fontSize: 18, bold: true, color: C.ink, align: 'center', margin: 0 });
  s.addText('Рабочая версия проекта', { x: 9.16, y: 4.77, w: 2.9, h: 0.25, fontSize: 11, color: C.muted, align: 'center', margin: 0 });
  s.addText('psugram.217.60.10.222.nip.io', { x: 9.04, y: 5.38, w: 3.14, h: 0.24, fontSize: 10.5, color: C.blue, align: 'center', hyperlink: { url: productUrl }, margin: 0, fit: 'shrink' });
  s.addText('Спасибо', { x: 0.72, y: 6.62, w: 2.0, h: 0.4, fontSize: 18, bold: true, color: '65D1E7', margin: 0 });
}

pptx.writeFile({ fileName: OUT });

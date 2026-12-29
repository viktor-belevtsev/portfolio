export const policies = {
  en: {
    draft: 'Draft for review',
    updated: 'Last updated: December 28, 2026',
    privacy: [
      [
        'Overview',
        'This website is owned and operated by Viktor Belevtsev. It showcases my projects, professional skills and contact information.',
      ],
      [
        'Information collection',
        'This website does not use registration forms, contact forms, advertising trackers or analytics tools.',
        'When you visit the website, the hosting provider may process technical information, including your IP address, browser type and request details, to maintain website functionality and security.',
      ],
      [
        'Contact',
        'You may contact me directly via email or Telegram. Information you provide is used to respond to your enquiries and discuss potential collaborations.',
      ],
      [
        'Third-party services',
        'This website is hosted on Vercel and contains links to external resources. Third-party services operate under their own privacy policies.',
      ],
    ],
    contact: 'Contact information',
    request:
      'For privacy-related enquiries or requests to delete information you have provided, please contact me at',
    email: 'viktor.belevtsev@pm.me',
    intro: 'This website uses cookies and browser storage to remember your preferences.',
    columns: ['Purpose', 'Retention'],
    rows: [
      ['Language preference', 'Up to 365 days'],
      ['Color theme', 'Until cleared by you or your browser'],
      ['Portrait animation state', 'For the duration of the browser tab session'],
    ],
    usage:
      'These preferences are not used for advertising, behavioral tracking or marketing research.',
    controls:
      'You can manage or delete stored preferences through your browser settings or use the reset button on this page.',
  },
  ru: {
    draft: 'Черновик для проверки',
    updated: 'Последнее обновление: 28 декабря 2026 года',
    privacy: [
      [
        'Общая информация',
        'Этот сайт принадлежит Виктору Белёвцеву и предназначен для демонстрации проектов, профессиональных навыков и способов связи.',
      ],
      [
        'Сбор информации',
        'Сайт не содержит форм регистрации и обратной связи, рекламных трекеров и систем аналитики.',
        'При посещении сайта хостинг может обрабатывать техническую информацию, включая IP-адрес, тип браузера и сведения о запросах, необходимые для работы и безопасности сайта.',
      ],
      [
        'Связь со мной',
        'Вы можете самостоятельно связаться со мной через электронную почту или Telegram. Полученная информация используется для ответа на сообщения и обсуждения сотрудничества.',
      ],
      [
        'Сторонние сервисы',
        'Сайт размещён на платформе Vercel и содержит ссылки на внешние ресурсы. Каждый сторонний сервис имеет собственную политику конфиденциальности.',
      ],
    ],
    contact: 'Контакты',
    request:
      'По вопросам конфиденциальности и удаления предоставленных данных вы можете написать мне на',
    email: 'viktor.belevtsev@pm.me',
    intro:
      'Сайт использует файлы cookie и локальные хранилища браузера для сохранения пользовательских настроек.',
    columns: ['Назначение', 'Срок хранения'],
    rows: [
      ['Выбранный язык', 'До 365 дней'],
      ['Цветовая тема', 'До удаления пользователем или браузером'],
      ['Состояние анимации портрета', 'В течение сеанса вкладки'],
    ],
    usage:
      'Сайт не использует эти данные для рекламы, отслеживания поведения или маркетинговых исследований.',
    controls:
      'Вы можете изменить или удалить сохранённые настройки через браузер либо воспользоваться кнопкой сброса настроек на этой странице.',
  },
} as const;

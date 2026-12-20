// Larness V3 brand marks (3 candidates, final = fold) and unified line icons.
(function () {
  const P = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.8"/><path d="M14.5 4.5v15"/>',
    panelLeft: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.8"/><path d="M9.5 4.5v15"/>',
    more: '<circle cx="5" cy="12" r="1.15" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.15" fill="currentColor" stroke="none"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    chevronDown: '<path d="m6 9.5 6 6 6-6"/>',
    chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
    chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
    chevronUp: '<path d="m6 14.5 6-6 6 6"/>',
    arrowUp: '<path d="M12 19V5.5M6.5 11 12 5.5 17.5 11"/>',
    arrowDown: '<path d="M12 5v13.5M6.5 13 12 18.5 17.5 13"/>',
    arrowRight: '<path d="M5 12h13.5M13 6.5 18.5 12 13 17.5"/>',
    shield: '<path d="M12 3.4 19 6.2v5.4c0 4.3-2.8 7.5-7 8.9-4.2-1.4-7-4.6-7-8.9V6.2L12 3.4Z"/>',
    shieldCheck:
      '<path d="M12 3.4 19 6.2v5.4c0 4.3-2.8 7.5-7 8.9-4.2-1.4-7-4.6-7-8.9V6.2L12 3.4Z"/><path d="m9.2 11.9 2 2 3.6-3.8"/>',
    shieldAlert:
      '<path d="M12 3.4 19 6.2v5.4c0 4.3-2.8 7.5-7 8.9-4.2-1.4-7-4.6-7-8.9V6.2L12 3.4Z"/><path d="M12 8.4v4.2M12 15.6v.2"/>',
    stop: '<rect x="7.4" y="7.4" width="9.2" height="9.2" rx="2" fill="currentColor" stroke="none"/>',
    key: '<circle cx="8" cy="15.5" r="3.4"/><path d="m10.4 13.1 8.2-8.2M15.2 8.3l2.4 2.4M17.8 5.7l2.2 2.2"/>',
    sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.7 5.7l1.4 1.4M16.9 16.9l1.4 1.4M18.3 5.7l-1.4 1.4M7.1 16.9l-1.4 1.4"/>',
    moon: '<path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z"/>',
    monitor:
      '<rect x="3.2" y="4.5" width="17.6" height="11.8" rx="2"/><path d="M8.5 20h7M12 16.3V20"/>',
    globe:
      '<circle cx="12" cy="12" r="8.3"/><path d="M3.7 12h16.6M12 3.7c2.3 2.3 3.5 5 3.5 8.3s-1.2 6-3.5 8.3c-2.3-2.3-3.5-5-3.5-8.3s1.2-6 3.5-8.3Z"/>',
    book: '<path d="M6 4.2h11a1.6 1.6 0 0 1 1.6 1.6v12.4A1.6 1.6 0 0 1 17 19.8H6V4.2Z"/><path d="M6 4.2v15.6M9.6 8.6h5.2"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.8-3.7 3.6-5.6 7.2-5.6s6.4 1.9 7.2 5.6"/>',
    info: '<circle cx="12" cy="12" r="8.4"/><path d="M12 11.2v5M12 7.9v.2"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M19.3 14.6a1.65 1.65 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.65 1.65 0 0 0-1.8-.3 1.65 1.65 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.65 1.65 0 0 0-1.1-1.5 1.65 1.65 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.65 1.65 0 0 0 .3-1.8 1.65 1.65 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.65 1.65 0 0 0 1.5-1.1 1.65 1.65 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.65 1.65 0 0 0 1.8.3h.1a1.65 1.65 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.65 1.65 0 0 0 1 1.5 1.65 1.65 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.65 1.65 0 0 0-.3 1.8v.1a1.65 1.65 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.65 1.65 0 0 0-1.5 1Z"/>',
    sliders:
      '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.1-4.1"/>',
    inbox:
      '<path d="M4 13.2h4.1l1.4 2.4h5l1.4-2.4H20"/><path d="M5.6 5.4h12.8L20 13.2v4.4a1.7 1.7 0 0 1-1.7 1.7H5.7A1.7 1.7 0 0 1 4 17.6v-4.4l1.6-7.8Z"/>',
    workflow:
      '<rect x="3.8" y="4" width="6.2" height="6.2" rx="1.6"/><rect x="14" y="13.8" width="6.2" height="6.2" rx="1.6"/><path d="M10 7.1h4.3a3 3 0 0 1 3 3v3.7"/>',
    server:
      '<rect x="3.8" y="4.2" width="16.4" height="6.2" rx="2"/><rect x="3.8" y="13.6" width="16.4" height="6.2" rx="2"/><path d="M7.7 7.3h.01M7.7 16.7h.01M11 7.3h5M11 16.7h5"/>',
    folder:
      '<path d="M3.5 7.2a2 2 0 0 1 2-2h3.8l2 2.3h7.2a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.2Z"/>',
    folderOpen:
      '<path d="M3.5 8V6.6a1.8 1.8 0 0 1 1.8-1.8h3.5l1.9 2.2h6.8a1.8 1.8 0 0 1 1.8 1.8V10"/><path d="M3.5 10.2h17.2l-1.8 7.4a1.8 1.8 0 0 1-1.7 1.4H5.3a1.8 1.8 0 0 1-1.8-1.8v-7Z"/>',
    file: '<path d="M7 3.6h6.5l4.5 4.5v10.8a1.6 1.6 0 0 1-1.6 1.6H7a1.6 1.6 0 0 1-1.6-1.6V5.2A1.6 1.6 0 0 1 7 3.6Z"/><path d="M13.4 3.6v4.6H18"/>',
    fileCode:
      '<path d="M7 3.6h6.5l4.5 4.5v10.8a1.6 1.6 0 0 1-1.6 1.6H7a1.6 1.6 0 0 1-1.6-1.6V5.2A1.6 1.6 0 0 1 7 3.6Z"/><path d="M13.4 3.6v4.6H18M10 12.2l-2 2 2 2M14 12.2l2 2-2 2"/>',
    fileText:
      '<path d="M7 3.6h6.5l4.5 4.5v10.8a1.6 1.6 0 0 1-1.6 1.6H7a1.6 1.6 0 0 1-1.6-1.6V5.2A1.6 1.6 0 0 1 7 3.6Z"/><path d="M13.4 3.6v4.6H18M8.8 12.6h6.4M8.8 16h4.8"/>',
    hash: '<path d="M9.2 4 7.6 20M16.4 4l-1.6 16M4.5 9.2h15M4 14.8h15"/>',
    test: '<rect x="4" y="4" width="16" height="16" rx="3.2"/><path d="m8.5 12.2 2.5 2.5 4.7-5"/>',
    box: '<path d="m12 3.4 8 4.4v8.4l-8 4.4-8-4.4V7.8l8-4.4Z"/><path d="m4.3 7.9 7.7 4.3 7.7-4.3M12 12.2v8.2"/>',
    palette:
      '<path d="M12 3.6a8.4 8.4 0 0 0 0 16.8c1.3 0 2-.8 2-1.8 0-.5-.2-.8-.4-1.2-.2-.3-.4-.6-.4-1 0-.9.7-1.6 1.7-1.6h1.8a3.7 3.7 0 0 0 3.7-3.7c0-4.2-3.6-7.5-8.4-7.5Z"/><circle cx="7.9" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="10.4" cy="7.7" r="1" fill="currentColor" stroke="none"/><circle cx="14.6" cy="7.7" r="1" fill="currentColor" stroke="none"/><circle cx="16.8" cy="11.2" r="1" fill="currentColor" stroke="none"/>',
    edit: '<path d="M4.5 19.5 5.7 15 15.6 5.1a2 2 0 0 1 2.8 0l.5.5a2 2 0 0 1 0 2.8L9 18.3l-4.5 1.2Z"/><path d="m13.8 6.9 3.3 3.3"/>',
    terminal: '<path d="m5 7 5 5-5 5M12.5 17H19"/>',
    help: '<circle cx="12" cy="12" r="8.4"/><path d="M9.6 9.2a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.3 1-1.3 1.9M12 16.4v.2"/>',
    question:
      '<path d="M5.2 4.5h13.6a1.7 1.7 0 0 1 1.7 1.7v8.4a1.7 1.7 0 0 1-1.7 1.7h-7.3L7 19.7v-3.4H5.2a1.7 1.7 0 0 1-1.7-1.7V6.2a1.7 1.7 0 0 1 1.7-1.7Z"/><path d="M9.8 8.8a2.2 2.2 0 1 1 3.3 1.9c-.7.4-1.1.9-1.1 1.6M12 14.6v.1"/>',
    check: '<path d="m5 12.6 4.6 4.6L19 6.9"/>',
    pause:
      '<rect x="6.8" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.6" y="5" width="3.6" height="14" rx="1.2"/>',
    logout:
      '<path d="M9.5 4.5H6.2A1.7 1.7 0 0 0 4.5 6.2v11.6a1.7 1.7 0 0 0 1.7 1.7h3.3"/><path d="m15 8 4 4-4 4M19 12H9"/>',
    alert: '<path d="M12 4.2 20.4 19H3.6L12 4.2Z"/><path d="M12 9.6v4.3M12 16.5v.2"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    paperclip:
      '<path d="m19 11.5-7.8 7.8a4.4 4.4 0 0 1-6.2-6.2l8.4-8.4a2.9 2.9 0 0 1 4.1 4.1l-8.2 8.2a1.5 1.5 0 0 1-2.1-2.1l7.5-7.5"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.8v4.4h-4.4"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.7a2.2 2.2 0 0 0-2.2-2.2H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8"/>',
    external:
      '<path d="M14 5h5v5M19 5l-8 8M9.5 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-2.5"/>',
    play: '<path d="M8.2 5.6v12.8a1 1 0 0 0 1.5.9l10-6.4a1 1 0 0 0 0-1.8l-10-6.4a1 1 0 0 0-1.5.9Z"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3 1.8"/>',
    eye: '<path d="M2.8 12S6.1 5.8 12 5.8 21.2 12 21.2 12 17.9 18.2 12 18.2 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="3"/>',
    gitBranch:
      '<circle cx="7" cy="5.5" r="2.2"/><circle cx="7" cy="18.5" r="2.2"/><circle cx="17" cy="8.5" r="2.2"/><path d="M7 7.7v8.6M17 10.7c0 3.1-2.4 4.4-5.2 4.8-2 .3-3.4.8-4.8 1.5"/>',
    split: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.6"/><path d="M12 4.5v15"/>',
    expand:
      '<path d="M9 4.5H6a1.5 1.5 0 0 0-1.5 1.5v3M15 4.5h3A1.5 1.5 0 0 1 19.5 6v3M9 19.5H6A1.5 1.5 0 0 1 4.5 18v-3M15 19.5h3a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
    focus:
      '<path d="M4.5 9V6.5A2 2 0 0 1 6.5 4.5H9M15 4.5h2.5a2 2 0 0 1 2 2V9M19.5 15v2.5a2 2 0 0 1-2 2H15M9 19.5H6.5a2 2 0 0 1-2-2V15"/>',
    sidebar:
      '<rect x="3.5" y="4.5" width="17" height="15" rx="2.8"/><path d="M9.5 4.5v15M13 9h4M13 13h4"/>',
    checkCircle: '<circle cx="12" cy="12" r="8.4"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>',
    circle: '<circle cx="12" cy="12" r="8.2"/>',
    list: '<path d="M8.5 7h11M8.5 12h11M8.5 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01"/>',
    globeOff: '<circle cx="12" cy="12" r="8.3"/><path d="M3.7 12h16.6M5 6.5l14 11"/>',
    folderTree:
      '<path d="M3.5 7.2a2 2 0 0 1 2-2h3.8l2 2.3h7.2a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.2Z"/><path d="M9 11v4M9 13h4M13 11h3M13 16h3"/>',
    save: '<path d="M5 4.5h11l3 3V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19V6a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M8 4.5v5h7v-5M8 20.5v-6h8v6"/>',
    upload:
      '<path d="M12 16V4.5M7 9.5l5-5 5 5M4.5 16v2.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    download:
      '<path d="M12 4.5V16M7 11l5 5 5-5M4.5 16v2.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V16"/>',
    arrowLeft: '<path d="M19 12H5.5M11 6.5 5.5 12 11 17.5"/>',
    maximize:
      '<path d="M8 3.5H5.5a2 2 0 0 0-2 2V8M16 3.5h2.5a2 2 0 0 1 2 2V8M20.5 16v2.5a2 2 0 0 1-2 2H16M8 20.5H5.5a2 2 0 0 1-2-2V16"/>',
    minimize:
      '<path d="M8 3.5v2.5a2 2 0 0 1-2 2H3.5M16 3.5v2.5a2 2 0 0 0 2 2h2.5M20.5 16H18a2 2 0 0 0-2 2v2.5M3.5 16H6a2 2 0 0 1 2 2v2.5"/>',
    power: '<path d="M12 3.5v8.5M7.2 6.2a7.5 7.5 0 1 0 9.6 0"/>',
    wifiOff:
      '<path d="M3.5 9.5a14 14 0 0 1 5-3M9.6 13.2a6 6 0 0 1 5-1.1M6.5 12.4a10 10 0 0 1 3.4-2.1M19.5 9.5a14 14 0 0 0-4.2-2.7M2.5 2.5l19 19M12 18.2v.2"/>',
    history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.8v4.4h4.4"/><path d="M12 8v4.2l3 1.8"/>',
    layers:
      '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8 12 3.5ZM3.5 12 12 16.5l8.5-4.5M3.5 16 12 20.5l8.5-4.5"/>',
    keyboard:
      '<rect x="2.8" y="6" width="18.4" height="12" rx="2.4"/><path d="M7 10h.01M11 10h.01M15 10h.01M17.5 10h.01M7 14h10"/>',
    cornerDownLeft: '<path d="M19 5v6a3 3 0 0 1-3 3H6M10 9.5 6 14l4 4.5"/>',
    send: '<path d="M20.5 3.5 3.5 10.2l6.8 2.8 2.8 6.8 7.4-16.3Z"/><path d="m10.3 13 4.4-4.4"/>',
    trash:
      '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7M10 11v5.5M14 11v5.5"/>',
    pauseCircle: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>',
    playCircle: '<circle cx="12" cy="12" r="8.5"/><path d="m10.2 8.8 5 3.2-5 3.2V8.8Z"/>',
    wifi: '<path d="M4 9.5a12.5 12.5 0 0 1 16 0M7.2 12.8a8 8 0 0 1 9.6 0M10 16.1a3.6 3.6 0 0 1 4 0M12 19.3v.2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.4 1.4"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.4-1.4"/>',
    serverOff:
      '<rect x="3.8" y="4.2" width="16.4" height="6.2" rx="2"/><rect x="3.8" y="13.6" width="16.4" height="6.2" rx="2"/><path d="M2.5 2.5l19 19M7.7 7.3h.01M11 16.7h5"/>',
  };

  let uid = 0;
  const nextId = () => `v3m${++uid}`;

  function wrapper(inner, cls) {
    return `<svg class="logo-svg ${cls || ""}" viewBox="0 0 32 32" aria-hidden="true" focusable="false">${inner}</svg>`;
  }

  // A · Folded Page (recommended): chamfered paper page + negative-space folded L.
  function logoFold(cls = "") {
    const id = nextId();
    return wrapper(
      `<mask id="${id}"><rect width="32" height="32" fill="black"/><path d="M7.5 4.5h11L26.5 11.5V24a3.5 3.5 0 0 1-3.5 3.5H7.5A3.5 3.5 0 0 1 4 24V8a3.5 3.5 0 0 1 3.5-3.5Z" fill="white"/><path d="M11.6 10.2v8.4a4.1 4.1 0 0 0 4.1 4.1h6.6" stroke="black" stroke-width="4.3" stroke-linecap="round"/></mask><rect width="32" height="32" fill="currentColor" mask="url(#${id})"/>`,
      cls,
    );
  }

  // B · Return Fold: continuous line returning into an inner L with a folded triangular corner.
  function logoReturn(cls = "") {
    return wrapper(
      `<g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 6.5v17a2.5 2.5 0 0 0 2.5 2.5h13"/><path d="M15 6.5v9.2a2.3 2.3 0 0 0 2.3 2.3h5.4"/><path d="M21.4 12.3 15 6.5"/></g>`,
      cls,
    );
  }

  // C · Split Ribbon: two folded block planes separated by a diagonal negative-space fold.
  function logoRibbon(cls = "") {
    const id = nextId();
    return wrapper(
      `<mask id="${id}"><rect width="32" height="32" fill="black"/><path d="M8 5.5h8.8a3 3 0 0 1 3 3v10.3l6.3 2.1a2.7 2.7 0 0 1 1.9 2.6v1.2a2.7 2.7 0 0 1-3.5 2.6l-14-4.2A3.4 3.4 0 0 1 8 19.9V5.5Z" fill="white"/><path d="M19.8 18.8 15.2 24" stroke="black" stroke-width="2.1" stroke-linecap="round"/></mask><rect width="32" height="32" fill="currentColor" mask="url(#${id})"/>`,
      cls,
    );
  }

  const LOGOS = {
    fold: {
      id: "fold",
      letter: "A",
      name: "折角 · 负形 L",
      en: "Folded Page",
      render: logoFold,
      desc: "圆角纸张右上折角，内部以等宽负空间切出 L。小尺寸最稳，贴合「纸面工作台」定位。",
    },
    return: {
      id: "return",
      letter: "B",
      name: "回折 · 双线 L",
      en: "Return Fold",
      render: logoReturn,
      desc: "一条连续折线向下回折成内层 L，折角处留出三角负空间，偏建筑与线性感。",
    },
    ribbon: {
      id: "ribbon",
      letter: "C",
      name: "分面 · 折带 L",
      en: "Split Ribbon",
      render: logoRibbon,
      desc: "两块折叠平面在斜切负空间处相接形成 L，雕塑感最强，小尺寸略抽象。",
    },
  };

  window.V3Brand = {
    get(name, cls = "") {
      const body = P[name] || P.file;
      return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
    },
    logo(kind = "fold", cls = "") {
      return (LOGOS[kind] || LOGOS.fold).render(cls);
    },
    final: "fold",
    logos: LOGOS,
    order: ["fold", "return", "ribbon"],
  };
})();

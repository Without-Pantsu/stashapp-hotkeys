(function () {
  'use strict';

  const PLUGIN_ID = 'stashapp-hotkeys';
  const ROUTE = '/plugin/stashapp-hotkeys';
  const GRAPHQL_URL = `${window.location.origin}/graphql`;
  const SETTINGS_QUERY = `
    query StashAppHotkeysConfiguration {
      configuration {
        plugins
      }
    }
  `;
  const SAVE_MUTATION = `
    mutation SaveStashAppHotkeys($plugin_id: ID!, $input: Map!) {
      configurePlugin(plugin_id: $plugin_id, input: $input)
    }
  `;

  const ACTIONS = {
    next_scene: { label: 'Следующая сцена', run: clickSelector('button.vjs-icon-next-item') },
    previous_scene: { label: 'Предыдущая сцена', run: clickSelector('button.vjs-icon-previous-item') },
    fullscreen: { label: 'Полноэкранный режим', run: clickSelector('button.vjs-fullscreen-control') },
    random_scene: { label: 'Случайная сцена', run: clickSelector('button.random-btn') },
    toggle_play: { label: 'Воспроизведение / пауза', run: clickSelector('button.vjs-play-control') },
    seek_back_10: { label: 'Назад на 10 секунд', run: seek(-10) },
    seek_forward_10: { label: 'Вперёд на 10 секунд', run: seek(10) },
    seek_back_60: { label: 'Назад на 60 секунд', run: seek(-60) },
    seek_forward_60: { label: 'Вперёд на 60 секунд', run: seek(60) },
    seek_start: { label: 'В начало видео', run: seekToStart },
  };

  function clickSelector(selector) {
    return function () {
      const button = document.querySelector(selector);
      if (button) button.click();
    };
  }

  function getVideo() {
    return document.querySelector('.video-js video') || document.querySelector('video');
  }

  function seek(delta) {
    return function () {
      const video = getVideo();
      if (!video) return;
      const nextTime = Math.max(0, video.currentTime + delta);
      video.currentTime = Number.isFinite(video.duration)
        ? Math.min(nextTime, video.duration)
        : nextTime;
    };
  }

  function seekToStart() {
    const video = getVideo();
    if (video) video.currentTime = 0;
  }

  function makeId() {
    return `hk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function shortcut(action, key, modifiers, id) {
    return {
      id: id || makeId(),
      enabled: true,
      action,
      key,
      ctrl: Boolean(modifiers && modifiers.ctrl),
      shift: Boolean(modifiers && modifiers.shift),
      alt: Boolean(modifiers && modifiers.alt),
      meta: Boolean(modifiers && modifiers.meta),
    };
  }

  const DEFAULT_HOTKEYS = [
    shortcut('next_scene', 'arrowright', { ctrl: true }, 'next-ctrl-right'),
    shortcut('next_scene', 'f4', {}, 'next-f4'),
    shortcut('fullscreen', 'arrowup', { ctrl: true }, 'fullscreen-ctrl-up'),
    shortcut('previous_scene', 'arrowleft', { ctrl: true }, 'previous-ctrl-left'),
    shortcut('previous_scene', 'f1', {}, 'previous-f1'),
    shortcut('seek_back_10', 'f2', {}, 'seek-back-10'),
    shortcut('random_scene', '1', {}, 'random-1'),
    shortcut('random_scene', '5', {}, 'random-5'),
    shortcut('toggle_play', '0', {}, 'play-0'),
    shortcut('seek_forward_10', 'f3', {}, 'seek-forward-10'),
    shortcut('seek_back_60', 'arrowleft', { shift: true }, 'seek-back-60'),
    shortcut('seek_forward_60', 'arrowright', { shift: true }, 'seek-forward-60'),
    shortcut('seek_start', 'f5', {}, 'seek-start-f5'),
  ];
  // F5 existed in the original script as a commented-out shortcut. Keep it available but disabled.
  DEFAULT_HOTKEYS[DEFAULT_HOTKEYS.length - 1].enabled = false;

  let currentHotkeys = cloneDefaults();
  let configLoaded = false;
  let loadingPromise = null;
  let captureHandler = null;

  function cloneDefaults() {
    return DEFAULT_HOTKEYS.map((item) => ({ ...item }));
  }

  function normalizeHotkeys(value) {
    if (!Array.isArray(value)) return cloneDefaults();

    const normalized = value
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        id: typeof item.id === 'string' && item.id ? item.id : makeId(),
        enabled: item.enabled !== false,
        action: Object.prototype.hasOwnProperty.call(ACTIONS, item.action) ? item.action : 'toggle_play',
        key: typeof item.key === 'string' ? item.key.toLowerCase() : '',
        ctrl: Boolean(item.ctrl),
        shift: Boolean(item.shift),
        alt: Boolean(item.alt),
        meta: Boolean(item.meta),
      }))
      .filter((item) => item.key.length > 0);

    return normalized;
  }

  async function graphql(query, variables) {
    const response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: variables || {} }),
    });

    if (!response.ok) {
      throw new Error(`GraphQL вернул HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (payload.errors && payload.errors.length) {
      throw new Error(payload.errors.map((item) => item.message).join('; '));
    }
    return payload.data;
  }

  function parseStoredSettings(raw) {
    if (Array.isArray(raw)) return normalizeHotkeys(raw);
    if (typeof raw === 'string') {
      try {
        return normalizeHotkeys(JSON.parse(raw));
      } catch (error) {
        console.warn('[StashApp Hotkeys] Не удалось разобрать сохранённые настройки:', error);
      }
    }
    return cloneDefaults();
  }

  function loadHotkeys() {
    if (configLoaded) return Promise.resolve(currentHotkeys);
    if (loadingPromise) return loadingPromise;

    loadingPromise = graphql(SETTINGS_QUERY).then((data) => {
      const pluginSettings = data && data.configuration && data.configuration.plugins
        ? data.configuration.plugins[PLUGIN_ID]
        : null;
      const next = parseStoredSettings(pluginSettings && pluginSettings.hotkeys);
      currentHotkeys = next;
      configLoaded = true;
      window.dispatchEvent(new CustomEvent('stash-hotkeys-config-loaded', { detail: next }));
      return next;
    }).finally(() => {
      loadingPromise = null;
    });

    return loadingPromise;
  }

  async function saveHotkeys(hotkeys) {
    const normalized = normalizeHotkeys(hotkeys);
    // configurePlugin replaces this plugin's settings map, so merge with the
    // existing values to avoid deleting the hidden settings-page entry or any
    // future plugin settings.
    const configuration = await graphql(SETTINGS_QUERY);
    const allPluginSettings = configuration && configuration.configuration && configuration.configuration.plugins
      ? configuration.configuration.plugins
      : {};
    const existingSettings = allPluginSettings[PLUGIN_ID] || {};
    await graphql(SAVE_MUTATION, {
      plugin_id: PLUGIN_ID,
      input: Object.assign({}, existingSettings, { hotkeys: JSON.stringify(normalized) }),
    });
    currentHotkeys = normalized;
    configLoaded = true;
    window.dispatchEvent(new CustomEvent('stash-hotkeys-config-saved', { detail: normalized }));
    return normalized;
  }

  function isEditableTarget(target) {
    if (!target || !target.closest) return false;
    return Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]'));
  }

  function normalizeKey(key) {
    if (key === ' ') return 'space';
    return String(key || '').toLowerCase();
  }

  function consumeEvent(event) {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
  }

  function handleKeydown(event) {
    if (captureHandler) {
      const key = normalizeKey(event.key);
      if (['control', 'shift', 'alt', 'meta'].includes(key)) {
        consumeEvent(event);
        return;
      }
      const callback = captureHandler;
      captureHandler = null;
      consumeEvent(event);
      if (key === 'escape') {
        callback(null);
      } else {
        callback({
          key,
          ctrl: event.ctrlKey,
          shift: event.shiftKey,
          alt: event.altKey,
          meta: event.metaKey,
        });
      }
      return;
    }

    if (isEditableTarget(event.target)) return;

    const key = normalizeKey(event.key);
    const match = currentHotkeys.find((item) =>
      item.enabled && item.key === key &&
      item.ctrl === event.ctrlKey &&
      item.shift === event.shiftKey &&
      item.alt === event.altKey &&
      item.meta === event.metaKey
    );

    if (!match) return;
    consumeEvent(event);

    const action = ACTIONS[match.action];
    if (action && typeof action.run === 'function') {
      try {
        action.run();
      } catch (error) {
        console.error(`[StashApp Hotkeys] Ошибка действия ${match.action}:`, error);
      }
    }
  }

  window.addEventListener('keydown', handleKeydown, true);

  function displayKey(key) {
    const labels = {
      arrowleft: '←',
      arrowright: '→',
      arrowup: '↑',
      arrowdown: '↓',
      space: 'Space',
      pageup: 'Page Up',
      pagedown: 'Page Down',
      home: 'Home',
      end: 'End',
      delete: 'Delete',
      backspace: 'Backspace',
      enter: 'Enter',
      tab: 'Tab',
    };
    if (!key) return 'Не назначено';
    if (labels[key]) return labels[key];
    return key.length === 1 ? key.toUpperCase() : key.toUpperCase();
  }

  function displayCombo(item) {
    const parts = [];
    if (item.ctrl) parts.push('Ctrl');
    if (item.shift) parts.push('Shift');
    if (item.alt) parts.push('Alt');
    if (item.meta) parts.push('Meta');
    parts.push(displayKey(item.key));
    return parts.join(' + ');
  }

  function comboIdentity(item) {
    return [item.ctrl, item.shift, item.alt, item.meta, item.key].join('|');
  }

  function findConflict(items, index) {
    const item = items[index];
    if (!item || !item.key || !item.enabled) return false;
    return items.some((other, otherIndex) =>
      otherIndex !== index && other.enabled && comboIdentity(other) === comboIdentity(item)
    );
  }

  function registerRoute() {
    const api = window.PluginApi;
    if (!api || !api.React || !api.register || !api.register.route) return false;

    const React = api.React;
    const h = React.createElement;

    function HotkeysPage() {
      const [items, setItems] = React.useState(() => currentHotkeys.map((item) => ({ ...item })));
      const [status, setStatus] = React.useState(configLoaded ? 'Настройки загружены' : 'Загрузка настроек…');
      const [dirty, setDirty] = React.useState(false);
      const [saving, setSaving] = React.useState(false);
      const [recordingId, setRecordingId] = React.useState(null);
      const [loadError, setLoadError] = React.useState('');

      React.useEffect(() => {
        let alive = true;
        if (configLoaded) {
          setItems(currentHotkeys.map((item) => ({ ...item })));
        } else {
          loadHotkeys()
            .then((loaded) => {
              if (alive) {
                setItems(loaded.map((item) => ({ ...item })));
                setStatus('Настройки загружены');
              }
            })
            .catch((error) => {
              console.error('[StashApp Hotkeys] Не удалось загрузить конфигурацию:', error);
              if (alive) {
                setLoadError(error.message || 'Не удалось загрузить настройки');
                setStatus('Используются настройки по умолчанию');
              }
            });
        }
        return () => {
          alive = false;
          if (captureHandler) captureHandler = null;
        };
      }, []);

      function updateItem(index, changes) {
        setItems((previous) => {
          const next = previous.map((item, i) => i === index ? { ...item, ...changes } : item);
          currentHotkeys = next;
          return next;
        });
        setDirty(true);
        setStatus('Есть несохранённые изменения');
      }

      function addItem() {
        const nextItem = shortcut('toggle_play', 'f6', {});
        const next = [...items, nextItem];
        setItems(next);
        currentHotkeys = next;
        setDirty(true);
        setStatus('Добавлена новая комбинация');
      }

      function removeItem(index) {
        const next = items.filter((_, i) => i !== index);
        setItems(next);
        currentHotkeys = next;
        setDirty(true);
        setStatus('Есть несохранённые изменения');
      }

      function startRecording(itemId) {
        setRecordingId(itemId);
        setStatus('Нажмите нужное сочетание клавиш. Esc — отмена.');
        captureHandler = (combo) => {
          setRecordingId(null);
          if (!combo) {
            setStatus('Запись сочетания отменена');
            return;
          }
          const index = items.findIndex((item) => item.id === itemId);
          if (index < 0) return;
          updateItem(index, combo);
          setStatus('Сочетание изменено — не забудьте сохранить');
        };
      }

      async function handleSave() {
        setSaving(true);
        setStatus('Сохранение…');
        try {
          const saved = await saveHotkeys(items);
          setItems(saved.map((item) => ({ ...item })));
          setDirty(false);
          setLoadError('');
          setStatus('Настройки сохранены');
        } catch (error) {
          console.error('[StashApp Hotkeys] Не удалось сохранить настройки:', error);
          setStatus(`Ошибка сохранения: ${error.message || 'неизвестная ошибка'}`);
        } finally {
          setSaving(false);
        }
      }

      function handleReset() {
        const defaults = cloneDefaults();
        setItems(defaults);
        currentHotkeys = defaults;
        setDirty(true);
        setStatus('Восстановлены исходные сочетания. Нажмите «Сохранить».');
      }

      const actionOptions = Object.keys(ACTIONS).map((key) =>
        h('option', { key, value: key }, ACTIONS[key].label)
      );

      const rows = items.map((item, index) => {
        const conflict = findConflict(items, index);
        return h('div', { className: `hk-row${item.enabled ? '' : ' hk-row-disabled'}`, key: item.id },
          h('label', { className: 'hk-enable', title: 'Включить или отключить сочетание' },
            h('input', {
              type: 'checkbox',
              checked: item.enabled,
              onChange: (event) => updateItem(index, { enabled: event.target.checked }),
            })
          ),
          h('div', { className: 'hk-action' },
            h('select', {
              value: item.action,
              onChange: (event) => updateItem(index, { action: event.target.value }),
              'aria-label': 'Действие',
            }, actionOptions)
          ),
          h('div', { className: 'hk-shortcut-cell' },
            h('button', {
              type: 'button',
              className: `hk-key-button${recordingId === item.id ? ' hk-recording' : ''}`,
              onClick: () => startRecording(item.id),
            }, recordingId === item.id ? 'Ожидание клавиш…' : displayCombo(item)),
            conflict ? h('span', { className: 'hk-conflict', title: 'Это сочетание уже назначено другой активной команде' }, 'Конфликт') : null
          ),
          h('button', {
            type: 'button',
            className: 'hk-remove-button',
            onClick: () => removeItem(index),
            title: 'Удалить сочетание',
            'aria-label': 'Удалить сочетание',
          }, 'Удалить')
        );
      });

      return h('div', { className: 'stash-hotkeys-page' },
        h('div', { className: 'hk-header' },
          h('div', null,
            h('div', { className: 'hk-eyebrow' }, 'PANTSU · STASH APP'),
            h('h1', null, 'StashApp Hotkeys'),
            h('p', { className: 'hk-subtitle' }, 'Настрой горячие клавиши для управления воспроизведением и навигацией.')
          ),
          h('div', { className: 'hk-header-actions' },
            h('button', { type: 'button', className: 'hk-button hk-button-secondary', onClick: handleReset, disabled: saving }, 'По умолчанию'),
            h('button', { type: 'button', className: 'hk-button hk-button-primary', onClick: handleSave, disabled: saving || !dirty }, saving ? 'Сохранение…' : 'Сохранить')
          )
        ),
        loadError ? h('div', { className: 'hk-alert' }, `Не удалось прочитать настройки Stash: ${loadError}. После проверки GraphQL можно сохранить значения по умолчанию.`) : null,
        h('div', { className: 'hk-toolbar' },
          h('div', { className: 'hk-status' },
            h('span', { className: `hk-status-dot${dirty ? ' hk-status-dirty' : ''}` }),
            status
          ),
          h('button', { type: 'button', className: 'hk-button hk-button-add', onClick: addItem }, '+ Добавить хоткей')
        ),
        h('div', { className: 'hk-table' },
          h('div', { className: 'hk-table-head' },
            h('span', null, 'Вкл.'),
            h('span', null, 'Действие'),
            h('span', null, 'Сочетание клавиш'),
            h('span', null, '')
          ),
          rows.length ? rows : h('div', { className: 'hk-empty' }, 'Пока нет хоткеев. Нажмите «Добавить хоткей».')
        ),
        h('div', { className: 'hk-footer' },
          h('span', null, 'Изменения начинают работать сразу, но переживут перезапуск Stash только после сохранения.'),
          h('span', null, `${items.length} сочетаний`)
        )
      );
    }

    api.register.route(ROUTE, HotkeysPage);

    return true;
  }

  // Add the editor button inside this plugin's native Settings → Plugins card.
  // Use React Router's Link so Stash navigates inside its SPA instead of doing
  // a full HTTP request (which results in a server-side 404 for plugin routes).
  function registerSettingsEntry() {
    const api = window.PluginApi;
    if (!api || !api.React || !api.patch || typeof api.patch.instead !== 'function') return;

    const React = api.React;
    const Router = api.libraries && api.libraries.ReactRouterDOM;
    const Link = Router && Router.Link;
    if (!Link) {
      console.warn('[StashApp Hotkeys] ReactRouterDOM.Link не найден; кнопка настроек не добавлена.');
      return;
    }

    function HotkeysPluginSettings(props) {
      const originalArgs = props.args.slice();
      const firstArg = originalArgs[0] || {};
      const settings = Array.isArray(firstArg.settings) ? firstArg.settings : [];

      // Keep a harmless internal setting in the YAML so Stash always creates
      // this plugin's settings card; hide it from the visible settings form.
      originalArgs[0] = Object.assign({}, firstArg, {
        settings: settings.filter((setting) => setting.name !== 'open_editor'),
      });

      const originalContent = props.next.apply(null, originalArgs);
      const editorEntry = React.createElement('div', { className: 'setting hk-settings-entry' },
        React.createElement('div', { className: 'hk-settings-entry-copy' },
          React.createElement('h3', null, 'StashApp Hotkeys'),
          React.createElement('div', { className: 'sub-heading' },
            'Назначение, изменение и управление сочетаниями клавиш.'
          )
        ),
        React.createElement(Link, {
          to: ROUTE,
          className: 'btn btn-primary hk-open-editor',
        }, 'Открыть редактор хоткеев')
      );

      return React.createElement(React.Fragment, null, originalContent, editorEntry);
    }

    api.patch.instead('PluginSettings', function (pluginProps) {
      const args = Array.prototype.slice.call(arguments);
      const next = args.pop();
      if (!pluginProps || pluginProps.pluginID !== PLUGIN_ID) {
        return next.apply(this, args);
      }
      return React.createElement(HotkeysPluginSettings, {
        args,
        next,
      });
    });
  }

  function init() {
    if (!registerRoute()) return false;
    registerSettingsEntry();
    return true;
  }

  // The UI plugin API is normally ready before plugin scripts execute. Retry briefly for safety.
  if (!init()) {
    let attempts = 0;
    const retry = window.setInterval(() => {
      attempts += 1;
      if (init()) {
        window.clearInterval(retry);
      } else if (attempts >= 20) {
        window.clearInterval(retry);
        console.warn('[StashApp Hotkeys] PluginApi не найден. Проверьте поддержку UI-плагинов в вашей версии Stash.');
      }
    }, 250);
  }

  loadHotkeys().catch((error) => {
    console.warn('[StashApp Hotkeys] Не удалось загрузить сохранённые настройки, включены значения по умолчанию:', error);
    configLoaded = true;
  });
})();

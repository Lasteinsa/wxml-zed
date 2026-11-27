export interface WxmlAttrSpec {
  name: string;
  description: string;
  values?: readonly string[];
  type?: 'boolean' | 'string' | 'number' | 'event' | 'enum';
}

export interface WxmlTagSpec {
  name: string;
  description: string;
  selfClosing?: boolean;
  attrs: readonly WxmlAttrSpec[];
}

export const COMMON_WXML_ATTRS: readonly WxmlAttrSpec[] = [
  { name: 'id', description: 'Unique identifier of the component in the page.' },
  { name: 'class', description: 'Style classes defined in `.wxss` or global stylesheets.' },
  { name: 'style', description: 'Inline style string supporting dynamic `{{}}` expressions.' },
  { name: 'hidden', description: 'Hide the component when truthy (keeps layout node).' },
  { name: 'slot', description: 'Target named `<slot>` inside a custom component.' },
  { name: 'wx:if', description: 'Conditionally render this block when expression is truthy.' },
  { name: 'wx:elif', description: 'Else-if conditional branch following `wx:if`.' },
  { name: 'wx:else', description: 'Else conditional branch following `wx:if` / `wx:elif`.' },
  { name: 'wx:for', description: 'Render element repeatedly over an array or object (`{{items}}`).' },
  { name: 'wx:for-item', description: 'Alias variable name for current loop item (default: `item`).' },
  { name: 'wx:for-index', description: 'Alias variable name for current loop index (default: `index`).' },
  { name: 'wx:key', description: 'Unique key field or `*this` for list diffing in `wx:for`.' },
  { name: 'data-*', description: 'Custom dataset attribute passed in `e.currentTarget.dataset`.' },
  { name: 'bindtap', description: 'Bubble tap event handler method name.', type: 'event' },
  { name: 'catchtap', description: 'Non-bubbling tap event handler method name.', type: 'event' },
  { name: 'bindlongpress', description: 'Long press event handler (>350ms).', type: 'event' },
  { name: 'bindtouchstart', description: 'Touch start event handler.', type: 'event' },
  { name: 'bindtouchmove', description: 'Touch move event handler.', type: 'event' },
  { name: 'bindtouchend', description: 'Touch end event handler.', type: 'event' },
  { name: 'mark:*', description: 'Event mark metadata attached up the event target chain.' },
];

const BOOL_VALUES = ['true', 'false'] as const;

export const NATIVE_WXML_TAGS: readonly WxmlTagSpec[] = [
  {
    name: 'view',
    description: 'View container (equivalent to HTML `div`).',
    attrs: [
      { name: 'hover-class', description: 'Class applied while pressed.', values: ['none'] },
      { name: 'hover-stop-propagation', description: 'Stop hover state bubbling.', values: BOOL_VALUES },
      { name: 'hover-start-time', description: 'Delay before hover class applies (ms).' },
      { name: 'hover-stay-time', description: 'Duration hover class remains after release (ms).' },
    ],
  },
  {
    name: 'text',
    description: 'Inline text container. Supports text selection and newline decoding.',
    attrs: [
      { name: 'selectable', description: 'Allow long-press text selection (deprecated in newer libs; use `user-select`).', values: BOOL_VALUES },
      { name: 'user-select', description: 'Allow user text selection.', values: BOOL_VALUES },
      { name: 'space', description: 'Render continuous whitespace.', values: ['ensp', 'emsp', 'nbsp'] },
      { name: 'decode', description: 'Decode HTML character entities (`&nbsp;`, `&lt;`, etc.).', values: BOOL_VALUES },
    ],
  },
  {
    name: 'image',
    description: 'Image component.',
    selfClosing: true,
    attrs: [
      { name: 'src', description: 'Image URL or local package path.' },
      {
        name: 'mode',
        description: 'Image crop/scale mode.',
        values: [
          'scaleToFill',
          'aspectFit',
          'aspectFill',
          'widthFix',
          'heightFix',
          'top',
          'bottom',
          'center',
          'left',
          'right',
        ],
      },
      { name: 'lazy-load', description: 'Lazy-load image when entering viewport.', values: BOOL_VALUES },
      { name: 'webp', description: 'Enable WebP decoding on iOS/Android.', values: BOOL_VALUES },
      { name: 'show-menu-by-longpress', description: 'Show long-press image action menu.', values: BOOL_VALUES },
      { name: 'binderror', description: 'Triggered when image fails to load.', type: 'event' },
      { name: 'bindload', description: 'Triggered when image finishes loading.', type: 'event' },
    ],
  },
  {
    name: 'scroll-view',
    description: 'Scrollable container. Requires explicit height for vertical scrolling.',
    attrs: [
      { name: 'scroll-x', description: 'Enable horizontal scroll.', values: BOOL_VALUES },
      { name: 'scroll-y', description: 'Enable vertical scroll.', values: BOOL_VALUES },
      { name: 'upper-threshold', description: 'Distance from top/left to fire `bindscrolltoupper` (px).' },
      { name: 'lower-threshold', description: 'Distance from bottom/right to fire `bindscrolltolower` (px).' },
      { name: 'scroll-top', description: 'Vertical scroll offset.' },
      { name: 'scroll-left', description: 'Horizontal scroll offset.' },
      { name: 'scroll-into-view', description: 'Element `id` to scroll into view.' },
      { name: 'scroll-with-animation', description: 'Animate scroll position updates.', values: BOOL_VALUES },
      { name: 'enable-flex', description: 'Enable flexbox layout on `scroll-view`.', values: BOOL_VALUES },
      { name: 'enhanced', description: 'Enable enhanced scroll-view physics and APIs.', values: BOOL_VALUES },
      { name: 'show-scrollbar', description: 'Show native scrollbar (with `enhanced`).', values: BOOL_VALUES },
      { name: 'bindscrolltoupper', description: 'Fired at top/left threshold.', type: 'event' },
      { name: 'bindscrolltolower', description: 'Fired at bottom/right threshold.', type: 'event' },
      { name: 'bindscroll', description: 'Fired continuously during scroll.', type: 'event' },
    ],
  },
  {
    name: 'swiper',
    description: 'Carousel / slider container. Children must be `<swiper-item>`.',
    attrs: [
      { name: 'indicator-dots', description: 'Show pagination indicator dots.', values: BOOL_VALUES },
      { name: 'indicator-color', description: 'Inactive dot color.' },
      { name: 'indicator-active-color', description: 'Active dot color.' },
      { name: 'autoplay', description: 'Auto-advance slides.', values: BOOL_VALUES },
      { name: 'current', description: 'Active slide index.' },
      { name: 'interval', description: 'Auto-advance interval (ms).' },
      { name: 'duration', description: 'Slide transition duration (ms).' },
      { name: 'circular', description: 'Wrap around seamlessly from last to first slide.', values: BOOL_VALUES },
      { name: 'vertical', description: 'Swipe vertically.', values: BOOL_VALUES },
      { name: 'previous-margin', description: 'Reveal margin before active slide (px/rpx).' },
      { name: 'next-margin', description: 'Reveal margin after active slide (px/rpx).' },
      { name: 'bindchange', description: 'Fired when active index changes.', type: 'event' },
    ],
  },
  {
    name: 'swiper-item',
    description: 'Single slide item placed directly inside `<swiper>`.',
    attrs: [{ name: 'item-id', description: 'Identifier of this swiper item.' }],
  },
  {
    name: 'button',
    description: 'Native Mini Program button with open-ability and form hooks.',
    attrs: [
      { name: 'size', description: 'Button size.', values: ['default', 'mini'] },
      { name: 'type', description: 'Preset button style.', values: ['primary', 'default', 'warn'] },
      { name: 'plain', description: 'Transparent background with border.', values: BOOL_VALUES },
      { name: 'disabled', description: 'Disable interaction.', values: BOOL_VALUES },
      { name: 'loading', description: 'Show leading loading spinner.', values: BOOL_VALUES },
      { name: 'form-type', description: 'Form action when inside `<form>`.', values: ['submit', 'reset'] },
      {
        name: 'open-type',
        description: 'Native capability invoked on tap.',
        values: ['contact', 'share', 'getPhoneNumber', 'getUserInfo', 'openSetting', 'feedback'],
      },
      { name: 'hover-class', description: 'Class applied while pressed.' },
    ],
  },
  {
    name: 'input',
    description: 'Single-line text input box.',
    selfClosing: true,
    attrs: [
      { name: 'value', description: 'Current input value.' },
      { name: 'model:value', description: 'Two-way binding to page/component data field.' },
      { name: 'type', description: 'Keyboard input type.', values: ['text', 'number', 'idcard', 'digit', 'safe-password', 'nickname'] },
      { name: 'password', description: 'Mask text input.', values: BOOL_VALUES },
      { name: 'placeholder', description: 'Placeholder hint when empty.' },
      { name: 'placeholder-style', description: 'Inline CSS for placeholder.' },
      { name: 'placeholder-class', description: 'Class name for placeholder.' },
      { name: 'disabled', description: 'Disable input.', values: BOOL_VALUES },
      { name: 'maxlength', description: 'Maximum character count (-1 for unlimited).' },
      { name: 'focus', description: 'Focus the input.' },
      { name: 'confirm-type', description: 'Keyboard return key label.', values: ['send', 'search', 'next', 'go', 'done'] },
      { name: 'bindinput', description: 'Fired on keyboard input.', type: 'event' },
      { name: 'bindfocus', description: 'Fired when input receives focus.', type: 'event' },
      { name: 'bindblur', description: 'Fired when input loses focus.', type: 'event' },
      { name: 'bindconfirm', description: 'Fired when return key is tapped.', type: 'event' },
    ],
  },
  {
    name: 'textarea',
    description: 'Multi-line text input.',
    attrs: [
      { name: 'value', description: 'Input value.' },
      { name: 'placeholder', description: 'Placeholder text.' },
      { name: 'placeholder-class', description: 'Class for placeholder.' },
      { name: 'disabled', description: 'Disable input.', values: BOOL_VALUES },
      { name: 'maxlength', description: 'Maximum length (-1 for unlimited).' },
      { name: 'auto-height', description: 'Automatically grow height with content.', values: BOOL_VALUES },
      { name: 'bindinput', description: 'Fired on text change.', type: 'event' },
      { name: 'bindconfirm', description: 'Fired when confirm button is tapped.', type: 'event' },
    ],
  },
  {
    name: 'picker',
    description: 'Bottom popup picker supporting selector, multiSelector, time, date, region.',
    attrs: [
      { name: 'mode', description: 'Picker mode.', values: ['selector', 'multiSelector', 'time', 'date', 'region'] },
      { name: 'range', description: 'Array options for `selector`/`multiSelector`.' },
      { name: 'range-key', description: 'Object key to display when `range` holds objects.' },
      { name: 'value', description: 'Selected value/index.' },
      { name: 'disabled', description: 'Disable picker.', values: BOOL_VALUES },
      { name: 'bindchange', description: 'Fired when selection changes.', type: 'event' },
      { name: 'bindcancel', description: 'Fired when cancelled.', type: 'event' },
    ],
  },
  {
    name: 'form',
    description: 'Form container collecting named `<input>` / `<switch>` values on submit.',
    attrs: [
      { name: 'report-submit', description: 'Return `formId` on submit.', values: BOOL_VALUES },
      { name: 'bindsubmit', description: 'Fired on form submission.', type: 'event' },
      { name: 'bindreset', description: 'Fired on form reset.', type: 'event' },
    ],
  },
  {
    name: 'switch',
    description: 'Toggle switch control.',
    selfClosing: true,
    attrs: [
      { name: 'checked', description: 'Checked state.', values: BOOL_VALUES },
      { name: 'disabled', description: 'Disable switch.', values: BOOL_VALUES },
      { name: 'type', description: 'Display style.', values: ['switch', 'checkbox'] },
      { name: 'color', description: 'Active tint color.' },
      { name: 'bindchange', description: 'Fired when toggled.', type: 'event' },
    ],
  },
  {
    name: 'checkbox',
    description: 'Checkbox control inside `<checkbox-group>`.',
    attrs: [
      { name: 'value', description: 'Value included in `<checkbox-group>` change event.' },
      { name: 'checked', description: 'Checked state.', values: BOOL_VALUES },
      { name: 'disabled', description: 'Disable checkbox.', values: BOOL_VALUES },
      { name: 'color', description: 'Checkmark/border tint color.' },
    ],
  },
  {
    name: 'checkbox-group',
    description: 'Group wrapper for `<checkbox>` items.',
    attrs: [{ name: 'bindchange', description: 'Fired with array of checked values.', type: 'event' }],
  },
  {
    name: 'radio',
    description: 'Radio button inside `<radio-group>`.',
    attrs: [
      { name: 'value', description: 'Radio option value.' },
      { name: 'checked', description: 'Selected state.', values: BOOL_VALUES },
      { name: 'disabled', description: 'Disable option.', values: BOOL_VALUES },
      { name: 'color', description: 'Tint color.' },
    ],
  },
  {
    name: 'radio-group',
    description: 'Group wrapper for `<radio>` options.',
    attrs: [{ name: 'bindchange', description: 'Fired with selected option value.', type: 'event' }],
  },
  {
    name: 'slider',
    description: 'Range slider control.',
    selfClosing: true,
    attrs: [
      { name: 'min', description: 'Minimum value.' },
      { name: 'max', description: 'Maximum value.' },
      { name: 'step', description: 'Increment step.' },
      { name: 'value', description: 'Current value.' },
      { name: 'show-value', description: 'Display numeric value next to track.', values: BOOL_VALUES },
      { name: 'bindchange', description: 'Fired after drag completes.', type: 'event' },
    ],
  },
  {
    name: 'navigator',
    description: 'Declarative page/mini-program navigation link.',
    attrs: [
      { name: 'url', description: 'Target page route within the Mini Program.' },
      {
        name: 'open-type',
        description: 'Navigation transition type.',
        values: ['navigate', 'redirect', 'switchTab', 'reLaunch', 'navigateBack', 'exit'],
      },
      { name: 'delta', description: 'Pages to pop when `open-type="navigateBack"`.' },
      { name: 'hover-class', description: 'Class applied while pressed.', values: ['none'] },
    ],
  },
  {
    name: 'rich-text',
    description: 'Renders sanitized HTML string or node tree.',
    attrs: [
      { name: 'nodes', description: 'HTML string or VNode array.' },
      { name: 'space', description: 'Whitespace rendering mode.', values: ['ensp', 'emsp', 'nbsp'] },
    ],
  },
  {
    name: 'web-view',
    description: 'Fullscreen embedded H5 WebView container.',
    attrs: [
      { name: 'src', description: 'HTTPS web URL.' },
      { name: 'bindmessage', description: 'Receives messages posted by web page.', type: 'event' },
      { name: 'bindload', description: 'Fired when page loads.', type: 'event' },
      { name: 'binderror', description: 'Fired on load failure.', type: 'event' },
    ],
  },
  {
    name: 'icon',
    description: 'Built-in Mini Program system icon.',
    selfClosing: true,
    attrs: [
      {
        name: 'type',
        description: 'Icon kind.',
        values: ['success', 'success_no_circle', 'info', 'warn', 'waiting', 'cancel', 'download', 'search', 'clear'],
      },
      { name: 'size', description: 'Icon size (px).' },
      { name: 'color', description: 'Icon color.' },
    ],
  },
  {
    name: 'progress',
    description: 'Horizontal progress bar.',
    selfClosing: true,
    attrs: [
      { name: 'percent', description: 'Completion percentage (0-100).' },
      { name: 'show-info', description: 'Display percentage label.', values: BOOL_VALUES },
      { name: 'active', description: 'Animate fill left-to-right.', values: BOOL_VALUES },
    ],
  },
  {
    name: 'block',
    description: 'Virtual grouping wrapper (does not render a DOM node; ideal for `wx:if` / `wx:for`).',
    attrs: [],
  },
  {
    name: 'template',
    description: 'Defines (`name`) or instantiates (`is`, `data`) a WXML template fragment.',
    attrs: [
      { name: 'name', description: 'Template definition name.' },
      { name: 'is', description: 'Template name to render.' },
      { name: 'data', description: 'Object properties passed into the template scope (`{{...obj}}`).' },
    ],
  },
  {
    name: 'slot',
    description: 'Content projection placeholder inside a custom component.',
    attrs: [{ name: 'name', description: 'Named slot identifier (requires `multipleSlots: true`).' }],
  },
  {
    name: 'wxs',
    description: 'WeiXin Script (ES5) module evaluated in the view layer.',
    attrs: [
      { name: 'module', description: 'Exported module variable name usable in `{{module.fn()}}`.' },
      { name: 'src', description: 'Relative path to `.wxs` file.' },
    ],
  },
  {
    name: 'import',
    description: 'Imports `<template>` definitions from another `.wxml` file.',
    selfClosing: true,
    attrs: [{ name: 'src', description: 'Path to `.wxml` file containing `<template>` definitions.' }],
  },
  {
    name: 'include',
    description: 'Inlines non-`<template>` markup from another `.wxml` file.',
    selfClosing: true,
    attrs: [{ name: 'src', description: 'Path to `.wxml` file to inline.' }],
  },
  {
    name: 'movable-area',
    description: 'Bounds container for `<movable-view>`.',
    attrs: [{ name: 'scale-area', description: 'Handle multi-touch pinch anywhere in area.', values: BOOL_VALUES }],
  },
  {
    name: 'movable-view',
    description: 'Draggable child inside `<movable-area>`.',
    attrs: [
      { name: 'direction', description: 'Allowed drag axes.', values: ['all', 'vertical', 'horizontal', 'none'] },
      { name: 'inertia', description: 'Enable momentum after release.', values: BOOL_VALUES },
      { name: 'x', description: 'X-axis offset.' },
      { name: 'y', description: 'Y-axis offset.' },
      { name: 'bindchange', description: 'Fired during movement.', type: 'event' },
    ],
  },
  {
    name: 'cover-view',
    description: 'Text view capable of rendering above native components.',
    attrs: [],
  },
  {
    name: 'cover-image',
    description: 'Image view capable of rendering above native components.',
    attrs: [{ name: 'src', description: 'Image path or URL.' }],
  },
  {
    name: 'page-container',
    description: 'Popup container integrated with system back gesture.',
    attrs: [
      { name: 'show', description: 'Control visibility.', values: BOOL_VALUES },
      { name: 'position', description: 'Slide-in edge.', values: ['top', 'bottom', 'right', 'center'] },
      { name: 'round', description: 'Round container corners.', values: BOOL_VALUES },
      { name: 'overlay', description: 'Show backdrop overlay.', values: BOOL_VALUES },
      { name: 'bindleave', description: 'Fired when closing.', type: 'event' },
    ],
  },
  {
    name: 'external-element',
    description: 'TCMPP host native view container (e.g. `<vmax>` ad component).',
    attrs: [
      { name: 'type', description: 'Native element type name.' },
      { name: 'data', description: 'Payload bound to native element.' },
    ],
  },
  {
    name: 'canvas',
    description: 'Drawing canvas.',
    attrs: [
      { name: 'type', description: 'Canvas 2D / WebGL mode.', values: ['2d', 'webgl'] },
      { name: 'canvas-id', description: 'Legacy canvas ID.' },
    ],
  },
  {
    name: 'video',
    description: 'Native video player.',
    attrs: [
      { name: 'src', description: 'Video resource URL.' },
      { name: 'controls', description: 'Show playback controls.', values: BOOL_VALUES },
      { name: 'autoplay', description: 'Auto-start playback.', values: BOOL_VALUES },
    ],
  },
];

const TAG_MAP = new Map<string, WxmlTagSpec>(
  NATIVE_WXML_TAGS.map((tag) => [tag.name, tag]),
);

const COMMON_ATTR_MAP = new Map<string, WxmlAttrSpec>(
  COMMON_WXML_ATTRS.map((attr) => [attr.name, attr]),
);

export const findTagSpec = (tagName: string): WxmlTagSpec | undefined =>
  TAG_MAP.get(tagName);

export const findAttrSpec = (
  tagName: string,
  attrName: string,
): WxmlAttrSpec | undefined => {
  const tagSpec = TAG_MAP.get(tagName);
  const specific = tagSpec?.attrs.find((attr) => attr.name === attrName);
  if (specific) return specific;
  const exact = COMMON_ATTR_MAP.get(attrName);
  if (exact) return exact;
  if (attrName.startsWith('data-')) return COMMON_ATTR_MAP.get('data-*');
  if (attrName.startsWith('mark:')) return COMMON_ATTR_MAP.get('mark:*');
  if (/^(bind|catch|mut-bind|capture-bind|capture-catch):?[a-zA-Z0-9_-]+$/.test(attrName)) {
    return { name: attrName, description: 'Mini Program event listener binding.', type: 'event' };
  }
  return undefined;
};

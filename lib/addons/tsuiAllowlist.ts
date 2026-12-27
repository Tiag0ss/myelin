/**
 * TSUI React components that addons may mount through `ui.tsui` / `type: 'tsui'`.
 * Host shell and theme mutators stay off this list.
 */
export const ADDON_TSUI_COMPONENTS = [
  'Accordion',
  'ActionSheet',
  'AnimateOnScroll',
  'AreaChart',
  'Avatar',
  'AvatarBadge',
  'AvatarGroup',
  'Backdrop',
  'Badge',
  'Banner',
  'Bar',
  'BarChart',
  'BarcodeScannerDialog',
  'BottomNavigation',
  'Box',
  'Breadcrumbs',
  'Button',
  'ButtonGroup',
  'CalendarLegend',
  'Card',
  'CardHeader',
  'Carousel',
  'Checkbox',
  'CheckboxGroup',
  'Chip',
  'ClickAwayListener',
  'ColorPalette',
  'ColorPalettePopover',
  'ColorPicker',
  'ColumnLayout',
  'Compare',
  'Container',
  'ContextMenu',
  'CountBadge',
  'DataView',
  'DatePicker',
  'DateRangePicker',
  'DateTimePicker',
  'DateTimeRangePicker',
  'DetailPage',
  'Divider',
  'Drawer',
  'DropdownMenu',
  'DynamicDateRange',
  'EmptyState',
  'ExpandableText',
  'Fab',
  'Field',
  'FileUploader',
  'FilterToolbar',
  'FilterToolbarField',
  'FloatLabel',
  'FocusTrap',
  'Form',
  'FormGroup',
  'FormItem',
  'GanttChart',
  'GaugeChart',
  'Grid',
  'GridItem',
  'HeatmapChart',
  'HeroBanner',
  'Icon',
  'IconButton',
  'ImageLightbox',
  'ImageList',
  'InlineDateField',
  'InlineTextField',
  'Inplace',
  'InputGroup',
  'InputGroupAddon',
  'InputMask',
  'InputOtp',
  'InsetLabel',
  'KanbanBoard',
  'Knob',
  'Label',
  'LineChart',
  'LinearProgress',
  'Link',
  'List',
  'ListItem',
  'ListItemButton',
  'MarkdownEditor',
  'MarkdownPreview',
  'Masonry',
  'MediaGallery',
  'Menubar',
  'MermaidLightbox',
  'MessageBox',
  'MeterGroup',
  'MetricHeader',
  'MetricStat',
  'Modal',
  'MultiDatePicker',
  'MultiInput',
  'NoSsr',
  'NotificationList',
  'NumberField',
  'OrderList',
  'OrganizationChart',
  'PageLoadingSkeleton',
  'PageStickyActions',
  'PageStickyChrome',
  'Pagination',
  'Panel',
  'Paper',
  'PasswordInput',
  'PickerDialog',
  'PieChart',
  'Popover',
  'Portal',
  'PromptModal',
  'RadarChart',
  'Radio',
  'RadioGroup',
  'RangeSlider',
  'Rating',
  'SavedViews',
  'ScatterChart',
  'Scheduler',
  'ScrollArea',
  'ScrollToTopButton',
  'Search',
  'SearchableMultiSelect',
  'SearchableSelect',
  'SegmentedTagBadge',
  'SideContent',
  'Skeleton',
  'Slider',
  'SpeedDial',
  'Spinner',
  'SplitButton',
  'SplitterLayout',
  'Stack',
  'StatusText',
  'Stepper',
  'Switch',
  'TabPanel',
  'Table',
  'Tabs',
  'Terminal',
  'TextArea',
  'TextBox',
  'TimePicker',
  'TimeRangePicker',
  'Timeline',
  'ToggleButton',
  'ToggleButtonGroup',
  'Toolbar',
  'ToolbarSelect',
  'ToolbarSeparator',
  'ToolbarSpacer',
  'Tooltip',
  'TransferList',
  'TreeView',
  'Typography',
  'UploadCollection',
  'ValidationList',
  'ValidationListButton',
  'ViewSettings',
  'Wizard',
] as const;

export type AddonTsuiComponentName = (typeof ADDON_TSUI_COMPONENTS)[number];

export type AddonTsuiNode =
  | string
  | number
  | null
  | undefined
  | {
      component: string;
      props?: Record<string, unknown>;
      children?: AddonTsuiChild;
    };

export type AddonTsuiChild = AddonTsuiNode | AddonTsuiNode[];

const ALLOWED = new Set<string>(ADDON_TSUI_COMPONENTS);

const BLOCKED_PROPS = new Set(['dangerouslySetInnerHTML', 'ref', 'key']);

export function isAddonTsuiComponent(name: string | undefined | null): name is AddonTsuiComponentName {
  return !!name && ALLOWED.has(name);
}

export function listAddonTsuiComponents(): AddonTsuiComponentName[] {
  return [...ADDON_TSUI_COMPONENTS];
}

/** Drop host-unsafe React props from an addon-supplied tree node. */
export function sanitizeAddonTsuiProps(
  props: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!props) return {};
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (BLOCKED_PROPS.has(key)) continue;
    next[key] = value;
  }
  return next;
}

export function normalizeAddonTsuiNode(input: unknown): AddonTsuiNode {
  if (input == null || typeof input === 'string' || typeof input === 'number') {
    return input as AddonTsuiNode;
  }
  if (Array.isArray(input)) {
    return {
      component: 'Stack',
      props: { gap: 8 },
      children: input.map((child) => normalizeAddonTsuiNode(child)),
    };
  }
  if (typeof input !== 'object') return String(input);
  const raw = input as Record<string, unknown>;
  const component = typeof raw.component === 'string' ? raw.component : '';
  const children = raw.children;
  return {
    component,
    props: sanitizeAddonTsuiProps(
      raw.props && typeof raw.props === 'object' && !Array.isArray(raw.props)
        ? (raw.props as Record<string, unknown>)
        : undefined
    ),
    children: Array.isArray(children)
      ? children.map((child) => normalizeAddonTsuiNode(child))
      : children === undefined
        ? undefined
        : normalizeAddonTsuiNode(children),
  };
}

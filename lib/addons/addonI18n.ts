type MessageMap = Record<string, string>;
type LocaleMaps = Record<string, MessageMap>;

const mapsByAddon = new Map<string, LocaleMaps>();

export function registerAddonI18n(addonKey: string, maps: LocaleMaps): () => void {
  mapsByAddon.set(addonKey, maps);
  return () => {
    mapsByAddon.delete(addonKey);
  };
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] != null ? String(vars[key]) : `{${key}}`
  );
}

export function createAddonI18nApi(opts: {
  getAddonKey: () => string | null;
  getLocale: () => string;
}) {
  return {
    get locale(): string {
      return opts.getLocale() || 'en';
    },
    register: (maps: LocaleMaps) => {
      const key = opts.getAddonKey();
      if (!key) throw new Error('i18n.register requires an active addon context');
      return registerAddonI18n(key, maps);
    },
    t: (key: string, vars?: Record<string, string | number>): string => {
      const addonKey = opts.getAddonKey();
      const locale = opts.getLocale() || 'en';
      const maps = addonKey ? mapsByAddon.get(addonKey) : undefined;
      const short = locale.split(/[-_]/)[0] || locale;
      const template =
        maps?.[locale]?.[key] ??
        maps?.[short]?.[key] ??
        maps?.en?.[key] ??
        key;
      return interpolate(template, vars);
    },
  };
}

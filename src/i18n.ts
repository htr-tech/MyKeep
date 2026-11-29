export type Language = "en";
export type MessageKey = string;

type Values = Record<string, string | number>;

const numberFormat = new Intl.NumberFormat("en-US");

export function formatMessage(template: string, values: Values = {}): string {
  let text = template;
  if (String(values[0]) === "1") {
    text = text
      .replace("{0} days", "{0} day")
      .replace("{0} notes", "{0} note")
      .replace("{0} selected notes", "{0} selected note");
  }
  return text.replace(/\{(\d+)\}/g, (_, name: string) => {
    const value = values[name];
    return typeof value === "number" ? numberFormat.format(value) : String(value ?? "");
  });
}

export function useI18n() {
  return {
    language: "en" as Language,
    locale: "en-US",
    t: (key: MessageKey, values?: Values) => formatMessage(key, values),
    uiMessage: (text: string) => text,
  };
}

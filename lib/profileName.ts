const words = (value: string | null) => value?.trim().split(/\s+/).filter(Boolean) ?? [];
const key = (value: string) => value.normalize("NFC").toLocaleLowerCase("ru");

export function profileSurname(displayName: string, fullName: string | null) {
  const stored = words(fullName);
  const given = words(displayName)[0];
  if (!given) return stored.join(" ");
  const position = stored.findIndex(word => key(word) === key(given));
  if (position !== -1) stored.splice(position, 1);
  return stored.join(" ");
}

export function ownProfileName(displayName: string, fullName: string | null) {
  const display = words(displayName);
  const surname = profileSurname(displayName, fullName);
  if (!display.length) return surname;
  if (!surname) return display.join(" ");

  // Registration historically stored both names in the public display field.
  // The separate private name takes precedence over that legacy surname.
  return `${display[0]} ${surname}`;
}

import {
  bindingCodes,
  hints,
  type Kbd,
  type KeyMods,
  type Shortcut,
} from "adwaita-gpuix/shortcuts";

// The band's own key, spelled here and not in the app's keymap: `ctrl+n` in the
// todos panel drafts a todo, and the same chord outside the band starts a
// session. One press, one scope.
export const NEW_TODO: Shortcut = {
  id: "new-todo",
  kbds: ["ctrl+n"],
  desc: "new todo",
};

export const TODO_HINTS: Shortcut[] = hints([NEW_TODO]);

// The draft composer states its own keys: the same chord stands a new line,
// Enter writes it, and Escape leaves the line behind and goes back to the list.
export const TODO_COMPOSE_HINTS: readonly Shortcut[] = [
  NEW_TODO,
  { id: "write", kbds: ["enter"], desc: "write the line" },
  { id: "back", kbds: ["escape"], desc: "back to the list" },
];

const OWN: readonly Shortcut[] = [NEW_TODO];

const modsWanted = (kbd: Kbd): KeyMods => {
  const codes = bindingCodes(kbd)
    .slice(0, -1)
    .map((code) => code.toLowerCase());
  return {
    ctrl: codes.includes("ctrl"),
    shift: codes.includes("shift"),
    alt: codes.includes("alt"),
    cmd: codes.includes("cmd"),
  };
};

const keyWanted = (kbd: Kbd): string =>
  (bindingCodes(kbd).at(-1) ?? "").toLowerCase();

const sameMods = (wanted: KeyMods, press: KeyMods): boolean =>
  (wanted.ctrl === true) === (press.ctrl === true) &&
  (wanted.shift === true) === (press.shift === true) &&
  (wanted.alt === true) === (press.alt === true) &&
  (wanted.cmd === true) === (press.cmd === true);

// A band key answers the chord it spells and nothing wider. The library's own
// matcher asks only that the modifiers it names are held, so `ctrl+shift+n` —
// the window's chord — would read as `ctrl+n`; the band refuses it here.
export const matchTodoKey = (key: string, press: KeyMods): string => {
  const pressed = key.toLowerCase();

  for (const shortcut of OWN) {
    for (const kbd of shortcut.kbds) {
      if (keyWanted(kbd) !== pressed) continue;
      if (sameMods(modsWanted(kbd), press)) return shortcut.id;
    }
  }
  return "";
};

export const isKeyHeld = (event: { isHeld?: boolean }): boolean =>
  event.isHeld === true;
